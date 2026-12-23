import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, FolderKanban, Gamepad2, Newspaper, Search, Sparkles, X } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import { apiRequest } from '../lib/api';
import {
  localizeAiPrompt,
  localizeGamingArticle,
  localizeNewsArticle,
  localizeProject,
} from '../lib/i18n';
import type { GlobalSearchResults } from '../types/renzu';

export function GlobalSearchModal() {
  const { searchOpen, setSearchOpen } = usePlatform();
  const { language, t } = useLanguage();
  const [query, setQuery] = useState('');
  const [rawResults, setRawResults] = useState<GlobalSearchResults | null>(null);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 60);
    } else {
      setQuery('');
      setRawResults(null);
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, setSearchOpen]);

  useEffect(() => {
    if (!query.trim()) {
      setRawResults(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await apiRequest<GlobalSearchResults>(
          `/api/public/search?q=${encodeURIComponent(query.trim())}`
        );
        setRawResults(res);
      } catch {
        setRawResults({ news: [], gaming: [], prompts: [], projects: [] });
      } finally {
        setSearching(false);
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  const results = useMemo(() => {
    if (!rawResults) return null;
    return {
      news: rawResults.news.map((item) => localizeNewsArticle(item, language)),
      gaming: rawResults.gaming.map((item) => localizeGamingArticle(item, language)),
      prompts: rawResults.prompts.map((item) => localizeAiPrompt(item, language)),
      projects: rawResults.projects.map((item) => localizeProject(item, language)),
    };
  }, [rawResults, language]);

  const totalCount = results
    ? results.news.length + results.gaming.length + results.prompts.length + results.projects.length
    : 0;

  const goTo = (path: string) => {
    setSearchOpen(false);
    navigate(path);
  };

  return (
    <AnimatePresence>
      {searchOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[80] flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/80 backdrop-blur-md"
          onClick={() => setSearchOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={t.nav.search}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-xl border border-white/12 bg-renzu-surface shadow-[0_32px_80px_rgba(0,0,0,0.85)] overflow-hidden"
          >
            <div className="flex items-center gap-3 px-5 py-4 border-b border-white/[0.08]">
              <Search className="w-5 h-5 text-renzu-accent shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.search.placeholder}
                className="flex-1 bg-transparent text-white placeholder:text-zinc-500 text-sm sm:text-base focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label={t.search.close}
                className="p-1.5 text-zinc-400 hover:text-white rounded-md hover:bg-white/[0.06] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto p-4 sm:p-5">
              {!query.trim() ? (
                <div className="py-8 text-center">
                  <p className="text-sm text-zinc-400">{t.search.typeToSearch}</p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {['Path Tracing', 'Gemini', '240Hz', 'Telemetry', 'Portrait'].map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setQuery(term)}
                        className="px-3 py-1.5 rounded-md text-xs text-zinc-300 border border-white/10 bg-white/[0.03] hover:border-renzu-accent/50 hover:text-white transition-colors"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              ) : searching ? (
                <div className="py-10 text-center text-sm text-zinc-400">{t.search.searching}</div>
              ) : totalCount === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm text-zinc-300">{t.search.noResults}</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {results!.gaming.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 text-xs font-display font-semibold text-zinc-400 mb-2 px-2">
                        <Gamepad2 className="w-3.5 h-3.5 text-renzu-accent" />
                        <span>{t.search.gaming}</span>
                      </div>
                      <div className="space-y-1">
                        {results!.gaming.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => goTo(`/gaming/${item.slug}`)}
                            className="w-full text-start flex items-center justify-between gap-4 px-3 py-2.5 rounded-lg hover:bg-white/[0.05] transition-colors group"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-white truncate group-hover:text-renzu-accent transition-colors">
                                {item.title}
                              </p>
                              <p className="text-xs text-zinc-500 truncate">
                                {item.category} · {item.readingTimeMinutes} {t.home.minRead}
                              </p>
                            </div>
                            <ArrowUpRight className="w-4 h-4 text-zinc-500 group-hover:text-white shrink-0 rtl:-scale-x-100" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {results!.prompts.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 text-xs font-display font-semibold text-zinc-400 mb-2 px-2">
                        <Sparkles className="w-3.5 h-3.5 text-renzu-accent" />
                        <span>{t.search.prompts}</span>
                      </div>
                      <div className="space-y-1">
                        {results!.prompts.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => goTo(`/ai-prompts/${item.slug}`)}
                            className="w-full text-start flex items-center justify-between gap-4 px-3 py-2.5 rounded-lg hover:bg-white/[0.05] transition-colors group"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-white truncate group-hover:text-renzu-accent transition-colors">
                                {item.title}
                              </p>
                              <p className="text-xs text-zinc-500 truncate">
                                {item.modelBadge} · {item.category}
                              </p>
                            </div>
                            <ArrowUpRight className="w-4 h-4 text-zinc-500 group-hover:text-white shrink-0 rtl:-scale-x-100" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {results!.projects.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 text-xs font-display font-semibold text-zinc-400 mb-2 px-2">
                        <FolderKanban className="w-3.5 h-3.5 text-renzu-accent" />
                        <span>{t.search.projects}</span>
                      </div>
                      <div className="space-y-1">
                        {results!.projects.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => goTo(`/projects/${item.slug}`)}
                            className="w-full text-start flex items-center justify-between gap-4 px-3 py-2.5 rounded-lg hover:bg-white/[0.05] transition-colors group"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-white truncate group-hover:text-renzu-accent transition-colors">
                                {item.name}
                              </p>
                              <p className="text-xs text-zinc-500 truncate">
                                {item.category} · v{item.version} · {item.platformBadge}
                              </p>
                            </div>
                            <ArrowUpRight className="w-4 h-4 text-zinc-500 group-hover:text-white shrink-0 rtl:-scale-x-100" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {results!.news.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 text-xs font-display font-semibold text-zinc-400 mb-2 px-2">
                        <Newspaper className="w-3.5 h-3.5 text-renzu-accent" />
                        <span>{t.search.news}</span>
                      </div>
                      <div className="space-y-1">
                        {results!.news.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => goTo(`/news/${item.slug}`)}
                            className="w-full text-start flex items-center justify-between gap-4 px-3 py-2.5 rounded-lg hover:bg-white/[0.05] transition-colors group"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-white truncate group-hover:text-renzu-accent transition-colors">
                                {item.title}
                              </p>
                              <p className="text-xs text-zinc-500 truncate">
                                {item.category} · {item.readingTimeMinutes} {t.home.minRead}
                              </p>
                            </div>
                            <ArrowUpRight className="w-4 h-4 text-zinc-500 group-hover:text-white shrink-0 rtl:-scale-x-100" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
