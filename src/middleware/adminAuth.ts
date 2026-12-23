import { NextFunction, Request, Response } from 'express';
import { DatabaseOperationError } from '../db/errors.ts';
import { getActiveAdminSession, touchAdminSession } from '../db/repository.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  ADMIN_SESSION_COOKIE,
  clearAdminSessionCookie,
  parseCookies,
  verifyAdminToken,
} from '../lib/security.ts';

export interface AdminRequest extends Request {
  adminActor?: string;
  adminMemberName?: string;
  adminIsHeadAdmin?: boolean;
  adminAuthMethod?: 'passcode' | 'firebase';
  adminSessionId?: string;
  adminSessionExpiresAt?: number;
  adminCanAccessControl?: boolean;
  adminCanAccessPreview?: boolean;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function getAllowedAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_ALLOWED_EMAILS || '';
  return new Set(
    raw
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function hasAllowedAdminEmails(): boolean {
  return getAllowedAdminEmails().size > 0;
}

export function isAuthorizedFirebaseAdminEmail(email: string | undefined): boolean {
  if (!email) return false;
  return getAllowedAdminEmails().has(email.trim().toLowerCase());
}

function passesCookieCsrfCheck(req: Request): boolean {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) return true;
  // Custom header cannot be attached by cross-site form submissions without CORS approval
  if (req.headers['x-requested-with']) return true;

  const origin = req.headers.origin;
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  if (origin && expectedHost) {
    try {
      const parsedOrigin = new URL(origin);
      return parsedOrigin.host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }
  return false;
}

export function extractAdminToken(req: Request): { token: string; source: 'bearer' | 'cookie' } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer) {
      return { token: bearer, source: 'bearer' };
    }
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = (cookies[ADMIN_SESSION_COOKIE] || '').trim();
  if (cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }

  return null;
}

async function verifySessionWithScope(
  req: AdminRequest,
  res: Response,
  next: NextFunction,
  requireControlScope: boolean
) {
  const extracted = extractAdminToken(req);
  if (!extracted) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  if (extracted.source === 'cookie' && !passesCookieCsrfCheck(req)) {
    return res.status(403).json({ error: 'Cross-site state-changing request rejected.' });
  }

  // 1. Verify signed RENZU session token + persisted PostgreSQL session record
  const payload = verifyAdminToken(extracted.token);
  if (payload) {
    try {
      const sessionResult = await getActiveAdminSession(payload.sid);
      if (sessionResult.status === 'invalid') {
        if (extracted.source === 'cookie') {
          clearAdminSessionCookie(req, res);
        }
        return res.status(401).json({ error: 'Administrator session has expired or been signed out.' });
      }
      if (sessionResult.status === 'active') {
        const canControl = sessionResult.canAccessControl !== false && payload.canAccessControl !== false;
        const canPreview = sessionResult.canAccessPreview !== false && payload.canAccessPreview !== false;
        if (requireControlScope && !canControl) {
          return res.status(403).json({
            error: 'This access token is restricted to RENZU Preview / Review and cannot modify RENZU Control.',
          });
        }
        req.adminActor = sessionResult.actor || payload.actor;
        req.adminMemberName = sessionResult.memberName || payload.memberName || req.adminActor;
        req.adminIsHeadAdmin = sessionResult.isHeadAdmin === true && payload.isHeadAdmin === true;
        req.adminAuthMethod = sessionResult.authMethod === 'firebase' ? 'firebase' : 'passcode';
        req.adminSessionId = sessionResult.sessionId;
        req.adminSessionExpiresAt = sessionResult.expiresAt.getTime();
        req.adminCanAccessControl = canControl;
        req.adminCanAccessPreview = canPreview;
        touchAdminSession(sessionResult.sessionId);
        return next();
      }
      // Graceful fallback only if admin_sessions table has not been pushed yet (HMAC signature & expiry already verified)
      if (requireControlScope && payload.canAccessControl === false) {
        return res.status(403).json({
          error: 'This access token is restricted to RENZU Preview / Review and cannot modify RENZU Control.',
        });
      }
      req.adminActor = payload.actor;
      req.adminMemberName = payload.memberName || payload.actor;
      req.adminIsHeadAdmin = payload.isHeadAdmin === true;
      req.adminAuthMethod = payload.method;
      req.adminSessionId = payload.sid;
      req.adminSessionExpiresAt = payload.exp * 1000;
      req.adminCanAccessControl = payload.canAccessControl !== false;
      req.adminCanAccessPreview = payload.canAccessPreview !== false;
      return next();
    } catch (error) {
      if (error instanceof DatabaseOperationError) {
        console.error('[RENZU Auth Middleware Error]', {
          endpoint: `${req.method} ${req.path}`,
          code: error.pgCode,
          operation: error.operation,
          message: error.technicalMessage,
        });
        return res.status(error.httpStatus).json({ error: error.publicMessage });
      }
      return res.status(503).json({ error: 'Authentication service unavailable.' });
    }
  }

  // 2. Optional fallback: verify Firebase ID token (Bearer only) for authorized admin email
  if (extracted.source === 'bearer' && adminAuth && hasAllowedAdminEmails()) {
    try {
      const decoded = await adminAuth.verifyIdToken(extracted.token);
      if (decoded.email && isAuthorizedFirebaseAdminEmail(decoded.email)) {
        req.adminActor = decoded.email;
        req.adminMemberName = decoded.name || decoded.email;
        req.adminIsHeadAdmin = false;
        req.adminAuthMethod = 'firebase';
        req.adminCanAccessControl = true;
        req.adminCanAccessPreview = true;
        return next();
      }
      return res.status(403).json({ error: 'This Google account is not authorized for RENZU Control.' });
    } catch {
      return res.status(401).json({ error: 'Invalid or expired administrator session.' });
    }
  }

  if (extracted.source === 'cookie') {
    clearAdminSessionCookie(req, res);
  }
  return res.status(401).json({ error: 'Invalid or expired administrator session.' });
}

export async function requireAnyAdminSession(req: AdminRequest, res: Response, next: NextFunction) {
  return verifySessionWithScope(req, res, next, false);
}

export async function requireAdminAuth(req: AdminRequest, res: Response, next: NextFunction) {
  return verifySessionWithScope(req, res, next, true);
}

export async function requireHeadAdminAuth(req: AdminRequest, res: Response, next: NextFunction) {
  return verifySessionWithScope(
    req,
    res,
    () => {
      if (req.adminIsHeadAdmin !== true) {
        return res.status(403).json({
          error: 'Only Head Admin (Rayen) is authorized to manage access tokens and active sessions.',
        });
      }
      return next();
    },
    true
  );
}
