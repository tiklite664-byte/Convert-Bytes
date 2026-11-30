import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface UserConversionRecord {
  id: string;
  filename: string;
  fromFormat: string;
  toFormat: string;
  sizeBytes: number;
  success: boolean;
  durationMs: number;
  engineUsed: string;
  error?: string;
  timestamp: number;
}

export interface UserPreset {
  id: string;
  name: string;
  fromFormat: string;
  toFormat: string;
  notes?: string;
  createdAt: number;
}

export interface UserWebhook {
  id: string;
  url: string;
  events: string;
  createdAt: number;
  lastStatusCode?: number;
  lastTriggeredAt?: number;
}

export type UserRole = 'admin' | 'user';

export const PRIMARY_ADMIN_EMAIL = 'tikfyp60@gmail.com';

export function isAdminEmail(email?: string | null): boolean {
  const normalized = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!normalized) return false;
  if (normalized === PRIMARY_ADMIN_EMAIL) return true;
  const extraRaw = process.env.ADMIN_EMAILS || '';
  if (!extraRaw) return false;
  return extraRaw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
}

export interface UserAccount {
  id: string;
  email: string;
  username: string;
  passwordHash?: string;
  salt?: string;
  provider: 'local' | 'google';
  googleId?: string;
  role: UserRole;
  disabled?: boolean;
  emailVerified: boolean;
  verificationTokenHash?: string;
  verificationCodeHash?: string;
  verificationExpiresAt?: number;
  verificationAttempts?: number;
  lastVerificationSentAt?: number;
  apiKey: string;
  createdAt: number;
  successfulConversions: number;
  failedConversions: number;
  bytesConverted: number;
  conversionHistory: UserConversionRecord[];
  presets: UserPreset[];
  webhooks: UserWebhook[];
}

export interface SessionRecord {
  token: string;
  userId: string;
  createdAt: number;
  expiresAt: number;
}

function resolveAuthDataDir(): string {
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

const DATA_DIR = resolveAuthDataDir();
const AUTH_FILE = path.join(DATA_DIR, 'cc-auth-users.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'cc-auth-sessions.json');
const VERIFICATION_TTL_MS = 15 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_CODE_ATTEMPTS = 5;

const users = new Map<string, UserAccount>(); // key: id
const emailToId = new Map<string, string>(); // key: lowercase email
const apiKeyToId = new Map<string, string>(); // key: apiKey
const sessions = new Map<string, SessionRecord>(); // key: token

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function hashPassword(password: string, salt: string): string {
  return crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
}

function persistUsers() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const list = Array.from(users.values()).filter((user) => !user.id.startsWith('supa_'));
    fs.writeFileSync(AUTH_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch {
    // Non-fatal
  }
}

function persistSessions() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const now = Date.now();
    const list = Array.from(sessions.values()).filter((s) => s.expiresAt > now);
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch {
    // Non-fatal
  }
}

function normalizeUserRecord(u: UserAccount): UserAccount {
  const role: UserRole = u.role === 'admin' || isAdminEmail(u.email) ? 'admin' : 'user';
  return {
    ...u,
    role,
    disabled: Boolean(u.disabled),
    conversionHistory: Array.isArray(u.conversionHistory) ? u.conversionHistory : [],
    presets: Array.isArray(u.presets) ? u.presets : [],
    webhooks: Array.isArray(u.webhooks) ? u.webhooks : [],
  };
}

function loadUsers() {
  try {
    if (fs.existsSync(AUTH_FILE)) {
      const raw = fs.readFileSync(AUTH_FILE, 'utf8');
      const list = JSON.parse(raw) as UserAccount[];
      for (const rawUser of list) {
        const u = normalizeUserRecord(rawUser);
        users.set(u.id, u);
        emailToId.set(u.email.toLowerCase(), u.id);
        if (u.apiKey) apiKeyToId.set(u.apiKey, u.id);
      }
    }
  } catch {
    // Non-fatal
  }

  try {
    if (fs.existsSync(SESSIONS_FILE)) {
      const raw = fs.readFileSync(SESSIONS_FILE, 'utf8');
      const list = JSON.parse(raw) as SessionRecord[];
      const now = Date.now();
      for (const s of list) {
        if (s.expiresAt > now) {
          sessions.set(s.token, s);
        }
      }
    }
  } catch {
    // Non-fatal
  }
}

loadUsers();

export function createSession(userId: string): string {
  const token = `cc_sess_${crypto.randomBytes(24).toString('hex')}`;
  sessions.set(token, {
    token,
    userId,
    createdAt: Date.now(),
    expiresAt: Date.now() + 7 * 24 * 3600 * 1000,
  });
  persistSessions();
  return token;
}

export function getUserByToken(token: string): UserAccount | null {
  if (!token) return null;
  const sess = sessions.get(token);
  if (!sess) return null;
  if (Date.now() > sess.expiresAt) {
    sessions.delete(token);
    persistSessions();
    return null;
  }
  const u = users.get(sess.userId);
  if (!u || u.disabled) {
    sessions.delete(token);
    persistSessions();
    return null;
  }
  return sanitizeUser(u);
}

export function getUserByApiKey(apiKey: string): UserAccount | null {
  if (!apiKey || !apiKey.startsWith('cc_live_')) return null;
  const id = apiKeyToId.get(apiKey.trim());
  if (!id) return null;
  const u = users.get(id);
  return u && u.emailVerified && !u.disabled ? sanitizeUser(u) : null;
}

export function revokeSession(token: string): boolean {
  const deleted = sessions.delete(token);
  if (deleted) persistSessions();
  return deleted;
}

export function revokeAllUserSessions(userId: string): number {
  let count = 0;
  for (const [tok, sess] of sessions.entries()) {
    if (sess.userId === userId) {
      sessions.delete(tok);
      count++;
    }
  }
  if (count > 0) persistSessions();
  return count;
}

export const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

export function isValidEmailAddress(email: string): boolean {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254 || trimmed.includes('..')) return false;
  if (!EMAIL_REGEX.test(trimmed)) return false;
  const parts = trimmed.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || local.length > 64 || !domain) return false;
  const domainLabels = domain.split('.');
  const tld = domainLabels[domainLabels.length - 1] || '';
  return tld.length >= 2 && domainLabels.every((l) => l.length > 0 && !l.startsWith('-') && !l.endsWith('-'));
}

