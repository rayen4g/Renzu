import type { SiteMode, SiteSettings, VisiblePagesConfig } from '../types/renzu';

export interface PlatformThemePreset {
  id: string;
  name: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
}

export const DEFAULT_PLATFORM_THEME = {
  primaryColor: '#FF2020',
  secondaryColor: '#8B0000',
  backgroundColor: '#050505',
  surfaceColor: '#0B0B0D',
  textColor: '#FFFFFF',
};

export const DEFAULT_VISIBLE_PAGES: VisiblePagesConfig = {
  gaming: true,
  aiPrompts: true,
  projects: true,
  news: true,
};

export const PLATFORM_THEME_PRESETS: PlatformThemePreset[] = [
  {
    id: 'renzu-crimson',
    name: 'RENZU Crimson',
    description: 'Signature obsidian canvas with high-energy crimson accents',
    primaryColor: '#FF2020',
    secondaryColor: '#8B0000',
    backgroundColor: '#050505',
    surfaceColor: '#0B0B0D',
    textColor: '#FFFFFF',
  },
  {
    id: 'cobalt-pulse',
    name: 'Cobalt Pulse',
    description: 'Deep midnight slate paired with electric cobalt highlights',
    primaryColor: '#3B82F6',
    secondaryColor: '#1D4ED8',
    backgroundColor: '#05070D',
    surfaceColor: '#0B101D',
    textColor: '#F8FAFC',
  },
  {
    id: 'emerald-circuit',
    name: 'Emerald Circuit',
    description: 'Carbon black canvas with sharp emerald accents',
    primaryColor: '#10B981',
    secondaryColor: '#047857',
    backgroundColor: '#040806',
    surfaceColor: '#0A1310',
    textColor: '#F4FBF8',
  },
  {
    id: 'solar-amber',
    name: 'Solar Amber',
    description: 'Warm volcanic dark surface with gold-amber energy',
    primaryColor: '#F59E0B',
    secondaryColor: '#B45309',
    backgroundColor: '#080705',
    surfaceColor: '#12100B',
    textColor: '#FFFDF7',
  },
  {
    id: 'obsidian-violet',
    name: 'Obsidian Violet',
    description: 'Deep indigo-black studio palette with violet precision',
    primaryColor: '#8B5CF6',
    secondaryColor: '#5B21B6',
    backgroundColor: '#06050B',
    surfaceColor: '#0F0C18',
    textColor: '#F9F8FF',
  },
  {
    id: 'titanium-mono',
    name: 'Titanium White',
    description: 'Minimalist monochrome studio look with crisp silver accents',
    primaryColor: '#E4E4E7',
    secondaryColor: '#71717A',
    backgroundColor: '#050506',
    surfaceColor: '#101012',
    textColor: '#FFFFFF',
  },
];

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function normalizeHex(value: unknown, fallback: string): string {
  return isValidHexColor(value) ? value.trim().toUpperCase() : fallback;
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = normalizeHex(hex, '#FF2020').slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => clampByte(v).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const [r1, g1, b1] = hexToRgbTuple(hexA);
  const [r2, g2, b2] = hexToRgbTuple(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(r1 * (1 - w) + r2 * w, g1 * (1 - w) + g2 * w, b1 * (1 - w) + b2 * w);
}

export function parseVisiblePages(raw?: string | null): VisiblePagesConfig {
  if (!raw) return { ...DEFAULT_VISIBLE_PAGES };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_VISIBLE_PAGES };
    return {
      gaming: parsed.gaming !== false,
      aiPrompts: parsed.aiPrompts !== false,
      projects: parsed.projects !== false,
      news: parsed.news !== false,
    };
  } catch {
    return { ...DEFAULT_VISIBLE_PAGES };
  }
}

export function normalizeSiteMode(value: unknown): SiteMode {
  if (value === 'launch' || value === 'maintenance') return value;
  return 'live';
}

export function applyPlatformTheme(settings: Partial<SiteSettings> | null | undefined) {
  if (typeof document === 'undefined') return;
  const primary = normalizeHex(settings?.primaryColor, DEFAULT_PLATFORM_THEME.primaryColor);
  const secondary = normalizeHex(settings?.secondaryColor, DEFAULT_PLATFORM_THEME.secondaryColor);
  const bg = normalizeHex(settings?.backgroundColor, DEFAULT_PLATFORM_THEME.backgroundColor);
  const surface = normalizeHex(settings?.surfaceColor, DEFAULT_PLATFORM_THEME.surfaceColor);
  const text = normalizeHex(settings?.textColor, DEFAULT_PLATFORM_THEME.textColor);

  const primaryBright = mixHex(primary, '#FFFFFF', 0.14);
  const primaryHover = mixHex(primary, '#000000', 0.14);
  const elevated = mixHex(surface, '#FFFFFF', 0.04);

  const [pr, pg, pb] = hexToRgbTuple(primary);
  const [sr, sg, sb] = hexToRgbTuple(secondary);
  const [br, bgG, bb] = hexToRgbTuple(bg);

  const root = document.documentElement.style;
  root.setProperty('--renzu-red', primary);
  root.setProperty('--renzu-red-bright', primaryBright);
  root.setProperty('--renzu-red-hover', primaryHover);
  root.setProperty('--renzu-red-dark', secondary);
  root.setProperty('--renzu-red-rgb', `${pr}, ${pg}, ${pb}`);
  root.setProperty('--renzu-secondary-rgb', `${sr}, ${sg}, ${sb}`);
  root.setProperty('--renzu-bg', bg);
  root.setProperty('--renzu-bg-rgb', `${br}, ${bgG}, ${bb}`);
  root.setProperty('--renzu-surface', surface);
  root.setProperty('--renzu-elevated', elevated);
  root.setProperty('--renzu-text', text);

  const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.content = bg;
  }
}
