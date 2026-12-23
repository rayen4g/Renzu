import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';

export interface AdminSession {
  token: string;
  sessionId: string;
  actor: string;
  memberName: string;
  isHeadAdmin: boolean;
  expiresAt: number;
  canAccessControl: boolean;
  canAccessPreview: boolean;
}

export interface AdminSessionPermissions {
  sessionId?: string;
  memberName?: string;
  isHeadAdmin?: boolean;
  canAccessControl?: boolean;
  canAccessPreview?: boolean;
}

interface AdminAuthContextValue {
  session: AdminSession | null;
  checkingSession: boolean;
  hasCheckedSession: boolean;
  previewUnlocked: boolean;
  setPreviewUnlocked: (unlocked: boolean) => void;
  setAuthenticatedSession: (
    token: string,
    actor: string,
    expiresAt: number,
    unlockPreview?: boolean,
    perms?: AdminSessionPermissions
  ) => void;
  ensureVerified: () => Promise<AdminSession | null>;
  logout: () => Promise<void>;
}

const LEGACY_TOKEN_STORAGE_KEY = 'renzu_admin_token';

// Per-tab copy of the signed token so a page refresh stays signed in, even where the browser
// blocks the session cookie (embedded previews, strict privacy settings).
const TAB_TOKEN_KEY = 'renzu_admin_tab_token';

function readTabToken(): string | undefined {
  try {
    return window.sessionStorage.getItem(TAB_TOKEN_KEY) || undefined;
  } catch {
    return undefined;
  }
}

function writeTabToken(token: string | null) {
  try {
    if (token) window.sessionStorage.setItem(TAB_TOKEN_KEY, token);
    else window.sessionStorage.removeItem(TAB_TOKEN_KEY);
  } catch {
    // Storage may be blocked; the cookie is then the only way to restore the session
  }
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

function purgeLegacyLocalStorageToken() {
  try {
    window.localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
  } catch {
    // Storage may be blocked inside embedded previews
  }
}

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  // After a reload the session is restored by GET /api/admin/auth/me, using the per-tab token
  // and falling back to the HttpOnly session cookie.
  const [session, setSession] = useState<AdminSession | null>(null);
  const [checkingSession, setCheckingSession] = useState(false);
  const [hasCheckedSession, setHasCheckedSession] = useState(false);
  const [previewUnlocked, setPreviewUnlockedState] = useState(false);

  const sessionRef = useRef<AdminSession | null>(null);
  sessionRef.current = session;
  const inflightRef = useRef<Promise<AdminSession | null> | null>(null);

  useEffect(() => {
    purgeLegacyLocalStorageToken();
  }, []);

  const setPreviewUnlocked = useCallback((unlocked: boolean) => {
    if (!unlocked) {
      setPreviewUnlockedState(false);
      return;
    }
    if (sessionRef.current && sessionRef.current.canAccessPreview !== false) {
      setPreviewUnlockedState(true);
    }
  }, []);

  const setAuthenticatedSession = useCallback(
    (
      token: string,
      actor: string,
      expiresAt: number,
      unlockPreview = false,
      perms?: AdminSessionPermissions
    ) => {
      purgeLegacyLocalStorageToken();
      writeTabToken(token || null);
      const canAccessControl = perms?.canAccessControl !== false;
      const canAccessPreview = perms?.canAccessPreview !== false;
      const next: AdminSession = {
        token: token || '',
        sessionId: perms?.sessionId || '',
        actor: actor || 'Primary Admin',
        memberName: (perms?.memberName || actor || 'Admin').trim(),
        isHeadAdmin: perms?.isHeadAdmin === true,
        expiresAt: expiresAt || Date.now() + 12 * 3600 * 1000,
        canAccessControl,
        canAccessPreview,
      };
      sessionRef.current = next;
      setSession(next);
      setHasCheckedSession(true);
      setCheckingSession(false);
      if (unlockPreview && canAccessPreview) {
        setPreviewUnlockedState(true);
      }
    },
    []
  );

  const ensureVerified = useCallback(async (): Promise<AdminSession | null> => {
    if (sessionRef.current && sessionRef.current.expiresAt > Date.now() + 5000) {
      setHasCheckedSession(true);
      return sessionRef.current;
    }

    if (inflightRef.current) {
      return inflightRef.current;
    }

    const run = (async () => {
      setCheckingSession(true);
      try {
        let memToken = sessionRef.current?.token || readTabToken();
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const res = await apiRequest<{
              authenticated: boolean;
              actor: string;
              memberName?: string;
              isHeadAdmin?: boolean;
              sessionId?: string;
              expiresAt: number;
              canAccessControl?: boolean;
              canAccessPreview?: boolean;
            }>('/api/admin/auth/me', {}, memToken);
            if (res?.authenticated) {
              const verified: AdminSession = {
                token: memToken || '',
                sessionId: res.sessionId || '',
                actor: res.actor || 'Primary Admin',
                memberName: (res.memberName || res.actor || 'Admin').trim(),
                isHeadAdmin: res.isHeadAdmin === true,
                expiresAt: res.expiresAt || Date.now() + 12 * 3600 * 1000,
                canAccessControl: res.canAccessControl !== false,
                canAccessPreview: res.canAccessPreview !== false,
              };
              sessionRef.current = verified;
              setSession(verified);
              return verified;
            }
            sessionRef.current = null;
            setSession(null);
            setPreviewUnlockedState(false);
            return null;
          } catch (err: any) {
            if (err?.status === 401 || err?.status === 403) {
              writeTabToken(null);
              // A stale tab token must not hide a still-valid cookie: retry once without it
              if (memToken && attempt === 0) {
                memToken = undefined;
                continue;
              }
              sessionRef.current = null;
              setSession(null);
              setPreviewUnlockedState(false);
              return null;
            }
            if (attempt === 1) {
              sessionRef.current = null;
              setSession(null);
              setPreviewUnlockedState(false);
              return null;
            }
            await new Promise((r) => setTimeout(r, 900));
          }
        }
        return null;
      } finally {
        setHasCheckedSession(true);
        setCheckingSession(false);
        inflightRef.current = null;
      }
    })();

    inflightRef.current = run;
    return run;
  }, []);

  const logout = useCallback(async () => {
    const token = sessionRef.current?.token || readTabToken();
    try {
      await apiRequest('/api/admin/auth/logout', { method: 'POST' }, token);
    } catch {
      // Ignore network errors during logout
    } finally {
      purgeLegacyLocalStorageToken();
      writeTabToken(null);
      sessionRef.current = null;
      setSession(null);
      setPreviewUnlockedState(false);
      setHasCheckedSession(true);
    }
  }, []);

  return (
    <AdminAuthContext.Provider
      value={{
        session,
        checkingSession,
        hasCheckedSession,
        previewUnlocked: Boolean(session && previewUnlocked),
        setPreviewUnlocked,
        setAuthenticatedSession,
        ensureVerified,
        logout,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used within AdminAuthProvider');
  return ctx;
}
