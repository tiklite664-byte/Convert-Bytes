import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveWritableDataDir } from './dataDir';

test('resolveWritableDataDir uses /tmp when VERCEL env is set', () => {
  const prevVercel = process.env.VERCEL;
  process.env.VERCEL = '1';
  try {
    const dir = resolveWritableDataDir('convertbytes-test-data');
    assert.equal(dir, path.join(os.tmpdir(), 'convertbytes-test-data'));
    assert.equal(fs.existsSync(dir), true);
  } finally {
    if (prevVercel === undefined) {
      delete process.env.VERCEL;
    } else {
      process.env.VERCEL = prevVercel;
    }
  }
});

test('resolveWritableDataDir returns a writable directory locally', () => {
  const prevVercel = process.env.VERCEL;
  const prevLambda = process.env.AWS_LAMBDA_FUNCTION_NAME;
  delete process.env.VERCEL;
  delete process.env.AWS_LAMBDA_FUNCTION_NAME;
  try {
    const dir = resolveWritableDataDir('convertbytes-test-local');
    assert.doesNotThrow(() => fs.accessSync(dir, fs.constants.W_OK));
  } finally {
    if (prevVercel !== undefined) process.env.VERCEL = prevVercel;
    if (prevLambda !== undefined) process.env.AWS_LAMBDA_FUNCTION_NAME = prevLambda;
  }
});
