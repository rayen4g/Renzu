import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Download, Search, Terminal } from 'lucide-react';
import { apiRequest, isSafeHref } from '../lib/api';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import {
  localizeCategoryName,
  localizeProject,
  resolveDownloadButtonText,
} from '../lib/i18n';
import { SafeImage } from '../components/SafeImage';
import { SocialPlatformIcon, VerifiedBadge } from '../components/Footer';
import { CustomCreatorsStrip, parseCustomCreators } from '../components/CustomCreatorsStrip';
import type { CategoryItem, ProjectItem } from '../types/renzu';

export function ProjectsPage() {
  const { data: platformData } = usePlatform();
  const { language, t } = useLanguage();
  const globalDownloadLabel = platformData?.settings?.downloadButtonText;
  const [rawItems, setRawItems] = useState<ProjectItem[]>([]);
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
        const res = await apiRequest<{ categories: CategoryItem[]; items: ProjectItem[] }>(
          `/api/public/projects?${params.toString()}`
        );
        if (active) {
          setCategories(res.categories || []);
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
  }, [selectedCategory, search]);

  const items = useMemo(
    () => rawItems.map((project) => localizeProject(project, language)),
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
          {t.pages.projectsKicker}
        </p>
        <h1 className="text-4xl sm:text-5xl font-display font-extrabold text-white tracking-tight">
          {t.pages.projectsTitle}
        </h1>
        <p className="text-base sm:text-lg text-zinc-400">
          {t.pages.projectsSubtitle}
        </p>
      </motion.div>

      {/* Category Filters & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-8 mb-10 border-b border-white/[0.08]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
            placeholder={t.pages.projectsSearchPlaceholder}
            className="w-full h-10 ps-10 pe-4 rounded-lg border border-white/10 bg-renzu-surface text-sm text-white placeholder:text-zinc-500 focus:border-renzu-accent focus:outline-none"
          />
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-renzu-accent/30 bg-[#140808] p-8 text-center text-sm text-red-200">
          {error}
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-88 rounded-xl bg-white/[0.03] border border-white/[0.06] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-renzu-surface p-14 text-center space-y-4">
          <p className="text-base font-medium text-white">{t.pages.noItems}</p>
          {(selectedCategory !== 'All' || search) && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSearch('');
              }}
              className="px-4 py-2 rounded-lg border border-white/15 hover:border-renzu-accent/60 text-xs font-display font-semibold text-zinc-200 transition-colors cursor-pointer"
            >
              {t.pages.resetFilters}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {items.map((project, idx) => {
            const downloadHref = project.mediaFileId
              ? `/api/media/${project.mediaFileId}/download`
              : project.downloadUrl || '';
            const hasDownload = isSafeHref(downloadHref);
            const hasGithub = project.showGithub !== false && isSafeHref(project.githubUrl);
            const downloadLabel = resolveDownloadButtonText(
              project.downloadButtonText,
              globalDownloadLabel,
              t.pages.downloadNow,
              language
            );

            return (
              <motion.article
                key={project.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: Math.min(idx * 0.06, 0.3), ease: [0.16, 1, 0.3, 1] }}
                className="renzu-card-interactive group flex flex-col rounded-xl overflow-hidden border border-white/[0.08] bg-renzu-surface hover:border-renzu-accent/50"
              >
                <Link
                  to={`/projects/${project.slug}`}
                  className="block aspect-[16/9] overflow-hidden bg-black relative"
                >
                  <SafeImage
                    src={project.previewImage}
                    alt={project.name}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-renzu-surface via-transparent to-transparent" />
                </Link>

                <div className="p-6 flex-1 flex flex-col">
                  <div className="flex items-start gap-4 mb-4">
                    {project.iconUrl && isSafeHref(project.iconUrl) ? (
                      <img
                        src={project.iconUrl}
                        alt={`${project.name} icon`}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-lg object-cover border border-white/12 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg border border-white/12 bg-renzu-elevated flex items-center justify-center text-renzu-accent shrink-0">
                        <Terminal className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mb-1">
                        <span className="font-semibold text-renzu-accent-bright">{project.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-zinc-300">v{project.version}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-zinc-400">{project.platformBadge}</span>
                      </div>
                      <Link to={`/projects/${project.slug}`} className="inline-flex items-center gap-1.5 max-w-full">
                        <h2 className="text-xl font-display font-bold text-white group-hover:text-renzu-accent-bright transition-colors truncate">
                          {project.name}
                        </h2>
                        {project.verified !== false && (
                          <VerifiedBadge className="w-[18px] h-[18px]" label={t.home.verified} />
                        )}
                      </Link>
                    </div>
                  </div>

                  <p className="text-sm text-zinc-400 leading-relaxed flex-1">
                    {project.shortDescription}
                  </p>

                  {parseCustomCreators(project.customCreatorsJson).length > 0 && (
                    <div className="mt-4">
                      <CustomCreatorsStrip
                        creators={parseCustomCreators(project.customCreatorsJson)}
                        size="sm"
                      />
                    </div>
                  )}

                  <div className="mt-6 pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
                    <Link
                      to={`/projects/${project.slug}`}
                      className="inline-flex items-center gap-1.5 text-xs font-display font-semibold tracking-[0.12em] text-zinc-200 hover:text-renzu-accent transition-colors"
                    >
                      <span>{t.pages.openDetails}</span>
                      <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                    </Link>

                    <div className="flex items-center gap-2">
                      {hasGithub && (
                        <a
                          href={project.githubUrl!}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${project.name} — ${t.pages.viewGithub}`}
                          title={t.pages.viewGithub}
                          className="w-9 h-9 rounded-lg border border-white/12 bg-white/[0.03] hover:border-renzu-accent/60 hover:bg-renzu-accent/15 text-zinc-200 hover:text-white inline-flex items-center justify-center transition-all shrink-0"
                        >
                          <SocialPlatformIcon platform="github" className="w-[17px] h-[17px]" />
                        </a>
                      )}
                      {hasDownload ? (
                        <a
                          href={downloadHref}
                          download={Boolean(project.mediaFileId)}
                          target={project.mediaFileId ? undefined : '_blank'}
                          rel={project.mediaFileId ? undefined : 'noopener noreferrer'}
                          className="renzu-sheen inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-renzu-accent hover:bg-renzu-accent-hover text-white text-xs font-display font-bold tracking-[0.1em] transition-colors whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{downloadLabel}</span>
                        </a>
                      ) : (
                        <Link
                          to={`/projects/${project.slug}`}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-white/12 hover:border-renzu-accent/50 text-xs font-display font-semibold tracking-[0.1em] text-zinc-200 transition-colors"
                        >
                          <span>{t.pages.openDetails}</span>
                        </Link>
                      )}
                    </div>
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
