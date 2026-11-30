import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import {
  AuthValidationError,
  PRIMARY_ADMIN_EMAIL,
  isAdminEmail,
  isValidEmailAddress,
  registerPendingEmailUser,
  refreshVerificationChallenge,
  verifyEmailByToken,
  verifyEmailByCode,
  loginUser,
  loginWithVerifiedFirebaseToken,
  loginWithVerifiedGoogleToken,
  getUserByToken,
  getUserByApiKey,
  revokeSession,
  regenerateUserApiKey,
  updateUserAccount,
  addUserPreset,
  deleteUserPreset,
  addUserWebhook,
  deleteUserWebhook,
  markWebhookTriggered,
  recordUserConversion,
  buildUserActivityBuckets,
  listAllUsersForAdmin,
  setUserRoleByAdmin,
  setUserDisabledByAdmin,
  verifyUserByAdmin,
  deleteUserByAdmin,
} from './auth';
import { getPlatformSettings, updatePlatformSettings } from './settings';

const createdTestUserIds: string[] = [];

test.after(() => {
  for (const id of createdTestUserIds) {
    try {
      deleteUserByAdmin('test_cleanup_runner', id);
    } catch {
      // already deleted or missing
    }
  }
});

test('email validation enforces valid RFC-style format and rejects malformed addresses', () => {
  assert.equal(isValidEmailAddress('valid.user@example.com'), true);
  assert.equal(isValidEmailAddress('not-an-email'), false);
  assert.equal(isValidEmailAddress('a@b'), false);
  assert.equal(isValidEmailAddress('foo@bar.c'), false);
  assert.equal(isValidEmailAddress('foo..bar@example.com'), false);
  assert.equal(isValidEmailAddress('user@-invalid.com'), false);
  assert.equal(isValidEmailAddress(''), false);

  assert.throws(
    () => registerPendingEmailUser('not-an-email', 'SecretPassword123'),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 400
  );
  assert.throws(
    () => loginUser('not-an-email', 'SecretPassword123'),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 400
  );
});

test('email signup requires real verification before loginUser issues any session', () => {
  const testEmail = `pending_${Date.now()}@example.com`;
  const reg = registerPendingEmailUser(testEmail, 'SecretPassword123', 'pendinguser');
  createdTestUserIds.push(reg.user.id);

  assert.equal(reg.user.email, testEmail);
  assert.equal(reg.user.emailVerified, false);
  assert.match(reg.verificationCode, /^\d{6}$/);
  assert.ok(reg.verificationToken.length >= 32);

  // Unverified user MUST be rejected with 403 EMAIL_NOT_VERIFIED
  assert.throws(
    () => loginUser(testEmail, 'SecretPassword123'),
    (err: unknown) =>
      err instanceof AuthValidationError &&
      err.statusCode === 403 &&
      err.code === 'EMAIL_NOT_VERIFIED'
  );

  // Wrong OTP code is rejected with 401
  assert.throws(
    () => verifyEmailByCode(testEmail, '000000'),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 401
  );

  // Valid 6-digit OTP activates the account and issues session
  const verified = verifyEmailByCode(testEmail, reg.verificationCode);
  assert.equal(verified.user.emailVerified, true);
  assert.ok(verified.token.startsWith('cc_sess_'));
  assert.equal(getUserByToken(verified.token)?.email, testEmail);

  // Verified user can now sign in normally
  const loggedIn = loginUser(testEmail, 'SecretPassword123');
  assert.equal(loggedIn.user.id, reg.user.id);

  // Wrong password still rejected
  assert.throws(
    () => loginUser(testEmail, 'WrongPassword!'),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 401
  );
});

test('email verification link token verification and challenge refresh work securely', () => {
  const testEmail = `tokenlink_${Date.now()}@example.com`;
  const reg1 = registerPendingEmailUser(testEmail, 'Pass123456');
  createdTestUserIds.push(reg1.user.id);

  // Cooldown enforced immediately after sending
  assert.throws(
    () => refreshVerificationChallenge(testEmail),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 429
  );

  // Refresh ignoring cooldown invalidates old token & mints new token
  const reg2 = refreshVerificationChallenge(testEmail, true);
  assert.throws(
    () => verifyEmailByToken(reg1.verificationToken),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 401
  );

  const verified = verifyEmailByToken(reg2.verificationToken);
  assert.equal(verified.user.emailVerified, true);
  assert.equal(getUserByToken(verified.token)?.id, reg1.user.id);
});

