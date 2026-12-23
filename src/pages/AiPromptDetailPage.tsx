import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, ChevronRight, Copy, ExternalLink, Share2 } from 'lucide-react';
import { apiRequest, getModelBadgeStyle, isSafeHref, safeJsonParse } from '../lib/api';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import { formatLocalizedDate, localizeAiPrompt } from '../lib/i18n';
import { SafeImage } from '../components/SafeImage';
import { AiToolBadges, parseAiTools } from '../components/AiToolIcons';
import type { AiPrompt, AiToolItem } from '../types/renzu';

export function AiPromptDetailPage() {
  const { slug } = useParams();
  const { data: platformData, notify } = usePlatform();
  const { language, t } = useLanguage();
  const [rawPrompt, setRawPrompt] = useState<AiPrompt | null>(null);
  const [rawRelated, setRawRelated] = useState<AiPrompt[]>([]);
  const [aiTools, setAiTools] = useState<AiToolItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedMain, setCopiedMain] = useState(false);
  const [copiedNeg, setCopiedNeg] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<{
          prompt: AiPrompt;
          related: AiPrompt[];
          aiTools?: AiToolItem[];
        }>(`/api/public/prompts/${encodeURIComponent(slug || '')}`);
        if (active) {
          setRawPrompt(res.prompt);
          setRawRelated(res.related || []);
          setAiTools(res.aiTools || []);
        }
      } catch (err: any) {
        if (active) setError(err.message || t.pages.notFoundTitle);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [slug]);

  const prompt = useMemo(
    () => (rawPrompt ? localizeAiPrompt(rawPrompt, language) : null),
    [rawPrompt, language]
  );
  const related = useMemo(
    () => rawRelated.map((item) => localizeAiPrompt(item, language)),
    [rawRelated, language]
  );

  const copyText = async (text: string, which: 'main' | 'neg') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'main') {
        setCopiedMain(true);
        notify(t.pages.copied);
        window.setTimeout(() => setCopiedMain(false), 2200);
      } else {
        setCopiedNeg(true);
        notify(t.pages.copied);
        window.setTimeout(() => setCopiedNeg(false), 2200);
      }
    } catch {
      notify('Clipboard copy failed.', 'error');
    }
  };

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
      <div className="min-h-screen pt-28 pb-16 max-w-6xl mx-auto px-5 sm:px-8 space-y-6">
        <div className="h-6 w-48 rounded bg-white/[0.05] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 aspect-[4/3] rounded-xl bg-white/[0.04] animate-pulse" />
          <div className="lg:col-span-6 h-80 rounded-xl bg-white/[0.04] animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !prompt) {
    return (
      <div className="min-h-[70vh] pt-32 px-6 flex flex-col items-center justify-center text-center">
        <h1 className="text-2xl font-display font-bold text-white">{t.pages.notFoundTitle}</h1>
        <p className="text-sm text-zinc-400 mt-2">{error}</p>
        <Link
          to="/ai-prompts"
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-renzu-accent text-white text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
          <span>{t.pages.backTo} {t.footer.aiPrompts}</span>
        </Link>
      </div>
    );
  }

  const badge = getModelBadgeStyle(prompt.modelBadge);
  const refImages = safeJsonParse<string[]>(prompt.referenceImagesJson, []).filter((u) => isSafeHref(u));
  const tags = prompt.tags
    .split(',')
    .map((tg) => tg.trim())
    .filter(Boolean);

  return (
    <div className="min-h-screen pt-28 pb-20 max-w-6xl mx-auto px-5 sm:px-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-zinc-400 mb-6">
        <Link to="/" className="hover:text-white transition-colors">
          {t.footer.home}
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-zinc-600 rtl:rotate-180" />
        <Link to="/ai-prompts" className="hover:text-white transition-colors">
          {t.footer.aiPrompts}
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-zinc-600 rtl:rotate-180" />
        <span className="text-zinc-200 truncate">{prompt.title}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left: Visual Preview + Reference Gallery */}
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-xl overflow-hidden border border-white/[0.1] bg-black aspect-[4/3]">
            <SafeImage
              src={prompt.previewImage}
              alt={prompt.title}
              priority
              className="w-full h-full object-cover"
            />
          </div>

          {refImages.length > 1 && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-3">
                {refImages.map((img, idx) => (
                  <div
                    key={img + idx}
                    className="aspect-[4/3] rounded-lg overflow-hidden border border-white/[0.08] bg-black"
                  >
                    <SafeImage src={img} alt={`${prompt.title} ${idx + 1}`} className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Prompt Details + Copy Controls */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`px-2.5 py-1 rounded text-[11px] font-mono font-semibold tracking-wider border ${badge.bg} ${badge.border} ${badge.text}`}
              >
                {prompt.modelBadge}
              </span>
              <span className="text-xs text-zinc-400">
                {prompt.category} · <span className="tabular-nums">{formatLocalizedDate(prompt.publishedAt, language)}</span>
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-display font-extrabold text-white tracking-tight leading-tight">
              {prompt.title}
            </h1>
            <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">{prompt.description}</p>

            {parseAiTools(prompt.aiToolsJson).length > 0 && (
              <div className="pt-1 space-y-2">
                <p className="text-[11px] font-display font-semibold tracking-[0.14em] text-zinc-400 uppercase">
                  AI Tools Used
                </p>
                <AiToolBadges
                  tools={parseAiTools(prompt.aiToolsJson)}
                  catalog={aiTools.length > 0 ? aiTools : platformData?.aiTools}
                  size="md"
                />
              </div>
            )}
          </div>

          {/* Primary Prompt Box */}
          <div className="rounded-xl border border-white/[0.1] bg-renzu-surface overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/[0.08] bg-white/[0.02]">
              <span className="text-xs font-display font-semibold tracking-[0.14em] text-zinc-300">
                {t.pages.promptText}
              </span>
              <button
                type="button"
                onClick={() => copyText(prompt.promptText, 'main')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-display font-bold tracking-[0.1em] transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  copiedMain
                    ? 'bg-emerald-600 text-white shadow-[0_0_20px_rgba(16,185,129,0.4)]'
                    : 'bg-renzu-accent hover:bg-renzu-accent-hover text-white shadow-[0_0_20px_rgba(var(--renzu-red-rgb),0.35)]'
                }`}
              >
                {copiedMain ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedMain ? t.pages.copied : t.pages.copyPrompt}</span>
              </button>
            </div>
            <pre className="p-5 font-mono text-xs sm:text-sm text-zinc-200 whitespace-pre-wrap leading-relaxed select-all">
              {prompt.promptText}
            </pre>
          </div>

          {/* Optional Negative Prompt */}
          {prompt.negativePrompt && (
            <div className="rounded-xl border border-white/[0.08] bg-renzu-surface overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-white/[0.06]">
                <span className="text-xs font-display font-semibold tracking-[0.14em] text-zinc-400">
                  {t.pages.negativePrompt}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(prompt.negativePrompt || '', 'neg')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/12 hover:border-renzu-accent/50 text-[11px] font-display font-semibold tracking-wider text-zinc-200 transition-colors cursor-pointer"
                >
                  {copiedNeg ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-renzu-accent" />}
                  <span>{copiedNeg ? t.pages.copied : t.pages.copyPrompt}</span>
                </button>
              </div>
              <p className="p-5 font-mono text-xs text-zinc-400 leading-relaxed whitespace-pre-wrap">
                {prompt.negativePrompt}
              </p>
            </div>
          )}

          {/* Optional Recommended Settings */}
          {prompt.recommendedSettings && (
            <div className="rounded-xl border border-white/[0.08] bg-renzu-surface p-5 space-y-2">
              <p className="text-xs font-display font-semibold tracking-[0.14em] text-zinc-400">
                {t.pages.recommendedSettings}
              </p>
              <p className="font-mono text-xs sm:text-sm text-zinc-200 leading-relaxed">
                {prompt.recommendedSettings}
              </p>
            </div>
          )}

          {/* Action Row */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {isSafeHref(prompt.aiToolUrl) && (
              <a
                href={prompt.aiToolUrl!}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/14 bg-white/[0.03] hover:border-renzu-accent/60 text-xs font-display font-semibold tracking-[0.12em] text-white transition-all"
              >
                <span>{t.pages.openAiTool}</span>
                <ExternalLink className="w-3.5 h-3.5 text-renzu-accent" />
              </a>
            )}
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/12 hover:border-white/30 text-xs font-display font-semibold tracking-[0.12em] text-zinc-300 hover:text-white transition-all cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{t.pages.share}</span>
            </button>
          </div>

          {tags.length > 0 && (
            <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              {tags.map((tag, idx) => (
                <span key={tag} className="text-zinc-300">
                  {tag}
                  {idx < tags.length - 1 ? ' ·' : ''}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-20 pt-12 border-t border-white/[0.08]">
          <h2 className="text-xl font-display font-bold text-white mb-6">{t.pages.relatedPrompts}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {related.map((item) => (
              <Link
                key={item.id}
                to={`/ai-prompts/${item.slug}`}
                className="group rounded-xl overflow-hidden border border-white/[0.08] bg-renzu-surface hover:border-renzu-accent/45 transition-all"
              >
                <div className="aspect-[4/3] bg-black overflow-hidden">
                  <SafeImage
                    src={item.previewImage}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-4">
                  <p className="text-[11px] font-mono text-renzu-accent-bright mb-1">
                    {item.modelBadge} · {item.category}
                  </p>
                  <h3 className="text-sm font-display font-semibold text-white line-clamp-2 group-hover:text-renzu-accent-bright transition-colors">
                    {item.title}
                  </h3>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
