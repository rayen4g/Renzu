import { User } from 'lucide-react';
import { isSafeHref } from '../lib/api';
import type { CustomCreatorEntry } from '../types/renzu';

export function parseCustomCreators(raw?: string | null): CustomCreatorEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const results: CustomCreatorEntry[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const entry = parsed[i];
      if (!entry || typeof entry !== 'object') continue;
      const name = typeof entry.name === 'string' ? entry.name.trim() : '';
      if (!name) continue;
      const id =
        typeof entry.id === 'string' && entry.id.trim()
          ? entry.id.trim()
          : `creator-${i + 1}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      const avatarUrl =
        typeof entry.avatarUrl === 'string' && isSafeHref(entry.avatarUrl)
          ? entry.avatarUrl.trim()
          : '';
      const role = typeof entry.role === 'string' && entry.role.trim() ? entry.role.trim() : undefined;
      results.push({ id, name, avatarUrl, role });
      if (results.length >= 15) break;
    }
    return results;
  } catch {
    return [];
  }
}

export function CustomCreatorsStrip({
  creators,
  size = 'sm',
  label,
  className = '',
}: {
  creators: CustomCreatorEntry[];
  size?: 'sm' | 'md';
  label?: string;
  className?: string;
}) {
  if (!creators || creators.length === 0) return null;

  const avatarCls = size === 'md' ? 'w-7 h-7' : 'w-5 h-5';
  const itemCls =
    size === 'md'
      ? 'px-2.5 py-1.5 gap-2 text-xs rounded-lg'
      : 'px-2 py-1 gap-1.5 text-[11px] rounded-md';

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`} aria-label="Creators">
      {label && (
        <span className="text-[11px] font-display font-semibold tracking-wider text-zinc-500 uppercase me-1">
          {label}
        </span>
      )}
      {creators.map((creator) => (
        <div
          key={creator.id}
          className={`inline-flex items-center border border-white/[0.1] bg-black/55 text-zinc-200 ${itemCls}`}
        >
          <div
            className={`${avatarCls} rounded-full overflow-hidden border border-white/15 bg-zinc-900 flex items-center justify-center shrink-0`}
          >
            {creator.avatarUrl ? (
              <img
                src={creator.avatarUrl}
                alt={creator.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-3 h-3 text-zinc-500" />
            )}
          </div>
          <div className="min-w-0 leading-tight">
            <span className="font-medium text-white whitespace-nowrap">{creator.name}</span>
            {size === 'md' && creator.role && (
              <span className="block text-[10px] text-zinc-400 truncate max-w-[140px]">
                {creator.role}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
