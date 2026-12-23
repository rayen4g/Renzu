import { Globe } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { SUPPORTED_LANGUAGES } from '../lib/i18n';

interface LanguageSwitcherProps {
  compact?: boolean;
  className?: string;
}

export function LanguageSwitcher({ compact = false, className = '' }: LanguageSwitcherProps) {
  const { language, setLanguage, t } = useLanguage();

  return (
    <div
      role="group"
      aria-label={t.nav.language}
      dir="ltr"
      className={`inline-flex items-center rounded-lg border border-white/10 bg-white/[0.03] p-0.5 shrink-0 ${className}`}
    >
      {!compact && (
        <span
          aria-hidden="true"
          className="hidden xl:inline-flex items-center justify-center px-2 text-zinc-500"
        >
          <Globe className="w-3.5 h-3.5" />
        </span>
      )}
      {SUPPORTED_LANGUAGES.map((opt) => {
        const active = language === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => setLanguage(opt.code)}
            aria-pressed={active}
            title={opt.nativeLabel}
            className={`px-2.5 py-1.5 rounded-md text-[11px] font-display font-semibold tracking-[0.08em] transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'bg-renzu-accent text-white shadow-[0_0_16px_rgba(var(--renzu-red-rgb),0.45)]'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            {opt.code === 'ar' ? 'عربي' : opt.shortLabel}
          </button>
        );
      })}
    </div>
  );
}
