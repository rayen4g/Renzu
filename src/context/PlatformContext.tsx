import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { localizeBootstrapData } from '../lib/i18n';
import { applyPlatformTheme } from '../lib/theme';
import { useLanguage } from './LanguageContext';
import type { PublicBootstrapData } from '../types/renzu';
import defaultFaviconPng from '../assets/images/renzu-logo-mark.png';

const DEFAULT_FAVICON_PNG = defaultFaviconPng;

interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface PlatformContextValue {
  data: PublicBootstrapData | null;
  rawData: PublicBootstrapData | null;
  loading: boolean;
  error: string | null;
  refreshPlatform: () => Promise<void>;
  notify: (text: string, type?: 'success' | 'error' | 'info') => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

function applyFavicon(href: string) {
  if (typeof document === 'undefined') return;
  const rels = ['icon', 'shortcut icon', 'apple-touch-icon'];
  for (const rel of rels) {
    let link = document.querySelector<HTMLLinkElement>(`link[rel='${rel}']`);
    if (!link) {
      link = document.createElement('link');
      link.rel = rel;
      if (rel !== 'apple-touch-icon') link.type = 'image/png';
      document.head.appendChild(link);
    }
    link.href = href;
  }
}

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const { language, applyServerDefaultLanguage } = useLanguage();
  const [rawData, setRawData] = useState<PublicBootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);

  const notify = useCallback((text: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const refreshPlatform = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest<PublicBootstrapData>('/api/public/bootstrap');
      setRawData(res);

      if (res.settings) {
        applyPlatformTheme(res.settings);
        applyFavicon(res.settings.faviconUrl || DEFAULT_FAVICON_PNG);
        if (res.settings.defaultLanguage) {
          applyServerDefaultLanguage(res.settings.defaultLanguage);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load RENZU platform data.');
    } finally {
      setLoading(false);
    }
  }, [applyServerDefaultLanguage]);

  const data = useMemo(() => localizeBootstrapData(rawData, language), [rawData, language]);

  // Keep theme CSS variables identically applied across every language switch
  useEffect(() => {
    if (data?.settings) {
      applyPlatformTheme(data.settings);
    }
  }, [data?.settings, language]);

  // Keep document title, SEO meta tags, and OpenGraph / Twitter preview tags synchronized
  useEffect(() => {
    const s = data?.settings;
    if (!s) return;
    const title = s.seoTitle || `${s.siteTitle || 'RENZU'} — ${s.siteTagline || 'Gaming. Creativity. Technology.'}`;
    document.title = title;

    const upsertMeta = (attr: 'name' | 'property', key: string, value: string) => {
      if (!value) return;
      let tag = document.querySelector<HTMLMetaElement>(`meta[${attr}='${key}']`);
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute(attr, key);
        document.head.appendChild(tag);
      }
      tag.setAttribute('content', value);
    };

    if (s.siteDescription) {
      upsertMeta('name', 'description', s.siteDescription);
      upsertMeta('property', 'og:description', s.siteDescription);
      upsertMeta('name', 'twitter:description', s.siteDescription);
    }
    if (s.seoKeywords) {
      upsertMeta('name', 'keywords', s.seoKeywords);
    }
    upsertMeta('property', 'og:title', title);
    upsertMeta('name', 'twitter:title', title);
    if (s.seoOgImageUrl) {
      upsertMeta('property', 'og:image', s.seoOgImageUrl);
      upsertMeta('name', 'twitter:image', s.seoOgImageUrl);
    }
  }, [
    data?.settings?.siteTitle,
    data?.settings?.siteTagline,
    data?.settings?.seoTitle,
    data?.settings?.siteDescription,
    data?.settings?.seoKeywords,
    data?.settings?.seoOgImageUrl,
  ]);

  useEffect(() => {
    refreshPlatform();
  }, [refreshPlatform]);

  // Keep public pages synchronized across tabs without requiring manual hard reload
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshPlatform();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [refreshPlatform]);

  // Global keyboard shortcut Cmd/Ctrl+K for search
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  return (
    <PlatformContext.Provider
      value={{ data, rawData, loading, error, refreshPlatform, notify, searchOpen, setSearchOpen }}
    >
      {children}

      {/* Toast Notification Stack */}
      <div
        aria-live="polite"
        className="fixed bottom-5 end-5 z-[90] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-lg border backdrop-blur-md shadow-2xl text-sm transition-all ${
              t.type === 'error'
                ? 'bg-renzu-surface/95 border-renzu-accent/55 text-red-100'
                : t.type === 'info'
                  ? 'bg-renzu-surface/95 border-white/15 text-zinc-100'
                  : 'bg-renzu-surface/95 border-renzu-accent/40 text-renzu-text'
            }`}
          >
            {t.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-renzu-accent shrink-0" />
            ) : t.type === 'info' ? (
              <Info className="w-4 h-4 text-zinc-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-renzu-accent shrink-0" />
            )}
            <span className="flex-1 leading-snug">{t.text}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              aria-label="Dismiss notification"
              className="text-zinc-500 hover:text-white transition-colors p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </PlatformContext.Provider>
  );
}

export function usePlatform() {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}
