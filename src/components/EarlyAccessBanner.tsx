import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Home, KeyRound, LogOut } from 'lucide-react';
import { useEarlyAccess } from '../context/EarlyAccessContext';
import { usePlatform } from '../context/PlatformContext';
import { formatDate } from '../lib/api';

export function EarlyAccessBanner() {
  const { session, pendingWelcome, logout } = useEarlyAccess();
  const { notify } = usePlatform();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  if (!session || pendingWelcome) return null;

  const isOnEarlyHome = pathname === '/early-access' || pathname === '/early-access/home' || pathname === '/';

  const handleSignOut = async () => {
    await logout();
    navigate('/early-access');
    notify('Early Access session closed.', 'info');
  };

  return (
    <div
      role="region"
      aria-label="RENZU Early Access Session Bar"
      className="fixed bottom-0 inset-x-0 z-[72] border-t border-renzu-accent/35 bg-renzu-surface/95 backdrop-blur-xl text-renzu-text shadow-[0_-12px_36px_rgba(0,0,0,0.72)]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 min-h-11 py-1.5 flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-x-2.5 min-w-0 overflow-hidden">
          <span className="inline-flex items-center gap-1.5 font-display font-bold tracking-[0.12em] text-renzu-accent-bright uppercase whitespace-nowrap shrink-0">
            <KeyRound className="w-3.5 h-3.5 shrink-0" />
            <span>Early Access</span>
          </span>
          <span className="text-zinc-600 shrink-0" aria-hidden="true">
            ·
          </span>
          <span className="text-zinc-200 font-medium truncate">
            {session.testerName}
          </span>
          <span className="text-zinc-600 hidden sm:inline shrink-0" aria-hidden="true">
            ·
          </span>
          <span className="text-zinc-400 hidden sm:inline font-mono tabular-nums whitespace-nowrap shrink-0">
            Valid until {formatDate(session.tokenExpiresAt)}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isOnEarlyHome && (
            <Link
              to="/early-access"
              className="h-7 px-2.5 rounded-md border border-white/12 bg-white/[0.04] hover:border-white/25 text-zinc-200 hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Home className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Early Home</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="h-7 px-2.5 rounded-md border border-white/12 hover:border-renzu-accent/50 hover:text-renzu-accent-bright text-zinc-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
