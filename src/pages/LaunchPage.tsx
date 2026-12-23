import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Calendar } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import { RenzuLogo } from '../components/RenzuLogo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { SocialPlatformIcon } from '../components/Footer';
import { ParticleField } from '../components/ParticleField';
import {
  AmbientPointerSpotlight,
  AnimatedHorizonBeam,
  RENZU_EASE,
} from '../components/MotionPrimitives';
import { isSafeHref } from '../lib/api';

// Fixed official launch timestamp: 23-01-2027 21:00 (9:00 PM) GMT+1 = 2027-01-23T20:00:00Z
export const RENZU_LAUNCH_TIMESTAMP_MS = Date.UTC(2027, 0, 23, 20, 0, 0);

interface CountdownParts {
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function getCountdownParts(nowMs: number): CountdownParts {
  const diff = Math.max(0, RENZU_LAUNCH_TIMESTAMP_MS - nowMs);
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { totalMs: diff, days, hours, minutes, seconds };
}

function CountdownUnit({
  value,
  label,
  highlight = false,
  index = 0,
}: {
  value: string;
  label: string;
  highlight?: boolean;
  index?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.55, delay: 0.22 + index * 0.07, ease: RENZU_EASE }}
      whileHover={{ y: -4, transition: { duration: 0.2, ease: RENZU_EASE } }}
      className={`renzu-sheen group relative rounded-xl border ${
        highlight
          ? 'border-renzu-accent/40 shadow-[0_14px_40px_-20px_rgba(var(--renzu-red-rgb),0.58)]'
          : 'border-white/[0.09] hover:border-renzu-accent/45'
      } bg-renzu-surface/90 backdrop-blur-md px-4 py-5 sm:px-6 sm:py-6 flex flex-col items-center justify-center overflow-hidden transition-colors duration-200`}
      style={{ perspective: 700 }}
    >
      {/* Continuous Staggered Looped Light Wave Across Countdown Tiles */}
      <div
        aria-hidden="true"
        className="renzu-tile-shimmer-bar"
        style={{ animationDelay: `${index * 0.45}s` }}
      />

      {/* Top hairline accent + tick energy flash */}
      <motion.div
        key={`flash-${value}`}
        aria-hidden="true"
        initial={{ opacity: highlight ? 1 : 0.75, scaleX: 1 }}
        animate={{ opacity: highlight ? 0.6 : 0.32, scaleX: highlight ? 0.88 : 0.65 }}
        transition={{ duration: 0.65, ease: RENZU_EASE }}
        className={`pointer-events-none absolute top-0 inset-x-3 h-[1.5px] ${
          highlight
            ? 'bg-gradient-to-r from-transparent via-renzu-accent-bright to-transparent'
            : 'bg-gradient-to-r from-transparent via-white/35 to-transparent'
        }`}
      />

      {/* Subtle ambient glow pulse inside the highlighted seconds tile */}
      {highlight && (
        <motion.div
          key={`pulse-${value}`}
          aria-hidden="true"
          initial={{ opacity: 0.34, scale: 0.82 }}
          animate={{ opacity: 0.08, scale: 1.18 }}
          transition={{ duration: 0.9, ease: RENZU_EASE }}
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(var(--renzu-red-rgb), 0.38), transparent 68%)',
          }}
        />
      )}

      {/* Mid-tile mechanical split hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/[0.05]"
      />

      {/* 3D Flip-In Digit Stage */}
      <div className="relative h-12 sm:h-16 flex items-center justify-center overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={value}
            initial={{ y: -24, rotateX: -58, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, rotateX: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, rotateX: 52, opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.34, ease: RENZU_EASE }}
            className={`font-mono text-4xl sm:text-5xl font-semibold tabular-nums tracking-tight leading-none will-change-transform ${
              highlight
                ? 'text-renzu-accent-bright drop-shadow-[0_0_16px_rgba(var(--renzu-red-rgb),0.5)]'
                : 'text-renzu-text'
            }`}
          >
            {value}
          </motion.span>
        </AnimatePresence>
      </div>

      <span className="relative z-10 mt-3 font-display text-[11px] font-medium tracking-[0.18em] text-zinc-400 group-hover:text-zinc-200 transition-colors">
        {label}
      </span>
    </motion.div>
  );
}

