import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Lock } from 'lucide-react';

export interface AuthenticatedUserSummary {
  email: string;
  username?: string;
  role?: 'admin' | 'user';
  provider?: 'local' | 'google';
  emailVerified?: boolean;
  apiKey?: string;
}
interface AuthPageProps {
  mode: 'login' | 'register' | 'verify';
  notice?: string;
  onNavigate: (path: string) => void;
  onLoginSuccess?: (user: AuthenticatedUserSummary, token?: string) => void;
}
interface AuthResponse {
  user?: AuthenticatedUserSummary;
  token?: string;
  refreshToken?: string;
  requiresEmailVerification?: boolean;
  email?: string;
  url?: string;
  error?: string;
  code?: string;
}

export async function postAuth(endpoint: string, body: Record<string, unknown>): Promise<AuthResponse> {
  const response = await fetch('/api/auth/' + endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), cache: 'no-store',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Authentication service is unavailable.');
  return data;
}

export function storeSupabaseSession(data: AuthResponse): AuthenticatedUserSummary {
  if (!data.user || !data.token || !data.refreshToken || !data.user.emailVerified) {
    throw new Error('A verified Supabase session is required.');
  }
  localStorage.removeItem('cc_logged_out');
  localStorage.setItem('cc_token', data.token);
  localStorage.setItem('cc_user', JSON.stringify(data.user));
  sessionStorage.setItem('cc_supabase_refresh', data.refreshToken);
  return data.user;
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function AuthPages({ mode, notice, onNavigate, onLoginSuccess }: AuthPageProps) {
  const isLogin = mode === 'login';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [terms, setTerms] = useState(false);
  const [pending, setPending] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const callbackStarted = useRef(false);
  const complete = (data: AuthResponse) => {
    const user = storeSupabaseSession(data);
    onLoginSuccess?.(user, data.token);
    if (!onLoginSuccess) onNavigate('/dashboard');
  };

  useEffect(() => {
    if (mode !== 'verify' || callbackStarted.current) return;
    callbackStarted.current = true;
    const params = new URLSearchParams(window.location.search);
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const code = params.get('code');
    const failure = params.get('error_description') || fragment.get('error_description');
    // Remove OAuth parameters and email confirmation tokens from the browser URL.
    window.history.replaceState(null, '', '/verify-email');
    if (failure) { setError(failure); return; }
    if (!code) {
      setSuccess('If you confirmed your email, you can now sign in with your email and password.');
      return;
    }
    const verifier = sessionStorage.getItem('cc_supabase_pkce');
    sessionStorage.removeItem('cc_supabase_pkce');
    if (!verifier) { setError('The sign-in request expired. Please start again.'); return; }
    setLoading(true);
    void postAuth('google', { code, verifier }).then(complete)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [mode]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(''); setSuccess('');
    if (!isLogin && (password.length < 8 || password !== confirm || !terms)) {
      setError('Use at least 8 characters, confirm your password and accept the terms.');
      return;
    }
    setLoading(true);
    try {
      const data = await postAuth(isLogin ? 'login' : 'register', { email: email.trim(), password });
      if (data.requiresEmailVerification) {
        setPending(data.email || email);
        setPassword(''); setConfirm('');
        setSuccess('Check your inbox for the confirmation link before signing in.');
      } else complete(data);
    } catch (err) { setError((err as Error).message); }
    finally { setLoading(false); }
  };

  const google = async () => {
    setError(''); setLoading(true);
    try {
      const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
      sessionStorage.setItem('cc_supabase_pkce', verifier);
      const data = await postAuth('google/start', { challenge: base64url(new Uint8Array(digest)) });
      if (!data.url) throw new Error('Google sign-in is unavailable.');
      window.location.assign(data.url);
    } catch (err) {
      sessionStorage.removeItem('cc_supabase_pkce');
      setError((err as Error).message); setLoading(false);
    }
  };
  const resend = async () => {
    setLoading(true); setError('');
    try { await postAuth('resend-verification', { email: pending }); setSuccess('Confirmation email requested. Check your inbox.'); }
    catch (err) { setError((err as Error).message); }
    finally { setLoading(false); }
  };
  const field = 'w-full rounded border border-white/15 bg-[#141414] p-3 text-white outline-none focus:border-[#e53e3e]';
  const primary = 'w-full rounded bg-[#c53030] hover:bg-[#b91c1c] p-3 font-medium text-white disabled:opacity-50';
  return (
    <div className="bg-[#141414] min-h-[80vh] py-12 px-4 flex items-center justify-center">
      <div className="w-full max-w-[500px] rounded-lg bg-[#1a1a1a] border border-white/10 shadow-xl p-8">
        <h1 className="text-center text-3xl font-bold text-white mb-3">
          {pending || mode === 'verify' ? 'Verify Your Email' : isLogin ? 'Login' : 'Sign Up — 100% Free'}
        </h1>
        {notice && <p className="mb-4 text-neutral-300">{notice}</p>}
        {error && <div role="alert" className="mb-4 flex gap-2 text-red-300"><AlertCircle className="w-5 h-5 shrink-0" />{error}</div>}
        {success && <div role="status" className="mb-4 flex gap-2 text-emerald-300"><CheckCircle2 className="w-5 h-5 shrink-0" />{success}</div>}
        {pending || mode === 'verify' ? (
          <div className="space-y-3">
            {loading && <p role="status" className="text-neutral-300">Verifying your session…</p>}
            {pending && <button type="button" disabled={loading} onClick={resend} className="w-full rounded border border-white/15 p-3 text-white">Resend confirmation email</button>}
            {!loading && <button type="button" className={primary} onClick={() => { setPending(''); setSuccess(''); setError(''); onNavigate('/login'); }}>Back to Sign In</button>}
          </div>
        ) : (
          <div className="space-y-5">
            <p className="text-center text-sm text-neutral-400">
              {isLogin ? "Don't have an account? " : 'Already have an account? '}
              <button type="button" className="text-red-400 hover:underline" onClick={() => { setError(''); setSuccess(''); setPassword(''); setConfirm(''); onNavigate(isLogin ? '/register' : '/login'); }}>{isLogin ? 'Sign up' : 'Sign in'}</button>
            </p>
            <button type="button" disabled={loading} onClick={google} className="w-full rounded bg-white p-3 text-neutral-900 font-medium disabled:opacity-50">Continue with Google</button>
            <p className="text-center text-sm text-neutral-400">or continue with email</p>
            <form onSubmit={submit} className="space-y-4">
              <label className="block text-sm text-neutral-300">Email address
                <input className={field} type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
              </label>
              <label className="block text-sm text-neutral-300">Password
                <input className={field} type="password" autoComplete={isLogin ? 'current-password' : 'new-password'} required minLength={isLogin ? 1 : 8} value={password} onChange={e => setPassword(e.target.value)} />
              </label>
              {!isLogin && <>
                <label className="block text-sm text-neutral-300">Confirm password
                  <input className={field} type="password" autoComplete="new-password" required minLength={8} value={confirm} onChange={e => setConfirm(e.target.value)} />
                </label>
                <label className="flex gap-2 text-sm text-neutral-300"><input type="checkbox" required checked={terms} onChange={e => setTerms(e.target.checked)} /> <span>I accept the <button type="button" className="text-red-400 underline" onClick={() => onNavigate('/terms')}>terms and conditions</button>.</span></label>
              </>}
              <button className={primary} disabled={loading} type="submit">{loading ? 'Processing…' : isLogin ? 'Sign In' : 'Sign Up & Verify Email'}</button>
            </form>
            <p className="flex justify-center items-center gap-2 text-xs text-neutral-400"><Lock className="w-4 h-4" /> Secure authentication with Supabase</p>
          </div>
        )}
      </div>
    </div>
  );
}
