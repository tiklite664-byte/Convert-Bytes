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
