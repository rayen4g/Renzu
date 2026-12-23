import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Search } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatLocalizedDate, localizeCategoryName, localizeNewsArticle } from '../lib/i18n';
import { useLanguage } from '../context/LanguageContext';
import { SafeImage } from '../components/SafeImage';
import type { CategoryItem, NewsArticle } from '../types/renzu';

export function NewsPage() {
  const { language, t } = useLanguage();
  const [rawItems, setRawItems] = useState<NewsArticle[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (category !== 'All') params.set('category', category);
        if (search.trim()) params.set('q', search.trim());
        const res = await apiRequest<{ categories?: CategoryItem[]; items: NewsArticle[] }>(
          `/api/public/news?${params.toString()}`
        );
        if (active) {
          setRawItems(res.items || []);
          if (Array.isArray(res.categories)) {
            setCategories(res.categories);
          }
        }
      } catch (err: any) {
        if (active) setError(err.message || 'Failed to load news articles.');
      } finally {
        if (active) setLoading(false);
      }
    };
    const timer = window.setTimeout(load, 160);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [category, search]);

  const items = useMemo(
    () => rawItems.map((item) => localizeNewsArticle(item, language)),
    [rawItems, language]
  );

  return (
    <div className="min-h-screen pt-28 pb-16 max-w-7xl mx-auto px-5 sm:px-8">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-3xl space-y-3 mb-10"
      >
        <p className="text-xs font-display font-semibold tracking-[0.22em] text-renzu-accent">
          {t.pages.newsKicker}
        </p>
        <h1 className="text-4xl sm:text-5xl font-display font-extrabold text-white tracking-tight">
          {t.pages.newsTitle}
        </h1>
        <p className="text-base text-zinc-400">{t.pages.newsSubtitle}</p>
      </motion.div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-8 mb-10 border-b border-white/[0.08]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategory('All')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              category === 'All'
                ? 'bg-renzu-accent text-white'
                : 'bg-renzu-surface text-zinc-400 border border-white/[0.08] hover:text-white hover:border-white/20'
            }`}
          >
            {t.pages.all}
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.name)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === cat.name
                  ? 'bg-renzu-accent text-white'
                  : 'bg-renzu-surface text-zinc-400 border border-white/[0.08] hover:text-white hover:border-white/20'
              }`}
            >
              {localizeCategoryName(cat, language)}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-zinc-500 absolute start-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.pages.newsSearchPlaceholder}
            className="w-full h-10 ps-10 pe-4 rounded-lg border border-white/10 bg-renzu-surface text-sm text-white placeholder:text-zinc-500 focus:border-renzu-accent focus:outline-none"
          />
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-renzu-accent/30 bg-[#140808] p-8 text-center text-sm text-red-200">
          {error}
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-80 rounded-xl bg-white/[0.03] border border-white/[0.06] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-renzu-surface p-14 text-center">
          <p className="text-base font-medium text-white">{t.pages.noItems}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((article, idx) => (
            <motion.article
              key={article.id}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: Math.min(idx * 0.055, 0.3), ease: [0.16, 1, 0.3, 1] }}
              className="renzu-card-interactive group flex flex-col rounded-xl overflow-hidden border border-white/[0.08] bg-renzu-surface hover:border-renzu-accent/50"
            >
              <Link to={`/news/${article.slug}`} className="block aspect-[16/10] overflow-hidden bg-black">
                <SafeImage
                  src={article.coverImage}
                  alt={article.title}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </Link>
              <div className="p-6 flex-1 flex flex-col">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mb-3">
                  <span className="font-semibold text-renzu-accent-bright">{article.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatLocalizedDate(article.publishedAt, language)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {article.readingTimeMinutes} {t.home.minRead}
                  </span>
                </div>
                <Link to={`/news/${article.slug}`}>
                  <h2 className="text-lg font-display font-semibold text-white group-hover:text-renzu-accent-bright transition-colors line-clamp-2">
                    {article.title}
                  </h2>
                </Link>
                <p className="mt-2.5 text-sm text-zinc-400 line-clamp-3 flex-1">{article.excerpt}</p>
                <div className="mt-5 pt-4 border-t border-white/[0.06]">
                  <Link
                    to={`/news/${article.slug}`}
                    className="inline-flex items-center gap-1.5 text-xs font-display font-semibold tracking-[0.12em] text-zinc-200 group-hover:text-renzu-accent transition-colors"
                  >
                    <span>{t.home.readArticle}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 rtl:rotate-180" />
                  </Link>
                </div>
              </div>
            </motion.article>
          ))}
        </div>
      )}
    </div>
  );
}