const FALLBACK_SOCIALS = [
  { id: -1, platform: 'facebook', label: 'Facebook', url: 'https://facebook.com', visible: true, sortOrder: 0 },
  { id: -2, platform: 'instagram', label: 'Instagram', url: 'https://instagram.com', visible: true, sortOrder: 1 },
  { id: -3, platform: 'x', label: 'X', url: 'https://x.com', visible: true, sortOrder: 2 },
  { id: -4, platform: 'youtube', label: 'YouTube', url: 'https://youtube.com', visible: true, sortOrder: 3 },
  { id: -5, platform: 'discord', label: 'Discord', url: 'https://discord.com', visible: true, sortOrder: 4 },
  { id: -6, platform: 'telegram', label: 'Telegram', url: 'https://t.me', visible: true, sortOrder: 5 },
];

export const LaunchPage: React.FC = () => {
  const { data } = usePlatform();
  const { t } = useLanguage();
  const [countdown, setCountdown] = useState<CountdownParts>(() => getCountdownParts(Date.now()));

  useEffect(() => {
    const tick = () => setCountdown(getCountdownParts(Date.now()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const markLogoUrl = data?.settings?.faviconUrl;
  const logoAlt = data?.settings?.logoText || 'RENZU';
  const dbSocials = (data?.socialLinks ?? []).filter(
    (item) => item.visible && item.url && isSafeHref(item.url)
  );
  const socialLinks = dbSocials.length > 0 ? dbSocials : FALLBACK_SOCIALS;
  const isLaunched = countdown.totalMs <= 0;
  const secondsProgress = ((60 - countdown.seconds) % 60) / 60;

  return (
    <div className="relative min-h-[100dvh] bg-renzu-bg text-renzu-text flex flex-col justify-between overflow-x-hidden selection:bg-renzu-accent selection:text-white">
      {/* Animated Top Horizon Beam */}
      <AnimatedHorizonBeam />

      {/* Continuous Looped Volumetric Diagonal Light Beams */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div
          className="absolute -top-1/3 left-[12%] w-[34vw] min-w-[260px] h-[145vh] blur-[88px] renzu-beam-a"
          style={{
            background:
              'linear-gradient(180deg, transparent 0%, rgba(var(--renzu-red-rgb), 0.14) 45%, rgba(var(--renzu-red-rgb), 0.04) 75%, transparent 100%)',
          }}
        />
        <div
          className="absolute -top-1/3 right-[10%] w-[30vw] min-w-[220px] h-[145vh] blur-[96px] renzu-beam-b"
          style={{
            background:
              'linear-gradient(180deg, transparent 0%, rgba(255, 255, 255, 0.06) 40%, rgba(var(--renzu-red-rgb), 0.12) 70%, transparent 100%)',
          }}
        />
      </div>

      {/* Continuous Looped Whisper-Thin Vertical Scanline */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-px z-[1] renzu-scanline"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(var(--renzu-red-rgb), 0.25) 35%, rgba(255,255,255,0.22) 50%, rgba(var(--renzu-red-rgb), 0.25) 65%, transparent 100%)',
        }}
      />

      {/* Drifting Masked Architectural Grid */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden"
        style={{
          WebkitMaskImage: 'radial-gradient(circle at 50% 40%, #000 18%, transparent 74%)',
          maskImage: 'radial-gradient(circle at 50% 40%, #000 18%, transparent 74%)',
        }}
        aria-hidden="true"
      >
        <div
          className="absolute -inset-[64px] renzu-animate-grid"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.036) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.036) 1px, transparent 1px)',
            backgroundSize: '64px 64px',
          }}
        />
      </div>

      {/* Interactive Constellation Particle Field */}
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
        <ParticleField variant="launch" />
      </div>

      {/* Desktop Pointer-Following Ambient Spotlight */}
      <AmbientPointerSpotlight intensity={0.14} />

      {/* Primary Breathing Center Aura */}
      <motion.div
        aria-hidden="true"
        animate={{ opacity: [0.68, 1, 0.68], scale: [0.94, 1.08, 0.94] }}
        transition={{ duration: 6.4, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-[56%] w-[min(780px,96vw)] h-[min(780px,96vw)]"
        style={{
          background:
            'radial-gradient(circle, rgba(var(--renzu-red-rgb),0.2) 0%, rgba(var(--renzu-red-rgb),0.05) 38%, transparent 70%)',
        }}
      />

      {/* Secondary Offset Deep Horizon Glow */}
      <motion.div
        aria-hidden="true"
        animate={{ opacity: [0.35, 0.68, 0.35], x: [-28, 28, -28] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none fixed bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 w-[min(920px,110vw)] h-[360px] rounded-full blur-[90px]"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(var(--renzu-red-rgb),0.18) 0%, transparent 70%)',
        }}
      />

      {/* Subtle Breathing Cinematic Corner Brackets */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-5 sm:inset-8 z-[2] hidden sm:block">
        <span className="absolute top-0 left-0 w-5 h-5 border-t border-l border-white/25 renzu-bracket-breathe" />
        <span
          className="absolute top-0 right-0 w-5 h-5 border-t border-r border-white/25 renzu-bracket-breathe"
          style={{ animationDelay: '1.15s' }}
        />
        <span
          className="absolute bottom-0 left-0 w-5 h-5 border-b border-l border-white/25 renzu-bracket-breathe"
          style={{ animationDelay: '2.3s' }}
        />
        <span
          className="absolute bottom-0 right-0 w-5 h-5 border-b border-r border-white/25 renzu-bracket-breathe"
          style={{ animationDelay: '3.45s' }}
        />
      </div>

      {/* Top Bar */}
      <motion.header
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: RENZU_EASE }}
        className="relative z-10 w-full max-w-[1040px] mx-auto px-6 pt-6 flex items-center justify-between gap-4"
      >
        <span className="font-display text-xs font-semibold tracking-[0.22em] text-zinc-400 whitespace-nowrap">
          {logoAlt}
        </span>
        <LanguageSwitcher compact />
      </motion.header>

      {/* Main Launch Stage */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-5 sm:px-6 py-10">
        <section
          className="w-full max-w-[740px] flex flex-col items-center text-center"
          aria-labelledby="renzu-launch-heading"
        >
          {/* Icon-only Logo Mark inside Triple Precision Orbital + Orbiting Nodes + Sonar Frame */}
          <motion.div
            initial={{ opacity: 0, scale: 0.82 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, ease: RENZU_EASE }}
            className="relative w-[172px] h-[172px] sm:w-[188px] sm:h-[188px] flex items-center justify-center mb-8"
          >
            {/* Dual Expanding Sonar Ripples */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-4 rounded-full border border-renzu-accent/45 renzu-animate-sonar"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-4 rounded-full border border-white/20 renzu-animate-sonar-delayed"
            />

            {/* Soft Radial Core Halo */}
            <motion.div
              aria-hidden="true"
              animate={{ opacity: [0.45, 0.9, 0.45], scale: [0.9, 1.08, 0.9] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute inset-8 rounded-full blur-2xl"
              style={{
                background: 'rgba(var(--renzu-red-rgb), 0.26)',
              }}
            />

            {/* Triple Concentric Orbital SVG with Orbiting Satellite Light Nodes */}
            <svg
              className="pointer-events-none absolute inset-0 w-full h-full"
              viewBox="0 0 188 188"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              {/* Outer Clockwise Energy Ring + Orbiting Crimson Node */}
              <g className="origin-center motion-safe:animate-[spin_16s_linear_infinite]">
                <circle cx="94" cy="94" r="88" stroke="rgba(255,255,255,0.09)" strokeWidth="1" />
                <circle
                  cx="94"
                  cy="94"
                  r="88"
                  stroke="var(--renzu-red)"
                  strokeWidth="2"
                  strokeDasharray="72 480"
                  strokeLinecap="round"
                />
                <circle
                  cx="94"
                  cy="94"
                  r="88"
                  stroke="var(--renzu-red-bright)"
                  strokeWidth="1.25"
                  strokeDasharray="18 534"
                  strokeDashoffset="-276"
                  strokeLinecap="round"
                />
                <circle cx="94" cy="6" r="3.4" fill="var(--renzu-red-bright)" />
                <circle cx="94" cy="6" r="7" fill="var(--renzu-red)" fillOpacity="0.26" />
              </g>

              {/* Middle Counter-Rotating Precision Ring + Orbiting Silver Node */}
              <g className="origin-center motion-safe:animate-[spin_10s_linear_infinite_reverse]">
                <circle
                  cx="94"
                  cy="94"
                  r="73"
                  stroke="rgba(255,255,255,0.07)"
                  strokeWidth="1"
                  strokeDasharray="5 9"
                />
                <circle
                  cx="94"
                  cy="94"
                  r="73"
                  stroke="rgba(255,255,255,0.44)"
                  strokeWidth="1.35"
                  strokeDasharray="30 428"
                  strokeLinecap="round"
                />
                <circle cx="167" cy="94" r="2.4" fill="#FFFFFF" fillOpacity="0.88" />
                <circle cx="167" cy="94" r="5.5" fill="#FFFFFF" fillOpacity="0.16" />
              </g>

              {/* Inner Harmonic Ring */}
              <g className="origin-center motion-safe:animate-[spin_22s_linear_infinite]">
                <circle cx="94" cy="94" r="58" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
                <circle
                  cx="94"
                  cy="94"
                  r="58"
                  stroke="var(--renzu-red)"
                  strokeOpacity="0.7"
                  strokeWidth="1.3"
                  strokeDasharray="14 108 14 228"
                  strokeLinecap="round"
                />
              </g>
            </svg>

            {/* Continuously Breathing & Floating Icon-Only Logo Mark */}
            <div className="relative z-10 flex items-center justify-center renzu-logo-breathe">
              <RenzuLogo variant="mark" size="xl" logoUrl={markLogoUrl} text={logoAlt} />
            </div>
          </motion.div>

          {/* Kicker & Continuously Shimmering Display Headline */}
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: RENZU_EASE }}
            className="font-display text-[11px] font-semibold tracking-[0.26em] text-renzu-accent mb-3.5"
          >
            {t.launch.kicker}
          </motion.p>

          <motion.h1
            id="renzu-launch-heading"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.13, ease: RENZU_EASE }}
            className="renzu-headline-shimmer font-display text-[clamp(1.85rem,4.4vw,3.1rem)] font-bold tracking-[-0.03em] leading-[1.12] max-w-2xl mb-4"
          >
            {isLaunched ? t.launch.liveTitle : t.launch.heading}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.18, ease: RENZU_EASE }}
            className="text-[15px] leading-[1.7] text-zinc-400 max-w-[54ch] mb-6"
          >
            {isLaunched ? t.launch.liveLead : t.launch.lead}
          </motion.p>

          {/* Clean Unboxed Launch Date Metadata */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.22, ease: RENZU_EASE }}
            className="flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-400 font-mono tabular-nums mb-8"
          >
            <Calendar className="w-3.5 h-3.5 text-renzu-accent shrink-0" />
            <span>{t.launch.targetLabel}</span>
            <span aria-hidden="true" className="text-zinc-600">
              ·
            </span>
            <span className="text-zinc-200 font-medium">{t.launch.targetDateDisplay}</span>
          </motion.div>

          {/* Animated Countdown Grid OR Launch Live Action */}
          {isLaunched ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, ease: RENZU_EASE }}
              className="mb-10"
            >
              <Link
                to="/"
                className="renzu-sheen-loop group inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-renzu-accent hover:bg-renzu-accent-hover text-white font-display text-sm font-semibold tracking-[0.06em] shadow-[0_0_32px_rgba(var(--renzu-red-rgb),0.45)] hover:shadow-[0_0_46px_rgba(var(--renzu-red-rgb),0.65)] hover:-translate-y-0.5 transition-all whitespace-nowrap"
              >
                <span>{t.launch.enterPlatform}</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1 rtl:rotate-180" />
              </Link>
            </motion.div>
          ) : (
            <div className="w-full max-w-[660px] mb-10 space-y-4">
              <div
                dir="ltr"
                className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4"
                role="timer"
                aria-live="off"
                aria-label="Platform launch countdown"
              >
                <CountdownUnit
                  value={String(countdown.days).padStart(2, '0')}
                  label={t.launch.days}
                  index={0}
                />
                <CountdownUnit
                  value={String(countdown.hours).padStart(2, '0')}
                  label={t.launch.hours}
                  index={1}
                />
                <CountdownUnit
                  value={String(countdown.minutes).padStart(2, '0')}
                  label={t.launch.minutes}
                  index={2}
                />
                <CountdownUnit
                  value={String(countdown.seconds).padStart(2, '0')}
                  label={t.launch.seconds}
                  highlight
                  index={3}
                />
              </div>

              {/* Animated Minute Progress Rail with Continuous Travelling Dual Shimmer */}
              <motion.div
                dir="ltr"
                initial={{ opacity: 0, scaleX: 0.92 }}
                animate={{ opacity: 1, scaleX: 1 }}
                transition={{ duration: 0.55, delay: 0.45, ease: RENZU_EASE }}
                className="relative w-full h-[3px] bg-white/[0.08] overflow-hidden rounded-full"
                aria-hidden="true"
              >
                <motion.div
                  animate={{ scaleX: Math.max(0.03, secondsProgress) }}
                  transition={{ duration: 0.4, ease: RENZU_EASE }}
                  style={{ transformOrigin: '0% 50%' }}
                  className="h-full w-full bg-gradient-to-r from-renzu-accent-dark via-renzu-accent to-renzu-accent-bright shadow-[0_0_16px_rgba(var(--renzu-red-rgb),0.8)]"
                />
                <div className="pointer-events-none absolute inset-y-0 left-0 w-[26%] bg-gradient-to-r from-transparent via-white/65 to-transparent renzu-animate-sweep" />
              </motion.div>
            </div>
          )}

          {/* Social Media Icons & Links with Animated Hairline Sweep */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.48, ease: RENZU_EASE }}
            className="relative w-full max-w-[660px] pt-7 space-y-4"
          >
            {/* Looped Luminous Divider Line */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 inset-x-0 h-px bg-white/[0.08] overflow-hidden"
            >
              <div className="h-full w-[30%] bg-gradient-to-r from-transparent via-renzu-accent-bright to-transparent renzu-divider-sweep" />
            </div>

            <p className="font-display text-xs font-semibold tracking-[0.16em] text-zinc-400">
              {t.launch.followHeading}
            </p>
            <nav
              aria-label="RENZU social media channels"
              className="flex flex-wrap items-center justify-center gap-3"
            >
              {socialLinks.map((social, idx) => (
                <motion.a
                  key={social.id}
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label || social.platform}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.52 + idx * 0.05, ease: RENZU_EASE }}
                  whileHover={{ y: -3, scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  className="renzu-sheen group inline-flex items-center gap-2.5 h-11 px-4 rounded-xl border border-white/[0.1] bg-renzu-surface/85 hover:border-renzu-accent/65 hover:bg-renzu-accent/12 hover:shadow-[0_14px_30px_-12px_rgba(var(--renzu-red-rgb),0.5)] text-zinc-300 hover:text-white transition-colors duration-200 whitespace-nowrap"
                >
                  <SocialPlatformIcon
                    platform={social.platform}
                    className="w-4 h-4 text-renzu-accent-bright group-hover:scale-115 group-hover:-rotate-6 transition-transform duration-200"
                  />
                  <span className="font-display text-xs font-semibold tracking-wide">
                    {social.label || social.platform}
                  </span>
                </motion.a>
              ))}
            </nav>
          </motion.div>
        </section>
      </main>

      {/* Quiet Footer */}
      <motion.footer
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.6 }}
        className="relative z-10 w-full max-w-[1040px] mx-auto px-6 py-6 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-4 text-[12px] text-zinc-500"
      >
        <span>
          {logoAlt} · {t.launch.platformLabel}
        </span>
        <div className="flex items-center gap-4">
          <Link
            to="/early-access"
            className="text-zinc-400 hover:text-renzu-accent-bright transition-colors whitespace-nowrap"
          >
            Early Access
          </Link>
          <span aria-hidden="true" className="text-zinc-700">
            ·
          </span>
          <span>{t.launch.stayConnected}</span>
        </div>
      </motion.footer>
    </div>
  );
};
