import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { buildSitemapXml } from '../utils/seo';
import { resolveWritableDataDir } from './dataDir';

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
const HISTORY_FILE = path.join(DATA_DIR, 'cc-crawler-push.json');

export function getIndexNowKey(keyFilePath = KEY_FILE): string {
  if (process.env.INDEXNOW_KEY && /^[a-zA-Z0-9-]{8,128}$/.test(process.env.INDEXNOW_KEY.trim())) {
    return process.env.INDEXNOW_KEY.trim();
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
    fetchImpl?: typeof fetch;
    keyFilePath?: string;
    historyFilePath?: string;
  }
): Promise<CrawlerPushReport> {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const key = getIndexNowKey(options?.keyFilePath);
  const keyLocation = `${cleanOrigin}/${key}.txt`;
  const urlList = getPriorityCrawlUrls(cleanOrigin, 250);
  const fetchFn = options?.fetchImpl || fetch;
  const host = new URL(cleanOrigin).host;

  const indexNowEndpoints = [
    { engine: 'IndexNow Global (Bing / DuckDuckGo / ChatGPT)', endpoint: 'https://api.indexnow.org/indexnow' },
    { engine: 'Microsoft Bing IndexNow', endpoint: 'https://www.bing.com/indexnow' },
    { engine: 'Yandex IndexNow', endpoint: 'https://yandex.com/indexnow' },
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
        detail = `Accepted (${urlList.length} URLs queued)`;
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