export class AuthValidationError extends Error {
  statusCode: number;
  code?: string;
  constructor(message: string, statusCode = 400, code?: string) {
    super(message);
    this.name = 'AuthValidationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function assignVerificationChallenge(user: UserAccount): { verificationToken: string; verificationCode: string } {
  const verificationToken = crypto.randomBytes(24).toString('hex');
  const verificationCode = String(crypto.randomInt(100000, 999999));
  user.verificationTokenHash = sha256Hex(verificationToken);
  user.verificationCodeHash = sha256Hex(verificationCode);
  user.verificationExpiresAt = Date.now() + VERIFICATION_TTL_MS;
  user.verificationAttempts = 0;
  user.lastVerificationSentAt = Date.now();
  return { verificationToken, verificationCode };
}

/**
 * Registers an email/password account in an UNVERIFIED state and generates a
 * time-limited cryptographic verification token + 6-digit OTP code.
 * Never issues a session token until verifyEmailByToken or verifyEmailByCode succeeds.
 */
export function registerPendingEmailUser(
  email: string,
  password: string,
  username?: string
): { user: UserAccount; verificationToken: string; verificationCode: string } {
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!isValidEmailAddress(normalizedEmail)) {
    throw new AuthValidationError('Please provide a valid email address.', 400);
  }
  if (typeof password !== 'string' || password.length < 6) {
    throw new AuthValidationError('Password must be at least 6 characters long.', 400);
  }

  const existingId = emailToId.get(normalizedEmail);
  if (existingId) {
    const existing = users.get(existingId);
    if (existing && existing.emailVerified) {
      throw new AuthValidationError(
        'An account with this email address already exists. Please sign in instead.',
        409
      );
    }
    if (existing && !existing.emailVerified) {
      const salt = crypto.randomBytes(16).toString('hex');
      existing.salt = salt;
      existing.passwordHash = hashPassword(password, salt);
      if (username?.trim()) existing.username = username.trim().slice(0, 60);
      const challenge = assignVerificationChallenge(existing);
      persistUsers();
      return { user: sanitizeUser(existing), ...challenge };
    }
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);
  const id = `usr_${crypto.randomBytes(8).toString('hex')}`;
  const uname = (username?.trim() || normalizedEmail.split('@')[0]).slice(0, 60);
  const apiKey = `cc_live_${crypto.randomBytes(16).toString('hex')}`;

  const newUser: UserAccount = {
    id,
    email: normalizedEmail,
    username: uname,
    passwordHash,
    salt,
    provider: 'local',
    role: isAdminEmail(normalizedEmail) ? 'admin' : 'user',
    disabled: false,
    emailVerified: false,
    apiKey,
    createdAt: Date.now(),
    successfulConversions: 0,
    failedConversions: 0,
    bytesConverted: 0,
    conversionHistory: [],
    presets: [],
    webhooks: [],
  };

  const challenge = assignVerificationChallenge(newUser);
  users.set(id, newUser);
  emailToId.set(normalizedEmail, id);
  apiKeyToId.set(apiKey, id);
  persistUsers();

