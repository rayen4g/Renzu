import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { signInWithPopup } from 'firebase/auth';
import { AlertCircle, ArrowLeft, Eye, EyeOff, KeyRound, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { auth, googleAuthProvider, isFirebaseClientEnabled } from '../../lib/firebase';
import { apiRequest } from '../../lib/api';
import { usePlatform } from '../../context/PlatformContext';
import { RenzuLogo } from '../../components/RenzuLogo';

interface AuthStatus {
  configured: boolean;
  needsBootstrap: boolean;
  source: 'environment' | 'database' | 'unclaimed';
  minLength: number;
  googleAuthEnabled?: boolean;
}

interface AdminLoginScreenProps {
  onAuthenticated: (
    token: string,
    actor: string,
    expiresAt: number,
    perms?: {
      sessionId?: string;
      memberName?: string;
      isHeadAdmin?: boolean;
      canAccessControl?: boolean;
      canAccessPreview?: boolean;
    }
  ) => void;
  mode?: 'control' | 'preview';
}

export function AdminLoginScreen({ onAuthenticated, mode = 'control' }: AdminLoginScreenProps) {
  const isPreviewMode = mode === 'preview';
  const { data: platformData } = usePlatform();
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<AuthStatus>('/api/admin/auth/status')
      .then((res) => {
        if (active) setStatus(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to reach authentication service.');
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const minLen = status?.minLength || 14;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (passcode.length < minLen) {
      setError(`Administrator passcode must be at least ${minLen} characters.`);
      return;
    }

    setSubmitting(true);
    try {
      if (status?.needsBootstrap) {
        if (passcode !== confirmPasscode) {
          setError('Passcode confirmation does not match.');
          setSubmitting(false);
          return;
        }
        const res = await apiRequest<{
          token: string;
          sessionId?: string;
          actor: string;
          memberName?: string;
          isHeadAdmin?: boolean;
          expiresAt: number;
          canAccessControl?: boolean;
          canAccessPreview?: boolean;
        }>('/api/admin/auth/bootstrap', {
          method: 'POST',
          body: JSON.stringify({ passcode, confirmPasscode }),
        });
        onAuthenticated(res.token, res.actor, res.expiresAt, {
          sessionId: res.sessionId,
          memberName: res.memberName || res.actor,
          isHeadAdmin: res.isHeadAdmin === true,
          canAccessControl: res.canAccessControl !== false,
          canAccessPreview: res.canAccessPreview !== false,
        });
      } else {
        const res = await apiRequest<{
          token: string;
          sessionId?: string;
          actor: string;
          memberName?: string;
          isHeadAdmin?: boolean;
          expiresAt: number;
          canAccessControl?: boolean;
          canAccessPreview?: boolean;
        }>('/api/admin/auth/login', {
          method: 'POST',
          body: JSON.stringify({ passcode, target: isPreviewMode ? 'preview' : 'control' }),
        });
        onAuthenticated(res.token, res.actor, res.expiresAt, {
          sessionId: res.sessionId,
          memberName: res.memberName || res.actor,
          isHeadAdmin: res.isHeadAdmin === true,
          canAccessControl: res.canAccessControl !== false,
          canAccessPreview: res.canAccessPreview !== false,
        });
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const showGoogleLogin = Boolean(status?.googleAuthEnabled && isFirebaseClientEnabled && auth && googleAuthProvider);

  const handleGoogleLogin = async () => {
    if (!auth || !googleAuthProvider) return;
    setError(null);
    setGoogleSubmitting(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const res = await apiRequest<{
        token: string;
        sessionId?: string;
        actor: string;
        memberName?: string;
        isHeadAdmin?: boolean;
        expiresAt: number;
        canAccessControl?: boolean;
        canAccessPreview?: boolean;
      }>('/api/admin/auth/firebase-login', {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      });
      onAuthenticated(res.token, res.actor, res.expiresAt, {
        sessionId: res.sessionId,
        memberName: res.memberName || res.actor,
        isHeadAdmin: res.isHeadAdmin === true,
        canAccessControl: res.canAccessControl !== false,
        canAccessPreview: res.canAccessPreview !== false,
      });
    } catch (err: any) {
      setError(err?.message || 'Google authentication was cancelled or unauthorized.');
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center p-5 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[36rem] h-[24rem] rounded-full bg-[#FF2020]/10 blur-[120px]"
      />

      <div className="relative z-10 w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <RenzuLogo
            size="lg"
            text={platformData?.settings?.logoText || 'RENZU'}
            logoUrl={platformData?.settings?.logoUrl}
          />
          <p className="mt-3 text-xs font-display tracking-[0.2em] text-zinc-500">
            {isPreviewMode ? 'SECRET DEVELOPER PREVIEW' : 'PRIVATE CONTROL DASHBOARD'}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.1] bg-[#0B0B0D]/95 backdrop-blur-xl p-7 sm:p-8 shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
          {loadingStatus ? (
            <div className="py-12 flex flex-col items-center gap-3 text-zinc-400 text-sm">
              <Loader2 className="w-5 h-5 animate-spin text-[#FF2020]" />
              <span>Verifying control gateway...</span>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <div className="flex items-center gap-2 text-[#FF3B3B] text-xs font-display font-semibold tracking-[0.14em] mb-1.5">
                  {status?.needsBootstrap ? (
                    <>
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>FIRST-RUN INITIALIZATION</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>{isPreviewMode ? 'TOKEN-PROTECTED PREVIEW' : 'ADMINISTRATOR ACCESS'}</span>
                    </>
                  )}
                </div>
                <h1 className="text-xl font-display font-bold text-white">
                  {status?.needsBootstrap
                    ? 'Initialize Control Access Token'
                    : isPreviewMode
                      ? 'Unlock Secret Home Preview'
                      : 'Sign in to RENZU Control'}
                </h1>
                <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                  {status?.needsBootstrap
                    ? `Create your primary RENZU Control access token (${minLen}+ characters). It is hashed server-side with scrypt and stored in PostgreSQL.`
                    : isPreviewMode
                      ? 'Enter your active RENZU Control access token (verified against PostgreSQL) to inspect the live Home page and platform while Launch or Maintenance mode is active for public visitors.'
                      : showGoogleLogin
                        ? 'Enter an active RENZU Control access token (verified against PostgreSQL) or sign in with your authorized Google account.'
                        : 'Enter an active RENZU Control access token verified directly against PostgreSQL.'}
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 p-3.5 rounded-lg border border-[#FF2020]/40 bg-[#FF2020]/10 text-xs text-red-200"
                >
                  <AlertCircle className="w-4 h-4 text-[#FF2020] shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="renzu-passcode" className="text-xs font-medium text-zinc-300">
                      {status?.needsBootstrap ? 'New Control Access Token' : 'Control Access Token'}
                    </label>
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        passcode.length >= minLen ? 'text-emerald-400' : 'text-zinc-500'
                      }`}
                    >
                      {passcode.length}/{minLen}+ chars
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      id="renzu-passcode"
                      type={showPasscode ? 'text' : 'password'}
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      autoComplete={status?.needsBootstrap ? 'new-password' : 'current-password'}
                      placeholder={`Enter ${minLen}+ character access token`}
                      required
                      className="w-full h-11 pl-4 pr-11 rounded-lg border border-white/12 bg-[#050505] text-sm text-white placeholder:text-zinc-600 focus:border-[#FF2020] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasscode((prev) => !prev)}
                      aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white transition-colors"
                    >
                      {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {status?.needsBootstrap && (
                  <div>
                    <label htmlFor="renzu-confirm" className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Confirm Passcode
                    </label>
                    <input
                      id="renzu-confirm"
                      type={showPasscode ? 'text' : 'password'}
                      value={confirmPasscode}
                      onChange={(e) => setConfirmPasscode(e.target.value)}
                      autoComplete="new-password"
                      placeholder="Re-enter passcode"
                      required
                      className="w-full h-11 px-4 rounded-lg border border-white/12 bg-[#050505] text-sm text-white placeholder:text-zinc-600 focus:border-[#FF2020] focus:outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-lg bg-[#FF2020] hover:bg-[#e01919] disabled:opacity-60 text-white text-xs font-display font-bold tracking-[0.14em] flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(255,32,32,0.35)] transition-all"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>VERIFYING...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        {status?.needsBootstrap
                          ? 'INITIALIZE & ENTER'
                          : isPreviewMode
                            ? 'UNLOCK HOME PREVIEW'
                            : 'UNLOCK DASHBOARD'}
                      </span>
                    </>
                  )}
                </button>
              </form>

              {showGoogleLogin && (
                <>
                  <div className="my-5 flex items-center gap-3">
                    <div className="flex-1 h-px bg-white/[0.08]" />
                    <span className="text-[11px] text-zinc-500">OR</span>
                    <div className="flex-1 h-px bg-white/[0.08]" />
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={googleSubmitting}
                    className="w-full h-11 rounded-lg border border-white/12 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06] disabled:opacity-60 text-zinc-200 text-xs font-medium flex items-center justify-center gap-2.5 transition-all"
                  >
                    {googleSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                        <path
                          fill="#EA4335"
                          d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.3 14.8c-.2-.8-.4-1.8-.4-2.8s.2-2 .4-2.8L1.6 6.4C.6 8.1 0 10 0 12s.6 3.9 1.6 5.6l3.7-2.8z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 20.4 7.4 23 12 23z"
                        />
                      </svg>
                    )}
                    <span>Sign in with Authorized Google Account</span>
                  </button>
                </>
              )}
            </>
          )}
        </div>

        <div className="mt-6 text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-200 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to RENZU Public Site</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