test('Firebase Google token verification enforces API key, JWT shape, verified email, and issues server session', async () => {
  await assert.rejects(
    () => loginWithVerifiedFirebaseToken('header.payload.sig', ''),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 503
  );

  await assert.rejects(
    () => loginWithVerifiedFirebaseToken('bad-token', 'AIzaFakeApiKey'),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 400
  );

  await assert.rejects(
    () =>
      loginWithVerifiedFirebaseToken(
        'header.payload.sig',
        'AIzaFakeApiKey',
        (async () =>
          ({
            ok: true,
            json: async () => ({
              users: [
                {
                  localId: 'uid_unverified',
                  email: 'unverified@gmail.com',
                  emailVerified: false,
                },
              ],
            }),
          }) as Response) as typeof fetch
      ),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 401
  );

  const gmailAddress = `gmail_user_${Date.now()}@gmail.com`;
  const mockFirebaseFetcher = (async () =>
    ({
      ok: true,
      json: async () => ({
        users: [
          {
            localId: 'fb_uid_123',
            email: gmailAddress,
            emailVerified: true,
            displayName: 'Gmail Explorer',
            disabled: false,
          },
        ],
      }),
    }) as Response) as typeof fetch;

  const { user, token } = await loginWithVerifiedFirebaseToken(
    'header.payload.sig',
    'AIzaFakeApiKey',
    mockFirebaseFetcher
  );
  createdTestUserIds.push(user.id);

  assert.equal(user.email, gmailAddress);
  assert.equal(user.username, 'Gmail Explorer');
  assert.equal(user.emailVerified, true);
  assert.equal(user.provider, 'google');
  assert.equal(getUserByToken(token)?.email, gmailAddress);
});

test('Google auth requires server client ID and verifies ID token claims via tokeninfo', async () => {
  await assert.rejects(
    () => loginWithVerifiedGoogleToken('header.payload.sig', ''),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 503
  );

  await assert.rejects(
    () => loginWithVerifiedGoogleToken('not-a-jwt', 'client-123.apps.googleusercontent.com'),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 400
  );

  const googleEmail = `google_${Date.now()}@gmail.com`;
  const mockVerifiedFetcher = (async () =>
    ({
      ok: true,
      json: async () => ({
        aud: 'expected-client.apps.googleusercontent.com',
        sub: 'g_verified_123',
        email: googleEmail,
        email_verified: 'true',
        name: 'Google Explorer',
      }),
    }) as Response) as typeof fetch;

  const { user, token } = await loginWithVerifiedGoogleToken(
    'header.payload.sig',
    'expected-client.apps.googleusercontent.com',
    mockVerifiedFetcher
  );
  createdTestUserIds.push(user.id);

  assert.equal(user.email, googleEmail);
  assert.equal(user.emailVerified, true);
  assert.equal(user.provider, 'google');
  assert.equal(getUserByToken(token)?.email, googleEmail);
});

test('API keys, account updates, presets and webhooks work without retaining conversion history', () => {
  const email = `workspace_${Date.now()}@example.com`;
  const reg = registerPendingEmailUser(email, 'Pass123456', 'Original Name');
  createdTestUserIds.push(reg.user.id);

  // Unverified API key must NOT authorize calls
  assert.equal(getUserByApiKey(reg.user.apiKey), null);

  const { user, token } = verifyEmailByToken(reg.verificationToken);
  assert.equal(getUserByApiKey(user.apiKey)?.id, user.id);

  // API key rotation invalidates old key
  const newKey = regenerateUserApiKey(user.id);
  assert.notEqual(newKey, user.apiKey);
  assert.equal(getUserByApiKey(user.apiKey), null);
  assert.equal(getUserByApiKey(newKey)?.id, user.id);

  // Real account update (display name + password change)
  const updated = updateUserAccount(user.id, {
    username: 'Updated Name',
    currentPassword: 'Pass123456',
    newPassword: 'NewPass654321',
  });
  assert.equal(updated.username, 'Updated Name');
  assert.equal(loginUser(email, 'NewPass654321').user.id, user.id);

  // Real presets CRUD
  const preset = addUserPreset(user.id, {
    name: 'Clip Audio',
    fromFormat: 'mp4',
    toFormat: 'mp3',
  });
  assert.equal(preset.fromFormat, 'MP4');
  assert.equal(preset.toFormat, 'MP3');
  assert.equal(deleteUserPreset(user.id, preset.id).length, 0);

  // Real webhooks CRUD & test ping recording
  const hook = addUserWebhook(user.id, 'https://example.com/hook');
  assert.equal(hook.url, 'https://example.com/hook');
  markWebhookTriggered(user.id, hook.id, 200);
  const afterPing = getUserByToken(token)!;
  assert.equal(afterPing.webhooks[0].lastStatusCode, 200);
  assert.ok(typeof afterPing.webhooks[0].lastTriggeredAt === 'number');
  assert.equal(deleteUserWebhook(user.id, hook.id).length, 0);

  // Privacy contract: conversion metadata and individual activity are not retained.
  recordUserConversion(user.id, {
    filename: 'clip.mp4',
    fromFormat: 'MP4',
    toFormat: 'MP3',
    sizeBytes: 4096,
    success: true,
    durationMs: 120,
    engineUsed: 'ffmpeg',
  });

  const refreshed = getUserByToken(token)!;
  assert.equal(refreshed.successfulConversions, 0);
  assert.equal(refreshed.bytesConverted, 0);
  assert.equal(refreshed.conversionHistory.length, 0);
  assert.ok(!JSON.stringify(refreshed).includes('clip.mp4'));

  const buckets = buildUserActivityBuckets(refreshed, '24h');
  assert.equal(buckets.length, 12);
  assert.equal(
    buckets.reduce((acc, b) => acc + b.successful, 0),
    0
  );

  assert.equal(revokeSession(token), true);
  assert.equal(getUserByToken(token), null);
});