  return { user: sanitizeUser(newUser), ...challenge };
}

export function refreshVerificationChallenge(
  email: string,
  ignoreCooldown = false
): { user: UserAccount; verificationToken: string; verificationCode: string } {
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!isValidEmailAddress(normalizedEmail)) {
    throw new AuthValidationError('Please provide a valid email address.', 400);
  }
  const id = emailToId.get(normalizedEmail);
  const user = id ? users.get(id) : undefined;
  if (!user) {
    throw new AuthValidationError('No pending account found for this email address.', 404);
  }
  if (user.emailVerified) {
    throw new AuthValidationError('This email address is already verified. Please sign in.', 400);
  }
  if (
    !ignoreCooldown &&
    user.lastVerificationSentAt &&
    Date.now() - user.lastVerificationSentAt < RESEND_COOLDOWN_MS
  ) {
    const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - user.lastVerificationSentAt)) / 1000);
    throw new AuthValidationError(`Please wait ${waitSec}s before requesting another verification email.`, 429);
  }
  const challenge = assignVerificationChallenge(user);
  persistUsers();
  return { user: sanitizeUser(user), ...challenge };
}

function completeVerification(user: UserAccount): { user: UserAccount; token: string } {
  if (user.disabled) {
    throw new AuthValidationError('This account has been suspended by an administrator.', 403, 'ACCOUNT_DISABLED');
  }
  user.emailVerified = true;
  if (isAdminEmail(user.email)) {
    user.role = 'admin';
  }
  delete user.verificationTokenHash;
  delete user.verificationCodeHash;
  delete user.verificationExpiresAt;
  delete user.verificationAttempts;
  persistUsers();
  const token = createSession(user.id);
  return { user: sanitizeUser(user), token };
}

export function verifyEmailByToken(rawToken: string): { user: UserAccount; token: string } {
  const cleanToken = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!cleanToken || cleanToken.length < 16) {
    throw new AuthValidationError('A valid email verification token is required.', 400);
  }
  const expectedHash = sha256Hex(cleanToken);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  const now = Date.now();

  for (const user of users.values()) {
    if (user.verificationTokenHash) {
      const candidateBuf = Buffer.from(user.verificationTokenHash, 'hex');
      if (candidateBuf.length === expectedBuf.length && crypto.timingSafeEqual(candidateBuf, expectedBuf)) {
        if (!user.verificationExpiresAt || now > user.verificationExpiresAt) {
          throw new AuthValidationError('Verification link has expired. Please request a new verification email.', 410);
        }
        return completeVerification(user);
      }
    }
  }
  throw new AuthValidationError('Invalid or already-used verification token.', 401);
}

export function verifyEmailByCode(email: string, rawCode: string): { user: UserAccount; token: string } {
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanCode = typeof rawCode === 'string' ? rawCode.trim() : '';
  if (!isValidEmailAddress(normalizedEmail) || !/^\d{6}$/.test(cleanCode)) {
    throw new AuthValidationError('Please enter a valid email address and 6-digit verification code.', 400);
  }
  const id = emailToId.get(normalizedEmail);
  const user = id ? users.get(id) : undefined;
  if (!user || !user.verificationCodeHash) {
    throw new AuthValidationError('No active verification challenge found for this email.', 400);
  }
  if ((user.verificationAttempts || 0) >= MAX_CODE_ATTEMPTS) {
    throw new AuthValidationError('Too many failed attempts. Please request a new verification code.', 429);
  }
  if (!user.verificationExpiresAt || Date.now() > user.verificationExpiresAt) {
    throw new AuthValidationError('Verification code has expired. Please request a new code.', 410);
  }

  const submittedBuf = Buffer.from(sha256Hex(cleanCode), 'hex');
  const storedBuf = Buffer.from(user.verificationCodeHash, 'hex');
  if (submittedBuf.length !== storedBuf.length || !crypto.timingSafeEqual(submittedBuf, storedBuf)) {
    user.verificationAttempts = (user.verificationAttempts || 0) + 1;
    persistUsers();
    throw new AuthValidationError('Invalid verification code. Please check your email and try again.', 401);
  }

  return completeVerification(user);
}

