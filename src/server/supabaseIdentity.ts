/** Verify Supabase access tokens remotely; never trust decoded client claims. */
export interface SupabaseIdentity {
  id: string;
  email: string;
}

export async function verifySupabaseIdentity(token: string): Promise<SupabaseIdentity | null> {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key || !token || token.length > 16384 || !/^[A-Za-z0-9._-]+$/.test(token)) return null;
  try {
    const endpoint = new URL('/auth/v1/user', url);
    if (endpoint.protocol !== 'https:') return null;
    const response = await fetch(endpoint, {
      headers: { apikey: key, Authorization: `Bearer ${token}` },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const user = await response.json();
    if (typeof user.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user.id) ||
        typeof user.email !== 'string' || !user.email.trim() ||
        !user.email_confirmed_at || user.is_anonymous === true) return null;
    return { id: user.id, email: user.email.trim().toLowerCase() };
  } catch {
    return null;
  }
}
