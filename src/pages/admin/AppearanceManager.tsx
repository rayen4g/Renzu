import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  Layers,
  Palette,
  Rocket,
  RotateCcw,
  Save,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAdminAuth } from '../../context/AdminAuthContext';
import {
  DEFAULT_PLATFORM_THEME,
  PLATFORM_THEME_PRESETS,
  applyPlatformTheme,
  normalizeHex,
  normalizeSiteMode,
  parseVisiblePages,
} from '../../lib/theme';
import { RenzuLogo } from '../../components/RenzuLogo';
import { MediaPickerModal } from './MediaPickerModal';
import type {
  HomepageSection,
  SiteMode,
  SiteSettings,
  VisiblePagesConfig,
} from '../../types/renzu';

const INPUT_CLS =
  'w-full rounded-lg border border-white/12 bg-[#050505] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#FF2020] focus:outline-none';
const LABEL_CLS = 'block text-xs font-medium text-zinc-300 mb-1.5';

const SECTION_LABELS: Record<string, { name: string; desc: string }> = {
  hero: {
    name: 'Hero Banner',
    desc: 'Primary headline, background visual, and primary/secondary call-to-action buttons.',
  },
  about: {
    name: 'About RENZU',
    desc: 'Platform architecture overview and 4 highlight feature cards.',
  },
  news: {
    name: 'Latest News',
    desc: 'Editorial feed showcasing recent published news articles on the homepage.',
  },
  creators: {
    name: 'Team & Creators',
    desc: 'Team profiles with verified badges, GitHub links, and linked creator projects.',
  },
  social: {
    name: 'Connect / Social Media',
    desc: 'Official RENZU social channels grid (Facebook, Instagram, X, YouTube, Discord).',
  },
};

const PAGE_CONTROLS: { key: keyof VisiblePagesConfig; label: string; route: string }[] = [
  { key: 'gaming', label: 'Gaming Zone', route: '/gaming' },
  { key: 'aiPrompts', label: 'AI Prompts Studio', route: '/ai-prompts' },
  { key: 'projects', label: 'Projects & Software', route: '/projects' },
  { key: 'news', label: 'News & Editorial', route: '/news' },
];

