import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  categorizeErrorReason,
  filterEventsByDateRange,
  recordConversionEvent,
  getAllConversionEvents,
  recordActiveConversionStart,
  recordActiveConversionEnd,
  getActiveConversions,
} from './conversionEvents';
import { checkEngineHealth } from './engineHealth';
import { getAdMetricsSummary, recordAdEvent } from './adsTracker';

function makeTempEventsFile(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-conv-test-'));
  return path.join(dir, 'events.json');
}

test('categorizeErrorReason maps raw errors to actionable causes and remedies', () => {
  const c1 = categorizeErrorReason('unsupported format webm-unknown');
  assert.equal(c1.cause, 'Unsupported format or codec profile');
  assert.ok(c1.remedy.length > 10);

  const c2 = categorizeErrorReason('Unexpected end of file / corrupted header');
  assert.equal(c2.cause, 'Corrupted or truncated file header');

  const c3 = categorizeErrorReason('Document is password protected');
  assert.equal(c3.cause, 'Password protected or DRM encrypted document');

  const c4 = categorizeErrorReason('File size limit exceeded');
  assert.equal(c4.cause, 'File size or memory buffer exceeded');
});

test('recordConversionEvent stores real events without synthetic failure bootstrapping or filenames', () => {
  const storePath = makeTempEventsFile();
  const initial = getAllConversionEvents(2000, storePath);
  assert.equal(initial.length, 0, 'Empty store must not synthesize fake hist-* conversions or errors');

  const event = recordConversionEvent(
    {
      fromFormat: 'pdf',
      toFormat: 'jpg',
      sizeBytes: 1048576,
      success: true,
      durationMs: 780,
      engineUsed: 'pdf-lib',
      isGuest: true,
    },
    storePath
  );

  assert.equal(event.fromFormat, 'PDF');
  assert.equal(event.toFormat, 'JPG');
  assert.equal(event.durationMs, 780);
  assert.equal(event.success, true);
  assert.equal(event.isGuest, true);
  // Privacy assertion: filename must NOT exist on the conversion event record
  assert.equal((event as unknown as Record<string, unknown>).filename, undefined);

  const updated = getAllConversionEvents(2000, storePath);
  assert.equal(updated.length, 1);
  assert.equal(updated.filter((e) => !e.success).length, 0);
});

test('conversion analytics never retain account identifiers', () => {
  const storePath = makeTempEventsFile();
  const event = recordConversionEvent({
    fromFormat: 'pdf', toFormat: 'jpg', sizeBytes: 123, success: true,
    durationMs: 10, engineUsed: 'test', userId: 'private-account-id',
  }, storePath);
  assert.equal(event.userId, undefined);
  assert.equal(event.isGuest, false);
  assert.ok(!fs.readFileSync(storePath, 'utf8').includes('private-account-id'));
  fs.writeFileSync(storePath, JSON.stringify([{ ...event, userId: 'old-id' }]));
  assert.equal(getAllConversionEvents(10, storePath)[0].userId, undefined);
});

test('active in-progress conversion tracking handles start, list, and end', () => {
  const testId = `test-job-${Date.now()}`;
  recordActiveConversionStart(testId, 'docx', 'pdf', 50000);

  const active = getActiveConversions();
  const match = active.find((a) => a.id === testId);
  assert.ok(match, 'Job must be tracked in active conversions');
  assert.equal(match.fromFormat, 'DOCX');
  assert.equal(match.toFormat, 'PDF');

  recordActiveConversionEnd(testId);
  const afterEnd = getActiveConversions();
  assert.equal(afterEnd.find((a) => a.id === testId), undefined);
});

test('filterEventsByDateRange correctly aggregates today, 7d, 30d with prior comparison', () => {
  const storePath = makeTempEventsFile();
  recordConversionEvent(
    {
      fromFormat: 'png',
      toFormat: 'webp',
      sizeBytes: 42000,
      success: true,
      durationMs: 310,
      engineUsed: 'sharp',
      isGuest: true,
    },
    storePath
  );
  const events = getAllConversionEvents(2000, storePath);
  assert.equal(events.length, 1);

  const todayData = filterEventsByDateRange(events, 'today');
  assert.equal(todayData.range, 'today');
  assert.equal(todayData.totalConversions, 1);
  assert.equal(todayData.failedConversions, 0);
  assert.equal(todayData.errorCauses.length, 0);

  const last7dData = filterEventsByDateRange(events, '7d');
  assert.equal(last7dData.range, '7d');
  assert.ok(Array.isArray(last7dData.rankedPairs));
  assert.ok(Array.isArray(last7dData.errorCauses));

  const last30dData = filterEventsByDateRange(events, '30d');
  assert.ok(last30dData.totalConversions >= last7dData.totalConversions);
});

test('checkEngineHealth reports status for all 6 core conversion engines across 99 formats', async () => {
  const report = await checkEngineHealth();
  assert.equal(report.totalEngines, 6);
  assert.equal(report.totalSupportedFormats, 99);
  assert.ok(report.healthyCount >= 5, `Expected at least 5 healthy engines, got ${report.healthyCount}`);

  const engineIds = report.engines.map((e) => e.id);
  assert.ok(engineIds.includes('sharp'));
  assert.ok(engineIds.includes('ffmpeg'));
  assert.ok(engineIds.includes('pdf'));
  assert.ok(engineIds.includes('office'));
  assert.ok(engineIds.includes('spreadsheet'));
  assert.ok(engineIds.includes('archive'));
});

test('adsTracker records impressions and clicks, calculating CTR and estimated earnings', () => {
  recordAdEvent('header', 'impression');
  recordAdEvent('header', 'impression');
  recordAdEvent('header', 'click');

  const summary = getAdMetricsSummary('ca-pub-test123');
  assert.ok(summary.totalImpressions >= 2);
  assert.ok(summary.totalClicks >= 1);
  assert.ok(summary.overallCtr > 0);
  assert.equal(summary.trackingStatus, 'active');
  assert.equal(summary.connectedAdSenseClient, 'ca-pub-test123');
});
