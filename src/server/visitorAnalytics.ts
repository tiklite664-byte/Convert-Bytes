import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import geoip from 'geoip-country';
import { resolveWritableDataDir } from './dataDir';

export type TrafficChannel = 'Organic Search' | 'Direct' | 'Social' | 'Referral' | 'Campaign';
export type DeviceCategory = 'Desktop' | 'Mobile' | 'Tablet' | 'Bot';
export type CountrySource = 'geo-header' | 'ip-lookup' | 'unknown';
export type KeywordSource = 'utm-term' | 'url-query' | 'referrer-query' | 'onsite-search';

export interface VisitorEventRecord {
  id: string;
  timestamp: number;
  sessionHash: string; // Ephemeral daily-rotating SHA-256 hash; never persisted across days or tied to raw IP
  path: string;
  entryPath: string;
  countryCode: string;
  countryName: string;
  countrySource: CountrySource;
  browser: string;
  os: string;
  deviceType: DeviceCategory;
  language: string;
  timezoneRegion?: string;
  viewportClass?: 'desktop' | 'tablet' | 'mobile';
  referrerDomain: string; // 'Direct' or clean hostname
  channel: TrafficChannel;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  keyword?: string;
  keywordSource?: KeywordSource;
  landingIntent?: string;
  dntHonored: boolean;
}

export interface SearchEventRecord {
  id: string;
  timestamp: number;
  query: string;
  source: 'catalog-search' | 'url-query';
}

export interface CrawlerHitRecord {
  id: string;
  timestamp: number;
  botName: string;
  path: string;
  statusCode: number;
}

interface VisitorStoreFile {
  visits: VisitorEventRecord[];
  searches: SearchEventRecord[];
  crawlers: CrawlerHitRecord[];
  privacyRespectCount: number; // Visits that arrived with DNT / GPC / Opt-out honored without session profiling
  updatedAt: string;
}

const DEFAULT_STORE_PATH = path.join(resolveWritableDataDir(), 'cc-visitor-events.json');
const MAX_VISITS = 2500;
const MAX_SEARCHES = 1000;
const MAX_CRAWLERS = 600;

// Ephemeral per-process secret mixed with UTC YYYY-MM-DD so session hashes expire automatically each day
const SERVER_EPHEMERAL_KEY = crypto.randomBytes(32).toString('hex');

const COUNTRY_NAMES: Record<string, string> = {
  MA: 'Morocco',
  US: 'United States',
  GB: 'United Kingdom',
  FR: 'France',
  DE: 'Germany',
  ES: 'Spain',
  CA: 'Canada',
  NL: 'Netherlands',
  IT: 'Italy',
  BE: 'Belgium',
  CH: 'Switzerland',
  SA: 'Saudi Arabia',
  AE: 'United Arab Emirates',
  EG: 'Egypt',
  DZ: 'Algeria',
  TN: 'Tunisia',
  IN: 'India',
  BR: 'Brazil',
  JP: 'Japan',
  AU: 'Australia',
  TR: 'Turkey',
  PL: 'Poland',
  PT: 'Portugal',
  SE: 'Sweden',
  NO: 'Norway',
  ID: 'Indonesia',
  MX: 'Mexico',
  SG: 'Singapore',
  LOCAL: 'Local / Direct',
};

const SEARCH_ENGINE_DOMAINS = [
  'google.',
  'bing.com',
  'duckduckgo.com',
  'yahoo.com',
  'search.yahoo.',
  'yandex.',
  'baidu.com',
  'ecosia.org',
  'qwant.com',
  'search.brave.com',
  'startpage.com',
];

const SOCIAL_DOMAINS = [
  'facebook.com',
  'fb.com',
  'l.facebook.com',
  'm.facebook.com',
  'instagram.com',
  'l.instagram.com',
  't.co',
  'twitter.com',
  'x.com',
  'linkedin.com',
  'lnkd.in',
  'youtube.com',
  'youtu.be',
  'tiktok.com',
  'reddit.com',
  'pinterest.com',
  'whatsapp.com',
  't.me',
  'discord.com',
];

