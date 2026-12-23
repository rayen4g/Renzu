import { useState } from 'react';
import { Layers } from 'lucide-react';
import { isSafeHref } from '../lib/api';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  priority?: boolean;
}

export function SafeImage({ src, alt, className = '', fallbackLabel, priority = false }: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const validSrc = src && isSafeHref(src) ? src : '';

  if (!validSrc || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`relative overflow-hidden bg-renzu-surface flex flex-col items-center justify-center p-6 text-center select-none ${className}`}
      >
        <div
          className="absolute inset-0 opacity-60"
          style={{
            background:
              'radial-gradient(circle at 30% 20%, rgba(var(--renzu-red-rgb),0.16), transparent 55%), linear-gradient(135deg, var(--renzu-surface) 0%, var(--renzu-bg) 100%)',
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
        <div className="relative z-10 flex flex-col items-center gap-2.5">
          <div className="w-10 h-10 rounded-lg border border-white/10 bg-black/50 flex items-center justify-center text-renzu-accent">
            <Layers className="w-5 h-5" />
          </div>
          <span className="text-xs font-medium text-zinc-400 max-w-[180px] line-clamp-2">
            {fallbackLabel || alt}
          </span>
        </div>
      </div>
    );
  }

  return (
    <img
      src={validSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={priority ? 'eager' : 'lazy'}
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
