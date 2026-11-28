import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readStats, recordConversionStat } from './stats';

test('readStats returns honest non-inflated numeric counters', () => {
  const stats = readStats();
  assert.equal(typeof stats.filesConverted, 'number');
  assert.equal(typeof stats.bytesProcessed, 'number');
  assert.equal(stats.filesConverted >= 0, true);
  assert.equal(stats.bytesProcessed >= 0, true);
  assert.equal(stats.filesConverted < 1_000_000, true);
});

test('recordConversionStat increments counters cleanly from real baseline', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-stats-test-'));
  const tempStatsFile = path.join(tmpDir, 'stats.json');
  try {
    const initial = readStats(tempStatsFile);
    assert.equal(initial.filesConverted, 0);
    assert.equal(initial.bytesProcessed, 0);

    const updated = recordConversionStat(2048, tempStatsFile);
    assert.equal(updated.filesConverted, 1);
    assert.equal(updated.bytesProcessed, 2048);
    assert.equal(updated.sessionFilesConverted, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
