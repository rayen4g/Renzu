import React, { useEffect, useRef } from 'react';
import { motion, useScroll, useSpring } from 'motion/react';

export const RENZU_EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Ultra-thin top scroll progress indicator for reading & browsing pages.
 * Animates strictly scaleX (compositor-only, zero layout thrash).
 */
export const ScrollProgressBar: React.FC = () => {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX, transformOrigin: '0% 50%' }}
      className="pointer-events-none fixed top-0 inset-x-0 z-[60] h-[2px] bg-gradient-to-r from-renzu-accent-dark via-renzu-accent to-renzu-accent-bright shadow-[0_0_12px_rgba(var(--renzu-red-rgb),0.75)]"
    />
  );
};

/**
 * Smooth desktop pointer-following ambient glow for full-viewport stages
 * (Launch & Maintenance). Uses requestAnimationFrame + transform only.
 */
export const AmbientPointerSpotlight: React.FC<{ intensity?: number }> = ({ intensity = 0.14 }) => {
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (window.matchMedia('(pointer: coarse)').matches) return;

    const el = glowRef.current;
    if (!el) return;

    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.42;
    let currentX = targetX;
    let currentY = targetY;
    let rafId = 0;

    const onMove = (e: MouseEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;
      el.style.transform = `translate3d(${currentX - 240}px, ${currentY - 240}px, 0)`;
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={glowRef}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-0 w-[480px] h-[480px] rounded-full will-change-transform hidden md:block"
      style={{
        transform: 'translate3d(calc(50vw - 240px), calc(42vh - 240px), 0)',
        background: `radial-gradient(circle, rgba(var(--renzu-red-rgb), ${intensity}) 0%, rgba(var(--renzu-red-rgb), ${(intensity * 0.25).toFixed(3)}) 42%, transparent 72%)`,
      }}
    />
  );
};

/**
 * Animated top horizon hairline with a travelling crimson light pulse.
 */
export const AnimatedHorizonBeam: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none fixed top-0 inset-x-0 z-20 h-[2px] overflow-hidden"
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
);

/**
 * Page-level entrance wrapper for crisp route transitions.
 */
export const PageEntrance: React.FC<{ children: React.ReactNode; routeKey: string }> = ({
  children,
  routeKey,
}) => (
  <motion.div
    key={routeKey}
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.34, ease: RENZU_EASE }}
  >
    {children}
  </motion.div>
);
