import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getIndexNowKey, getLastCrawlerPushReport, getPriorityCrawlUrls, pushCrawlersNow } from './crawlerPush';

test('getIndexNowKey generates stable 32-char hex key and getPriorityCrawlUrls returns valid sitemap URLs', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-push-test-'));
  const keyPath = path.join(dir, 'key.txt');

  const k1 = getIndexNowKey(keyPath);
  const k2 = getIndexNowKey(keyPath);
  assert.match(k1, /^[a-f0-9]{32}$/);
  assert.equal(k1, k2);

  const urls = getPriorityCrawlUrls('https://example.com', 50);
  assert.equal(urls.length, 50);
  assert.equal(urls[0], 'https://example.com/');
  assert.ok(urls.every((u) => u.startsWith('https://example.com/')));
});

test('pushCrawlersNow submits IndexNow payloads cleanly and persists real report', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-push-test2-'));
  const keyPath = path.join(dir, 'key.txt');
  const historyPath = path.join(dir, 'history.json');

  const capturedBodies: Array<{ endpoint: string; body: Record<string, unknown> }> = [];
  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const endpoint = typeof input === 'string' ? input : input.toString();
    const parsed = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    capturedBodies.push({ endpoint, body: parsed });
    return new Response('', { status: 202 });
  }) as typeof fetch;

  const sitemapUrls = getPriorityCrawlUrls('https://www.convertb.com', 2);
  const report = await pushCrawlersNow('https://www.convertb.com', {
    urls: [...sitemapUrls, sitemapUrls[0]],
    fetchImpl: mockFetch,
    keyFilePath: keyPath,
    historyFilePath: historyPath,
  });

  assert.equal(report.urlsSubmitted, 2);
  assert.equal(report.results.length, 1);
  assert.ok(report.results.every((r) => r.ok && r.status === 202));
  assert.equal(capturedBodies.length, 1);
  assert.equal(capturedBodies[0].body.host, 'www.convertb.com');
  assert.equal((capturedBodies[0].body.urlList as string[]).length, 2);

  const saved = getLastCrawlerPushReport(historyPath);
  assert.ok(saved);
  assert.equal(saved.urlsSubmitted, 2);
});


test('pushCrawlersNow rejects URLs outside the canonical sitemap before sending', async () => {
  let called = false;
  const mockFetch = (async () => {
    called = true;
    return new Response('', { status: 202 });
  }) as typeof fetch;
  await assert.rejects(
    pushCrawlersNow('https://www.convertb.com', {
      urls: ['https://example.org/page'],
      fetchImpl: mockFetch,
      keyFilePath: path.join(os.tmpdir(), 'cc-indexnow-reject-key.txt'),
    }),
    /canonical URL/,
  );
  assert.equal(called, false);
});
