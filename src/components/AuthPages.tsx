import { useEffect, useRef, useState } from 'react';
import { Lock, CheckCircle2, AlertCircle, MailCheck, KeyRound, ArrowLeft } from 'lucide-react';
import {
  isFirebaseConfigured,
  mapFirebaseAuthError,
  registerWithFirebaseEmail,
  resendFirebaseVerification,
  signInWithFirebaseEmail,
  signInWithGooglePopup,
  syncFirebaseUserProfileToFirestore,
} from '../utils/firebase';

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

const CLIENT_EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

function isValidEmailFormat(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 254 || trimmed.includes('..')) return false;
  if (!CLIENT_EMAIL_REGEX.test(trimmed)) return false;
  const parts = trimmed.split('@');
  if (parts.length !== 2) return false;
  const domainLabels = parts[1].split('.');
  const tld = domainLabels[domainLabels.length - 1] || '';
  return tld.length >= 2 && domainLabels.every((l) => l.length > 0 && !l.startsWith('-') && !l.endsWith('-'));
}

interface GoogleIdentityAccounts {
  id: {
    initialize: (config: {
      client_id: string;
      callback: (response: { credential?: string }) => void;
    }) => void;
    renderButton: (
      parent: HTMLElement,
      options: { theme?: string; size?: string; width?: number | string; text?: string }
    ) => void;
  };
}