export function loginUser(email: string, password: string): { user: UserAccount; token: string } {
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!isValidEmailAddress(normalizedEmail)) {
    throw new AuthValidationError('Please provide a valid email address.', 400);
  }
  if (typeof password !== 'string' || !password) {
    throw new AuthValidationError('Password is required.', 400);
  }

  const userId = emailToId.get(normalizedEmail);
  const user = userId ? users.get(userId) : undefined;

  if (!user) {
    throw new AuthValidationError('Invalid email or password.', 401);
  }

  if (user.provider === 'google' && !user.passwordHash) {
    throw new AuthValidationError('This account uses Google Sign-In. Please sign in with Google.', 401);
  }

  if (!user.passwordHash || !user.salt) {
    throw new AuthValidationError('Invalid email or password.', 401);
  }

  const checkHashBuf = Buffer.from(hashPassword(password, user.salt), 'hex');
  const storedHashBuf = Buffer.from(user.passwordHash, 'hex');
  if (checkHashBuf.length !== storedHashBuf.length || !crypto.timingSafeEqual(checkHashBuf, storedHashBuf)) {
    throw new AuthValidationError('Invalid email or password.', 401);
  }

  if (user.disabled) {
    throw new AuthValidationError(
      'This account has been suspended by an administrator.',
      403,
      'ACCOUNT_DISABLED'
    );
  }

  if (!user.emailVerified) {
    throw new AuthValidationError(
      'Your email address is not verified yet. Please verify your email before signing in.',
      403,
      'EMAIL_NOT_VERIFIED'
    );
  }

  if (isAdminEmail(user.email) && user.role !== 'admin') {
    user.role = 'admin';
    persistUsers();
  }

  const token = createSession(user.id);
  return { user: sanitizeUser(user), token };
}

interface GoogleTokenInfoResponse {
  aud?: string;
  sub?: string;
  email?: string;
  email_verified?: boolean | 'true' | 'false';
  name?: string;
  exp?: string;
}

interface FirebaseAccountLookupResponse {
  users?: Array<{
    localId?: string;
    email?: string;
    emailVerified?: boolean;
    displayName?: string;
    disabled?: boolean;
  }>;
}

function upsertVerifiedGoogleUser(
  rawEmail: string,
  externalUid: string,
  displayName?: string
): { user: UserAccount; token: string } {
  const normalizedEmail = rawEmail.trim().toLowerCase();
  let user: UserAccount | undefined;
  if (emailToId.has(normalizedEmail)) {
    user = users.get(emailToId.get(normalizedEmail)!);
    if (user) {
      if (user.disabled) {
        throw new AuthValidationError(
          'This account has been suspended by an administrator.',
          403,
          'ACCOUNT_DISABLED'
        );
      }
      user.emailVerified = true;
      user.googleId = externalUid;
      if (isAdminEmail(normalizedEmail)) {
        user.role = 'admin';
      }
      delete user.verificationTokenHash;
      delete user.verificationCodeHash;
      delete user.verificationExpiresAt;
      persistUsers();
    }
  } else {
    const id = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const uname = (displayName?.trim() || normalizedEmail.split('@')[0]).slice(0, 60);
    const apiKey = `cc_live_${crypto.randomBytes(16).toString('hex')}`;
    user = {
      id,
      email: normalizedEmail,
      username: uname,
      provider: 'google',
      googleId: externalUid,
      role: isAdminEmail(normalizedEmail) ? 'admin' : 'user',
      disabled: false,
      emailVerified: true,
      apiKey,
      createdAt: Date.now(),
      successfulConversions: 0,
      failedConversions: 0,
      bytesConverted: 0,
      conversionHistory: [],
      presets: [],
      webhooks: [],
    };
    users.set(id, user);
    emailToId.set(normalizedEmail, id);
    apiKeyToId.set(apiKey, id);
    persistUsers();
  }

  const sessionToken = createSession(user!.id);
  return { user: sanitizeUser(user!), token: sessionToken };
}

export async function loginWithVerifiedFirebaseToken(
  firebaseIdToken: string,
  firebaseApiKey: string,
  fetcher: typeof fetch = fetch
): Promise<{ user: UserAccount; token: string }> {
  const cleanApiKey = typeof firebaseApiKey === 'string' ? firebaseApiKey.trim() : '';
  if (!cleanApiKey) {
    throw new AuthValidationError('Firebase Google Sign-In is not configured on this server.', 503);
  }

  const token = typeof firebaseIdToken === 'string' ? firebaseIdToken.trim() : '';
  if (!token || token.split('.').length !== 3) {
    throw new AuthValidationError('A valid Firebase ID token is required.', 400);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  let payload: FirebaseAccountLookupResponse;
  try {
    const resp = await fetcher(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cleanApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
        signal: controller.signal,
      }
    );
    if (!resp.ok) {
      throw new AuthValidationError('Firebase Google token verification failed.', 401);
    }
    payload = (await resp.json()) as FirebaseAccountLookupResponse;
  } catch (err) {
    if (err instanceof AuthValidationError) throw err;
    throw new AuthValidationError('Unable to verify Google sign-in token with Firebase.', 401);
  } finally {
    clearTimeout(timer);
  }

  const record = payload.users?.[0];
  if (!record || record.disabled) {
    throw new AuthValidationError('Google account is missing or disabled.', 401);
  }
  if (!record.emailVerified || !record.email || !isValidEmailAddress(record.email) || !record.localId) {
    throw new AuthValidationError('Account email is missing or not verified yet.', 401, 'EMAIL_NOT_VERIFIED');
  }

  return upsertVerifiedGoogleUser(record.email, record.localId, record.displayName);
}

