import { useEffect, useRef } from 'react';

interface ParticleFieldProps {
  variant?: 'hero' | 'launch' | 'maintenance';
  className?: string;
}

export function ParticleField({ variant = 'hero', className = '' }: ParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = canvas.offsetWidth || window.innerWidth);
    let height = (canvas.height = canvas.offsetHeight || window.innerHeight);

    const isMobile = width < 768;
    const count =
      variant === 'launch'
        ? isMobile
          ? 28
          : 58
        : variant === 'maintenance'
          ? isMobile
            ? 24
            : 46
          : isMobile
            ? 22
            : 44;

    const showLinks = variant === 'launch' || variant === 'maintenance';
    const linkDist = variant === 'launch' ? 128 : 112;

    const particles = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * (variant === 'launch' ? 2.1 : 1.7) + 0.55,
      vx: (Math.random() - 0.5) * (variant === 'launch' ? 0.34 : 0.24),
      vy: -(Math.random() * (variant === 'launch' ? 0.36 : 0.28) + 0.08),
      isRed: Math.random() > (variant === 'launch' ? 0.42 : 0.52),
      alpha: Math.random() * 0.48 + 0.18,
      pulsePhase: Math.random() * Math.PI * 2,
      pulseSpeed: 0.012 + Math.random() * 0.018,
    }));

    const pointer = { x: -9999, y: -9999, active: false };

    const onPointerMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.offsetWidth || window.innerWidth;
      height = canvas.height = canvas.offsetHeight || window.innerHeight;
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('mousemove', onPointerMove, { passive: true });
    window.addEventListener('mouseleave', onPointerLeave);

    let cachedAccentRgb =
      getComputedStyle(document.documentElement).getPropertyValue('--renzu-red-rgb').trim() ||
      '255, 32, 32';
    let frameCount = 0;

    const render = () => {
      frameCount++;
      if (frameCount % 90 === 0) {
        cachedAccentRgb =
          getComputedStyle(document.documentElement).getPropertyValue('--renzu-red-rgb').trim() ||
          '255, 32, 32';
      }

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.pulsePhase += p.pulseSpeed;

        // Subtle pointer magnetic drift
        if (pointer.active) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq > 16 && distSq < 22500) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / 150) * 0.18;
            p.x += (dx / dist) * force;
            p.y += (dy / dist) * force;
          }
        }

        p.x += p.vx;
        p.y += p.vy;

        if (p.y < -12) {
          p.y = height + 12;
          p.x = Math.random() * width;
        }
        if (p.x < -12) p.x = width + 12;
        if (p.x > width + 12) p.x = -12;

        // Soft constellation edges between nearby particles on launch & maintenance stages
        if (showLinks) {
          for (let j = i + 1; j < particles.length; j++) {
            const q = particles[j];
            const dx = p.x - q.x;
            const dy = p.y - q.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < linkDist * linkDist) {
              const ratio = 1 - Math.sqrt(d2) / linkDist;
              const useAccent = p.isRed || q.isRed;
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(q.x, q.y);
              ctx.strokeStyle = useAccent
                ? `rgba(${cachedAccentRgb}, ${(ratio * 0.16).toFixed(3)})`
                : `rgba(255, 255, 255, ${(ratio * 0.08).toFixed(3)})`;
              ctx.lineWidth = 0.75;
              ctx.stroke();
            }
          }
        }

        const twinkle = 0.72 + Math.sin(p.pulsePhase) * 0.28;
        const finalAlpha = Math.min(0.88, p.alpha * twinkle);

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.isRed
          ? `rgba(${cachedAccentRgb}, ${finalAlpha.toFixed(3)})`
          : `rgba(255, 255, 255, ${(finalAlpha * 0.48).toFixed(3)})`;
        ctx.fill();
      }

      animId = window.requestAnimationFrame(render);
    };

    animId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('mouseleave', onPointerLeave);
    };
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 w-full h-full ${
        variant === 'launch' ? 'opacity-90' : 'opacity-80'
      } ${className}`}
    />
  );
}