export function AuthPages({ mode, notice, onNavigate, onLoginSuccess }: AuthPageProps) {
  const isLogin = mode === 'login';
  const isVerifyRoute = mode === 'verify';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);

  // Real email verification step states
  const [verificationStep, setVerificationStep] = useState<'none' | 'otp' | 'firebase-inbox'>(() =>
    isVerifyRoute ? 'otp' : 'none'
  );
  const [pendingEmail, setPendingEmail] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [resending, setResending] = useState(false);

  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [firebaseGoogleEnabled, setFirebaseGoogleEnabled] = useState(() => isFirebaseConfigured());
  const [emailDeliveryConfigured, setEmailDeliveryConfigured] = useState<boolean | null>(null);
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const tokenCheckedRef = useRef(false);

  useEffect(() => {
    if (isVerifyRoute) {
      setVerificationStep('otp');
    } else {
      setVerificationStep('none');
    }
    setError('');
    setInfoNotice('');
    setSuccess('');
  }, [mode, isVerifyRoute]);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/providers')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setEmailDeliveryConfigured(Boolean(data.emailDeliveryConfigured));
        if (data.googleMode === 'firebase') {
          setFirebaseGoogleEnabled(true);
        }
        if (data.google && typeof data.googleClientId === 'string' && data.googleClientId.trim()) {
          setGoogleClientId(data.googleClientId.trim());
        } else {
          setGoogleClientId(null);
        }
      })
      .catch(() => {
        if (active) {
          setEmailDeliveryConfigured(false);
          setGoogleClientId(null);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Auto-verify email link token on /verify-email?token=...
  useEffect(() => {
    if (typeof window === 'undefined' || !isVerifyRoute || tokenCheckedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token')?.trim();
    if (!token) return;
    tokenCheckedRef.current = true;
    setLoading(true);
    setError('');
    fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (resp) => {
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || 'Email verification failed.');
        }
        if (data.token) localStorage.setItem('cc_token', data.token);
        if (data.user) {
          localStorage.setItem('cc_user', JSON.stringify(data.user));
          if (onLoginSuccess) onLoginSuccess(data.user, data.token);
        }
        setSuccess('Email verified! Redirecting to your free Dashboard...');
        setTimeout(() => onNavigate('/dashboard'), 500);
      })
      .catch((err) => {
        setError((err as Error).message || 'Verification link is invalid or expired.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [isVerifyRoute, onLoginSuccess, onNavigate]);

  useEffect(() => {
    if (firebaseGoogleEnabled || !isLogin || !googleClientId || !googleButtonRef.current) return;

    let cancelled = false;
    const renderGoogleButton = () => {
      const gsi = (window as unknown as { google?: { accounts?: GoogleIdentityAccounts } }).google?.accounts;
      if (cancelled || !gsi || !googleButtonRef.current) return;

      googleButtonRef.current.innerHTML = '';
      gsi.id.initialize({
        client_id: googleClientId,
        callback: async ({ credential }) => {
          if (!credential) {
            setError('Google did not return a verified credential token.');
            return;
          }
          setError('');
          setLoading(true);
          try {
            const resp = await fetch('/api/auth/google', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ credential }),
            });
            const data = await resp.json();
            if (!resp.ok) {
              throw new Error(data.error || 'Google authentication failed.');
            }
            if (data.token) localStorage.setItem('cc_token', data.token);
            if (data.user) {
              localStorage.setItem('cc_user', JSON.stringify(data.user));
              if (onLoginSuccess) onLoginSuccess(data.user, data.token);
            }
            setSuccess('Signed in with Google! Redirecting to Dashboard...');
            setTimeout(() => onNavigate('/dashboard'), 400);
          } catch (err) {
            setError((err as Error).message || 'Google sign-in error.');
          } finally {
            setLoading(false);
          }
        },
      });
      gsi.id.renderButton(googleButtonRef.current, {
        theme: 'outline',
        size: 'large',
        width: 418,
        text: 'signin_with',
      });
    };

    const existingScript = document.querySelector<HTMLScriptElement>('script[data-google-gsi="true"]');
    if ((window as unknown as { google?: { accounts?: GoogleIdentityAccounts } }).google?.accounts) {
      renderGoogleButton();
    } else if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset.googleGsi = 'true';
      script.onload = renderGoogleButton;
      document.head.appendChild(script);
    } else {
      existingScript.addEventListener('load', renderGoogleButton);
      return () => {
        cancelled = true;
        existingScript.removeEventListener('load', renderGoogleButton);
      };
    }

    return () => {
      cancelled = true;
    };
  }, [firebaseGoogleEnabled, isLogin, googleClientId, onLoginSuccess, onNavigate]);

  const exchangeFirebaseTokenForSession = async (
    firebaseIdToken: string,
    firebaseUser?: Parameters<typeof syncFirebaseUserProfileToFirestore>[0],
    provider: 'google' | 'password' = 'google'
  ) => {
    const resp = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firebaseIdToken }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || 'Account verification failed.');
    }
    if (firebaseUser) {
      await syncFirebaseUserProfileToFirestore(firebaseUser, provider).catch(() => {
        // Logged internally
      });
    }
    if (data.token) localStorage.setItem('cc_token', data.token);
    if (data.user) {
      localStorage.setItem('cc_user', JSON.stringify(data.user));
      if (onLoginSuccess) onLoginSuccess(data.user, data.token);
    }
    setSuccess('Signed in cleanly! Redirecting to Dashboard...');
    setTimeout(() => onNavigate('/dashboard'), 400);
  };

  const handleFirebaseGoogleSignIn = async () => {
    setError('');
    setInfoNotice('');
    setSuccess('');
    setGoogleLoading(true);
    try {
      const { firebaseIdToken, firebaseUser } = await signInWithGooglePopup();
      await exchangeFirebaseTokenForSession(firebaseIdToken, firebaseUser, 'google');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const targetEmail = (pendingEmail || email).trim();
    const cleanCode = verificationCode.trim();
    if (!isValidEmailFormat(targetEmail) || !/^\d{6}$/.test(cleanCode)) {
      setError('Enter your email address and the 6-digit verification code sent to your inbox.');
      return;
    }

    setLoading(true);
    try {
      const resp = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, code: cleanCode }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Verification failed.');
      }
      if (data.token) localStorage.setItem('cc_token', data.token);
      if (data.user) {
        localStorage.setItem('cc_user', JSON.stringify(data.user));
        if (onLoginSuccess) onLoginSuccess(data.user, data.token);
      }
      setSuccess('Email verified! Opening your free Dashboard...');
      setTimeout(() => onNavigate('/dashboard'), 450);
    } catch (err) {
      setError((err as Error).message || 'Invalid verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    const targetEmail = (pendingEmail || email).trim();
    if (!isValidEmailFormat(targetEmail)) {
      setError('Enter a valid email address first.');
      return;
    }
    setResending(true);
    setError('');
    setInfoNotice('');
    try {
      if (verificationStep === 'firebase-inbox' && password) {
        const res = await resendFirebaseVerification(targetEmail, password);
        if (res.alreadyVerified && res.firebaseIdToken) {
          await exchangeFirebaseTokenForSession(res.firebaseIdToken, res.firebaseUser, 'password');
          return;
        }
        setInfoNotice(`Verification link re-sent to ${targetEmail}. Check your inbox and spam folder.`);
      } else {
        const resp = await fetch('/api/auth/resend-verification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: targetEmail }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || 'Could not resend verification email.');
        }
        setInfoNotice(data.message || `New verification code sent to ${targetEmail}.`);
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoNotice('');
    setSuccess('');

    const normalizedEmail = email.trim();
    if (!normalizedEmail || !password) {
      setError('Please fill in all required fields.');
      return;
    }

    if (!isValidEmailFormat(normalizedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (!isLogin) {
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      if (!acceptTerms) {
        setError('You must accept the terms and conditions.');
        return;
      }
    }

    setLoading(true);
    try {
      if (isLogin) {
        const resp = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: normalizedEmail, password }),
        });
        const data = await resp.json();

        if (resp.ok && data.token && data.user) {
          localStorage.setItem('cc_token', data.token);
          localStorage.setItem('cc_user', JSON.stringify(data.user));
          if (onLoginSuccess) onLoginSuccess(data.user, data.token);
          setSuccess('Login successful! Redirecting to Dashboard...');
          setTimeout(() => onNavigate('/dashboard'), 500);
          return;
        }

        if (resp.status === 403 && data.code === 'EMAIL_NOT_VERIFIED') {
          setPendingEmail(normalizedEmail);
          setVerificationStep('otp');
          setError(data.error || 'Please verify your email address before signing in.');
          return;
        }

        // If local store returned 401 and Firebase Auth is active, check verified Firebase Email/Password account
        if (resp.status === 401 && firebaseGoogleEnabled) {
          try {
            const { firebaseIdToken, firebaseUser } = await signInWithFirebaseEmail(
              normalizedEmail,
              password
            );
            await exchangeFirebaseTokenForSession(firebaseIdToken, firebaseUser, 'password');
            return;
          } catch (fbErr) {
            const fbCode = (fbErr as { code?: string })?.code;
            if (fbCode === 'EMAIL_NOT_VERIFIED') {
              setPendingEmail(normalizedEmail);
              setVerificationStep('firebase-inbox');
              setError(mapFirebaseAuthError(fbErr));
              return;
            }
            if (fbCode !== 'auth/operation-not-allowed') {
              throw new Error(data.error || 'Invalid email or password.');
            }
          }
        }

        throw new Error(data.error || 'Invalid email or password.');
      } else {
        // SIGN UP WITH MANDATORY REAL EMAIL VERIFICATION
        if (emailDeliveryConfigured === false && firebaseGoogleEnabled) {
          // Use Firebase real email verification delivery if server SMTP/Resend isn't configured
          try {
            const res = await registerWithFirebaseEmail(normalizedEmail, password);
            setPendingEmail(res.email);
            setVerificationStep('firebase-inbox');
            setSuccess(
              `Verification link sent to ${res.email}. Open your inbox and verify your email before signing in.`
            );
            return;
          } catch (fbErr) {
            throw new Error(mapFirebaseAuthError(fbErr));
          }
        }

        const resp = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: normalizedEmail,
            password,
            username: normalizedEmail.split('@')[0],
          }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          // If server email delivery isn't configured and Firebase exists, attempt Firebase verification fallback
          if (data.code === 'EMAIL_DELIVERY_NOT_CONFIGURED' && firebaseGoogleEnabled) {
            try {
              const res = await registerWithFirebaseEmail(normalizedEmail, password);
              setPendingEmail(res.email);
              setVerificationStep('firebase-inbox');
              setSuccess(
                `Verification link sent to ${res.email}. Open your inbox and verify your email before signing in.`
              );
              return;
            } catch (fbErr) {
              throw new Error(mapFirebaseAuthError(fbErr));
            }
          }
          throw new Error(data.error || 'Sign up failed. Please check your details.');
        }

        // Strict verification gate: server NEVER issues a session token until verified!
        setPendingEmail(data.email || normalizedEmail);
        setVerificationStep('otp');
        setSuccess(
          data.message ||
            `Verification email sent to ${data.email || normalizedEmail}. Enter the 6-digit code below to activate your account.`
        );
      }
    } catch (err) {
      setError((err as Error).message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#141414] min-h-[80vh] py-12 sm:py-16 px-4 flex items-center justify-center">
      <div className="w-full max-w-[500px] bg-[#1a1a1a] border border-white/[0.08] rounded-lg shadow-2xl p-8 sm:p-10 relative">
        <div className="text-center mb-8">
          <h1 className="text-[28px] sm:text-[32px] font-bold text-white tracking-tight">
            {verificationStep !== 'none'
              ? 'Verify Your Email'
              : isLogin
                ? 'Login'
                : 'Sign Up — 100% Free'}
          </h1>
          {verificationStep === 'none' ? (
            <p className="mt-2 text-[14.5px] text-neutral-400">
              {isLogin ? "Don't have an account? " : 'Already have an account? '}
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setInfoNotice('');
                  setSuccess('');
                  onNavigate(isLogin ? '/register' : '/login');
                }}
                className="text-[#e53e3e] hover:underline font-medium focus:outline-none cursor-pointer"
              >
                {isLogin ? 'Sign up.' : 'Sign in.'}
              </button>
            </p>
          ) : (
            <p className="mt-2 text-[13.5px] text-neutral-400">
              Email verification is required before opening your Dashboard.
            </p>
          )}
        </div>

        {notice && !error && !success && !infoNotice && (
          <div className="mb-6 p-3.5 bg-amber-950/40 border border-amber-700/50 rounded-md flex items-center gap-3 text-amber-200 text-[13.5px]">
            <Lock className="w-4 h-4 shrink-0 text-amber-400" />
            <span>{notice}</span>
          </div>
        )}

        {infoNotice && !error && (
          <div className="mb-6 p-3.5 bg-neutral-900/90 border border-white/15 rounded-md flex items-center gap-3 text-neutral-200 text-[13.5px]">
            <AlertCircle className="w-4 h-4 shrink-0 text-neutral-400" />
            <span>{infoNotice}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 p-3.5 bg-red-950/40 border border-red-800/60 rounded-md flex items-center gap-3 text-red-300 text-[13.5px]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mb-6 p-3.5 bg-emerald-950/40 border border-emerald-800/60 rounded-md flex items-center gap-3 text-emerald-300 text-[13.5px]">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{success}</span>
          </div>
        )}

        {verificationStep === 'firebase-inbox' ? (
          <div className="space-y-5">
            <div className="p-5 rounded-lg bg-[#141414] border border-white/10 text-center space-y-3">
              <MailCheck className="w-9 h-9 text-[#e53e3e] mx-auto" />
              <div className="text-[15px] font-semibold text-white">
                Check your inbox ({pendingEmail || email})
              </div>
              <p className="text-[13px] text-neutral-400 leading-relaxed">
                Click the verification link sent to your email address. Once confirmed, return here and click the button below to enter your free Dashboard.
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              {password && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    setError('');
                    setLoading(true);
                    try {
                      const { firebaseIdToken, firebaseUser } = await signInWithFirebaseEmail(
                        pendingEmail || email,
                        password
                      );
                      await exchangeFirebaseTokenForSession(firebaseIdToken, firebaseUser, 'password');
                    } catch (err) {
                      setError(mapFirebaseAuthError(err));
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="w-full bg-[#c53030] hover:bg-[#b91c1c] text-white font-medium py-3 rounded text-[14.5px] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Checking verification status...' : "I've Verified My Email — Continue"}
                </button>
              )}

              <button
                type="button"
                disabled={resending}
                onClick={handleResendCode}
                className="w-full bg-white/10 hover:bg-white/15 text-neutral-200 font-medium py-2.5 rounded text-[13.5px] transition-colors cursor-pointer disabled:opacity-50"
              >
                {resending ? 'Sending link...' : 'Resend Verification Email'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setVerificationStep('none');
                  onNavigate('/login');
                }}
                className="inline-flex items-center justify-center gap-1.5 text-xs text-neutral-400 hover:text-white pt-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
              </button>
            </div>
          </div>
        ) : verificationStep === 'otp' ? (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="p-4 rounded-lg bg-[#141414] border border-white/10 flex items-start gap-3">
              <KeyRound className="w-5 h-5 text-[#e53e3e] shrink-0 mt-0.5" />
              <div className="text-[13px] text-neutral-300 leading-relaxed">
                Enter the 6-digit verification code sent to{' '}
                <strong className="text-white">{pendingEmail || email || 'your email'}</strong>, or open the verification link inside that email.
              </div>
            </div>

            {!pendingEmail && (
              <div>
                <label htmlFor="verify-email" className="block text-[13px] font-medium text-neutral-300 mb-1.5">
                  Email Address
                </label>
                <input
                  id="verify-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full bg-[#141414] border border-white/15 focus:border-[#e53e3e] rounded px-3.5 py-2.5 text-white text-[14px] outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="verify-code" className="block text-[13px] font-medium text-neutral-300 mb-1.5">
                6-Digit Verification Code
              </label>
              <input
                id="verify-code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-full bg-[#141414] border border-white/15 focus:border-[#e53e3e] rounded px-3.5 py-3 text-white text-center font-mono text-[20px] tracking-[0.4em] outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#c53030] hover:bg-[#b91c1c] text-white font-medium py-3 rounded text-[14.5px] transition-colors cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Verify Email & Continue'}
            </button>

            <div className="flex items-center justify-between pt-2 text-[12.5px]">
              <button
                type="button"
                disabled={resending}
                onClick={handleResendCode}
                className="text-[#e53e3e] hover:underline cursor-pointer disabled:opacity-50"
              >
                {resending ? 'Sending...' : 'Resend verification code'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setVerificationStep('none');
                  onNavigate('/login');
                }}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                Back to Sign In
              </button>
            </div>
          </form>
        ) : (
          <>
            {(firebaseGoogleEnabled || (isLogin && googleClientId)) && (
              <>
                <div className="mb-5">
                  {firebaseGoogleEnabled ? (
                    <button
                      type="button"
                      onClick={handleFirebaseGoogleSignIn}
                      disabled={googleLoading || loading}
                      className="w-full bg-white hover:bg-neutral-100 active:bg-neutral-200 text-[#1f1f1f] font-medium py-2.5 px-4 rounded border border-white/20 transition-colors flex items-center justify-center gap-3 text-[14.5px] disabled:opacity-60 cursor-pointer shadow-sm"
                    >
                      {googleLoading ? (
                        <>
                          <span className="w-4 h-4 border-2 border-neutral-600 border-t-transparent rounded-full animate-spin" />
                          <span>Connecting to Google...</span>
                        </>
                      ) : (
                        <>
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 48 48"
                            className="w-5 h-5 shrink-0"
                            aria-hidden="true"
                          >
                            <path
                              fill="#EA4335"
                              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                            />
                            <path
                              fill="#4285F4"
                              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                            />
                            <path
                              fill="#34A853"
                              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                            />
                          </svg>
                          <span>{isLogin ? 'Sign in with Google' : 'Continue with Google'}</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div ref={googleButtonRef} className="w-full flex justify-center" />
                  )}
                </div>

                <div className="relative flex py-2 items-center mb-5">
                  <div className="flex-grow border-t border-white/10"></div>
                  <span className="flex-shrink mx-4 text-neutral-500 text-[13px]">or</span>
                  <div className="flex-grow border-t border-white/10"></div>
                </div>
              </>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="auth-email" className="block text-[13px] font-medium text-neutral-300 mb-1.5">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  required
                  className="w-full bg-[#141414] border border-white/15 focus:border-[#e53e3e] rounded px-3.5 py-2.5 text-white text-[14px] outline-none transition-colors"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="auth-password" className="block text-[13px] font-medium text-neutral-300">
                    Password
                  </label>
                  {isLogin && (
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setSuccess('');
                        setInfoNotice(
                          'Sign in with Google if your account is linked to Google, or contact support@zeloconvert.ai.studio for workspace assistance.'
                        );
                      }}
                      className="text-[12.5px] text-[#e53e3e] hover:underline focus:outline-none cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  minLength={isLogin ? undefined : 6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full bg-[#141414] border border-white/15 focus:border-[#e53e3e] rounded px-3.5 py-2.5 text-white text-[14px] outline-none transition-colors"
                />
              </div>

              {!isLogin && (
                <div>
                  <label htmlFor="auth-confirm-password" className="block text-[13px] font-medium text-neutral-300 mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    id="auth-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    className="w-full bg-[#141414] border border-white/15 focus:border-[#e53e3e] rounded px-3.5 py-2.5 text-white text-[14px] outline-none transition-colors"
                  />
                </div>
              )}

              {!isLogin && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      id="terms"
                      checked={acceptTerms}
                      onChange={(e) => setAcceptTerms(e.target.checked)}
                      className="rounded border-white/20 bg-[#141414] text-[#e53e3e] focus:ring-0 w-4 h-4 cursor-pointer"
                    />
                    <label htmlFor="terms" className="text-[13px] text-neutral-300 cursor-pointer">
                      I accept the{' '}
                      <button
                        type="button"
                        onClick={() => onNavigate('/terms')}
                        className="text-[#e53e3e] hover:underline"
                      >
                        terms and conditions
                      </button>
                      .
                    </label>
                  </div>
                  <p className="text-[12px] text-neutral-400">
                    Email sign-up sends a real verification link or 6-digit code to your inbox before activating your free Dashboard.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 bg-[#c53030] hover:bg-[#b91c1c] active:bg-[#991b1b] text-white font-medium py-3 rounded text-[14.5px] transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    Processing...
                  </>
                ) : isLogin ? (
                  'Continue'
                ) : (
                  'Sign Up & Verify Email'
                )}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
