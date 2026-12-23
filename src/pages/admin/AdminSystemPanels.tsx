import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Crown,
  Download,
  Edit3,
  FileText,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Monitor,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { apiRequest, formatBytes, isSafeHref, safeJsonParse } from '../../lib/api';
import { SocialPlatformIcon, VerifiedBadge } from '../../components/Footer';
import { MediaPickerModal } from './MediaPickerModal';
import {
  TranslationFieldsPanel,
  getTranslationField,
  setTranslationField,
} from './TranslationTabs';
import type {
  AdminAccessTokenItem,
  AdminActiveSessionItem,
  CreatorProfile,
  MediaFileItem,
  ObjectStorageStatus,
  ProjectItem,
  SiteSettings,
  SocialLinkItem,
  SupportedLanguage,
} from '../../types/renzu';

const INPUT_CLS =
  'w-full rounded-lg border border-white/12 bg-[#050505] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#FF2020] focus:outline-none';
const LABEL_CLS = 'block text-xs font-medium text-zinc-300 mb-1.5';

// ============================================================================
// 1. CREATORS MANAGER
// ============================================================================

export function CreatorsManager({
  items,
  projects = [],
  token,
  onSaved,
  notify,
}: {
  items: CreatorProfile[];
  projects?: ProjectItem[];
  token: string;
  onSaved: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const emptyForm = {
    id: 0,
    fullName: '',
    roleTitle: 'Creator',
    bio: '',
    avatarUrl: '',
    portfolioUrl: '',
    githubUrl: '',
    xUrl: '',
    instagramUrl: '',
    youtubeUrl: '',
    visible: true,
    verified: true,
    sortOrder: items.length,
    translationsJson: '{}',
  };

  const [editing, setEditing] = useState<typeof emptyForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const payload = {
        fullName: editing.fullName,
        roleTitle: editing.roleTitle,
        bio: editing.bio,
        avatarUrl: editing.avatarUrl,
        portfolioUrl: editing.portfolioUrl,
        visible: editing.visible,
        verified: editing.verified,
        sortOrder: editing.sortOrder,
        translationsJson: editing.translationsJson,
        socialLinks: {
          github: editing.githubUrl,
          x: editing.xUrl,
          instagram: editing.instagramUrl,
          youtube: editing.youtubeUrl,
        },
      };
      if (editing.id) {
        const saved = await apiRequest<CreatorProfile>(
          `/api/admin/creators/${editing.id}`,
          { method: 'PUT', body: JSON.stringify(payload) },
          token
        );
        if (!saved?.id) throw new Error('Database did not confirm the creator update.');
        await onSaved();
        setEditing(null);
        notify('Creator profile saved to PostgreSQL.');
      } else {
        const saved = await apiRequest<CreatorProfile>(
          '/api/admin/creators',
          { method: 'POST', body: JSON.stringify(payload) },
          token
        );
        if (!saved?.id) throw new Error('Database did not confirm creator creation.');
        await onSaved();
        setEditing(null);
        notify('Creator profile added to PostgreSQL.');
      }
    } catch (err: any) {
      notify(err.message || 'Failed to save creator.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number, name: string) => {
    try {
      await apiRequest(`/api/admin/creators/${id}`, { method: 'DELETE' }, token);
      await onSaved();
      notify(`Removed "${name}".`);
    } catch (err: any) {
      notify(err.message || 'Delete failed.', 'error');
    }
  };

  const reorder = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const ordered = [...items];
    const [moved] = ordered.splice(index, 1);
    ordered.splice(target, 0, moved);
    try {
      await apiRequest(
        '/api/admin/creators-reorder',
        { method: 'PUT', body: JSON.stringify({ ids: ordered.map((c) => c.id) }) },
        token
      );
      await onSaved();
      notify('Creator order updated.');
    } catch (err: any) {
      notify(err.message || 'Reorder failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-white">Creators &amp; Team Roster</h2>
          <p className="text-xs text-zinc-400">Add, edit, reorder, and remove creator profiles displayed on the homepage.</p>
        </div>
        <button
          type="button"
          onClick={() => setEditing(emptyForm)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider"
        >
          <Plus className="w-4 h-4" />
          <span>ADD CREATOR</span>
        </button>
      </div>

      {editing && (
        <form onSubmit={handleSave} className="rounded-xl border border-[#FF2020]/35 bg-[#0B0B0D] p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
            <h3 className="text-sm font-display font-bold text-white">
              {editing.id ? 'Edit Creator Profile' : 'Add Creator Profile'}
            </h3>
            <button type="button" onClick={() => setEditing(null)} className="text-xs text-zinc-400 hover:text-white">
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Full Name *</label>
              <input
                required
                className={INPUT_CLS}
                value={editing.fullName}
                onChange={(e) => setEditing({ ...editing, fullName: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Professional Title *</label>
              <input
                required
                className={INPUT_CLS}
                value={editing.roleTitle}
                onChange={(e) => setEditing({ ...editing, roleTitle: e.target.value })}
                placeholder="Founder & Creative Director, Developer, Video Editor..."
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Profile Photo URL</label>
              <div className="flex gap-2">
                <input
                  className={INPUT_CLS}
                  value={editing.avatarUrl}
                  onChange={(e) => setEditing({ ...editing, avatarUrl: e.target.value })}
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
            <div>
              <label className={LABEL_CLS}>Portfolio URL (Optional)</label>
              <input
                className={INPUT_CLS}
                value={editing.portfolioUrl}
                onChange={(e) => setEditing({ ...editing, portfolioUrl: e.target.value })}
                placeholder="https://..."
              />
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>Short Biography</label>
            <textarea
              rows={3}
              className={INPUT_CLS}
              value={editing.bio}
              onChange={(e) => setEditing({ ...editing, bio: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={LABEL_CLS}>GitHub URL</label>
              <input
                className={INPUT_CLS}
                value={editing.githubUrl}
                onChange={(e) => setEditing({ ...editing, githubUrl: e.target.value })}
                placeholder="https://github.com/username"
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Instagram URL</label>
              <input
                className={INPUT_CLS}
                value={editing.instagramUrl}
                onChange={(e) => setEditing({ ...editing, instagramUrl: e.target.value })}
                placeholder="https://instagram.com/username"
              />
            </div>
            <div>
              <label className={LABEL_CLS}>X (Twitter) URL</label>
              <input
                className={INPUT_CLS}
                value={editing.xUrl}
                onChange={(e) => setEditing({ ...editing, xUrl: e.target.value })}
                placeholder="https://x.com/username"
              />
            </div>
            <div>
              <label className={LABEL_CLS}>YouTube URL (Optional)</label>
              <input
                className={INPUT_CLS}
                value={editing.youtubeUrl}
                onChange={(e) => setEditing({ ...editing, youtubeUrl: e.target.value })}
                placeholder="https://youtube.com/@channel"
              />
            </div>
          </div>

          <TranslationFieldsPanel
            translationsJson={editing.translationsJson}
            onChange={(nextJson) => setEditing({ ...editing, translationsJson: nextJson })}
            fields={[
              { key: 'fullName', label: 'Full Name' },
              { key: 'roleTitle', label: 'Professional Title' },
              { key: 'bio', label: 'Short Biography', type: 'textarea', rows: 3 },
            ]}
          />

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex flex-wrap items-center gap-6">
              <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.visible}
                  onChange={(e) => setEditing({ ...editing, visible: e.target.checked })}
                  className="accent-[#FF2020]"
                />
                <span>Visible on Public Site</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.verified}
                  onChange={(e) => setEditing({ ...editing, verified: e.target.checked })}
                  className="accent-[#FF2020]"
                />
                <span className="inline-flex items-center gap-1.5">
                  <span>Red Verified Badge</span>
                  <VerifiedBadge className="w-4 h-4" />
                </span>
              </label>
            </div>
            <div className="flex gap-3">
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
                {saving ? 'SAVING...' : 'SAVE CREATOR'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {items.map((creator, idx) => {
          const socials = safeJsonParse<Record<string, string>>(creator.socialLinksJson, {});
          const creatorProjects = projects.filter((p) => p.creatorId === creator.id);
          return (
            <div
              key={creator.id}
              className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-white/[0.08] bg-[#0B0B0D]"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                {creator.avatarUrl && isSafeHref(creator.avatarUrl) ? (
                  <img
                    src={creator.avatarUrl}
                    alt={creator.fullName}
                    referrerPolicy="no-referrer"
                    className="w-11 h-14 rounded-lg object-cover object-top border border-white/12 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-14 rounded-lg border border-white/10 bg-[#141418] flex items-center justify-center text-xs font-display font-bold text-[#FF3B3B] shrink-0">
                    {creator.fullName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="text-sm font-display font-semibold text-white truncate">
                      {creator.fullName}
                    </p>
                    {creator.verified !== false && <VerifiedBadge className="w-4 h-4" />}
                    {!creator.visible && <span className="text-xs text-amber-400 font-normal">(Hidden)</span>}
                  </div>
                  <p className="text-xs text-[#FF3B3B] mt-0.5 truncate">{creator.roleTitle}</p>
                  <div className="flex flex-wrap items-center gap-2.5 mt-1.5 text-zinc-500">
                    {isSafeHref(socials.github) && (
                      <SocialPlatformIcon platform="github" className="w-3.5 h-3.5 text-zinc-400" />
                    )}
                    {isSafeHref(socials.instagram) && (
                      <SocialPlatformIcon platform="instagram" className="w-3.5 h-3.5 text-zinc-400" />
                    )}
                    {isSafeHref(socials.x) && (
                      <SocialPlatformIcon platform="x" className="w-3.5 h-3.5 text-zinc-400" />
                    )}
                    {creatorProjects.length > 0 && (
                      <span className="text-[11px] text-zinc-400 truncate">
                        · {creatorProjects.length} {creatorProjects.length === 1 ? 'Project' : 'Projects'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => reorder(idx, -1)}
                  disabled={idx === 0}
                  aria-label="Move creator up"
                  className="p-1.5 rounded border border-white/10 text-zinc-400 hover:text-white disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => reorder(idx, 1)}
                  disabled={idx === items.length - 1}
                  aria-label="Move creator down"
                  className="p-1.5 rounded border border-white/10 text-zinc-400 hover:text-white disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      id: creator.id,
                      fullName: creator.fullName,
                      roleTitle: creator.roleTitle,
                      bio: creator.bio,
                      avatarUrl: creator.avatarUrl || '',
                      portfolioUrl: creator.portfolioUrl || '',
                      githubUrl: socials.github || '',
                      xUrl: socials.x || '',
                      instagramUrl: socials.instagram || '',
                      youtubeUrl: socials.youtube || '',
                      visible: creator.visible,
                      verified: creator.verified !== false,
                      sortOrder: creator.sortOrder,
                      translationsJson: creator.translationsJson || '{}',
                    })
                  }
                  className="p-1.5 text-zinc-400 hover:text-white"
                  aria-label="Edit creator"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(creator.id, creator.fullName)}
                  className="p-1.5 text-zinc-400 hover:text-[#FF2020]"
                  aria-label="Delete creator"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <MediaPickerModal
        open={pickerOpen}
        token={token}
        folder="creators"
        onlyImages
        onClose={() => setPickerOpen(false)}
        onSelect={(file) => editing && setEditing({ ...editing, avatarUrl: file.url })}
      />
    </div>
  );
}

// ============================================================================
// 2. SOCIAL MEDIA MANAGER
// ============================================================================

export function SocialManager({
  links,
  token,
  onSaved,
  notify,
}: {
  links: SocialLinkItem[];
  token: string;
  onSaved: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const ensureDefaultChannels = (incoming: SocialLinkItem[]): SocialLinkItem[] => {
    const result = [...incoming];
    if (!result.some((l) => l.platform.toLowerCase() === 'discord')) {
      result.push({
        id: -1,
        platform: 'discord',
        label: 'Discord',
        url: 'https://discord.com',
        visible: true,
        sortOrder: result.length,
        translationsJson: JSON.stringify({ ar: { label: 'ديسكورد' }, fr: { label: 'Discord' } }),
      });
    }
    if (!result.some((l) => l.platform.toLowerCase() === 'telegram')) {
      result.push({
        id: -2,
        platform: 'telegram',
        label: 'Telegram',
        url: 'https://t.me',
        visible: true,
        sortOrder: result.length,
        translationsJson: JSON.stringify({ ar: { label: 'تيليجرام' }, fr: { label: 'Telegram' } }),
      });
    }
    return result;
  };

  const [draft, setDraft] = useState<SocialLinkItem[]>(() => ensureDefaultChannels(links));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(ensureDefaultChannels(links));
  }, [links]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await apiRequest<{ socialLinks: SocialLinkItem[] }>(
        '/api/admin/social-links',
        { method: 'PUT', body: JSON.stringify({ links: draft }) },
        token
      );
      if (!Array.isArray(res?.socialLinks)) {
        throw new Error('Database did not confirm social links update.');
      }
      await onSaved();
      notify('Social media channels saved to PostgreSQL.');
    } catch (err: any) {
      notify(err.message || 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-white">Social Media Channels</h2>
          <p className="text-xs text-zinc-400">Configure URLs and visibility for RENZU&apos;s official social channels (including Discord &amp; Telegram).</p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'SAVING...' : 'SAVE CHANNELS'}</span>
        </button>
      </div>

      <div className="space-y-4">
        {draft.map((item, idx) => (
          <div
            key={item.platform}
            className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-5 space-y-3"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg border border-white/10 bg-[#121216] text-[#FF3B3B] flex items-center justify-center shrink-0">
                  <SocialPlatformIcon platform={item.platform} className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-display font-bold text-white truncate">{item.label}</p>
                  <p className="text-xs text-zinc-500 font-mono">{item.platform}</p>
                </div>
              </div>
              <div className="md:col-span-7">
                <input
                  className={INPUT_CLS}
                  value={item.url}
                  onChange={(e) => {
                    const next = [...draft];
                    next[idx] = { ...item, url: e.target.value };
                    setDraft(next);
                  }}
                  placeholder="https://..."
                />
              </div>
              <div className="md:col-span-2 flex md:justify-end">
                <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.visible}
                    onChange={(e) => {
                      const next = [...draft];
                      next[idx] = { ...item, visible: e.target.checked };
                      setDraft(next);
                    }}
                    className="accent-[#FF2020]"
                  />
                  <span>Visible</span>
                </label>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Arabic Label (AR)</label>
                <input
                  dir="rtl"
                  className={INPUT_CLS}
                  value={getTranslationField(item.translationsJson, 'ar', 'label')}
                  onChange={(e) => {
                    const next = [...draft];
                    next[idx] = {
                      ...item,
                      translationsJson: setTranslationField(item.translationsJson, 'ar', 'label', e.target.value),
                    };
                    setDraft(next);
                  }}
                  placeholder={item.label}
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">French Label (FR)</label>
                <input
                  className={INPUT_CLS}
                  value={getTranslationField(item.translationsJson, 'fr', 'label')}
                  onChange={(e) => {
                    const next = [...draft];
                    next[idx] = {
                      ...item,
                      translationsJson: setTranslationField(item.translationsJson, 'fr', 'label', e.target.value),
                    };
                    setDraft(next);
                  }}
                  placeholder={item.label}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 3. MEDIA LIBRARY MANAGER
// ============================================================================

export function MediaLibraryManager({
  token,
  notify,
}: {
  token: string;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [files, setFiles] = useState<MediaFileItem[]>([]);
  const [storage, setStorage] = useState<ObjectStorageStatus | null>(null);
  const [folder, setFolder] = useState('general');
  const [filterFolder, setFilterFolder] = useState('all');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [syncingR2, setSyncingR2] = useState(false);
  const [verifyingR2, setVerifyingR2] = useState(false);
  const [externalUrl, setExternalUrl] = useState('');
  const [externalName, setExternalName] = useState('');
  const [addingExternal, setAddingExternal] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ files: MediaFileItem[]; storage?: ObjectStorageStatus }>(
        '/api/admin/media',
        {},
        token
      );
      setFiles(res.files || []);
      setStorage(res.storage || null);
    } catch (err: any) {
      notify(err.message || 'Failed to load media files.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', selected);
      form.append('folder', folder);
      const uploaded = await apiRequest<MediaFileItem>(
        '/api/admin/media/upload',
        { method: 'POST', body: form },
        token
      );
      setFiles((prev) => [uploaded, ...prev]);
      notify(`Uploaded ${uploaded.originalName} to object storage and saved metadata in PostgreSQL.`);
    } catch (err: any) {
      notify(err.message || 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAddExternal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!externalUrl.trim()) return;
    setAddingExternal(true);
    try {
      const created = await apiRequest<MediaFileItem>(
        '/api/admin/media/external',
        {
          method: 'POST',
          body: JSON.stringify({
            url: externalUrl.trim(),
            name: externalName.trim(),
            folder,
          }),
        },
        token
      );
      setFiles((prev) => [created, ...prev]);
      setExternalUrl('');
      setExternalName('');
      notify(`Registered ${created.originalName} URL in PostgreSQL.`);
    } catch (err: any) {
      notify(err.message || 'Failed to register asset URL.', 'error');
    } finally {
      setAddingExternal(false);
    }
  };

  const handleDelete = async (id: number, name: string) => {
    try {
      await apiRequest(`/api/admin/media/${id}`, { method: 'DELETE' }, token);
      setFiles((prev) => prev.filter((f) => f.id !== id));
      notify(`Deleted ${name}.`);
    } catch (err: any) {
      notify(err.message || 'Delete failed.', 'error');
    }
  };

  const copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      notify('Asset URL copied to clipboard.');
    } catch {
      notify('Copy failed.', 'error');
    }
  };

  const handleSyncR2 = async () => {
    setSyncingR2(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        bucket: string;
        totalInBucket: number;
        importedCount: number;
        updatedCount: number;
        files: MediaFileItem[];
      }>('/api/admin/media/sync-r2', { method: 'POST', body: JSON.stringify({}) }, token);
      setFiles(res.files || []);
      notify(
        `Cloudflare R2 sync complete (${res.bucket}): ${res.importedCount} imported, ${res.updatedCount} updated (${res.totalInBucket} objects in bucket).`
      );
    } catch (err: any) {
      notify(err.message || 'Failed to sync from Cloudflare R2.', 'error');
    } finally {
      setSyncingR2(false);
    }
  };

  const handleVerifyR2 = async () => {
    setVerifyingR2(true);
    try {
      const res = await apiRequest<{ ok: boolean; bucket: string | null; error?: string }>(
        '/api/admin/media/verify',
        { method: 'POST', body: JSON.stringify({}) },
        token
      );
      if (res.ok) {
        notify(`Cloudflare R2 verified (${res.bucket}): upload, retrieval, and public URL healthy.`);
      } else {
        notify(res.error || 'Cloudflare R2 verification reported an issue.', 'error');
      }
    } catch (err: any) {
      notify(err.message || 'Cloudflare R2 verification failed.', 'error');
    } finally {
      setVerifyingR2(false);
    }
  };

  const folders = ['all', ...Array.from(new Set(files.map((f) => f.folder)))];
  const visibleFiles = filterFolder === 'all' ? files : files.filter((f) => f.folder === filterFolder);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-white">Cloudflare R2 Media &amp; File Storage</h2>
          <p className="text-xs text-zinc-400">
            All images and downloadable files uploaded in RENZU Control are stored in Cloudflare R2 and indexed in PostgreSQL for instant reuse across the platform.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            className="h-10 rounded-lg border border-white/12 bg-[#0B0B0D] px-3 text-xs text-zinc-200"
          >
            {['general', 'hero', 'news', 'gaming', 'prompts', 'ai-tools', 'projects', 'creators'].map((f) => (
              <option key={f} value={f}>
                Folder: {f}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleSyncR2}
            disabled={syncingR2 || Boolean(storage && !storage.configured)}
            className="inline-flex items-center gap-2 h-10 px-3.5 rounded-lg border border-white/12 bg-[#0B0B0D] hover:border-[#FF2020] text-xs font-medium text-zinc-200 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingR2 ? 'animate-spin' : ''}`} />
            <span>{syncingR2 ? 'IMPORTING R2...' : 'IMPORT FROM R2'}</span>
          </button>

          <button
            type="button"
            onClick={handleVerifyR2}
            disabled={verifyingR2 || Boolean(storage && !storage.configured)}
            className="inline-flex items-center gap-2 h-10 px-3.5 rounded-lg border border-white/12 bg-[#0B0B0D] hover:border-emerald-500/60 text-xs font-medium text-zinc-200 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            {verifyingR2 ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
            <span>{verifyingR2 ? 'TESTING...' : 'VERIFY R2'}</span>
          </button>

          <label
            className={`inline-flex items-center gap-2 h-10 px-4 rounded-lg text-white text-xs font-display font-bold tracking-wider ${
              storage && !storage.configured
                ? 'bg-zinc-800 text-zinc-400 cursor-not-allowed'
                : 'cursor-pointer bg-[#FF2020] hover:bg-[#e01919]'
            }`}
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            <span>{uploading ? 'UPLOADING...' : 'UPLOAD TO R2'}</span>
            <input
              type="file"
              onChange={handleUpload}
              disabled={uploading || Boolean(storage && !storage.configured)}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {storage?.configured && (
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-emerald-200">
            <Cloud className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Connected to Cloudflare R2 bucket <span className="font-mono font-semibold text-white">{storage.bucket}</span>
              {storage.publicBaseUrlConfigured ? ' · Public CDN URLs active' : ' · Served via API stream'}
            </span>
          </div>
          <span className="font-mono text-[11px] text-emerald-300/80">
            {files.filter((f) => f.storageProvider === 's3').length} Cloudflare R2 assets indexed
          </span>
        </div>
      )}

      {storage && !storage.configured && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-100">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-display font-semibold text-amber-200">
              Object Storage Configuration Required for Direct File Uploads
            </p>
            <p className="text-amber-100/80 leading-relaxed">
              RENZU does not store uploaded binaries in JSON or temporary local files. Set{' '}
              <span className="font-mono text-amber-200">{storage.missingVars.join(', ')}</span> (plus optional{' '}
              <span className="font-mono text-amber-200">S3_ENDPOINT</span> and{' '}
              <span className="font-mono text-amber-200">S3_PUBLIC_BASE_URL</span>) for Cloudflare R2, AWS S3, Backblaze B2, or MinIO.
              You can also register hosted HTTPS asset URLs directly into PostgreSQL below.
            </p>
          </div>
        </div>
      )}

      {/* Register External Hosted Asset URL into PostgreSQL */}
      <form
        onSubmit={handleAddExternal}
        className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
      >
        <div className="md:col-span-6 relative">
          <Link2 className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="url"
            required
            value={externalUrl}
            onChange={(e) => setExternalUrl(e.target.value)}
            placeholder="https://cdn.example.com/image.webp or GitHub release download URL"
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-white/12 bg-[#050505] text-xs text-white placeholder:text-zinc-500 focus:border-[#FF2020] focus:outline-none"
          />
        </div>
        <div className="md:col-span-4">
          <input
            type="text"
            value={externalName}
            onChange={(e) => setExternalName(e.target.value)}
            placeholder="Optional label (e.g. creator-portrait.jpg)"
            className="w-full h-10 px-3 rounded-lg border border-white/12 bg-[#050505] text-xs text-white placeholder:text-zinc-500 focus:border-[#FF2020] focus:outline-none"
          />
        </div>
        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={addingExternal || !externalUrl.trim()}
            className="w-full h-10 px-3 rounded-lg border border-[#FF2020]/40 bg-[#FF2020]/15 hover:bg-[#FF2020]/25 text-xs font-display font-bold tracking-wider text-white disabled:opacity-40"
          >
            {addingExternal ? 'SAVING...' : 'REGISTER URL'}
          </button>
        </div>
      </form>

      {/* Folder Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {folders.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilterFolder(f)}
            className={`px-3 py-1.5 rounded-md text-xs capitalize transition-colors ${
              filterFolder === f
                ? 'bg-white text-black font-medium'
                : 'bg-[#0B0B0D] border border-white/[0.08] text-zinc-400 hover:text-white'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-zinc-400">Loading stored files...</div>
      ) : visibleFiles.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-12 text-center text-sm text-zinc-500">
          No files in this folder yet. Upload to object storage or register a hosted HTTPS URL above.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {visibleFiles.map((file) => (
            <div
              key={file.id}
              className="rounded-xl overflow-hidden border border-white/[0.08] bg-[#0B0B0D] flex flex-col"
            >
              <div className="aspect-[16/10] bg-black flex items-center justify-center overflow-hidden">
                {file.isImage ? (
                  <img src={file.url} alt={file.originalName} className="w-full h-full object-cover" />
                ) : (
                  <FileText className="w-10 h-10 text-zinc-500" />
                )}
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-white truncate" title={file.originalName}>
                    {file.originalName}
                  </p>
                  <p className="text-[11px] font-mono text-zinc-500 tabular-nums mt-0.5 flex items-center justify-between gap-2">
                    <span>{file.folder} · {formatBytes(file.sizeBytes)}</span>
                    {file.storageProvider === 's3' && (
                      <span className="text-[10px] text-emerald-400">Cloudflare R2</span>
                    )}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => copyUrl(file.isImage ? file.url : file.downloadUrl)}
                      aria-label="Copy asset URL"
                      className="p-1.5 text-zinc-400 hover:text-white"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <a
                      href={file.downloadUrl}
                      download
                      aria-label="Download file"
                      className="p-1.5 text-zinc-400 hover:text-white"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(file.id, file.originalName)}
                    aria-label="Delete file"
                    className="p-1.5 text-zinc-400 hover:text-[#FF2020]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. WEBSITE SETTINGS MANAGER
// ============================================================================

export function WebsiteSettingsManager({
  settings,
  token,
  onSaved,
  notify,
}: {
  settings: SiteSettings | null;
  token: string;
  onSaved: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [form, setForm] = useState<SiteSettings>(
    settings || {
      id: 0,
      siteTitle: 'RENZU',
      siteTagline: 'Gaming. Creativity. Technology.',
      siteDescription: '',
      logoText: 'RENZU',
      logoUrl: '',
      faviconUrl: '',
      primaryColor: '#FF2020',
      secondaryColor: '#8B0000',
      footerText: '© 2026 RENZU. All Rights Reserved.',
      contactEmail: 'hello@renzu.example',
      contactUrl: '',
      seoKeywords: '',
      privacyPolicy: '',
      termsOfService: '',
      defaultLanguage: 'en',
      downloadButtonText: 'DOWNLOAD NOW',
      translationsJson: '{}',
    }
  );
  const [saving, setSaving] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'logo' | 'favicon' | null>(null);

  useEffect(() => {
    if (settings) {
      setForm(settings);
    }
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await apiRequest<SiteSettings>(
        '/api/admin/settings',
        { method: 'PUT', body: JSON.stringify(form) },
        token
      );
      if (!saved?.id) throw new Error('Database did not confirm website settings update.');
      await onSaved();
      notify('Website settings saved to PostgreSQL.');
    } catch (err: any) {
      notify(err.message || 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-white">Website Settings &amp; Branding</h2>
          <p className="text-xs text-zinc-400">Update logo, favicon, SEO metadata, colors, contact info, and legal policies.</p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'SAVING...' : 'SAVE SETTINGS'}</span>
        </button>
      </div>

      <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={LABEL_CLS}>Website Title</label>
            <input
              className={INPUT_CLS}
              value={form.siteTitle}
              onChange={(e) => setForm({ ...form, siteTitle: e.target.value })}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Brand Tagline</label>
            <input
              className={INPUT_CLS}
              value={form.siteTagline}
              onChange={(e) => setForm({ ...form, siteTagline: e.target.value })}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Brand Accessibility Label (Alt Text)</label>
            <input
              className={INPUT_CLS}
              value={form.logoText}
              onChange={(e) => setForm({ ...form, logoText: e.target.value })}
            />
            <p className="mt-1 text-[11px] text-zinc-500">
              Used for screen readers and image alt text. RENZU renders pure graphic logos with no text beside them.
            </p>
          </div>
          <div>
            <label className={LABEL_CLS}>Full Logo &amp; Text PNG URL (Homepage / Header / Footer)</label>
            <div className="flex gap-2">
              <input
                className={INPUT_CLS}
                placeholder="Default: /src/assets/images/renzu-logo-full.png"
                value={form.logoUrl || ''}
                onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
              />
              <button
                type="button"
                onClick={() => setPickerTarget('logo')}
                className="px-3 rounded-lg border border-white/12 text-xs text-zinc-200 hover:border-[#FF2020] shrink-0"
              >
                Pick
              </button>
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              Logo + &ldquo;RENZU&rdquo; text (.png) displayed across site pages, Header, Footer, and Admin.
            </p>
          </div>
          <div>
            <label className={LABEL_CLS}>Logo Mark / Favicon PNG URL (Preloader &amp; Maintenance)</label>
            <div className="flex gap-2">
              <input
                className={INPUT_CLS}
                placeholder="Default: /src/assets/images/renzu-logo-mark.png"
                value={form.faviconUrl || ''}
                onChange={(e) => setForm({ ...form, faviconUrl: e.target.value })}
              />
              <button
                type="button"
                onClick={() => setPickerTarget('favicon')}
                className="px-3 rounded-lg border border-white/12 text-xs text-zinc-200 hover:border-[#FF2020] shrink-0"
              >
                Pick
              </button>
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              Icon-only logo (.png, no text) used in Preloader, browser tab, and{' '}
              <a href="/maintenance" target="_blank" rel="noopener noreferrer" className="text-zinc-300 underline hover:text-white">
                /maintenance
              </a>{' '}
              (drop-in file:{' '}
              <a href="/maintenance.html" target="_blank" rel="noopener noreferrer" className="text-zinc-300 underline hover:text-white">
                /maintenance.html
              </a>
              ).
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>Primary Accent Hex</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={form.primaryColor}
                  onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                  className="h-10 w-10 rounded border border-white/12 bg-black cursor-pointer"
                />
                <input
                  className={`${INPUT_CLS} font-mono`}
                  value={form.primaryColor}
                  onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className={LABEL_CLS}>Dark Red Hex</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={form.secondaryColor}
                  onChange={(e) => setForm({ ...form, secondaryColor: e.target.value })}
                  className="h-10 w-10 rounded border border-white/12 bg-black cursor-pointer"
                />
                <input
                  className={`${INPUT_CLS} font-mono`}
                  value={form.secondaryColor}
                  onChange={(e) => setForm({ ...form, secondaryColor: e.target.value })}
                />
              </div>
            </div>
          </div>
          <div>
            <label className={LABEL_CLS}>Default Site Language (New Visitors)</label>
            <select
              className={INPUT_CLS}
              value={form.defaultLanguage || 'en'}
              onChange={(e) =>
                setForm({ ...form, defaultLanguage: e.target.value as SupportedLanguage })
              }
            >
              <option value="en">English (EN)</option>
              <option value="ar">العربية (AR)</option>
              <option value="fr">Français (FR)</option>
            </select>
            <p className="mt-1 text-[11px] text-zinc-500">
              Used for first-time visitors before they select a personal default in the language bar.
            </p>
          </div>
          <div>
            <label className={LABEL_CLS}>Download Button Text (&ldquo;Download Now&rdquo;)</label>
            <input
              className={INPUT_CLS}
              value={form.downloadButtonText ?? 'DOWNLOAD NOW'}
              onChange={(e) => setForm({ ...form, downloadButtonText: e.target.value })}
              placeholder="DOWNLOAD NOW"
            />
            <p className="mt-1 text-[11px] text-zinc-500">
              Global text shown on Download buttons across Gaming and Projects (can also be overridden per item).
            </p>
          </div>
        </div>

        <div>
          <label className={LABEL_CLS}>Site Description (SEO &amp; Footer)</label>
          <textarea
            rows={2}
            className={INPUT_CLS}
            value={form.siteDescription}
            onChange={(e) => setForm({ ...form, siteDescription: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className={LABEL_CLS}>Footer Copyright Text</label>
            <input
              className={INPUT_CLS}
              value={form.footerText}
              onChange={(e) => setForm({ ...form, footerText: e.target.value })}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Contact Email</label>
            <input
              className={INPUT_CLS}
              value={form.contactEmail}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>External Contact Page URL (Optional)</label>
            <input
              className={INPUT_CLS}
              value={form.contactUrl || ''}
              onChange={(e) => setForm({ ...form, contactUrl: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className={LABEL_CLS}>SEO Keywords</label>
          <input
            className={INPUT_CLS}
            value={form.seoKeywords}
            onChange={(e) => setForm({ ...form, seoKeywords: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={LABEL_CLS}>Privacy Policy</label>
            <textarea
              rows={5}
              className={INPUT_CLS}
              value={form.privacyPolicy}
              onChange={(e) => setForm({ ...form, privacyPolicy: e.target.value })}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Terms of Service</label>
            <textarea
              rows={5}
              className={INPUT_CLS}
              value={form.termsOfService}
              onChange={(e) => setForm({ ...form, termsOfService: e.target.value })}
            />
          </div>
        </div>

        <TranslationFieldsPanel
          title="Site Settings — Arabic (AR) & French (FR) Translations"
          translationsJson={form.translationsJson}
          onChange={(nextJson) => setForm({ ...form, translationsJson: nextJson })}
          fields={[
            { key: 'siteTitle', label: 'Website Title' },
            { key: 'siteTagline', label: 'Brand Tagline' },
            { key: 'downloadButtonText', label: 'Download Button Text ("Download Now")' },
            { key: 'siteDescription', label: 'Site Description', type: 'textarea', rows: 2 },
            { key: 'footerText', label: 'Footer Copyright Text' },
            { key: 'seoKeywords', label: 'SEO Keywords' },
            { key: 'privacyPolicy', label: 'Privacy Policy', type: 'textarea', rows: 4 },
            { key: 'termsOfService', label: 'Terms of Service', type: 'textarea', rows: 4 },
          ]}
        />
      </div>

      <MediaPickerModal
        open={Boolean(pickerTarget)}
        token={token}
        folder="general"
        onlyImages
        onClose={() => setPickerTarget(null)}
        onSelect={(file) => {
          if (pickerTarget === 'logo') setForm({ ...form, logoUrl: file.url });
          if (pickerTarget === 'favicon') setForm({ ...form, faviconUrl: file.url });
        }}
      />
    </form>
  );
}

// ============================================================================
// 5. SECURITY PANEL
// ============================================================================

export function SecurityPanel({
  token,
  actor,
  memberName,
  isHeadAdmin,
  sessionId,
  expiresAt,
  onLogout,
  notify,
}: {
  token: string;
  actor: string;
  memberName: string;
  isHeadAdmin: boolean;
  sessionId: string;
  expiresAt: number;
  onLogout: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [sessionTtlHours, setSessionTtlHours] = useState(12);
  const [savingTtl, setSavingTtl] = useState(false);

  // Active Sessions state (Head Admin exclusive)
  const [sessions, setSessions] = useState<AdminActiveSessionItem[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [removingSessionId, setRemovingSessionId] = useState<string | null>(null);

  // PostgreSQL Access Tokens state (`tokens` table — Head Admin exclusive)
  const [tokens, setTokens] = useState<AdminAccessTokenItem[]>([]);
  const [loadingTokens, setLoadingTokens] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newTokenLabel, setNewTokenLabel] = useState('');
  const [newTokenCustom, setNewTokenCustom] = useState('');
  const [newTokenExpiryDays, setNewTokenExpiryDays] = useState('');
  const [newCanAccessControl, setNewCanAccessControl] = useState(true);
  const [newCanAccessPreview, setNewCanAccessPreview] = useState(true);
  const [creatingToken, setCreatingToken] = useState(false);
  const [freshPlainToken, setFreshPlainToken] = useState<{ label: string; memberName: string; value: string } | null>(
    null
  );
  const [copiedFresh, setCopiedFresh] = useState(false);

  // Inline Edit Token state
  const [editingToken, setEditingToken] = useState<{
    id: number;
    isHeadAdmin: boolean;
    memberName: string;
    label: string;
    active: boolean;
    canAccessControl: boolean;
    canAccessPreview: boolean;
    expiresInDays: string;
    clearExpiry: boolean;
    customToken: string;
  } | null>(null);
  const [savingEditToken, setSavingEditToken] = useState(false);

  const loadTokensAndSessions = async () => {
    if (!isHeadAdmin) return;
    setLoadingTokens(true);
    setLoadingSessions(true);
    try {
      const [tokRes, sessRes] = await Promise.all([
        apiRequest<{ tokens: AdminAccessTokenItem[] }>('/api/admin/security/tokens', {}, token),
        apiRequest<{ sessions: AdminActiveSessionItem[] }>('/api/admin/security/sessions', {}, token),
      ]);
      setTokens(tokRes.tokens || []);
      setSessions(sessRes.sessions || []);
    } catch (err: any) {
      notify(err.message || 'Failed to load security data from PostgreSQL.', 'error');
    } finally {
      setLoadingTokens(false);
      setLoadingSessions(false);
    }
  };

  useEffect(() => {
    apiRequest<{ sessionTtlHours: number }>('/api/admin/auth/me', {}, token)
      .then((res) => {
        setSessionTtlHours(res.sessionTtlHours || 12);
      })
      .catch(() => {});
    if (isHeadAdmin) {
      void loadTokensAndSessions();
    }
  }, [token, isHeadAdmin]);

  const handleSaveTtl = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTtl(true);
    try {
      const res = await apiRequest<{ message: string }>(
        '/api/admin/auth/security',
        {
          method: 'PUT',
          body: JSON.stringify({ sessionTtlHours }),
        },
        token
      );
      notify(res.message || 'Session expiration policy updated.');
    } catch (err: any) {
      notify(err.message || 'Unable to update session expiration.', 'error');
    } finally {
      setSavingTtl(false);
    }
  };

  const handleRemoveSession = async (target: AdminActiveSessionItem) => {
    setRemovingSessionId(target.sessionId);
    try {
      await apiRequest(`/api/admin/security/sessions/${encodeURIComponent(target.sessionId)}`, { method: 'DELETE' }, token);
      setSessions((prev) => prev.filter((s) => s.sessionId !== target.sessionId));
      notify(`Removed active session for ${target.memberName || target.actor}.`);
      if (target.isCurrent || (sessionId && target.sessionId === sessionId)) {
        await onLogout();
      }
    } catch (err: any) {
      notify(err.message || 'Unable to remove active session.', 'error');
    } finally {
      setRemovingSessionId(null);
    }
  };

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim() || !newTokenLabel.trim()) return;
    if (!newCanAccessControl && !newCanAccessPreview) {
      notify('Select at least one permission (RENZU Control or RENZU Review / Preview).', 'error');
      return;
    }
    if (newTokenCustom.trim() && newTokenCustom.trim().length < 14) {
      notify('Custom access token must be at least 14 characters.', 'error');
      return;
    }
    setCreatingToken(true);
    try {
      const res = await apiRequest<{ token: AdminAccessTokenItem; plainToken: string }>(
        '/api/admin/security/tokens',
        {
          method: 'POST',
          body: JSON.stringify({
            memberName: newMemberName.trim(),
            label: newTokenLabel.trim(),
            customToken: newTokenCustom.trim() || undefined,
            expiresInDays: newTokenExpiryDays ? Number(newTokenExpiryDays) : undefined,
            canAccessControl: newCanAccessControl,
            canAccessPreview: newCanAccessPreview,
          }),
        },
        token
      );
      setTokens((prev) => {
        const headRows = prev.filter((t) => t.isHeadAdmin);
        const others = prev.filter((t) => !t.isHeadAdmin);
        return [...headRows, res.token, ...others];
      });
      setFreshPlainToken({
        label: res.token.label,
        memberName: res.token.memberName,
        value: res.plainToken,
      });
      setCopiedFresh(false);
      setNewMemberName('');
      setNewTokenLabel('');
      setNewTokenCustom('');
      setNewTokenExpiryDays('');
      setNewCanAccessControl(true);
      setNewCanAccessPreview(true);
      notify(`Access token for "${res.token.memberName}" saved in PostgreSQL.`);
    } catch (err: any) {
      notify(err.message || 'Failed to create access token.', 'error');
    } finally {
      setCreatingToken(false);
    }
  };

  const handleSaveEditToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingToken) return;
    if (!editingToken.label.trim() || !editingToken.memberName.trim()) {
      notify('Member name and label are required.', 'error');
      return;
    }
    if (!editingToken.canAccessControl && !editingToken.canAccessPreview) {
      notify('Each token must keep at least one route permission.', 'error');
      return;
    }
    if (editingToken.customToken.trim() && editingToken.customToken.trim().length < 14) {
      notify('Replacement token secret must be at least 14 characters.', 'error');
      return;
    }
    setSavingEditToken(true);
    try {
      const res = await apiRequest<{ token: AdminAccessTokenItem; plainToken?: string }>(
        `/api/admin/security/tokens/${editingToken.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            memberName: editingToken.memberName.trim(),
            label: editingToken.label.trim(),
            active: editingToken.active,
            canAccessControl: editingToken.canAccessControl,
            canAccessPreview: editingToken.canAccessPreview,
            ...(editingToken.clearExpiry
              ? { clearExpiry: true }
              : editingToken.expiresInDays
                ? { expiresInDays: Number(editingToken.expiresInDays) }
                : {}),
            ...(editingToken.customToken.trim() ? { customToken: editingToken.customToken.trim() } : {}),
          }),
        },
        token
      );
      setTokens((prev) => prev.map((t) => (t.id === editingToken.id ? res.token : t)));
      if (res.plainToken) {
        setFreshPlainToken({
          label: res.token.label,
          memberName: res.token.memberName,
          value: res.plainToken,
        });
        setCopiedFresh(false);
      }
      setEditingToken(null);
      await loadTokensAndSessions();
      notify(`Updated token for "${res.token.memberName}" in PostgreSQL.`);
    } catch (err: any) {
      notify(err.message || 'Failed to update access token.', 'error');
    } finally {
      setSavingEditToken(false);
    }
  };

  const handleToggleToken = async (item: AdminAccessTokenItem) => {
    if (item.isHeadAdmin) return;
    try {
      const res = await apiRequest<{ token: AdminAccessTokenItem }>(
        `/api/admin/security/tokens/${item.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ active: !item.active }),
        },
        token
      );
      setTokens((prev) => prev.map((t) => (t.id === item.id ? res.token : t)));
      if (!res.token.active) {
        await loadTokensAndSessions();
      }
      notify(`Token for "${item.memberName}" ${res.token.active ? 'activated' : 'revoked'} in PostgreSQL.`);
    } catch (err: any) {
      notify(err.message || 'Unable to update token status.', 'error');
    }
  };

  const handleToggleTokenScope = async (
    item: AdminAccessTokenItem,
    scope: 'canAccessControl' | 'canAccessPreview'
  ) => {
    if (item.isHeadAdmin) return;
    const nextControl = scope === 'canAccessControl' ? !item.canAccessControl : item.canAccessControl;
    const nextPreview = scope === 'canAccessPreview' ? !item.canAccessPreview : item.canAccessPreview;
    if (!nextControl && !nextPreview) {
      notify('A token must have at least one route permission enabled.', 'error');
      return;
    }
    try {
      const res = await apiRequest<{ token: AdminAccessTokenItem }>(
        `/api/admin/security/tokens/${item.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            canAccessControl: nextControl,
            canAccessPreview: nextPreview,
          }),
        },
        token
      );
      setTokens((prev) => prev.map((t) => (t.id === item.id ? res.token : t)));
      await loadTokensAndSessions();
      notify(`Updated route permissions for "${item.memberName}".`);
    } catch (err: any) {
      notify(err.message || 'Unable to update token permissions.', 'error');
    }
  };

  const handleDeleteToken = async (item: AdminAccessTokenItem) => {
    if (item.isHeadAdmin) return;
    try {
      await apiRequest(`/api/admin/security/tokens/${item.id}`, { method: 'DELETE' }, token);
      setTokens((prev) => prev.filter((t) => t.id !== item.id));
      await loadTokensAndSessions();
      notify(`Deleted token for "${item.memberName}" and terminated its active sessions.`);
    } catch (err: any) {
      notify(err.message || 'Unable to delete token.', 'error');
    }
  };

  const copyFreshToken = async () => {
    if (!freshPlainToken) return;
    try {
      await navigator.clipboard.writeText(freshPlainToken.value);
      setCopiedFresh(true);
      notify('Access token copied to clipboard.');
    } catch {
      notify('Copy failed.', 'error');
    }
  };

  const parseDeviceShort = (ua: string) => {
    if (!ua) return 'Unknown device';
    const browser = /Edg/i.test(ua)
      ? 'Edge'
      : /Chrome/i.test(ua)
        ? 'Chrome'
        : /Firefox/i.test(ua)
          ? 'Firefox'
          : /Safari/i.test(ua)
            ? 'Safari'
            : /curl/i.test(ua)
              ? 'API Client'
              : 'Browser';
    const os = /iPhone|iPad/i.test(ua)
      ? 'iOS'
      : /Android/i.test(ua)
        ? 'Android'
        : /Windows/i.test(ua)
          ? 'Windows'
          : /Mac OS/i.test(ua)
            ? 'macOS'
            : /Linux/i.test(ua)
              ? 'Linux'
              : 'Web';
    return `${browser} · ${os}`;
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-lg font-display font-bold text-white">Access &amp; Security Controls</h2>
        <p className="text-xs text-zinc-400">
          Member-assigned PostgreSQL access tokens, live session termination, and Head Admin governance.
        </p>
      </div>

      {/* Active Operator Identity Summary */}
      <div
        className={`rounded-xl border p-6 space-y-3 text-sm ${
          isHeadAdmin ? 'border-[#FF2020]/40 bg-[#120709]/80' : 'border-white/[0.08] bg-[#0B0B0D]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#FF3B3B] text-xs font-display font-semibold tracking-wider">
            {isHeadAdmin ? <Crown className="w-4 h-4" /> : <UserCheck className="w-4 h-4 text-emerald-400" />}
            <span>{isHeadAdmin ? 'HEAD ADMIN SESSION (FULL AUTHORITY)' : 'MEMBER OPERATOR SESSION'}</span>
          </div>
          {isHeadAdmin && (
            <span className="px-2.5 py-0.5 rounded bg-[#FF2020]/20 border border-[#FF2020]/50 text-[10px] font-mono text-red-200">
              PERMANENT HEAD ADMIN · RAYEN
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 text-xs">
          <div>
            <p className="text-zinc-500">Operator Member Name</p>
            <p className="text-white font-display font-bold mt-0.5">{memberName || actor}</p>
          </div>
          <div>
            <p className="text-zinc-500">Token Label</p>
            <p className="text-zinc-200 font-medium mt-0.5">{actor}</p>
          </div>
          <div>
            <p className="text-zinc-500">Session Expires</p>
            <p className="text-white font-mono tabular-nums mt-0.5">
              {new Date(expiresAt).toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-zinc-500">Token Management</p>
            <p className={`mt-0.5 font-medium ${isHeadAdmin ? 'text-emerald-400' : 'text-amber-300'}`}>
              {isHeadAdmin ? 'Unlocked (Head Admin)' : 'Restricted to Rayen'}
            </p>
          </div>
        </div>
      </div>

      {/* Non-Head-Admin Notice */}
      {!isHeadAdmin ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.07] p-6 flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg border border-amber-500/30 bg-amber-500/15 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5 text-amber-300" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-sm font-display font-bold text-white">
              Token &amp; Session Management is Exclusive to Head Admin (Rayen)
            </h3>
            <p className="text-xs text-zinc-300 leading-relaxed">
              You are signed in as <span className="text-white font-semibold">{memberName || actor}</span>. Delegated member tokens can manage RENZU content, media, and platform settings, but creating, editing, or deleting access tokens and kicking open sessions are strictly reserved for Head Admin <span className="text-[#FF5A5A] font-semibold">Rayen</span>.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* 1. ACTIVE OPEN SESSIONS MANAGER (HEAD ADMIN EXCLUSIVE) */}
          <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-display font-bold text-white flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-[#FF3B3B]" />
                  <span>Active Open Sessions ({sessions.length})</span>
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Every member currently logged into RENZU Control or RENZU Review. Removing a session immediately blocks their next request.
                </p>
              </div>
              <button
                type="button"
                onClick={loadTokensAndSessions}
                disabled={loadingSessions}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-white/12 bg-[#050505] hover:border-[#FF2020] text-xs text-zinc-300 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingSessions ? 'animate-spin text-[#FF2020]' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {loadingSessions && sessions.length === 0 ? (
              <p className="text-xs text-zinc-400 py-4 text-center">Loading active PostgreSQL sessions...</p>
            ) : sessions.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center">No active sessions recorded.</p>
            ) : (
              <div className="space-y-2.5">
                {sessions.map((sess) => (
                  <div
                    key={sess.sessionId}
                    className={`rounded-lg border p-4 flex flex-wrap items-center justify-between gap-4 ${
                      sess.isCurrent
                        ? 'border-[#FF2020]/35 bg-[#FF2020]/[0.05]'
                        : 'border-white/[0.06] bg-[#060608]'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {sess.isHeadAdmin ? (
                          <Crown className="w-3.5 h-3.5 text-[#FF3B3B] shrink-0" />
                        ) : (
                          <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        )}
                        <span className="text-sm font-display font-bold text-white">
                          {sess.memberName || sess.actor}
                        </span>
                        <span className="text-[11px] text-zinc-400">({sess.actor})</span>
                        {sess.isCurrent && (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-mono text-emerald-300">
                            THIS SESSION
                          </span>
                        )}
                        {sess.isHeadAdmin && (
                          <span className="px-2 py-0.5 rounded bg-[#FF2020]/15 border border-[#FF2020]/40 text-[10px] font-mono text-red-200">
                            HEAD ADMIN
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-400 font-mono">
                        <span>{parseDeviceShort(sess.userAgent)}</span>
                        {sess.ipAddress && <span>IP: {sess.ipAddress}</span>}
                        <span>Last active: {new Date(sess.lastSeenAt).toLocaleString()}</span>
                        <span>
                          Scope: {sess.canAccessControl ? 'Control' : ''}
                          {sess.canAccessControl && sess.canAccessPreview ? ' + ' : ''}
                          {sess.canAccessPreview ? 'Review' : ''}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveSession(sess)}
                      disabled={removingSessionId === sess.sessionId}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#FF2020]/40 bg-[#FF2020]/10 hover:bg-[#FF2020] text-red-200 hover:text-white text-xs font-display font-semibold tracking-wider transition-all cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {removingSessionId === sess.sessionId ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UserX className="w-3.5 h-3.5" />
                      )}
                      <span>{sess.isCurrent ? 'END MY SESSION' : 'REMOVE SESSION'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 2. POSTGRESQL ACCESS TOKENS MANAGER (CREATE, EDIT, DELETE — HEAD ADMIN EXCLUSIVE) */}
          <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-display font-bold text-white flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#FF3B3B]" />
                  <span>Access Tokens Manager (PostgreSQL &ldquo;tokens&rdquo; Table)</span>
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Assign each token to a team member&apos;s name (shown when they open RENZU Control). Rayen&apos;s Head Admin master token is permanent and cannot be deleted.
                </p>
              </div>
              <span className="text-[11px] font-mono text-zinc-400">
                {tokens.filter((t) => t.active).length} active / {tokens.length} total
              </span>
            </div>

            {freshPlainToken && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-display font-bold text-emerald-200">
                    Token Ready for {freshPlainToken.memberName} ({freshPlainToken.label}) — Copy Now (Shown Once)
                  </p>
                  <button
                    type="button"
                    onClick={() => setFreshPlainToken(null)}
                    className="text-[11px] text-emerald-300/80 hover:text-white cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <code className="flex-1 px-3 py-2 rounded-lg bg-black/70 border border-emerald-500/25 font-mono text-xs text-emerald-100 break-all select-all">
                    {freshPlainToken.value}
                  </code>
                  <button
                    type="button"
                    onClick={copyFreshToken}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-display font-bold tracking-wider shrink-0 cursor-pointer"
                  >
                    {copiedFresh ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedFresh ? 'COPIED' : 'COPY TOKEN'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Create New Member Token Form */}
            <form onSubmit={handleCreateToken} className="rounded-lg border border-white/[0.06] bg-[#060608] p-4 space-y-3">
              <p className="text-xs font-medium text-zinc-200">Create New Member Access Token</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className={LABEL_CLS}>Member Name *</label>
                  <input
                    required
                    className={INPUT_CLS}
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    placeholder="e.g. Sami, Alex, Nour"
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>Token Label / Role *</label>
                  <input
                    required
                    className={INPUT_CLS}
                    value={newTokenLabel}
                    onChange={(e) => setNewTokenLabel(e.target.value)}
                    placeholder="e.g. Content Editor, Reviewer"
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>Custom Token (14+ chars)</label>
                  <input
                    type="password"
                    className={INPUT_CLS}
                    value={newTokenCustom}
                    onChange={(e) => setNewTokenCustom(e.target.value)}
                    placeholder="Auto-generate if empty"
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>Expires In (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    className={`${INPUT_CLS} font-mono tabular-nums`}
                    value={newTokenExpiryDays}
                    onChange={(e) => setNewTokenExpiryDays(e.target.value)}
                    placeholder="Never expires"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newCanAccessControl}
                    onChange={(e) => setNewCanAccessControl(e.target.checked)}
                    className="accent-[#FF2020]"
                  />
                  <span>
                    Allow <span className="font-mono text-white">/renzu-control</span> (CMS Content)
                  </span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newCanAccessPreview}
                    onChange={(e) => setNewCanAccessPreview(e.target.checked)}
                    className="accent-[#FF2020]"
                  />
                  <span>
                    Allow <span className="font-mono text-white">/renzu-review</span> &amp;{' '}
                    <span className="font-mono text-white">/renzu-preview</span>
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={
                  creatingToken ||
                  !newMemberName.trim() ||
                  !newTokenLabel.trim() ||
                  (!newCanAccessControl && !newCanAccessPreview)
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF2020] hover:bg-[#e01919] disabled:opacity-50 text-white text-xs font-display font-bold tracking-wider cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{creatingToken ? 'SAVING TO POSTGRESQL...' : 'CREATE MEMBER TOKEN'}</span>
              </button>
            </form>

            {/* Inline Edit Token Form */}
            {editingToken && (
              <form
                onSubmit={handleSaveEditToken}
                className="rounded-xl border border-[#FF2020]/40 bg-[#120709]/80 p-5 space-y-4"
              >
                <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                  <h4 className="text-xs font-display font-bold text-white flex items-center gap-2">
                    <Edit3 className="w-3.5 h-3.5 text-[#FF3B3B]" />
                    <span>Edit Member Token — {editingToken.memberName}</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => setEditingToken(null)}
                    className="text-zinc-400 hover:text-white cursor-pointer"
                    aria-label="Cancel edit"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={LABEL_CLS}>Member Name *</label>
                    <input
                      required
                      disabled={editingToken.isHeadAdmin}
                      className={`${INPUT_CLS} disabled:opacity-60`}
                      value={editingToken.memberName}
                      onChange={(e) => setEditingToken({ ...editingToken, memberName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>Token Label *</label>
                    <input
                      required
                      className={INPUT_CLS}
                      value={editingToken.label}
                      onChange={(e) => setEditingToken({ ...editingToken, label: e.target.value })}
                    />
                  </div>
                  {!editingToken.isHeadAdmin && (
                    <>
                      <div>
                        <label className={LABEL_CLS}>Replace Secret Token (Optional, 14+ chars)</label>
                        <input
                          type="password"
                          className={INPUT_CLS}
                          value={editingToken.customToken}
                          onChange={(e) => setEditingToken({ ...editingToken, customToken: e.target.value })}
                          placeholder="Leave blank to keep existing secret"
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLS}>Reset Expiry (Days from today)</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={3650}
                            disabled={editingToken.clearExpiry}
                            className={`${INPUT_CLS} font-mono tabular-nums disabled:opacity-50`}
                            value={editingToken.expiresInDays}
                            onChange={(e) => setEditingToken({ ...editingToken, expiresInDays: e.target.value })}
                            placeholder="Unchanged"
                          />
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300 shrink-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editingToken.clearExpiry}
                              onChange={(e) => setEditingToken({ ...editingToken, clearExpiry: e.target.checked })}
                              className="accent-[#FF2020]"
                            />
                            <span>Never</span>
                          </label>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {!editingToken.isHeadAdmin && (
                  <div className="flex flex-wrap items-center gap-5">
                    <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingToken.canAccessControl}
                        onChange={(e) => setEditingToken({ ...editingToken, canAccessControl: e.target.checked })}
                        className="accent-[#FF2020]"
                      />
                      <span>Allow /renzu-control</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingToken.canAccessPreview}
                        onChange={(e) => setEditingToken({ ...editingToken, canAccessPreview: e.target.checked })}
                        className="accent-[#FF2020]"
                      />
                      <span>Allow /renzu-review &amp; /renzu-preview</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingToken.active}
                        onChange={(e) => setEditingToken({ ...editingToken, active: e.target.checked })}
                        className="accent-[#FF2020]"
                      />
                      <span>Token Active</span>
                    </label>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEditingToken(null)}
                    className="px-4 py-2 rounded-lg border border-white/12 text-xs text-zinc-300 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEditToken}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingEditToken ? 'SAVING...' : 'SAVE CHANGES'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Tokens Table */}
            {loadingTokens ? (
              <p className="text-xs text-zinc-400 py-4 text-center">Loading PostgreSQL access tokens...</p>
            ) : tokens.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center">No tokens found in database.</p>
            ) : (
              <div className="rounded-lg border border-white/[0.06] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.06] text-zinc-400 bg-white/[0.02]">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Member</th>
                      <th className="py-2.5 px-3 font-medium">Label</th>
                      <th className="py-2.5 px-3 font-medium">Hint</th>
                      <th className="py-2.5 px-3 font-medium">Allowed Routes</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 px-3 font-medium">Last Used</th>
                      <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {tokens.map((tok) => (
                      <tr
                        key={tok.id}
                        className={tok.isHeadAdmin ? 'bg-[#FF2020]/[0.05]' : 'hover:bg-white/[0.02]'}
                      >
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {tok.isHeadAdmin ? (
                              <Crown className="w-3.5 h-3.5 text-[#FF3B3B] shrink-0" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                            )}
                            <span className="text-white font-display font-semibold">
                              {tok.memberName || tok.label}
                            </span>
                          </div>
                          {tok.isHeadAdmin && (
                            <span className="inline-block mt-0.5 text-[10px] font-mono text-[#FF5A5A]">
                              HEAD ADMIN · PERMANENT
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-zinc-200 font-medium">
                          {tok.label}
                          {tok.expiresAt && (
                            <span className="block text-[10px] text-zinc-500 font-mono">
                              Expires {new Date(tok.expiresAt).toLocaleDateString()}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-zinc-400 whitespace-nowrap">
                          {tok.tokenHint || '••••'}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={tok.isHeadAdmin}
                              onClick={() => handleToggleTokenScope(tok, 'canAccessControl')}
                              title={
                                tok.isHeadAdmin
                                  ? 'Head Admin always retains Control permission'
                                  : 'Toggle /renzu-control permission'
                              }
                              className={`px-2 py-0.5 rounded border text-[10px] font-mono transition-colors ${
                                tok.isHeadAdmin ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'
                              } ${
                                tok.canAccessControl
                                  ? 'border-[#FF2020]/50 bg-[#FF2020]/15 text-red-200'
                                  : 'border-white/10 bg-black/40 text-zinc-500 hover:text-zinc-300'
                              }`}
                            >
                              Control
                            </button>
                            <button
                              type="button"
                              disabled={tok.isHeadAdmin}
                              onClick={() => handleToggleTokenScope(tok, 'canAccessPreview')}
                              title={
                                tok.isHeadAdmin
                                  ? 'Head Admin always retains Review permission'
                                  : 'Toggle /renzu-review & /renzu-preview permission'
                              }
                              className={`px-2 py-0.5 rounded border text-[10px] font-mono transition-colors ${
                                tok.isHeadAdmin ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'
                              } ${
                                tok.canAccessPreview
                                  ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
                                  : 'border-white/10 bg-black/40 text-zinc-500 hover:text-zinc-300'
                              }`}
                            >
                              Review
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={tok.active ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
                            {tok.isHeadAdmin ? 'Permanent' : tok.active ? 'Active' : 'Revoked'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-zinc-400 tabular-nums whitespace-nowrap">
                          {tok.lastUsedAt ? new Date(tok.lastUsedAt).toLocaleString() : 'Never'}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {tok.isHeadAdmin ? (
                            <span
                              title="Rayen's permanent Head Admin token cannot be revoked or deleted"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#FF2020]/30 bg-[#FF2020]/10 text-[10px] font-mono text-red-200"
                            >
                              <Lock className="w-3 h-3" />
                              <span>PROTECTED</span>
                            </span>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingToken({
                                    id: tok.id,
                                    isHeadAdmin: tok.isHeadAdmin,
                                    memberName: tok.memberName || tok.label,
                                    label: tok.label,
                                    active: tok.active,
                                    canAccessControl: tok.canAccessControl,
                                    canAccessPreview: tok.canAccessPreview,
                                    expiresInDays: '',
                                    clearExpiry: false,
                                    customToken: '',
                                  })
                                }
                                aria-label={`Edit ${tok.memberName}`}
                                className="px-2 py-1 rounded border border-white/12 text-[11px] text-zinc-300 hover:text-white hover:border-[#FF2020] cursor-pointer inline-flex items-center gap-1"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleToken(tok)}
                                className="px-2 py-1 rounded border border-white/12 text-[11px] text-zinc-300 hover:text-white hover:border-[#FF2020] cursor-pointer"
                              >
                                {tok.active ? 'Revoke' : 'Enable'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteToken(tok)}
                                aria-label={`Delete ${tok.memberName}`}
                                className="p-1.5 text-zinc-400 hover:text-[#FF2020] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 3. SESSION TTL POLICY (HEAD ADMIN EXCLUSIVE) */}
          <form onSubmit={handleSaveTtl} className="rounded-xl border border-white/[0.08] bg-[#0B0B0D] p-6 space-y-4">
            <h3 className="text-sm font-display font-bold text-white">Default Session Duration</h3>
            <div className="flex flex-wrap items-end gap-4">
              <div>
                <label className={LABEL_CLS}>Session Expiration (Hours, 1–168)</label>
                <input
                  type="number"
                  min={1}
                  max={168}
                  className={`${INPUT_CLS} font-mono tabular-nums w-44`}
                  value={sessionTtlHours}
                  onChange={(e) => setSessionTtlHours(Number(e.target.value) || 12)}
                />
              </div>
              <button
                type="submit"
                disabled={savingTtl}
                className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{savingTtl ? 'SAVING...' : 'SAVE TTL'}</span>
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