export async function loginWithVerifiedGoogleToken(
  idToken: string,
  expectedClientId: string,
  fetcher: typeof fetch = fetch
): Promise<{ user: UserAccount; token: string }> {
  const cleanClientId = typeof expectedClientId === 'string' ? expectedClientId.trim() : '';
  if (!cleanClientId) {
    throw new AuthValidationError('Google OAuth is not configured on this server.', 503);
  }

  const token = typeof idToken === 'string' ? idToken.trim() : '';
  if (!token || token.split('.').length !== 3) {
    throw new AuthValidationError('A valid Google ID token (credential) is required.', 400);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  let payload: GoogleTokenInfoResponse;
  try {
    const resp = await fetcher(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`,
      { signal: controller.signal }
    );
    if (!resp.ok) {
      throw new AuthValidationError('Google token verification failed.', 401);
    }
    payload = (await resp.json()) as GoogleTokenInfoResponse;
  } catch (err) {
    if (err instanceof AuthValidationError) throw err;
    throw new AuthValidationError('Unable to verify Google token with identity provider.', 401);
  } finally {
    clearTimeout(timer);
  }

  if (payload.aud !== cleanClientId) {
    throw new AuthValidationError('Google token audience mismatch.', 401);
  }
  const isVerified = payload.email_verified === true || payload.email_verified === 'true';
  if (!isVerified || !payload.email || !isValidEmailAddress(payload.email) || !payload.sub) {
    throw new AuthValidationError('Google account email is missing or not verified.', 401);
  }

  return upsertVerifiedGoogleUser(payload.email, payload.sub, payload.name);
}


/** Supabase Auth is the only interactive identity provider. The key is public, never service_role. */
export const SUPABASE_URL = (process.env.SUPABASE_URL || 'https://iieskronemynwijjqluz.supabase.co').replace(/\/+$/, '');
export const SUPABASE_PUBLIC_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_9D6cigBXh7EqhcypfuMU3A_7x0atjrE';

export async function supabaseAuthRequest(
  endpoint: string, body?: Record<string, unknown>, accessToken?: string
): Promise<any> {
  const response = await fetch(SUPABASE_URL + '/auth/v1/' + endpoint, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      apikey: SUPABASE_PUBLIC_KEY,
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: 'Bearer ' + accessToken } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(10000),
    cache: 'no-store',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AuthValidationError(
      typeof data.msg === 'string' ? data.msg : typeof data.message === 'string' ? data.message : 'Supabase authentication failed.',
      response.status >= 500 ? 503 : response.status,
      typeof data.error_code === 'string' ? data.error_code : undefined
    );
  }
  return data;
}

export async function getVerifiedSupabaseUser(accessToken: string): Promise<UserAccount> {
  if (!accessToken || accessToken.length > 8192 || accessToken.split('.').length !== 3) {
    throw new AuthValidationError('A valid Supabase access token is required.', 401);
  }
  const account = await supabaseAuthRequest('user', undefined, accessToken);
  if (typeof account.id !== 'string' || !account.email_confirmed_at ||
      typeof account.email !== 'string' || !isValidEmailAddress(account.email)) {
    throw new AuthValidationError('A verified email address is required.', 401, 'EMAIL_NOT_VERIFIED');
  }
  const email = account.email.trim().toLowerCase();
  const id = 'supa_' + account.id;
  let user = users.get(id);
  if (user?.disabled) throw new AuthValidationError('Account disabled.', 403);
  if (!user) {
    const apiKey = 'cc_live_' + crypto.randomBytes(16).toString('hex');
    user = {
      id, email, username: email.split('@')[0].slice(0, 60),
      provider: account.app_metadata?.provider === 'google' ? 'google' : 'local',
      role: isAdminEmail(email) ? 'admin' : 'user',
      emailVerified: true, apiKey, createdAt: Date.parse(account.created_at) || Date.now(),
      successfulConversions: 0, failedConversions: 0, bytesConverted: 0,
      conversionHistory: [], presets: [], webhooks: [],
    };
    users.set(id, user);
    apiKeyToId.set(apiKey, id);
  }
  user.email = email;
  user.emailVerified = true;
  // Never authorize using editable user_metadata or a client-supplied email.
  user.role = isAdminEmail(email) ? 'admin' : 'user';
  return sanitizeUser(user);
}

export async function finishSupabaseSession(data: any) {
  if (typeof data.access_token !== 'string' || typeof data.refresh_token !== 'string') {
    throw new AuthValidationError('Supabase did not return a session.', 401);
  }
  const user = await getVerifiedSupabaseUser(data.access_token);
  return { user, token: data.access_token, refreshToken: data.refresh_token, expiresIn: data.expires_in };
}

export function regenerateUserApiKey(userId: string): string {
  const user = users.get(userId);
  if (!user) throw new AuthValidationError('User not found.', 404);
  if (user.apiKey) apiKeyToId.delete(user.apiKey);
  const newKey = `cc_live_${crypto.randomBytes(16).toString('hex')}`;
  user.apiKey = newKey;
  apiKeyToId.set(newKey, user.id);
  persistUsers();
  return newKey;
}

export function updateUserAccount(
  userId: string,
  updates: { username?: string; currentPassword?: string; newPassword?: string }
): UserAccount {
  const user = users.get(userId);
  if (!user) throw new AuthValidationError('User not found.', 404);

  if (typeof updates.username === 'string') {
    const trimmed = updates.username.trim();
    if (!trimmed || trimmed.length > 60) {
      throw new AuthValidationError('Username must be between 1 and 60 characters.', 400);
    }
    user.username = trimmed;
  }

  if (updates.newPassword) {
    if (user.provider !== 'local' || !user.passwordHash || !user.salt) {
      throw new AuthValidationError('Password changes are managed by Google for this account.', 400);
    }
    if (!updates.currentPassword) {
      throw new AuthValidationError('Current password is required to set a new password.', 400);
    }
    const checkBuf = Buffer.from(hashPassword(updates.currentPassword, user.salt), 'hex');
    const storedBuf = Buffer.from(user.passwordHash, 'hex');
    if (checkBuf.length !== storedBuf.length || !crypto.timingSafeEqual(checkBuf, storedBuf)) {
      throw new AuthValidationError('Current password is incorrect.', 401);
    }
    if (updates.newPassword.length < 6) {
      throw new AuthValidationError('New password must be at least 6 characters long.', 400);
    }
    const newSalt = crypto.randomBytes(16).toString('hex');
    user.salt = newSalt;
    user.passwordHash = hashPassword(updates.newPassword, newSalt);
  }

  persistUsers();
  return sanitizeUser(user);
}

export function addUserPreset(
  userId: string,
  input: { name: string; fromFormat: string; toFormat: string; notes?: string }
): UserPreset {
  const user = users.get(userId);
  if (!user) throw new AuthValidationError('User not found.', 404);
  const name = (input.name || '').trim().slice(0, 80);
  const fromFormat = (input.fromFormat || '').trim().toUpperCase().slice(0, 16);
  const toFormat = (input.toFormat || '').trim().toUpperCase().slice(0, 16);
  if (!name || !fromFormat || !toFormat) {
    throw new AuthValidationError('Preset name, source format, and target format are required.', 400);
  }
  const preset: UserPreset = {
    id: `pre_${crypto.randomBytes(6).toString('hex')}`,
    name,
    fromFormat,
    toFormat,
    notes: input.notes?.trim().slice(0, 120) || undefined,
    createdAt: Date.now(),
  };
  user.presets = [preset, ...user.presets].slice(0, 50);
  persistUsers();
  return preset;
}

export function deleteUserPreset(userId: string, presetId: string): UserPreset[] {
  const user = users.get(userId);
  if (!user) throw new AuthValidationError('User not found.', 404);
  user.presets = user.presets.filter((p) => p.id !== presetId);
  persistUsers();
  return user.presets;
}

export function addUserWebhook(userId: string, url: string, events = 'job.finished, job.failed'): UserWebhook {
  const user = users.get(userId);
  if (!user) throw new AuthValidationError('User not found.', 404);
  const hook: UserWebhook = {
    id: `wh_${crypto.randomBytes(6).toString('hex')}`,
    url,
    events,
    createdAt: Date.now(),
  };
  user.webhooks = [hook, ...user.webhooks].slice(0, 20);
  persistUsers();
  return hook;
}

export function deleteUserWebhook(userId: string, webhookId: string): UserWebhook[] {
  const user = users.get(userId);
  if (!user) throw new AuthValidationError('User not found.', 404);
  user.webhooks = user.webhooks.filter((w) => w.id !== webhookId);
  persistUsers();
  return user.webhooks;
}

export function markWebhookTriggered(userId: string, webhookId: string, statusCode: number) {
  const user = users.get(userId);
  if (!user) return;
  const hook = user.webhooks.find((w) => w.id === webhookId);
  if (hook) {
    hook.lastStatusCode = statusCode;
    hook.lastTriggeredAt = Date.now();
    persistUsers();
  }
}

export function recordUserConversion(
  userId: string,
  entry: {
    filename: string;
    fromFormat: string;
    toFormat: string;
    sizeBytes: number;
    success: boolean;
    durationMs?: number;
    engineUsed?: string;
    error?: string;
  }
) {
  // Do not retain user file names, conversion metadata, or per-user conversion history.
  void userId;
  void entry;
}

export interface ActivityBucket {
  label: string;
  successful: number;
  failed: number;
  bytes: number;
}

export function buildUserActivityBuckets(
  user: UserAccount,
  range: '24h' | 'month' | 'year' | 'all' = '24h'
): ActivityBucket[] {
  const now = Date.now();
  const history = Array.isArray(user.conversionHistory) ? user.conversionHistory : [];

  if (range === '24h') {
    const buckets: ActivityBucket[] = [];
    const hourMs = 3600 * 1000;
    const currentHourStart = Math.floor(now / hourMs) * hourMs;
    for (let i = 11; i >= 0; i--) {
      const start = currentHourStart - i * 2 * hourMs;
      const end = start + 2 * hourMs;
      const d = new Date(start);
      const label = `${String(d.getHours()).padStart(2, '0')}:00`;
      const items = history.filter((h) => h.timestamp >= start && h.timestamp < end);
      buckets.push({
        label,
        successful: items.filter((x) => x.success).length,
        failed: items.filter((x) => !x.success).length,
        bytes: items.reduce((acc, x) => acc + (x.success ? x.sizeBytes : 0), 0),
      });
    }
    return buckets;
  }

  const dayMs = 24 * 3600 * 1000;
  const days = range === 'month' ? 14 : 12;
  const buckets: ActivityBucket[] = [];
  if (range === 'month') {
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    for (let i = days - 1; i >= 0; i--) {
      const start = todayStart.getTime() - i * dayMs;
      const end = start + dayMs;
      const d = new Date(start);
      const label = `${d.getMonth() + 1}/${d.getDate()}`;
      const items = history.filter((h) => h.timestamp >= start && h.timestamp < end);
      buckets.push({
        label,
        successful: items.filter((x) => x.success).length,
        failed: items.filter((x) => !x.success).length,
        bytes: items.reduce((acc, x) => acc + (x.success ? x.sizeBytes : 0), 0),
      });
    }
    return buckets;
  }

  // year / all -> monthly buckets over last 12 months
  const current = new Date(now);
  for (let i = 11; i >= 0; i--) {
    const mStart = new Date(current.getFullYear(), current.getMonth() - i, 1).getTime();
    const mEnd = new Date(current.getFullYear(), current.getMonth() - i + 1, 1).getTime();
    const d = new Date(mStart);
    const label = d.toLocaleString('en-US', { month: 'short' });
    const items = history.filter((h) => h.timestamp >= mStart && h.timestamp < mEnd);
    buckets.push({
      label,
      successful: items.filter((x) => x.success).length,
      failed: items.filter((x) => !x.success).length,
      bytes: items.reduce((acc, x) => acc + (x.success ? x.sizeBytes : 0), 0),
    });
  }
  return buckets;
}

export function sanitizeUser(u: UserAccount): UserAccount {
  const clone = normalizeUserRecord({ ...u });
  delete clone.passwordHash;
  delete clone.salt;
  delete clone.verificationTokenHash;
  delete clone.verificationCodeHash;
  delete clone.verificationExpiresAt;
  delete clone.verificationAttempts;
  return clone;
}

export function getUserById(id: string): UserAccount | null {
  const u = users.get(id);
  return u ? sanitizeUser(u) : null;
}

export function getUserByEmail(email: string): UserAccount | null {
  const norm = email.trim().toLowerCase();
  const id = emailToId.get(norm);
  if (!id) return null;
  const u = users.get(id);
  return u ? sanitizeUser(u) : null;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  username: string;
  provider: 'local' | 'google';
  role: UserRole;
  isPrimaryAdmin: boolean;
  disabled: boolean;
  emailVerified: boolean;
  apiKeyPreview: string;
  createdAt: number;
  successfulConversions: number;
  failedConversions: number;
  bytesConverted: number;
  presetsCount: number;
  webhooksCount: number;
  activeSessionsCount: number;
}

function maskApiKey(key: string): string {
  if (!key || key.length < 14) return 'cc_live_••••';
  return `${key.slice(0, 12)}••••${key.slice(-4)}`;
}

function toAdminUserSummary(raw: UserAccount): AdminUserSummary {
  const u = normalizeUserRecord(raw);
  const now = Date.now();
  let activeSessionsCount = 0;
  for (const sess of sessions.values()) {
    if (sess.userId === u.id && sess.expiresAt > now) {
      activeSessionsCount++;
    }
  }
  return {
    id: u.id,
    email: u.email,
    username: u.username,
    provider: u.provider,
    role: u.role,
    isPrimaryAdmin: u.email.toLowerCase() === PRIMARY_ADMIN_EMAIL,
    disabled: Boolean(u.disabled),
    emailVerified: Boolean(u.emailVerified),
    apiKeyPreview: maskApiKey(u.apiKey),
    createdAt: u.createdAt,
    successfulConversions: u.successfulConversions,
    failedConversions: u.failedConversions,
    bytesConverted: u.bytesConverted,
    presetsCount: u.presets.length,
    webhooksCount: u.webhooks.length,
    activeSessionsCount,
  };
}

export function listAllUsersForAdmin(): AdminUserSummary[] {
  return Array.from(users.values())
    .map(toAdminUserSummary)
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
      return b.createdAt - a.createdAt;
    });
}

export function setUserRoleByAdmin(actorId: string, targetId: string, role: UserRole): AdminUserSummary {
  if (role !== 'admin' && role !== 'user') {
    throw new AuthValidationError('Role must be admin or user.', 400);
  }
  const target = users.get(targetId);
  if (!target) {
    throw new AuthValidationError('Target user not found.', 404);
  }
  if (actorId === targetId && role !== 'admin') {
    throw new AuthValidationError('You cannot remove your own administrator role.', 400);
  }
  if (target.email.toLowerCase() === PRIMARY_ADMIN_EMAIL && role !== 'admin') {
    throw new AuthValidationError('The primary bootstrap administrator cannot be demoted.', 403);
  }
  if (role === 'admin' && !target.emailVerified) {
    throw new AuthValidationError('User email must be verified before granting administrator access.', 400);
  }
  if (role === 'admin' && target.disabled) {
    throw new AuthValidationError('Suspended accounts cannot be granted administrator access.', 400);
  }
  target.role = role;
  persistUsers();
  return toAdminUserSummary(target);
}

export function setUserDisabledByAdmin(actorId: string, targetId: string, disabled: boolean): AdminUserSummary {
  const target = users.get(targetId);
  if (!target) {
    throw new AuthValidationError('Target user not found.', 404);
  }
  if (actorId === targetId && disabled) {
    throw new AuthValidationError('You cannot suspend your own account.', 400);
  }
  if (target.email.toLowerCase() === PRIMARY_ADMIN_EMAIL && disabled) {
    throw new AuthValidationError('The primary bootstrap administrator account cannot be suspended.', 403);
  }
  target.disabled = Boolean(disabled);
  if (target.disabled) {
    revokeAllUserSessions(targetId);
  }
  persistUsers();
  return toAdminUserSummary(target);
}

export function verifyUserByAdmin(targetId: string): AdminUserSummary {
  const target = users.get(targetId);
  if (!target) {
    throw new AuthValidationError('Target user not found.', 404);
  }
  target.emailVerified = true;
  if (isAdminEmail(target.email)) {
    target.role = 'admin';
  }
  delete target.verificationTokenHash;
  delete target.verificationCodeHash;
  delete target.verificationExpiresAt;
  delete target.verificationAttempts;
  persistUsers();
  return toAdminUserSummary(target);
}

export function deleteUserByAdmin(actorId: string, targetId: string): void {
  const target = users.get(targetId);
  if (!target) {
    throw new AuthValidationError('Target user not found.', 404);
  }
  if (actorId === targetId) {
    throw new AuthValidationError('You cannot delete your own administrator account.', 400);
  }
  if (target.email.toLowerCase() === PRIMARY_ADMIN_EMAIL) {
    throw new AuthValidationError('The primary bootstrap administrator account cannot be deleted.', 403);
  }
  revokeAllUserSessions(targetId);
  emailToId.delete(target.email.toLowerCase());
  if (target.apiKey) {
    apiKeyToId.delete(target.apiKey);
  }
  users.delete(targetId);
  persistUsers();
}

export interface AdminConversionHistoryItem extends UserConversionRecord {
  userId: string;
  userEmail: string;
}

export function listGlobalConversionHistory(maxItems = 80): AdminConversionHistoryItem[] {
  const all: AdminConversionHistoryItem[] = [];
  for (const u of users.values()) {
    const history = Array.isArray(u.conversionHistory) ? u.conversionHistory : [];
    for (const rec of history) {
      all.push({
        ...rec,
        userId: u.id,
        userEmail: u.email,
      });
    }
  }
  return all.sort((a, b) => b.timestamp - a.timestamp).slice(0, maxItems);
}

export function getActiveSessionsCount(): number {
  const now = Date.now();
  let count = 0;
  for (const s of sessions.values()) {
    if (s.expiresAt > now) count++;
  }
  return count;
}

