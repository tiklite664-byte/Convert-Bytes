import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildDailyEphemeralSessionHash,
  detectSearchCrawler,
  extractRouteIntent,
  getVisitorTelemetryPayload,
  parseReferralAndKeyword,
  parseUserAgent,
  recordOnSiteSearchKeyword,
  recordVisitorHit,
  resolveCountryFromRequest,
} from './visitorAnalytics';

function makeTempStore(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-vis-test-'));
  return path.join(dir, 'visitors.json');
}

test('parseUserAgent classifies desktop/mobile browsers and OS cleanly', () => {
  const winChrome = parseUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
  );
  assert.equal(winChrome.browser, 'Chrome');
  assert.equal(winChrome.os, 'Windows');
  assert.equal(winChrome.deviceType, 'Desktop');

  const iosSafari = parseUserAgent(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
  );
  assert.equal(iosSafari.browser, 'Safari');
  assert.equal(iosSafari.os, 'iOS');
  assert.equal(iosSafari.deviceType, 'Mobile');

  const androidEdge = parseUserAgent(
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 EdgA/126.0.0.0'
  );
  assert.equal(androidEdge.browser, 'Edge');
  assert.equal(androidEdge.os, 'Android');
  assert.equal(androidEdge.deviceType, 'Mobile');
});

test('resolveCountryFromRequest resolves country strictly from CDN headers or real IP, never browser language', () => {
  const fromCf = resolveCountryFromRequest({ 'cf-ipcountry': 'ma', 'accept-language': 'en-US' });
  assert.equal(fromCf.countryCode, 'MA');
  assert.equal(fromCf.countryName, 'Morocco');
  assert.equal(fromCf.countrySource, 'geo-header');

  // Visitor in Morocco using an English (en-US) browser via reverse proxy x-forwarded-for
  const fromForwardedIp = resolveCountryFromRequest({
    'x-forwarded-for': '41.140.22.18, 10.0.0.5',
    'accept-language': 'en-US,en;q=0.9',
  });
  assert.equal(fromForwardedIp.countryCode, 'MA');
  assert.equal(fromForwardedIp.countryName, 'Morocco');
  assert.equal(fromForwardedIp.countrySource, 'ip-lookup');

  const fromDirectPublicIp = resolveCountryFromRequest({ 'accept-language': 'ar-MA' }, '8.8.8.8');
  assert.equal(fromDirectPublicIp.countryCode, 'US');
  assert.equal(fromDirectPublicIp.countrySource, 'ip-lookup');

  // Local/private IP never falls back to browser Accept-Language
  const localPrivate = resolveCountryFromRequest({ 'accept-language': 'fr-MA,en-US;q=0.8' }, '127.0.0.1');
  assert.equal(localPrivate.countryCode, 'LOCAL');
  assert.equal(localPrivate.countrySource, 'unknown');
});

test('parseReferralAndKeyword classifies channels, strips self-referrers, and extracts safe keywords', () => {
  const google = parseReferralAndKeyword({
    referrer: 'https://www.google.co.ma/search?q=pdf+to+jpg+free',
    selfHost: 'zeloconvert.ai.studio',
  });
  assert.equal(google.channel, 'Organic Search');
  assert.equal(google.referrerDomain, 'google.co.ma');
  assert.equal(google.keyword, 'pdf to jpg free');
  assert.equal(google.keywordSource, 'referrer-query');

  const selfRef = parseReferralAndKeyword({
    referrer: 'https://zeloconvert.ai.studio/pdf-to-jpg',
    selfHost: 'zeloconvert.ai.studio',
  });
  assert.equal(selfRef.channel, 'Direct');
  assert.equal(selfRef.referrerDomain, 'Direct');

  const utm = parseReferralAndKeyword({
    utmSource: 'newsletter',
    utmTerm: 'mp4 to mp3 converter',
  });
  assert.equal(utm.channel, 'Campaign');
  assert.equal(utm.keyword, 'mp4 to mp3 converter');
  assert.equal(utm.keywordSource, 'utm-term');
});

test('buildDailyEphemeralSessionHash masks raw IPs and rotates by day', () => {
  const day1 = buildDailyEphemeralSessionHash('192.168.1.44', 'Chrome/126', '2026-11-22');
  const day1SameSubnet = buildDailyEphemeralSessionHash('192.168.1.99', 'Chrome/126', '2026-11-22');
  const day2 = buildDailyEphemeralSessionHash('192.168.1.44', 'Chrome/126', '2026-11-23');
  assert.equal(day1, day1SameSubnet);
  assert.notEqual(day1, day2);
  assert.equal(day1.includes('192.168'), false);
});

test('recordVisitorHit respects DNT/GPC/opt-out, logs search crawlers separately, and tracks visits without raw IP', () => {
  const storePath = makeTempStore();

  // DNT visit is honored without creating a profile record
  const dntRes = recordVisitorHit(
    {
      path: '/pdf-to-jpg',
      headers: { dnt: '1', 'user-agent': 'Mozilla/5.0 Chrome/126' },
      clientIp: '102.50.10.22',
    },
    storePath
  );
  assert.equal(dntRes.recorded, false);
  assert.equal(dntRes.dntHonored, true);

  // Googlebot crawler is recorded cleanly in crawlers log
  assert.equal(detectSearchCrawler('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'), 'Googlebot');
  const botRes = recordVisitorHit(
    {
      path: '/mp4-to-mp3',
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' },
    },
    storePath
  );
  assert.equal(botRes.recorded, true);

  // Normal human visitor
  const humanRes = recordVisitorHit(
    {
      path: '/pdf-to-jpg',
      entryPath: '/pdf-to-jpg',
      referrer: 'https://www.google.com/',
      headers: {
        'cf-ipcountry': 'MA',
        'accept-language': 'ar-MA,fr;q=0.9',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36',
      },
      clientIp: '41.140.22.18',
      timezoneRegion: 'Africa/Casablanca',
      viewportClass: 'desktop',
    },
    storePath
  );
  assert.equal(humanRes.recorded, true);

  // On-site format search keyword
  const srch = recordOnSiteSearchKeyword('webp to png', {}, false, storePath);
  assert.equal(srch, true);

  const payload = getVisitorTelemetryPayload(storePath);
  assert.equal(payload.privacyRespectCount, 1);
  assert.equal(payload.crawlers.length, 1);
  assert.equal(payload.crawlers[0].botName, 'Googlebot');
  assert.equal(payload.visits.length, 1);
  assert.equal(payload.visits[0].countryCode, 'MA');
  assert.equal(payload.visits[0].channel, 'Organic Search');
  assert.equal(payload.visits[0].landingIntent, 'pdf to jpg');
  assert.equal(JSON.stringify(payload.visits[0]).includes('41.140.22.18'), false);
  assert.equal(payload.searches[0].query, 'webp to png');
  assert.equal(extractRouteIntent('/mp4-to-mp3'), 'mp4 to mp3');
});
