import { Link, useNavigate } from 'react-router-dom';
import { EyeOff, Lock, Settings, ShieldCheck } from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { usePlatform } from '../context/PlatformContext';

export function AdminPreviewBanner() {
  const { session, previewUnlocked, setPreviewUnlocked, logout } = useAdminAuth();
  const { data, notify } = usePlatform();
  const navigate = useNavigate();

  if (!session || !previewUnlocked) return null;

  const siteMode = data?.settings?.siteMode || 'live';
  const publicLabel =
    siteMode === 'launch'
      ? 'Public sees: Launch Countdown'
      : siteMode === 'maintenance'
        ? 'Public sees: Maintenance'
        : 'Public sees: Live Platform';

  const handleViewPublic = () => {
    setPreviewUnlocked(false);
    navigate('/');
    notify('Switched to public visitor view.', 'info');
  };

  const handleLockAndSignOut = async () => {
    await logout();
    navigate('/renzu-preview');
    notify('Secret preview locked and session signed out.', 'info');
  };

  return (
    <div
      role="region"
      aria-label="Secret Administrator Preview Bar"
      className="fixed bottom-0 inset-x-0 z-[75] border-t border-renzu-accent/40 bg-renzu-surface/95 backdrop-blur-xl text-renzu-text shadow-[0_-12px_40px_rgba(0,0,0,0.75)]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 min-h-11 py-1.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-display font-bold tracking-[0.14em] text-renzu-accent-bright uppercase">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Secret Admin Preview</span>
          </span>
          <span className="text-zinc-600 hidden sm:inline" aria-hidden="true">
            |
          </span>
          <span className="text-zinc-300 font-medium">{publicLabel}</span>
          <span className="text-zinc-600 hidden md:inline" aria-hidden="true">
            ·
          </span>
          <span className="text-zinc-500 hidden md:inline truncate max-w-[200px]">
            Token: {session.actor}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {session.canAccessControl !== false && (
            <Link
              to="/renzu-control"
              className="h-7 px-2.5 rounded-md bg-renzu-accent hover:bg-renzu-accent-hover text-white font-display font-semibold tracking-wider inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Edit in Control</span>
            </Link>
          )}

          {siteMode !== 'live' && (
            <button
              type="button"
              onClick={handleViewPublic}
              className="h-7 px-2.5 rounded-md border border-white/15 bg-white/[0.04] hover:border-white/30 text-zinc-200 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <EyeOff className="w-3.5 h-3.5 text-zinc-400" />
              <span className="hidden sm:inline">View Public Page</span>
              <span className="sm:hidden">Public</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleLockAndSignOut}
            className="h-7 px-2.5 rounded-md border border-white/10 hover:border-renzu-accent/50 hover:text-renzu-accent-bright text-zinc-400 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            title="Lock secret preview and sign out"
          >
            <Lock className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Lock</span>
          </button>
        </div>
      </div>
    </div>
  );
}
