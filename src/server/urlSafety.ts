import net from 'node:net';
import { lookup } from 'node:dns/promises';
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

/** Resolve hostnames before server-side requests so a public-looking name that
 * points at a private or link-local address cannot bypass the URL guard. */
export async function resolvesToPublicAddress(hostname: string): Promise<boolean> {
  if (isPrivateHost(hostname)) return false;
  if (net.isIP(hostname.replace(/^\[|\]$/g, ''))) return true;
  try {
    const addresses = await lookup(hostname, { all: true, verbatim: true });
    return addresses.length > 0 && addresses.every(({ address }) => !isPrivateHost(address));
  } catch {
    return false;
  }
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
const ALLOWED_CAPTURE_DEVICES = new Set(['desktop', 'tablet', 'mobile']);
const ALLOWED_CAPTURE_MODES = new Set(['viewport', 'full-page']);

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

  if (typeof src.captureDevice === 'string' && ALLOWED_CAPTURE_DEVICES.has(src.captureDevice)) {
    out.captureDevice = src.captureDevice as ConversionOptions['captureDevice'];
  }
  if (typeof src.captureMode === 'string' && ALLOWED_CAPTURE_MODES.has(src.captureMode)) {
    out.captureMode = src.captureMode as ConversionOptions['captureMode'];
  }
  const captureWaitMs = clampIntInRange(src.captureWaitMs, 0, 3000);
  if (captureWaitMs !== undefined) out.captureWaitMs = captureWaitMs;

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
