import { useState } from 'react';
import { Globe } from 'lucide-react';
import { parseTranslations } from '../../lib/i18n';

export type EditableTranslationLang = 'ar' | 'fr';

export interface TranslationFieldDef {
  key: string;
  label: string;
  type?: 'text' | 'textarea' | 'lines';
  rows?: number;
  placeholder?: string;
  mono?: boolean;
}

const INPUT_CLS =
  'w-full rounded-lg border border-white/12 bg-[#050505] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#FF2020] focus:outline-none';
const LABEL_CLS = 'block text-xs font-medium text-zinc-300 mb-1.5';

export function getTranslationField(
  translationsJson: string | undefined,
  lang: EditableTranslationLang,
  key: string
): string {
  const parsed = parseTranslations(translationsJson);
  const val = parsed[lang]?.[key];
  if (Array.isArray(val)) return val.join('\n');
  return typeof val === 'string' ? val : '';
}

export function setTranslationField(
  translationsJson: string | undefined,
  lang: EditableTranslationLang,
  key: string,
  value: string,
  asLines = false
): string {
  const parsed = parseTranslations(translationsJson);
  const nextLang = { ...(parsed[lang] || {}) };
  if (asLines) {
    const lines = value
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length > 0) {
      nextLang[key] = lines;
    } else {
      delete nextLang[key];
    }
  } else if (value.trim().length > 0) {
    nextLang[key] = value;
  } else {
    delete nextLang[key];
  }
  return JSON.stringify({
    ar: lang === 'ar' ? nextLang : parsed.ar,
    fr: lang === 'fr' ? nextLang : parsed.fr,
  });
}

export function getTranslationConfig(
  translationsJson: string | undefined,
  lang: EditableTranslationLang
): Record<string, any> {
  const parsed = parseTranslations(translationsJson);
  const cfg = parsed[lang]?.config;
  return cfg && typeof cfg === 'object' ? cfg : {};
}

export function patchTranslationConfig(
  translationsJson: string | undefined,
  lang: EditableTranslationLang,
  patch: Record<string, any>
): string {
  const parsed = parseTranslations(translationsJson);
  const currLang = { ...(parsed[lang] || {}) };
  const currCfg = currLang.config && typeof currLang.config === 'object' ? currLang.config : {};
  currLang.config = { ...currCfg, ...patch };
  return JSON.stringify({
    ar: lang === 'ar' ? currLang : parsed.ar,
    fr: lang === 'fr' ? currLang : parsed.fr,
  });
}

export function TranslationFieldsPanel({
  translationsJson,
  onChange,
  fields,
  title = 'Arabic (AR) & French (FR) Translations',
}: {
  translationsJson?: string;
  onChange: (nextJson: string) => void;
  fields: TranslationFieldDef[];
  title?: string;
}) {
  const [activeLang, setActiveLang] = useState<EditableTranslationLang>('ar');
  const parsed = parseTranslations(translationsJson);

  const countFilled = (lang: EditableTranslationLang) =>
    fields.reduce((acc, f) => {
      const v = parsed[lang]?.[f.key];
      if (Array.isArray(v) && v.length > 0) return acc + 1;
      if (typeof v === 'string' && v.trim().length > 0) return acc + 1;
      return acc;
    }, 0);

  const arCount = countFilled('ar');
  const frCount = countFilled('fr');

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#070709] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#FF2020]" />
          <span className="text-xs font-display font-bold tracking-wider text-zinc-200 uppercase">
            {title}
          </span>
        </div>

        <div className="inline-flex items-center rounded-lg border border-white/10 bg-[#050505] p-0.5">
          <button
            type="button"
            onClick={() => setActiveLang('ar')}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              activeLang === 'ar'
                ? 'bg-[#FF2020] text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            العربية (AR) · {arCount}/{fields.length}
          </button>
          <button
            type="button"
            onClick={() => setActiveLang('fr')}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              activeLang === 'fr'
                ? 'bg-[#FF2020] text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Français (FR) · {frCount}/{fields.length}
          </button>
        </div>
      </div>

      <div
        dir={activeLang === 'ar' ? 'rtl' : 'ltr'}
        className="grid grid-cols-1 md:grid-cols-2 gap-4"
      >
        {fields.map((field) => {
          const isWide = field.type === 'textarea' || field.type === 'lines';
          const value = getTranslationField(translationsJson, activeLang, field.key);
          return (
            <div key={field.key} className={isWide ? 'md:col-span-2' : ''}>
              <label className={LABEL_CLS}>
                {field.label} ({activeLang.toUpperCase()})
              </label>
              {isWide ? (
                <textarea
                  rows={field.rows || 3}
                  className={`${INPUT_CLS} ${field.mono ? 'font-mono text-xs' : ''}`}
                  value={value}
                  placeholder={field.placeholder}
                  onChange={(e) =>
                    onChange(
                      setTranslationField(
                        translationsJson,
                        activeLang,
                        field.key,
                        e.target.value,
                        field.type === 'lines'
                      )
                    )
                  }
                />
              ) : (
                <input
                  className={`${INPUT_CLS} ${field.mono ? 'font-mono text-xs' : ''}`}
                  value={value}
                  placeholder={field.placeholder}
                  onChange={(e) =>
                    onChange(
                      setTranslationField(
                        translationsJson,
                        activeLang,
                        field.key,
                        e.target.value,
                        false
                      )
                    )
                  }
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
