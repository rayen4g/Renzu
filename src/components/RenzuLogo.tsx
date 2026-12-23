import { useEffect, useState } from 'react';
import { isSafeHref } from '../lib/api';

const DEFAULT_FULL_LOGO_PNG = '/src/assets/images/renzu-logo-full.png';
const DEFAULT_MARK_LOGO_PNG = '/src/assets/images/renzu-logo-mark.png';

interface RenzuLogoProps {
  text?: string;
  logoUrl?: string | null;
  variant?: 'full' | 'mark';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const FULL_SIZE_MAP: Record<NonNullable<RenzuLogoProps['size']>, string> = {
  sm: 'h-7 sm:h-8 max-w-[148px]',
  md: 'h-8 sm:h-9 max-w-[176px]',
  lg: 'h-10 sm:h-11 max-w-[220px]',
  xl: 'h-12 sm:h-14 max-w-[268px]',
};

const MARK_SIZE_MAP: Record<NonNullable<RenzuLogoProps['size']>, string> = {
  sm: 'h-8 w-8 max-w-[36px]',
  md: 'h-10 w-10 max-w-[44px]',
  lg: 'h-14 w-14 max-w-[60px]',
  xl: 'h-20 w-20 sm:h-24 sm:w-24 max-w-[104px]',
};

export function RenzuLogo({
  text = 'RENZU',
  logoUrl,
  variant = 'full',
  size = 'md',
  className = '',
}: RenzuLogoProps) {
  const [customImgFailed, setCustomImgFailed] = useState(false);

  useEffect(() => {
    setCustomImgFailed(false);
  }, [logoUrl]);

  const fallbackPng = variant === 'mark' ? DEFAULT_MARK_LOGO_PNG : DEFAULT_FULL_LOGO_PNG;
  const useCustom = Boolean(logoUrl && isSafeHref(logoUrl) && !customImgFailed);
  const resolvedSrc = useCustom && logoUrl ? logoUrl : fallbackPng;
  const sizeClass = variant === 'mark' ? MARK_SIZE_MAP[size] : FULL_SIZE_MAP[size];

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
      aria-label={text}
    >
      <img
        src={resolvedSrc}
        alt={text}
        referrerPolicy="no-referrer"
        onError={() => {
          if (useCustom) setCustomImgFailed(true);
        }}
        className={`${sizeClass} w-auto object-contain block drop-shadow-[0_0_16px_rgba(var(--renzu-red-rgb),0.22)]`}
      />
    </span>
  );
}
