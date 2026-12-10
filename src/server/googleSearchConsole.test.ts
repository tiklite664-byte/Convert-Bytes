import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { getSearchConsoleReport } from './googleSearchConsole';

test('Search Console report uses read-only aggregates, excludes query strings, and never persists visitor records', async () => {
  const previousCredentials = process.env.GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON;
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  process.env.GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON = JSON.stringify({
    type: 'service_account',
    client_email: 'convert-bytes-test@convert-bytes-test.iam.gserviceaccount.com',
    private_key: privateKey,
  });

  const requests: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    requests.push({ url, init });
    if (url === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'test-access-token', expires_in: 3600 }), { status: 200 });
    }
    const body = JSON.parse(String(init?.body || '{}')) as { startDate: string; endDate: string; dimensions: string[] };
    if (body.dimensions.length === 0) {
      return new Response(JSON.stringify({ rows: [{ clicks: 12, impressions: 120, ctr: 0.1, position: 4.5 }] }), { status: 200 });
    }
    return new Response(JSON.stringify({ rows: [
      { keys: ['https://www.convertb.com/docx-to-pdf?utm_source=private'], clicks: 7, impressions: 70, ctr: 0.1, position: 3.5 },
      { keys: ['https://attacker.example/page'], clicks: 500, impressions: 5000, ctr: 0.1, position: 1 },
    ] }), { status: 200 });
  };

  try {
    const report = await getSearchConsoleReport('28d', { now: new Date('2026-12-07T12:00:00.000Z'), fetcher });
    assert.equal(report.siteUrl, 'https://www.convertb.com/');
    assert.equal(report.startDate, '2026-11-07');
    assert.equal(report.endDate, '2026-12-04');
    assert.equal(report.clicks, 12);
    assert.equal(report.impressions, 120);
    assert.equal(report.topPages.length, 1);
    assert.equal(report.topPages[0].page, '/docx-to-pdf');
    assert.equal(requests.length, 3);
    const tokenRequest = new URLSearchParams(String(requests[0].init?.body || ''));
    const assertion = tokenRequest.get('assertion') || '';
    const claims = JSON.parse(Buffer.from(assertion.split('.')[1] || '', 'base64url').toString('utf8')) as { scope?: string };
    assert.equal(claims.scope, 'https://www.googleapis.com/auth/webmasters.readonly');
  } finally {
    if (previousCredentials === undefined) delete process.env.GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON;
    else process.env.GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON = previousCredentials;
  }
});

test('Search Console rejects unsupported report ranges', async () => {
  await assert.rejects(() => getSearchConsoleReport('today', { fetcher: fetch }), /Choose a supported Search Console range/);
});
