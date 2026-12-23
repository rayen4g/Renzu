import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Search } from 'lucide-react';
import { apiRequest, getModelBadgeStyle } from '../lib/api';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import { formatLocalizedDate, localizeAiPrompt, localizeCategoryName } from '../lib/i18n';
import { SafeImage } from '../components/SafeImage';
import { AiToolBadges, parseAiTools } from '../components/AiToolIcons';
import type { AiPrompt, AiToolItem, CategoryItem } from '../types/renzu';

const AI_MODELS = [
  'ALL',
  'GEMINI',
  'NANO BANANA PRO',
  'GPT IMAGE',
  'MIDJOURNEY',
  'FLUX',
  'STABLE DIFFUSION',
  'OTHER',
];

export function AiPromptsPage() {
  const { data: platformData } = usePlatform();
  const { language, t } = useLanguage();
  const [rawItems, setRawItems] = useState<AiPrompt[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [aiTools, setAiTools] = useState<AiToolItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedModel, setSelectedModel] = useState('ALL');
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
        if (selectedModel !== 'ALL') params.set('model', selectedModel);
        if (search.trim()) params.set('q', search.trim());
        const res = await apiRequest<{
          categories: CategoryItem[];
          aiTools?: AiToolItem[];
          items: AiPrompt[];
        }>(`/api/public/prompts?${params.toString()}`);
        if (active) {
          setCategories(res.categories || []);
          setAiTools(res.aiTools || []);
          setRawItems(res.items || []);
        }
      } catch (err: any) {
        if (active) setError(err.message || t.pages.noItems);
      } finally {
        if (active) setLoading(false);
      }
    };
    const timer = window.setTimeout(load, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [selectedCategory, selectedModel, search]);

  const items = useMemo(
    () => rawItems.map((prompt) => localizeAiPrompt(prompt, language)),
    [rawItems, language]
  );

  return (
    <div className="min-h-screen pt-28 pb-20 max-w-7xl mx-auto px-5 sm:px-8">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-3xl space-y-3 mb-10"
      >
        <p className="text-xs font-display font-semibold tracking-[0.22em] text-renzu-accent">
          {t.pages.promptsKicker}
        </p>
        <h1 className="text-4xl sm:text-5xl font-display font-extrabold text-white tracking-tight">
          {t.pages.promptsTitle}
        </h1>
        <p className="text-base sm:text-lg text-zinc-400">
          {t.pages.promptsSubtitle}
        </p>
      </motion.div>

      {/* Filters & Search */}
      <div className="space-y-4 pb-8 mb-10 border-b border-white/[0.08]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* AI Model Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            {AI_MODELS.map((model) => (
              <button
                key={model}
                type="button"
                onClick={() => setSelectedModel(model)}
                className={`px-3 py-1.5 rounded-md text-[11px] font-mono font-medium tracking-wider transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedModel === model
                    ? 'bg-renzu-accent text-white'
                    : 'bg-renzu-surface text-zinc-400 border border-white/[0.08] hover:text-white hover:border-white/20'
                }`}
              >
                {model === 'ALL' ? t.pages.allModels : model}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-zinc-500 absolute start-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.pages.promptsSearchPlaceholder}
              className="w-full h-10 ps-10 pe-4 rounded-lg border border-white/10 bg-renzu-surface text-sm text-white placeholder:text-zinc-500 focus:border-renzu-accent focus:outline-none"
            />
          </div>
        </div>

        {/* Category Filter Row */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'All'
                ? 'bg-renzu-text text-renzu-bg'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            {t.pages.all}
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.name)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat.name
                  ? 'bg-renzu-text text-renzu-bg'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              {localizeCategoryName(cat, language)}
            </button>
          ))}
        </div>
      </div>

      {/* Prompt Grid */}
      {error ? (
        <div className="rounded-xl border border-renzu-accent/30 bg-[#140808] p-8 text-center text-sm text-red-200">
          {error}
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-96 rounded-xl bg-white/[0.03] border border-white/[0.06] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-renzu-surface p-14 text-center space-y-4">
          <p className="text-base font-medium text-white">{t.pages.noItems}</p>
          {(selectedCategory !== 'All' || selectedModel !== 'ALL' || search) && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSelectedModel('ALL');
                setSearch('');
              }}
              className="px-4 py-2 rounded-lg border border-white/15 hover:border-renzu-accent/60 text-xs font-display font-semibold text-zinc-200 transition-colors cursor-pointer"
            >
              {t.pages.resetFilters}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((prompt, idx) => {
            const badge = getModelBadgeStyle(prompt.modelBadge);
            return (
              <motion.article
                key={prompt.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: Math.min(idx * 0.055, 0.3), ease: [0.16, 1, 0.3, 1] }}
                className="renzu-card-interactive group flex flex-col rounded-xl overflow-hidden border border-white/[0.08] bg-renzu-surface hover:border-renzu-accent/50"
              >
                <Link
                  to={`/ai-prompts/${prompt.slug}`}
                  className="relative block aspect-[4/3] overflow-hidden bg-black"
                >
                  <SafeImage
                    src={prompt.previewImage}
                    alt={prompt.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                  <span
                    className={`absolute top-3 start-3 px-2.5 py-1 rounded text-[10px] font-mono font-semibold tracking-wider border backdrop-blur-md ${badge.bg} ${badge.border} ${badge.text}`}
                  >
                    {prompt.modelBadge}
                  </span>
                </Link>

                <div className="p-6 flex-1 flex flex-col">
                  <div className="flex items-center gap-2 text-xs text-zinc-400 mb-2.5">
                    <span className="text-zinc-200 font-medium">{prompt.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatLocalizedDate(prompt.publishedAt, language)}</span>
                  </div>

                  <Link to={`/ai-prompts/${prompt.slug}`}>
                    <h2 className="text-lg font-display font-semibold text-white group-hover:text-renzu-accent-bright transition-colors line-clamp-2">
                      {prompt.title}
                    </h2>
                  </Link>

                  <p className="mt-2.5 text-sm text-zinc-400 leading-relaxed line-clamp-3 flex-1">
                    {prompt.description}
                  </p>

                  {parseAiTools(prompt.aiToolsJson).length > 0 && (
                    <div className="mt-4">
                      <AiToolBadges
                        tools={parseAiTools(prompt.aiToolsJson)}
                        catalog={aiTools.length > 0 ? aiTools : platformData?.aiTools}
                        size="sm"
                      />
                    </div>
                  )}

                  <div className="mt-5 pt-4 border-t border-white/[0.06] flex items-center justify-between">
                    <Link
                      to={`/ai-prompts/${prompt.slug}`}
                      className="inline-flex items-center gap-1.5 text-xs font-display font-semibold tracking-[0.12em] text-zinc-200 group-hover:text-renzu-accent transition-colors"
                    >
                      <span>{t.pages.openDetails}</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 rtl:rotate-180" />
                    </Link>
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
