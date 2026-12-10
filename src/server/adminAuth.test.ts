import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  AdminAuthError,
  checkAdminLoginRateLimit,
  claimAdminCredentials,
  clearAdminLoginFailures,
  getAdminAuthMode,
  getAdminSession,
  loginAdminWithCredentials,
  recordAdminLoginFailure,
  resetAdminAuthForTest,
  revokeAdminSession,
  setAdminStoreDirForTest,
  updateClaimedAdminCredentials,
} from './adminAuth';

let tempDir = '';

test.beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-admin-auth-test-'));
  delete process.env.ADMIN_PASSCODE;
  delete process.env.ADMIN_PASSWORD;
  delete process.env.ADMIN_USERNAME;
  delete process.env.ADMIN_SESSION_SECRET;
  resetAdminAuthForTest();
  setAdminStoreDirForTest(tempDir);
});

test.afterEach(() => {
  delete process.env.ADMIN_PASSCODE;
  delete process.env.ADMIN_PASSWORD;
  delete process.env.ADMIN_USERNAME;
  delete process.env.ADMIN_SESSION_SECRET;
  resetAdminAuthForTest();
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('first-run admin claim hashes credentials securely and allows subsequent login', () => {
  assert.equal(getAdminAuthMode(), 'unclaimed');

  const claimed = claimAdminCredentials('admin', 'my-secure-admin-pass-99');
  assert.equal(claimed.username, 'admin');
  assert.equal(claimed.mode, 'claimed');
  assert.equal(getAdminAuthMode(), 'claimed');

  const login = loginAdminWithCredentials('admin', 'my-secure-admin-pass-99');
  const session = getAdminSession(login.token);
  assert.equal(session?.username, 'admin');
  assert.equal(session?.mode, 'claimed');

  revokeAdminSession(login.token);
  assert.equal(getAdminSession(login.token), null);
});

test('standalone admin login verifies password, manages sessions, and rotates credentials cleanly', () => {
  claimAdminCredentials('admin', 'initial-secret-99');

  const initialLogin = loginAdminWithCredentials('admin', 'initial-secret-99');
  assert.equal(initialLogin.username, 'admin');

  updateClaimedAdminCredentials('initial-secret-99', 'rotated-secret-88');

  assert.throws(
    () => loginAdminWithCredentials('admin', 'initial-secret-99'),
    (err: unknown) => err instanceof AdminAuthError && err.statusCode === 401
  );

  const loginRotated = loginAdminWithCredentials('admin', 'rotated-secret-88');
  assert.equal(getAdminSession(loginRotated.token)?.username, 'admin');

  revokeAdminSession(loginRotated.token);
  assert.equal(getAdminSession(loginRotated.token), null);
});

test('configured environment passcode overrides claimed fallback hash', () => {
  process.env.ADMIN_USERNAME = 'owner_root';
  process.env.ADMIN_PASSCODE = 'env-override-pass';

  assert.equal(getAdminAuthMode(), 'env');
  assert.throws(
    () => loginAdminWithCredentials('admin', '111111'),
    (err: unknown) => err instanceof AdminAuthError && err.statusCode === 401
  );

  const envLogin = loginAdminWithCredentials('owner_root', 'env-override-pass');
  assert.equal(envLogin.mode, 'env');
  assert.equal(envLogin.username, 'owner_root');
});


test('environment sessions validate across isolated serverless instances', () => {
  process.env.ADMIN_USERNAME = 'owner_root';
  process.env.ADMIN_PASSCODE = 'env-override-pass';
  process.env.ADMIN_SESSION_SECRET = 'test-session-secret-that-is-at-least-32-bytes';

  const login = loginAdminWithCredentials('owner_root', 'env-override-pass');
  assert.match(login.token, /^cc_adm_env_/);
  assert.equal(getAdminSession(login.token)?.mode, 'env');

  // Clearing the process-local cache models a new Vercel instance.
  setAdminStoreDirForTest(path.join(tempDir, 'new-instance'));
  const session = getAdminSession(login.token);
  assert.equal(session?.username, 'owner_root');
  assert.equal(session?.mode, 'env');

  const tampered = `${login.token.slice(0, -1)}${login.token.endsWith('A') ? 'B' : 'A'}`;
  assert.equal(getAdminSession(tampered), null);
});

test('rate limiter blocks repeated failed admin logins per IP', () => {
  const ip = '203.0.113.9';
  for (let i = 0; i < 10; i++) {
    assert.equal(checkAdminLoginRateLimit(ip).allowed, true);
    recordAdminLoginFailure(ip);
  }
  const blocked = checkAdminLoginRateLimit(ip);
  assert.equal(blocked.allowed, false);
  clearAdminLoginFailures(ip);
  assert.equal(checkAdminLoginRateLimit(ip).allowed, true);
});
