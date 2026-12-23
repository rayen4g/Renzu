import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Edit3,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  Monitor,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { apiRequest, formatDate } from '../../lib/api';
import type { EarlyAccessSessionItem, EarlyAccessTokenItem } from '../../types/renzu';

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function addDaysLocalInput(days: number): string {
  return toLocalDateTimeInputValue(new Date(Date.now() + days * 24 * 3600 * 1000));
}

function formatDateTimeShort(raw: string | null | undefined): string {
  if (!raw) return 'Never';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

type TokenFilter = 'all' | 'active' | 'expired' | 'revoked';

export function EarlyAccessManager({
  token,
  isHeadAdmin,
  notify,
}: {
  token: string;
  isHeadAdmin: boolean;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [tokens, setTokens] = useState<EarlyAccessTokenItem[]>([]);
  const [sessions, setSessions] = useState<EarlyAccessSessionItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Create form state
  const [testerName, setTesterName] = useState('');
  const [note, setNote] = useState('');
  const [expiresAtInput, setExpiresAtInput] = useState(() => addDaysLocalInput(7));
  const [customToken, setCustomToken] = useState('');
  const [creating, setCreating] = useState(false);

  // Freshly generated token reveal state
  const [freshToken, setFreshToken] = useState<{
    testerName: string;
    value: string;
    expiresAt: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<'token' | 'invite' | 'portal' | null>(null);

  // Filter & search state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<TokenFilter>('all');

  // Edit state
  const [editing, setEditing] = useState<{
    id: number;
    testerName: string;
    note: string;
    expiresAt: string;
    active: boolean;
    customToken: string;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Confirm delete & session removal state
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [removingSessionId, setRemovingSessionId] = useState<string | null>(null);

  const portalUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/early-access` : '/early-access';

  const loadData = useCallback(async () => {
    if (!isHeadAdmin) return;
    setLoading(true);
    try {
      const res = await apiRequest<{
        tokens: EarlyAccessTokenItem[];
        sessions: EarlyAccessSessionItem[];
      }>('/api/admin/early-access/tokens', {}, token);
      setTokens(res.tokens || []);
      setSessions(res.sessions || []);
    } catch (err: any) {
      notify(err?.message || 'Failed to load Early Access records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isHeadAdmin, token, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const copyText = async (value: string, key: 'token' | 'invite' | 'portal', label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      notify(`${label} copied to clipboard.`);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2200);
    } catch {
      notify('Unable to copy automatically. Please copy manually.', 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testerName.trim()) {
      notify('Enter the tester username first.', 'error');
      return;
    }
    if (!expiresAtInput) {
      notify('Select an expiration date and time.', 'error');
      return;
    }
    const parsedExp = new Date(expiresAtInput);
    if (Number.isNaN(parsedExp.getTime()) || parsedExp.getTime() <= Date.now() + 60_000) {
      notify('Expiration date must be in the future.', 'error');
      return;
    }
    if (customToken.trim() && customToken.trim().length < 8) {
      notify('Custom Early Access token must be at least 8 characters.', 'error');
      return;
    }

    setCreating(true);
    try {
      const res = await apiRequest<{ token: EarlyAccessTokenItem; plainToken: string }>(
        '/api/admin/early-access/tokens',
        {
          method: 'POST',
          body: JSON.stringify({
            testerName: testerName.trim(),
            note: note.trim(),
            expiresAt: parsedExp.toISOString(),
            customToken: customToken.trim() || undefined,
          }),
        },
        token
      );
      setTokens((prev) => [res.token, ...prev]);
      setFreshToken({
        testerName: res.token.testerName,
        value: res.plainToken,
        expiresAt: res.token.expiresAt,
      });
      setTesterName('');
      setNote('');
      setCustomToken('');
      setExpiresAtInput(addDaysLocalInput(7));
      notify(`Early Access token created for ${res.token.testerName}.`);
    } catch (err: any) {
      notify(err?.message || 'Failed to create Early Access token.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.testerName.trim()) {
      notify('Tester username cannot be empty.', 'error');
      return;
    }
    const parsedExp = new Date(editing.expiresAt);
    if (Number.isNaN(parsedExp.getTime())) {
      notify('Enter a valid expiration date.', 'error');
      return;
    }
    if (editing.customToken.trim() && editing.customToken.trim().length < 8) {
      notify('Replacement token must be at least 8 characters.', 'error');
      return;
    }

    setSavingEdit(true);
    try {
      const res = await apiRequest<{ token: EarlyAccessTokenItem; plainToken?: string }>(
        `/api/admin/early-access/tokens/${editing.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            testerName: editing.testerName.trim(),
            note: editing.note.trim(),
            active: editing.active,
            expiresAt: parsedExp.toISOString(),
            ...(editing.customToken.trim() ? { customToken: editing.customToken.trim() } : {}),
          }),
        },
        token
      );
      setTokens((prev) => prev.map((item) => (item.id === editing.id ? res.token : item)));
      if (res.plainToken) {
        setFreshToken({
          testerName: res.token.testerName,
          value: res.plainToken,
          expiresAt: res.token.expiresAt,
        });
      }
      setEditing(null);
      notify(`Updated Early Access token for ${res.token.testerName}.`);
      void loadData();
    } catch (err: any) {
      notify(err?.message || 'Failed to update Early Access token.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (item: EarlyAccessTokenItem) => {
    try {
      const res = await apiRequest<{ token: EarlyAccessTokenItem }>(
        `/api/admin/early-access/tokens/${item.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ active: !item.active }),
        },
        token
      );
      setTokens((prev) => prev.map((t) => (t.id === item.id ? res.token : t)));
      if (!res.token.active) {
        setSessions((prev) => prev.filter((s) => s.tokenId !== item.id));
      }
      notify(
        res.token.active
          ? `Re-enabled Early Access token for ${res.token.testerName}.`
          : `Revoked Early Access token for ${res.token.testerName}.`
      );
    } catch (err: any) {
      notify(err?.message || 'Failed to toggle Early Access token.', 'error');
    }
  };

  const handleDelete = async (id: number, name: string) => {
    setDeletingId(id);
    try {
      await apiRequest(`/api/admin/early-access/tokens/${id}`, { method: 'DELETE' }, token);
      setTokens((prev) => prev.filter((t) => t.id !== id));
      setSessions((prev) => prev.filter((s) => s.tokenId !== id));
      setConfirmDeleteId(null);
      notify(`Deleted Early Access token for ${name}.`);
    } catch (err: any) {
      notify(err?.message || 'Failed to delete Early Access token.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleRemoveSession = async (session: EarlyAccessSessionItem) => {
    setRemovingSessionId(session.sessionId);
    try {
      await apiRequest(
        `/api/admin/early-access/sessions/${encodeURIComponent(session.sessionId)}`,
        { method: 'DELETE' },
        token
      );
      setSessions((prev) => prev.filter((s) => s.sessionId !== session.sessionId));
      notify(`Ended Early Access session for ${session.testerName}.`);
    } catch (err: any) {
      notify(err?.message || 'Failed to end Early Access session.', 'error');
    } finally {
      setRemovingSessionId(null);
    }
  };

  const nowMs = Date.now();
  const stats = useMemo(() => {
    let active = 0;
    let expired = 0;
    let revoked = 0;
    for (const item of tokens) {
      const isExpired = new Date(item.expiresAt).getTime() <= nowMs;
      if (!item.active) revoked++;
      else if (isExpired) expired++;
      else active++;
    }
    return { total: tokens.length, active, expired, revoked };
  }, [tokens, nowMs]);

  const filteredTokens = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tokens.filter((item) => {
      const isExpired = new Date(item.expiresAt).getTime() <= nowMs;
      if (statusFilter === 'active' && (!item.active || isExpired)) return false;
      if (statusFilter === 'expired' && (!item.active || !isExpired)) return false;
      if (statusFilter === 'revoked' && item.active) return false;
      if (!q) return true;
      return (
        item.testerName.toLowerCase().includes(q) ||
        (item.note || '').toLowerCase().includes(q) ||
        item.tokenHint.toLowerCase().includes(q)
      );
    });
  }, [tokens, searchQuery, statusFilter, nowMs]);

  if (!isHeadAdmin) {
    return (
      <div className="max-w-2xl mx-auto rounded-2xl border border-white/[0.1] bg-[#0B0B0D] p-8 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-xl border border-amber-400/30 bg-amber-500/10 flex items-center justify-center text-amber-300">
          <Lock className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-display font-bold text-white">Head Admin Exclusive</h2>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Early Access tester tokens and active tester sessions are managed exclusively by{' '}
            <span className="text-white font-semibold">Head Admin Rayen</span>. Other admin tokens cannot view,
            create, edit, or revoke Early Access invitations.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Top Header & Portal URL Bar */}
      <div className="rounded-2xl border border-white/[0.09] bg-[#0B0B0D] p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-amber-300 font-medium">
              <Crown className="w-3.5 h-3.5" />
              <span>Head Admin (Rayen) · Dedicated Neon Table: early_access_tokens</span>
            </div>
            <h2 className="text-xl font-display font-bold text-white">RENZU Early Access Program</h2>
            <p className="text-xs text-zinc-400 max-w-2xl">
              Generate personal invitation tokens with tester usernames and expiration dates. Testers enter their
              token on the Early Access gate, see their personalized welcome animation, and unlock the Early Access
              Home experience.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void copyText(portalUrl, 'portal', 'Early Access portal URL')}
              className="h-9 px-3.5 rounded-lg border border-white/12 bg-white/[0.04] hover:border-white/25 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copiedKey === 'portal' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-zinc-400" />
              )}
              <span>Copy /early-access Link</span>
            </button>
            <Link
              to="/early-access"
              className="h-9 px-3.5 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Open Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="h-9 w-9 rounded-lg border border-white/12 hover:border-white/25 text-zinc-300 hover:text-white inline-flex items-center justify-center cursor-pointer"
              title="Refresh Early Access records"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* 4-Column Flat Metric Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-white/[0.08] rounded-xl overflow-hidden border border-white/[0.08]">
          <div className="bg-[#09090B] px-4 py-3.5">
            <div className="text-[11px] text-zinc-500 font-medium">Total Invitations</div>
            <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-white">{stats.total}</div>
          </div>
          <div className="bg-[#09090B] px-4 py-3.5">
            <div className="text-[11px] text-zinc-500 font-medium">Active Tokens</div>
            <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-emerald-400">{stats.active}</div>
          </div>
          <div className="bg-[#09090B] px-4 py-3.5">
            <div className="text-[11px] text-zinc-500 font-medium">Expired / Revoked</div>
            <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-zinc-300">
              {stats.expired + stats.revoked}
            </div>
          </div>
          <div className="bg-[#09090B] px-4 py-3.5">
            <div className="text-[11px] text-zinc-500 font-medium">Active Sessions</div>
            <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-[#FF5555]">{sessions.length}</div>
          </div>
        </div>
      </div>

      {/* One-Time Generated Token Reveal Banner */}
      {freshToken && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/[0.07] p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="w-4 h-4" />
                <span>Early Access Token Ready for {freshToken.testerName}</span>
              </div>
              <p className="text-xs text-zinc-300">
                Save or send this token now — for security, only its cryptographic hash is stored in Neon PostgreSQL
                and it cannot be viewed again.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFreshToken(null)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Dismiss token banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-xl border border-white/12 bg-black/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <code className="text-sm font-mono text-emerald-300 break-all select-all">{freshToken.value}</code>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void copyText(freshToken.value, 'token', 'Early Access token')}
                className="h-8 px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'token' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>Copy Token</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const inviteText = `Welcome ${freshToken.testerName}! You have been invited to the Early Access of RENZU.\n\nPortal: ${portalUrl}\nToken: ${freshToken.value}\nExpires: ${formatDate(freshToken.expiresAt)}`;
                  void copyText(inviteText, 'invite', 'Tester invitation message');
                }}
                className="h-8 px-3 rounded-lg border border-white/15 hover:border-white/30 text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'invite' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>Copy Invite Message</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Early Access Token Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-white/[0.09] bg-[#0B0B0D] p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.07] pb-4">
          <div>
            <h3 className="text-sm font-display font-bold text-white">Create Early Access Token</h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Assign a tester username and exact expiration date.
            </p>
          </div>
          {testerName.trim() && (
            <span className="hidden md:inline text-xs text-zinc-400 truncate max-w-xs">
              Welcome preview: <span className="text-white font-medium">Welcome, {testerName.trim()}</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="ea-tester-name" className="block text-xs font-medium text-zinc-300">
              Tester Username *
            </label>
            <input
              id="ea-tester-name"
              type="text"
              required
              maxLength={64}
              value={testerName}
              onChange={(e) => setTesterName(e.target.value)}
              placeholder="e.g. Alex, Youssef, Sara..."
              className="w-full h-10 px-3.5 rounded-xl bg-black/50 border border-white/12 focus:border-[#FF2020] focus:outline-none text-sm text-white placeholder:text-zinc-600"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ea-expires-at" className="block text-xs font-medium text-zinc-300">
              Expiration Date &amp; Time *
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="ea-expires-at"
                type="datetime-local"
                required
                value={expiresAtInput}
                onChange={(e) => setExpiresAtInput(e.target.value)}
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-black/50 border border-white/12 focus:border-[#FF2020] focus:outline-none text-sm font-mono tabular-nums text-white [color-scheme:dark]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {[
                { label: '+24h', days: 1 },
                { label: '+3d', days: 3 },
                { label: '+7d', days: 7 },
                { label: '+14d', days: 14 },
                { label: '+30d', days: 30 },
                { label: '+90d', days: 90 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setExpiresAtInput(addDaysLocalInput(preset.days))}
                  className="px-2 py-1 rounded-md border border-white/10 bg-white/[0.03] hover:border-[#FF2020]/50 hover:text-white text-[11px] font-mono text-zinc-400 cursor-pointer transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ea-note" className="block text-xs font-medium text-zinc-300">
              Batch / Note (optional)
            </label>
            <input
              id="ea-note"
              type="text"
              maxLength={120}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Wave 1 Beta, Discord Community Tester"
              className="w-full h-10 px-3.5 rounded-xl bg-black/50 border border-white/12 focus:border-[#FF2020] focus:outline-none text-sm text-white placeholder:text-zinc-600"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ea-custom-token" className="block text-xs font-medium text-zinc-300">
              Custom Token (optional — leave blank to auto-generate)
            </label>
            <input
              id="ea-custom-token"
              type="text"
              maxLength={128}
              value={customToken}
              onChange={(e) => setCustomToken(e.target.value)}
              placeholder="Auto-generated strong renzu_ea_... token"
              className="w-full h-10 px-3.5 rounded-xl bg-black/50 border border-white/12 focus:border-[#FF2020] focus:outline-none text-sm font-mono text-white placeholder:text-zinc-600"
            />
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={creating}
            className="h-10 px-5 rounded-xl bg-[#FF2020] hover:bg-[#e01919] disabled:opacity-50 text-white text-xs font-display font-bold tracking-wider uppercase inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>Generate Early Access Token</span>
          </button>
        </div>
      </form>

      {/* Inline Edit Modal/Panel when editing an existing token */}
      {editing && (
        <form
          onSubmit={handleSaveEdit}
          className="rounded-2xl border border-[#FF2020]/40 bg-[#0D0B0C] p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-3">
            <h3 className="text-sm font-display font-bold text-white">
              Edit Early Access Token · {editing.testerName}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">Tester Username</label>
              <input
                type="text"
                required
                maxLength={64}
                value={editing.testerName}
                onChange={(e) => setEditing({ ...editing, testerName: e.target.value })}
                className="w-full h-10 px-3.5 rounded-xl bg-black/50 border border-white/12 focus:border-[#FF2020] focus:outline-none text-sm text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">Expiration Date &amp; Time</label>
              <input
                type="datetime-local"
                required
                value={editing.expiresAt}
                onChange={(e) => setEditing({ ...editing, expiresAt: e.target.value })}
                className="w-full h-10 px-3.5 rounded-xl bg-black/50 border border-white/12 focus:border-[#FF2020] focus:outline-none text-sm font-mono tabular-nums text-white [color-scheme:dark]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">Note</label>
              <input
                type="text"
                maxLength={120}
                value={editing.note}
                onChange={(e) => setEditing({ ...editing, note: e.target.value })}
                className="w-full h-10 px-3.5 rounded-xl bg-black/50 border border-white/12 focus:border-[#FF2020] focus:outline-none text-sm text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Rotate Token Secret (optional, min 8 chars)
              </label>
              <input
                type="text"
                maxLength={128}
                value={editing.customToken}
                onChange={(e) => setEditing({ ...editing, customToken: e.target.value })}
                placeholder="Leave blank to keep existing token"
                className="w-full h-10 px-3.5 rounded-xl bg-black/50 border border-white/12 focus:border-[#FF2020] focus:outline-none text-sm font-mono text-white placeholder:text-zinc-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={editing.active}
                onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                className="rounded border-white/20 bg-black/60 accent-[#FF2020]"
              />
              <span>Token is active</span>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-9 px-4 rounded-lg border border-white/12 text-xs text-zinc-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="h-9 px-4 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white text-xs font-display font-bold tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
              >
                {savingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Changes</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tokens List Section */}
      <div className="rounded-2xl border border-white/[0.09] bg-[#0B0B0D] overflow-hidden">
        <div className="p-5 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#FF3B3B]" />
            <h3 className="text-sm font-display font-bold text-white">
              Early Access Tokens ({filteredTokens.length})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tester..."
                className="h-8 pl-8 pr-3 rounded-lg bg-black/50 border border-white/12 focus:border-[#FF2020] focus:outline-none text-xs text-white placeholder:text-zinc-600 w-44"
              />
            </div>

            <div className="inline-flex items-center p-0.5 rounded-lg bg-black/50 border border-white/10">
              {(['all', 'active', 'expired', 'revoked'] as TokenFilter[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                    statusFilter === key ? 'bg-white/12 text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading && tokens.length === 0 ? (
          <div className="p-10 flex items-center justify-center gap-2.5 text-xs text-zinc-400">
            <Loader2 className="w-4 h-4 animate-spin text-[#FF2020]" />
            <span>Loading Early Access tokens...</span>
          </div>
        ) : filteredTokens.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-zinc-300">No Early Access tokens found</p>
            <p className="text-xs text-zinc-500">
              Create your first tester invitation above to grant Early Access to RENZU.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-[11px] font-semibold text-zinc-400 bg-black/30">
                  <th className="py-3 px-5">Tester</th>
                  <th className="py-3 px-4">Token Hint</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Expires</th>
                  <th className="py-3 px-4 text-right">Uses</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-xs">
                {filteredTokens.map((item) => {
                  const isExpired = new Date(item.expiresAt).getTime() <= nowMs;
                  const statusLabel = !item.active ? 'Revoked' : isExpired ? 'Expired' : 'Active';
                  const statusTone = !item.active
                    ? 'text-red-400'
                    : isExpired
                      ? 'text-amber-300'
                      : 'text-emerald-400';

                  return (
                    <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="font-semibold text-white">{item.testerName}</div>
                        {item.note && <div className="text-[11px] text-zinc-500 mt-0.5">{item.note}</div>}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-zinc-300 whitespace-nowrap">
                        {item.tokenHint}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 font-medium ${statusTone}`}>
                          {!item.active ? (
                            <UserX className="w-3.5 h-3.5" />
                          ) : isExpired ? (
                            <Clock className="w-3.5 h-3.5" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5" />
                          )}
                          <span>{statusLabel}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-zinc-300 whitespace-nowrap">
                        <div>{formatDateTimeShort(item.expiresAt)}</div>
                        <div className="text-[11px] text-zinc-500 mt-0.5">
                          Last used: {formatDateTimeShort(item.lastUsedAt)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-300">
                        {item.usageCount}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setEditing({
                                id: item.id,
                                testerName: item.testerName,
                                note: item.note || '',
                                expiresAt: toLocalDateTimeInputValue(new Date(item.expiresAt)),
                                active: item.active,
                                customToken: '',
                              })
                            }
                            className="h-8 px-2.5 rounded-lg border border-white/12 hover:border-white/25 text-zinc-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                            title="Edit token"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(item)}
                            className="h-8 px-2.5 rounded-lg border border-white/12 hover:border-amber-400/40 text-zinc-300 hover:text-amber-200 cursor-pointer"
                          >
                            {item.active ? 'Disable' : 'Enable'}
                          </button>

                          {confirmDeleteId === item.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingId === item.id}
                                onClick={() => void handleDelete(item.id, item.testerName)}
                                className="h-8 px-2.5 rounded-lg bg-[#FF2020] hover:bg-[#e01919] text-white font-semibold cursor-pointer"
                              >
                                {deletingId === item.id ? '...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-8 px-2 rounded-lg border border-white/12 text-zinc-400 hover:text-white cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="h-8 w-8 rounded-lg border border-white/10 hover:border-red-500/40 text-zinc-400 hover:text-red-400 inline-flex items-center justify-center cursor-pointer"
                              title="Delete token"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Active Early Access Tester Sessions */}
      <div className="rounded-2xl border border-white/[0.09] bg-[#0B0B0D] overflow-hidden">
        <div className="p-5 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Monitor className="w-4 h-4 text-[#FF3B3B]" />
            <h3 className="text-sm font-display font-bold text-white">
              Active Early Access Sessions ({sessions.length})
            </h3>
          </div>
          <span className="text-xs text-zinc-500">Removing a session signs the tester out immediately</span>
        </div>

        {sessions.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500">
            No testers are currently signed into Early Access.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {sessions.map((sess) => (
              <div
                key={sess.sessionId}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-white/[0.02]"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 text-white font-semibold">
                    <span>{sess.testerName}</span>
                    <span className="text-zinc-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-zinc-400 font-normal">{sess.tokenHint}</span>
                  </div>
                  <div className="text-[11px] text-zinc-500 font-mono tabular-nums truncate">
                    Last seen: {formatDateTimeShort(sess.lastSeenAt)} · Session expires:{' '}
                    {formatDateTimeShort(sess.expiresAt)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={removingSessionId === sess.sessionId}
                  onClick={() => void handleRemoveSession(sess)}
                  className="h-8 px-3 rounded-lg border border-red-500/35 bg-red-500/10 hover:bg-red-500/20 text-red-200 font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {removingSessionId === sess.sessionId ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  <span>End Session</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
