import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type AdminAuthMode = 'env' | 'claimed' | 'unclaimed';

export interface AdminCredentialRecord {
  username: string;
  passwordHash: string;
  salt: string;
  claimedAt: number;
  updatedAt: number;
}

export interface AdminSessionRecord {
  token: string;
  username: string;
  mode: 'env' | 'claimed';
  createdAt: number;
  expiresAt: number;
}

export class AdminAuthError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 10;
const ENV_SESSION_TOKEN_PREFIX = 'cc_adm_env_';

function resolveDefaultDataDir(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return os.tmpdir();
  }
  const preferred = path.resolve(process.cwd(), '.data');
  try {
    fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    return os.tmpdir();
  }
}

let activeDataDir = resolveDefaultDataDir();
const adminSessions = new Map<string, AdminSessionRecord>();
const loginFailuresByIp = new Map<string, { count: number; resetAt: number }>();

function getCredentialFilePath(): string {
  return path.join(activeDataDir, 'cc-admin-credential.json');
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const bufA = sha256Buffer(a);
  const bufB = sha256Buffer(b);
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashAdminPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyScryptPassword(password: string, salt: string, storedHex: string): boolean {
  if (!salt || !storedHex) return false;
  const computed = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(storedHex, 'hex');
  if (computed.length !== stored.length) return false;
  return crypto.timingSafeEqual(computed, stored);
}

function readEnvCredentials(): { username: string; passcode: string } | null {
  const passcode = (process.env.ADMIN_PASSCODE || process.env.ADMIN_PASSWORD || '').trim();
  if (!passcode) return null;
  const username = (process.env.ADMIN_USERNAME || 'admin').trim() || 'admin';
  return { username, passcode };
}

function readClaimedRecord(): AdminCredentialRecord | null {
  try {
    const file = getCredentialFilePath();
    if (!fs.existsSync(file)) return null;
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<AdminCredentialRecord>;
    if (
      typeof raw.username === 'string' &&
      raw.username.trim().length > 0 &&
      typeof raw.passwordHash === 'string' &&
      raw.passwordHash.length === 128 &&
      typeof raw.salt === 'string' &&
      raw.salt.length >= 16
    ) {
      return {
        username: raw.username.trim(),
        passwordHash: raw.passwordHash,
        salt: raw.salt,
        claimedAt: Number(raw.claimedAt) || Date.now(),
        updatedAt: Number(raw.updatedAt) || Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeClaimedRecord(record: AdminCredentialRecord): void {
  fs.mkdirSync(activeDataDir, { recursive: true });
  fs.writeFileSync(getCredentialFilePath(), JSON.stringify(record, null, 2), 'utf8');
}

export function getAdminAuthMode(): AdminAuthMode {
  if (readEnvCredentials()) return 'env';
  if (readClaimedRecord()) return 'claimed';
  return 'unclaimed';
}

export function getAdminDefaultUsernameHint(): string {
  const envCred = readEnvCredentials();
  if (envCred) return envCred.username;
  const claimed = readClaimedRecord();
  if (claimed) return claimed.username;
  return 'admin';
}

function getEnvSessionSigningSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim() || '';
  return secret.length >= 32 ? secret : null;
}

function signEnvSessionPayload(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}

function issueAdminSession(username: string, mode: 'env' | 'claimed'): AdminSessionRecord {
  const now = Date.now();
  // Prune expired process-local sessions used for claimed/local credentials.
  for (const [key, sess] of adminSessions.entries()) {
    if (sess.expiresAt <= now) adminSessions.delete(key);
  }
  const expiresAt = now + ADMIN_SESSION_TTL_MS;
  const signingSecret = mode === 'env' ? getEnvSessionSigningSecret() : null;
  let token: string;
  if (signingSecret) {
    // Environment-managed sessions must validate across independent Vercel instances.
    const payload = Buffer.from(JSON.stringify({
      username,
      createdAt: now,
      expiresAt,
      nonce: crypto.randomBytes(16).toString('hex'),
    })).toString('base64url');
    token = `${ENV_SESSION_TOKEN_PREFIX}${payload}.${signEnvSessionPayload(payload, signingSecret)}`;
  } else {
    token = `cc_adm_${crypto.randomBytes(32).toString('hex')}`;
  }
  const session: AdminSessionRecord = { token, username, mode, createdAt: now, expiresAt };
  // Stateless env tokens are signed with ADMIN_SESSION_SECRET and do not depend on
  // an in-memory map that is isolated per Vercel serverless instance.
  if (!signingSecret) adminSessions.set(token, session);
  return session;
}
export function getAdminSession(token: string | undefined | null): AdminSessionRecord | null {
  if (!token || typeof token !== 'string') return null;
  const trimmed = token.trim();
  if (trimmed.startsWith(ENV_SESSION_TOKEN_PREFIX)) {
    const secret = getEnvSessionSigningSecret();
    const credentials = readEnvCredentials();
    if (!secret || !credentials) return null;
    const signedValue = trimmed.slice(ENV_SESSION_TOKEN_PREFIX.length);
    const separator = signedValue.lastIndexOf('.');
    if (separator <= 0) return null;
    const payload = signedValue.slice(0, separator);
    const providedSignature = signedValue.slice(separator + 1);
    if (!/^[A-Za-z0-9_-]+$/.test(payload) || !/^[A-Za-z0-9_-]+$/.test(providedSignature)) return null;
    const expectedSignature = signEnvSessionPayload(payload, secret);
    const expectedBytes = Buffer.from(expectedSignature, 'base64url');
    const providedBytes = Buffer.from(providedSignature, 'base64url');
    if (expectedBytes.length !== providedBytes.length || !crypto.timingSafeEqual(expectedBytes, providedBytes)) {
      return null;
    }
    try {
      const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        username?: unknown;
        createdAt?: unknown;
        expiresAt?: unknown;
        nonce?: unknown;
      };
      const now = Date.now();
      if (
        typeof session.username !== 'string' ||
        session.username.toLowerCase() !== credentials.username.toLowerCase() ||
        typeof session.createdAt !== 'number' ||
        typeof session.expiresAt !== 'number' ||
        typeof session.nonce !== 'string' ||
        !/^[a-f0-9]{32}$/i.test(session.nonce) ||
        session.expiresAt <= now ||
        session.expiresAt <= session.createdAt ||
        session.createdAt > now + 60_000 ||
        session.expiresAt - session.createdAt > ADMIN_SESSION_TTL_MS
      ) return null;
      return {
        token: trimmed,
        username: session.username,
        mode: 'env',
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
      };
    } catch {
      return null;
    }
  }
  if (!trimmed.startsWith('cc_adm_')) return null;
  const session = adminSessions.get(trimmed);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    adminSessions.delete(trimmed);
    return null;
  }
  return session;
}

export function revokeAdminSession(token: string | undefined | null): void {
  if (!token || typeof token !== 'string') return;
  adminSessions.delete(token.trim());
}

export function revokeAllAdminSessions(): void {
  adminSessions.clear();
}

function validateAdminUsername(raw: unknown): string {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if (!/^[a-zA-Z0-9._-]{2,40}$/.test(clean)) {
    throw new AdminAuthError(
      'Username must be 2–40 characters (letters, numbers, dot, underscore, or hyphen).',
      400
    );
  }
  return clean;
}

function validateAdminPassword(raw: unknown): string {
  const clean = typeof raw === 'string' ? raw : '';
  if (clean.length < 6 || clean.length > 128) {
    throw new AdminAuthError('Password must be between 6 and 128 characters.', 400);
  }
  return clean;
}

export function claimAdminCredentials(
  usernameInput: unknown,
  passwordInput: unknown
): { token: string; username: string; mode: 'claimed' } {
  const mode = getAdminAuthMode();
  if (mode === 'env') {
    throw new AdminAuthError(
      'Admin access is managed via server environment configuration and cannot be claimed here.',
      403
    );
  }
  if (mode === 'claimed') {
    throw new AdminAuthError(
      'Administrator credentials have already been initialized. Please sign in.',
      403
    );
  }

  const username = validateAdminUsername(usernameInput);
  const password = validateAdminPassword(passwordInput);
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashAdminPassword(password, salt);
  const now = Date.now();

  writeClaimedRecord({
    username,
    passwordHash,
    salt,
    claimedAt: now,
    updatedAt: now,
  });

  const session = issueAdminSession(username, 'claimed');
  return {
    token: session.token,
    username: session.username,
    mode: 'claimed',
  };
}

export function loginAdminWithCredentials(
  usernameInput: unknown,
  passwordInput: unknown
): { token: string; username: string; mode: 'env' | 'claimed' } {
  const username = typeof usernameInput === 'string' ? usernameInput.trim() : '';
  const password = typeof passwordInput === 'string' ? passwordInput : '';

  if (!username || !password) {
    throw new AdminAuthError('Administrator username and password are required.', 400);
  }

  const envCred = readEnvCredentials();
  if (envCred) {
    const userMatch = constantTimeStringEqual(username.toLowerCase(), envCred.username.toLowerCase());
    const passMatch = constantTimeStringEqual(password, envCred.passcode);
    if (!userMatch || !passMatch) {
      throw new AdminAuthError('Invalid administrator credentials.', 401);
    }
    const session = issueAdminSession(envCred.username, 'env');
    return { token: session.token, username: session.username, mode: 'env' };
  }

  const claimed = readClaimedRecord();
  if (!claimed) {
    throw new AdminAuthError('Invalid administrator credentials.', 401);
  }

  const userMatch = constantTimeStringEqual(username.toLowerCase(), claimed.username.toLowerCase());
  const passMatch = verifyScryptPassword(password, claimed.salt, claimed.passwordHash);
  if (!userMatch || !passMatch) {
    throw new AdminAuthError('Invalid administrator credentials.', 401);
  }

  const session = issueAdminSession(claimed.username, 'claimed');
  return { token: session.token, username: session.username, mode: 'claimed' };
}

export function updateClaimedAdminCredentials(
  currentPasswordInput: unknown,
  newPasswordInput: unknown,
  newUsernameInput?: unknown
): { username: string } {
  if (readEnvCredentials()) {
    throw new AdminAuthError(
      'Credentials are managed by server environment variables and must be updated there.',
      400
    );
  }
  const claimed = readClaimedRecord();
  if (!claimed) {
    throw new AdminAuthError('No claimed admin credentials exist yet.', 404);
  }
  const currentPassword = typeof currentPasswordInput === 'string' ? currentPasswordInput : '';
  if (!verifyScryptPassword(currentPassword, claimed.salt, claimed.passwordHash)) {
    throw new AdminAuthError('Current administrator password is incorrect.', 401);
  }
  const nextPassword = validateAdminPassword(newPasswordInput);
  const nextUsername =
    typeof newUsernameInput === 'string' && newUsernameInput.trim()
      ? validateAdminUsername(newUsernameInput)
      : claimed.username;

  const newSalt = crypto.randomBytes(16).toString('hex');
  const newHash = hashAdminPassword(nextPassword, newSalt);
  writeClaimedRecord({
    username: nextUsername,
    passwordHash: newHash,
    salt: newSalt,
    claimedAt: claimed.claimedAt,
    updatedAt: Date.now(),
  });

  // Update active session usernames cleanly
  for (const sess of adminSessions.values()) {
    if (sess.mode === 'claimed') {
      sess.username = nextUsername;
    }
  }

  return { username: nextUsername };
}

export function checkAdminLoginRateLimit(ip: string): { allowed: boolean; retryAfterSeconds?: number } {
  const key = ip || 'unknown';
  const entry = loginFailuresByIp.get(key);
  const now = Date.now();
  if (!entry) return { allowed: true };
  if (now > entry.resetAt) {
    loginFailuresByIp.delete(key);
    return { allowed: true };
  }
  if (entry.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true };
}

export function recordAdminLoginFailure(ip: string): void {
  const key = ip || 'unknown';
  const now = Date.now();
  const entry = loginFailuresByIp.get(key);
  if (!entry || now > entry.resetAt) {
    loginFailuresByIp.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearAdminLoginFailures(ip: string): void {
  loginFailuresByIp.delete(ip || 'unknown');
}

export function setAdminStoreDirForTest(dir: string): void {
  activeDataDir = dir;
  adminSessions.clear();
  loginFailuresByIp.clear();
}

export function resetAdminAuthForTest(): void {
  adminSessions.clear();
  loginFailuresByIp.clear();
  try {
    const file = getCredentialFilePath();
    if (fs.existsSync(file)) fs.rmSync(file, { force: true });
  } catch {
    // ignore
  }
  activeDataDir = resolveDefaultDataDir();
}
