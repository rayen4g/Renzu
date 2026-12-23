import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Share2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatLocalizedDate, localizeNewsArticle } from '../lib/i18n';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import { SafeImage } from '../components/SafeImage';
import type { NewsArticle } from '../types/renzu';

export function NewsDetailPage() {
  const { slug } = useParams();
  const { notify } = usePlatform();
  const { language, t } = useLanguage();
  const [rawArticle, setRawArticle] = useState<NewsArticle | null>(null);
  const [rawRelated, setRawRelated] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<{ article: NewsArticle; related: NewsArticle[] }>(
          `/api/public/news/${encodeURIComponent(slug || '')}`
        );
        if (active) {
          setRawArticle(res.article);
          setRawRelated(res.related || []);
        }
      } catch (err: any) {
        if (active) setError(err.message || 'Article not found.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [slug]);

  const article = useMemo(
    () => (rawArticle ? localizeNewsArticle(rawArticle, language) : null),
    [rawArticle, language]
  );
  const related = useMemo(
    () => rawRelated.map((item) => localizeNewsArticle(item, language)),
    [rawRelated, language]
  );

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      notify(t.pages.linkCopied);
    } catch {
      notify('Unable to copy link.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen pt-28 pb-16 max-w-4xl mx-auto px-5 sm:px-8 space-y-6">
        <div className="h-6 w-48 rounded bg-white/[0.05] animate-pulse" />
        <div className="h-12 w-3/4 rounded bg-white/[0.05] animate-pulse" />
        <div className="aspect-[16/9] rounded-xl bg-white/[0.04] animate-pulse" />
      </div>
    );
  }

  if (error || !article) {
    return (
      <div className="min-h-[70vh] pt-32 px-6 flex flex-col items-center justify-center text-center">
        <h1 className="text-2xl font-display font-bold text-white">{t.pages.notFoundTitle}</h1>
        <p className="text-sm text-zinc-400 mt-2">{error || t.pages.notFoundText}</p>
        <Link
          to="/news"
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-renzu-accent text-white text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
          <span>
            {t.pages.backTo} {t.nav.news}
          </span>
        </Link>
      </div>
    );
  }

  const tags = article.tags
    .split(',')
    .map((tg) => tg.trim())
    .filter(Boolean);

  return (
    <article className="min-h-screen pt-28 pb-20 max-w-4xl mx-auto px-5 sm:px-8">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-zinc-400 mb-6">
        <Link to="/" className="hover:text-white transition-colors">
          {t.footer.home}
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-zinc-600 rtl:rotate-180" />
        <Link to="/news" className="hover:text-white transition-colors">
          {t.footer.news}
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-zinc-600 rtl:rotate-180" />
        <span className="text-zinc-200 truncate">{article.title}</span>
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
          <span className="font-semibold text-renzu-accent-bright">{article.category}</span>
          <span aria-hidden="true">·</span>
          <span>{article.author}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{formatLocalizedDate(article.publishedAt, language)}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {article.readingTimeMinutes} {t.home.minRead}
          </span>
        </div>

        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-white/12 bg-white/[0.03] hover:border-renzu-accent/50 text-xs text-zinc-200 transition-colors"
        >
          <Share2 className="w-3.5 h-3.5 text-renzu-accent" />
          <span>{t.pages.share}</span>
        </button>
      </div>

      <h1 className="text-3xl sm:text-5xl font-display font-extrabold text-white tracking-tight leading-[1.12]">
        {article.title}
      </h1>
      <p className="mt-4 text-base sm:text-lg text-zinc-300 leading-relaxed">{article.excerpt}</p>

      <div className="mt-8 aspect-[16/9] rounded-xl overflow-hidden border border-white/[0.08] bg-black">
        <SafeImage src={article.coverImage} alt={article.title} priority className="w-full h-full object-cover" />
      </div>

      <div className="mt-10 space-y-5 text-base text-zinc-300 leading-[1.8]">
        {article.content.split(/\n\n+/).map((para, i) => (
          <p key={i} className="whitespace-pre-line">
            {para}
          </p>
        ))}
      </div>

      {tags.length > 0 && (
        <div className="mt-10 pt-6 border-t border-white/[0.08] flex flex-wrap items-center gap-2 text-xs text-zinc-400">
          {tags.map((tag, idx) => (
            <span key={tag} className="text-zinc-300">
              #{tag}
              {idx < tags.length - 1 ? ' ·' : ''}
            </span>
          ))}
        </div>
      )}

      {related.length > 0 && (
        <section className="mt-16 pt-12 border-t border-white/[0.08]">
          <h2 className="text-xl font-display font-bold text-white mb-6">{t.pages.relatedArticles}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {related.map((item) => (
              <Link
                key={item.id}
                to={`/news/${item.slug}`}
                className="group rounded-xl overflow-hidden border border-white/[0.08] bg-renzu-surface hover:border-renzu-accent/45 transition-all"
              >
                <div className="aspect-[16/10] bg-black overflow-hidden">
                  <SafeImage
                    src={item.coverImage}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-4">
                  <p className="text-[11px] text-renzu-accent-bright font-medium mb-1">{item.category}</p>
                  <h3 className="text-sm font-display font-semibold text-white line-clamp-2 group-hover:text-renzu-accent-bright transition-colors">
                    {item.title}
                  </h3>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
