import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  User,
  Users,
} from 'lucide-react';
import { apiRequest, formatBytes, formatDate, isSafeHref, safeJsonParse } from '../../lib/api';
import { VerifiedBadge } from '../../components/Footer';
import {
  AiToolBadges,
  AiToolIcon,
  parseAiTools,
  resolveCatalogEntries,
  type AiToolId,
} from '../../components/AiToolIcons';
import { parseCustomCreators } from '../../components/CustomCreatorsStrip';
import { MediaPickerModal } from './MediaPickerModal';
import {
  TranslationFieldsPanel,
  getTranslationConfig,
  patchTranslationConfig,
  type EditableTranslationLang,
} from './TranslationTabs';
import type {
  ActivityLogItem,
  AiPrompt,
  AiToolItem,
  CategoryItem,
  CreatorProfile,
  CustomCreatorEntry,
  GamingArticle,
  HomepageSection,
  MediaFileItem,
  NewsArticle,
  ProjectItem,
} from '../../types/renzu';

const INPUT_CLS =
  'w-full rounded-lg border border-white/12 bg-[#050505] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#FF2020] focus:outline-none';
const LABEL_CLS = 'block text-xs font-medium text-zinc-300 mb-1.5';

async function uploadImageToCloudflareR2(
  file: File,
  folder: string,
  token: string
): Promise<MediaFileItem> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('folder', folder);
  const uploaded = await apiRequest<MediaFileItem>(
    '/api/admin/media/upload',
    { method: 'POST', body: formData },
    token
  );
  if (!uploaded?.url) {
    throw new Error('Cloudflare R2 upload did not return an asset URL.');
  }
  return uploaded;
}

