import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { usePlatform } from '../context/PlatformContext';
import { RenzuLogo } from './RenzuLogo';
import { ParticleField } from './ParticleField';
import { RENZU_EASE } from './MotionPrimitives';

const DURATION_MS = 1950;
const COMPLETE_HOLD_MS = 420;
const MAX_WAIT_MS = 3400;

const WELCOME_WORDS = [
  { text: 'SAY', accent: false },
  { text: 'WELCOME', accent: false },
  { text: 'TO', accent: false },
  { text: 'RENZU', accent: true },
];

export function Preloader() {
  const { data, loading } = usePlatform();
  const [visible, setVisible] = useState(true);
  const [progress, setProgress] = useState(0);
  const [completed, setCompleted] = useState(false);

  const loadingRef = useRef(loading);
  loadingRef.current = loading;

  const startRef = useRef<number>(typeof performance !== 'undefined' ? performance.now() : Date.now());
  const dismissedRef = useRef(false);

  useEffect(() => {
    if (!visible) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setProgress(100);
      setCompleted(true);
      const timer = window.setTimeout(() => setVisible(false), 380);
      return () => window.clearTimeout(timer);
    }

    let rafId = 0;
    let holdTimer: number | undefined;

    const finish = () => {
      if (dismissedRef.current) return;
      dismissedRef.current = true;
      setProgress(100);
      setCompleted(true);
      holdTimer = window.setTimeout(() => {
        setVisible(false);
      }, COMPLETE_HOLD_MS);
    };

    const tick = (now: number) => {
      if (dismissedRef.current) return;

      const elapsed = Math.max(0, now - startRef.current);
      const t = Math.min(1, elapsed / DURATION_MS);
      // Smooth cubic ease-out-in curve that visibly counts smoothly from 0 -> 100
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

      const stillLoading = loadingRef.current && elapsed < MAX_WAIT_MS;
      const target = stillLoading
        ? Math.min(92, Math.round(eased * 94))
        : Math.min(100, Math.round(eased * 100));

      setProgress((prev) => (target > prev ? target : prev));

      if (!stillLoading && t >= 1) {
        finish();
        return;
      }

      if (elapsed >= MAX_WAIT_MS) {
        finish();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (holdTimer) window.clearTimeout(holdTimer);
    };
  }, [visible]);

  const markLogoUrl = data?.settings?.faviconUrl;
  const logoAlt = data?.settings?.logoText || 'RENZU';

  // Precision SVG progress ring math (r = 88 -> circumference ≈ 552.92)
  const radius = 88;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress / 100);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="renzu-global-preloader"
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            scale: 1.03,
            filter: 'blur(6px)',
            transition: { duration: 0.55, ease: RENZU_EASE },
          }}
          dir="ltr"
          className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-renzu-bg text-renzu-text overflow-hidden select-none"
          role="status"
          aria-live="polite"
          aria-label={`SAY WELCOME TO RENZU — ${progress}%`}
        >
          {/* Top & Bottom Sweeping Horizon Beams */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 inset-x-0 h-[2px] overflow-hidden"
          >
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(var(--renzu-red-rgb), 0.35) 50%, transparent 100%)',
              }}
            />
            <div className="absolute inset-y-0 left-0 w-[34%] bg-gradient-to-r from-transparent via-renzu-accent-bright to-transparent renzu-animate-horizon" />
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 inset-x-0 h-px"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(var(--renzu-red-rgb), 0.45) 50%, transparent 100%)',
            }}
          />

          {/* Drifting Architectural Grid Backdrop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden opacity-60"
            style={{
              WebkitMaskImage: 'radial-gradient(circle at center, #000 12%, transparent 70%)',
              maskImage: 'radial-gradient(circle at center, #000 12%, transparent 70%)',
            }}
          >
            <div
              className="absolute -inset-[64px] renzu-animate-grid"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)',
                backgroundSize: '64px 64px',
              }}
            />
          </div>

          {/* Interactive Constellation Particles */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            <ParticleField variant="launch" />
          </div>

          {/* Breathing Central Crimson Aura */}
          <motion.div
            aria-hidden="true"
            animate={{
              opacity: completed ? 0.95 : [0.42, 0.78, 0.42],
              scale: completed ? 1.18 : [0.92, 1.06, 0.92],
            }}
            transition={
              completed
                ? { duration: 0.4, ease: RENZU_EASE }
                : { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }
            }
            style={{
              background:
                'radial-gradient(circle, rgba(var(--renzu-red-rgb),0.24) 0%, rgba(var(--renzu-secondary-rgb),0.08) 40%, transparent 70%)',
            }}
            className="pointer-events-none absolute w-[32rem] h-[32rem] rounded-full blur-3xl"
          />

          {/* Center Stage */}
          <div className="relative z-10 flex flex-col items-center px-6 text-center">
            {/* Orbital Progress Ring + Sonar Ripples + Icon-Only Logo Mark */}
            <motion.div
              initial={{ opacity: 0, scale: 0.82 }}
              animate={{
                opacity: 1,
                scale: completed ? 1.05 : 1,
              }}
              transition={{ duration: 0.65, ease: RENZU_EASE }}
              className="relative flex items-center justify-center w-48 h-48 sm:w-56 sm:h-56 mb-9"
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

              {/* Completion Energy Burst Ring */}
              {completed && (
                <motion.div
                  aria-hidden="true"
                  initial={{ scale: 0.86, opacity: 0.9 }}
                  animate={{ scale: 1.48, opacity: 0 }}
                  transition={{ duration: 0.55, ease: RENZU_EASE }}
                  className="pointer-events-none absolute inset-3 rounded-full border-2 border-renzu-accent-bright"
                />
              )}

              {/* Outer Counter-Rotating Dashed Technical Orbit */}
              <svg
                viewBox="0 0 212 212"
                fill="none"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full"
              >
                <g className="origin-center motion-safe:animate-[spin_14s_linear_infinite]">
                  <circle
                    cx="106"
                    cy="106"
                    r="102"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="1"
                    strokeDasharray="4 10"
                  />
                  <circle
                    cx="106"
                    cy="106"
                    r="102"
                    stroke="rgba(255,255,255,0.42)"
                    strokeWidth="1.25"
                    strokeDasharray="34 606"
                    strokeLinecap="round"
                  />
                </g>

                {/* Live 0% -> 100% Circular Progress Track */}
                <circle
                  cx="106"
                  cy="106"
                  r={radius}
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="2"
                />
                <circle
                  cx="106"
                  cy="106"
                  r={radius}
                  stroke="var(--renzu-red)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  transform="rotate(-90 106 106)"
                  style={{
                    filter: 'drop-shadow(0 0 8px rgba(var(--renzu-red-rgb), 0.85))',
                    transition: 'stroke-dashoffset 90ms linear',
                  }}
                />

                {/* Inner Counter-Rotating Precision Arc */}
                <g className="origin-center motion-safe:animate-[spin_9s_linear_infinite_reverse]">
                  <circle
                    cx="106"
                    cy="106"
                    r="72"
                    stroke="rgba(255,255,255,0.06)"
                    strokeWidth="1"
                  />
                  <circle
                    cx="106"
                    cy="106"
                    r="72"
                    stroke="var(--renzu-red-bright)"
                    strokeOpacity="0.65"
                    strokeWidth="1.4"
                    strokeDasharray="24 428"
                    strokeLinecap="round"
                  />
                </g>
              </svg>

              {/* Icon-Only RENZU PNG Logo Mark */}
              <div className="relative z-10 flex items-center justify-center p-4 renzu-animate-float drop-shadow-[0_0_28px_rgba(var(--renzu-red-rgb),0.4)]">
                <RenzuLogo variant="mark" size="xl" logoUrl={markLogoUrl} text={logoAlt} />
              </div>
            </motion.div>

            {/* Choreographed Welcome Headline: "SAY WELCOME TO RENZU" */}
            <div className="flex flex-wrap items-center justify-center gap-x-2.5 sm:gap-x-3.5 gap-y-1 mb-7">
              {WELCOME_WORDS.map((word, idx) => (
                <motion.span
                  key={word.text}
                  initial={{ opacity: 0, y: 18, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  transition={{
                    duration: 0.55,
                    delay: 0.14 + idx * 0.09,
                    ease: RENZU_EASE,
                  }}
                  data-preserve-tracking="true"
                  className={`font-display text-lg sm:text-2xl md:text-[1.75rem] font-extrabold tracking-[0.22em] leading-none ${
                    word.accent
                      ? 'text-renzu-accent-bright drop-shadow-[0_0_20px_rgba(var(--renzu-red-rgb),0.55)]'
                      : 'text-renzu-text'
                  }`}
                >
                  {word.text}
                </motion.span>
              ))}
            </div>

            {/* Precision 0% -> 100% Progress Bar & Large Tabular Percentage */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.35, ease: RENZU_EASE }}
              className="flex flex-col items-center gap-3.5 w-[min(320px,82vw)]"
            >
              <div className="relative w-full h-[3px] bg-white/[0.1] overflow-hidden rounded-full">
                <div
                  style={{
                    transform: `scaleX(${Math.max(0.01, progress / 100)})`,
                    transformOrigin: '0% 50%',
                    transition: 'transform 80ms linear',
                  }}
                  className="h-full w-full bg-gradient-to-r from-renzu-accent-dark via-renzu-accent to-renzu-accent-bright shadow-[0_0_18px_rgba(var(--renzu-red-rgb),0.9)]"
                />
                <div className="pointer-events-none absolute inset-y-0 left-0 w-[28%] bg-gradient-to-r from-transparent via-white/70 to-transparent renzu-animate-sweep" />
              </div>

              <div className="flex items-baseline gap-1 font-mono tabular-nums">
                <span className="text-2xl sm:text-3xl font-bold tracking-tight text-renzu-text">
                  {progress}
                </span>
                <span className="text-xs sm:text-sm font-semibold text-renzu-accent-bright">
                  %
                </span>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
