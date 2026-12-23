import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Cloud, FileText, Link2, Loader2, RefreshCw, Upload, X } from 'lucide-react';
import { apiRequest, formatBytes } from '../../lib/api';
import type { MediaFileItem, ObjectStorageStatus } from '../../types/renzu';

interface MediaPickerModalProps {
  open: boolean;
  token: string;
  folder?: string;
  onlyImages?: boolean;
  onClose: () => void;
  onSelect: (file: MediaFileItem) => void;
}

export function MediaPickerModal({
  open,
  token,
  folder = 'general',
  onlyImages = false,
  onClose,
  onSelect,
}: MediaPickerModalProps) {
  const [files, setFiles] = useState<MediaFileItem[]>([]);
  const [storage, setStorage] = useState<ObjectStorageStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [syncingR2, setSyncingR2] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [externalUrl, setExternalUrl] = useState('');
  const [addingExternal, setAddingExternal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFiles = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ files: MediaFileItem[]; storage?: ObjectStorageStatus }>(
        '/api/admin/media',
        {},
        token
      );
      setFiles(res.files || []);
      setStorage(res.storage || null);
    } catch (err: any) {
      setError(err.message || 'Failed to load media library.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) loadFiles();
  }, [open]);

  if (!open) return null;

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setUploading(true);
    setError(null);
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
      onSelect(uploaded);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAddExternal = async () => {
    if (!externalUrl.trim() || addingExternal) return;
    setAddingExternal(true);
    setError(null);
    try {
      const created = await apiRequest<MediaFileItem>(
        '/api/admin/media/external',
        {
          method: 'POST',
          body: JSON.stringify({ url: externalUrl.trim(), folder }),
        },
        token
      );
      setFiles((prev) => [created, ...prev]);
      setExternalUrl('');
      onSelect(created);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to register asset URL.');
    } finally {
      setAddingExternal(false);
    }
  };

  const handleSyncR2 = async () => {
    setSyncingR2(true);
    setError(null);
    setSyncMessage(null);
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
      setSyncMessage(
        `Cloudflare R2 (${res.bucket}): ${res.importedCount} imported, ${res.updatedCount} updated (${res.totalInBucket} total in bucket).`
      );
    } catch (err: any) {
      setError(err.message || 'Failed to import media from Cloudflare R2.');
    } finally {
      setSyncingR2(false);
    }
  };

  const filtered = onlyImages ? files.filter((f) => f.isImage) : files;

  const modalContent = (
    <div
      className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Media Library Picker"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[82vh] flex flex-col rounded-xl border border-white/12 bg-[#0B0B0D] overflow-hidden shadow-2xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-white/[0.08]">
          <div>
            <h2 className="text-base font-display font-bold text-white flex items-center gap-2">
              <span>Cloudflare R2 Media Library</span>
              {storage?.configured && storage.bucket && (
                <span className="text-[10px] font-mono text-emerald-300 border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 rounded">
                  R2 · {storage.bucket}
                </span>
              )}
            </h2>
            <p className="text-xs text-zinc-400">
              Upload images directly to Cloudflare R2 or import existing assets from your Cloudflare R2 bucket.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSyncR2}
              disabled={syncingR2 || Boolean(storage && !storage.configured)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/12 bg-white/[0.04] hover:border-[#FF2020] text-xs font-medium text-zinc-200 hover:text-white disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingR2 ? 'animate-spin' : ''}`} />
              <span>{syncingR2 ? 'Importing R2...' : 'Import from R2'}</span>
            </button>
            <label
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-white text-xs font-display font-bold tracking-wider transition-colors ${
                storage && !storage.configured
                  ? 'bg-zinc-800 text-zinc-400 cursor-not-allowed'
                  : 'cursor-pointer bg-[#FF2020] hover:bg-[#e01919]'
              }`}
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{uploading ? 'Uploading to R2...' : 'Upload to R2'}</span>
              <input
                type="file"
                accept={onlyImages ? 'image/png,image/jpeg,image/webp,image/gif,image/avif' : undefined}
                onChange={handleUpload}
                className="sr-only"
                disabled={uploading || Boolean(storage && !storage.configured)}
              />
            </label>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-2 text-zinc-400 hover:text-white rounded-md hover:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {syncMessage && (
            <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-200 flex items-center gap-2">
              <Cloud className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{syncMessage}</span>
            </div>
          )}
          {storage && !storage.configured && (
            <div className="p-3.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs text-amber-100 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-amber-200">Object Storage Not Configured</p>
                <p className="text-amber-100/80 leading-relaxed">
                  Direct binary uploads require S3-compatible object storage (Cloudflare R2, AWS S3, Backblaze B2, or MinIO). Missing:{' '}
                  <span className="font-mono">{storage.missingVars.join(', ')}</span>. You can register a hosted HTTPS URL below in the meantime.
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Link2 className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddExternal();
                  }
                }}
                placeholder="Register external HTTPS image or file URL (R2, CDN, Cloudinary, GitHub Releases)..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-white/12 bg-[#050505] text-xs text-white placeholder:text-zinc-500 focus:border-[#FF2020] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleAddExternal()}
              disabled={addingExternal || !externalUrl.trim()}
              className="h-9 px-3.5 rounded-lg border border-white/15 bg-white/[0.05] hover:border-[#FF2020] text-xs font-medium text-white disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {addingExternal ? 'Saving...' : 'Save URL'}
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-lg border border-[#FF2020]/40 bg-[#FF2020]/10 text-xs text-red-200">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-sm text-zinc-400">Loading stored files...</div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-zinc-500">
              No matching files stored yet. Upload to object storage or register an external HTTPS URL above.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {filtered.map((file) => (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => {
                    onSelect(file);
                    onClose();
                  }}
                  className="group text-left rounded-lg overflow-hidden border border-white/[0.08] bg-[#060608] hover:border-[#FF2020] transition-all flex flex-col"
                >
                  <div className="aspect-[4/3] bg-black flex items-center justify-center overflow-hidden">
                    {file.isImage ? (
                      <img
                        src={file.url}
                        alt={file.originalName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <FileText className="w-8 h-8 text-zinc-500 group-hover:text-[#FF2020] transition-colors" />
                    )}
                  </div>
                  <div className="p-2.5">
                    <p className="text-xs text-white font-medium truncate">{file.originalName}</p>
                    <p className="text-[11px] font-mono text-zinc-500 tabular-nums mt-0.5 flex items-center justify-between gap-1">
                      <span>{file.storageProvider === 'external' ? 'external URL' : formatBytes(file.sizeBytes)}</span>
                      {file.storageProvider === 's3' && (
                        <span className="text-[10px] text-emerald-400">R2</span>
                      )}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
