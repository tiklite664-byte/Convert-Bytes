import net from 'node:net';
import { lookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { Readable } from 'node:stream';
import { type ConversionOptions, parseTrimTimestampSeconds } from '../utils/conversionLogic';

/**
 * Normalizes a URL hostname (stripping IPv6 brackets and trailing DNS dots)
 * and checks whether it targets localhost, link-local, loopback, CGNAT, or
 * private internal networks.
 */
export function isPrivateHost(hostname: string): boolean {
  const cleaned = hostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '');

  if (!cleaned) return true;
  if (
    cleaned === 'localhost' ||
    cleaned.endsWith('.localhost') ||
    cleaned.endsWith('.local') ||
    cleaned.endsWith('.internal') ||
    cleaned === '0.0.0.0'
  ) {
    return true;
  }

  const ipVersion = net.isIP(cleaned);
  if (ipVersion === 4) {
    return isPrivateIpv4(cleaned);
  }

  if (ipVersion === 6) {
    // Unspecified (::) or Loopback (::1)
    if (cleaned === '::' || cleaned === '::1' || cleaned === '0:0:0:0:0:0:0:1' || cleaned === '0:0:0:0:0:0:0:0') {
      return true;
    }

    // IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
    if (cleaned.startsWith('::ffff:')) {
      const rest = cleaned.slice('::ffff:'.length);
      if (net.isIP(rest) === 4) {
        return isPrivateIpv4(rest);
      }
      const hexMatch = rest.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
      if (hexMatch) {
        const hi = parseInt(hexMatch[1], 16);
        const lo = parseInt(hexMatch[2], 16);
        const mappedIpv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateIpv4(mappedIpv4);
      }
      return true;
    }

    // Unique local IPv6 (fc00::/7 -> fc.. or fd..)
    if (cleaned.startsWith('fc') || cleaned.startsWith('fd')) {
      return true;
    }

    // Link-local IPv6 (fe80::/10 -> fe80..febf)
    const firstWordMatch = cleaned.match(/^([0-9a-f]{1,4}):/);
    if (firstWordMatch) {
      const firstWord = parseInt(firstWordMatch[1], 16);
      if ((firstWord & 0xffc0) === 0xfe80) {
        return true;
      }
    }
  }

  return false;
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true; // RFC1918, loopback, this-host
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT RFC6598
  if (a === 192 && b === 0 && parts[2] === 0) return true; // IETF protocol assignments
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

/** Resolve once, reject non-public DNS answers and pin the actual socket to a checked IP. */
export async function resolvePublicAddress(
  hostname: string,
  resolver: (host: string) => Promise<Array<{ address: string; family: number }>> =
    (host) => lookup(host, { all: true, verbatim: true })
): Promise<{ address: string; family: 4 | 6 }> {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (isPrivateHost(host)) throw new Error('Private or loopback network URLs are blocked.');
  const literal = net.isIP(host);
  const addresses = literal ? [{ address: host, family: literal }] : await resolver(host);
  if (!addresses.length || addresses.some(({ address, family }) => {
    if (net.isIP(address) !== family || isPrivateHost(address)) return true;
    if (family === 6) {
      const canonical = new URL('http://[' + address + ']').hostname.slice(1, -1);
      // Allow only global unicast; block transition/documentation prefixes.
      return isPrivateHost(canonical) || !/^[23][0-9a-f]{3}:/i.test(canonical) ||
        /^(2001:db8:|2001:0:|2002:)/i.test(canonical);
    }
    return false;
  })) throw new Error('URL resolves to a private or non-public network address.');
  const selected = addresses.find((a) => a.family === 4) || addresses[0];
  return { address: selected.address, family: selected.family as 4 | 6 };
}

/** HTTP transport for user-supplied URLs; redirects must be validated by the caller. */
export async function fetchPublicUrl(rawUrl: string, options: {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
  redirect?: 'manual';
} = {}): Promise<Response> {
  const url = new URL(rawUrl);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Only public HTTP/HTTPS URLs without credentials are supported.');
  }
  const target = await resolvePublicAddress(url.hostname);
  options.signal?.throwIfAborted();
  return new Promise<Response>((resolve, reject) => {
    const transport = url.protocol === 'https:' ? https : http;
    const request = transport.request(url, {
      method: options.method || 'GET',
      headers: { 'Accept-Encoding': 'identity', ...options.headers },
      signal: options.signal,
      agent: false,
      family: target.family,
      autoSelectFamily: false,
      lookup: (_hostname, _options, callback) => callback(null, target.address, target.family),
    }, (incoming) => {
      try {
        const status = incoming.statusCode || 502;
        const headers = new Headers();
        for (const [key, value] of Object.entries(incoming.headers)) {
          if (typeof value === 'string') headers.set(key, value);
          else if (Array.isArray(value)) for (const item of value) headers.append(key, item);
        }
        const noBody = status === 204 || status === 205 || status === 304;
        if (noBody) incoming.resume();
        const body = noBody ? null : Readable.toWeb(incoming) as unknown as ReadableStream<Uint8Array>;
        resolve(new Response(body, { status, headers }));
      } catch (error) {
        incoming.destroy();
        reject(error);
      }
    });
    request.on('error', reject);
    request.end(options.body);
  });
}