export function AppearanceManager({
  settings,
  sections,
  token,
  onSaved,
  notify,
}: {
  settings: SiteSettings | null;
  sections: HomepageSection[];
  token: string;
  onSaved: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [primaryColor, setPrimaryColor] = useState(
    normalizeHex(settings?.primaryColor, DEFAULT_PLATFORM_THEME.primaryColor)
  );
  const [secondaryColor, setSecondaryColor] = useState(
    normalizeHex(settings?.secondaryColor, DEFAULT_PLATFORM_THEME.secondaryColor)
  );
  const [backgroundColor, setBackgroundColor] = useState(
    normalizeHex(settings?.backgroundColor, DEFAULT_PLATFORM_THEME.backgroundColor)
  );
  const [surfaceColor, setSurfaceColor] = useState(
    normalizeHex(settings?.surfaceColor, DEFAULT_PLATFORM_THEME.surfaceColor)
  );
  const [textColor, setTextColor] = useState(
    normalizeHex(settings?.textColor, DEFAULT_PLATFORM_THEME.textColor)
  );

  const [logoText, setLogoText] = useState(settings?.logoText || 'RENZU');
  const [logoUrl, setLogoUrl] = useState(settings?.logoUrl || '');
  const [faviconUrl, setFaviconUrl] = useState(settings?.faviconUrl || '');

  const [visiblePages, setVisiblePages] = useState<VisiblePagesConfig>(() =>
    parseVisiblePages(settings?.visiblePagesJson)
  );
  const [siteMode, setSiteMode] = useState<SiteMode>(() => normalizeSiteMode(settings?.siteMode));

  const [draftSections, setDraftSections] = useState<HomepageSection[]>(() =>
    [...sections].sort((a, b) => a.sortOrder - b.sortOrder)
  );

  const { setPreviewUnlocked } = useAdminAuth();
  const [pickerTarget, setPickerTarget] = useState<'logo' | 'favicon' | null>(null);
  const [saving, setSaving] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const handleCopySecretPreviewUrl = async () => {
    const url = `${window.location.origin}/renzu-preview`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSecret(true);
      notify('Secret preview URL copied to clipboard.');
      window.setTimeout(() => setCopiedSecret(false), 2200);
    } catch {
      notify(`Secret preview URL: ${url}`);
    }
  };

  useEffect(() => {
    if (!settings) return;
    setPrimaryColor(normalizeHex(settings.primaryColor, DEFAULT_PLATFORM_THEME.primaryColor));
    setSecondaryColor(normalizeHex(settings.secondaryColor, DEFAULT_PLATFORM_THEME.secondaryColor));
    setBackgroundColor(
      normalizeHex(settings.backgroundColor, DEFAULT_PLATFORM_THEME.backgroundColor)
    );
    setSurfaceColor(normalizeHex(settings.surfaceColor, DEFAULT_PLATFORM_THEME.surfaceColor));
    setTextColor(normalizeHex(settings.textColor, DEFAULT_PLATFORM_THEME.textColor));
    setLogoText(settings.logoText || 'RENZU');
    setLogoUrl(settings.logoUrl || '');
    setFaviconUrl(settings.faviconUrl || '');
    setVisiblePages(parseVisiblePages(settings.visiblePagesJson));
    setSiteMode(normalizeSiteMode(settings.siteMode));
  }, [settings]);

  useEffect(() => {
    setDraftSections([...sections].sort((a, b) => a.sortOrder - b.sortOrder));
  }, [sections]);

  const applyPreset = (preset: (typeof PLATFORM_THEME_PRESETS)[number]) => {
    setPrimaryColor(preset.primaryColor);
    setSecondaryColor(preset.secondaryColor);
    setBackgroundColor(preset.backgroundColor);
    setSurfaceColor(preset.surfaceColor);
    setTextColor(preset.textColor);
  };

  const resetColors = () => {
    setPrimaryColor(DEFAULT_PLATFORM_THEME.primaryColor);
    setSecondaryColor(DEFAULT_PLATFORM_THEME.secondaryColor);
    setBackgroundColor(DEFAULT_PLATFORM_THEME.backgroundColor);
    setSurfaceColor(DEFAULT_PLATFORM_THEME.surfaceColor);
    setTextColor(DEFAULT_PLATFORM_THEME.textColor);
  };

  const toggleSection = (sectionKey: string) => {
    setDraftSections((prev) =>
      prev.map((s) => (s.sectionKey === sectionKey ? { ...s, visible: !s.visible } : s))
    );
  };

  const moveSection = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= draftSections.length) return;
    setDraftSections((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next.map((item, idx) => ({ ...item, sortOrder: idx }));
    });
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const settingsPayload = {
        primaryColor: normalizeHex(primaryColor, DEFAULT_PLATFORM_THEME.primaryColor),
        secondaryColor: normalizeHex(secondaryColor, DEFAULT_PLATFORM_THEME.secondaryColor),
        backgroundColor: normalizeHex(backgroundColor, DEFAULT_PLATFORM_THEME.backgroundColor),
        surfaceColor: normalizeHex(surfaceColor, DEFAULT_PLATFORM_THEME.surfaceColor),
        textColor: normalizeHex(textColor, DEFAULT_PLATFORM_THEME.textColor),
        logoText: logoText.trim() || 'RENZU',
        logoUrl: logoUrl.trim(),
        faviconUrl: faviconUrl.trim(),
        visiblePagesJson: JSON.stringify(visiblePages),
        siteMode,
      };

      const savedSettings = await apiRequest<SiteSettings>(
        '/api/admin/settings',
        { method: 'PATCH', body: JSON.stringify(settingsPayload) },
        token
      );
      if (!savedSettings?.id) {
        throw new Error('Database did not confirm appearance settings update.');
      }

      if (draftSections.length > 0) {
        await apiRequest(
          '/api/admin/homepage',
          {
            method: 'PUT',
            body: JSON.stringify({
              sections: draftSections.map((s, idx) => ({
                sectionKey: s.sectionKey,
                title: s.title,
                subtitle: s.subtitle || '',
                description: s.description || '',
                visible: s.visible,
                sortOrder: idx,
                configJson: s.configJson || '{}',
                translationsJson: s.translationsJson || '{}',
              })),
            }),
          },
          token
        );
      }

      applyPlatformTheme(savedSettings);
      await onSaved();
      notify('Platform colors, logos, visible sections, and site mode saved to PostgreSQL.');
    } catch (err: any) {
      notify(err.message || 'Failed to save appearance changes.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const colorFields = [
    {
      key: 'primaryColor',
      label: 'Primary Accent',
      hint: 'Buttons, links, active borders, countdown highlights',
      value: primaryColor,
      set: setPrimaryColor,
    },
    {
      key: 'secondaryColor',
      label: 'Secondary Accent',
      hint: 'Gradients, deep glow rails, progress accents',
      value: secondaryColor,
      set: setSecondaryColor,
    },
    {
      key: 'backgroundColor',
      label: 'Canvas Background',
      hint: 'Main page backdrop across all public routes',
      value: backgroundColor,
      set: setBackgroundColor,
    },
    {
      key: 'surfaceColor',
      label: 'Card & Surface',
      hint: 'Cards, panels, footer surface, countdown tiles',
      value: surfaceColor,
      set: setSurfaceColor,
    },
    {
      key: 'textColor',
      label: 'Primary Text',
      hint: 'Main headings and high-contrast foreground copy',
      value: textColor,
      set: setTextColor,
    },
  ];

  return (
    <form onSubmit={handleSaveAll} className="space-y-8">
      {/* Header Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-white">Appearance, Logos &amp; Layout</h2>
          <p className="text-xs text-zinc-400">
            Customize platform colors, swap brand logos, control visible homepage/navigation sections, and switch live landing modes.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'SAVING...' : 'SAVE APPEARANCE'}</span>
        </button>
      </div>

      {/* ================================================================ */}
      {/* 1. PLATFORM COLORS & PRESETS                                     */}
      {/* ================================================================ */}
      <section className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <Palette className="w-4 h-4 text-[#FF2020]" />
            <div>
              <h3 className="text-sm font-display font-bold text-white">Platform Color System</h3>
              <p className="text-xs text-zinc-400">
                Choose a curated palette preset or fine-tune any hex color. Changes apply across the entire public platform.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetColors}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 text-xs text-zinc-300 hover:text-white hover:border-white/25 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Default</span>
          </button>
        </div>

        {/* Presets Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {PLATFORM_THEME_PRESETS.map((preset) => {
            const active =
              normalizeHex(primaryColor, '') === preset.primaryColor &&
              normalizeHex(backgroundColor, '') === preset.backgroundColor &&
              normalizeHex(surfaceColor, '') === preset.surfaceColor;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`text-left p-3.5 rounded-lg border transition-all cursor-pointer ${
                  active
                    ? 'border-[#FF2020] bg-[#FF2020]/[0.08]'
                    : 'border-white/[0.08] bg-[#060608] hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-display font-semibold text-white">{preset.name}</span>
                  <div className="flex items-center gap-1">
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/20"
                      style={{ backgroundColor: preset.primaryColor }}
                    />
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/20"
                      style={{ backgroundColor: preset.secondaryColor }}
                    />
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/20"
                      style={{ backgroundColor: preset.surfaceColor }}
                    />
                  </div>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">{preset.description}</p>
              </button>
            );
          })}
        </div>

        {/* Custom Color Pickers + Live Mini Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pt-2">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {colorFields.map((field) => (
              <div key={field.key}>
                <label className={LABEL_CLS}>{field.label}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={normalizeHex(field.value, '#000000')}
                    onChange={(e) => field.set(e.target.value.toUpperCase())}
                    aria-label={`${field.label} color picker`}
                    className="h-10 w-10 rounded-lg border border-white/12 bg-black cursor-pointer shrink-0"
                  />
                  <input
                    className={`${INPUT_CLS} font-mono uppercase tabular-nums`}
                    value={field.value}
                    onChange={(e) => field.set(e.target.value)}
                    placeholder="#FF2020"
                  />
                </div>
                <p className="mt-1 text-[11px] text-zinc-500">{field.hint}</p>
              </div>
            ))}
          </div>

          {/* Real-Time Theme Preview */}
          <div className="lg:col-span-5">
            <label className={LABEL_CLS}>Live Theme Preview</label>
            <div
              className="rounded-xl border border-white/12 p-5 space-y-4 transition-colors"
              style={{
                backgroundColor: normalizeHex(backgroundColor, '#050505'),
                color: normalizeHex(textColor, '#FFFFFF'),
              }}
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                <RenzuLogo size="sm" text={logoText || 'RENZU'} logoUrl={logoUrl || undefined} />
                <span
                  className="text-[11px] font-display font-semibold tracking-[0.14em]"
                  style={{ color: normalizeHex(primaryColor, '#FF2020') }}
                >
                  PREVIEW
                </span>
              </div>

              <div
                className="rounded-lg border border-white/10 p-4 space-y-3"
                style={{ backgroundColor: normalizeHex(surfaceColor, '#0B0B0D') }}
              >
                <p
                  className="text-[11px] font-display font-semibold tracking-[0.18em]"
                  style={{ color: normalizeHex(primaryColor, '#FF2020') }}
                >
                  GAMING · CREATIVITY · TECH
                </p>
                <h4 className="text-base font-display font-bold leading-snug">
                  RENZU Dynamic Surface Preview
                </h4>
                <p className="text-xs opacity-70 leading-relaxed">
                  Cards, highlights, navigation indicators, and action buttons adapt automatically to your chosen palette.
                </p>
                <div className="flex items-center gap-2.5 pt-1">
                  <span
                    className="px-3.5 py-2 rounded-md text-[11px] font-display font-bold tracking-wider text-white"
                    style={{
                      backgroundColor: normalizeHex(primaryColor, '#FF2020'),
                    }}
                  >
                    PRIMARY ACTION
                  </span>
                  <span
                    className="h-1.5 flex-1 rounded-full"
                    style={{
                      background: `linear-gradient(90deg, ${normalizeHex(secondaryColor, '#8B0000')}, ${normalizeHex(primaryColor, '#FF2020')})`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 2. PLATFORM LOGOS & FAVICON                                      */}
      {/* ================================================================ */}
      <section className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-6 space-y-5">
        <div className="flex items-center gap-2.5 pb-4 border-b border-white/[0.08]">
          <ImageIcon className="w-4 h-4 text-[#FF2020]" />
          <div>
            <h3 className="text-sm font-display font-bold text-white">Platform Logos &amp; Brand Marks</h3>
            <p className="text-xs text-zinc-400">
              Upload or paste PNG URLs for the main Header/Footer logo and the icon-only mark used in Preloader, Maintenance, Launch Countdown, and browser tab favicon.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Full Logo (Logo + Text) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-display font-semibold text-white">
                Main Platform Logo (Logo + Text PNG)
              </label>
              {logoUrl && (
                <button
                  type="button"
                  onClick={() => setLogoUrl('')}
                  className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                >
                  Reset default
                </button>
              )}
            </div>
            <div
              className="h-24 rounded-lg border border-white/10 flex items-center justify-center px-4"
              style={{ backgroundColor: normalizeHex(backgroundColor, '#050505') }}
            >
              <RenzuLogo variant="full" size="lg" logoUrl={logoUrl || undefined} text={logoText || 'RENZU'} />
            </div>
            <div className="flex gap-2">
              <input
                className={INPUT_CLS}
                placeholder="Default: /src/assets/images/renzu-logo-full.png"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setPickerTarget('logo')}
                className="px-3.5 rounded-lg border border-white/12 text-xs text-zinc-200 hover:border-[#FF2020] shrink-0 cursor-pointer whitespace-nowrap"
              >
                Pick / Upload
              </button>
            </div>
            <p className="text-[11px] text-zinc-500">
              Displayed in Header, Footer, Homepage, and Admin sidebar.
            </p>
          </div>

          {/* Icon-Only Mark / Favicon */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-display font-semibold text-white">
                Icon Mark &amp; Favicon (Icon-Only PNG)
              </label>
              {faviconUrl && (
                <button
                  type="button"
                  onClick={() => setFaviconUrl('')}
                  className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                >
                  Reset default
                </button>
              )}
            </div>
            <div
              className="h-24 rounded-lg border border-white/10 flex items-center justify-center px-4"
              style={{ backgroundColor: normalizeHex(backgroundColor, '#050505') }}
            >
              <RenzuLogo variant="mark" size="lg" logoUrl={faviconUrl || undefined} text={logoText || 'RENZU'} />
            </div>
            <div className="flex gap-2">
              <input
                className={INPUT_CLS}
                placeholder="Default: /src/assets/images/renzu-logo-mark.png"
                value={faviconUrl}
                onChange={(e) => setFaviconUrl(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setPickerTarget('favicon')}
                className="px-3.5 rounded-lg border border-white/12 text-xs text-zinc-200 hover:border-[#FF2020] shrink-0 cursor-pointer whitespace-nowrap"
              >
                Pick / Upload
              </button>
            </div>
            <p className="text-[11px] text-zinc-500">
              Displayed in the Preloader, Launch Countdown page, Maintenance page, and browser tab icon.
            </p>
          </div>
        </div>

        <div className="max-w-md pt-1">
          <label className={LABEL_CLS}>Brand Accessibility Name (Alt Text)</label>
          <input
            className={INPUT_CLS}
            value={logoText}
            onChange={(e) => setLogoText(e.target.value)}
            placeholder="RENZU"
          />
        </div>
      </section>

      {/* ================================================================ */}
      {/* 3. VISIBLE SECTIONS & NAVIGATION PAGES                           */}
      {/* ================================================================ */}
      <section className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-6 space-y-6">
        <div className="flex items-center gap-2.5 pb-4 border-b border-white/[0.08]">
          <Layers className="w-4 h-4 text-[#FF2020]" />
          <div>
            <h3 className="text-sm font-display font-bold text-white">Visible Sections &amp; Navigation</h3>
            <p className="text-xs text-zinc-400">
              Show, hide, or reorder homepage sections and control which platform pages appear in public navigation.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Homepage Sections Visibility & Order */}
          <div className="lg:col-span-7 space-y-3">
            <p className="text-xs font-display font-semibold text-zinc-300">
              Homepage Sections ({draftSections.filter((s) => s.visible).length}/{draftSections.length} Visible)
            </p>
            <div className="divide-y divide-white/[0.07] rounded-lg border border-white/[0.08] bg-[#060608]">
              {draftSections.map((sec, idx) => {
                const meta = SECTION_LABELS[sec.sectionKey] || {
                  name: sec.sectionKey,
                  desc: sec.title,
                };
                return (
                  <div
                    key={sec.sectionKey}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                          0{idx + 1}
                        </span>
                        <span className="text-xs font-display font-semibold text-white truncate">
                          {meta.name}
                        </span>
                        {!sec.visible && (
                          <span className="text-[11px] text-amber-400">Hidden</span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-0.5 line-clamp-1">{meta.desc}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveSection(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Move ${meta.name} up`}
                        className="p-1.5 rounded border border-white/10 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSection(idx, 1)}
                        disabled={idx === draftSections.length - 1}
                        aria-label={`Move ${meta.name} down`}
                        className="p-1.5 rounded border border-white/10 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSection(sec.sectionKey)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                          sec.visible
                            ? 'bg-[#FF2020]/15 border-[#FF2020]/40 text-white'
                            : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {sec.visible ? <Eye className="w-3.5 h-3.5 text-[#FF3B3B]" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{sec.visible ? 'Visible' : 'Hidden'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Public Platform Navigation Pages */}
          <div className="lg:col-span-5 space-y-3">
            <p className="text-xs font-display font-semibold text-zinc-300">
              Platform Pages (Header &amp; Footer Links)
            </p>
            <div className="divide-y divide-white/[0.07] rounded-lg border border-white/[0.08] bg-[#060608]">
              {PAGE_CONTROLS.map((page) => {
                const enabled = visiblePages[page.key];
                return (
                  <div
                    key={page.key}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-display font-semibold text-white">{page.label}</p>
                      <p className="text-[11px] font-mono text-zinc-500">{page.route}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setVisiblePages((prev) => ({ ...prev, [page.key]: !prev[page.key] }))
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        enabled
                          ? 'bg-[#FF2020]/15 border-[#FF2020]/40 text-white'
                          : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {enabled ? <Eye className="w-3.5 h-3.5 text-[#FF3B3B]" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{enabled ? 'Visible' : 'Hidden'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 4. SITE MODE (LIVE / LAUNCH COUNTDOWN / MAINTENANCE)             */}
      {/* ================================================================ */}
      <section className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <Rocket className="w-4 h-4 text-[#FF2020]" />
            <div>
              <h3 className="text-sm font-display font-bold text-white">Active Landing Page Mode</h3>
              <p className="text-xs text-zinc-400">
                Instantly replace the public index page with the Launch Countdown (23-01-2027 9PM GMT+1) or Maintenance screen. RENZU Control always remains accessible.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {[
            {
              mode: 'live' as SiteMode,
              title: 'Live Platform',
              desc: 'Visitors see the full RENZU homepage and all enabled platform pages.',
              icon: Globe,
            },
            {
              mode: 'launch' as SiteMode,
              title: 'Launch Countdown',
              desc: 'Replaces index with the animated countdown fixed to 23-01-2027 21:00 GMT+1 + social links.',
              icon: Rocket,
            },
            {
              mode: 'maintenance' as SiteMode,
              title: 'Maintenance / Updating',
              desc: 'Replaces index with the scheduled platform update screen while you modify the site.',
              icon: Wrench,
            },
          ].map((option) => {
            const Icon = option.icon;
            const active = siteMode === option.mode;
            return (
              <button
                key={option.mode}
                type="button"
                onClick={() => setSiteMode(option.mode)}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  active
                    ? 'border-[#FF2020] bg-[#FF2020]/[0.1]'
                    : 'border-white/[0.08] bg-[#060608] hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon className={`w-4 h-4 ${active ? 'text-[#FF3B3B]' : 'text-zinc-400'}`} />
                    <span className="text-xs font-display font-bold text-white">{option.title}</span>
                  </div>
                  {active && <Check className="w-4 h-4 text-[#FF3B3B]" />}
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">{option.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Secret Token-Protected Developer Preview / Review Box */}
        <div className="rounded-xl border border-[#FF2020]/30 bg-[#FF2020]/[0.06] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-display font-bold text-white">
              <ShieldCheck className="w-4 h-4 text-[#FF3B3B] shrink-0" />
              <span>Secret Developer Home Review</span>
              <code className="px-2 py-0.5 rounded bg-black/60 border border-white/10 font-mono text-[11px] text-[#FF5555]">
                /renzu-review
              </code>
              <code className="px-2 py-0.5 rounded bg-black/60 border border-white/10 font-mono text-[11px] text-zinc-300">
                /renzu-preview
              </code>
            </div>
            <p className="text-[11px] text-zinc-300 leading-relaxed">
              While public visitors see the Launch Countdown or Maintenance page, only tokens in PostgreSQL{' '}
              <span className="font-mono text-white">tokens</span> with Review permission can open{' '}
              <span className="font-mono text-white">/renzu-review</span> or{' '}
              <span className="font-mono text-white">/renzu-preview</span> to inspect the live Home page.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopySecretPreviewUrl}
              className="h-9 px-3 rounded-lg border border-white/15 bg-black/50 hover:border-white/30 text-xs text-zinc-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copiedSecret ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-zinc-400" />}
              <span>{copiedSecret ? 'Copied' : 'Copy Secret Link'}</span>
            </button>
            <Link
              to="/renzu-preview"
              onClick={() => setPreviewUnlocked(true)}
              className="h-9 px-3.5 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>OPEN HOME PREVIEW</span>
            </Link>
          </div>
        </div>

        {/* Standalone Drop-in HTML & Live Preview Links */}
        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
          <a
            href="/launch"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/12 bg-white/[0.02] hover:border-[#FF2020]/50 text-zinc-200 hover:text-white transition-colors"
          >
            <span>Preview /launch</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#FF3B3B]" />
          </a>
          <a
            href="/launch.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/12 bg-white/[0.02] hover:border-[#FF2020]/50 text-zinc-200 hover:text-white transition-colors"
          >
            <span>Standalone /launch.html</span>
            <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
          </a>
          <a
            href="/maintenance"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/12 bg-white/[0.02] hover:border-[#FF2020]/50 text-zinc-200 hover:text-white transition-colors"
          >
            <span>Preview /maintenance</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#FF3B3B]" />
          </a>
          <a
            href="/maintenance.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/12 bg-white/[0.02] hover:border-[#FF2020]/50 text-zinc-200 hover:text-white transition-colors"
          >
            <span>Standalone /maintenance.html</span>
            <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
          </a>
        </div>
      </section>

      <MediaPickerModal
        open={pickerTarget !== null}
        token={token}
        folder="general"
        onlyImages
        onClose={() => setPickerTarget(null)}
        onSelect={(file) => {
          if (pickerTarget === 'logo') {
            setLogoUrl(file.url);
          } else if (pickerTarget === 'favicon') {
            setFaviconUrl(file.url);
          }
        }}
      />
    </form>
  );
}
