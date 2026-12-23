import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, LogOut, Settings } from 'lucide-react';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { usePlatform } from '../../context/PlatformContext';
import { RenzuLogo } from '../../components/RenzuLogo';
import { Header } from '../../components/Header';
import { GlobalSearchModal } from '../../components/GlobalSearchModal';
import { Footer } from '../../components/Footer';
import { AdminPreviewBanner } from '../../components/AdminPreviewBanner';
import { PageEntrance, ScrollProgressBar } from '../../components/MotionPrimitives';
import { HomePage } from '../HomePage';
import { AdminLoginScreen } from './AdminLoginScreen';

/**
 * Secret Token-Protected Developer Review / Preview Route (/renzu-preview & /renzu-review)
 *
 * Allows only an administrator verified with an active PostgreSQL token (from the `tokens` table)
 * that has Review/Preview permission to inspect the live Home page and full platform
 * while public visitors see the Launch Countdown or Maintenance page.
 */
export function SecretPreviewPage() {
  const {
    session,
    checkingSession,
    hasCheckedSession,
    setAuthenticatedSession,
    setPreviewUnlocked,
    ensureVerified,
    logout,
  } = useAdminAuth();
  const { data: platformData, notify } = usePlatform();

  useEffect(() => {
    void ensureVerified();
  }, [ensureVerified]);

  useEffect(() => {
    if (session && session.canAccessPreview !== false) {
      setPreviewUnlocked(true);
    }
  }, [session, setPreviewUnlocked]);

  if (!hasCheckedSession || checkingSession) {
    return (
      <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center gap-4 p-6">
        <RenzuLogo
          size="md"
          text={platformData?.settings?.logoText || 'RENZU'}
          logoUrl={platformData?.settings?.logoUrl}
        />
        <div className="flex items-center gap-2.5 text-xs text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#FF2020]" />
          <span>Verifying secret preview credentials...</span>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <AdminLoginScreen
        mode="preview"
        onAuthenticated={(token, actor, expiresAt, perms) => {
          setAuthenticatedSession(token, actor, expiresAt, true, perms);
          notify('Secret Home Preview unlocked. Public visitors remain on the active landing mode.');
        }}
      />
    );
  }

  if (session.canAccessPreview === false) {
    return (
      <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full rounded-2xl border border-[#FF2020]/35 bg-[#0B0B0D] p-8 space-y-5">
          <RenzuLogo
            size="md"
            text={platformData?.settings?.logoText || 'RENZU'}
            logoUrl={platformData?.settings?.logoUrl}
          />
          <div className="space-y-2">
            <h1 className="text-lg font-display font-bold text-white">Review / Preview Restricted</h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Your active token (<span className="text-white font-medium">{session.actor}</span>) does not include{' '}
              <span className="font-mono text-zinc-200">/renzu-review</span> /{' '}
              <span className="font-mono text-zinc-200">/renzu-preview</span> permission.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {session.canAccessControl !== false && (
              <Link
                to="/renzu-control"
                className="h-9 px-4 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider inline-flex items-center gap-1.5"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>OPEN RENZU CONTROL</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="h-9 px-4 rounded-lg border border-white/15 hover:border-white/30 text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Switch Token</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-renzu-bg text-renzu-text pb-14">
      <ScrollProgressBar />
      <Header />
      <GlobalSearchModal />
      <main className="flex-1">
        <PageEntrance routeKey="/renzu-preview">
          <HomePage />
        </PageEntrance>
      </main>
      <Footer />
      <AdminPreviewBanner />
    </div>
  );
}
