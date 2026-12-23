import { decodeShieldedPayload, encodeShieldedPayload, isShieldedEnvelope } from './payloadShield';

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'RENZU-Client');
  headers.set('X-Renzu-Shield', '1');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let body = options.body;
  if (body && !(body instanceof FormData)) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (typeof body === 'string' && headers.get('Content-Type')?.includes('application/json')) {
      try {
        const parsed = JSON.parse(body);
        body = JSON.stringify(encodeShieldedPayload(parsed));
      } catch {
        // Keep original body if not valid JSON
      }
    }
  }

  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    body,
    headers,
  });
  const text = await res.text();
  let data: any = null;
  try {
    const parsed = text ? JSON.parse(text) : null;
    if (isShieldedEnvelope(parsed)) {
      data = decodeShieldedPayload(parsed);
    } else {
      data = parsed;
    }
  } catch {
    data = { error: text || 'Unexpected server response.' };
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function formatDate(input: string | Date | undefined | null): string {
  if (!input) return '';
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, i);
  return `${val >= 10 || i === 0 ? Math.round(val) : val.toFixed(1)} ${units[i]}`;
}

export function isSafeHref(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const AI_MODEL_STYLES: Record<string, { text: string; border: string; bg: string }> = {
  GEMINI: { text: 'text-[#FF5555]', border: 'border-[#FF2020]/35', bg: 'bg-[#FF2020]/10' },
  'NANO BANANA PRO': { text: 'text-amber-300', border: 'border-amber-400/35', bg: 'bg-amber-500/10' },
  'GPT IMAGE': { text: 'text-emerald-300', border: 'border-emerald-400/30', bg: 'bg-emerald-500/10' },
  MIDJOURNEY: { text: 'text-sky-300', border: 'border-sky-400/30', bg: 'bg-sky-500/10' },
  FLUX: { text: 'text-violet-300', border: 'border-violet-400/30', bg: 'bg-violet-500/10' },
  'STABLE DIFFUSION': { text: 'text-orange-300', border: 'border-orange-400/30', bg: 'bg-orange-500/10' },
  OTHER: { text: 'text-zinc-300', border: 'border-white/15', bg: 'bg-white/5' },
};

export function getModelBadgeStyle(model: string) {
  return AI_MODEL_STYLES[model.toUpperCase()] || AI_MODEL_STYLES.OTHER;
}
