type AuthResponse = { access_token?: string; refresh_token?: string; user?: { id: string; email?: string }; msg?: string; message?: string; error_description?: string };

function config() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key || new URL(url).protocol !== 'https:') throw new Error('Authentication is not configured.');
  return { url: url.replace(/\/+$/, ''), key };
}

async function request(path: string, body: Record<string, unknown>): Promise<AuthResponse> {
  const { url, key } = config();
  const response = await fetch(url + '/auth/v1/' + path, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  const data: AuthResponse = await response.json();
  if (!response.ok) throw new Error(data.msg || data.message || data.error_description || 'Authentication failed.');
  return data;
}

export function signInWithSupabaseEmail(email: string, password: string) {
  return request('token?grant_type=password', { email: email.trim(), password });
}

export function registerWithSupabaseEmail(email: string, password: string) {
  return request('signup', { email: email.trim(), password });
}

const PKCE_KEY = 'cc_supabase_pkce';
function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function startSupabaseGoogleSignIn(): Promise<void> {
  const { url } = config();
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  sessionStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, created: Date.now() }));
  const endpoint = new URL(url + '/auth/v1/authorize');
  endpoint.search = new URLSearchParams({
    provider: 'google',
    redirect_to: window.location.origin + '/login',
    code_challenge: challenge,
    code_challenge_method: 's256',
  }).toString();
  window.location.assign(endpoint.toString());
}

export async function exchangeSupabaseGoogleCode(code: string): Promise<AuthResponse> {
  const raw = sessionStorage.getItem(PKCE_KEY);
  sessionStorage.removeItem(PKCE_KEY);
  if (!raw || !code) throw new Error('Sign-in expired. Please try again.');
  const pending = JSON.parse(raw) as { verifier: string; created: number };
  if (!pending.verifier || !Number.isFinite(pending.created) || Date.now() - pending.created > 600000) throw new Error('Sign-in expired. Please try again.');
  return request('token?grant_type=pkce', { auth_code: code, code_verifier: pending.verifier });
}

export async function verifySupabaseSession(accessToken: string): Promise<{ id: string; email: string }> {
  if (!accessToken || !/^[A-Za-z0-9._-]+$/.test(accessToken)) throw new Error('Invalid session.');
  const response = await fetch('/api/auth/supabase/session', {
    headers: { Authorization: 'Bearer ' + accessToken },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Unable to verify session.');
  const data = await response.json();
  if (typeof data.user?.id !== 'string' || typeof data.user?.email !== 'string') throw new Error('Invalid identity response.');
  return data.user;
}

/** Refresh an existing Supabase session without creating a legacy local session. */
export function refreshSupabaseSession(refreshToken: string): Promise<AuthResponse> {
  if (!refreshToken || refreshToken.length > 16384) throw new Error('Invalid refresh token.');
  return request('token?grant_type=refresh_token', { refresh_token: refreshToken });
}

/** Revoke the current Supabase session's refresh token. */
export async function signOutSupabase(accessToken: string): Promise<void> {
  if (!accessToken || accessToken.length > 16384 || !/^[A-Za-z0-9._-]+$/.test(accessToken)) {
    throw new Error('Invalid session.');
  }
  const { url, key } = config();
  const response = await fetch(url + '/auth/v1/logout?scope=local', {
    method: 'POST',
    headers: { apikey: key, Authorization: 'Bearer ' + accessToken },
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Unable to revoke session.');
}
