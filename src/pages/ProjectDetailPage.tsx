import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  Download,
  ExternalLink,
  Github,
  Globe,
  Terminal,
} from 'lucide-react';
import { apiRequest, isSafeHref, safeJsonParse } from '../lib/api';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import {
  formatLocalizedDate,
  localizeCreator,
  localizeProject,
  resolveDownloadButtonText,
} from '../lib/i18n';
import { SafeImage } from '../components/SafeImage';
import { SocialPlatformIcon, VerifiedBadge } from '../components/Footer';
import { CustomCreatorsStrip, parseCustomCreators } from '../components/CustomCreatorsStrip';
import type { CreatorProfile, ProjectItem } from '../types/renzu';

export function ProjectDetailPage() {
  const { slug } = useParams();
  const { data: platformData } = usePlatform();
  const { language, t } = useLanguage();
  const [rawProject, setRawProject] = useState<ProjectItem | null>(null);
  const [rawCreator, setRawCreator] = useState<CreatorProfile | null>(null);
  const [rawRelated, setRawRelated] = useState<ProjectItem[]>([]);
  const [activeShot, setActiveShot] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<{
          project: ProjectItem;
          creator?: CreatorProfile | null;
          related: ProjectItem[];
        }>(`/api/public/projects/${encodeURIComponent(slug || '')}`);
        if (active) {
          setRawProject(res.project);
          setRawCreator(res.creator || null);
          setRawRelated(res.related || []);
          const shots = safeJsonParse<string[]>(res.project.screenshotsJson, []).filter((u) => isSafeHref(u));
          setActiveShot(shots[0] || res.project.previewImage || null);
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

  const project = useMemo(
    () => (rawProject ? localizeProject(rawProject, language) : null),
    [rawProject, language]
  );
  const creator = useMemo(
    () => (rawCreator ? localizeCreator(rawCreator, language) : null),
    [rawCreator, language]
  );
  const related = useMemo(
    () => rawRelated.map((item) => localizeProject(item, language)),
    [rawRelated, language]
  );

  if (loading) {
    return (
      <div className="min-h-screen pt-28 pb-16 max-w-6xl mx-auto px-5 sm:px-8 space-y-6">
        <div className="h-6 w-48 rounded bg-white/[0.05] animate-pulse" />
        <div className="h-44 rounded-xl bg-white/[0.04] animate-pulse" />
        <div className="aspect-[16/9] rounded-xl bg-white/[0.04] animate-pulse" />
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="min-h-[70vh] pt-32 px-6 flex flex-col items-center justify-center text-center">
        <h1 className="text-2xl font-display font-bold text-white">{t.pages.notFoundTitle}</h1>
        <p className="text-sm text-zinc-400 mt-2">{error}</p>
        <Link
          to="/projects"
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-renzu-accent text-white text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
          <span>{t.pages.backTo} {t.footer.projects}</span>
        </Link>
      </div>
    );
  }

  const features = safeJsonParse<string[]>(project.featuresJson, []);
  const screenshots = safeJsonParse<string[]>(project.screenshotsJson, []).filter((u) => isSafeHref(u));
  const downloadHref = project.mediaFileId
    ? `/api/media/${project.mediaFileId}/download`
    : project.downloadUrl || '';
  const hasDownload = isSafeHref(downloadHref);
  const hasGithub = project.showGithub !== false && isSafeHref(project.githubUrl);
  const downloadLabel = resolveDownloadButtonText(
    project.downloadButtonText,
    platformData?.settings?.downloadButtonText,
    t.pages.downloadNow,
    language
  );

  return (
    <div className="min-h-screen pt-28 pb-20 max-w-6xl mx-auto px-5 sm:px-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-zinc-400 mb-6">
        <Link to="/" className="hover:text-white transition-colors">
          {t.footer.home}
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-zinc-600 rtl:rotate-180" />
        <Link to="/projects" className="hover:text-white transition-colors">
          {t.footer.projects}
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-zinc-600 rtl:rotate-180" />
        <span className="text-zinc-200 truncate">{project.name}</span>
      </nav>

      {/* Header Banner */}
      <div className="rounded-2xl border border-white/[0.09] bg-renzu-surface p-6 sm:p-8 mb-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-5">
            {project.iconUrl && isSafeHref(project.iconUrl) ? (
              <img
                src={project.iconUrl}
                alt={`${project.name} icon`}
                referrerPolicy="no-referrer"
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-white/12 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border border-white/12 bg-renzu-elevated flex items-center justify-center text-renzu-accent shrink-0">
                <Terminal className="w-8 h-8" />
              </div>
            )}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <span className="font-semibold text-renzu-accent-bright">{project.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-zinc-200">v{project.version}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{project.platformBadge}</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-4xl font-display font-extrabold text-white tracking-tight">
                  {project.name}
                </h1>
                {project.verified !== false && (
                  <VerifiedBadge className="w-6 h-6" label={t.home.verified} />
                )}
              </div>
              <p className="text-sm sm:text-base text-zinc-400 max-w-2xl">{project.shortDescription}</p>
              {creator && (
                <div className="pt-1 flex items-center gap-2 text-xs text-zinc-400">
                  <span>{t.home.builtBy}</span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-zinc-200">
                    <span>{creator.fullName}</span>
                    {creator.verified !== false && (
                      <VerifiedBadge className="w-4 h-4" label={t.home.verified} />
                    )}
                  </span>
                </div>
              )}
              {parseCustomCreators(project.customCreatorsJson).length > 0 && (
                <div className="pt-2">
                  <CustomCreatorsStrip
                    creators={parseCustomCreators(project.customCreatorsJson)}
                    size="md"
                    label={!creator ? t.home.builtBy : undefined}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {hasDownload && (
              <a
                href={downloadHref}
                download={Boolean(project.mediaFileId)}
                target={project.mediaFileId ? undefined : '_blank'}
                rel={project.mediaFileId ? undefined : 'noopener noreferrer'}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg bg-renzu-accent hover:bg-renzu-accent-hover text-white text-xs font-display font-bold tracking-[0.12em] shadow-[0_0_24px_rgba(var(--renzu-red-rgb),0.35)] transition-all whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>{downloadLabel}</span>
              </a>
            )}
            {hasGithub && (
              <a
                href={project.githubUrl!}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-3.5 rounded-lg border border-white/14 bg-white/[0.03] hover:border-renzu-accent/60 text-xs font-display font-semibold tracking-[0.1em] text-white transition-all whitespace-nowrap shrink-0"
              >
                <SocialPlatformIcon platform="github" className="w-4 h-4 text-renzu-accent" />
                <span>{t.pages.viewGithub}</span>
              </a>
            )}
            {isSafeHref(project.websiteUrl) && (
              <a
                href={project.websiteUrl!}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-3.5 rounded-lg border border-white/14 bg-white/[0.03] hover:border-renzu-accent/60 text-xs font-display font-semibold tracking-[0.1em] text-white transition-all whitespace-nowrap shrink-0"
              >
                <Globe className="w-4 h-4 text-renzu-accent" />
                <span>{t.pages.visitWebsite}</span>
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-8">
          {/* Screenshot Showcase */}
          {(activeShot || project.previewImage) && (
            <div className="space-y-3">
              <div className="aspect-[16/9] rounded-xl overflow-hidden border border-white/[0.09] bg-black">
                <SafeImage
                  src={activeShot || project.previewImage}
                  alt={project.name}
                  priority
                  className="w-full h-full object-cover"
                />
              </div>
              {screenshots.length > 1 && (
                <div className="flex gap-3 overflow-x-auto pb-1">
                  {screenshots.map((shot, idx) => (
                    <button
                      key={shot + idx}
                      type="button"
                      onClick={() => setActiveShot(shot)}
                      className={`w-28 aspect-[16/10] rounded-lg overflow-hidden border shrink-0 transition-all cursor-pointer ${
                        activeShot === shot
                          ? 'border-renzu-accent ring-1 ring-renzu-accent/50'
                          : 'border-white/10 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <SafeImage src={shot} alt={`${t.pages.screenshots} ${idx + 1}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Overview */}
          <section className="space-y-4">
            <div className="space-y-4 text-sm sm:text-base text-zinc-300 leading-relaxed">
              {project.fullDescription.split(/\n\n+/).map((para, i) => (
                <p key={i} className="whitespace-pre-line">
                  {para}
                </p>
              ))}
            </div>
          </section>

          {/* Features */}
          {features.length > 0 && (
            <section className="space-y-4 pt-6 border-t border-white/[0.08]">
              <h2 className="text-xl font-display font-bold text-white">{t.pages.keyFeatures}</h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {features.map((feat, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 p-4 rounded-xl border border-white/[0.07] bg-renzu-surface text-sm text-zinc-300"
                  >
                    <Check className="w-4 h-4 text-renzu-accent shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Changelog */}
          {project.changelog && (
            <section className="space-y-4 pt-6 border-t border-white/[0.08]">
              <h2 className="text-xl font-display font-bold text-white">{t.pages.changelog}</h2>
              <div className="rounded-xl border border-white/[0.08] bg-renzu-surface p-5 font-mono text-xs sm:text-sm text-zinc-300 whitespace-pre-line leading-relaxed">
                {project.changelog}
              </div>
            </section>
          )}
        </div>

        {/* Right Specs Sidebar */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="rounded-xl border border-white/[0.08] bg-renzu-surface p-6 space-y-4">
            <dl className="divide-y divide-white/[0.06] text-sm">
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-zinc-500">{t.pages.version}</dt>
                <dd className="font-mono tabular-nums text-white">{project.version}</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-zinc-500">{t.pages.fileSize}</dt>
                <dd className="font-mono tabular-nums text-white">{project.fileSize}</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-zinc-500">{t.pages.released}</dt>
                <dd className="tabular-nums text-white">{formatLocalizedDate(project.releaseDate, language)}</dd>
              </div>
              <div className="py-3 flex flex-col gap-1">
                <dt className="text-zinc-500">{t.pages.platform}</dt>
                <dd className="text-zinc-200">{project.supportedPlatforms}</dd>
              </div>
              {project.systemRequirements && (
                <div className="py-3 flex flex-col gap-1">
                  <dt className="text-zinc-500">{t.pages.systemRequirements}</dt>
                  <dd className="text-zinc-300 text-xs leading-relaxed">{project.systemRequirements}</dd>
                </div>
              )}
            </dl>
          </div>

          {/* External Resources */}
          {(hasGithub || isSafeHref(project.websiteUrl) || isSafeHref(project.docsUrl)) && (
            <div className="rounded-xl border border-white/[0.08] bg-renzu-surface p-6 space-y-3">
              <div className="flex flex-col gap-2">
                {hasGithub && (
                  <a
                    href={project.githubUrl!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between px-4 py-2.5 rounded-lg border border-white/10 hover:border-renzu-accent/50 text-sm text-zinc-200 hover:text-white transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Github className="w-4 h-4 text-renzu-accent" />
                      <span>{t.pages.viewGithub}</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-zinc-500" />
                  </a>
                )}
                {isSafeHref(project.websiteUrl) && (
                  <a
                    href={project.websiteUrl!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between px-4 py-2.5 rounded-lg border border-white/10 hover:border-renzu-accent/50 text-sm text-zinc-200 hover:text-white transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Globe className="w-4 h-4 text-renzu-accent" />
                      <span>{t.pages.visitWebsite}</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-zinc-500" />
                  </a>
                )}
                {isSafeHref(project.docsUrl) && (
                  <a
                    href={project.docsUrl!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between px-4 py-2.5 rounded-lg border border-white/10 hover:border-renzu-accent/50 text-sm text-zinc-200 hover:text-white transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <BookOpen className="w-4 h-4 text-renzu-accent" />
                      <span>{t.pages.documentation}</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-zinc-500" />
                  </a>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {related.length > 0 && (
        <section className="mt-20 pt-12 border-t border-white/[0.08]">
          <h2 className="text-xl font-display font-bold text-white mb-6">{t.pages.relatedProjects}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {related.map((item) => (
              <Link
                key={item.id}
                to={`/projects/${item.slug}`}
                className="group rounded-xl overflow-hidden border border-white/[0.08] bg-renzu-surface hover:border-renzu-accent/45 transition-all"
              >
                <div className="aspect-[16/10] bg-black overflow-hidden">
                  <SafeImage
                    src={item.previewImage}
                    alt={item.name}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-4">
                  <p className="text-[11px] font-mono text-renzu-accent-bright mb-1">
                    {item.category} · v{item.version}
                  </p>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h3 className="text-sm font-display font-semibold text-white truncate group-hover:text-renzu-accent-bright transition-colors">
                      {item.name}
                    </h3>
                    {item.verified !== false && (
                      <VerifiedBadge className="w-3.5 h-3.5" label={t.home.verified} />
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
