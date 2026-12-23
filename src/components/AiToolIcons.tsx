import { useId } from 'react';
import { isSafeHref } from '../lib/api';
import type { AiToolItem } from '../types/renzu';

export type AiToolId = string;

export interface AiToolMeta {
  id: string;
  label: string;
  accent: string;
  iconUrl?: string | null;
}

export const AI_TOOL_CATALOG: AiToolMeta[] = [
  { id: 'nano-banana', label: 'Nano Banana', accent: '#FACC15' },
  { id: 'gemini', label: 'Gemini', accent: '#60A5FA' },
  { id: 'claude', label: 'Claude', accent: '#D97757' },
  { id: 'chatgpt', label: 'ChatGPT', accent: '#10A37F' },
  { id: 'kling', label: 'Kling', accent: '#22D3EE' },
];

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,47}$/;

export function parseAiTools(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const unique: string[] = [];
    for (const item of parsed) {
      if (typeof item === 'string') {
        const key = item.trim().toLowerCase();
        if (SLUG_PATTERN.test(key) && !unique.includes(key)) {
          unique.push(key);
        }
      }
      if (unique.length >= 24) break;
    }
    return unique;
  } catch {
    return [];
  }
}

export function AiToolIcon({
  id,
  iconUrl,
  name,
  accentColor,
  className = 'w-4 h-4',
}: {
  id: string;
  iconUrl?: string | null;
  name?: string;
  accentColor?: string | null;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const nanoBananaGradId = `${uid}-nanobanana`;
  const geminiGradId = `${uid}-gemini`;
  const klingGradId = `${uid}-kling`;

  if (iconUrl && isSafeHref(iconUrl)) {
    return (
      <img
        src={iconUrl}
        alt={name || id}
        referrerPolicy="no-referrer"
        className={`${className} object-contain rounded-sm`}
      />
    );
  }

  switch (id) {
    case 'nano-banana':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={nanoBananaGradId} x1="4" y1="20" x2="20" y2="4" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="55%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#FEF08A" />
            </linearGradient>
          </defs>
          <path
            d="M17.8 4.3c.5-.2 1 .2.9.8-.5 3.8-2.3 7.7-5.5 10.6-3.1 2.9-7 4.3-10.3 3.9-.6-.1-.8-.8-.4-1.2 1.9-1.7 4.7-2.6 7.4-4.8 3.2-2.6 5.2-6 6-8.4.2-.5.6-.7 1.1-.8l.8-.1Z"
            fill={`url(#${nanoBananaGradId})`}
          />
          <path
            d="M18.6 3.2c.4-.5 1.1-.4 1.3.1l.4 1.1-1.6.7-.5-1.2c-.1-.3 0-.5.4-.7Z"
            fill="#A16207"
          />
          <path
            d="M7.5 6.2 8.2 8l1.8.7-1.8.7-.7 1.8-.7-1.8L5 8.7 6.8 8l.7-1.8Z"
            fill="#FEF08A"
          />
        </svg>
      );

    case 'gemini':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={geminiGradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#4285F4" />
              <stop offset="52%" stopColor="#9B72CB" />
              <stop offset="100%" stopColor="#D96570" />
            </linearGradient>
          </defs>
          <path
            d="M12 1.8c.7 5.5 4.7 9.5 10.2 10.2-5.5.7-9.5 4.7-10.2 10.2-.7-5.5-4.7-9.5-10.2-10.2C7.3 11.3 11.3 7.3 12 1.8Z"
            fill={`url(#${geminiGradId})`}
          />
        </svg>
      );

    case 'claude':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <g stroke="#D97757" strokeWidth="2.1" strokeLinecap="round">
            <line x1="12" y1="2.6" x2="12" y2="21.4" />
            <line x1="2.6" y1="12" x2="21.4" y2="12" />
            <line x1="5.35" y1="5.35" x2="18.65" y2="18.65" />
            <line x1="18.65" y1="5.35" x2="5.35" y2="18.65" />
            <line x1="8.4" y1="3.3" x2="15.6" y2="20.7" strokeWidth="1.45" />
            <line x1="20.7" y1="8.4" x2="3.3" y2="15.6" strokeWidth="1.45" />
          </g>
          <circle cx="12" cy="12" r="2.2" fill="#D97757" />
        </svg>
      );

    case 'chatgpt':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            fill="#10A37F"
            fillRule="evenodd"
            clipRule="evenodd"
            d="M21.2 10.1a5.4 5.4 0 0 0-.47-4.44 5.47 5.47 0 0 0-5.88-2.62 5.47 5.47 0 0 0-8.24 1.82 5.46 5.46 0 0 0-3.64 2.64 5.49 5.49 0 0 0 .68 6.44 5.4 5.4 0 0 0 .47 4.44 5.47 5.47 0 0 0 5.88 2.62 5.47 5.47 0 0 0 8.24-1.82 5.46 5.46 0 0 0 3.64-2.64 5.49 5.49 0 0 0-.68-6.44ZM14.12 20.1a4.06 4.06 0 0 1-2.61-.95l.13-.07 4.33-2.5a.71.71 0 0 0 .36-.62v-6.1l1.83 1.06a.07.07 0 0 1 .04.05v5.05a4.08 4.08 0 0 1-4.08 4.08ZM5.36 16.36a4.06 4.06 0 0 1-.49-2.74l.13.08 4.33 2.5a.7.7 0 0 0 .71 0l5.28-3.05v2.11a.07.07 0 0 1-.03.06l-4.37 2.52a4.08 4.08 0 0 1-5.56-1.48ZM4.22 6.89a4.06 4.06 0 0 1 2.13-1.79v5.15a.7.7 0 0 0 .35.61l5.28 3.05-1.83 1.06a.07.07 0 0 1-.06.01L5.72 12.46a4.08 4.08 0 0 1-1.5-5.57Zm15.02 3.5-5.28-3.05 1.83-1.06a.07.07 0 0 1 .06-.01l4.37 2.52a4.08 4.08 0 0 1-.63 7.36V11.0a.71.71 0 0 0-.35-.61Zm1.82-2.74-.13-.08-4.33-2.5a.7.7 0 0 0-.71 0L10.61 8.12V6.01a.07.07 0 0 1 .03-.06l4.37-2.52a4.08 4.08 0 0 1 6.05 4.22ZM9.62 12.42l-1.83-1.06a.07.07 0 0 1-.04-.05V6.26a4.08 4.08 0 0 1 6.69-3.13l-.13.07-4.33 2.5a.71.71 0 0 0-.36.62v6.1Zm.99-2.14L12.97 8.9l2.36 1.38v2.74l-2.36 1.37-2.36-1.37v-2.74Z"
          />
        </svg>
      );

    case 'kling':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={klingGradId} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="55%" stopColor="#22D3EE" />
              <stop offset="100%" stopColor="#3B82F6" />
            </linearGradient>
          </defs>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" stroke={`url(#${klingGradId})`} strokeWidth="2" />
          <path
            d="M8.3 7.2v9.6M15.8 7.2l-5.6 4.8 5.9 4.8"
            stroke={`url(#${klingGradId})`}
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    default: {
      const color = accentColor || '#FF3B3B';
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2.4c.9 4.6 4 7.7 8.6 8.6-4.6.9-7.7 4-8.6 8.6-.9-4.6-4-7.7-8.6-8.6 4.6-.9 7.7-4 8.6-8.6Z"
            fill={color}
          />
          <circle cx="19" cy="5.5" r="1.5" fill={color} opacity="0.85" />
        </svg>
      );
    }
  }
}

