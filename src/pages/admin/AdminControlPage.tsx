import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Crown,
  ExternalLink,
  Eye,
  FolderKanban,
  Gamepad2,
  Globe,
  Home,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Newspaper,
  Palette,
  RefreshCw,
  Settings,
  Share2,
  Shield,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { usePlatform } from '../../context/PlatformContext';
import { RenzuLogo } from '../../components/RenzuLogo';
import { AdminLoginScreen } from './AdminLoginScreen';
import {
  GamingManager,
  HomepageManager,
  NewsManager,
  OverviewPanel,
  ProjectsManager,
  PromptsManager,
} from './AdminEditors';
import {
  CreatorsManager,
  MediaLibraryManager,
  SecurityPanel,
  SocialManager,
  WebsiteSettingsManager,
} from './AdminSystemPanels';
import { AppearanceManager } from './AppearanceManager';
import { SeoManager } from './SeoManager';
import { EarlyAccessManager } from './EarlyAccessManager';
import type {
  ActivityLogItem,
  AiPrompt,
  AiToolItem,
  CategoryItem,
  CreatorProfile,
  GamingArticle,
  HomepageSection,
  NewsArticle,
  ProjectItem,
  SiteSettings,
  SocialLinkItem,
} from '../../types/renzu';

type TabKey =
  | 'overview'
  | 'homepage'
  | 'appearance'
  | 'seo'
  | 'news'
  | 'gaming'
  | 'prompts'
  | 'projects'
  | 'creators'
  | 'social'
  | 'media'
  | 'settings'
  | 'earlyAccess'
  | 'security';

const SIDEBAR_ITEMS: { key: TabKey; label: string; icon: any }[] = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'homepage', label: 'Homepage', icon: Home },
  { key: 'appearance', label: 'Appearance & Layout', icon: Palette },
  { key: 'seo', label: 'SEO & Share Widget', icon: Globe },
  { key: 'news', label: 'News & Blog', icon: Newspaper },
  { key: 'gaming', label: 'Gaming', icon: Gamepad2 },
  { key: 'prompts', label: 'AI Prompts', icon: Sparkles },
  { key: 'projects', label: 'Projects', icon: FolderKanban },
  { key: 'creators', label: 'Creators', icon: Users },
  { key: 'social', label: 'Social Media', icon: Share2 },
  { key: 'media', label: 'Media Library', icon: ImageIcon },
  { key: 'settings', label: 'Website Settings', icon: Settings },
  { key: 'earlyAccess', label: 'Early Access', icon: KeyRound },
  { key: 'security', label: 'Security', icon: Shield },
];

interface AdminContentPayload {
  settings: SiteSettings | null;
  sections: HomepageSection[];
  news: NewsArticle[];
  newsCategories: CategoryItem[];
  gaming: GamingArticle[];
  gamingCategories: CategoryItem[];
  prompts: AiPrompt[];
  aiCategories: CategoryItem[];
  aiTools: AiToolItem[];
  projects: ProjectItem[];
  projectCategories: CategoryItem[];
  creators: CreatorProfile[];
  socialLinks: SocialLinkItem[];
}

interface AdminOverviewPayload {
  stats: Record<string, number>;
  distribution: { label: string; published: number; drafts: number }[];
  recentActivity: ActivityLogItem[];
}

