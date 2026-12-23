import crypto from 'crypto';
import type { Request, Response } from 'express';

export const ADMIN_SESSION_COOKIE = 'renzu_admin_session';
export const EARLY_ACCESS_SESSION_COOKIE = 'renzu_ea_session';

// Stable fallback: derived from the database credentials, so admin sessions survive server
// restarts even when SESSION_SECRET is not set (a random per-process secret logged you out
// every time the server restarted).
function deriveStableFallbackSecret(): string {
  const seed =
    process.env.NEON_DATABASE_URL ||
    process.env.DATABASE_URL ||
    [process.env.NEON_SQL_HOST || process.env.SQL_HOST, process.env.NEON_SQL_PASSWORD || process.env.SQL_PASSWORD]
      .filter(Boolean)
      .join('|') ||
    'renzu-default-session-seed';
  return crypto.createHash('sha256').update(`renzu-session-v1|${seed}`).digest('hex');
}

const STABLE_FALLBACK_SECRET = deriveStableFallbackSecret();

function getSigningSecret(): string {
  const configured = (process.env.SESSION_SECRET || '').trim();
  return configured || STABLE_FALLBACK_SECRET;
}

export function hashIpForAudit(ip: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`ip|${ip || 'unknown'}`)
    .digest('hex')
    .slice(0, 32);
}

