import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Download, ExternalLink, Share2 } from 'lucide-react';
import { apiRequest, isSafeHref, safeJsonParse } from '../lib/api';
import {
  formatLocalizedDate,
  localizeGamingArticle,
  resolveDownloadButtonText,
} from '../lib/i18n';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import { SafeImage } from '../components/SafeImage';
import { CustomCreatorsStrip, parseCustomCreators } from '../components/CustomCreatorsStrip';
import type { GamingArticle } from '../types/renzu';

export function GamingDetailPage() {
  const { slug } = useParams();
  const { data: platformData, notify } = usePlatform();
  const { language, t } = useLanguage();
  const [rawArticle, setRawArticle] = useState<GamingArticle | null>(null);
  const [rawRelated, setRawRelated] = useState<GamingArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<{ article: GamingArticle; related: GamingArticle[] }>(
          `/api/public/gaming/${encodeURIComponent(slug || '')}`
        );
        if (active) {
          setRawArticle(res.article);
          setRawRelated(res.related || []);
        }
      } catch (err: any) {
        if (active) setError(err.message || 'Gaming article not found.');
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
    () => (rawArticle ? localizeGamingArticle(rawArticle, language) : null),
    [rawArticle, language]
  );
  const related = useMemo(
    () => rawRelated.map((item) => localizeGamingArticle(item, language)),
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
          to="/gaming"
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-renzu-accent text-white text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
          <span>
            {t.pages.backTo} {t.footer.gaming}
          </span>
        </Link>
      </div>
    );
  }

  const gallery = safeJsonParse<string[]>(article.galleryJson, []).filter((u) => isSafeHref(u));
  const tags = article.tags
    .split(',')
    .map((tg) => tg.trim())
    .filter(Boolean);

  const downloadHref = article.mediaFileId
    ? `/api/media/${article.mediaFileId}/download`
    : article.downloadUrl || '';
  const hasDownload = isSafeHref(downloadHref);
  const downloadLabel = resolveDownloadButtonText(
    article.downloadButtonText,
    platformData?.settings?.downloadButtonText,
    t.pages.downloadNow,
    language
  );

  return (
    <article className="min-h-screen pt-28 pb-20 max-w-4xl mx-auto px-5 sm:px-8">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-zinc-400 mb-6">
        <Link to="/" className="hover:text-white transition-colors">
          {t.footer.home}
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-zinc-600 rtl:rotate-180" />
        <Link to="/gaming" className="hover:text-white transition-colors">
          {t.footer.gaming}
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

      <h1 className="text-3xl sm:text-5xl font-display font-extrabold text-white tracking-tight leading-[1.1]">
        {article.title}
      </h1>
      <p className="mt-4 text-base sm:text-lg text-zinc-300 leading-relaxed">{article.description}</p>

      {parseCustomCreators(article.customCreatorsJson).length > 0 && (
        <div className="mt-5">
          <CustomCreatorsStrip
            creators={parseCustomCreators(article.customCreatorsJson)}
            size="md"
            label={t.home.builtBy}
          />
        </div>
      )}

      {(hasDownload ||
        isSafeHref(article.externalUrl) ||
        isSafeHref(article.secondaryCtaUrl)) && (
        <div className="mt-7 flex flex-wrap items-center gap-3">
          {hasDownload && (
            <a
              href={downloadHref}
              download={Boolean(article.mediaFileId)}
              target={article.mediaFileId ? undefined : '_blank'}
              rel={article.mediaFileId ? undefined : 'noopener noreferrer'}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg bg-renzu-accent hover:bg-renzu-accent-hover text-white text-xs font-display font-bold tracking-[0.12em] shadow-[0_0_24px_rgba(var(--renzu-red-rgb),0.35)] transition-all whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>{downloadLabel}</span>
            </a>
          )}
          {isSafeHref(article.externalUrl) && (
            <a
              href={article.externalUrl!}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-2 px-5 py-3.5 rounded-lg text-xs font-display font-bold tracking-[0.12em] transition-all whitespace-nowrap shrink-0 ${
                hasDownload
                  ? 'border border-white/14 bg-white/[0.03] hover:border-renzu-accent/60 text-white'
                  : 'bg-renzu-accent hover:bg-renzu-accent-hover text-white shadow-[0_0_24px_rgba(var(--renzu-red-rgb),0.3)]'
              }`}
            >
              <span>{article.ctaLabel || t.pages.visitWebsite}</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
          {isSafeHref(article.secondaryCtaUrl) && (
            <a
              href={article.secondaryCtaUrl!}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg border border-white/12 bg-transparent hover:border-white/30 text-zinc-200 text-xs font-display font-semibold tracking-[0.12em] transition-all whitespace-nowrap shrink-0"
            >
              <span>{article.secondaryCtaLabel || t.pages.openDetails}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}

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

      {gallery.length > 1 && (
        <section className="mt-12 space-y-4">
          <h2 className="text-lg font-display font-bold text-white">{t.pages.screenshots}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {gallery.map((img, i) => (
              <div key={img + i} className="aspect-[16/10] rounded-xl overflow-hidden border border-white/[0.08] bg-black">
                <SafeImage src={img} alt={`${article.title} ${i + 1}`} className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        </section>
      )}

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
          <h2 className="text-xl font-display font-bold text-white mb-6">{t.pages.relatedPosts}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {related.map((item) => (
              <Link
                key={item.id}
                to={`/gaming/${item.slug}`}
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
