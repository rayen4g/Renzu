import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Cpu,
  ExternalLink,
  Gamepad2,
  Globe,
  Layers,
  Sparkles,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import { isSafeHref, safeJsonParse } from '../lib/api';
import { formatLocalizedDate } from '../lib/i18n';
import { ParticleField } from '../components/ParticleField';
import { SafeImage } from '../components/SafeImage';
import { SocialPlatformIcon, VerifiedBadge } from '../components/Footer';
import type { HomepageSection } from '../types/renzu';

interface HeroConfig {
  primaryCtaLabel?: string;
  primaryCtaUrl?: string;
  secondaryCtaLabel?: string;
  secondaryCtaUrl?: string;
  backgroundImage?: string;
}

interface AboutCard {
  icon?: string;
  title: string;
  description: string;
}

function renderAboutIcon(iconName?: string) {
  switch (iconName) {
    case 'gamepad':
      return <Gamepad2 className="w-5 h-5" />;
    case 'sparkles':
      return <Sparkles className="w-5 h-5" />;
    case 'cpu':
      return <Cpu className="w-5 h-5" />;
    default:
      return <Layers className="w-5 h-5" />;
  }
}

export function HomePage() {
  const { data, loading, error, refreshPlatform } = usePlatform();
  const { language, t } = useLanguage();

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-renzu-bg pt-24 px-5 sm:px-8 max-w-7xl mx-auto space-y-12">
        <div className="h-[72vh] rounded-2xl bg-white/[0.03] animate-pulse border border-white/[0.06]" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-72 rounded-xl bg-white/[0.03] animate-pulse border border-white/[0.06]" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center px-6 text-center pt-20">
        <h1 className="text-2xl font-display font-bold text-white">{t.home.unableToLoad}</h1>
        <p className="text-sm text-zinc-400 mt-2 max-w-md">{error}</p>
        <button
          type="button"
          onClick={refreshPlatform}
          className="mt-6 px-5 py-2.5 rounded-lg bg-renzu-accent hover:bg-renzu-accent-hover text-white text-sm font-medium transition-colors"
        >
          {t.home.retryConnection}
        </button>
      </div>
    );
  }

  const sections = (data?.sections || [])
    .filter((s) => s.visible)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const renderSection = (section: HomepageSection) => {
    switch (section.sectionKey) {
      case 'hero': {
        const cfg = safeJsonParse<HeroConfig>(section.configJson, {});
        const bgImage =
          cfg.backgroundImage || '/src/assets/images/hero_renzu_world_1795834665889.jpg';
        return (
          <section
            key={section.sectionKey}
            className="relative min-h-[92vh] flex flex-col justify-center overflow-hidden pt-20 pb-16"
          >
            {/* Background Hero Image + Measured Scrim */}
            <div className="absolute inset-0 z-0 overflow-hidden">
              <SafeImage
                src={bgImage}
                alt="RENZU Digital Universe"
                priority
                className="w-full h-full object-cover object-center renzu-animate-kenburns"
              />
              <div className="absolute inset-0 bg-gradient-to-r rtl:bg-gradient-to-l from-renzu-bg/95 via-renzu-bg/78 to-renzu-bg/45" />
              <div className="absolute inset-0 bg-gradient-to-t from-renzu-bg via-transparent to-renzu-bg/70" />
              <motion.div
                aria-hidden="true"
                animate={{ opacity: [0.6, 1, 0.6], scale: [0.95, 1.08, 0.95] }}
                transition={{ duration: 7.5, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute -bottom-24 start-1/4 w-[44rem] h-[22rem] rounded-full bg-renzu-accent/16 blur-[120px]"
              />
              <motion.div
                aria-hidden="true"
                animate={{ opacity: [0.35, 0.7, 0.35], x: [-20, 24, -20] }}
                transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute top-1/4 end-1/6 w-[26rem] h-[26rem] rounded-full bg-renzu-accent/10 blur-[130px]"
              />
              <ParticleField variant="hero" />
            </div>

            <div className="relative z-10 max-w-7xl mx-auto w-full px-5 sm:px-8">
              <div className="max-w-3xl space-y-6">
                <motion.p
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="text-xs sm:text-sm font-display font-semibold tracking-[0.22em] text-renzu-accent-bright"
                >
                  {section.subtitle || 'Gaming. Creativity. Technology. Everything in one place.'}
                </motion.p>

                <motion.h1
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.58, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="font-display font-extrabold text-white tracking-tight leading-[1.05] text-[clamp(2.5rem,5.4vw,4.5rem)]"
                >
                  {section.title}
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="text-base sm:text-lg text-zinc-300 leading-relaxed max-w-2xl"
                >
                  {section.description}
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="pt-3 flex flex-wrap items-center gap-4"
                >
                  <Link
                    to={cfg.primaryCtaUrl || '/gaming'}
                    className="renzu-sheen group inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg bg-renzu-accent hover:bg-renzu-accent-hover text-white text-xs sm:text-sm font-display font-bold tracking-[0.12em] shadow-[0_0_30px_rgba(var(--renzu-red-rgb),0.38)] hover:shadow-[0_0_44px_rgba(var(--renzu-red-rgb),0.6)] hover:-translate-y-0.5 transition-all whitespace-nowrap shrink-0"
                  >
                    <span>{cfg.primaryCtaLabel || 'EXPLORE RENZU'}</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
                  </Link>

                  <Link
                    to={cfg.secondaryCtaUrl || '/projects'}
                    className="group inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg border border-white/18 bg-renzu-surface/70 backdrop-blur-md hover:border-renzu-accent/60 hover:bg-white/[0.06] hover:-translate-y-0.5 text-white text-xs sm:text-sm font-display font-semibold tracking-[0.12em] transition-all whitespace-nowrap shrink-0"
                  >
                    <span>{cfg.secondaryCtaLabel || 'DISCOVER PROJECTS'}</span>
                    <ArrowUpRight className="w-4 h-4 text-renzu-accent transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
                  </Link>
                </motion.div>
              </div>
            </div>

            {/* Subtle Animated Scroll Indicator */}
            <motion.a
              href="#about-renzu"
              aria-label="Scroll to explore RENZU"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.7 }}
              className="absolute bottom-7 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1.5 text-zinc-400 hover:text-white transition-colors"
            >
              <span className="text-[11px] font-display tracking-[0.2em]">{t.home.scroll}</span>
              <motion.span
                animate={{ y: [0, 5, 0] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              >
                <ChevronDown className="w-4 h-4 text-renzu-accent" />
              </motion.span>
            </motion.a>
          </section>
        );
      }

      case 'about': {
        const cfg = safeJsonParse<{ cards?: AboutCard[] }>(section.configJson, {});
        const cards = cfg.cards || [];
        return (
          <section
            key={section.sectionKey}
            id="about-renzu"
            className="relative max-w-7xl mx-auto px-5 sm:px-8 py-20 sm:py-28 border-t border-white/[0.07]"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45 }}
                className="lg:col-span-5 space-y-5"
              >
                <p className="text-xs font-display font-semibold tracking-[0.2em] text-renzu-accent">
                  {t.home.platformArchitecture}
                </p>
                <h2 className="text-3xl sm:text-4xl font-display font-bold text-white tracking-tight">
                  {section.title}
                </h2>
                {section.subtitle && (
                  <p className="text-base text-zinc-200 font-medium leading-relaxed">
                    {section.subtitle}
                  </p>
                )}
                {section.description && (
                  <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
                    {section.description}
                  </p>
                )}
                <div className="pt-2 flex flex-wrap gap-6 text-sm">
                  <Link
                    to="/gaming"
                    className="inline-flex items-center gap-1.5 text-white hover:text-renzu-accent font-medium transition-colors"
                  >
                    <span>{t.home.gamingZone}</span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                  </Link>
                  <Link
                    to="/ai-prompts"
                    className="inline-flex items-center gap-1.5 text-white hover:text-renzu-accent font-medium transition-colors"
                  >
                    <span>{t.home.aiPromptLibrary}</span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                  </Link>
                </div>
              </motion.div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
                {cards.map((card, idx) => (
                  <motion.div
                    key={card.title + idx}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.44, delay: idx * 0.07, ease: [0.16, 1, 0.3, 1] }}
                    className="renzu-card-interactive group relative rounded-xl border border-white/[0.08] bg-renzu-surface p-6 sm:p-7 hover:border-renzu-accent/50 overflow-hidden"
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 inset-x-6 h-px bg-gradient-to-r from-transparent via-renzu-accent/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                    />
                    <div className="flex items-center justify-between mb-5">
                      <div className="w-10 h-10 rounded-lg border border-white/10 bg-renzu-elevated text-renzu-accent flex items-center justify-center group-hover:scale-110 group-hover:border-renzu-accent/50 group-hover:shadow-[0_0_20px_rgba(var(--renzu-red-rgb),0.3)] transition-all duration-200">
                        {renderAboutIcon(card.icon)}
                      </div>
                      <span className="font-mono text-xs text-zinc-600 tabular-nums">
                        0{idx + 1}
                      </span>
                    </div>
                    <h3 className="text-lg font-display font-semibold text-white mb-2.5 group-hover:text-renzu-accent-bright transition-colors">
                      {card.title}
                    </h3>
                    <p className="text-sm text-zinc-400 leading-relaxed">{card.description}</p>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>
        );
      }

      case 'news': {
        const cfg = safeJsonParse<{ maxItems?: number; ctaLabel?: string }>(section.configJson, {});
        const articles = (data?.latestNews || []).slice(0, cfg.maxItems || 6);
        return (
          <section
            key={section.sectionKey}
            className="max-w-7xl mx-auto px-5 sm:px-8 py-20 sm:py-24 border-t border-white/[0.07]"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-12">
              <div className="space-y-3 max-w-2xl">
                <p className="text-xs font-display font-semibold tracking-[0.2em] text-renzu-accent">
                  {t.home.latestEditorial}
                </p>
                <h2 className="text-3xl sm:text-4xl font-display font-bold text-white tracking-tight">
                  {section.title}
                </h2>
                {section.subtitle && (
                  <p className="text-sm sm:text-base text-zinc-400">{section.subtitle}</p>
                )}
              </div>
              <Link
                to="/news"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-white/14 bg-white/[0.03] hover:border-renzu-accent/60 text-xs font-display font-semibold tracking-[0.12em] text-white transition-all whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                <span>{t.home.viewAllNews}</span>
                <ArrowRight className="w-4 h-4 text-renzu-accent rtl:rotate-180" />
              </Link>
            </div>

            {articles.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-renzu-surface p-12 text-center text-sm text-zinc-400">
                {t.home.noNewsYet}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {articles.map((article, idx) => (
                  <motion.article
                    key={article.id}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.12 }}
                    transition={{ duration: 0.4, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                    className="renzu-card-interactive group flex flex-col rounded-xl overflow-hidden border border-white/[0.08] bg-renzu-surface hover:border-renzu-accent/50"
                  >
                    <Link to={`/news/${article.slug}`} className="block aspect-[16/10] overflow-hidden bg-black">
                      <SafeImage
                        src={article.coverImage}
                        alt={article.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </Link>
                    <div className="flex-1 flex flex-col p-6">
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
                        <h3 className="text-lg font-display font-semibold text-white leading-snug group-hover:text-renzu-accent-bright transition-colors line-clamp-2">
                          {article.title}
                        </h3>
                      </Link>
                      <p className="mt-2.5 text-sm text-zinc-400 leading-relaxed line-clamp-3 flex-1">
                        {article.excerpt}
                      </p>
                      <div className="mt-5 pt-4 border-t border-white/[0.06]">
                        <Link
                          to={`/news/${article.slug}`}
                          className="inline-flex items-center gap-1.5 text-xs font-display font-semibold tracking-[0.12em] text-zinc-200 group-hover:text-renzu-accent transition-colors"
                        >
                          <span>{t.home.readArticle}</span>
                          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 rtl:rotate-180" />
                        </Link>
                      </div>
                    </div>
                  </motion.article>
                ))}
              </div>
            )}
          </section>
        );
      }

      case 'creators': {
        const list = data?.creators || [];
        return (
          <section
            key={section.sectionKey}
            className="max-w-7xl mx-auto px-5 sm:px-8 py-20 sm:py-28 border-t border-white/[0.07]"
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
              <div className="space-y-3 max-w-2xl">
                <p className="text-xs font-display font-semibold tracking-[0.2em] text-renzu-accent">
                  {t.home.theTeam}
                </p>
                <h2 className="text-3xl sm:text-4xl font-display font-bold text-white tracking-tight text-balance">
                  {section.title}
                </h2>
                {section.subtitle && (
                  <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
                    {section.subtitle}
                  </p>
                )}
              </div>
              {list.length > 0 && (
                <p className="text-xs font-mono tabular-nums text-zinc-500 whitespace-nowrap shrink-0">
                  {String(list.length).padStart(2, '0')} {list.length === 1 ? t.home.teamMember : t.home.teamMembers}
                </p>
              )}
            </div>

            {list.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-renzu-surface p-10 text-center text-sm text-zinc-400">
                {t.home.noCreatorsYet}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {list.map((creator, idx) => {
                  const socials = safeJsonParse<Record<string, string>>(creator.socialLinksJson, {});
                  const githubUrl = isSafeHref(socials.github) ? socials.github : '';
                  const instagramUrl = isSafeHref(socials.instagram) ? socials.instagram : '';
                  const xUrl = isSafeHref(socials.x) ? socials.x : isSafeHref(socials.twitter) ? socials.twitter : '';
                  const extraSocials = Object.entries(socials).filter(
                    ([platform, url]) =>
                      platform.toLowerCase() !== 'github' &&
                      platform.toLowerCase() !== 'instagram' &&
                      platform.toLowerCase() !== 'x' &&
                      platform.toLowerCase() !== 'twitter' &&
                      isSafeHref(url)
                  );
                  const creatorProjects = (data?.projects || []).filter((p) => p.creatorId === creator.id);
                  const hasPortrait = Boolean(creator.avatarUrl && isSafeHref(creator.avatarUrl));
                  const initials = creator.fullName
                    .split(' ')
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase())
                    .join('');

                  return (
                    <motion.article
                      key={creator.id}
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.12 }}
                      transition={{ duration: 0.44, delay: idx * 0.07, ease: [0.16, 1, 0.3, 1] }}
                      className="renzu-card-interactive group relative rounded-2xl overflow-hidden border border-white/[0.08] bg-renzu-surface flex flex-col hover:border-renzu-accent/55"
                    >
                      {/* Full-bleed Studio Portrait */}
                      <div className="relative aspect-[3/4] w-full overflow-hidden bg-renzu-bg">
                        {hasPortrait ? (
                          <SafeImage
                            src={creator.avatarUrl}
                            alt={`${creator.fullName} — ${creator.roleTitle}`}
                            className="w-full h-full object-cover object-top group-hover:scale-[1.04] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                            fallbackLabel={initials || 'RZ'}
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-renzu-elevated via-renzu-surface to-renzu-bg flex items-center justify-center">
                            <span className="font-display font-bold text-4xl tracking-tight text-renzu-accent-bright/80">
                              {initials || 'RZ'}
                            </span>
                          </div>
                        )}

                        {/* Measured Contrast Scrim */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-renzu-surface via-renzu-surface/35 via-30% to-transparent"
                        />

                        {/* Quiet Editorial Index */}
                        <span
                          aria-hidden="true"
                          className="absolute top-4 start-4 font-mono text-[11px] tabular-nums tracking-[0.16em] text-white/65 drop-shadow"
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>

                        {/* Subtle Hover Crimson Rim Glow */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-renzu-accent/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                        />
                      </div>

                      {/* Profile Details & Social Actions */}
                      <div className="relative z-10 flex-1 flex flex-col px-6 pt-2 pb-6 -mt-8">
                        <p className="text-xs font-display font-semibold tracking-wide text-renzu-accent-bright truncate">
                          {creator.roleTitle}
                        </p>
                        <div className="mt-1 flex items-center gap-1.5 min-w-0">
                          <h3 className="text-lg font-display font-bold text-white tracking-tight leading-snug truncate">
                            {creator.fullName}
                          </h3>
                          {creator.verified !== false && (
                            <VerifiedBadge className="w-[18px] h-[18px]" label={t.home.verified} />
                          )}
                        </div>
                        <p className="mt-2.5 text-sm text-zinc-400 leading-relaxed line-clamp-3 flex-1">
                          {creator.bio}
                        </p>

                        {creatorProjects.length > 0 && (
                          <div className="mt-4 pt-3.5 border-t border-white/[0.06] space-y-1.5">
                            <p className="text-[10px] font-display font-semibold tracking-[0.16em] text-zinc-500">
                              {t.home.teamProjects}
                            </p>
                            <div className="space-y-1">
                              {creatorProjects.slice(0, 3).map((proj) => (
                                <Link
                                  key={proj.id}
                                  to={`/projects/${proj.slug}`}
                                  className="flex items-center justify-between gap-2 text-xs text-zinc-300 hover:text-renzu-accent-bright transition-colors py-0.5 group/proj"
                                >
                                  <span className="inline-flex items-center gap-1.5 min-w-0">
                                    <span className="truncate font-medium">{proj.name}</span>
                                    {proj.verified !== false && (
                                      <VerifiedBadge className="w-3.5 h-3.5" label={t.home.verified} />
                                    )}
                                  </span>
                                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 group-hover/proj:text-renzu-accent shrink-0 transition-colors rtl:-scale-x-100" />
                                </Link>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="mt-5 pt-4 border-t border-white/[0.07] flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            {githubUrl && (
                              <a
                                href={githubUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`${creator.fullName} on GitHub`}
                                title="GitHub"
                                className="w-10 h-10 rounded-xl border border-white/[0.1] bg-white/[0.03] flex items-center justify-center text-zinc-300 hover:text-white hover:border-renzu-accent/60 hover:bg-renzu-accent/15 hover:-translate-y-0.5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-renzu-accent"
                              >
                                <SocialPlatformIcon platform="github" className="w-[18px] h-[18px]" />
                              </a>
                            )}
                            {instagramUrl && (
                              <a
                                href={instagramUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`${creator.fullName} on Instagram`}
                                title="Instagram"
                                className="w-10 h-10 rounded-xl border border-white/[0.1] bg-white/[0.03] flex items-center justify-center text-zinc-300 hover:text-white hover:border-renzu-accent/60 hover:bg-renzu-accent/15 hover:-translate-y-0.5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-renzu-accent"
                              >
                                <SocialPlatformIcon platform="instagram" className="w-[18px] h-[18px]" />
                              </a>
                            )}
                            {xUrl && (
                              <a
                                href={xUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`${creator.fullName} on X`}
                                title="X"
                                className="w-10 h-10 rounded-xl border border-white/[0.1] bg-white/[0.03] flex items-center justify-center text-zinc-300 hover:text-white hover:border-renzu-accent/60 hover:bg-renzu-accent/15 hover:-translate-y-0.5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-renzu-accent"
                              >
                                <SocialPlatformIcon platform="x" className="w-4 h-4" />
                              </a>
                            )}
                            {extraSocials.map(([platform, url]) => (
                              <a
                                key={platform}
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`${creator.fullName} on ${platform}`}
                                title={platform}
                                className="w-10 h-10 rounded-xl border border-white/[0.1] bg-white/[0.03] flex items-center justify-center text-zinc-300 hover:text-white hover:border-renzu-accent/60 hover:bg-renzu-accent/15 hover:-translate-y-0.5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-renzu-accent"
                              >
                                <SocialPlatformIcon platform={platform} className="w-4 h-4" />
                              </a>
                            ))}
                          </div>

                          {creator.portfolioUrl && isSafeHref(creator.portfolioUrl) && (
                            <a
                              href={creator.portfolioUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-renzu-accent-bright transition-colors whitespace-nowrap shrink-0"
                            >
                              <Globe className="w-3.5 h-3.5" />
                              <span>{t.home.visitPortfolio}</span>
                              <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
                            </a>
                          )}
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}
          </section>
        );
      }

      case 'social': {
        const socials = data?.socialLinks || [];
        return (
          <section
            key={section.sectionKey}
            className="max-w-7xl mx-auto px-5 sm:px-8 py-20 sm:py-24 border-t border-white/[0.07]"
          >
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="text-center max-w-2xl mx-auto space-y-3 mb-12"
            >
              <p className="text-xs font-display font-semibold tracking-[0.2em] text-renzu-accent">
                {t.home.connect}
              </p>
              <h2 className="text-3xl sm:text-4xl font-display font-bold text-white tracking-tight">
                {section.title}
              </h2>
              {section.subtitle && (
                <p className="text-sm sm:text-base text-zinc-400">{section.subtitle}</p>
              )}
            </motion.div>

            <div
              className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${
                socials.length === 6
                  ? 'lg:grid-cols-3'
                  : socials.length >= 5
                    ? 'lg:grid-cols-3 xl:grid-cols-5'
                    : 'lg:grid-cols-4'
              }`}
            >
              {socials.map((item, idx) => {
                const validUrl = isSafeHref(item.url);
                const inner = (
                  <div className="renzu-card-interactive renzu-sheen group flex items-center justify-between p-6 rounded-xl border border-white/[0.08] bg-renzu-surface hover:border-renzu-accent/60">
                    <div className="flex items-center gap-4">
                      <div className="w-11 h-11 rounded-lg border border-white/10 bg-renzu-elevated text-zinc-200 group-hover:text-renzu-accent group-hover:border-renzu-accent/45 group-hover:scale-110 group-hover:-rotate-3 flex items-center justify-center transition-all duration-200">
                        <SocialPlatformIcon platform={item.platform} className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-display font-semibold text-white text-sm">{item.label}</p>
                        <p className="text-xs text-zinc-500 mt-0.5">{t.home.followChannel}</p>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-zinc-500 group-hover:text-renzu-accent group-hover:translate-x-0.5 group-hover:-translate-y-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5 transition-all duration-200" />
                  </div>
                );
                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.4, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                  >
                    {validUrl ? (
                      <a href={item.url} target="_blank" rel="noopener noreferrer" className="block">
                        {inner}
                      </a>
                    ) : (
                      <div className="opacity-60">{inner}</div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </section>
        );
      }

      default:
        return null;
    }
  };

  return <div className="min-h-screen">{sections.map(renderSection)}</div>;
}