function loadStore(storePath = DEFAULT_STORE_PATH): VisitorStoreFile {
  try {
    if (fs.existsSync(storePath)) {
      const raw = fs.readFileSync(storePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<VisitorStoreFile>;
      return {
        visits: Array.isArray(parsed.visits) ? parsed.visits : [],
        searches: Array.isArray(parsed.searches) ? parsed.searches : [],
        crawlers: Array.isArray(parsed.crawlers) ? parsed.crawlers : [],
        privacyRespectCount: Number(parsed.privacyRespectCount) || 0,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
    }
  } catch {
    // ignore corrupt/missing store and initialize cleanly
  }
  return {
    visits: [],
    searches: [],
    crawlers: [],
    privacyRespectCount: 0,
    updatedAt: new Date().toISOString(),
  };
}

function saveStore(store: VisitorStoreFile, storePath = DEFAULT_STORE_PATH): void {
  try {
    fs.mkdirSync(path.dirname(storePath), { recursive: true });
    store.updatedAt = new Date().toISOString();
    const tmpPath = `${storePath}.tmp-${process.pid}`;
    fs.writeFileSync(tmpPath, JSON.stringify(store), 'utf8');
    fs.renameSync(tmpPath, storePath);
  } catch {
    // non-fatal telemetry write failure
  }
}

export function detectSearchCrawler(userAgent: string | undefined): string | null {
  if (!userAgent) return null;
  const ua = userAgent.toLowerCase();
  if (ua.includes('google-inspectiontool')) return 'Google-InspectionTool';
  if (ua.includes('googlebot-image')) return 'Googlebot-Image';
  if (ua.includes('googlebot-video')) return 'Googlebot-Video';
  if (ua.includes('google-extended')) return 'Google-Extended';
  if (ua.includes('googlebot')) return 'Googlebot';
  if (ua.includes('adsbot-google')) return 'AdsBot-Google';
  if (ua.includes('mediapartners-google')) return 'AdSense-Crawler';
  if (ua.includes('bingbot') || ua.includes('msnbot')) return 'Bingbot';
  if (ua.includes('duckduckbot')) return 'DuckDuckBot';
  if (ua.includes('applebot-extended')) return 'Applebot-Extended';
  if (ua.includes('applebot')) return 'Applebot';
  if (ua.includes('yandexbot')) return 'YandexBot';
  if (ua.includes('baiduspider')) return 'Baiduspider';
  if (ua.includes('sogou')) return 'SogouSpider';
  if (ua.includes('slurp')) return 'Yahoo-Slurp';
  if (ua.includes('oai-searchbot')) return 'OAI-SearchBot';
  if (ua.includes('chatgpt-user')) return 'ChatGPT-User';
  if (ua.includes('gptbot')) return 'GPTBot';
  if (ua.includes('claudebot') || ua.includes('claude-web') || ua.includes('anthropic-ai')) return 'ClaudeBot';
  if (ua.includes('perplexitybot') || ua.includes('perplexity-user')) return 'PerplexityBot';
  if (ua.includes('meta-externalagent') || ua.includes('meta-externalfetcher')) return 'Meta-AI-Bot';
  if (ua.includes('mistralai-user')) return 'MistralAI-User';
  if (ua.includes('cohere-ai')) return 'Cohere-AI';
  if (ua.includes('amazonbot')) return 'Amazonbot';
  if (ua.includes('bytespider')) return 'Bytespider';
  if (ua.includes('diffbot')) return 'Diffbot';
  if (ua.includes('youbot')) return 'YouBot';
  if (ua.includes('ccbot')) return 'CCBot';
  return null;
}

export function parseUserAgent(userAgent: string | undefined): {
  browser: string;
  os: string;
  deviceType: DeviceCategory;
} {
  const ua = (userAgent || '').trim();
  const lower = ua.toLowerCase();

  if (detectSearchCrawler(ua) || /\b(bot|crawler|spider|curl|wget|headless)\b/i.test(ua)) {
    if (lower.includes('headlesschrome') || lower.includes('playwright')) {
      // keep normal browser classification when testing in headless chromium unless explicit search crawler
    } else if (detectSearchCrawler(ua)) {
      return { browser: detectSearchCrawler(ua) || 'Bot', os: 'Crawler', deviceType: 'Bot' };
    }
  }

  let browser = 'Other';
  if (lower.includes('edg/') || lower.includes('edga/') || lower.includes('edgios/')) {
    browser = 'Edge';
  } else if (lower.includes('opr/') || lower.includes('opera')) {
    browser = 'Opera';
  } else if (lower.includes('samsungbrowser')) {
    browser = 'Samsung Internet';
  } else if (lower.includes('firefox/') || lower.includes('fxios/')) {
    browser = 'Firefox';
  } else if (lower.includes('chrome/') || lower.includes('crios/')) {
    browser = 'Chrome';
  } else if (lower.includes('safari/') && !lower.includes('chrome/') && !lower.includes('crios/')) {
    browser = 'Safari';
  }

  let os = 'Other';
  if (lower.includes('iphone') || lower.includes('ipad') || lower.includes('ipod')) {
    os = 'iOS';
  } else if (lower.includes('android')) {
    os = 'Android';
  } else if (lower.includes('windows')) {
    os = 'Windows';
  } else if (lower.includes('mac os x') || lower.includes('macintosh')) {
    os = 'macOS';
  } else if (lower.includes('cros')) {
    os = 'ChromeOS';
  } else if (lower.includes('linux')) {
    os = 'Linux';
  }

  let deviceType: DeviceCategory = 'Desktop';
  if (lower.includes('ipad') || lower.includes('tablet') || (lower.includes('android') && !lower.includes('mobile'))) {
    deviceType = 'Tablet';
  } else if (lower.includes('mobile') || lower.includes('iphone') || lower.includes('android')) {
    deviceType = 'Mobile';
  }

  return { browser, os, deviceType };
}

function normalizeIpCandidate(raw: string | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let ip = raw.trim();
  if (!ip) return null;
  if (ip.startsWith('[')) {
    const closeIdx = ip.indexOf(']');
    if (closeIdx > 0) ip = ip.slice(1, closeIdx);
  } else if (ip.includes('.') && ip.includes(':')) {
    // Strip IPv4 port (e.g. 203.0.113.5:43123) or IPv6-mapped IPv4 prefix (::ffff:203.0.113.5)
    if (ip.toLowerCase().startsWith('::ffff:')) {
      ip = ip.slice(7);
    } else {
      const parts = ip.split(':');
      if (parts.length === 2 && /^\d+$/.test(parts[1])) {
        ip = parts[0];
      }
    }
  }
  return net.isIP(ip) !== 0 ? ip : null;
}

function isPrivateOrLoopbackIp(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::') return true;
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
  if (net.isIPv4(ip)) {
    const octets = ip.split('.').map(Number);
    const [a, b] = octets;
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 169 && b === 254) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  }
  return false;
}

export function extractClientIpFromRequest(
  headers: Record<string, string | string[] | undefined>,
  remoteIp?: string
): string | undefined {
  const candidates: string[] = [];
  const pushVal = (val: string | string[] | undefined) => {
    if (!val) return;
    const str = Array.isArray(val) ? val.join(',') : val;
    for (const part of str.split(',')) {
      const normalized = normalizeIpCandidate(part);
      if (normalized) candidates.push(normalized);
    }
  };

  pushVal(headers['cf-connecting-ip']);
  pushVal(headers['true-client-ip']);
  pushVal(headers['x-real-ip']);
  pushVal(headers['x-forwarded-for']);
  pushVal(remoteIp);

  const firstPublic = candidates.find((ip) => !isPrivateOrLoopbackIp(ip));
  return firstPublic || candidates[0];
}

function resolveCountryName(code: string, geoName?: string): string {
  if (geoName && geoName.trim()) return geoName.trim();
  if (COUNTRY_NAMES[code]) return COUNTRY_NAMES[code];
  try {
    const display = new Intl.DisplayNames(['en'], { type: 'region' }).of(code);
    if (display) return display;
  } catch {
    // ignore unsupported region code
  }
  return code;
}

export function resolveCountryFromRequest(
  headers: Record<string, string | string[] | undefined>,
  clientIp?: string
): { countryCode: string; countryName: string; countrySource: CountrySource } {
  // 1. Trusted CDN / reverse-proxy geo headers
  const headerKeys = [
    'cf-ipcountry',
    'x-vercel-ip-country',
    'x-appengine-country',
    'x-country-code',
    'x-geo-country',
  ];

  for (const key of headerKeys) {
    const rawVal = headers[key];
    const strVal = Array.isArray(rawVal) ? rawVal[0] : rawVal;
    if (typeof strVal === 'string') {
      const code = strVal.trim().toUpperCase();
      if (/^[A-Z]{2}$/.test(code) && code !== 'XX' && code !== 'ZZ' && code !== 'T1') {
        return {
          countryCode: code,
          countryName: resolveCountryName(code),
          countrySource: 'geo-header',
        };
      }
    }
  }

  // 2. Offline in-memory IP geolocation (raw IP is NEVER persisted to disk)
  const resolvedIp = extractClientIpFromRequest(headers, clientIp);
  if (resolvedIp && !isPrivateOrLoopbackIp(resolvedIp)) {
    const geo = geoip.lookup(resolvedIp);
    if (geo?.country) {
      const code = geo.country.trim().toUpperCase();
      return {
        countryCode: code,
        countryName: resolveCountryName(code, geo.name),
        countrySource: 'ip-lookup',
      };
    }
    return {
      countryCode: 'UNKNOWN',
      countryName: 'Unresolved Public IP',
      countrySource: 'unknown',
    };
  }

  // Never guess Country from browser Accept-Language
  return {
    countryCode: 'LOCAL',
    countryName: 'Local / Private IP',
    countrySource: 'unknown',
  };
}

export function extractPrimaryLanguage(acceptLanguage: string | undefined): string {
  if (!acceptLanguage) return 'en';
  const first = acceptLanguage.split(',')[0]?.split(';')[0]?.trim();
  if (!first) return 'en';
  return first.slice(0, 12);
}

export function sanitizePath(rawPath: string | undefined): string {
  if (!rawPath || typeof rawPath !== 'string') return '/';
  const cleaned = rawPath.split('?')[0].split('#')[0].trim().slice(0, 140);
  if (!cleaned.startsWith('/')) return '/';
  // Never store tokens or email strings in path analytics
  if (cleaned.includes('@') || /token|secret|password/i.test(cleaned)) return '/redacted';
  return cleaned || '/';
}

export function extractRouteIntent(routePath: string): string | undefined {
  const clean = sanitizePath(routePath).toLowerCase();
  if (clean === '/' || clean.startsWith('/admin') || clean.startsWith('/dashboard') || clean.startsWith('/login') || clean.startsWith('/register')) {
    return undefined;
  }
  const pairMatch = clean.match(/^\/([a-z0-9]+)-to-([a-z0-9]+)$/);
  if (pairMatch) {
    return `${pairMatch[1]} to ${pairMatch[2]}`;
  }
  const convMatch = clean.match(/^\/([a-z0-9]+)-converter$/);
  if (convMatch) {
    return `${convMatch[1]} converter`;
  }
  const toolSlug = clean.replace(/^\//, '').replace(/-/g, ' ');
  if (toolSlug.length >= 3 && toolSlug.length <= 50 && !toolSlug.includes('/')) {
    return toolSlug;
  }
  return undefined;
}

export function parseReferralAndKeyword(params: {
  referrer?: string;
  selfHost?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  urlQuery?: string;
}): {
  referrerDomain: string;
  channel: TrafficChannel;
  keyword?: string;
  keywordSource?: KeywordSource;
} {
  let referrerDomain = 'Direct';
  let channel: TrafficChannel = 'Direct';
  let keyword: string | undefined;
  let keywordSource: KeywordSource | undefined;

  const cleanTerm = (val: string | undefined): string | undefined => {
    if (!val) return undefined;
    const t = val.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (t.length < 2 || t.includes('@')) return undefined;
    return t;
  };

  const utmTerm = cleanTerm(params.utmTerm);
  const urlQuery = cleanTerm(params.urlQuery);
  if (utmTerm) {
    keyword = utmTerm;
    keywordSource = 'utm-term';
  } else if (urlQuery) {
    keyword = urlQuery;
    keywordSource = 'url-query';
  }

  if (params.referrer && typeof params.referrer === 'string' && /^https?:\/\//i.test(params.referrer)) {
    try {
      const parsed = new URL(params.referrer);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      const cleanSelf = (params.selfHost || '').toLowerCase().replace(/^www\./, '').split(':')[0];

      if (host && host !== cleanSelf) {
        referrerDomain = host.slice(0, 80);

        // Extract unmasked query from search referrers if present
        const refQuery = cleanTerm(
          parsed.searchParams.get('q') ||
            parsed.searchParams.get('p') ||
            parsed.searchParams.get('query') ||
            parsed.searchParams.get('wd') ||
            undefined
        );
        if (!keyword && refQuery) {
          keyword = refQuery;
          keywordSource = 'referrer-query';
        }

        if (SEARCH_ENGINE_DOMAINS.some((d) => host.includes(d))) {
          channel = 'Organic Search';
        } else if (SOCIAL_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) {
          channel = 'Social';
        } else {
          channel = 'Referral';
        }
      }
    } catch {
      // malformed referrer ignored safely
    }
  }

  if (params.utmSource || params.utmMedium || params.utmCampaign) {
    channel = 'Campaign';
    if (referrerDomain === 'Direct' && params.utmSource) {
      referrerDomain = params.utmSource.trim().slice(0, 60);
    }
  }

  return { referrerDomain, channel, keyword, keywordSource };
}

export function buildDailyEphemeralSessionHash(
  clientIp: string | undefined,
  userAgent: string | undefined,
  dayIso = new Date().toISOString().slice(0, 10)
): string {
  // Mask last octet/block so raw IP is never even hashed directly, and salt rotates every UTC day
  const rawIp = (clientIp || 'local').split(',')[0].trim();
  const maskedPrefix = rawIp.includes('.')
    ? rawIp.split('.').slice(0, 3).join('.')
    : rawIp.split(':').slice(0, 4).join(':');
  return crypto
    .createHmac('sha256', `${SERVER_EPHEMERAL_KEY}:${dayIso}`)
    .update(`${maskedPrefix}|${(userAgent || '').slice(0, 120)}`)
    .digest('hex')
    .slice(0, 16);
}

export function recordVisitorHit(
  input: {
    path: string;
    entryPath?: string;
    referrer?: string;
    selfHost?: string;
    headers: Record<string, string | string[] | undefined>;
    userAgent?: string;
    clientIp?: string;
    acceptLanguage?: string;
    timezoneRegion?: string;
    viewportClass?: 'desktop' | 'tablet' | 'mobile';
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    utmTerm?: string;
    urlQuery?: string;
    optedOut?: boolean;
  },
  storePath = DEFAULT_STORE_PATH
): { recorded: boolean; dntHonored: boolean } {
  const ua = input.userAgent || (typeof input.headers['user-agent'] === 'string' ? input.headers['user-agent'] : '');
  const crawler = detectSearchCrawler(ua);
  if (crawler) {
    recordCrawlerHit(crawler, input.path, 200, storePath);
    return { recorded: true, dntHonored: false };
  }

  const dntHeader = String(input.headers['dnt'] || '').trim() === '1';
  const gpcHeader = String(input.headers['sec-gpc'] || '').trim() === '1';
  const dntHonored = Boolean(input.optedOut || dntHeader || gpcHeader);

  const store = loadStore(storePath);
  if (dntHonored) {
    store.privacyRespectCount += 1;
    saveStore(store, storePath);
    return { recorded: false, dntHonored: true };
  }

  const cleanPath = sanitizePath(input.path);
  const cleanEntryPath = sanitizePath(input.entryPath || cleanPath);
  const resolvedIp = extractClientIpFromRequest(input.headers, input.clientIp);
  const { browser, os, deviceType } = parseUserAgent(ua);
  const { countryCode, countryName, countrySource } = resolveCountryFromRequest(
    input.headers,
    resolvedIp
  );
  const { referrerDomain, channel, keyword, keywordSource } = parseReferralAndKeyword({
    referrer: input.referrer,
    selfHost: input.selfHost,
    utmSource: input.utmSource,
    utmMedium: input.utmMedium,
    utmCampaign: input.utmCampaign,
    utmTerm: input.utmTerm,
    urlQuery: input.urlQuery,
  });

  const cleanTz =
    typeof input.timezoneRegion === 'string' && /^[A-Za-z_]+\/[A-Za-z_/-]+$/.test(input.timezoneRegion)
      ? input.timezoneRegion.slice(0, 48)
      : undefined;

  const event: VisitorEventRecord = {
    id: `vis_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    sessionHash: buildDailyEphemeralSessionHash(resolvedIp, ua),
    path: cleanPath,
    entryPath: cleanEntryPath,
    countryCode,
    countryName,
    countrySource,
    browser,
    os,
    deviceType,
    language: extractPrimaryLanguage(
      input.acceptLanguage || (typeof input.headers['accept-language'] === 'string' ? input.headers['accept-language'] : undefined)
    ),
    timezoneRegion: cleanTz,
    viewportClass: input.viewportClass,
    referrerDomain,
    channel,
    utmSource: input.utmSource?.trim().slice(0, 40) || undefined,
    utmMedium: input.utmMedium?.trim().slice(0, 40) || undefined,
    utmCampaign: input.utmCampaign?.trim().slice(0, 60) || undefined,
    keyword,
    keywordSource,
    landingIntent: extractRouteIntent(cleanEntryPath) || extractRouteIntent(cleanPath),
    dntHonored: false,
  };

  store.visits.unshift(event);
  if (store.visits.length > MAX_VISITS) {
    store.visits.length = MAX_VISITS;
  }
  saveStore(store, storePath);
  return { recorded: true, dntHonored: false };
}

export function recordOnSiteSearchKeyword(
  rawQuery: string,
  headers: Record<string, string | string[] | undefined>,
  optedOut = false,
  storePath = DEFAULT_STORE_PATH
): boolean {
  const dntHeader = String(headers['dnt'] || '').trim() === '1';
  const gpcHeader = String(headers['sec-gpc'] || '').trim() === '1';
  if (optedOut || dntHeader || gpcHeader) return false;

  const clean = (rawQuery || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 60);
  if (clean.length < 2 || clean.includes('@')) return false;

  const store = loadStore(storePath);
  store.searches.unshift({
    id: `srch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    query: clean,
    source: 'catalog-search',
  });
  if (store.searches.length > MAX_SEARCHES) {
    store.searches.length = MAX_SEARCHES;
  }
  saveStore(store, storePath);
  return true;
}

export function recordCrawlerHit(
  botName: string,
  rawPath: string,
  statusCode = 200,
  storePath = DEFAULT_STORE_PATH
): void {
  const store = loadStore(storePath);
  store.crawlers.unshift({
    id: `bot_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    botName: botName.slice(0, 48),
    path: sanitizePath(rawPath),
    statusCode,
  });
  if (store.crawlers.length > MAX_CRAWLERS) {
    store.crawlers.length = MAX_CRAWLERS;
  }
  saveStore(store, storePath);
}

export function getVisitorTelemetryPayload(storePath = DEFAULT_STORE_PATH): {
  visits: VisitorEventRecord[];
  searches: SearchEventRecord[];
  crawlers: CrawlerHitRecord[];
  privacyRespectCount: number;
} {
  const store = loadStore(storePath);
  return {
    visits: store.visits.slice(0, 1500),
    searches: store.searches.slice(0, 500),
    crawlers: store.crawlers.slice(0, 300),
    privacyRespectCount: store.privacyRespectCount,
  };
}
