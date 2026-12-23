import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { RefreshCw, ArrowLeft } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import { RenzuLogo } from '../components/RenzuLogo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ParticleField } from '../components/ParticleField';
import {
  AmbientPointerSpotlight,
  AnimatedHorizonBeam,
  RENZU_EASE,
} from '../components/MotionPrimitives';
import { isSafeHref } from '../lib/api';

const CALIBRATION_BARS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export const MaintenancePage: React.FC = () => {
  const { data } = usePlatform();
  const { t } = useLanguage();
  const [refreshing, setRefreshing] = useState(false);

  const markLogoUrl = data?.settings?.faviconUrl;
  const logoAlt = data?.settings?.logoText || 'RENZU';
  const socialLinks = (data?.socialLinks ?? []).filter(
    (item) => item.visible && item.url && isSafeHref(item.url)
  );

  const handleRefresh = () => {
    setRefreshing(true);
    window.setTimeout(() => {
      window.location.reload();
    }, 260);
  };

  return (
    <div className="relative min-h-[100dvh] bg-renzu-bg text-renzu-text flex flex-col justify-between overflow-x-hidden selection:bg-renzu-accent selection:text-white">
      {/* Animated Top Horizon Beam */}
      <AnimatedHorizonBeam />

      {/* Continuous Looped Volumetric Diagonal Light Beams */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div
          className="absolute -top-1/3 left-[14%] w-[32vw] min-w-[240px] h-[145vh] blur-[88px] renzu-beam-a"
          style={{
            background:
              'linear-gradient(180deg, transparent 0%, rgba(var(--renzu-red-rgb), 0.13) 45%, rgba(var(--renzu-red-rgb), 0.04) 75%, transparent 100%)',
          }}
        />
        <div
          className="absolute -top-1/3 right-[12%] w-[28vw] min-w-[220px] h-[145vh] blur-[96px] renzu-beam-b"
          style={{
            background:
              'linear-gradient(180deg, transparent 0%, rgba(255, 255, 255, 0.055) 40%, rgba(var(--renzu-red-rgb), 0.11) 70%, transparent 100%)',
          }}
        />
      </div>

      {/* Continuous Looped Whisper-Thin Vertical Scanline */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-px z-[1] renzu-scanline"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(var(--renzu-red-rgb), 0.28) 35%, rgba(255,255,255,0.22) 50%, rgba(var(--renzu-red-rgb), 0.28) 65%, transparent 100%)',
        }}
      />

      {/* Drifting Masked Architectural Grid */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden"
        style={{
          WebkitMaskImage: 'radial-gradient(circle at 50% 42%, #000 18%, transparent 74%)',
          maskImage: 'radial-gradient(circle at 50% 42%, #000 18%, transparent 74%)',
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

      {/* Subtle Rising Constellation Particles */}
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
        <ParticleField variant="maintenance" />
      </div>

      {/* Desktop Pointer-Following Ambient Spotlight */}
      <AmbientPointerSpotlight intensity={0.12} />

      {/* Breathing Centered Ambient Aura */}
      <motion.div
        aria-hidden="true"
        animate={{ opacity: [0.65, 1, 0.65], scale: [0.94, 1.07, 0.94] }}
        transition={{ duration: 6.2, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-[58%] w-[min(720px,94vw)] h-[min(720px,94vw)]"
        style={{
          background:
            'radial-gradient(circle, rgba(var(--renzu-red-rgb),0.18) 0%, rgba(var(--renzu-red-rgb),0.04) 38%, transparent 70%)',
        }}
      />

      {/* Secondary Bottom Horizon Aura */}
      <motion.div
        aria-hidden="true"
        animate={{ opacity: [0.28, 0.58, 0.28], x: [24, -24, 24] }}
        transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none fixed bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 w-[min(860px,108vw)] h-[320px] rounded-full blur-[90px]"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(var(--renzu-red-rgb),0.16) 0%, transparent 70%)',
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

      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: RENZU_EASE }}
        className="relative z-10 w-full max-w-[960px] mx-auto px-6 pt-6 flex items-center justify-between gap-4"
      >
        <span className="font-display text-xs font-semibold tracking-[0.22em] text-zinc-500 whitespace-nowrap">
          {logoAlt}
        </span>
        <LanguageSwitcher compact />
      </motion.header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-6 pt-6 pb-8">
        <section
          className="w-full max-w-[580px] flex flex-col items-center text-center"
          aria-labelledby="renzu-maintenance-heading"
        >
          {/* Calibration Orbital Emblem with Sonar Ripples, Radar Sweep & Orbiting Satellite Nodes */}
          <motion.div
            initial={{ opacity: 0, scale: 0.82 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, ease: RENZU_EASE }}
            className="relative w-[178px] h-[178px] sm:w-[188px] sm:h-[188px] flex items-center justify-center mb-9"
          >
            {/* Expanding Sonar Ripples */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-4 rounded-full border border-renzu-accent/40 renzu-animate-sonar"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-4 rounded-full border border-white/18 renzu-animate-sonar-delayed"
            />

            {/* Soft Conical Calibration Radar Sweep */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[18px] rounded-full opacity-60 renzu-animate-radar"
              style={{
                background:
                  'conic-gradient(from 0deg, rgba(var(--renzu-red-rgb), 0.28) 0deg, rgba(var(--renzu-red-rgb), 0.05) 55deg, transparent 90deg, transparent 360deg)',
                WebkitMaskImage:
                  'radial-gradient(circle, transparent 40%, #000 42%, #000 98%, transparent 100%)',
                maskImage:
                  'radial-gradient(circle, transparent 40%, #000 42%, #000 98%, transparent 100%)',
              }}
            />

            {/* Core Ambient Glow */}
            <motion.div
              aria-hidden="true"
              animate={{ opacity: [0.42, 0.88, 0.42], scale: [0.9, 1.08, 0.9] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute inset-9 rounded-full blur-2xl"
              style={{ background: 'rgba(var(--renzu-red-rgb), 0.25)' }}
            />

            <svg
              className="pointer-events-none absolute inset-0 w-full h-full"
              viewBox="0 0 188 188"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              {/* Outer Clockwise Arc + Orbiting Crimson Node */}
              <g className="origin-center motion-safe:animate-[spin_15s_linear_infinite]">
                <circle cx="94" cy="94" r="88" stroke="rgba(255,255,255,0.09)" strokeWidth="1" />
                <circle
                  cx="94"
                  cy="94"
                  r="88"
                  stroke="var(--renzu-red)"
                  strokeWidth="1.9"
                  strokeDasharray="66 486"
                  strokeLinecap="round"
                />
                <circle
                  cx="94"
                  cy="94"
                  r="88"
                  stroke="var(--renzu-red-bright)"
                  strokeWidth="1.25"
                  strokeDasharray="16 536"
                  strokeDashoffset="-274"
                  strokeLinecap="round"
                />
                <circle cx="94" cy="6" r="3.4" fill="var(--renzu-red-bright)" />
                <circle cx="94" cy="6" r="7" fill="var(--renzu-red)" fillOpacity="0.26" />
              </g>

              {/* Middle Counter-Rotating Calibration Ring + Orbiting Silver Node */}
              <g className="origin-center motion-safe:animate-[spin_9.5s_linear_infinite_reverse]">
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
                  stroke="rgba(255,255,255,0.42)"
                  strokeWidth="1.35"
                  strokeDasharray="30 428"
                  strokeLinecap="round"
                />
                <circle cx="21" cy="94" r="2.4" fill="#FFFFFF" fillOpacity="0.88" />
                <circle cx="21" cy="94" r="5.5" fill="#FFFFFF" fillOpacity="0.16" />
              </g>

              {/* Inner Precision Segmented Ring */}
              <g className="origin-center motion-safe:animate-[spin_20s_linear_infinite]">
                <circle cx="94" cy="94" r="58" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
                <circle
                  cx="94"
                  cy="94"
                  r="58"
                  stroke="var(--renzu-red)"
                  strokeOpacity="0.65"
                  strokeWidth="1.25"
                  strokeDasharray="12 104 12 236"
                  strokeLinecap="round"
                />
              </g>
            </svg>

            {/* Continuously Breathing & Floating Icon-Only RENZU PNG Logo Mark */}
            <div className="relative z-10 flex items-center justify-center renzu-logo-breathe">
              <RenzuLogo variant="mark" size="xl" logoUrl={markLogoUrl} text={logoAlt} />
            </div>
          </motion.div>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: RENZU_EASE }}
            className="font-display text-[11px] font-semibold uppercase tracking-[0.26em] text-renzu-accent mb-3.5"
          >
            {t.maintenance.kicker}
          </motion.p>

          <motion.h1
            id="renzu-maintenance-heading"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.14, ease: RENZU_EASE }}
            className="renzu-headline-shimmer font-display text-[clamp(1.85rem,4.6vw,2.85rem)] font-semibold tracking-[-0.03em] leading-[1.12] mb-4"
          >
            {t.maintenance.heading}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.2, ease: RENZU_EASE }}
            className="text-[15px] leading-[1.7] text-[#9898A2] max-w-[48ch] mb-8"
          >
            {t.maintenance.lead}
          </motion.p>

          {/* Dual-Layer Sweeping Energy Progress Bar + Looped Harmonic Calibration Wave */}
          <motion.div
            initial={{ opacity: 0, scaleX: 0.85 }}
            animate={{ opacity: 1, scaleX: 1 }}
            transition={{ duration: 0.55, delay: 0.26, ease: RENZU_EASE }}
            className="flex flex-col items-center gap-4 mb-9"
            aria-hidden="true"
          >
            <div dir="ltr" className="relative w-[min(350px,84vw)] h-[3px] rounded-full bg-white/[0.08] overflow-hidden">
              <div className="absolute inset-y-0 left-0 w-[44%] bg-gradient-to-r from-transparent via-renzu-accent to-renzu-accent-bright shadow-[0_0_16px_rgba(var(--renzu-red-rgb),0.85)] renzu-animate-sweep motion-reduce:w-full motion-reduce:opacity-70" />
              <div className="absolute inset-y-0 left-0 w-[26%] bg-gradient-to-r from-transparent via-white/75 to-transparent renzu-animate-sweep-secondary motion-reduce:hidden" />
            </div>

            {/* Minimalist Looped Harmonic Calibration Wave Bars */}
            <div className="flex items-end justify-center gap-1.5 h-4">
              {CALIBRATION_BARS.map((idx) => (
                <span
                  key={idx}
                  className="w-[3px] h-full rounded-full bg-gradient-to-t from-renzu-accent-dark via-renzu-accent to-renzu-accent-bright renzu-wave-bar"
                  style={{ animationDelay: `${idx * 0.12}s` }}
                />
              ))}
            </div>
          </motion.div>

          {/* Tactile Action Buttons with Periodic Automatic Sheen Loop */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.32, ease: RENZU_EASE }}
            className="flex flex-wrap items-center justify-center gap-3"
          >
            <motion.button
              type="button"
              onClick={handleRefresh}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.97 }}
              className="renzu-sheen-loop group inline-flex items-center justify-center gap-2 whitespace-nowrap px-6 py-3 rounded-lg bg-renzu-accent hover:bg-renzu-accent-hover text-white font-display text-[13px] font-semibold tracking-[0.04em] border border-renzu-accent/60 shadow-[0_10px_28px_-12px_rgba(var(--renzu-red-rgb),0.65)] transition-all duration-200 hover:shadow-[0_12px_34px_-10px_rgba(var(--renzu-red-rgb),0.88)] cursor-pointer"
            >
              <RefreshCw
                className={`w-4 h-4 shrink-0 transition-transform duration-500 ${
                  refreshing ? 'animate-spin' : 'group-hover:rotate-180'
                }`}
              />
              <span>{t.maintenance.refreshStatus}</span>
            </motion.button>

            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
              <Link
                to="/"
                className="group inline-flex items-center justify-center gap-2 whitespace-nowrap px-5 py-3 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] text-[#C8C8D0] hover:text-white font-display text-[13px] font-medium tracking-[0.02em] border border-white/10 hover:border-white/25 transition-all duration-200"
              >
                <ArrowLeft className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:-translate-x-1 rtl:rotate-180 rtl:group-hover:translate-x-1" />
                <span>{t.maintenance.returnHome}</span>
              </Link>
            </motion.div>
          </motion.div>
        </section>
      </main>

      <motion.footer
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.55, delay: 0.42 }}
        className="relative z-10 w-full max-w-[960px] mx-auto px-6 py-6 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-4 text-[12px] text-[#666670]"
      >
        <span>
          {logoAlt} · {t.maintenance.platformLabel}
        </span>

        {socialLinks.length > 0 ? (
          <nav aria-label="RENZU social channels" className="flex flex-wrap items-center gap-5">
            {socialLinks.map((social) => (
              <a
                key={social.id}
                href={social.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#9898A2] hover:text-white transition-colors"
              >
                {social.label || social.platform}
              </a>
            ))}
          </nav>
        ) : (
          <span>{t.maintenance.patience}</span>
        )}
      </motion.footer>
    </div>
  );
};
