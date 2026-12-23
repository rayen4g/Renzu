import { useEffect } from 'react';
import { BrowserRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AdminAuthProvider, useAdminAuth } from './context/AdminAuthContext';
import { EarlyAccessProvider, useEarlyAccess } from './context/EarlyAccessContext';
import { PlatformProvider, usePlatform } from './context/PlatformContext';
import { LanguageProvider } from './context/LanguageContext';
import { Preloader } from './components/Preloader';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { Footer } from './components/Footer';
import { AdminPreviewBanner } from './components/AdminPreviewBanner';
import { EarlyAccessBanner } from './components/EarlyAccessBanner';
import { HomePage } from './pages/HomePage';
import { NewsPage } from './pages/NewsPage';
import { NewsDetailPage } from './pages/NewsDetailPage';
import { GamingPage } from './pages/GamingPage';
import { GamingDetailPage } from './pages/GamingDetailPage';
import { AiPromptsPage } from './pages/AiPromptsPage';
import { AiPromptDetailPage } from './pages/AiPromptDetailPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { MaintenancePage } from './pages/MaintenancePage';
import { LaunchPage } from './pages/LaunchPage';
import { EarlyAccessPage } from './pages/EarlyAccessPage';
import { AdminControlPage } from './pages/admin/AdminControlPage';
import { SecretPreviewPage } from './pages/admin/SecretPreviewPage';
import { PageEntrance, ScrollProgressBar } from './components/MotionPrimitives';

function ScrollToTopOnRoute() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  return null;
}

function PublicLayout() {
  const { data } = usePlatform();
  const { session, previewUnlocked } = useAdminAuth();
  const { session: earlyAccessSession, pendingWelcome } = useEarlyAccess();
  const { pathname } = useLocation();
  const siteMode = data?.settings?.siteMode || 'live';
  const canAdminBypass = Boolean(session && previewUnlocked);
  const canEarlyAccessBypass = Boolean(earlyAccessSession && !pendingWelcome);
  const canBypass = canAdminBypass || canEarlyAccessBypass;

  if (siteMode === 'launch' && !canBypass) {
    return <LaunchPage />;
  }

  if (siteMode === 'maintenance' && !canBypass) {
    return <MaintenancePage />;
  }

  return (
    <div className={`min-h-screen flex flex-col bg-renzu-bg text-renzu-text ${canBypass ? 'pb-14' : ''}`}>
      <ScrollProgressBar />
      <Header />
      <GlobalSearchModal />
      <main className="flex-1">
        <PageEntrance routeKey={pathname}>
          <Outlet />
        </PageEntrance>
      </main>
      <Footer />
      {canAdminBypass ? <AdminPreviewBanner /> : canEarlyAccessBypass ? <EarlyAccessBanner /> : null}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AdminAuthProvider>
          <EarlyAccessProvider>
            <PlatformProvider>
              <BrowserRouter>
                <Preloader />
                <ScrollToTopOnRoute />
                <Routes>
                  {/* Private Administration Dashboard (isolated from public navigation/footer & always accessible) */}
                  <Route path="/renzu-control" element={<AdminControlPage />} />

                  {/* Secret Token-Protected Developer Review / Preview Pages (unlock live Home/site while Launch or Maintenance is active) */}
                  <Route path="/renzu-preview" element={<SecretPreviewPage />} />
                  <Route path="/renzu-review" element={<SecretPreviewPage />} />

                  {/* Dedicated Token-Protected Early Access Portal (Gate -> Welcome Animation -> Early Access Home) */}
                  <Route path="/early-access" element={<EarlyAccessPage />} />
                  <Route path="/early-access/home" element={<EarlyAccessPage />} />

                  {/* Platform Launch Countdown Page (isolated full-screen preview) */}
                  <Route path="/launch" element={<LaunchPage />} />

                  {/* Platform Maintenance / Updating Page (isolated full-screen preview) */}
                  <Route path="/maintenance" element={<MaintenancePage />} />

                  {/* Public Platform Routes */}
                  <Route element={<PublicLayout />}>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/news" element={<NewsPage />} />
                    <Route path="/news/:slug" element={<NewsDetailPage />} />
                    <Route path="/gaming" element={<GamingPage />} />
                    <Route path="/gaming/:slug" element={<GamingDetailPage />} />
                    <Route path="/ai-prompts" element={<AiPromptsPage />} />
                    <Route path="/ai-prompts/:slug" element={<AiPromptDetailPage />} />
                    <Route path="/projects" element={<ProjectsPage />} />
                    <Route path="/projects/:slug" element={<ProjectDetailPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Route>
                </Routes>
              </BrowserRouter>
            </PlatformProvider>
          </EarlyAccessProvider>
        </AdminAuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
