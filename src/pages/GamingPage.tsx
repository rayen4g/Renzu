import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Download, Search } from 'lucide-react';
import { apiRequest, isSafeHref } from '../lib/api';
import {
  formatLocalizedDate,
  localizeCategoryName,
  localizeGamingArticle,
  resolveDownloadButtonText,
} from '../lib/i18n';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import { SafeImage } from '../components/SafeImage';
import { CustomCreatorsStrip, parseCustomCreators } from '../components/CustomCreatorsStrip';
import type { CategoryItem, GamingArticle } from '../types/renzu';

export function GamingPage() {
  const { data: platformData } = usePlatform();
  const { language, t } = useLanguage();
  const globalDownloadLabel = platformData?.settings?.downloadButtonText;
  const [rawItems, setRawItems] = useState<GamingArticle[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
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
        if (selectedCategory !== 'All') params.set('category', selectedCategory);
        if (search.trim()) params.set('q', search.trim());
        const res = await apiRequest<{ categories: CategoryItem[]; items: GamingArticle[] }>(
          `/api/public/gaming?${params.toString()}`
        );
        if (active) {
          setCategories(res.categories || []);
          setRawItems(res.items || []);
        }
      } catch (err: any) {
        if (active) setError(err.message || 'Failed to load gaming content.');
      } finally {
        if (active) setLoading(false);
      }
    };
    const timer = window.setTimeout(load, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [selectedCategory, search]);

  const items = useMemo(
    () => rawItems.map((item) => localizeGamingArticle(item, language)),
    [rawItems, language]
  );

  const featured =
    selectedCategory === 'All' && !search.trim()
      ? items.find((i) => i.featured) || items[0] || null
      : null;

  const gridItems = featured ? items.filter((i) => i.id !== featured.id) : items;

  return (
    <div className="min-h-screen pt-28 pb-20 max-w-7xl mx-auto px-5 sm:px-8">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-3xl space-y-3 mb-10"
      >
        <p className="text-xs font-display font-semibold tracking-[0.22em] text-renzu-accent">
          {t.pages.gamingKicker}
        </p>
        <h1 className="text-4xl sm:text-5xl font-display font-extrabold text-white tracking-tight">
          {t.pages.gamingTitle}
        </h1>
        <p className="text-base sm:text-lg text-zinc-400">{t.pages.gamingSubtitle}</p>
      </motion.div>

      {featured && (
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="group relative rounded-2xl overflow-hidden border border-white/[0.1] bg-renzu-surface mb-12"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 relative min-h-[280px] sm:min-h-[380px] overflow-hidden bg-black">
              <SafeImage
                src={featured.coverImage}
                alt={featured.title}
                priority
                className="w-full h-full object-cover lg:h-full group-hover:scale-[1.02] transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-renzu-surface via-transparent to-transparent lg:bg-gradient-to-r rtl:lg:bg-gradient-to-l lg:from-transparent lg:via-transparent lg:to-renzu-surface" />
            </div>

            <div className="lg:col-span-5 p-7 sm:p-10 flex flex-col justify-center">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mb-3">
                <span className="font-semibold text-renzu-accent-bright">{t.pages.featured}</span>
                <span aria-hidden="true">·</span>
                <span>{featured.category}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatLocalizedDate(featured.publishedAt, language)}</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-display font-bold text-white leading-tight">
                {featured.title}
              </h2>

              <p className="mt-4 text-sm sm:text-base text-zinc-400 leading-relaxed">
                {featured.description}
              </p>

              {parseCustomCreators(featured.customCreatorsJson).length > 0 && (
                <div className="mt-4">
                  <CustomCreatorsStrip
                    creators={parseCustomCreators(featured.customCreatorsJson)}
                    size="md"
                  />
                </div>
              )}

              <div className="mt-7 flex flex-wrap items-center gap-3">
                {(() => {
                  const featuredDownload = featured.mediaFileId
                    ? `/api/media/${featured.mediaFileId}/download`
                    : featured.downloadUrl || '';
                  const hasFeaturedDownload = isSafeHref(featuredDownload);
                  const featuredDownloadLabel = resolveDownloadButtonText(
                    featured.downloadButtonText,
                    globalDownloadLabel,
                    t.pages.downloadNow,
                    language
                  );
                  return hasFeaturedDownload ? (
                    <a
                      href={featuredDownload}
                      download={Boolean(featured.mediaFileId)}
                      target={featured.mediaFileId ? undefined : '_blank'}
                      rel={featured.mediaFileId ? undefined : 'noopener noreferrer'}
                      className="renzu-sheen inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-renzu-accent hover:bg-renzu-accent-hover text-white text-xs font-display font-bold tracking-[0.12em] shadow-[0_0_24px_rgba(var(--renzu-red-rgb),0.35)] hover:-translate-y-0.5 transition-all whitespace-nowrap shrink-0"
                    >
                      <Download className="w-4 h-4" />
                      <span>{featuredDownloadLabel}</span>
                    </a>
                  ) : (
                    <Link
                      to={`/gaming/${featured.slug}`}
                      className="renzu-sheen inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-renzu-accent hover:bg-renzu-accent-hover text-white text-xs font-display font-bold tracking-[0.12em] shadow-[0_0_24px_rgba(var(--renzu-red-rgb),0.35)] hover:-translate-y-0.5 transition-all whitespace-nowrap shrink-0"
                    >
                      <Download className="w-4 h-4" />
                      <span>{featuredDownloadLabel}</span>
                    </Link>
                  );
                })()}
                <Link
                  to={`/gaming/${featured.slug}`}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-white/14 bg-white/[0.03] hover:border-renzu-accent/60 text-zinc-200 hover:text-white text-xs font-display font-semibold tracking-[0.12em] transition-all whitespace-nowrap shrink-0"
                >
                  <span>{t.pages.openDetails}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </Link>
              </div>
            </div>
          </div>
        </motion.section>
      )}

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-8 mb-10 border-b border-white/[0.08]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === 'All'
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
              onClick={() => setSelectedCategory(cat.name)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat.name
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
            placeholder={t.pages.gamingSearchPlaceholder}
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
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-80 rounded-xl bg-white/[0.03] border border-white/[0.06] animate-pulse" />
          ))}
        </div>
      ) : gridItems.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-renzu-surface p-14 text-center">
          <p className="text-base font-medium text-white">{t.pages.noItems}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {gridItems.map((post, idx) => {
            const downloadHref = post.mediaFileId
              ? `/api/media/${post.mediaFileId}/download`
              : post.downloadUrl || '';
            const hasDownload = isSafeHref(downloadHref);
            const downloadLabel = resolveDownloadButtonText(
              post.downloadButtonText,
              globalDownloadLabel,
              t.pages.downloadNow,
              language
            );

            return (
              <motion.article
                key={post.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: Math.min(idx * 0.06, 0.3), ease: [0.16, 1, 0.3, 1] }}
                className="renzu-card-interactive group flex flex-col rounded-xl overflow-hidden border border-white/[0.08] bg-renzu-surface hover:border-renzu-accent/50"
              >
                <Link to={`/gaming/${post.slug}`} className="block aspect-[16/10] overflow-hidden bg-black">
                  <SafeImage
                    src={post.coverImage}
                    alt={post.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </Link>
                <div className="p-6 flex-1 flex flex-col">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mb-3">
                    <span className="font-semibold text-renzu-accent-bright">{post.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatLocalizedDate(post.publishedAt, language)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {post.readingTimeMinutes} {t.home.minRead}
                    </span>
                  </div>

                  <Link to={`/gaming/${post.slug}`}>
                    <h3 className="text-lg font-display font-semibold text-white group-hover:text-renzu-accent-bright transition-colors line-clamp-2">
                      {post.title}
                    </h3>
                  </Link>

                  <p className="mt-2.5 text-sm text-zinc-400 leading-relaxed line-clamp-3 flex-1">
                    {post.description}
                  </p>

                  {parseCustomCreators(post.customCreatorsJson).length > 0 && (
                    <div className="mt-3.5">
                      <CustomCreatorsStrip
                        creators={parseCustomCreators(post.customCreatorsJson)}
                        size="sm"
                      />
                    </div>
                  )}

                  <div className="mt-5 pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
                    <Link
                      to={`/gaming/${post.slug}`}
                      className="inline-flex items-center gap-1.5 text-xs font-display font-semibold tracking-[0.12em] text-zinc-200 hover:text-renzu-accent transition-colors"
                    >
                      <span>{t.pages.openDetails}</span>
                      <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                    </Link>

                    {hasDownload ? (
                      <a
                        href={downloadHref}
                        download={Boolean(post.mediaFileId)}
                        target={post.mediaFileId ? undefined : '_blank'}
                        rel={post.mediaFileId ? undefined : 'noopener noreferrer'}
                        className="renzu-sheen inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-renzu-accent hover:bg-renzu-accent-hover text-white text-xs font-display font-bold tracking-[0.1em] transition-colors whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{downloadLabel}</span>
                      </a>
                    ) : (
                      <Link
                        to={`/gaming/${post.slug}`}
                        className="renzu-sheen inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-renzu-accent hover:bg-renzu-accent-hover text-white text-xs font-display font-bold tracking-[0.1em] transition-colors whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{downloadLabel}</span>
                      </Link>
                    )}
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
