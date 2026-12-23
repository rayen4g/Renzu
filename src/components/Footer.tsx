import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, Mail, X } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import { isSafeHref } from '../lib/api';
import { parseVisiblePages } from '../lib/theme';
import { RenzuLogo } from './RenzuLogo';

export function SocialPlatformIcon({ platform, className = 'w-5 h-5' }: { platform: string; className?: string }) {
  const key = platform.toLowerCase();
  if (key === 'facebook') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.5c0-.9.3-1.6 1.6-1.6h1.7V4c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.4H7.5v3.2h2.7V22h3.3z" />
      </svg>
    );
  }
  if (key === 'instagram') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
        <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
        <circle cx="12" cy="12" r="4.2" />
        <circle cx="17.5" cy="6.5" r="1.1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (key === 'x' || key === 'twitter') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    );
  }
  if (key === 'youtube') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z" />
      </svg>
    );
  }
  if (key === 'discord') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
      </svg>
    );
  }
  if (key === 'telegram' || key === 'tg') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
      </svg>
    );
  }
  if (key === 'github') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
      </svg>
    );
  }
  return <Mail className={className} aria-hidden="true" />;
}

export function VerifiedBadge({
  className = 'w-[18px] h-[18px]',
  label = 'Verified',
}: {
  className?: string;
  label?: string;
}) {
  return (
    <span
      className="inline-flex items-center justify-center shrink-0"
      title={label}
      aria-label={label}
      role="img"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={`${className} drop-shadow-[0_0_8px_rgba(255,32,32,0.45)]`}
        aria-hidden="true"
      >
        <path
          d="M12 1.8l2.24 1.72 2.8-.24 1.12 2.58 2.58 1.12-.24 2.8L22.2 12l-1.72 2.24.24 2.8-2.58 1.12-1.12 2.58-2.8-.24L12 22.2l-2.24-1.72-2.8.24-1.12-2.58-2.58-1.12.24-2.8L1.8 12l1.72-2.24-.24-2.8 2.58-1.12 1.12-2.58 2.8.24L12 1.8z"
          fill="#FF2020"
        />
        <path
          d="M8.5 12.3l2.3 2.35 4.9-5.15"
          stroke="#FFFFFF"
          strokeWidth="2.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export function Footer() {
  const { data } = usePlatform();
  const { t } = useLanguage();
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 450);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const settings = data?.settings;
  const socials = data?.socialLinks || [];
  const visiblePages = parseVisiblePages(settings?.visiblePagesJson);

  return (
    <>
      <footer className="relative mt-24 bg-renzu-surface border-t border-white/[0.08]">
        {/* Subtle top accent beam */}
        <div
          aria-hidden="true"
          className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-renzu-accent/70 to-transparent"
        />

        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-white/[0.07]">
            {/* Brand Column */}
            <div className="md:col-span-5 space-y-4">
              <RenzuLogo text={settings?.logoText || 'RENZU'} logoUrl={settings?.logoUrl} />
              <p className="text-sm text-zinc-400 leading-relaxed max-w-sm">
                {settings?.siteDescription ||
                  'Discover gaming content, explore the latest updates, experiment with AI prompts, and discover creative digital projects.'}
              </p>
            </div>

            {/* Navigation Links */}
            <div className="md:col-span-3 space-y-3">
              <h3 className="text-xs font-display font-semibold tracking-[0.14em] text-zinc-300">
                {t.footer.platform}
              </h3>
              <ul className="space-y-2.5 text-sm text-zinc-400">
                <li>
                  <Link to="/" className="hover:text-white transition-colors">
                    {t.footer.home}
                  </Link>
                </li>
                {visiblePages.gaming && (
                  <li>
                    <Link to="/gaming" className="hover:text-white transition-colors">
                      {t.footer.gaming}
                    </Link>
                  </li>
                )}
                {visiblePages.aiPrompts && (
                  <li>
                    <Link to="/ai-prompts" className="hover:text-white transition-colors">
                      {t.footer.aiPrompts}
                    </Link>
                  </li>
                )}
                {visiblePages.projects && (
                  <li>
                    <Link to="/projects" className="hover:text-white transition-colors">
                      {t.footer.projects}
                    </Link>
                  </li>
                )}
                {visiblePages.news && (
                  <li>
                    <Link to="/news" className="hover:text-white transition-colors">
                      {t.footer.news}
                    </Link>
                  </li>
                )}
              </ul>
            </div>

            {/* Legal & Contact */}
            <div className="md:col-span-2 space-y-3">
              <h3 className="text-xs font-display font-semibold tracking-[0.14em] text-zinc-300">
                {t.footer.resources}
              </h3>
              <ul className="space-y-2.5 text-sm text-zinc-400">
                <li>
                  {settings?.contactUrl && isSafeHref(settings.contactUrl) ? (
                    <a
                      href={settings.contactUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-white transition-colors"
                    >
                      {t.footer.contact}
                    </a>
                  ) : (
                    <a
                      href={`mailto:${settings?.contactEmail || 'hello@renzu.example'}`}
                      className="hover:text-white transition-colors"
                    >
                      {t.footer.contact}
                    </a>
                  )}
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalModal('privacy')}
                    className="hover:text-white transition-colors text-start"
                  >
                    {t.footer.privacy}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalModal('terms')}
                    className="hover:text-white transition-colors text-start"
                  >
                    {t.footer.terms}
                  </button>
                </li>
              </ul>
            </div>

            {/* Social Links */}
            <div className="md:col-span-2 space-y-3">
              <h3 className="text-xs font-display font-semibold tracking-[0.14em] text-zinc-300">
                {t.home.connect}
              </h3>
              <div className="flex flex-wrap gap-2.5">
                {socials.map((s) =>
                  isSafeHref(s.url) ? (
                    <a
                      key={s.id}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={s.label}
                      className="w-10 h-10 rounded-lg border border-white/10 bg-white/[0.02] flex items-center justify-center text-zinc-400 hover:text-white hover:border-renzu-accent/60 hover:shadow-[0_0_18px_rgba(var(--renzu-red-rgb),0.28)] transition-all"
                    >
                      <SocialPlatformIcon platform={s.platform} className="w-4 h-4" />
                    </a>
                  ) : null
                )}
              </div>
            </div>
          </div>

          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
            <p>{settings?.footerText || '© 2026 RENZU. All Rights Reserved.'}</p>
            <p className="font-display tracking-[0.16em] text-zinc-400">
              {settings?.siteTagline || 'GAMING · CREATIVITY · TECHNOLOGY'}
            </p>
          </div>
        </div>
      </footer>

      {/* Back to Top Button */}
      {showTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label={t.footer.backToTop}
          className="fixed bottom-6 start-6 z-40 w-11 h-11 rounded-lg border border-white/12 bg-renzu-surface/90 backdrop-blur-md text-zinc-300 hover:text-white hover:border-renzu-accent/60 hover:shadow-[0_0_20px_rgba(var(--renzu-red-rgb),0.3)] flex items-center justify-center transition-all"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      {/* Privacy Policy / Terms Modal */}
      {legalModal && (
        <div
          className="fixed inset-0 z-[85] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLegalModal(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-xl border border-white/12 bg-renzu-surface p-6 sm:p-8 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
              <h2 className="text-lg font-display font-bold text-white">
                {legalModal === 'privacy' ? t.footer.privacy : t.footer.terms}
              </h2>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                aria-label={t.footer.close}
                className="p-1.5 text-zinc-400 hover:text-white rounded-md hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm text-zinc-300 leading-relaxed whitespace-pre-line max-h-[55vh] overflow-y-auto">
              {legalModal === 'privacy'
                ? settings?.privacyPolicy || ''
                : settings?.termsOfService || ''}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