export function resolveCatalogEntries(catalog?: AiToolItem[]): AiToolMeta[] {
  if (catalog && catalog.length > 0) {
    return catalog.map((item) => ({
      id: item.slug,
      label: item.name,
      accent: item.accentColor || '#FF2020',
      iconUrl: item.iconUrl || null,
    }));
  }
  return AI_TOOL_CATALOG;
}

export function AiToolBadges({
  tools,
  catalog,
  size = 'sm',
  showLabels = true,
  className = '',
}: {
  tools: string[];
  catalog?: AiToolItem[];
  size?: 'sm' | 'md';
  showLabels?: boolean;
  className?: string;
}) {
  if (!tools || tools.length === 0) return null;

  const hasDynamicCatalog = Boolean(catalog && catalog.length > 0);
  const catalogEntries = resolveCatalogEntries(catalog);

  const resolved = tools
    .map((toolId) => {
      const match = catalogEntries.find((t) => t.id === toolId);
      if (match) return match;
      if (hasDynamicCatalog) return null;
      return AI_TOOL_CATALOG.find((t) => t.id === toolId) || null;
    })
    .filter((entry): entry is AiToolMeta => Boolean(entry));

  if (resolved.length === 0) return null;

  const iconSize = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const padCls =
    size === 'md'
      ? 'px-2.5 py-1.5 text-xs gap-2 rounded-lg'
      : 'px-2 py-1 text-[11px] gap-1.5 rounded-md';

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`} aria-label="AI tools used">
      {resolved.map((meta) => (
        <span
          key={meta.id}
          title={meta.label}
          className={`inline-flex items-center border border-white/[0.1] bg-black/60 text-zinc-200 font-medium leading-none ${padCls}`}
        >
          <AiToolIcon
            id={meta.id}
            iconUrl={meta.iconUrl}
            name={meta.label}
            accentColor={meta.accent}
            className={`${iconSize} shrink-0`}
          />
          {showLabels && <span className="whitespace-nowrap">{meta.label}</span>}
        </span>
      ))}
    </div>
  );
}
