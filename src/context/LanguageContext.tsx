import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { SupportedLanguage } from '../types/renzu';
import {
  getLanguageDir,
  isSupportedLanguage,
  LANGUAGE_COOKIE_NAME,
  LANGUAGE_STORAGE_KEY,
  UI_COPY,
  type UiCopy,
} from '../lib/i18n';

interface LanguageContextValue {
  language: SupportedLanguage;
  dir: 'ltr' | 'rtl';
  isRtl: boolean;
  setLanguage: (lang: SupportedLanguage) => void;
  applyServerDefaultLanguage: (defaultLang?: string | null) => void;
  t: UiCopy;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readSavedUserLanguage(): SupportedLanguage | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isSupportedLanguage(stored)) return stored;
  } catch {
    // ignore storage restriction
  }
  try {
    const cookieMatch = document.cookie
      .split('; ')
      .find((entry) => entry.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
    if (cookieMatch) {
      const value = decodeURIComponent(cookieMatch.split('=')[1] || '');
      if (isSupportedLanguage(value)) return value;
    }
  } catch {
    // ignore cookie errors
  }
  return null;
}

function persistUserLanguage(lang: SupportedLanguage) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // ignore storage restriction
  }
  try {
    document.cookie = `${LANGUAGE_COOKIE_NAME}=${encodeURIComponent(lang)}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [hasUserPreference, setHasUserPreference] = useState<boolean>(() => readSavedUserLanguage() !== null);
  const [language, setLanguageState] = useState<SupportedLanguage>(() => readSavedUserLanguage() || 'en');

  const dir = getLanguageDir(language);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = language;
    document.documentElement.dir = dir;
  }, [language, dir]);

  const setLanguage = useCallback((nextLang: SupportedLanguage) => {
    if (!isSupportedLanguage(nextLang)) return;
    setLanguageState(nextLang);
    setHasUserPreference(true);
    persistUserLanguage(nextLang);
  }, []);

  const applyServerDefaultLanguage = useCallback(
    (defaultLang?: string | null) => {
      if (hasUserPreference) return;
      if (isSupportedLanguage(defaultLang)) {
        setLanguageState(defaultLang);
      }
    },
    [hasUserPreference]
  );

  return (
    <LanguageContext.Provider
      value={{
        language,
        dir,
        isRtl: dir === 'rtl',
        setLanguage,
        applyServerDefaultLanguage,
        t: UI_COPY[language],
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
