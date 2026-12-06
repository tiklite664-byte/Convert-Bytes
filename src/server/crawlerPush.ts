import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { buildSitemapXml } from '../utils/seo';
import { resolveWritableDataDir } from './dataDir';

export class IndexNowInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IndexNowInputError';
  }
}

export interface PushEndpointResult {
  engine: string;
  endpoint: string;
  status: number;
  ok: boolean;
  message: string;
}

export interface CrawlerPushReport {
  timestamp: number;
  origin: string;
  urlsSubmitted: number;
  keyLocation: string;
  results: PushEndpointResult[];
}

const DATA_DIR = resolveWritableDataDir();
const KEY_FILE = path.join(DATA_DIR, 'cc-indexnow-key.txt');
// IndexNow verification keys are public by design; this fixed fallback keeps Vercel
// serverless instances consistent when writable storage is ephemeral.
const SERVERLESS_FALLBACK_KEY = '7ba9daf14dc12efbbb4a5bba6c9399d6';
const MAX_INDEXNOW_URLS = 10_000;
const HISTORY_FILE = path.join(DATA_DIR, 'cc-crawler-push.json');

export function getIndexNowKey(keyFilePath = KEY_FILE): string {
  if (process.env.INDEXNOW_KEY && /^[a-f0-9]{32}$/i.test(process.env.INDEXNOW_KEY.trim())) {
    return process.env.INDEXNOW_KEY.trim();
  }
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return SERVERLESS_FALLBACK_KEY;
  }
  try {
    if (fs.existsSync(keyFilePath)) {
      const existing = fs.readFileSync(keyFilePath, 'utf8').trim();
      if (/^[a-f0-9]{32}$/i.test(existing)) {
        return existing;
      }
    }
    const generated = crypto.randomBytes(16).toString('hex');
    fs.mkdirSync(path.dirname(keyFilePath), { recursive: true });
    fs.writeFileSync(keyFilePath, generated, 'utf8');
    return generated;
  } catch {
    return crypto.createHash('sha256').update(process.cwd()).digest('hex').slice(0, 32);
  }
}

export function getPriorityCrawlUrls(origin: string, limit = 250): string[] {
  const xml = buildSitemapXml(origin);
  const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)]
    .map((m) => m[1].replace(/&amp;/g, '&').trim())
    .filter(Boolean);
  return locs.slice(0, limit);
}

export function getLastCrawlerPushReport(historyFilePath = HISTORY_FILE): CrawlerPushReport | null {
  try {
    if (!fs.existsSync(historyFilePath)) return null;
    const raw = fs.readFileSync(historyFilePath, 'utf8');
    const parsed = JSON.parse(raw) as CrawlerPushReport;
    if (parsed && typeof parsed.timestamp === 'number' && Array.isArray(parsed.results)) {
      return parsed;
    }
  } catch {
    // ignore corrupt history
  }
  return null;
}

function saveCrawlerPushReport(report: CrawlerPushReport, historyFilePath = HISTORY_FILE): void {
  try {
    fs.mkdirSync(path.dirname(historyFilePath), { recursive: true });
    fs.writeFileSync(historyFilePath, JSON.stringify(report, null, 2), 'utf8');
  } catch {
    // non-fatal
  }
}

export async function pushCrawlersNow(
  origin: string,
  options?: {
    urls?: string[];
    fetchImpl?: typeof fetch;
    keyFilePath?: string;
    historyFilePath?: string;
  }
): Promise<CrawlerPushReport> {
  const cleanOrigin = new URL(origin).origin;
  const key = getIndexNowKey(options?.keyFilePath);
  const keyLocation = `${cleanOrigin}/${key}.txt`;
  const sitemapUrls = new Set(getPriorityCrawlUrls(cleanOrigin, Number.MAX_SAFE_INTEGER));
  const requestedUrls = options?.urls;
  if (!Array.isArray(requestedUrls) || requestedUrls.length === 0) {
    throw new IndexNowInputError('Provide one or more changed canonical URLs to notify.');
  }
  if (requestedUrls.length > MAX_INDEXNOW_URLS) {
    throw new IndexNowInputError(`Submit no more than ${MAX_INDEXNOW_URLS} URLs at a time.`);
  }
  if (Buffer.byteLength(JSON.stringify(requestedUrls), 'utf8') > 4 * 1024 * 1024) {
    throw new IndexNowInputError('The URL list is too large; split it into smaller submissions.');
  }
  const urlList = [...new Set(requestedUrls.map((value) => {
    if (typeof value !== 'string' || value.length > 2048) {
      throw new IndexNowInputError('Each submitted URL must be a valid canonical URL on this site.');
    }
    let parsed: URL;
    try {
      parsed = new URL(value.trim());
    } catch {
      throw new IndexNowInputError(`Invalid URL: ${value.slice(0, 120)}`);
    }
    if (parsed.origin !== cleanOrigin || parsed.username || parsed.password || parsed.hash) {
      throw new IndexNowInputError(`URL must be a canonical URL on ${cleanOrigin}: ${value.slice(0, 120)}`);
    }
    const canonicalUrl = parsed.toString();
    if (!sitemapUrls.has(canonicalUrl)) {
      throw new IndexNowInputError(`URL is not in the indexable sitemap: ${canonicalUrl}`);
    }
    return canonicalUrl;
  }))];
  const fetchFn = options?.fetchImpl || fetch;
  const host = new URL(cleanOrigin).host;

  // One IndexNow endpoint fans out notifications to participating engines. Do not
  // send duplicate notifications directly to Bing and Yandex as well.
  const indexNowEndpoints = [
    { engine: 'IndexNow participating search engines', endpoint: 'https://api.indexnow.org/indexnow' },
  ];

  const isLocalhost = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  const results: PushEndpointResult[] = [];

  for (const target of indexNowEndpoints) {
    if (isLocalhost) {
      results.push({
        engine: target.engine,
        endpoint: target.endpoint,
        status: 0,
        ok: false,
        message: 'Localhost origin cannot be verified externally by remote crawlers; trigger this on your public domain.',
      });
      continue;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetchFn(target.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          host,
          key,
          keyLocation,
          urlList,
        }),
        signal: controller.signal,
      });
      const ok = resp.status >= 200 && resp.status < 300;
      let detail = `HTTP ${resp.status}`;
      if (!ok) {
        try {
          const rawText = (await resp.text()).trim();
          if (rawText) {
            try {
              const parsed = JSON.parse(rawText) as { errorCode?: string; message?: string };
              if (parsed.errorCode === 'SiteVerificationNotCompleted') {
                detail = 'Public domain key verification pending — ensure the live site is publicly reachable (without dev-preview auth).';
              } else {
                detail = parsed.message || parsed.errorCode || rawText.slice(0, 140);
              }
            } catch {
              detail = `${detail}: ${rawText.slice(0, 140)}`;
            }
          }
        } catch {
          // ignore body read error
        }
      } else {
        detail = `Notification accepted for ${urlList.length} URL(s); indexing is not guaranteed.`;
      }
      results.push({
        engine: target.engine,
        endpoint: target.endpoint,
        status: resp.status,
        ok,
        message: detail,
      });
    } catch (err) {
      results.push({
        engine: target.engine,
        endpoint: target.endpoint,
        status: 0,
        ok: false,
        message: (err as Error).name === 'AbortError' ? 'Request timed out (8s)' : (err as Error).message,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  const report: CrawlerPushReport = {
    timestamp: Date.now(),
    origin: cleanOrigin,
    urlsSubmitted: urlList.length,
    keyLocation,
    results,
  };
  saveCrawlerPushReport(report, options?.historyFilePath);
  return report;
}