export function AdminControlPage() {
  const { data: platformData, notify, refreshPlatform } = usePlatform();
  const {
    session,
    checkingSession,
    hasCheckedSession,
    setAuthenticatedSession,
    setPreviewUnlocked,
    ensureVerified,
    logout,
  } = useAdminAuth();
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [content, setContent] = useState<AdminContentPayload | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Verify the server-backed session on mount (HttpOnly cookie or in-memory Bearer token).
  useEffect(() => {
    void ensureVerified();
  }, [ensureVerified]);

  const loadAll = useCallback(async () => {
    if (!session || session.canAccessControl === false) return;
    setLoadingData(true);
    try {
      const [ov, ct] = await Promise.all([
        apiRequest<AdminOverviewPayload>('/api/admin/overview', {}, session.token || undefined),
        apiRequest<AdminContentPayload>('/api/admin/content', {}, session.token || undefined),
      ]);
      setOverview(ov);
      setContent(ct);
    } catch (err: any) {
      if (err?.status === 401) {
        await logout();
      }
      notify(err?.message || 'Failed to refresh dashboard data.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [session, logout, notify]);

  useEffect(() => {
    if (session && session.canAccessControl !== false) {
      loadAll();
    }
  }, [session, loadAll]);

  const handleGlobalSync = useCallback(async () => {
    await Promise.all([loadAll(), refreshPlatform()]);
  }, [loadAll, refreshPlatform]);

  const handleLogout = async () => {
    await logout();
    setOverview(null);
    setContent(null);
    notify('Signed out of RENZU Control.', 'info');
  };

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
          <span>Verifying administrator session...</span>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <AdminLoginScreen
        mode="control"
        onAuthenticated={(token, actor, expiresAt, perms) => {
          setAuthenticatedSession(token, actor, expiresAt, false, perms);
          const who = perms?.memberName || actor || 'Admin';
          notify(`Welcome to RENZU Control, ${who}.`);
        }}
      />
    );
  }

  if (session.canAccessControl === false) {
    return (
      <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full rounded-2xl border border-[#FF2020]/35 bg-[#0B0B0D] p-8 space-y-5">
          <RenzuLogo
            size="md"
            text={platformData?.settings?.logoText || 'RENZU'}
            logoUrl={platformData?.settings?.logoUrl}
          />
          <div className="space-y-2">
            <h1 className="text-lg font-display font-bold text-white">RENZU Control Restricted</h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Your active token (<span className="text-white font-medium">{session.actor}</span>) is scoped exclusively for{' '}
              <span className="font-mono text-zinc-200">/renzu-review</span> &amp;{' '}
              <span className="font-mono text-zinc-200">/renzu-preview</span> and does not have RENZU Control permission.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              to="/renzu-review"
              onClick={() => setPreviewUnlocked(true)}
              className="h-9 px-4 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider inline-flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>OPEN RENZU REVIEW</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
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

  const currentNav = SIDEBAR_ITEMS.find((i) => i.key === activeTab);
  const activeSiteMode = content?.settings?.siteMode || platformData?.settings?.siteMode || 'live';

  return (
    <div className="min-h-screen bg-[#050505] text-white flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 border-r border-white/[0.08] bg-[#08080A] shrink-0 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-white/[0.08]">
          <RenzuLogo
            size="sm"
            text={content?.settings?.logoText || platformData?.settings?.logoText || 'RENZU'}
            logoUrl={content?.settings?.logoUrl || platformData?.settings?.logoUrl}
          />
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Admin navigation">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#FF2020]/15 text-white border border-[#FF2020]/35'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FF2020]' : 'text-zinc-500'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/[0.08] space-y-2.5">
          <div
            className={`rounded-lg px-3 py-2.5 border ${
              session.isHeadAdmin
                ? 'border-[#FF2020]/40 bg-[#FF2020]/10'
                : 'border-white/[0.08] bg-white/[0.03]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {session.isHeadAdmin ? (
                <Crown className="w-3.5 h-3.5 text-[#FF3B3B] shrink-0" />
              ) : (
                <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              )}
              <span className="text-xs font-display font-bold text-white truncate">
                {session.memberName || session.actor}
              </span>
            </div>
            <p className="text-[10px] text-zinc-400 mt-0.5 truncate">
              {session.isHeadAdmin ? 'Head Admin · Full Control' : `Token: ${session.actor}`}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-[#FF3B3B] hover:bg-[#FF2020]/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/80 backdrop-blur-sm flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-64 max-w-[80vw] bg-[#08080A] border-r border-white/[0.08] flex flex-col h-full"
          >
            <div className="h-16 px-5 flex items-center justify-between border-b border-white/[0.08]">
              <RenzuLogo
                size="sm"
                text={content?.settings?.logoText || platformData?.settings?.logoText || 'RENZU'}
                logoUrl={content?.settings?.logoUrl || platformData?.settings?.logoUrl}
              />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close sidebar"
                className="p-1.5 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.key);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#FF2020]/15 text-white border border-[#FF2020]/35'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-[#FF2020]' : 'text-zinc-500'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-[#FF3B3B]"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 px-5 sm:px-8 border-b border-white/[0.08] bg-[#050505]/92 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg border border-white/10 text-zinc-300"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-zinc-400 truncate">
              <span className="font-display font-semibold text-zinc-500 hidden sm:inline">RENZU Control</span>
              <span className="hidden sm:inline text-zinc-700">/</span>
              <span className="font-display font-semibold text-white">{currentNav?.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              className={`hidden md:inline-flex items-center gap-2 h-9 px-3 rounded-lg border text-xs ${
                session.isHeadAdmin
                  ? 'border-[#FF2020]/40 bg-[#FF2020]/10 text-white'
                  : 'border-white/10 bg-white/[0.03] text-zinc-200'
              }`}
              title={`Active operator: ${session.memberName || session.actor}`}
            >
              {session.isHeadAdmin ? (
                <Crown className="w-3.5 h-3.5 text-[#FF3B3B]" />
              ) : (
                <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span className="font-display font-semibold">{session.memberName || session.actor}</span>
              {session.isHeadAdmin && (
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#FF5A5A]">HEAD ADMIN</span>
              )}
            </div>
            <button
              type="button"
              onClick={loadAll}
              disabled={loadingData}
              aria-label="Refresh CMS data"
              className="h-9 px-3 rounded-lg border border-white/10 bg-white/[0.02] hover:border-white/25 text-xs text-zinc-300 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin text-[#FF2020]' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            {activeSiteMode !== 'live' ? (
              <>
                <Link
                  to="/renzu-preview"
                  onClick={() => setPreviewUnlocked(true)}
                  className="h-9 px-3.5 rounded-lg border border-[#FF2020]/50 bg-[#FF2020] hover:bg-[#e01919] text-xs font-display font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Secret Home Preview</span>
                </Link>
                <Link
                  to="/"
                  onClick={() => setPreviewUnlocked(false)}
                  className="h-9 px-3 rounded-lg border border-white/12 bg-white/[0.02] hover:border-white/25 text-xs font-display font-semibold text-zinc-300 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <span className="hidden sm:inline">Public View</span>
                  <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                </Link>
              </>
            ) : (
              <Link
                to="/"
                className="h-9 px-3.5 rounded-lg border border-[#FF2020]/35 bg-[#FF2020]/10 hover:bg-[#FF2020]/20 text-xs font-display font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span>View Site</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#FF3B3B]" />
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && <OverviewPanel overview={overview} />}

          {activeTab === 'homepage' && content && (
            <HomepageManager
              sections={content.sections}
              token={session.token}
              onSaved={handleGlobalSync}
              notify={notify}
            />
          )}

          {activeTab === 'appearance' && content && (
            <AppearanceManager
              settings={content.settings}
              sections={content.sections}
              token={session.token}
              onSaved={handleGlobalSync}
              notify={notify}
            />
          )}

          {activeTab === 'seo' && content && (
            <SeoManager
              settings={content.settings}
              token={session.token}
              onSaved={handleGlobalSync}
              notify={notify}
            />
          )}

          {activeTab === 'news' && content && (
            <NewsManager
              items={content.news}
              categories={content.newsCategories || []}
              token={session.token}
              onSaved={handleGlobalSync}
              notify={notify}
            />
          )}

          {activeTab === 'gaming' && content && (
            <GamingManager
              items={content.gaming}
              categories={content.gamingCategories}
              token={session.token}
              onSaved={handleGlobalSync}
              notify={notify}
            />
          )}

          {activeTab === 'prompts' && content && (
            <PromptsManager
              items={content.prompts}
              categories={content.aiCategories}
              aiTools={content.aiTools || []}
              token={session.token}
              onSaved={handleGlobalSync}
              notify={notify}
            />
          )}

          {activeTab === 'projects' && content && (
            <ProjectsManager
              items={content.projects}
              categories={content.projectCategories}
              creators={content.creators}
              token={session.token}
              onSaved={handleGlobalSync}
              notify={notify}
            />
          )}

          {activeTab === 'creators' && content && (
            <CreatorsManager
              items={content.creators}
              projects={content.projects}
              token={session.token}
              onSaved={handleGlobalSync}
              notify={notify}
            />
          )}

          {activeTab === 'social' && content && (
            <SocialManager
              links={content.socialLinks}
              token={session.token}
              onSaved={handleGlobalSync}
              notify={notify}
            />
          )}

          {activeTab === 'media' && <MediaLibraryManager token={session.token} notify={notify} />}

          {activeTab === 'settings' && content && (
            <WebsiteSettingsManager
              settings={content.settings}
              token={session.token}
              onSaved={handleGlobalSync}
              notify={notify}
            />
          )}

          {activeTab === 'earlyAccess' && (
            <EarlyAccessManager
              token={session.token}
              isHeadAdmin={session.isHeadAdmin}
              notify={notify}
            />
          )}

          {activeTab === 'security' && (
            <SecurityPanel
              token={session.token}
              actor={session.actor}
              memberName={session.memberName}
              isHeadAdmin={session.isHeadAdmin}
              sessionId={session.sessionId}
              expiresAt={session.expiresAt}
              onLogout={handleLogout}
              notify={notify}
            />
          )}
        </main>
      </div>
    </div>
  );
}
