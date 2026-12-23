import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';

export interface EarlyAccessSession {
  testerName: string;
  sessionToken: string;
  expiresAt: number;
  tokenExpiresAt: string;
  note?: string;
}

interface EarlyAccessContextValue {
  session: EarlyAccessSession | null;
  checking: boolean;
  hasChecked: boolean;
  pendingWelcome: boolean;
  verifyToken: (rawToken: string) => Promise<EarlyAccessSession>;
  completeWelcome: () => void;
  refreshSession: () => Promise<EarlyAccessSession | null>;
  logout: () => Promise<void>;
}

const EarlyAccessContext = createContext<EarlyAccessContextValue | null>(null);

export function EarlyAccessProvider({ children }: { children: React.ReactNode }) {
  // Held strictly in JS/React memory (never localStorage/sessionStorage).
  // Reload persistence relies solely on the server-issued HttpOnly signed cookie.
  const [session, setSession] = useState<EarlyAccessSession | null>(null);
  const [checking, setChecking] = useState(true);
  const [hasChecked, setHasChecked] = useState(false);
  const [pendingWelcome, setPendingWelcome] = useState(false);

  const sessionRef = useRef<EarlyAccessSession | null>(null);
  sessionRef.current = session;

  const refreshSession = useCallback(async (): Promise<EarlyAccessSession | null> => {
    setChecking(true);
    try {
      const memToken = sessionRef.current?.sessionToken || undefined;
      const res = await apiRequest<{
        authenticated: boolean;
        testerName?: string;
        expiresAt?: number;
        tokenExpiresAt?: string;
      }>('/api/early-access/me', {}, memToken);

      if (res?.authenticated && res.testerName) {
        const verified: EarlyAccessSession = {
          testerName: res.testerName,
          sessionToken: memToken || '',
          expiresAt: res.expiresAt || Date.now() + 3600 * 1000,
          tokenExpiresAt: res.tokenExpiresAt || new Date(Date.now() + 3600 * 1000).toISOString(),
        };
        sessionRef.current = verified;
        setSession(verified);
        return verified;
      }

      sessionRef.current = null;
      setSession(null);
      setPendingWelcome(false);
      return null;
    } catch {
      return sessionRef.current;
    } finally {
      setHasChecked(true);
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  // Periodically check token expiry while active so expired testers lock out immediately
  useEffect(() => {
    if (!session) return;
    const interval = window.setInterval(() => {
      const now = Date.now();
      const tokenExpMs = new Date(session.tokenExpiresAt).getTime();
      if (now >= session.expiresAt || (!Number.isNaN(tokenExpMs) && now >= tokenExpMs)) {
        sessionRef.current = null;
        setSession(null);
        setPendingWelcome(false);
      }
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [session]);

  const verifyToken = useCallback(async (rawToken: string): Promise<EarlyAccessSession> => {
    const res = await apiRequest<{
      authenticated: boolean;
      testerName: string;
      note?: string;
      expiresAt: number;
      tokenExpiresAt: string;
      sessionToken: string;
    }>('/api/early-access/verify', {
      method: 'POST',
      body: JSON.stringify({ token: rawToken.trim() }),
    });

    const next: EarlyAccessSession = {
      testerName: res.testerName,
      note: res.note || '',
      sessionToken: res.sessionToken || '',
      expiresAt: res.expiresAt,
      tokenExpiresAt: res.tokenExpiresAt,
    };
    sessionRef.current = next;
    setSession(next);
    setHasChecked(true);
    setChecking(false);
    setPendingWelcome(true);
    return next;
  }, []);

  const completeWelcome = useCallback(() => {
    setPendingWelcome(false);
  }, []);

  const logout = useCallback(async () => {
    const memToken = sessionRef.current?.sessionToken || undefined;
    try {
      await apiRequest('/api/early-access/logout', { method: 'POST' }, memToken);
    } catch {
      // Ignore network errors during sign-out
    } finally {
      sessionRef.current = null;
      setSession(null);
      setPendingWelcome(false);
      setHasChecked(true);
    }
  }, []);

  return (
    <EarlyAccessContext.Provider
      value={{
        session,
        checking,
        hasChecked,
        pendingWelcome,
        verifyToken,
        completeWelcome,
        refreshSession,
        logout,
      }}
    >
      {children}
    </EarlyAccessContext.Provider>
  );
}

export function useEarlyAccess() {
  const ctx = useContext(EarlyAccessContext);
  if (!ctx) throw new Error('useEarlyAccess must be used within EarlyAccessProvider');
  return ctx;
}