/**
 * Formats an HTTP Content-Disposition header safely without throwing
 * ERR_INVALID_CHAR on non-ASCII filenames, quotes, or CR/LF control bytes.
 */
export function formatContentDisposition(
  disposition: 'attachment' | 'inline',
  filename: string
): string {
  const cleanedUtf8 = (filename || 'converted-file')
    .replace(/[\r\n\x00-\x1f\x7f]/g, '_')
    .replace(/[/\\]/g, '_')
    .trim() || 'converted-file';

  const asciiFallback = cleanedUtf8
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\;]/g, '_')
    .trim() || 'converted-file';

  const encodedUtf8 = encodeURIComponent(cleanedUtf8).replace(
    /['()*!]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );

  return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encodedUtf8}`;
}

function clampIntInRange(val: unknown, min: number, max: number): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  return Math.min(max, Math.max(min, Math.round(val)));
}

const ALLOWED_VIDEO_CODECS = new Set(['auto', 'libx264', 'libx265', 'libvpx-vp9']);
const ALLOWED_RESOLUTIONS = new Set(['original', '1080p', '720p', '480p', '360p']);
const ALLOWED_AUDIO_BITRATES = new Set(['96k', '128k', '192k', '256k', '320k']);
const ALLOWED_PAGE_SIZES = new Set(['A4', 'Letter', 'Legal']);

/**
 * Clamps and validates user-supplied conversion options so malformed inputs
 * cannot crash Sharp, PDF renderers, or FFmpeg.
 */
export function sanitizeConversionOptions(raw: unknown): ConversionOptions {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const src = raw as Record<string, unknown>;
  const out: ConversionOptions = {};

  const quality = clampIntInRange(src.quality, 1, 100);
  if (quality !== undefined) out.quality = quality;

  const width = clampIntInRange(src.width, 1, 8000);
  if (width !== undefined) out.width = width;

  const height = clampIntInRange(src.height, 1, 8000);
  if (height !== undefined) out.height = height;

  if (typeof src.grayscale === 'boolean') out.grayscale = src.grayscale;
  if (src.rotate === 0 || src.rotate === 90 || src.rotate === 180 || src.rotate === 270) {
    out.rotate = src.rotate;
  }
  if (typeof src.stripMetadata === 'boolean') out.stripMetadata = src.stripMetadata;

  if (typeof src.videoCodec === 'string' && ALLOWED_VIDEO_CODECS.has(src.videoCodec)) {
    out.videoCodec = src.videoCodec as ConversionOptions['videoCodec'];
  }
  if (typeof src.resolution === 'string' && ALLOWED_RESOLUTIONS.has(src.resolution)) {
    out.resolution = src.resolution as ConversionOptions['resolution'];
  }
  const fps = clampIntInRange(src.fps, 1, 120);
  if (fps !== undefined) out.fps = fps;

  const crf = clampIntInRange(src.crf, 0, 51);
  if (crf !== undefined) out.crf = crf;

  if (typeof src.audioBitrate === 'string' && ALLOWED_AUDIO_BITRATES.has(src.audioBitrate)) {
    out.audioBitrate = src.audioBitrate as ConversionOptions['audioBitrate'];
  }
  if (src.sampleRate === 22050 || src.sampleRate === 44100 || src.sampleRate === 48000) {
    out.sampleRate = src.sampleRate;
  }
  if (src.channels === 1 || src.channels === 2) {
    out.channels = src.channels;
  }

  if (typeof src.pageSize === 'string' && ALLOWED_PAGE_SIZES.has(src.pageSize)) {
    out.pageSize = src.pageSize as ConversionOptions['pageSize'];
  }
  const dpi = clampIntInRange(src.dpi, 72, 600);
  if (dpi !== undefined) {
    out.dpi = dpi as ConversionOptions['dpi'];
  }

  const startSec = parseTrimTimestampSeconds(src.trimStart);
  const endSec = parseTrimTimestampSeconds(src.trimEnd);
  if (startSec !== undefined) {
    out.trimStart = String(startSec);
  }
  if (endSec !== undefined && endSec > (startSec ?? 0)) {
    out.trimEnd = String(endSec);
  }

  return out;
}
