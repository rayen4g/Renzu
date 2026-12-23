import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Loader2,
  Save,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest, isSafeHref } from '../../lib/api';
import { MediaPickerModal } from './MediaPickerModal';
import type { MediaFileItem, SiteSettings } from '../../types/renzu';

const INPUT_CLS =
  'w-full rounded-lg border border-white/12 bg-[#050505] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#FF2020] focus:outline-none';
const LABEL_CLS = 'block text-xs font-medium text-zinc-300 mb-1.5';

type PreviewPlatform = 'google' | 'discord' | 'social';

export function SeoManager({
  settings,
  token,
  onSaved,
  notify,
}: {
  settings: SiteSettings | null;
  token: string;
  onSaved: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [seoTitle, setSeoTitle] = useState(
    settings?.seoTitle || `${settings?.siteTitle || 'RENZU'} — Gaming, Creativity & Technology`
  );
  const [siteDescription, setSiteDescription] = useState(settings?.siteDescription || '');
  const [seoKeywords, setSeoKeywords] = useState(settings?.seoKeywords || '');
  const [seoOgImageUrl, setSeoOgImageUrl] = useState(settings?.seoOgImageUrl || '');
  const [seoCanonicalUrl, setSeoCanonicalUrl] = useState(settings?.seoCanonicalUrl || '');
  const [seoTwitterHandle, setSeoTwitterHandle] = useState(settings?.seoTwitterHandle || '');
  const [seoRobots, setSeoRobots] = useState(settings?.seoRobots || 'index, follow');

  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState<PreviewPlatform>('discord');
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setSeoTitle(settings.seoTitle || `${settings.siteTitle || 'RENZU'} — Gaming, Creativity & Technology`);
    setSiteDescription(settings.siteDescription || '');
    setSeoKeywords(settings.seoKeywords || '');
    setSeoOgImageUrl(settings.seoOgImageUrl || '');
    setSeoCanonicalUrl(settings.seoCanonicalUrl || '');
    setSeoTwitterHandle(settings.seoTwitterHandle || '');
    setSeoRobots(settings.seoRobots || 'index, follow');
  }, [settings]);

  const handleUploadOgImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('folder', 'seo');
      const uploaded = await apiRequest<MediaFileItem>(
        '/api/admin/media/upload',
        { method: 'POST', body: form },
        token
      );
      setSeoOgImageUrl(uploaded.url);
      notify('Share Widget image uploaded to Cloudflare R2. Click Save SEO to publish.');
    } catch (err: any) {
      notify(err.message || 'Failed to upload image to Cloudflare R2.', 'error');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await apiRequest<SiteSettings>(
        '/api/admin/settings',
        {
          method: 'PATCH',
          body: JSON.stringify({
            seoTitle: seoTitle.trim(),
            siteDescription: siteDescription.trim(),
            seoKeywords: seoKeywords.trim(),
            seoOgImageUrl: seoOgImageUrl.trim(),
            seoCanonicalUrl: seoCanonicalUrl.trim(),
            seoTwitterHandle: seoTwitterHandle.trim(),
            seoRobots,
          }),
        },
        token
      );
      if (!saved?.id) throw new Error('Database did not confirm SEO update.');
      await onSaved();
      notify('Pro SEO & Share Widget settings saved to PostgreSQL.');
    } catch (err: any) {
      notify(err.message || 'Failed to save SEO settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const displayOrigin = (() => {
    if (seoCanonicalUrl.trim()) {
      try {
        return new URL(seoCanonicalUrl.trim()).host;
      } catch {
        // fallback below
      }
    }
    return typeof window !== 'undefined' ? window.location.host : 'renzu.platform';
  })();

  const shareControlLink =
    typeof window !== 'undefined' ? `${window.location.origin}/renzu-control` : '/renzu-control';

  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareControlLink);
      setCopiedLink(true);
      notify('RENZU Control link copied. Shared previews will display your Cloudflare R2 widget image.');
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      notify('Unable to copy link.', 'error');
    }
  };

  const titleLen = seoTitle.trim().length;
  const descLen = siteDescription.trim().length;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-white flex items-center gap-2">
            <Globe className="w-5 h-5 text-[#FF2020]" />
            <span>Pro SEO &amp; Social Share Widget Control</span>
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Control how RENZU ranks on Google and upload the exact Cloudflare R2 preview image shown when links (including RENZU Control) are shared on WhatsApp, Discord, X, and Facebook.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'SAVING SEO...' : 'SAVE SEO & WIDGET'}</span>
        </button>
      </div>

      {/* Share Widget Image Control (Cloudflare R2) + Live Card Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-6 rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-display font-bold text-white flex items-center gap-2">
                <Share2 className="w-4 h-4 text-[#FF3B3B]" />
                <span>Share Link Widget Image (OpenGraph / Twitter)</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Recommended: 1200 × 630px PNG, JPG, or WebP stored in Cloudflare R2.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#050505] overflow-hidden">
            <div className="aspect-[1200/630] bg-gradient-to-br from-[#120608] via-[#070709] to-[#050505] flex items-center justify-center relative">
              {seoOgImageUrl && isSafeHref(seoOgImageUrl) ? (
                <img
                  src={seoOgImageUrl}
                  alt="RENZU Social Share Widget Preview"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-zinc-500 p-6 text-center">
                  <ImageIcon className="w-9 h-9 text-zinc-600" />
                  <p className="text-xs font-medium text-zinc-400">No Share Widget image uploaded yet</p>
                  <p className="text-[11px] text-zinc-500">
                    Upload a 1200×630 banner to Cloudflare R2 to customize link previews.
                  </p>
                </div>
              )}
              <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded bg-black/75 border border-white/10 text-[10px] font-mono text-zinc-300">
                1200 × 630 OG CARD
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider cursor-pointer">
              {uploadingImage ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              <span>{uploadingImage ? 'UPLOADING TO R2...' : 'UPLOAD WIDGET PHOTO (R2)'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                onChange={handleUploadOgImage}
                disabled={uploadingImage}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-white/12 bg-[#050505] hover:border-[#FF2020] text-xs text-zinc-200 cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5 text-[#FF3B3B]" />
              <span>Pick from R2</span>
            </button>
            {seoOgImageUrl && (
              <button
                type="button"
                onClick={() => setSeoOgImageUrl('')}
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border border-white/10 text-xs text-zinc-400 hover:text-[#FF3B3B] hover:border-[#FF2020]/40 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div>
            <label className={LABEL_CLS}>Widget Image URL (Cloudflare R2 or HTTPS)</label>
            <input
              className={`${INPUT_CLS} font-mono text-xs`}
              value={seoOgImageUrl}
              onChange={(e) => setSeoOgImageUrl(e.target.value)}
              placeholder="https://... or /api/media/..."
            />
          </div>

          <div className="rounded-lg border border-white/[0.06] bg-[#060608] p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-zinc-300">Shareable RENZU Control Link</p>
              <p className="text-[11px] font-mono text-zinc-500 truncate">{shareControlLink}</p>
            </div>
            <button
              type="button"
              onClick={copyShareUrl}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-white/12 text-[11px] text-zinc-200 hover:border-[#FF2020] cursor-pointer shrink-0"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
            </button>
          </div>
        </div>

        {/* Live Search & Social Card Preview */}
        <div className="xl:col-span-6 rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-6 space-y-4 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-display font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF3B3B]" />
              <span>Live Link Share &amp; Search Preview</span>
            </h3>
            <div className="inline-flex rounded-lg border border-white/10 bg-[#050505] p-0.5 text-[11px]">
              {(
                [
                  { id: 'discord', label: 'Discord / WhatsApp' },
                  { id: 'social', label: 'X / Facebook' },
                  { id: 'google', label: 'Google Search' },
                ] as { id: PreviewPlatform; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPreviewTab(tab.id)}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    previewTab === tab.id ? 'bg-[#FF2020] text-white font-semibold' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center rounded-xl border border-white/[0.06] bg-[#050505] p-5">
            {previewTab === 'google' && (
              <div className="w-full max-w-lg rounded-lg bg-[#0F1014] border border-white/[0.08] p-5 space-y-1.5">
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <span className="w-5 h-5 rounded-full bg-[#FF2020]/20 border border-[#FF2020]/40 flex items-center justify-center text-[10px] font-bold text-[#FF3B3B]">
                    R
                  </span>
                  <div className="leading-tight">
                    <p className="text-zinc-200 font-medium text-xs">{settings?.siteTitle || 'RENZU'}</p>
                    <p className="text-[11px] text-zinc-500">https://{displayOrigin}</p>
                  </div>
                </div>
                <p className="text-base font-medium text-[#8ab4f8] leading-snug pt-1">
                  {seoTitle || 'RENZU — Gaming, Creativity & Technology'}
                </p>
                <p className="text-xs text-zinc-400 leading-relaxed line-clamp-3">
                  {siteDescription ||
                    'Discover gaming content, explore the latest updates, experiment with AI prompts, and explore creative digital projects on RENZU.'}
                </p>
              </div>
            )}

            {previewTab === 'discord' && (
              <div className="w-full max-w-md rounded-lg bg-[#1A1B1F] border-l-4 border-[#FF2020] p-4 space-y-2.5 shadow-xl">
                <p className="text-[11px] text-zinc-400 font-medium">{settings?.siteTitle || 'RENZU'}</p>
                <p className="text-sm font-semibold text-[#58a6ff] leading-snug">
                  {seoTitle || 'RENZU — Gaming, Creativity & Technology'}
                </p>
                <p className="text-xs text-zinc-300 leading-relaxed line-clamp-3">
                  {siteDescription ||
                    'Discover gaming content, explore the latest updates, experiment with AI prompts, and explore creative digital projects on RENZU.'}
                </p>
                {seoOgImageUrl && isSafeHref(seoOgImageUrl) ? (
                  <img
                    src={seoOgImageUrl}
                    alt="Discord embed preview"
                    className="w-full aspect-[1200/630] object-cover rounded-md border border-white/10"
                  />
                ) : (
                  <div className="w-full aspect-[1200/630] rounded-md border border-dashed border-white/15 bg-black/50 flex items-center justify-center text-xs text-zinc-500">
                    Upload widget image to display rich preview
                  </div>
                )}
              </div>
            )}

            {previewTab === 'social' && (
              <div className="w-full max-w-md rounded-xl overflow-hidden border border-white/12 bg-[#111216] shadow-xl">
                {seoOgImageUrl && isSafeHref(seoOgImageUrl) ? (
                  <img
                    src={seoOgImageUrl}
                    alt="Social share card preview"
                    className="w-full aspect-[1200/630] object-cover"
                  />
                ) : (
                  <div className="w-full aspect-[1200/630] bg-black/60 flex items-center justify-center text-xs text-zinc-500">
                    1200 × 630 Share Card Image
                  </div>
                )}
                <div className="p-3.5 space-y-1 border-t border-white/[0.08]">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-500">{displayOrigin}</p>
                  <p className="text-sm font-display font-bold text-white line-clamp-1">
                    {seoTitle || 'RENZU — Gaming, Creativity & Technology'}
                  </p>
                  <p className="text-xs text-zinc-400 line-clamp-2">
                    {siteDescription ||
                      'Discover gaming content, explore the latest updates, experiment with AI prompts, and explore creative digital projects on RENZU.'}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-emerald-400" />
              <span>Schema.org JSON-LD + Dynamic Sitemap active</span>
            </span>
            <div className="flex items-center gap-3">
              <a
                href="/sitemap.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-zinc-300 hover:text-white underline"
              >
                <span>sitemap.xml</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="/robots.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-zinc-300 hover:text-white underline"
              >
                <span>robots.txt</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Core Search Metadata & Indexing Controls */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-6 space-y-5">
        <h3 className="text-sm font-display font-bold text-white">Search Engine Discovery &amp; Metadata</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-zinc-300">Primary SEO Title (Google &amp; Social Headline)</label>
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  titleLen >= 30 && titleLen <= 65 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {titleLen}/60 chars ideal
              </span>
            </div>
            <input
              className={INPUT_CLS}
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
              maxLength={120}
              placeholder="RENZU — Gaming, AI Prompts & Creative Technology"
            />
          </div>

          <div className="md:col-span-2">
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-zinc-300">Meta Description (Search Snippet)</label>
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  descLen >= 110 && descLen <= 165 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {descLen}/160 chars ideal
              </span>
            </div>
            <textarea
              rows={3}
              className={INPUT_CLS}
              value={siteDescription}
              onChange={(e) => setSiteDescription(e.target.value)}
              maxLength={500}
              placeholder="Discover gaming content, explore the latest updates, experiment with AI prompts, and explore creative digital projects on RENZU."
            />
          </div>

          <div className="md:col-span-2">
            <label className={LABEL_CLS}>SEO Keywords (Comma-separated search terms)</label>
            <input
              className={INPUT_CLS}
              value={seoKeywords}
              onChange={(e) => setSeoKeywords(e.target.value)}
              maxLength={500}
              placeholder="RENZU, Renzu platform, gaming news, AI prompts, Gemini, Claude, ChatGPT, creative projects"
            />
          </div>

          <div>
            <label className={LABEL_CLS}>Canonical Public Domain URL (Optional)</label>
            <input
              type="url"
              className={INPUT_CLS}
              value={seoCanonicalUrl}
              onChange={(e) => setSeoCanonicalUrl(e.target.value)}
              placeholder="https://renzu.com"
            />
            <p className="mt-1 text-[11px] text-zinc-500">
              Used for canonical tags, absolute og:image URLs, and sitemap.xml links.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>X / Twitter Handle</label>
              <input
                className={INPUT_CLS}
                value={seoTwitterHandle}
                onChange={(e) => setSeoTwitterHandle(e.target.value)}
                placeholder="@renzu"
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Search Indexing (Robots)</label>
              <select
                className={INPUT_CLS}
                value={seoRobots}
                onChange={(e) => setSeoRobots(e.target.value)}
              >
                <option value="index, follow">index, follow (Recommended)</option>
                <option value="index, nofollow">index, nofollow</option>
                <option value="noindex, follow">noindex, follow</option>
                <option value="noindex, nofollow">noindex, nofollow (Hide from Google)</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <MediaPickerModal
        open={pickerOpen}
        token={token}
        folder="seo"
        onlyImages
        onClose={() => setPickerOpen(false)}
        onSelect={(file) => setSeoOgImageUrl(file.url)}
      />
    </form>
  );
}