export function hashPasscode(passcode: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPasscodeHash(passcode: string, expectedHash: string, salt: string): boolean {
  if (!expectedHash || !salt) return false;
  try {
    const derived = crypto.scryptSync(passcode, salt, 64);
    const expectedBuf = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

export function timingSafeStringCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  const maxLen = Math.max(bufA.length, bufB.length, 1);
  const paddedA = Buffer.alloc(maxLen);
  const paddedB = Buffer.alloc(maxLen);
  bufA.copy(paddedA);
  bufB.copy(paddedB);
  const equal = crypto.timingSafeEqual(paddedA, paddedB);
  return equal && bufA.length === bufB.length;
}

export interface AdminTokenPayload {
  sub: string;
  sid: string;
  actor: string;
  memberName: string;
  isHeadAdmin: boolean;
  method: 'passcode' | 'firebase';
  canAccessControl: boolean;
  canAccessPreview: boolean;
  jti: string;
  iat: number;
  exp: number;
}

export interface EarlyAccessTokenPayload {
  sub: 'renzu-early-access';
  sid: string;
  tid: number;
  testerName: string;
  iat: number;
  exp: number;
}

const revokedSessionIds = new Set<string>();
const revokedEarlyAccessSessionIds = new Set<string>();

export function generateSessionId(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function signAdminToken(
  actor: string,
  ttlHours = 12,
  options?: {
    sessionId?: string;
    memberName?: string;
    isHeadAdmin?: boolean;
    method?: 'passcode' | 'firebase';
    canAccessControl?: boolean;
    canAccessPreview?: boolean;
  }
): { token: string; sessionId: string; expiresAt: number; ttlSeconds: number } {
  const now = Math.floor(Date.now() / 1000);
  const clampedHours = Math.max(1, Math.min(168, Number(ttlHours) || 12));
  const ttlSeconds = clampedHours * 3600;
  const exp = now + ttlSeconds;
  const sessionId = options?.sessionId || generateSessionId();

  const payload: AdminTokenPayload = {
    sub: 'renzu-admin',
    sid: sessionId,
    actor,
    memberName: (options?.memberName || actor || 'Admin').trim(),
    isHeadAdmin: options?.isHeadAdmin === true,
    method: options?.method || 'passcode',
    canAccessControl: options?.canAccessControl !== false,
    canAccessPreview: options?.canAccessPreview !== false,
    jti: sessionId,
    iat: now,
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return { token: `${encoded}.${sig}`, sessionId, expiresAt: exp * 1000, ttlSeconds };
}

export function verifyAdminToken(token: string): AdminTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, providedSig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', getSigningSecret())
      .update(encoded)
      .digest('base64url');
    if (!timingSafeStringCompare(providedSig, expectedSig)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<AdminTokenPayload>;
    if (payload.sub !== 'renzu-admin') return null;
    const sid = payload.sid || payload.jti;
    if (!sid || revokedSessionIds.has(sid)) return null;
    if (!payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return {
      sub: 'renzu-admin',
      sid,
      actor: payload.actor || 'Administrator',
      memberName: payload.memberName || payload.actor || 'Admin',
      isHeadAdmin: payload.isHeadAdmin === true,
      method: payload.method === 'firebase' ? 'firebase' : 'passcode',
      canAccessControl: payload.canAccessControl !== false,
      canAccessPreview: payload.canAccessPreview !== false,
      jti: sid,
      iat: payload.iat || 0,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export function revokeAdminTokenInMemory(tokenOrSid: string): string | null {
  const payload = verifyAdminToken(tokenOrSid);
  const sid = payload?.sid || (tokenOrSid.length >= 16 && !tokenOrSid.includes('.') ? tokenOrSid : null);
  if (sid) {
    revokedSessionIds.add(sid);
  }
  return sid;
}

export function signEarlyAccessToken(params: {
  tokenId: number;
  testerName: string;
  tokenExpiresAt: Date;
  sessionId?: string;
}): { token: string; sessionId: string; expiresAt: number; ttlSeconds: number } {
  const nowSec = Math.floor(Date.now() / 1000);
  const maxSessionSec = nowSec + 24 * 3600;
  const tokenExpSec = Math.floor(params.tokenExpiresAt.getTime() / 1000);
  const exp = Math.max(nowSec + 60, Math.min(maxSessionSec, tokenExpSec));
  const ttlSeconds = Math.max(60, exp - nowSec);
  const sessionId = params.sessionId || generateSessionId();

  const payload: EarlyAccessTokenPayload = {
    sub: 'renzu-early-access',
    sid: sessionId,
    tid: params.tokenId,
    testerName: params.testerName.trim(),
    iat: nowSec,
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`ea|${encoded}`)
    .digest('base64url');
  return { token: `${encoded}.${sig}`, sessionId, expiresAt: exp * 1000, ttlSeconds };
}

export function verifyEarlyAccessToken(token: string): EarlyAccessTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, providedSig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', getSigningSecret())
      .update(`ea|${encoded}`)
      .digest('base64url');
    if (!timingSafeStringCompare(providedSig, expectedSig)) {
      return null;
    }
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as Partial<EarlyAccessTokenPayload>;
    if (payload.sub !== 'renzu-early-access') return null;
    if (!payload.sid || revokedEarlyAccessSessionIds.has(payload.sid)) return null;
    if (!payload.tid || typeof payload.tid !== 'number') return null;
    if (!payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return {
      sub: 'renzu-early-access',
      sid: payload.sid,
      tid: payload.tid,
      testerName: payload.testerName || 'Tester',
      iat: payload.iat || 0,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export function revokeEarlyAccessTokenInMemory(tokenOrSid: string): string | null {
  const payload = verifyEarlyAccessToken(tokenOrSid);
  const sid = payload?.sid || (tokenOrSid.length >= 16 && !tokenOrSid.includes('.') ? tokenOrSid : null);
  if (sid) {
    revokedEarlyAccessSessionIds.add(sid);
  }
  return sid;
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    const rawVal = pair.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

export function isHttpsRequest(req: Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (forwardedProto === 'https') return true;
  if (req.secure) return true;
  // A Secure cookie is silently dropped on a plain-HTTP page (LAN IP, VPS without TLS)
  if (String(req.headers.origin || '').startsWith('http://')) return false;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  const isLocal =
    host.startsWith('localhost') ||
    host.startsWith('127.0.0.1') ||
    host.startsWith('0.0.0.0') ||
    host.startsWith('[::1]');
  return process.env.NODE_ENV === 'production' && !isLocal;
}

function appendHttpOnlyCookie(
  req: Request,
  res: Response,
  name: string,
  value: string,
  ttlSeconds: number
): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${name}=${value ? encodeURIComponent(value) : ''}`,
    'Path=/',
    'HttpOnly',
    ttlSeconds <= 0 ? 'Max-Age=0' : `Max-Age=${Math.max(60, Math.floor(ttlSeconds))}`,
  ];
  if (ttlSeconds <= 0) {
    parts.push('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  }
  if (secure) {
    // Required for HTTPS production and embedded iframe previews (CHIPS Partitioned cookie)
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    // Plain HTTP localhost development
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function setAdminSessionCookie(req: Request, res: Response, token: string, ttlSeconds: number): void {
  appendHttpOnlyCookie(req, res, ADMIN_SESSION_COOKIE, token, ttlSeconds);
}

export function clearAdminSessionCookie(req: Request, res: Response): void {
  appendHttpOnlyCookie(req, res, ADMIN_SESSION_COOKIE, '', 0);
}

export function setEarlyAccessSessionCookie(
  req: Request,
  res: Response,
  token: string,
  ttlSeconds: number
): void {
  appendHttpOnlyCookie(req, res, EARLY_ACCESS_SESSION_COOKIE, token, ttlSeconds);
}

export function clearEarlyAccessSessionCookie(req: Request, res: Response): void {
  appendHttpOnlyCookie(req, res, EARLY_ACCESS_SESSION_COOKIE, '', 0);
}

// Sliding window login rate limiter (max 5 failed attempts per 15 minutes per IP)
interface AttemptWindow {
  timestamps: number[];
}

const attemptBuckets = new Map<string, AttemptWindow>();
const earlyAccessAttemptBuckets = new Map<string, AttemptWindow>();
const MAX_ATTEMPTS = 5;
const EA_MAX_ATTEMPTS = 8;
const WINDOW_MS = 15 * 60 * 1000;

function checkWindowBucket(
  buckets: Map<string, AttemptWindow>,
  ip: string,
  maxAttempts: number
): { allowed: boolean; retryAfterSeconds: number; remaining: number } {
  const now = Date.now();
  const bucket = buckets.get(ip) || { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < WINDOW_MS);
  buckets.set(ip, bucket);

  if (bucket.timestamps.length >= maxAttempts) {
    const oldest = bucket.timestamps[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((WINDOW_MS - (now - oldest)) / 1000));
    return { allowed: false, retryAfterSeconds, remaining: 0 };
  }
  return { allowed: true, retryAfterSeconds: 0, remaining: maxAttempts - bucket.timestamps.length };
}

function recordWindowAttempt(buckets: Map<string, AttemptWindow>, ip: string): void {
  const now = Date.now();
  const bucket = buckets.get(ip) || { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < WINDOW_MS);
  bucket.timestamps.push(now);
  buckets.set(ip, bucket);
}

export function checkLoginRateLimit(ip: string) {
  return checkWindowBucket(attemptBuckets, ip, MAX_ATTEMPTS);
}

export function recordFailedLoginAttempt(ip: string): void {
  recordWindowAttempt(attemptBuckets, ip);
}

export function clearFailedLoginAttempts(ip: string): void {
  attemptBuckets.delete(ip);
}

export function checkEarlyAccessRateLimit(ip: string) {
  return checkWindowBucket(earlyAccessAttemptBuckets, ip, EA_MAX_ATTEMPTS);
}

export function recordFailedEarlyAccessAttempt(ip: string): void {
  recordWindowAttempt(earlyAccessAttemptBuckets, ip);
}

export function clearFailedEarlyAccessAttempts(ip: string): void {
  earlyAccessAttemptBuckets.delete(ip);
}

export function sanitizeSafeUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return base || `entry-${Date.now()}`;
}

export function estimateReadingTime(content: string): number {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 210));
}

export const SAFE_INLINE_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

export const ALLOWED_UPLOAD_MIMES = new Set([
  ...SAFE_INLINE_IMAGE_MIMES,
  'application/pdf',
  'application/zip',
  'application/x-zip-compressed',
  'application/json',
  'text/plain',
  'text/markdown',
  'application/octet-stream',
  'application/vnd.android.package-archive',
]);

export function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'upload.bin';
}
