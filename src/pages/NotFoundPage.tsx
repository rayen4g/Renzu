import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export function NotFoundPage() {
  const { t } = useLanguage();

  return (
    <div className="min-h-[80vh] pt-28 pb-20 px-6 flex flex-col items-center justify-center text-center">
      <p className="font-mono text-sm tracking-[0.22em] text-renzu-accent mb-3">404</p>
      <h1 className="text-4xl sm:text-6xl font-display font-extrabold text-white tracking-tight">
        {t.pages.notFoundTitle}
      </h1>
      <p className="mt-4 text-sm sm:text-base text-zinc-400 max-w-md">
        {t.pages.notFoundText}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-renzu-accent hover:bg-renzu-accent-hover text-white text-xs font-display font-bold tracking-[0.12em] transition-colors"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
          <span>{t.pages.returnHome}</span>
        </Link>
        <Link
          to="/gaming"
          className="px-5 py-3 rounded-lg border border-white/12 hover:border-renzu-accent/50 text-xs font-display font-semibold tracking-[0.12em] text-zinc-200 transition-colors"
        >
          {t.nav.gaming}
        </Link>
        <Link
          to="/ai-prompts"
          className="px-5 py-3 rounded-lg border border-white/12 hover:border-renzu-accent/50 text-xs font-display font-semibold tracking-[0.12em] text-zinc-200 transition-colors"
        >
          {t.nav.aiPrompts}
        </Link>
      </div>
    </div>
  );
}