test('admin RBAC bootstraps primary admin, enforces guards, revokes sessions on suspension, and masks secrets', () => {
  assert.equal(isAdminEmail(PRIMARY_ADMIN_EMAIL), true);
  assert.equal(isAdminEmail('regular_user@example.com'), false);

  const actorReg = registerPendingEmailUser(`actor_${Date.now()}@example.com`, 'Pass123456', 'Actor');
  const targetReg = registerPendingEmailUser(`target_${Date.now()}@example.com`, 'Pass123456', 'Target');
  const unverifiedReg = registerPendingEmailUser(`unver_${Date.now()}@example.com`, 'Pass123456', 'Unver');
  createdTestUserIds.push(actorReg.user.id, targetReg.user.id, unverifiedReg.user.id);

  const actor = verifyEmailByToken(actorReg.verificationToken);
  const target = verifyEmailByToken(targetReg.verificationToken);

  // Regular verified users start with 'user' role
  assert.equal(actor.user.role, 'user');
  assert.equal(target.user.role, 'user');

  // Cannot promote unverified account to admin
  assert.throws(
    () => setUserRoleByAdmin(actor.user.id, unverifiedReg.user.id, 'admin'),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 400
  );

  // Verify user via admin and promote target to admin
  const verifiedUnver = verifyUserByAdmin(unverifiedReg.user.id);
  assert.equal(verifiedUnver.emailVerified, true);

  const promoted = setUserRoleByAdmin(actor.user.id, target.user.id, 'admin');
  assert.equal(promoted.role, 'admin');

  // Cannot self-demote or self-suspend or self-delete
  assert.throws(
    () => setUserRoleByAdmin(target.user.id, target.user.id, 'user'),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 400
  );
  assert.throws(
    () => setUserDisabledByAdmin(actor.user.id, actor.user.id, true),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 400
  );
  assert.throws(
    () => deleteUserByAdmin(actor.user.id, actor.user.id),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 400
  );

  // Suspending target immediately revokes their session and API key access and blocks login
  const suspended = setUserDisabledByAdmin(actor.user.id, target.user.id, true);
  assert.equal(suspended.disabled, true);
  assert.equal(getUserByToken(target.token), null);
  assert.equal(getUserByApiKey(target.user.apiKey), null);
  assert.throws(
    () => loginUser(target.user.email, 'Pass123456'),
    (err: unknown) => err instanceof AuthValidationError && err.statusCode === 403 && err.code === 'ACCOUNT_DISABLED'
  );

  // Reactivating restores login
  const reactivated = setUserDisabledByAdmin(actor.user.id, target.user.id, false);
  assert.equal(reactivated.disabled, false);
  assert.equal(loginUser(target.user.email, 'Pass123456').user.id, target.user.id);

  // listAllUsersForAdmin masks API keys and never returns password hashes
  const summaries = listAllUsersForAdmin();
  const found = summaries.find((u) => u.id === target.user.id)!;
  assert.ok(found.apiKeyPreview.includes('••••'));
  assert.equal('passwordHash' in found, false);

  // Clean up test accounts via deleteUserByAdmin
  deleteUserByAdmin(actor.user.id, target.user.id);
  assert.equal(listAllUsersForAdmin().some((u) => u.id === target.user.id), false);
});

test('platform settings persist cleanly and clamp bounds', () => {
  const tmpFile = path.join(os.tmpdir(), `cc-settings-test-${Date.now()}.json`);
  try {
    const initial = getPlatformSettings(tmpFile);
    assert.equal(initial.maxUploadMb, 150);
    assert.equal(initial.retentionMinutes, 15);
    assert.equal(initial.allowRegistration, true);
    assert.equal(initial.maintenanceMode, false);

    const updated = updatePlatformSettings(
      {
        maxUploadMb: 9999,
        retentionMinutes: 0,
        allowRegistration: false,
        maintenanceMode: true,
        announcementBanner: 'Scheduled window',
      },
      PRIMARY_ADMIN_EMAIL,
      tmpFile
    );
    assert.equal(updated.maxUploadMb, 500);
    assert.equal(updated.retentionMinutes, 1);
    assert.equal(updated.allowRegistration, false);
    assert.equal(updated.maintenanceMode, true);
    assert.equal(updated.announcementBanner, 'Scheduled window');
    assert.equal(updated.updatedBy, PRIMARY_ADMIN_EMAIL);

    const reloaded = getPlatformSettings(tmpFile);
    assert.equal(reloaded.maxUploadMb, 500);
    assert.equal(reloaded.maintenanceMode, true);
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
});

