import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  ExternalLink,
  Info,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { isFirebaseConfigured } from '../lib/firebase.ts';
import { apiGet } from '../services/api.ts';

interface AuthPageProps {
  onSuccess: () => void;
}

type AuthMode = 'signin' | 'signup' | 'reset';

interface AuthStatusInfo {
  projectId: string;
  authDomain: string;
  googleSignInConfigured: boolean;
  emailPasswordEnabled: boolean;
  providerCheckMessage: string;
  authorizedDomains?: string[];
  currentHostAuthorized?: boolean;
  consoleProvidersUrl: string;
  consoleSettingsUrl: string;
}

function mapFirebaseAuthError(err: unknown, currentHost: string, statusInfo: AuthStatusInfo | null): string {
  const code = (err as { code?: string })?.code || '';
  const message = err instanceof Error ? err.message : '';

  if (
    code === 'auth/operation-not-allowed' ||
    code === 'auth/password-login-disabled' ||
    code === 'auth/admin-restricted-operation' ||
    message.includes('OPERATION_NOT_ALLOWED') ||
    message.includes('PASSWORD_LOGIN_DISABLED')
  ) {
    return `Email/Password sign-in is currently disabled in Firebase Authentication for project "${statusInfo?.projectId || 'your project'}". Enable Email/Password in Firebase Console > Authentication > Sign-in method, or use "Continue with Google" above.`;
  }

  if (code === 'auth/unauthorized-domain' || message.includes('unauthorized-domain')) {
    return `The domain "${currentHost}" is not in Firebase Authorized Domains. Add "${currentHost}" in Firebase Console > Authentication > Settings > Authorized domains.`;
  }

  if (code === 'auth/popup-blocked') {
    return 'Popup sign-in was blocked by your browser. Switching to redirect sign-in or allow popups and try again.';
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in was closed before completing. Click "Continue with Google" to try again.';
  }

  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email using a different sign-in method (such as Google). Please sign in using that method.';
  }

  if (code === 'auth/web-storage-unsupported') {
    return 'Your browser currently blocks local storage or cookies needed for sign-in. Enable cookies/storage for this site and try again.';
  }

  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    message.includes('INVALID_LOGIN_CREDENTIALS')
  ) {
    return 'Incorrect email or password. Double-check your details or switch to "Recover" to reset your password.';
  }

  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }

  if (code === 'auth/missing-password') {
    return 'Please enter your password.';
  }

  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Switch to "Sign In" or use "Continue with Google".';
  }

  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters long.';
  }

  if (code === 'auth/user-disabled') {
    return 'This account has been disabled. Please contact support.';
  }

  if (code === 'auth/too-many-requests') {
    return 'Too many consecutive attempts. Please wait a minute and try again.';
  }

  if (code === 'auth/network-request-failed') {
    return 'Network error while reaching Firebase Authentication. Check your internet connection and try again.';
  }

  return message || 'Authentication failed. Please try again.';
}