function CustomCreatorsEditor({
  creators,
  onChange,
  token,
  notify,
  contextLabel,
}: {
  creators: CustomCreatorEntry[];
  onChange: (next: CustomCreatorEntry[]) => void;
  token: string;
  notify: (msg: string, type?: 'success' | 'error') => void;
  contextLabel: string;
}) {
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadImageToCloudflareR2(file, 'creators', token);
      setAvatarUrl(uploaded.url);
      notify('Creator profile photo uploaded to Cloudflare R2.');
    } catch (err: any) {
      notify(err.message || 'Cloudflare R2 photo upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleAdd = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      notify('Please enter the creator name first.', 'error');
      return;
    }
    if (creators.length >= 15) {
      notify('Maximum of 15 creators per entry reached.', 'error');
      return;
    }
    const cleanAvatar = avatarUrl.trim();
    if (cleanAvatar && !isSafeHref(cleanAvatar)) {
      notify('Creator photo URL must be a valid https:// or /api/media/ link.', 'error');
      return;
    }
    const entry: CustomCreatorEntry = {
      id: `cr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmedName,
      avatarUrl: cleanAvatar,
      role: role.trim() || undefined,
    };
    onChange([...creators, entry]);
    setName('');
    setRole('');
    setAvatarUrl('');
  };

  const handleRemove = (id: string) => {
    onChange(creators.filter((c) => c.id !== id));
  };

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#060608] p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-[#FF3B3B] shrink-0" />
          <div>
            <p className="text-xs font-display font-semibold tracking-wider text-white uppercase">
              {contextLabel} Creators (Open to Anyone — Not Restricted to RENZU Team)
            </p>
            <p className="text-[11px] text-zinc-400">
              Add independent creators with their name and profile photo (uploaded directly to Cloudflare R2) or remove them anytime.
            </p>
          </div>
        </div>
        <span className="text-[11px] font-mono text-zinc-400">{creators.length}/15 creators</span>
      </div>

      {creators.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {creators.map((creator) => (
            <div
              key={creator.id}
              className="flex items-center justify-between gap-2.5 rounded-lg border border-white/[0.08] bg-[#0B0B0D] px-3 py-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full overflow-hidden border border-white/15 bg-zinc-900 flex items-center justify-center shrink-0">
                  {creator.avatarUrl ? (
                    <img
                      src={creator.avatarUrl}
                      alt={creator.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-4 h-4 text-zinc-500" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">{creator.name}</p>
                  {creator.role && (
                    <p className="text-[10px] text-zinc-400 truncate">{creator.role}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleRemove(creator.id)}
                aria-label={`Remove creator ${creator.name}`}
                className="p-1.5 rounded-md text-zinc-400 hover:text-[#FF3B3B] hover:bg-[#FF2020]/10 transition-colors shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-1 items-end">
        <div className="md:col-span-3">
          <label className="block text-[11px] text-zinc-400 mb-1">Creator Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Alex Studio"
            className="w-full h-9 rounded-lg border border-white/12 bg-[#050505] px-3 text-xs text-white placeholder:text-zinc-600 focus:border-[#FF2020] focus:outline-none"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-[11px] text-zinc-400 mb-1">Role (Optional)</label>
          <input
            type="text"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="e.g. Developer, Modder"
            className="w-full h-9 rounded-lg border border-white/12 bg-[#050505] px-3 text-xs text-white placeholder:text-zinc-600 focus:border-[#FF2020] focus:outline-none"
          />
        </div>
        <div className="md:col-span-4">
          <label className="block text-[11px] text-zinc-400 mb-1">Profile Photo (Cloudflare R2)</label>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="Upload to R2 or pick image"
              className="w-full h-9 rounded-lg border border-white/12 bg-[#050505] px-2.5 text-xs text-white placeholder:text-zinc-600 focus:border-[#FF2020] focus:outline-none"
            />
            <label
              className={`h-9 px-2.5 rounded-lg border border-white/12 bg-white/[0.03] hover:border-[#FF2020] text-[11px] text-zinc-200 inline-flex items-center gap-1 shrink-0 ${
                uploading ? 'opacity-60 cursor-wait' : 'cursor-pointer'
              }`}
              title="Upload photo directly to Cloudflare R2"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF3B3B]" /> : <Upload className="w-3.5 h-3.5 text-[#FF3B3B]" />}
              <span>R2</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                onChange={handleUploadPhoto}
                disabled={uploading}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="h-9 px-2.5 rounded-lg border border-white/12 text-[11px] text-zinc-300 hover:border-[#FF2020] shrink-0 cursor-pointer"
            >
              Pick
            </button>
          </div>
        </div>
        <div className="md:col-span-2">
          <button
            type="button"
            onClick={handleAdd}
            disabled={!name.trim() || uploading}
            className="w-full h-9 px-3 rounded-lg bg-[#FF2020]/15 border border-[#FF2020]/45 hover:bg-[#FF2020]/25 disabled:opacity-40 text-xs font-display font-bold tracking-wider text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>ADD</span>
          </button>
        </div>
      </div>

      <MediaPickerModal
        open={pickerOpen}
        token={token}
        folder="creators"
        onlyImages
        onClose={() => setPickerOpen(false)}
        onSelect={(file) => setAvatarUrl(file.url)}
      />
    </div>
  );
}

const AI_MODELS = [
  'GEMINI',
  'NANO BANANA PRO',
  'GPT IMAGE',
  'MIDJOURNEY',
  'FLUX',
  'STABLE DIFFUSION',
  'OTHER',
];

function toDateInputValue(iso?: string | null): string {
  if (!iso) return new Date().toISOString().slice(0, 10);
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString().slice(0, 10);
  return parsed.toISOString().slice(0, 10);
}

function InlineCategoryAdder({
  type,
  token,
  onCreated,
  notify,
}: {
  type: 'news' | 'gaming' | 'ai' | 'projects';
  token: string;
  onCreated: (name: string) => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [nameFr, setNameFr] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAdd = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      const translationsJson = JSON.stringify({
        ar: nameAr.trim() ? { name: nameAr.trim() } : {},
        fr: nameFr.trim() ? { name: nameFr.trim() } : {},
      });
      const created = await apiRequest<CategoryItem>(
        `/api/admin/categories/${type}`,
        { method: 'POST', body: JSON.stringify({ name: trimmed, translationsJson }) },
        token
      );
      if (!created?.id) {
        throw new Error('Database did not confirm the new category.');
      }
      await onCreated(created.name);
      setName('');
      setNameAr('');
      setNameFr('');
      setOpen(false);
      notify(`Category "${created.name}" saved to PostgreSQL.`);
    } catch (err: any) {
      notify(err.message || 'Failed to add category.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1.5 text-[11px] text-[#FF3B3B] hover:text-white transition-colors"
      >
        + Add category
      </button>
    );
  }

  return (
    <div className="mt-2 space-y-1.5 rounded-lg border border-white/10 bg-[#070709] p-2">
      <div className="flex gap-1.5">
        <input
          className="flex-1 rounded-lg border border-white/12 bg-[#050505] px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-600 focus:border-[#FF2020] focus:outline-none"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Category name (EN)"
        />
        <button
          type="button"
          disabled={saving || !name.trim()}
          onClick={handleAdd}
          className="px-2.5 py-1.5 rounded-lg bg-[#FF2020] hover:bg-[#e01919] disabled:opacity-50 text-white text-[11px] font-display font-bold"
        >
          {saving ? '...' : 'ADD'}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setName('');
            setNameAr('');
            setNameFr('');
          }}
          className="px-2 py-1.5 rounded-lg border border-white/12 text-[11px] text-zinc-400 hover:text-white"
        >
          Cancel
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <input
          dir="rtl"
          className="rounded-lg border border-white/10 bg-[#050505] px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-600 focus:border-[#FF2020] focus:outline-none"
          value={nameAr}
          onChange={(e) => setNameAr(e.target.value)}
          placeholder="الاسم بالعربية (AR)"
        />
        <input
          className="rounded-lg border border-white/10 bg-[#050505] px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-600 focus:border-[#FF2020] focus:outline-none"
          value={nameFr}
          onChange={(e) => setNameFr(e.target.value)}
          placeholder="Nom en français (FR)"
        />
      </div>
    </div>
  );
}

// ============================================================================
// 1. OVERVIEW PANEL
// ============================================================================

export function OverviewPanel({
  overview,
}: {
  overview: {
    stats: Record<string, number>;
    distribution: { label: string; published: number; drafts: number }[];
    recentActivity: ActivityLogItem[];
  } | null;
}) {
  if (!overview) {
    return <div className="py-12 text-center text-sm text-zinc-400">Loading analytics...</div>;
  }

  const statCards = [
    { label: 'Published News', value: overview.stats.publishedArticles, sub: `${overview.stats.totalNews} total` },
    { label: 'Gaming Posts', value: overview.stats.gamingPosts, sub: `${overview.stats.totalGaming} total` },
    { label: 'AI Prompts', value: overview.stats.aiPrompts, sub: `${overview.stats.totalPrompts} total` },
    { label: 'Projects', value: overview.stats.projects, sub: `${overview.stats.totalProjects} total` },
    { label: 'Creators', value: overview.stats.creators, sub: 'Team profiles' },
    { label: 'Drafts', value: overview.stats.drafts, sub: 'Unpublished items' },
  ];

  const maxBar = Math.max(
    1,
    ...overview.distribution.map((d) => d.published + d.drafts)
  );

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-5 space-y-2"
          >
            <p className="text-xs text-zinc-400">{card.label}</p>
            <p className="text-3xl font-display font-bold text-white tabular-nums">{card.value}</p>
            <p className="text-[11px] text-zinc-500 tabular-nums">{card.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Content Distribution Chart */}
        <div className="lg:col-span-7 rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-display font-bold text-white">Content Distribution</h2>
              <p className="text-xs text-zinc-400">Published vs. draft records across PostgreSQL tables</p>
            </div>
            <span className="text-xs font-mono text-zinc-400 tabular-nums">
              {overview.stats.mediaCount} files · {formatBytes(overview.stats.totalMediaBytes)}
            </span>
          </div>

          <div className="space-y-4">
            {overview.distribution.map((row) => {
              const pubPct = Math.round((row.published / maxBar) * 100);
              const draftPct = Math.round((row.drafts / maxBar) * 100);
              return (
                <div key={row.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-200">{row.label}</span>
                    <span className="font-mono tabular-nums text-zinc-400">
                      {row.published} published · {row.drafts} draft
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-white/[0.05] overflow-hidden flex">
                    <div
                      className="h-full bg-[#FF2020] transition-all duration-300"
                      style={{ width: `${pubPct}%` }}
                    />
                    <div
                      className="h-full bg-zinc-600 transition-all duration-300"
                      style={{ width: `${draftPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Activity Log */}
        <div className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-6 space-y-4">
          <div>
            <h2 className="text-base font-display font-bold text-white">Recent Activity</h2>
            <p className="text-xs text-zinc-400">Latest publishing and configuration events</p>
          </div>
          {overview.recentActivity.length === 0 ? (
            <p className="text-xs text-zinc-500 py-6 text-center">No administrative actions recorded yet.</p>
          ) : (
            <ul className="divide-y divide-white/[0.06] max-h-72 overflow-y-auto">
              {overview.recentActivity.map((log) => (
                <li key={log.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="text-zinc-200 font-medium truncate">
                      <span className="text-[#FF3B3B] capitalize">{log.action}</span> {log.entityType}:{' '}
                      {log.entityTitle}
                    </p>
                    <p className="text-zinc-500 mt-0.5">{log.actor}</p>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-500 tabular-nums shrink-0">
                    {formatDate(log.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. HOMEPAGE MANAGER
// ============================================================================

export function HomepageManager({
  sections,
  token,
  onSaved,
  notify,
}: {
  sections: HomepageSection[];
  token: string;
  onSaved: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [draft, setDraft] = useState<HomepageSection[]>(() =>
    [...sections].sort((a, b) => a.sortOrder - b.sortOrder)
  );
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [trConfigLang, setTrConfigLang] = useState<EditableTranslationLang>('ar');

  useEffect(() => {
    setDraft([...sections].sort((a, b) => a.sortOrder - b.sortOrder));
  }, [sections]);

  const updateSection = (key: string, patch: Partial<HomepageSection>) => {
    setDraft((prev) => prev.map((s) => (s.sectionKey === key ? { ...s, ...patch } : s)));
  };

  const updateConfig = (key: string, patch: Record<string, any>) => {
    setDraft((prev) =>
      prev.map((s) => {
        if (s.sectionKey !== key) return s;
        const curr = safeJsonParse<Record<string, any>>(s.configJson, {});
        return { ...s, configJson: JSON.stringify({ ...curr, ...patch }) };
      })
    );
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draft.length) return;
    const next = [...draft];
    const [removed] = next.splice(idx, 1);
    next.splice(target, 0, removed);
    setDraft(next.map((s, i) => ({ ...s, sortOrder: i })));
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      const res = await apiRequest<{ sections?: HomepageSection[] }>(
        '/api/admin/homepage',
        { method: 'PUT', body: JSON.stringify({ sections: draft }) },
        token
      );
      if (!Array.isArray(res?.sections)) {
        throw new Error('Database did not confirm homepage persistence.');
      }
      await onSaved();
      notify('Homepage layout and copy saved to PostgreSQL.');
    } catch (err: any) {
      notify(err.message || 'Failed to save homepage.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-white">Homepage Sections &amp; Ordering</h2>
          <p className="text-xs text-zinc-400">Edit Hero, About, feature cards, visibility, and section order.</p>
        </div>
        <button
          type="button"
          onClick={saveAll}
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider transition-colors"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'PUBLISHING...' : 'PUBLISH HOMEPAGE'}</span>
        </button>
      </div>

      <div className="space-y-5">
        {draft.map((sec, idx) => {
          const cfg = safeJsonParse<Record<string, any>>(sec.configJson, {});
          return (
            <div key={sec.sectionKey} className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.06]">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-[#FF3B3B]">0{idx + 1}</span>
                  <h3 className="text-sm font-display font-bold text-white uppercase tracking-wider">
                    {sec.sectionKey} Section
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-2 text-xs text-zinc-300 mr-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sec.visible}
                      onChange={(e) => updateSection(sec.sectionKey, { visible: e.target.checked })}
                      className="accent-[#FF2020]"
                    />
                    <span>Visible</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => move(idx, -1)}
                    disabled={idx === 0}
                    aria-label="Move up"
                    className="p-1.5 rounded border border-white/10 text-zinc-400 hover:text-white disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(idx, 1)}
                    disabled={idx === draft.length - 1}
                    aria-label="Move down"
                    className="p-1.5 rounded border border-white/10 text-zinc-400 hover:text-white disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLS}>Section Title</label>
                  <input
                    className={INPUT_CLS}
                    value={sec.title}
                    onChange={(e) => updateSection(sec.sectionKey, { title: e.target.value })}
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>Subtitle</label>
                  <input
                    className={INPUT_CLS}
                    value={sec.subtitle || ''}
                    onChange={(e) => updateSection(sec.sectionKey, { subtitle: e.target.value })}
                  />
                </div>
              </div>

              {(sec.sectionKey === 'hero' || sec.sectionKey === 'about') && (
                <div>
                  <label className={LABEL_CLS}>Description</label>
                  <textarea
                    rows={2}
                    className={INPUT_CLS}
                    value={sec.description || ''}
                    onChange={(e) => updateSection(sec.sectionKey, { description: e.target.value })}
                  />
                </div>
              )}

              {sec.sectionKey === 'hero' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className={LABEL_CLS}>Primary CTA Label</label>
                    <input
                      className={INPUT_CLS}
                      value={cfg.primaryCtaLabel || ''}
                      onChange={(e) => updateConfig('hero', { primaryCtaLabel: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>Primary CTA Route / URL</label>
                    <input
                      className={INPUT_CLS}
                      value={cfg.primaryCtaUrl || ''}
                      onChange={(e) => updateConfig('hero', { primaryCtaUrl: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>Secondary CTA Label</label>
                    <input
                      className={INPUT_CLS}
                      value={cfg.secondaryCtaLabel || ''}
                      onChange={(e) => updateConfig('hero', { secondaryCtaLabel: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>Secondary CTA Route / URL</label>
                    <input
                      className={INPUT_CLS}
                      value={cfg.secondaryCtaUrl || ''}
                      onChange={(e) => updateConfig('hero', { secondaryCtaUrl: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className={LABEL_CLS}>Hero Background Image</label>
                    <div className="flex gap-2">
                      <input
                        className={INPUT_CLS}
                        value={cfg.backgroundImage || ''}
                        onChange={(e) => updateConfig('hero', { backgroundImage: e.target.value })}
                      />
                      <button
                        type="button"
                        onClick={() => setPickerOpen(true)}
                        className="px-3.5 rounded-lg border border-white/12 bg-white/[0.04] hover:border-[#FF2020] text-xs text-zinc-200 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Media</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {sec.sectionKey === 'about' && Array.isArray(cfg.cards) && (
                <div className="space-y-3 pt-2">
                  <p className="text-xs font-medium text-zinc-300">Feature Cards</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {cfg.cards.map((card: any, cIdx: number) => (
                      <div key={cIdx} className="p-3.5 rounded-lg border border-white/[0.07] bg-[#060608] space-y-2">
                        <input
                          className={INPUT_CLS}
                          value={card.title || ''}
                          onChange={(e) => {
                            const nextCards = [...cfg.cards];
                            nextCards[cIdx] = { ...card, title: e.target.value };
                            updateConfig('about', { cards: nextCards });
                          }}
                          placeholder="Card title"
                        />
                        <textarea
                          rows={2}
                          className={INPUT_CLS}
                          value={card.description || ''}
                          onChange={(e) => {
                            const nextCards = [...cfg.cards];
                            nextCards[cIdx] = { ...card, description: e.target.value };
                            updateConfig('about', { cards: nextCards });
                          }}
                          placeholder="Card description"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <TranslationFieldsPanel
                title={`${sec.sectionKey} Section — Arabic (AR) & French (FR)`}
                translationsJson={sec.translationsJson}
                onChange={(nextJson) => updateSection(sec.sectionKey, { translationsJson: nextJson })}
                fields={[
                  { key: 'title', label: 'Section Title' },
                  { key: 'subtitle', label: 'Subtitle' },
                  ...(sec.sectionKey === 'hero' || sec.sectionKey === 'about'
                    ? [{ key: 'description', label: 'Description', type: 'textarea' as const, rows: 2 }]
                    : []),
                ]}
              />

              {(sec.sectionKey === 'hero' || (sec.sectionKey === 'about' && Array.isArray(cfg.cards))) && (() => {
                const trCfg = getTranslationConfig(sec.translationsJson, trConfigLang);
                return (
                  <div className="rounded-xl border border-white/[0.06] bg-[#060608] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-display font-semibold tracking-wider text-zinc-400 uppercase">
                        {sec.sectionKey === 'hero' ? 'Hero CTA Button Translations' : 'Feature Cards Translations'}
                      </span>
                      <div className="inline-flex items-center rounded-md border border-white/10 bg-[#050505] p-0.5">
                        {(['ar', 'fr'] as const).map((lng) => (
                          <button
                            key={lng}
                            type="button"
                            onClick={() => setTrConfigLang(lng)}
                            className={`px-2.5 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                              trConfigLang === lng ? 'bg-[#FF2020] text-white' : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            {lng === 'ar' ? 'العربية (AR)' : 'Français (FR)'}
                          </button>
                        ))}
                      </div>
                    </div>
                    {sec.sectionKey === 'hero' ? (
                      <div dir={trConfigLang === 'ar' ? 'rtl' : 'ltr'} className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <input
                          className={INPUT_CLS}
                          value={trCfg.primaryCtaLabel || ''}
                          onChange={(e) =>
                            updateSection('hero', {
                              translationsJson: patchTranslationConfig(sec.translationsJson, trConfigLang, {
                                primaryCtaLabel: e.target.value,
                              }),
                            })
                          }
                          placeholder={`Primary CTA (${trConfigLang.toUpperCase()})`}
                        />
                        <input
                          className={INPUT_CLS}
                          value={trCfg.secondaryCtaLabel || ''}
                          onChange={(e) =>
                            updateSection('hero', {
                              translationsJson: patchTranslationConfig(sec.translationsJson, trConfigLang, {
                                secondaryCtaLabel: e.target.value,
                              }),
                            })
                          }
                          placeholder={`Secondary CTA (${trConfigLang.toUpperCase()})`}
                        />
                      </div>
                    ) : (
                      <div dir={trConfigLang === 'ar' ? 'rtl' : 'ltr'} className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {cfg.cards.map((baseCard: any, cIdx: number) => {
                          const trCards = Array.isArray(trCfg.cards) ? trCfg.cards : [];
                          const trCard = trCards[cIdx] || {};
                          return (
                            <div key={cIdx} className="p-3 rounded-lg border border-white/[0.06] bg-[#0B0B0D] space-y-2">
                              <input
                                className={INPUT_CLS}
                                value={trCard.title || ''}
                                onChange={(e) => {
                                  const nextCards = cfg.cards.map((_: any, i: number) => ({ ...(trCards[i] || {}) }));
                                  nextCards[cIdx] = { ...nextCards[cIdx], title: e.target.value };
                                  updateSection('about', {
                                    translationsJson: patchTranslationConfig(sec.translationsJson, trConfigLang, {
                                      cards: nextCards,
                                    }),
                                  });
                                }}
                                placeholder={`${baseCard.title || 'Card'} (${trConfigLang.toUpperCase()})`}
                              />
                              <textarea
                                rows={2}
                                className={INPUT_CLS}
                                value={trCard.description || ''}
                                onChange={(e) => {
                                  const nextCards = cfg.cards.map((_: any, i: number) => ({ ...(trCards[i] || {}) }));
                                  nextCards[cIdx] = { ...nextCards[cIdx], description: e.target.value };
                                  updateSection('about', {
                                    translationsJson: patchTranslationConfig(sec.translationsJson, trConfigLang, {
                                      cards: nextCards,
                                    }),
                                  });
                                }}
                                placeholder={`Card description (${trConfigLang.toUpperCase()})`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>

      <MediaPickerModal
        open={pickerOpen}
        token={token}
        folder="hero"
        onlyImages
        onClose={() => setPickerOpen(false)}
        onSelect={(file) => updateConfig('hero', { backgroundImage: file.url })}
      />
    </div>
  );
}

// ============================================================================
// 3. NEWS & BLOG MANAGER
// ============================================================================

export function NewsManager({
  items,
  categories,
  token,
  onSaved,
  notify,
}: {
  items: NewsArticle[];
  categories: CategoryItem[];
  token: string;
  onSaved: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const defaultCategory = categories[0]?.name || 'Gaming News';
  const createEmptyForm = () => ({
    id: 0,
    title: '',
    slug: '',
    excerpt: '',
    content: '',
    coverImage: '',
    category: defaultCategory,
    tags: '',
    author: 'RENZU Editorial',
    status: 'published' as 'draft' | 'published' | 'archived',
    featured: false,
    publishedAt: toDateInputValue(),
    translationsJson: '{}',
  });

  const [editing, setEditing] = useState<ReturnType<typeof createEmptyForm> | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const categoryOptions = Array.from(
    new Set([
      ...categories.map((c) => c.name),
      ...(editing?.category ? [editing.category] : []),
    ])
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const payload = {
        ...editing,
        publishedAt: editing.publishedAt ? new Date(`${editing.publishedAt}T12:00:00.000Z`).toISOString() : undefined,
      };
      if (editing.id) {
        const saved = await apiRequest<NewsArticle>(
          `/api/admin/news/${editing.id}`,
          { method: 'PUT', body: JSON.stringify(payload) },
          token
        );
        if (!saved?.id) throw new Error('Database did not confirm article update.');
        await onSaved();
        setEditing(null);
        notify('News article updated in PostgreSQL.');
      } else {
        const saved = await apiRequest<NewsArticle>(
          '/api/admin/news',
          { method: 'POST', body: JSON.stringify(payload) },
          token
        );
        if (!saved?.id) throw new Error('Database did not confirm article creation.');
        await onSaved();
        setEditing(null);
        notify('News article saved to PostgreSQL.');
      }
    } catch (err: any) {
      notify(err.message || 'Failed to save article.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number, title: string) => {
    try {
      const res = await apiRequest<{ ok?: boolean }>(`/api/admin/news/${id}`, { method: 'DELETE' }, token);
      if (!res?.ok) throw new Error('Database did not confirm article deletion.');
      await onSaved();
      notify(`Deleted "${title}" from PostgreSQL.`);
    } catch (err: any) {
      notify(err.message || 'Delete failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-white">News &amp; Editorial Articles</h2>
          <p className="text-xs text-zinc-400">Create, edit, draft, feature, or remove news stories.</p>
        </div>
        <button
          type="button"
          onClick={() => setEditing(createEmptyForm())}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider"
        >
          <Plus className="w-4 h-4" />
          <span>NEW ARTICLE</span>
        </button>
      </div>

      {editing && (
        <form onSubmit={handleSave} className="rounded-xl border border-[#FF2020]/35 bg-[#0B0B0D] p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
            <h3 className="text-sm font-display font-bold text-white">
              {editing.id ? 'Edit News Article' : 'Create News Article'}
            </h3>
            <button type="button" onClick={() => setEditing(null)} className="text-xs text-zinc-400 hover:text-white">
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Title *</label>
              <input
                required
                className={INPUT_CLS}
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Category</label>
              <select
                className={INPUT_CLS}
                value={editing.category}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
              >
                {(categoryOptions.length > 0 ? categoryOptions : ['Gaming News']).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <InlineCategoryAdder
                type="news"
                token={token}
                notify={notify}
                onCreated={async (createdName) => {
                  await onSaved();
                  setEditing((prev) => (prev ? { ...prev, category: createdName } : prev));
                }}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Cover Image URL</label>
              <div className="flex gap-2">
                <input
                  className={INPUT_CLS}
                  value={editing.coverImage}
                  onChange={(e) => setEditing({ ...editing, coverImage: e.target.value })}
                  placeholder="/api/media/... or https://..."
                />
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="px-3 rounded-lg border border-white/12 text-xs text-zinc-200 hover:border-[#FF2020] shrink-0"
                >
                  Pick
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={LABEL_CLS}>Status</label>
                <select
                  className={INPUT_CLS}
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value as any })}
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>Publication Date</label>
                <input
                  type="date"
                  className={INPUT_CLS}
                  value={editing.publishedAt}
                  onChange={(e) => setEditing({ ...editing, publishedAt: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Author</label>
                <input
                  className={INPUT_CLS}
                  value={editing.author}
                  onChange={(e) => setEditing({ ...editing, author: e.target.value })}
                />
              </div>
            </div>
          </div>
          <div>
            <label className={LABEL_CLS}>Short Excerpt</label>
            <textarea
              rows={2}
              className={INPUT_CLS}
              value={editing.excerpt}
              onChange={(e) => setEditing({ ...editing, excerpt: e.target.value })}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Full Article Content *</label>
            <textarea
              required
              rows={7}
              className={INPUT_CLS}
              value={editing.content}
              onChange={(e) => setEditing({ ...editing, content: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div>
              <label className={LABEL_CLS}>Tags (comma-separated)</label>
              <input
                className={INPUT_CLS}
                value={editing.tags}
                onChange={(e) => setEditing({ ...editing, tags: e.target.value })}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={editing.featured}
                onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
                className="accent-[#FF2020]"
              />
              <span>Mark as Featured Article</span>
            </label>
          </div>
          <TranslationFieldsPanel
            translationsJson={editing.translationsJson}
            onChange={(nextJson) => setEditing({ ...editing, translationsJson: nextJson })}
            fields={[
              { key: 'title', label: 'Title' },
              { key: 'category', label: 'Category Label' },
              { key: 'excerpt', label: 'Short Excerpt', type: 'textarea', rows: 2 },
              { key: 'content', label: 'Full Article Content', type: 'textarea', rows: 6 },
              { key: 'tags', label: 'Tags (comma-separated)' },
            ]}
          />
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 rounded-lg border border-white/12 text-xs text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider"
            >
              {saving ? 'SAVING...' : 'SAVE & PUBLISH'}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-white/[0.08] text-xs text-zinc-400">
            <tr>
              <th className="py-3.5 px-4 font-medium">Title</th>
              <th className="py-3.5 px-4 font-medium">Category</th>
              <th className="py-3.5 px-4 font-medium">Status</th>
              <th className="py-3.5 px-4 font-medium">Published</th>
              <th className="py-3.5 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {items.map((item) => (
              <tr key={item.id} className="hover:bg-white/[0.02]">
                <td className="py-3.5 px-4 font-medium text-white max-w-xs truncate">
                  {item.title}
                  {item.isSample && <span className="ml-2 text-[11px] text-zinc-500">(Sample)</span>}
                </td>
                <td className="py-3.5 px-4 text-zinc-400 text-xs">{item.category}</td>
                <td className="py-3.5 px-4 text-xs capitalize">
                  <span className={item.status === 'published' ? 'text-emerald-400' : 'text-amber-400'}>
                    {item.status}
                  </span>
                </td>
                <td className="py-3.5 px-4 text-xs text-zinc-400 tabular-nums">{formatDate(item.publishedAt)}</td>
                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        id: item.id,
                        title: item.title,
                        slug: item.slug,
                        excerpt: item.excerpt,
                        content: item.content,
                        coverImage: item.coverImage || '',
                        category: item.category,
                        tags: item.tags,
                        author: item.author,
                        status: item.status,
                        featured: item.featured,
                        publishedAt: toDateInputValue(item.publishedAt),
                        translationsJson: item.translationsJson || '{}',
                      })
                    }
                    className="p-1.5 text-zinc-400 hover:text-white mr-1"
                    aria-label="Edit article"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id, item.title)}
                    className="p-1.5 text-zinc-400 hover:text-[#FF2020]"
                    aria-label="Delete article"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <MediaPickerModal
        open={pickerOpen}
        token={token}
        folder="news"
        onlyImages
        onClose={() => setPickerOpen(false)}
        onSelect={(file) => editing && setEditing({ ...editing, coverImage: file.url })}
      />
    </div>
  );
}

// ============================================================================
// 4. GAMING MANAGER
// ============================================================================

export function GamingManager({
  items,
  categories,
  token,
  onSaved,
  notify,
}: {
  items: GamingArticle[];
  categories: CategoryItem[];
  token: string;
  onSaved: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const createEmptyForm = () => ({
    id: 0,
    title: '',
    slug: '',
    description: '',
    content: '',
    coverImage: '',
    galleryText: '',
    category: categories[0]?.name || 'Gaming News',
    tags: '',
    author: 'RENZU Gaming Desk',
    externalUrl: '',
    downloadUrl: '',
    mediaFileId: null as number | null,
    downloadButtonText: '',
    ctaLabel: 'VISIT OFFICIAL WEBSITE',
    secondaryCtaLabel: '',
    secondaryCtaUrl: '',
    status: 'published' as 'draft' | 'published' | 'archived',
    featured: false,
    publishedAt: toDateInputValue(),
    customCreators: [] as CustomCreatorEntry[],
    translationsJson: '{}',
  });

  const [editing, setEditing] = useState<ReturnType<typeof createEmptyForm> | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'cover' | 'file' | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const payload = {
        ...editing,
        customCreatorsJson: JSON.stringify(editing.customCreators),
        publishedAt: editing.publishedAt ? new Date(`${editing.publishedAt}T12:00:00.000Z`).toISOString() : undefined,
        galleryJson: editing.galleryText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      if (editing.id) {
        const saved = await apiRequest<GamingArticle>(
          `/api/admin/gaming/${editing.id}`,
          { method: 'PUT', body: JSON.stringify(payload) },
          token
        );
        if (!saved?.id) throw new Error('Database did not confirm gaming post update.');
        await onSaved();
        setEditing(null);
        notify('Gaming post updated in PostgreSQL.');
      } else {
        const saved = await apiRequest<GamingArticle>(
          '/api/admin/gaming',
          { method: 'POST', body: JSON.stringify(payload) },
          token
        );
        if (!saved?.id) throw new Error('Database did not confirm gaming post creation.');
        await onSaved();
        setEditing(null);
        notify('Gaming post saved to PostgreSQL.');
      }
    } catch (err: any) {
      notify(err.message || 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number, title: string) => {
    try {
      const res = await apiRequest<{ ok?: boolean }>(`/api/admin/gaming/${id}`, { method: 'DELETE' }, token);
      if (!res?.ok) throw new Error('Database did not confirm gaming post deletion.');
      await onSaved();
      notify(`Deleted "${title}" from PostgreSQL.`);
    } catch (err: any) {
      notify(err.message || 'Delete failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-white">Gaming Zone Manager</h2>
          <p className="text-xs text-zinc-400">Manage featured games, guides, updates, galleries, and official links.</p>
        </div>
        <button
          type="button"
          onClick={() => setEditing(createEmptyForm())}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider"
        >
          <Plus className="w-4 h-4" />
          <span>NEW GAMING POST</span>
        </button>
      </div>

      {editing && (
        <form onSubmit={handleSave} className="rounded-xl border border-[#FF2020]/35 bg-[#0B0B0D] p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
            <h3 className="text-sm font-display font-bold text-white">
              {editing.id ? 'Edit Gaming Post' : 'Create Gaming Post'}
            </h3>
            <button type="button" onClick={() => setEditing(null)} className="text-xs text-zinc-400 hover:text-white">
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Title *</label>
              <input
                required
                className={INPUT_CLS}
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Category</label>
              <select
                className={INPUT_CLS}
                value={editing.category}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <InlineCategoryAdder
                type="gaming"
                token={token}
                notify={notify}
                onCreated={async (createdName) => {
                  await onSaved();
                  setEditing((prev) => (prev ? { ...prev, category: createdName } : prev));
                }}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Cover Image</label>
              <div className="flex gap-2">
                <input
                  className={INPUT_CLS}
                  value={editing.coverImage}
                  onChange={(e) => setEditing({ ...editing, coverImage: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setPickerTarget('cover')}
                  className="px-3 rounded-lg border border-white/12 text-xs text-zinc-200 hover:border-[#FF2020] shrink-0"
                >
                  Pick
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={LABEL_CLS}>Status</label>
                <select
                  className={INPUT_CLS}
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value as any })}
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>Publication Date</label>
                <input
                  type="date"
                  className={INPUT_CLS}
                  value={editing.publishedAt}
                  onChange={(e) => setEditing({ ...editing, publishedAt: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Primary CTA Label</label>
                <select
                  className={INPUT_CLS}
                  value={editing.ctaLabel}
                  onChange={(e) => setEditing({ ...editing, ctaLabel: e.target.value })}
                >
                  {['VISIT OFFICIAL WEBSITE', 'PLAY NOW', 'DOWNLOAD', 'LEARN MORE'].map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className={LABEL_CLS}>Official External URL</label>
              <input
                className={INPUT_CLS}
                value={editing.externalUrl}
                onChange={(e) => setEditing({ ...editing, externalUrl: e.target.value })}
                placeholder="https://..."
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Downloadable File or External Download URL</label>
              <div className="flex gap-2">
                <input
                  className={INPUT_CLS}
                  value={editing.downloadUrl}
                  onChange={(e) =>
                    setEditing({ ...editing, downloadUrl: e.target.value, mediaFileId: null })
                  }
                  placeholder="Attach uploaded file or paste download URL"
                />
                <button
                  type="button"
                  onClick={() => setPickerTarget('file')}
                  className="px-3.5 rounded-lg border border-white/12 text-xs text-zinc-200 hover:border-[#FF2020] shrink-0 inline-flex items-center gap-1.5"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>Attach File</span>
                </button>
              </div>
            </div>
            <div className="md:col-span-2">
              <label className={LABEL_CLS}>Download Button Text (Optional Override)</label>
              <input
                className={INPUT_CLS}
                value={editing.downloadButtonText}
                onChange={(e) => setEditing({ ...editing, downloadButtonText: e.target.value })}
                placeholder="DOWNLOAD NOW (leave blank to use site default)"
              />
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>Short Description</label>
            <textarea
              rows={2}
              className={INPUT_CLS}
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            />
          </div>

          <div>
            <label className={LABEL_CLS}>Full Article Content *</label>
            <textarea
              required
              rows={6}
              className={INPUT_CLS}
              value={editing.content}
              onChange={(e) => setEditing({ ...editing, content: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Gallery Image URLs (one per line)</label>
              <textarea
                rows={2}
                className={INPUT_CLS}
                value={editing.galleryText}
                onChange={(e) => setEditing({ ...editing, galleryText: e.target.value })}
              />
            </div>
            <div className="space-y-3">
              <div>
                <label className={LABEL_CLS}>Tags (comma-separated)</label>
                <input
                  className={INPUT_CLS}
                  value={editing.tags}
                  onChange={(e) => setEditing({ ...editing, tags: e.target.value })}
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.featured}
                  onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
                  className="accent-[#FF2020]"
                />
                <span>Feature as Gaming Zone Hero Banner</span>
              </label>
            </div>
          </div>

          <CustomCreatorsEditor
            creators={editing.customCreators}
            onChange={(next) => setEditing({ ...editing, customCreators: next })}
            token={token}
            notify={notify}
            contextLabel="Gaming Entry"
          />

          <TranslationFieldsPanel
            translationsJson={editing.translationsJson}
            onChange={(nextJson) => setEditing({ ...editing, translationsJson: nextJson })}
            fields={[
              { key: 'title', label: 'Title' },
              { key: 'category', label: 'Category Label' },
              { key: 'downloadButtonText', label: 'Download Button Text' },
              { key: 'ctaLabel', label: 'Primary CTA Label' },
              { key: 'secondaryCtaLabel', label: 'Secondary CTA Label' },
              { key: 'description', label: 'Short Description', type: 'textarea', rows: 2 },
              { key: 'content', label: 'Full Article Content', type: 'textarea', rows: 6 },
              { key: 'tags', label: 'Tags (comma-separated)' },
            ]}
          />

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 rounded-lg border border-white/12 text-xs text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider"
            >
              {saving ? 'SAVING...' : 'SAVE GAMING POST'}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-white/[0.08] text-xs text-zinc-400">
            <tr>
              <th className="py-3.5 px-4 font-medium">Title</th>
              <th className="py-3.5 px-4 font-medium">Category</th>
              <th className="py-3.5 px-4 font-medium">Status</th>
              <th className="py-3.5 px-4 font-medium">Featured</th>
              <th className="py-3.5 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {items.map((item) => (
              <tr key={item.id} className="hover:bg-white/[0.02]">
                <td className="py-3.5 px-4 font-medium text-white max-w-xs truncate">{item.title}</td>
                <td className="py-3.5 px-4 text-xs text-zinc-400">{item.category}</td>
                <td className="py-3.5 px-4 text-xs capitalize">
                  <span className={item.status === 'published' ? 'text-emerald-400' : 'text-amber-400'}>
                    {item.status}
                  </span>
                </td>
                <td className="py-3.5 px-4 text-xs text-zinc-400">{item.featured ? 'Featured' : 'Standard'}</td>
                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        id: item.id,
                        title: item.title,
                        slug: item.slug,
                        description: item.description,
                        content: item.content,
                        coverImage: item.coverImage || '',
                        galleryText: safeJsonParse<string[]>(item.galleryJson, []).join('\n'),
                        category: item.category,
                        tags: item.tags,
                        author: item.author,
                        externalUrl: item.externalUrl || '',
                        downloadUrl: item.downloadUrl || '',
                        mediaFileId: item.mediaFileId ?? null,
                        downloadButtonText: item.downloadButtonText || '',
                        ctaLabel: item.ctaLabel || 'VISIT OFFICIAL WEBSITE',
                        secondaryCtaLabel: item.secondaryCtaLabel || '',
                        secondaryCtaUrl: item.secondaryCtaUrl || '',
                        status: item.status,
                        featured: item.featured,
                        publishedAt: toDateInputValue(item.publishedAt),
                        customCreators: parseCustomCreators(item.customCreatorsJson),
                        translationsJson: item.translationsJson || '{}',
                      })
                    }
                    className="p-1.5 text-zinc-400 hover:text-white mr-1"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id, item.title)}
                    className="p-1.5 text-zinc-400 hover:text-[#FF2020]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <MediaPickerModal
        open={Boolean(pickerTarget)}
        token={token}
        folder="gaming"
        onlyImages={pickerTarget === 'cover'}
        onClose={() => setPickerTarget(null)}
        onSelect={(file) => {
          if (!editing || !pickerTarget) return;
          if (pickerTarget === 'cover') {
            setEditing({ ...editing, coverImage: file.url });
          } else if (pickerTarget === 'file') {
            setEditing({ ...editing, mediaFileId: file.id, downloadUrl: file.downloadUrl });
          }
        }}
      />
    </div>
  );
}

// ============================================================================
// 5. AI PROMPTS MANAGER
// ============================================================================

export function PromptsManager({
  items,
  categories,
  aiTools = [],
  token,
  onSaved,
  notify,
}: {
  items: AiPrompt[];
  categories: CategoryItem[];
  aiTools?: AiToolItem[];
  token: string;
  onSaved: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const catalogEntries = resolveCatalogEntries(aiTools);

  const emptyForm = {
    id: 0,
    title: '',
    slug: '',
    description: '',
    previewImage: '',
    promptText: '',
    negativePrompt: '',
    recommendedSettings: '',
    referenceText: '',
    category: categories[0]?.name || 'AI Photography',
    modelBadge: 'GEMINI',
    aiTools: (catalogEntries[0] ? [catalogEntries[0].id] : ['gemini']) as AiToolId[],
    aiToolUrl: '',
    tags: '',
    status: 'published' as 'draft' | 'published' | 'archived',
    featured: false,
    translationsJson: '{}',
  };

  const [editing, setEditing] = useState<typeof emptyForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'preview' | 'tool-icon' | null>(null);

  // Manual AI Tools Catalog state (Neon PostgreSQL ai_tools + Cloudflare R2 icons)
  const [newToolName, setNewToolName] = useState('');
  const [newToolIconUrl, setNewToolIconUrl] = useState('');
  const [newToolAccent, setNewToolAccent] = useState('#FF2020');
  const [uploadingToolIcon, setUploadingToolIcon] = useState(false);
  const [savingTool, setSavingTool] = useState(false);
  const [deletingToolId, setDeletingToolId] = useState<number | null>(null);

  const handleUploadToolIcon = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingToolIcon(true);
    try {
      const uploaded = await uploadImageToCloudflareR2(file, 'ai-tools', token);
      setNewToolIconUrl(uploaded.url);
      notify('AI tool icon uploaded to Cloudflare R2.');
    } catch (err: any) {
      notify(err.message || 'Cloudflare R2 icon upload failed.', 'error');
    } finally {
      setUploadingToolIcon(false);
    }
  };

  const handleCreateAiTool = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newToolName.trim();
    if (!trimmedName) return;
    setSavingTool(true);
    try {
      const created = await apiRequest<AiToolItem>(
        '/api/admin/ai-tools',
        {
          method: 'POST',
          body: JSON.stringify({
            name: trimmedName,
            iconUrl: newToolIconUrl.trim(),
            accentColor: newToolAccent,
          }),
        },
        token
      );
      if (!created?.id) throw new Error('Database did not confirm AI tool creation.');
      setNewToolName('');
      setNewToolIconUrl('');
      setNewToolAccent('#FF2020');
      await onSaved();
      notify(`Added AI tool "${created.name}" to PostgreSQL.`);
    } catch (err: any) {
      notify(err.message || 'Failed to add AI tool.', 'error');
    } finally {
      setSavingTool(false);
    }
  };

  const handleDeleteAiTool = async (tool: AiToolItem) => {
    setDeletingToolId(tool.id);
    try {
      const res = await apiRequest<{ ok?: boolean }>(
        `/api/admin/ai-tools/${tool.id}`,
        { method: 'DELETE' },
        token
      );
      if (!res?.ok) throw new Error('Database did not confirm AI tool deletion.');
      setEditing((prev) =>
        prev ? { ...prev, aiTools: prev.aiTools.filter((slug) => slug !== tool.slug) } : prev
      );
      await onSaved();
      notify(`Deleted AI tool "${tool.name}" from PostgreSQL.`);
    } catch (err: any) {
      notify(err.message || 'Failed to delete AI tool.', 'error');
    } finally {
      setDeletingToolId(null);
    }
  };

  const toggleAiTool = (toolId: AiToolId) => {
    setEditing((prev) => {
      if (!prev) return prev;
      const exists = prev.aiTools.includes(toolId);
      return {
        ...prev,
        aiTools: exists ? prev.aiTools.filter((id) => id !== toolId) : [...prev.aiTools, toolId],
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const payload = {
        ...editing,
        aiToolsJson: JSON.stringify(editing.aiTools),
        referenceImagesJson: editing.referenceText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      if (editing.id) {
        const saved = await apiRequest<AiPrompt>(
          `/api/admin/prompts/${editing.id}`,
          { method: 'PUT', body: JSON.stringify(payload) },
          token
        );
        if (!saved?.id) throw new Error('Database did not confirm prompt update.');
        await onSaved();
        setEditing(null);
        notify('AI Prompt updated in PostgreSQL.');
      } else {
        const saved = await apiRequest<AiPrompt>(
          '/api/admin/prompts',
          { method: 'POST', body: JSON.stringify(payload) },
          token
        );
        if (!saved?.id) throw new Error('Database did not confirm prompt creation.');
        await onSaved();
        setEditing(null);
        notify('AI Prompt saved to PostgreSQL.');
      }
    } catch (err: any) {
      notify(err.message || 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number, title: string) => {
    try {
      const res = await apiRequest<{ ok?: boolean }>(`/api/admin/prompts/${id}`, { method: 'DELETE' }, token);
      if (!res?.ok) throw new Error('Database did not confirm prompt deletion.');
      await onSaved();
      notify(`Deleted prompt "${title}" from PostgreSQL.`);
    } catch (err: any) {
      notify(err.message || 'Delete failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-white">AI Prompt Library Manager</h2>
          <p className="text-xs text-zinc-400">
            Author structured AI prompts and manually manage your AI tools catalog (with Cloudflare R2 custom icons).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing(emptyForm)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>NEW AI PROMPT</span>
        </button>
      </div>

      {/* Manual AI Tools Catalog Manager (Add / Delete Tools with Cloudflare R2 Icons) */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.06]">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#FF3B3B] shrink-0" />
            <div>
              <h3 className="text-sm font-display font-bold text-white">
                AI Tools Catalog (Manual Add &amp; Delete)
              </h3>
              <p className="text-[11px] text-zinc-400">
                Add any AI tool (ChatGPT, Nano Banana, Midjourney, Runway, Sora, etc.) with an icon uploaded to Cloudflare R2, or remove tools anytime.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-mono text-zinc-400">{aiTools.length} tools in PostgreSQL</span>
        </div>

        <form onSubmit={handleCreateAiTool} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="block text-[11px] text-zinc-400 mb-1">AI Tool Name *</label>
            <input
              type="text"
              required
              value={newToolName}
              onChange={(e) => setNewToolName(e.target.value)}
              placeholder="e.g. Midjourney, Sora, ChatGPT"
              className="w-full h-9 rounded-lg border border-white/12 bg-[#050505] px-3 text-xs text-white placeholder:text-zinc-600 focus:border-[#FF2020] focus:outline-none"
            />
          </div>
          <div className="md:col-span-5">
            <label className="block text-[11px] text-zinc-400 mb-1">Tool Icon Image (Cloudflare R2)</label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newToolIconUrl}
                onChange={(e) => setNewToolIconUrl(e.target.value)}
                placeholder="Upload PNG/WebP icon to Cloudflare R2 or pick"
                className="w-full h-9 rounded-lg border border-white/12 bg-[#050505] px-2.5 text-xs text-white placeholder:text-zinc-600 focus:border-[#FF2020] focus:outline-none"
              />
              <label
                className={`h-9 px-3 rounded-lg border border-white/12 bg-white/[0.03] hover:border-[#FF2020] text-[11px] text-zinc-200 inline-flex items-center gap-1.5 shrink-0 ${
                  uploadingToolIcon ? 'opacity-60 cursor-wait' : 'cursor-pointer'
                }`}
                title="Upload AI tool icon directly to Cloudflare R2"
              >
                {uploadingToolIcon ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF3B3B]" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-[#FF3B3B]" />
                )}
                <span>Upload R2</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                  onChange={handleUploadToolIcon}
                  disabled={uploadingToolIcon}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={() => setPickerTarget('tool-icon')}
                className="h-9 px-2.5 rounded-lg border border-white/12 text-[11px] text-zinc-300 hover:border-[#FF2020] shrink-0 cursor-pointer"
              >
                Pick
              </button>
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] text-zinc-400 mb-1">Accent Color</label>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={newToolAccent}
                onChange={(e) => setNewToolAccent(e.target.value)}
                className="h-9 w-9 rounded border border-white/12 bg-black cursor-pointer shrink-0"
              />
              <input
                type="text"
                value={newToolAccent}
                onChange={(e) => setNewToolAccent(e.target.value)}
                className="w-full h-9 rounded-lg border border-white/12 bg-[#050505] px-2 text-xs font-mono text-white focus:border-[#FF2020] focus:outline-none"
              />
            </div>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={savingTool || uploadingToolIcon || !newToolName.trim()}
              className="w-full h-9 px-3 rounded-lg bg-[#FF2020] hover:bg-[#e01919] disabled:opacity-40 text-white text-xs font-display font-bold tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {savingTool ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>ADD TOOL</span>
            </button>
          </div>
        </form>

        {aiTools.length === 0 ? (
          <p className="text-xs text-zinc-500 py-2">
            No custom AI tools currently in database. Add your first AI tool above.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
            {aiTools.map((tool) => (
              <div
                key={tool.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#060608] px-3 py-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AiToolIcon
                    id={tool.slug}
                    iconUrl={tool.iconUrl}
                    name={tool.name}
                    accentColor={tool.accentColor}
                    className="w-5 h-5 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">{tool.name}</p>
                    <p className="text-[10px] font-mono text-zinc-500 truncate">{tool.slug}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deletingToolId === tool.id}
                  onClick={() => handleDeleteAiTool(tool)}
                  aria-label={`Delete AI tool ${tool.name}`}
                  className="p-1.5 rounded-md text-zinc-400 hover:text-[#FF3B3B] hover:bg-[#FF2020]/10 disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
                >
                  {deletingToolId === tool.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {editing && (
        <form onSubmit={handleSave} className="rounded-xl border border-[#FF2020]/35 bg-[#0B0B0D] p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
            <h3 className="text-sm font-display font-bold text-white">
              {editing.id ? 'Edit AI Prompt' : 'Create AI Prompt'}
            </h3>
            <button type="button" onClick={() => setEditing(null)} className="text-xs text-zinc-400 hover:text-white">
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Prompt Title *</label>
              <input
                required
                className={INPUT_CLS}
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLS}>AI Model Badge</label>
                <select
                  className={INPUT_CLS}
                  value={editing.modelBadge}
                  onChange={(e) => setEditing({ ...editing, modelBadge: e.target.value })}
                >
                  {AI_MODELS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>Category</label>
                <select
                  className={INPUT_CLS}
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <InlineCategoryAdder
                  type="ai"
                  token={token}
                  notify={notify}
                  onCreated={async (createdName) => {
                    await onSaved();
                    setEditing((prev) => (prev ? { ...prev, category: createdName } : prev));
                  }}
                />
              </div>
            </div>
            <div>
              <label className={LABEL_CLS}>Preview Image</label>
              <div className="flex gap-2">
                <input
                  className={INPUT_CLS}
                  value={editing.previewImage}
                  onChange={(e) => setEditing({ ...editing, previewImage: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setPickerTarget('preview')}
                  className="px-3 rounded-lg border border-white/12 text-xs text-zinc-200 hover:border-[#FF2020] shrink-0"
                >
                  Pick
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLS}>Status</label>
                <select
                  className={INPUT_CLS}
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value as any })}
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>AI Tool URL</label>
                <input
                  className={INPUT_CLS}
                  value={editing.aiToolUrl}
                  onChange={(e) => setEditing({ ...editing, aiToolUrl: e.target.value })}
                  placeholder="https://..."
                />
              </div>
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>Short Description</label>
            <textarea
              rows={2}
              className={INPUT_CLS}
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            />
          </div>

          <div>
            <label className={LABEL_CLS}>Full Prompt Text *</label>
            <textarea
              required
              rows={5}
              className={`${INPUT_CLS} font-mono text-xs`}
              value={editing.promptText}
              onChange={(e) => setEditing({ ...editing, promptText: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Negative Prompt (Optional)</label>
              <textarea
                rows={2}
                className={`${INPUT_CLS} font-mono text-xs`}
                value={editing.negativePrompt}
                onChange={(e) => setEditing({ ...editing, negativePrompt: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Recommended Settings (Optional)</label>
              <textarea
                rows={2}
                className={`${INPUT_CLS} font-mono text-xs`}
                value={editing.recommendedSettings}
                onChange={(e) => setEditing({ ...editing, recommendedSettings: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Tags (comma-separated)</label>
              <input
                className={INPUT_CLS}
                value={editing.tags}
                onChange={(e) => setEditing({ ...editing, tags: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Reference Images (one URL per line)</label>
              <textarea
                rows={2}
                className={INPUT_CLS}
                value={editing.referenceText}
                onChange={(e) => setEditing({ ...editing, referenceText: e.target.value })}
              />
            </div>
          </div>

          {/* Controlled AI Tool Icons Selector */}
          <div className="rounded-xl border border-white/[0.08] bg-[#060608] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-display font-semibold tracking-wider text-white uppercase">
                  AI Tools Icons Shown on Article
                </p>
                <p className="text-[11px] text-zinc-400">
                  Choose which AI platform icons appear on this prompt card and article page.
                </p>
              </div>
              <span className="text-[11px] font-mono text-zinc-400">
                {editing.aiTools.filter((id) => catalogEntries.some((t) => t.id === id)).length}/{catalogEntries.length} selected
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {catalogEntries.map((tool) => {
                const selected = editing.aiTools.includes(tool.id);
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => toggleAiTool(tool.id)}
                    aria-pressed={selected}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-left text-xs font-medium transition-all cursor-pointer ${
                      selected
                        ? 'border-[#FF2020]/70 bg-[#FF2020]/12 text-white shadow-[0_0_16px_rgba(255,32,32,0.14)]'
                        : 'border-white/10 bg-[#0B0B0D] text-zinc-400 hover:text-zinc-200 hover:border-white/20'
                    }`}
                  >
                    <AiToolIcon
                      id={tool.id}
                      iconUrl={tool.iconUrl}
                      name={tool.label}
                      accentColor={tool.accent}
                      className="w-4 h-4 shrink-0"
                    />
                    <span className="truncate flex-1">{tool.label}</span>
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        selected ? 'bg-[#FF2020]' : 'bg-zinc-700'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={editing.featured}
              onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
              className="accent-[#FF2020]"
            />
            <span>Mark as Featured Prompt</span>
          </label>

          <TranslationFieldsPanel
            translationsJson={editing.translationsJson}
            onChange={(nextJson) => setEditing({ ...editing, translationsJson: nextJson })}
            fields={[
              { key: 'title', label: 'Prompt Title' },
              { key: 'category', label: 'Category Label' },
              { key: 'description', label: 'Short Description', type: 'textarea', rows: 2 },
              { key: 'promptText', label: 'Full Prompt Text', type: 'textarea', rows: 4, mono: true },
              { key: 'negativePrompt', label: 'Negative Prompt', type: 'textarea', rows: 2, mono: true },
              { key: 'recommendedSettings', label: 'Recommended Settings', type: 'textarea', rows: 2, mono: true },
              { key: 'tags', label: 'Tags (comma-separated)' },
            ]}
          />

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 rounded-lg border border-white/12 text-xs text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider"
            >
              {saving ? 'SAVING...' : 'SAVE PROMPT'}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-white/[0.08] text-xs text-zinc-400">
            <tr>
              <th className="py-3.5 px-4 font-medium">Title</th>
              <th className="py-3.5 px-4 font-medium">Model</th>
              <th className="py-3.5 px-4 font-medium">AI Icons</th>
              <th className="py-3.5 px-4 font-medium">Category</th>
              <th className="py-3.5 px-4 font-medium">Status</th>
              <th className="py-3.5 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {items.map((item) => {
              const tools = parseAiTools(item.aiToolsJson);
              return (
                <tr key={item.id} className="hover:bg-white/[0.02]">
                  <td className="py-3.5 px-4 font-medium text-white max-w-xs truncate">{item.title}</td>
                  <td className="py-3.5 px-4 font-mono text-xs text-[#FF3B3B]">{item.modelBadge}</td>
                  <td className="py-3.5 px-4">
                    {tools.length > 0 ? (
                      <AiToolBadges tools={tools} catalog={aiTools} size="sm" showLabels={false} />
                    ) : (
                      <span className="text-xs text-zinc-500">Hidden</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-zinc-400">{item.category}</td>
                  <td className="py-3.5 px-4 text-xs capitalize">
                    <span className={item.status === 'published' ? 'text-emerald-400' : 'text-amber-400'}>
                      {item.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          id: item.id,
                          title: item.title,
                          slug: item.slug,
                          description: item.description,
                          previewImage: item.previewImage || '',
                          promptText: item.promptText,
                          negativePrompt: item.negativePrompt || '',
                          recommendedSettings: item.recommendedSettings || '',
                          referenceText: safeJsonParse<string[]>(item.referenceImagesJson, []).join('\n'),
                          category: item.category,
                          modelBadge: item.modelBadge,
                          aiTools: parseAiTools(item.aiToolsJson),
                          aiToolUrl: item.aiToolUrl || '',
                          tags: item.tags,
                          status: item.status,
                          featured: item.featured,
                          translationsJson: item.translationsJson || '{}',
                        })
                      }
                      className="p-1.5 text-zinc-400 hover:text-white mr-1"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id, item.title)}
                      className="p-1.5 text-zinc-400 hover:text-[#FF2020]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <MediaPickerModal
        open={Boolean(pickerTarget)}
        token={token}
        folder={pickerTarget === 'tool-icon' ? 'ai-tools' : 'prompts'}
        onlyImages
        onClose={() => setPickerTarget(null)}
        onSelect={(file) => {
          if (pickerTarget === 'tool-icon') {
            setNewToolIconUrl(file.url);
          } else if (editing) {
            setEditing({ ...editing, previewImage: file.url });
          }
        }}
      />
    </div>
  );
}

// ============================================================================
// 6. PROJECTS MANAGER
// ============================================================================

export function ProjectsManager({
  items,
  categories,
  creators = [],
  token,
  onSaved,
  notify,
}: {
  items: ProjectItem[];
  categories: CategoryItem[];
  creators?: CreatorProfile[];
  token: string;
  onSaved: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const createEmptyForm = () => ({
    id: 0,
    name: '',
    slug: '',
    shortDescription: '',
    fullDescription: '',
    iconUrl: '',
    previewImage: '',
    screenshotsText: '',
    category: categories[0]?.name || 'Web Applications',
    version: '1.0.0',
    platformBadge: 'WEB',
    supportedPlatforms: 'Web, Windows, macOS',
    fileSize: 'N/A',
    featuresText: '',
    changelog: '',
    systemRequirements: '',
    downloadUrl: '',
    mediaFileId: null as number | null,
    downloadButtonText: '',
    githubUrl: '',
    showGithub: true,
    verified: true,
    creatorId: null as number | null,
    websiteUrl: '',
    docsUrl: '',
    status: 'published' as 'draft' | 'published' | 'archived',
    featured: false,
    releaseDate: toDateInputValue(),
    customCreators: [] as CustomCreatorEntry[],
    translationsJson: '{}',
  });

  const [editing, setEditing] = useState<ReturnType<typeof createEmptyForm> | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'icon' | 'preview' | 'file' | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const payload = {
        ...editing,
        customCreatorsJson: JSON.stringify(editing.customCreators),
        releaseDate: editing.releaseDate ? new Date(`${editing.releaseDate}T12:00:00.000Z`).toISOString() : undefined,
        screenshotsJson: editing.screenshotsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        featuresJson: editing.featuresText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      if (editing.id) {
        const saved = await apiRequest<ProjectItem>(
          `/api/admin/projects/${editing.id}`,
          { method: 'PUT', body: JSON.stringify(payload) },
          token
        );
        if (!saved?.id) throw new Error('Database did not confirm project update.');
        await onSaved();
        setEditing(null);
        notify('Project updated in PostgreSQL.');
      } else {
        const saved = await apiRequest<ProjectItem>(
          '/api/admin/projects',
          { method: 'POST', body: JSON.stringify(payload) },
          token
        );
        if (!saved?.id) throw new Error('Database did not confirm project creation.');
        await onSaved();
        setEditing(null);
        notify('Project saved to PostgreSQL.');
      }
    } catch (err: any) {
      notify(err.message || 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number, name: string) => {
    try {
      const res = await apiRequest<{ ok?: boolean }>(`/api/admin/projects/${id}`, { method: 'DELETE' }, token);
      if (!res?.ok) throw new Error('Database did not confirm project deletion.');
      await onSaved();
      notify(`Deleted project "${name}" from PostgreSQL.`);
    } catch (err: any) {
      notify(err.message || 'Delete failed.', 'error');
    }
  };

  const onMediaPicked = (file: MediaFileItem) => {
    if (!editing || !pickerTarget) return;
    if (pickerTarget === 'icon') {
      setEditing({ ...editing, iconUrl: file.url });
    } else if (pickerTarget === 'preview') {
      setEditing({ ...editing, previewImage: file.url });
    } else if (pickerTarget === 'file') {
      setEditing({
        ...editing,
        mediaFileId: file.id,
        downloadUrl: file.downloadUrl,
        fileSize: formatBytes(file.sizeBytes),
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-white">Projects &amp; Software Manager</h2>
          <p className="text-xs text-zinc-400">Upload app icons, screenshots, downloadable releases, and changelogs.</p>
        </div>
        <button
          type="button"
          onClick={() => setEditing(createEmptyForm())}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider"
        >
          <Plus className="w-4 h-4" />
          <span>NEW PROJECT</span>
        </button>
      </div>

      {editing && (
        <form onSubmit={handleSave} className="rounded-xl border border-[#FF2020]/35 bg-[#0B0B0D] p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
            <h3 className="text-sm font-display font-bold text-white">
              {editing.id ? 'Edit Project' : 'Add New Project'}
            </h3>
            <button type="button" onClick={() => setEditing(null)} className="text-xs text-zinc-400 hover:text-white">
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Project Name *</label>
              <input
                required
                className={INPUT_CLS}
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLS}>Category</label>
                <select
                  className={INPUT_CLS}
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <InlineCategoryAdder
                  type="projects"
                  token={token}
                  notify={notify}
                  onCreated={async (createdName) => {
                    await onSaved();
                    setEditing((prev) => (prev ? { ...prev, category: createdName } : prev));
                  }}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Status</label>
                <select
                  className={INPUT_CLS}
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value as any })}
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={LABEL_CLS}>Version</label>
                <input
                  className={INPUT_CLS}
                  value={editing.version}
                  onChange={(e) => setEditing({ ...editing, version: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Platform Badge</label>
                <input
                  className={INPUT_CLS}
                  value={editing.platformBadge}
                  onChange={(e) => setEditing({ ...editing, platformBadge: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>File Size</label>
                <input
                  className={INPUT_CLS}
                  value={editing.fileSize}
                  onChange={(e) => setEditing({ ...editing, fileSize: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLS}>Supported Platforms</label>
                <input
                  className={INPUT_CLS}
                  value={editing.supportedPlatforms}
                  onChange={(e) => setEditing({ ...editing, supportedPlatforms: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Release Date</label>
                <input
                  type="date"
                  className={INPUT_CLS}
                  value={editing.releaseDate}
                  onChange={(e) => setEditing({ ...editing, releaseDate: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className={LABEL_CLS}>Application Icon URL</label>
              <div className="flex gap-2">
                <input
                  className={INPUT_CLS}
                  value={editing.iconUrl}
                  onChange={(e) => setEditing({ ...editing, iconUrl: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setPickerTarget('icon')}
                  className="px-3 rounded-lg border border-white/12 text-xs text-zinc-200 hover:border-[#FF2020] shrink-0"
                >
                  Pick
                </button>
              </div>
            </div>

            <div>
              <label className={LABEL_CLS}>Preview Image URL</label>
              <div className="flex gap-2">
                <input
                  className={INPUT_CLS}
                  value={editing.previewImage}
                  onChange={(e) => setEditing({ ...editing, previewImage: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setPickerTarget('preview')}
                  className="px-3 rounded-lg border border-white/12 text-xs text-zinc-200 hover:border-[#FF2020] shrink-0"
                >
                  Pick
                </button>
              </div>
            </div>

            <div>
              <label className={LABEL_CLS}>Downloadable File or External Download URL</label>
              <div className="flex gap-2">
                <input
                  className={INPUT_CLS}
                  value={editing.downloadUrl}
                  onChange={(e) =>
                    setEditing({ ...editing, downloadUrl: e.target.value, mediaFileId: null })
                  }
                  placeholder="Attach uploaded file or paste official release URL"
                />
                <button
                  type="button"
                  onClick={() => setPickerTarget('file')}
                  className="px-3.5 rounded-lg border border-white/12 text-xs text-zinc-200 hover:border-[#FF2020] shrink-0 inline-flex items-center gap-1.5"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>Attach File</span>
                </button>
              </div>
            </div>
            <div>
              <label className={LABEL_CLS}>Download Button Text (Optional Override)</label>
              <input
                className={INPUT_CLS}
                value={editing.downloadButtonText}
                onChange={(e) => setEditing({ ...editing, downloadButtonText: e.target.value })}
                placeholder="DOWNLOAD NOW (leave blank to use site default)"
              />
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>Short Description</label>
            <textarea
              rows={2}
              className={INPUT_CLS}
              value={editing.shortDescription}
              onChange={(e) => setEditing({ ...editing, shortDescription: e.target.value })}
            />
          </div>

          <div>
            <label className={LABEL_CLS}>Full Description *</label>
            <textarea
              required
              rows={5}
              className={INPUT_CLS}
              value={editing.fullDescription}
              onChange={(e) => setEditing({ ...editing, fullDescription: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Key Features (one per line)</label>
              <textarea
                rows={4}
                className={INPUT_CLS}
                value={editing.featuresText}
                onChange={(e) => setEditing({ ...editing, featuresText: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Changelog</label>
              <textarea
                rows={4}
                className={`${INPUT_CLS} font-mono text-xs`}
                value={editing.changelog}
                onChange={(e) => setEditing({ ...editing, changelog: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Screenshots URLs (one per line)</label>
              <textarea
                rows={2}
                className={INPUT_CLS}
                value={editing.screenshotsText}
                onChange={(e) => setEditing({ ...editing, screenshotsText: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>System Requirements</label>
              <textarea
                rows={2}
                className={INPUT_CLS}
                value={editing.systemRequirements}
                onChange={(e) => setEditing({ ...editing, systemRequirements: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={LABEL_CLS}>GitHub Repository URL</label>
              <input
                className={INPUT_CLS}
                value={editing.githubUrl}
                onChange={(e) => setEditing({ ...editing, githubUrl: e.target.value })}
                placeholder="https://github.com/owner/repo"
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Official Website URL</label>
              <input
                className={INPUT_CLS}
                value={editing.websiteUrl}
                onChange={(e) => setEditing({ ...editing, websiteUrl: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Documentation URL</label>
              <input
                className={INPUT_CLS}
                value={editing.docsUrl}
                onChange={(e) => setEditing({ ...editing, docsUrl: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>RENZU Team Member (Optional)</label>
              <select
                className={INPUT_CLS}
                value={editing.creatorId ?? ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    creatorId: e.target.value ? Number(e.target.value) : null,
                  })
                }
              >
                <option value="">None (Platform Project)</option>
                {creators.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} — {c.roleTitle}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={editing.verified}
                onChange={(e) => setEditing({ ...editing, verified: e.target.checked })}
                className="accent-[#FF2020]"
              />
              <VerifiedBadge className="w-4 h-4" />
              <span>Show Red Verified Badge on Project</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={editing.showGithub}
                onChange={(e) => setEditing({ ...editing, showGithub: e.target.checked })}
                className="accent-[#FF2020]"
              />
              <span>Show GitHub Icon on Project</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={editing.featured}
                onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
                className="accent-[#FF2020]"
              />
              <span>Mark as Featured Project</span>
            </label>
          </div>

          <CustomCreatorsEditor
            creators={editing.customCreators}
            onChange={(next) => setEditing({ ...editing, customCreators: next })}
            token={token}
            notify={notify}
            contextLabel="Project"
          />

          <TranslationFieldsPanel
            translationsJson={editing.translationsJson}
            onChange={(nextJson) => setEditing({ ...editing, translationsJson: nextJson })}
            fields={[
              { key: 'name', label: 'Project Name' },
              { key: 'category', label: 'Category Label' },
              { key: 'downloadButtonText', label: 'Download Button Text' },
              { key: 'shortDescription', label: 'Short Description', type: 'textarea', rows: 2 },
              { key: 'fullDescription', label: 'Full Description', type: 'textarea', rows: 4 },
              { key: 'features', label: 'Key Features (one per line)', type: 'lines', rows: 4 },
              { key: 'changelog', label: 'Changelog', type: 'textarea', rows: 3, mono: true },
              { key: 'systemRequirements', label: 'System Requirements', type: 'textarea', rows: 2 },
            ]}
          />

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 rounded-lg border border-white/12 text-xs text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider"
            >
              {saving ? 'SAVING...' : 'SAVE PROJECT'}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-white/[0.08] text-xs text-zinc-400">
            <tr>
              <th className="py-3.5 px-4 font-medium">Project</th>
              <th className="py-3.5 px-4 font-medium">Category</th>
              <th className="py-3.5 px-4 font-medium">Team Member</th>
              <th className="py-3.5 px-4 font-medium">GitHub Icon</th>
              <th className="py-3.5 px-4 font-medium">Version</th>
              <th className="py-3.5 px-4 font-medium">Status</th>
              <th className="py-3.5 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {items.map((item) => {
              const linkedCreator = creators.find((c) => c.id === item.creatorId);
              const customList = parseCustomCreators(item.customCreatorsJson);
              const creatorSummary = [
                ...(linkedCreator ? [linkedCreator.fullName] : []),
                ...customList.map((c) => c.name),
              ].join(', ');
              return (
                <tr key={item.id} className="hover:bg-white/[0.02]">
                  <td className="py-3.5 px-4 font-medium text-white max-w-xs">
                    <span className="inline-flex items-center gap-1.5 max-w-full">
                      <span className="truncate">{item.name}</span>
                      {item.verified !== false && <VerifiedBadge className="w-4 h-4 shrink-0" />}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-zinc-400">{item.category}</td>
                  <td className="py-3.5 px-4 text-xs text-zinc-400 max-w-[180px] truncate" title={creatorSummary || undefined}>
                    {creatorSummary || '—'}
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    {!item.githubUrl ? (
                      <span className="text-zinc-500">No URL</span>
                    ) : item.showGithub !== false ? (
                      <span className="text-emerald-400">Visible</span>
                    ) : (
                      <span className="text-amber-400">Hidden</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-zinc-300 tabular-nums">v{item.version}</td>
                  <td className="py-3.5 px-4 text-xs capitalize">
                    <span className={item.status === 'published' ? 'text-emerald-400' : 'text-amber-400'}>
                      {item.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          id: item.id,
                          name: item.name,
                          slug: item.slug,
                          shortDescription: item.shortDescription,
                          fullDescription: item.fullDescription,
                          iconUrl: item.iconUrl || '',
                          previewImage: item.previewImage || '',
                          screenshotsText: safeJsonParse<string[]>(item.screenshotsJson, []).join('\n'),
                          category: item.category,
                          version: item.version,
                          platformBadge: item.platformBadge,
                          supportedPlatforms: item.supportedPlatforms,
                          fileSize: item.fileSize,
                          featuresText: safeJsonParse<string[]>(item.featuresJson, []).join('\n'),
                          changelog: item.changelog || '',
                          systemRequirements: item.systemRequirements || '',
                          downloadUrl: item.downloadUrl || '',
                          mediaFileId: item.mediaFileId,
                          downloadButtonText: item.downloadButtonText || '',
                          githubUrl: item.githubUrl || '',
                          showGithub: item.showGithub !== false,
                          verified: item.verified !== false,
                          creatorId: item.creatorId ?? null,
                          websiteUrl: item.websiteUrl || '',
                          docsUrl: item.docsUrl || '',
                          status: item.status,
                          featured: item.featured,
                          releaseDate: toDateInputValue(item.releaseDate),
                          customCreators: parseCustomCreators(item.customCreatorsJson),
                          translationsJson: item.translationsJson || '{}',
                        })
                      }
                      className="p-1.5 text-zinc-400 hover:text-white mr-1"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id, item.name)}
                      className="p-1.5 text-zinc-400 hover:text-[#FF2020]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <MediaPickerModal
        open={Boolean(pickerTarget)}
        token={token}
        folder="projects"
        onlyImages={pickerTarget === 'icon' || pickerTarget === 'preview'}
        onClose={() => setPickerTarget(null)}
        onSelect={onMediaPicked}
      />
    </div>
  );
}
