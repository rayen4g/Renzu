import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import { parseVisiblePages } from '../lib/theme';
import { RenzuLogo } from './RenzuLogo';
import { LanguageSwitcher } from './LanguageSwitcher';

export function Header() {
  const { pathname } = useLocation();
  const { data, setSearchOpen } = usePlatform();
  const { t } = useLanguage();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const visiblePages = parseVisiblePages(data?.settings?.visiblePagesJson);

  const navItems = [
    { label: t.nav.home, to: '/', visible: true },
    { label: t.nav.gaming, to: '/gaming', visible: visiblePages.gaming },
    { label: t.nav.aiPrompts, to: '/ai-prompts', visible: visiblePages.aiPrompts },
    { label: t.nav.projects, to: '/projects', visible: visiblePages.projects },
    ...(visiblePages.news && (!visiblePages.gaming || !visiblePages.aiPrompts || !visiblePages.projects)
      ? [{ label: t.nav.news, to: '/news', visible: true }]
      : []),
  ].filter((item) => item.visible);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isActive = (to: string) => {
    if (to === '/') return pathname === '/' || pathname === '/renzu-preview' || pathname === '/renzu-review';
    return pathname === to || pathname.startsWith(`${to}/`);
  };

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 pt-[env(safe-area-inset-top,0px)] transition-colors duration-200 ${
        scrolled || mobileOpen
          ? 'bg-renzu-bg/92 backdrop-blur-xl border-b border-white/[0.08]'
          : 'bg-gradient-to-b from-renzu-bg/90 to-transparent border-b border-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-4 lg:gap-8">
        {/* Zone 1: Single-line Brand Mark */}
        <Link
          to="/"
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-renzu-accent rounded-md shrink-0"
          aria-label="RENZU Home"
        >
          <RenzuLogo
            text={data?.settings?.logoText || 'RENZU'}
            logoUrl={data?.settings?.logoUrl}
          />
        </Link>

        {/* Zone 2: Primary Navigation (concise single-line links) */}
        <nav className="hidden md:flex items-center gap-6 lg:gap-8" aria-label="Main navigation">
          {navItems.map((item) => {
            const active = isActive(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`relative py-2 text-xs font-display font-semibold tracking-[0.14em] transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-renzu-text' : 'text-zinc-400 hover:text-renzu-text'
                }`}
              >
                {item.label}
                {active && (
                  <motion.span
                    layoutId="renzu-nav-indicator"
                    transition={{ type: 'spring', stiffness: 450, damping: 36 }}
                    className="absolute inset-x-0 -bottom-[13px] h-[2px] bg-renzu-accent shadow-[0_0_12px_rgba(var(--renzu-red-rgb),0.8)]"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Language Switcher Bar + Search Action + Mobile Drawer Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <LanguageSwitcher className="hidden sm:inline-flex" />

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label={t.nav.search}
            className="inline-flex items-center gap-2 h-10 px-3 rounded-lg border border-white/10 bg-white/[0.03] hover:border-renzu-accent/50 hover:bg-renzu-accent/[0.06] text-zinc-300 hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Search className="w-4 h-4 text-renzu-accent" />
            <span className="hidden lg:inline text-xs font-medium">{t.nav.search}</span>
            <kbd className="hidden xl:inline-block text-[10px] font-mono text-zinc-500 border border-white/10 rounded px-1.5 py-0.5">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? t.nav.closeMenu : t.nav.openMenu}
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-white/10 text-zinc-300 hover:text-white hover:border-renzu-accent/50 transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            aria-label="Mobile navigation"
            className="md:hidden overflow-hidden border-t border-white/[0.08] bg-renzu-surface"
          >
            <div className="px-5 py-4 flex flex-col gap-2">
              {navItems.map((item) => {
                const active = isActive(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`flex items-center justify-between px-4 py-3 rounded-lg text-sm font-display font-semibold tracking-[0.12em] transition-colors ${
                      active
                        ? 'bg-renzu-accent/12 text-white border border-renzu-accent/30'
                        : 'text-zinc-300 hover:bg-white/[0.04] hover:text-white'
                    }`}
                  >
                    <span>{item.label}</span>
                    {active && <span className="w-1.5 h-5 rounded-full bg-renzu-accent" />}
                  </Link>
                );
              })}

              <div className="pt-2 mt-1 border-t border-white/[0.07] flex items-center justify-between gap-3">
                <span className="text-xs text-zinc-400 font-medium">{t.nav.language}</span>
                <LanguageSwitcher compact />
              </div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