export const AuthPage: React.FC<AuthPageProps> = ({ onSuccess }) => {
  const {
    user,
    loading: authLoading,
    syncError,
    redirectError,
    clearRedirectError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    logout,
  } = useAuth();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [statusInfo, setStatusInfo] = useState<AuthStatusInfo | null>(null);

  const currentHost =
    typeof window !== 'undefined' ? window.location.hostname : 'current-host';

  const loadAuthStatus = useCallback(async (forceRefresh = false) => {
    setCheckingStatus(true);
    try {
      const res = await apiGet<AuthStatusInfo>(
        forceRefresh ? '/api/auth/status?refresh=1' : '/api/auth/status'
      );
      setStatusInfo(res);
    } catch {
      // Non-blocking
    } finally {
      setCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    void loadAuthStatus(false);
  }, [loadAuthStatus]);

  useEffect(() => {
    if (redirectError) {
      setError(mapFirebaseAuthError(redirectError, currentHost, statusInfo));
      clearRedirectError();
    }
  }, [redirectError, currentHost, statusInfo, clearRedirectError]);

  if (!authLoading && user) {
    return (
      <div className="max-w-md mx-auto px-4 py-14">
        <div className="sky-card rounded-3xl border border-[#E0F2FE] p-7 sm:p-8 text-center space-y-5">
          <div className="h-11 w-11 rounded-2xl bg-[#E0F2FE] text-[#2563EB] flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-[#0F172A]">You Are Signed In</h1>
            <p className="text-xs text-slate-600">
              Signed in as{' '}
              <span className="font-semibold text-[#0F172A]">
                {user.displayName || user.email || 'Traveller'}
              </span>
              .
            </p>
            {syncError && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mt-2">
                {syncError}
              </p>
            )}
          </div>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onSuccess}
              className="w-full px-5 py-3 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors"
            >
              Continue to TravelMind AI
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out / Switch Account</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleGoogle = async () => {
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const outcome = await signInWithGoogle();
      if (outcome === 'signed_in') {
        onSuccess();
      } else {
        setSuccessMsg('Redirecting to Google Sign-In...');
      }
    } catch (err: unknown) {
      setError(mapFirebaseAuthError(err, currentHost, statusInfo));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const trimmedEmail = email.trim();
    const trimmedName = name.trim();

    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (mode === 'signup' && trimmedName.length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (mode !== 'reset' && password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(trimmedEmail, password);
        onSuccess();
      } else if (mode === 'signup') {
        await signUpWithEmail(trimmedName, trimmedEmail, password);
        onSuccess();
      } else {
        await sendPasswordReset(trimmedEmail);
        setSuccessMsg('Password recovery email sent. Check your inbox (and spam folder) to reset your password.');
      }
    } catch (err: unknown) {
      setError(mapFirebaseAuthError(err, currentHost, statusInfo));
    } finally {
      setBusy(false);
    }
  };

  const showEmailDisabledNote =
    statusInfo !== null && !statusInfo.emailPasswordEnabled && mode !== 'reset';

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="sky-card rounded-3xl border border-[#E0F2FE] p-7 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="h-11 w-11 rounded-2xl bg-[#E0F2FE] text-[#2563EB] flex items-center justify-center mx-auto">
            <Compass className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A]">
            {mode === 'signin' && 'Welcome Back to TravelMind AI'}
            {mode === 'signup' && 'Create Your TravelMind Account'}
            {mode === 'reset' && 'Recover Your Password'}
          </h1>
          <p className="text-xs text-slate-500">
            Save personalised itineraries, track trip status, and store travel memories securely.
          </p>
        </div>

        {!isFirebaseConfigured && (
          <div
            role="status"
            className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 leading-relaxed"
          >
            Firebase Authentication is not configured yet. Add <code className="font-mono">VITE_FIREBASE_*</code>{' '}
            environment variables or copy <code className="font-mono">firebase-applet-config.example.json</code>{' '}
            to <code className="font-mono">firebase-applet-config.json</code>.
          </div>
        )}

        {/* Google Sign-In */}
        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          <span>Continue with Google</span>
        </button>

        <div className="relative flex items-center justify-center">
          <div className="border-t border-slate-200 w-full" />
          <span className="bg-white px-3 text-xs text-slate-400 shrink-0">or with email</span>
          <div className="border-t border-slate-200 w-full" />
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F0F9FF]">
          {(
            [
              { id: 'signin', label: 'Sign In' },
              { id: 'signup', label: 'Sign Up' },
              { id: 'reset', label: 'Recover' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={mode === item.id}
              onClick={() => {
                setMode(item.id);
                setError(null);
                setSuccessMsg(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                mode === item.id ? 'bg-white text-[#2563EB] shadow-sm' : 'text-slate-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {error && (
          <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 leading-relaxed space-y-1.5">
            <p>{error}</p>
            {statusInfo && (error.includes('Firebase Console') || error.includes('Authorized Domains')) && (
              <div className="flex flex-wrap items-center gap-3 pt-0.5">
                <a
                  href={
                    error.includes('Authorized Domains')
                      ? statusInfo.consoleSettingsUrl
                      : statusInfo.consoleProvidersUrl
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
                >
                  <span>Open Firebase Authentication Settings</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => void loadAuthStatus(true)}
                  disabled={checkingStatus}
                  className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-[#2563EB]"
                >
                  <RefreshCw className={`h-3 w-3 ${checkingStatus ? 'animate-spin' : ''}`} />
                  <span>Re-check status</span>
                </button>
              </div>
            )}
          </div>
        )}

        {successMsg && (
          <div role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800 flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="auth-name">
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Rivera"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#38BDF8]"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="auth-email">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#38BDF8]"
            />
          </div>

          {mode !== 'reset' && (
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#0F172A]" htmlFor="auth-password">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#38BDF8]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors"
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            <span>
              {mode === 'signin' && 'Sign In with Email'}
              {mode === 'signup' && 'Create Account'}
              {mode === 'reset' && 'Send Reset Link'}
            </span>
          </button>
        </form>

        {showEmailDisabledNote && statusInfo && (
          <div className="rounded-xl bg-[#F0F9FF] border border-[#E0F2FE] px-3.5 py-2.5 text-[11px] text-slate-600 leading-relaxed flex items-start gap-2">
            <Info className="h-3.5 w-3.5 text-[#2563EB] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1.5">
              <p>
                If email sign-in returns a disabled-provider error, ensure{' '}
                <span className="font-semibold text-[#0F172A]">Email/Password</span> is enabled in
                Firebase Authentication for{' '}
                <span className="font-mono text-[#0F172A]">{statusInfo.projectId}</span>, or use{' '}
                <span className="font-semibold text-[#0F172A]">Continue with Google</span> above.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={statusInfo.consoleProvidersUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
                >
                  <span>Firebase Sign-in Providers</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => void loadAuthStatus(true)}
                  disabled={checkingStatus}
                  className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-[#2563EB]"
                >
                  <RefreshCw className={`h-3 w-3 ${checkingStatus ? 'animate-spin' : ''}`} />
                  <span>{checkingStatus ? 'Checking...' : 'Re-check status'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
