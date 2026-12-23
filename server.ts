import 'dotenv/config';

import crypto from 'crypto';
import express, { Request, Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { asc, eq } from 'drizzle-orm';
import { getSafeDatabaseSummary, validateRuntimeEnv } from './src/db/config.ts';
import { DatabaseOperationError } from './src/db/errors.ts';
import { ensureI18nSchemaAndBackfill } from './src/db/i18nMigration.ts';
import { closePool, db, pool } from './src/db/index.ts';
import { ensureSeeded } from './src/db/seed.ts';
import {
  aiCategories,
  aiPrompts,
  creators,
  gamingArticles,
  gamingCategories,
  homepageSections,
  mediaFiles,
  newsArticles,
  newsCategories,
  projectCategories,
  projects,
  siteSettings,
  socialLinks,
} from './src/db/schema.ts';
import {
  checkDatabaseHealth,
  countAdminAccessTokens,
  createAdminAccessTokenRecord,
  createAdminSession,
  createAiTool,
  createEarlyAccessSession,
  createEarlyAccessTokenRecord,
  deleteAdminAccessTokenRecord,
  deleteAiTool,
  deleteEarlyAccessTokenRecord,
  getActiveEarlyAccessSession,
  getAdminOverview,
  getAdminPasscodeConfig,
  getAllAdminContent,
  getMediaFileById,
  getPublicBootstrap,
  getPublishedGaming,
  getPublishedGamingBySlug,
  getPublishedNews,
  getPublishedNewsBySlug,
  getPublishedProjectBySlug,
  getPublishedProjects,
  getPublishedPromptBySlug,
  getPublishedPrompts,
  getSeoSitemapEntries,
  globalPublicSearch,
  listActiveAdminAccessTokens,
  listActiveAdminSessions,
  listActiveEarlyAccessSessions,
  listActiveEarlyAccessTokensForAuth,
  listAdminAccessTokensPublic,
  listAiTools,
  listEarlyAccessTokensPublic,
  listMediaFilesMetadata,
  logActivity,
  migrateLegacyAdminTokensToTokensTable,
  resolveUniqueSlug,
  revokeAdminSession,
  revokeAdminSessionsByTokenId,
  revokeEarlyAccessSession,
  revokeEarlyAccessSessionsByTokenId,
  runQuery,
  saveAdminPasscodeConfig,
  touchAdminAccessTokenUsage,
  touchEarlyAccessSession,
  touchEarlyAccessTokenUsage,
  updateAdminAccessTokenRecord,
  updateAdminSessionTtl,
  updateAiTool,
  updateEarlyAccessTokenRecord,
  upsertFirebaseUser,
} from './src/db/repository.ts';
import { adminAuth, isFirebaseAdminEnabled } from './src/lib/firebase-admin.ts';
import {
  ObjectStorageNotConfiguredError,
  deleteFromObjectStorage,
  fetchFromObjectStorage,
  getObjectStorageStatus,
  listObjectStorageObjects,
  uploadToObjectStorage,
  verifyObjectStorageConnection,
} from './src/lib/objectStorage.ts';
import {
  decodeShieldedPayload,
  encodeShieldedPayload,
  isShieldedEnvelope,
} from './src/lib/payloadShield.ts';
import {
  ALLOWED_UPLOAD_MIMES,
  EARLY_ACCESS_SESSION_COOKIE,
  SAFE_INLINE_IMAGE_MIMES,
  checkEarlyAccessRateLimit,
  checkLoginRateLimit,
  clearAdminSessionCookie,
  clearEarlyAccessSessionCookie,
  clearFailedEarlyAccessAttempts,
  clearFailedLoginAttempts,
  estimateReadingTime,
  hashIpForAudit,
  hashPasscode,
  parseCookies,
  recordFailedEarlyAccessAttempt,
  recordFailedLoginAttempt,
  revokeAdminTokenInMemory,
  revokeEarlyAccessTokenInMemory,
  sanitizeFilename,
  sanitizeSafeUrl,
  setAdminSessionCookie,
  setEarlyAccessSessionCookie,
  signAdminToken,
  signEarlyAccessToken,
  slugify,
  timingSafeStringCompare,
  verifyAdminToken,
  verifyEarlyAccessToken,
  verifyPasscodeHash,
} from './src/lib/security.ts';
import {
  AdminRequest,
  extractAdminToken,
  hasAllowedAdminEmails,
  isAuthorizedFirebaseAdminEmail,
  requireAdminAuth,
  requireAnyAdminSession,
  requireHeadAdminAuth,
} from './src/middleware/adminAuth.ts';

const IS_VERCEL = Boolean(process.env.VERCEL);
const IS_PRODUCTION = IS_VERCEL || process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
const PORT = Number(process.env.PORT) || 3000;
const MIN_PASSCODE_LENGTH = 14;

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

// Security headers (iframe-compatible)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  next();
});

// Transparent RENZU Payload Shield middleware for /api/* routes:
// Decodes incoming opaque `{ _v: 2, _rz, _h }` request payloads and encodes responses
// when the client sends `X-Renzu-Shield: 1`, preventing plaintext inspection in browser DevTools.
app.use('/api', (req, res, next) => {
  if (req.body && isShieldedEnvelope(req.body)) {
    const decoded = decodeShieldedPayload(req.body);
    if (decoded === null) {
      return res.status(400).json({ error: 'Invalid request payload signature.' });
    }
    req.body = decoded;
  }

  if (req.headers['x-renzu-shield'] === '1') {
    const originalJson = res.json.bind(res);
    res.json = ((payload: unknown) => {
      return originalJson(encodeShieldedPayload(payload));
    }) as typeof res.json;
  }

  next();
});

// Prevent stale HTTP caching on dynamic PostgreSQL-backed API endpoints
app.use(['/api/public', '/api/admin', '/api/early-access'], (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  next();
});

// Prevent search engine indexing of private admin, developer preview, and early access routes
app.use(['/renzu-control', '/renzu-preview', '/renzu-review', '/early-access'], (_req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max per upload to object storage
});

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function parseIntId(raw: string): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function parseOptionalDate(raw: unknown, fallback?: Date): Date {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return fallback || new Date();
}

function normalizeStatus(status: unknown): 'draft' | 'published' | 'archived' {
  if (status === 'draft' || status === 'published' || status === 'archived') return status;
  return 'published';
}

function sanitizeJsonStringArray(input: unknown): string {
  if (Array.isArray(input)) {
    const cleaned = input
      .filter((x): x is string => typeof x === 'string')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 30);
    return JSON.stringify(cleaned);
  }
  if (typeof input === 'string') {
    try {
      const parsed = JSON.parse(input);
      if (Array.isArray(parsed)) {
        return JSON.stringify(parsed.filter((x): x is string => typeof x === 'string').slice(0, 30));
      }
    } catch {
      return JSON.stringify(
        input
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 30)
      );
    }
  }
  return '[]';
}

function sanitizeUrlArrayJson(input: unknown): string {
  let list: string[] = [];
  if (Array.isArray(input)) {
    list = input.filter((x): x is string => typeof x === 'string');
  } else if (typeof input === 'string') {
    try {
      const parsed = JSON.parse(input);
      if (Array.isArray(parsed)) list = parsed.filter((x): x is string => typeof x === 'string');
    } catch {
      list = input.split('\n');
    }
  }
  return JSON.stringify(list.map((u) => sanitizeSafeUrl(u)).filter(Boolean).slice(0, 12));
}

const VALID_AI_TOOL_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;

function sanitizeAiToolsJson(input: unknown): string {
  let list: string[] = [];
  if (Array.isArray(input)) {
    list = input.filter((x): x is string => typeof x === 'string');
  } else if (typeof input === 'string') {
    try {
      const parsed = JSON.parse(input);
      if (Array.isArray(parsed)) {
        list = parsed.filter((x): x is string => typeof x === 'string');
      }
    } catch {
      list = input.split(',');
    }
  }
  const normalized = Array.from(
    new Set(
      list
        .map((item) => item.trim().toLowerCase())
        .filter((item) => VALID_AI_TOOL_SLUG_RE.test(item))
    )
  ).slice(0, 24);
  return JSON.stringify(normalized);
}

function sanitizeCustomCreatorsJson(input: unknown): string {
  let rawList: unknown[] = [];
  if (Array.isArray(input)) {
    rawList = input;
  } else if (typeof input === 'string') {
    try {
      const parsed = JSON.parse(input);
      if (Array.isArray(parsed)) rawList = parsed;
    } catch {
      rawList = [];
    }
  }

  const cleaned: { id: string; name: string; avatarUrl: string; role?: string }[] = [];
  for (let i = 0; i < rawList.length && cleaned.length < 15; i++) {
    const entry = rawList[i] as Record<string, unknown> | null;
    if (!entry || typeof entry !== 'object') continue;
    const name = String(entry.name || '').trim().slice(0, 80);
    if (!name) continue;
    const avatarUrl = sanitizeSafeUrl(entry.avatarUrl);
    const role = String(entry.role || '').trim().slice(0, 64);
    const rawId = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim().slice(0, 48) : `creator-${i + 1}-${Date.now()}`;
    cleaned.push({
      id: rawId,
      name,
      avatarUrl,
      ...(role ? { role } : {}),
    });
  }
  return JSON.stringify(cleaned);
}

function formatMediaResponse(file: {
  id: number;
  filename: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  folder: string;
  storageProvider: string;
  objectKey: string;
  publicUrl: string;
  createdAt: Date;
}) {
  const directUrl = file.publicUrl && sanitizeSafeUrl(file.publicUrl);
  return {
    id: file.id,
    filename: file.filename,
    originalName: file.originalName,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    folder: file.folder,
    storageProvider: file.storageProvider,
    objectKey: file.objectKey,
    publicUrl: directUrl || '',
    createdAt: file.createdAt,
    url: directUrl || `/api/media/${file.id}`,
    downloadUrl:
      file.storageProvider === 'external' && directUrl ? directUrl : `/api/media/${file.id}/download`,
    isImage: SAFE_INLINE_IMAGE_MIMES.has(file.mimeType),
  };
}

function sendApiError(res: Response, endpoint: string, error: unknown, fallbackMessage: string) {
  if (error instanceof ObjectStorageNotConfiguredError) {
    return res.status(503).json({
      error: error.message,
      missingVars: error.missingVars,
    });
  }
  if (error instanceof DatabaseOperationError) {
    const line = `${endpoint} -> ${error.operation} (${error.pgCode}): ${error.technicalMessage}`;
    if (error.httpStatus >= 500) {
      console.error(`[RENZU API Error] ${line}`);
    } else {
      console.warn(`[RENZU API Notice] ${line}`);
    }
    return res.status(error.httpStatus).json({ error: error.publicMessage });
  }
  const msg = error instanceof Error ? error.message : String(error || fallbackMessage);
  console.error(`[RENZU API Error] ${endpoint}: ${msg}`);
  return res.status(500).json({ error: fallbackMessage });
}

async function issueAdminSession(
  req: Request,
  res: Response,
  actor: string,
  method: 'passcode' | 'firebase',
  ttlHours: number,
  permissions?: {
    memberName?: string;
    isHeadAdmin?: boolean;
    tokenId?: number | null;
    canAccessControl?: boolean;
    canAccessPreview?: boolean;
  }
) {
  const canAccessControl = permissions?.canAccessControl !== false;
  const canAccessPreview = permissions?.canAccessPreview !== false;
  const memberName = (permissions?.memberName || actor || 'Admin').trim();
  const isHeadAdmin = permissions?.isHeadAdmin === true;
  const signed = signAdminToken(actor, ttlHours, {
    method,
    memberName,
    isHeadAdmin,
    canAccessControl,
    canAccessPreview,
  });
  await createAdminSession({
    sessionId: signed.sessionId,
    actor,
    memberName,
    isHeadAdmin,
    tokenId: permissions?.tokenId ?? null,
    authMethod: method,
    canAccessControl,
    canAccessPreview,
    expiresAt: new Date(signed.expiresAt),
    ipAddress: getClientIp(req),
    userAgent: String(req.headers['user-agent'] || ''),
  });
  setAdminSessionCookie(req, res, signed.token, signed.ttlSeconds);
  return {
    token: signed.token,
    sessionId: signed.sessionId,
    expiresAt: signed.expiresAt,
    actor,
    memberName,
    isHeadAdmin,
    method,
    canAccessControl,
    canAccessPreview,
  };
}

// ============================================================================
// HEALTH CHECK & PUBLIC API ROUTES (strictly published/visible PostgreSQL data)
// ============================================================================

app.get('/api/health', async (req, res) => {
  const includeDb = req.query.db === '1' || req.query.db === 'true';
  const base = {
    status: 'ok',
    service: 'renzu',
    environment: IS_PRODUCTION ? 'production' : 'development',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  };

  if (!includeDb) {
    return res.json(base);
  }

  const dbCheck = await checkDatabaseHealth();
  const target = getSafeDatabaseSummary();
  const storage = getObjectStorageStatus();
  return res.status(dbCheck.ok ? 200 : 503).json({
    ...base,
    status: dbCheck.ok ? 'ok' : 'degraded',
    database: {
      connected: dbCheck.ok,
      latencyMs: dbCheck.latencyMs,
      provider: target.provider,
      host: target.hostDisplay,
      port: target.port,
      name: target.database,
      ssl: target.sslEnabled,
      source: target.source,
      ...(dbCheck.code ? { errorCode: dbCheck.code } : {}),
    },
    objectStorage: {
      configured: storage.configured,
      provider: storage.provider,
      bucket: storage.bucket,
      region: storage.region,
      endpointConfigured: storage.endpointConfigured,
      publicBaseUrlConfigured: storage.publicBaseUrlConfigured,
      forcePathStyle: storage.forcePathStyle,
      missingVars: storage.missingVars,
    },
  });
});

app.get('/api/public/bootstrap', async (_req, res) => {
  try {
    const data = await getPublicBootstrap();
    res.json(data);
  } catch (error) {
    sendApiError(res, 'GET /api/public/bootstrap', error, 'Failed to load platform data from PostgreSQL.');
  }
});

app.get('/api/public/news', async (req, res) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.q === 'string' ? req.query.q : undefined;
    const data = await getPublishedNews(category, search);
    res.json(data);
  } catch (error) {
    sendApiError(res, 'GET /api/public/news', error, 'Failed to load news articles.');
  }
});

app.get('/api/public/news/:slug', async (req, res) => {
  try {
    const data = await getPublishedNewsBySlug(req.params.slug);
    if (!data) return res.status(404).json({ error: 'Article not found.' });
    res.json(data);
  } catch (error) {
    sendApiError(res, 'GET /api/public/news/:slug', error, 'Failed to load article.');
  }
});

app.get('/api/public/gaming', async (req, res) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.q === 'string' ? req.query.q : undefined;
    const data = await getPublishedGaming(category, search);
    res.json(data);
  } catch (error) {
    sendApiError(res, 'GET /api/public/gaming', error, 'Failed to load gaming content.');
  }
});

app.get('/api/public/gaming/:slug', async (req, res) => {
  try {
    const data = await getPublishedGamingBySlug(req.params.slug);
    if (!data) return res.status(404).json({ error: 'Gaming post not found.' });
    res.json(data);
  } catch (error) {
    sendApiError(res, 'GET /api/public/gaming/:slug', error, 'Failed to load gaming post.');
  }
});

app.get('/api/public/prompts', async (req, res) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const model = typeof req.query.model === 'string' ? req.query.model : undefined;
    const search = typeof req.query.q === 'string' ? req.query.q : undefined;
    const data = await getPublishedPrompts(category, model, search);
    res.json(data);
  } catch (error) {
    sendApiError(res, 'GET /api/public/prompts', error, 'Failed to load AI prompts.');
  }
});

app.get('/api/public/prompts/:slug', async (req, res) => {
  try {
    const data = await getPublishedPromptBySlug(req.params.slug);
    if (!data) return res.status(404).json({ error: 'Prompt not found.' });
    res.json(data);
  } catch (error) {
    sendApiError(res, 'GET /api/public/prompts/:slug', error, 'Failed to load prompt.');
  }
});

app.get('/api/public/ai-tools', async (_req, res) => {
  try {
    const items = await listAiTools();
    res.json({ items });
  } catch (error) {
    sendApiError(res, 'GET /api/public/ai-tools', error, 'Failed to load AI tools.');
  }
});

app.get('/api/public/projects', async (req, res) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.q === 'string' ? req.query.q : undefined;
    const data = await getPublishedProjects(category, search);
    res.json(data);
  } catch (error) {
    sendApiError(res, 'GET /api/public/projects', error, 'Failed to load projects.');
  }
});

app.get('/api/public/projects/:slug', async (req, res) => {
  try {
    const data = await getPublishedProjectBySlug(req.params.slug);
    if (!data) return res.status(404).json({ error: 'Project not found.' });
    res.json(data);
  } catch (error) {
    sendApiError(res, 'GET /api/public/projects/:slug', error, 'Failed to load project.');
  }
});

app.get('/api/public/search', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const results = await globalPublicSearch(q);
    res.json(results);
  } catch (error) {
    sendApiError(res, 'GET /api/public/search', error, 'Search failed.');
  }
});

// Persistent Media Serving (S3/R2 Object Storage, External HTTPS URLs, or Legacy Seeded DB Rows)
async function serveMedia(req: Request, res: Response, forceDownload: boolean) {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid media ID.' });
  try {
    const file = await getMediaFileById(id);
    if (!file) return res.status(404).json({ error: 'File not found.' });

    const safeName = sanitizeFilename(file.originalName || file.filename);
    const isSafeInline = !forceDownload && SAFE_INLINE_IMAGE_MIMES.has(file.mimeType);

    // 1. External URL or public S3/R2 URL (for inline viewing or external redirect)
    const safePublicUrl = sanitizeSafeUrl(file.publicUrl);
    if (file.storageProvider === 'external' && safePublicUrl) {
      return res.redirect(302, safePublicUrl);
    }
    if (file.storageProvider === 's3' && safePublicUrl && !forceDownload) {
      return res.redirect(302, safePublicUrl);
    }

    // 2. Private S3/R2 object or forced download streamed directly from object storage
    if (file.storageProvider === 's3' && file.objectKey) {
      const obj = await fetchFromObjectStorage(file.objectKey);
      if (!obj) {
        return res.status(404).json({ error: 'Stored object could not be located in object storage.' });
      }
      res.setHeader('Content-Type', isSafeInline ? file.mimeType : 'application/octet-stream');
      res.setHeader('Content-Length', String(obj.bytes.length));
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader(
        'Content-Disposition',
        isSafeInline ? `inline; filename="${safeName}"` : `attachment; filename="${safeName}"`
      );
      return res.send(obj.bytes);
    }

    // 3. Backward-compatible fallback for existing pre-migration seeded rows
    if (file.dataBase64) {
      const buffer = Buffer.from(file.dataBase64, 'base64');
      res.setHeader('Content-Type', isSafeInline ? file.mimeType : 'application/octet-stream');
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader(
        'Content-Disposition',
        isSafeInline ? `inline; filename="${safeName}"` : `attachment; filename="${safeName}"`
      );
      return res.send(buffer);
    }

    return res.status(404).json({ error: 'Media asset content is unavailable.' });
  } catch (error) {
    return sendApiError(res, 'GET /api/media/:id', error, 'Failed to retrieve file.');
  }
}

app.get('/api/media/:id', (req, res) => serveMedia(req, res, false));
app.get('/api/media/:id/download', (req, res) => serveMedia(req, res, true));

// ============================================================================
// ADMIN AUTHENTICATION ROUTES (/renzu-control)
// ============================================================================

// Sync legacy admin_access_tokens / admin_config / optional Head Admin env token into PostgreSQL `tokens` table
async function ensurePrimaryTokenSyncedToDb(): Promise<void> {
  await ensureI18nSchemaAndBackfill();
  await migrateLegacyAdminTokensToTokensTable();

  const envHeadToken = (process.env.RENZU_HEAD_ADMIN_TOKEN || '').trim();
  if (envHeadToken.length >= MIN_PASSCODE_LENGTH) {
    const existingTokens = await listAdminAccessTokensPublic();
    const hasHeadAdmin = existingTokens.some((t) => t.isHeadAdmin);
    if (!hasHeadAdmin) {
      const { hash, salt } = hashPasscode(envHeadToken);
      await createAdminAccessTokenRecord({
        label: 'Head Admin Master Token',
        memberName: 'Rayen',
        isHeadAdmin: true,
        tokenHash: hash,
        tokenSalt: salt,
        tokenHint: `${envHeadToken.slice(0, 4)}••••${envHeadToken.slice(-4)}`,
        canAccessControl: true,
        canAccessPreview: true,
        active: true,
      });
    }
  }

  const existingCount = await countAdminAccessTokens();
  if (existingCount > 0) return;

  const dbConfig = await getAdminPasscodeConfig();
  if (dbConfig) {
    await createAdminAccessTokenRecord({
      label: 'Head Admin Master Token',
      memberName: 'Rayen',
      isHeadAdmin: true,
      tokenHash: dbConfig.passcodeHash,
      tokenSalt: dbConfig.passcodeSalt,
      tokenHint: 'Primary',
      canAccessControl: true,
      canAccessPreview: true,
      active: true,
    });
    return;
  }

  const envPasscode = (process.env.RENZU_ADMIN_PASSCODE || '').trim();
  if (envPasscode.length >= MIN_PASSCODE_LENGTH) {
    const { hash, salt } = hashPasscode(envPasscode);
    await saveAdminPasscodeConfig(hash, salt, 12);
    await createAdminAccessTokenRecord({
      label: 'Head Admin Master Token',
      memberName: 'Rayen',
      isHeadAdmin: true,
      tokenHash: hash,
      tokenSalt: salt,
      tokenHint: `••••${envPasscode.slice(-4)}`,
      canAccessControl: true,
      canAccessPreview: true,
      active: true,
    });
  }
}

app.get('/api/admin/auth/status', async (_req, res) => {
  try {
    await ensurePrimaryTokenSyncedToDb();
    const [activeTokens, dbConfig] = await Promise.all([
      listActiveAdminAccessTokens(),
      getAdminPasscodeConfig(),
    ]);
    const configured = activeTokens.length > 0 || Boolean(dbConfig);
    return res.json({
      configured,
      needsBootstrap: !configured,
      source: configured ? 'database' : 'unclaimed',
      activeTokenCount: activeTokens.length,
      minLength: MIN_PASSCODE_LENGTH,
      googleAuthEnabled: isFirebaseAdminEnabled && hasAllowedAdminEmails(),
    });
  } catch (error) {
    return sendApiError(res, 'GET /api/admin/auth/status', error, 'Authentication service unavailable.');
  }
});

// One-time first-run access token setup (locked once claimed in PostgreSQL)
app.post('/api/admin/auth/bootstrap', async (req, res) => {
  const ip = getClientIp(req);
  const limit = checkLoginRateLimit(ip);
  if (!limit.allowed) {
    return res.status(429).json({
      error: `Too many attempts. Try again in ${limit.retryAfterSeconds}s.`,
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }

  try {
    await ensurePrimaryTokenSyncedToDb();
    const [existingCount, existingCfg] = await Promise.all([
      countAdminAccessTokens(),
      getAdminPasscodeConfig(),
    ]);
    if (existingCount > 0 || existingCfg) {
      return res.status(403).json({ error: 'Administrator access token has already been initialized in PostgreSQL.' });
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const confirmPasscode = typeof req.body?.confirmPasscode === 'string' ? req.body.confirmPasscode : '';

    if (passcode.length < MIN_PASSCODE_LENGTH) {
      return res.status(400).json({
        error: `Administrator access token must be at least ${MIN_PASSCODE_LENGTH} characters long.`,
      });
    }
    if (passcode !== confirmPasscode) {
      return res.status(400).json({ error: 'Access token confirmation does not match.' });
    }

    const { hash, salt } = hashPasscode(passcode);
    await saveAdminPasscodeConfig(hash, salt, 12);
    const createdToken = await createAdminAccessTokenRecord({
      label: 'Head Admin Master Token',
      memberName: 'Rayen',
      isHeadAdmin: true,
      tokenHash: hash,
      tokenSalt: salt,
      tokenHint: `••••${passcode.slice(-4)}`,
      canAccessControl: true,
      canAccessPreview: true,
      active: true,
    });
    const issued = await issueAdminSession(req, res, 'Head Admin Master Token', 'passcode', 12, {
      memberName: 'Rayen',
      isHeadAdmin: true,
      tokenId: createdToken.id,
      canAccessControl: true,
      canAccessPreview: true,
    });
    await logActivity('initialize', 'security', 'Head Admin (Rayen) RENZU Control master token initialized in PostgreSQL', 'Rayen');

    clearFailedLoginAttempts(ip);
    return res.status(201).json(issued);
  } catch (error) {
    return sendApiError(
      res,
      'POST /api/admin/auth/bootstrap',
      error,
      'Session creation failed while initializing administrator access token.'
    );
  }
});

// Verify RENZU Control / Preview / Review login token directly against Neon PostgreSQL `tokens` table
app.post('/api/admin/auth/login', async (req, res) => {
  const ip = getClientIp(req);
  const limit = checkLoginRateLimit(ip);
  if (!limit.allowed) {
    return res.status(429).json({
      error: `Too many failed attempts. Locked for ${limit.retryAfterSeconds} seconds.`,
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }

  try {
    const rawCandidate =
      typeof req.body?.passcode === 'string'
        ? req.body.passcode
        : typeof req.body?.token === 'string'
          ? req.body.token
          : '';
    const target =
      req.body?.target === 'preview' || req.body?.target === 'review'
        ? 'preview'
        : req.body?.target === 'control'
          ? 'control'
          : 'any';
    const passcode = rawCandidate.trim();
    if (passcode.length < MIN_PASSCODE_LENGTH) {
      recordFailedLoginAttempt(ip);
      return res.status(401).json({
        error: `Invalid administrator credentials. Access tokens require at least ${MIN_PASSCODE_LENGTH} characters.`,
      });
    }

    await ensurePrimaryTokenSyncedToDb();
    const [totalTokenCount, activeTokens, dbConfig] = await Promise.all([
      countAdminAccessTokens(),
      listActiveAdminAccessTokens(),
      getAdminPasscodeConfig(),
    ]);

    if (totalTokenCount === 0 && !dbConfig) {
      return res.status(400).json({
        error: 'No administrator access tokens are configured in PostgreSQL yet. Complete first-run setup.',
        needsBootstrap: true,
      });
    }

    let matchedActor: string | null = null;
    let matchedMemberName = 'Admin';
    let matchedIsHeadAdmin = false;
    let matchedTokenId: number | null = null;
    let canAccessControl = true;
    let canAccessPreview = true;

    // 1. Primary condition: verify submitted token against active, unexpired tokens stored in Neon `tokens` table
    for (const tokenRow of activeTokens) {
      if (verifyPasscodeHash(passcode, tokenRow.tokenHash, tokenRow.tokenSalt)) {
        matchedActor = tokenRow.label || 'Primary Admin';
        matchedMemberName = (tokenRow.memberName || tokenRow.label || 'Admin').trim();
        matchedIsHeadAdmin = tokenRow.isHeadAdmin === true;
        matchedTokenId = tokenRow.id;
        canAccessControl = matchedIsHeadAdmin ? true : tokenRow.canAccessControl !== false;
        canAccessPreview = matchedIsHeadAdmin ? true : tokenRow.canAccessPreview !== false;
        touchAdminAccessTokenUsage(tokenRow.id);
        break;
      }
    }

    // 2. Optional environment Head Admin token override (always Rayen, never hardcoded in source)
    const envHeadToken = (process.env.RENZU_HEAD_ADMIN_TOKEN || '').trim();
    if (!matchedActor && envHeadToken.length >= MIN_PASSCODE_LENGTH && timingSafeStringCompare(passcode, envHeadToken)) {
      matchedActor = 'Head Admin Master Token';
      matchedMemberName = 'Rayen';
      matchedIsHeadAdmin = true;
      canAccessControl = true;
      canAccessPreview = true;
    }

    // 3. Fallback only when tokens table has no records yet (legacy admin_config row)
    if (!matchedActor && totalTokenCount === 0 && dbConfig) {
      if (verifyPasscodeHash(passcode, dbConfig.passcodeHash, dbConfig.passcodeSalt)) {
        matchedActor = 'Primary Admin';
        matchedMemberName = 'Primary Admin';
        matchedIsHeadAdmin = false;
        canAccessControl = true;
        canAccessPreview = true;
      }
    }

    if (!matchedActor) {
      recordFailedLoginAttempt(ip);
      return res.status(401).json({ error: 'Invalid or revoked access token.' });
    }

    // Enforce route scope constraints stored in Neon `tokens` table
    if (target === 'control' && !canAccessControl) {
      return res.status(403).json({
        error: 'This token is restricted to RENZU Preview / Review and cannot open RENZU Control.',
      });
    }
    if (target === 'preview' && !canAccessPreview) {
      return res.status(403).json({
        error: 'This token does not have permission to open RENZU Preview / Review.',
      });
    }

    const ttlHours = dbConfig?.sessionTtlHours || 12;
    clearFailedLoginAttempts(ip);
    const issued = await issueAdminSession(req, res, matchedActor, 'passcode', ttlHours, {
      memberName: matchedMemberName,
      isHeadAdmin: matchedIsHeadAdmin,
      tokenId: matchedTokenId,
      canAccessControl,
      canAccessPreview,
    });
    await logActivity(
      'login',
      'security',
      `${matchedMemberName}${matchedIsHeadAdmin ? ' [Head Admin]' : ''} signed in (${matchedActor} — ${canAccessControl && canAccessPreview ? 'Control + Review' : canAccessControl ? 'Control only' : 'Review/Preview only'})`,
      matchedMemberName
    );
    return res.json(issued);
  } catch (error) {
    return sendApiError(res, 'POST /api/admin/auth/login', error, 'Session creation failed. Please try again.');
  }
});

app.post('/api/admin/auth/firebase-login', async (req, res) => {
  if (!adminAuth || !hasAllowedAdminEmails()) {
    return res.status(503).json({ error: 'Optional Google Admin Sign-In is not configured on this server.' });
  }
  try {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken : '';
    if (!idToken) return res.status(400).json({ error: 'Missing Firebase ID token.' });
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email || !isAuthorizedFirebaseAdminEmail(decoded.email)) {
      return res.status(403).json({ error: 'This Google account is not authorized to access RENZU Control.' });
    }
    await upsertFirebaseUser(decoded.uid, decoded.email, decoded.name || '', 'admin');
    const dbConfig = await getAdminPasscodeConfig();
    const ttlHours = dbConfig?.sessionTtlHours || 12;
    const issued = await issueAdminSession(req, res, decoded.email, 'firebase', ttlHours, {
      memberName: decoded.name || decoded.email,
      isHeadAdmin: false,
    });
    await logActivity('login', 'security', `Google Admin sign-in (${decoded.email})`, decoded.name || decoded.email);
    return res.json(issued);
  } catch (error) {
    if (error instanceof DatabaseOperationError) {
      return sendApiError(res, 'POST /api/admin/auth/firebase-login', error, 'Session creation failed.');
    }
    console.error('[RENZU Auth Error] Firebase admin login failed:', error instanceof Error ? error.message : error);
    return res.status(401).json({ error: 'Unable to verify Google Sign-In credentials.' });
  }
});

app.post('/api/admin/auth/logout', async (req: AdminRequest, res) => {
  try {
    const extracted = extractAdminToken(req);
    if (extracted?.token) {
      const payload = verifyAdminToken(extracted.token);
      const sid = payload?.sid || revokeAdminTokenInMemory(extracted.token);
      if (sid) {
        revokeAdminTokenInMemory(sid);
        await revokeAdminSession(sid).catch(() => {});
      }
    }
  } finally {
    clearAdminSessionCookie(req, res);
  }
  return res.json({ ok: true });
});

app.get('/api/admin/auth/me', requireAnyAdminSession, async (req: AdminRequest, res) => {
  try {
    await ensurePrimaryTokenSyncedToDb();
    const [dbConfig, tokensList] = await Promise.all([
      getAdminPasscodeConfig(),
      listAdminAccessTokensPublic(),
    ]);
    return res.json({
      authenticated: true,
      actor: req.adminActor || 'Administrator',
      memberName: req.adminMemberName || req.adminActor || 'Administrator',
      isHeadAdmin: req.adminIsHeadAdmin === true,
      sessionId: req.adminSessionId || '',
      method: req.adminAuthMethod || 'passcode',
      canAccessControl: req.adminCanAccessControl !== false,
      canAccessPreview: req.adminCanAccessPreview !== false,
      expiresAt: req.adminSessionExpiresAt || Date.now() + 12 * 3600 * 1000,
      sessionTtlHours: dbConfig?.sessionTtlHours || 12,
      activeTokenCount: tokensList.filter((t) => t.active).length,
      envOverrideActive: false,
    });
  } catch (error) {
    return sendApiError(res, 'GET /api/admin/auth/me', error, 'Authentication service unavailable.');
  }
});

app.put('/api/admin/auth/security', requireHeadAdminAuth, async (req: AdminRequest, res) => {
  try {
    const currentPasscode = typeof req.body?.currentPasscode === 'string' ? req.body.currentPasscode.trim() : '';
    const newPasscode = typeof req.body?.newPasscode === 'string' ? req.body.newPasscode.trim() : '';
    const sessionTtlHours = Math.max(1, Math.min(168, Number(req.body?.sessionTtlHours) || 12));

    const [dbConfig, activeTokens] = await Promise.all([
      getAdminPasscodeConfig(),
      listActiveAdminAccessTokens(),
    ]);

    if (newPasscode) {
      if (newPasscode.length < MIN_PASSCODE_LENGTH) {
        return res.status(400).json({
          error: `New access token must be at least ${MIN_PASSCODE_LENGTH} characters long.`,
        });
      }
      const verifiedAgainstDb =
        activeTokens.some((tok) => verifyPasscodeHash(currentPasscode, tok.tokenHash, tok.tokenSalt)) ||
        Boolean(dbConfig && verifyPasscodeHash(currentPasscode, dbConfig.passcodeHash, dbConfig.passcodeSalt));
      if ((activeTokens.length > 0 || dbConfig) && !verifiedAgainstDb) {
        return res.status(401).json({ error: 'Current access token / passcode is incorrect.' });
      }
      const { hash, salt } = hashPasscode(newPasscode);
      await saveAdminPasscodeConfig(hash, salt, sessionTtlHours);
      await createAdminAccessTokenRecord({
        label: `Rotated Access Token (${new Date().toISOString().slice(0, 10)})`,
        memberName: req.adminMemberName || 'Rayen',
        isHeadAdmin: false,
        tokenHash: hash,
        tokenSalt: salt,
        tokenHint: `••••${newPasscode.slice(-4)}`,
        active: true,
      });
      await logActivity('update', 'security', 'Administrator access token added in PostgreSQL', req.adminMemberName || req.adminActor);
      return res.json({ ok: true, message: 'New access token and session expiration saved in PostgreSQL.' });
    }

    if (dbConfig) {
      await updateAdminSessionTtl(sessionTtlHours);
    }
    await logActivity('update', 'security', `Session TTL updated to ${sessionTtlHours}h`, req.adminMemberName || req.adminActor);
    return res.json({ ok: true, message: 'Security settings saved in PostgreSQL.' });
  } catch (error) {
    return sendApiError(res, 'PUT /api/admin/auth/security', error, 'Failed to update security settings.');
  }
});

// ============================================================================
// HEAD ADMIN EXCLUSIVE SECURITY ROUTES (Rayen ONLY: Tokens CRUD + Active Sessions)
// ============================================================================

app.get('/api/admin/security/tokens', requireHeadAdminAuth, async (_req, res) => {
  try {
    await ensurePrimaryTokenSyncedToDb();
    const tokensList = await listAdminAccessTokensPublic();
    res.json({ tokens: tokensList });
  } catch (error) {
    sendApiError(res, 'GET /api/admin/security/tokens', error, 'Failed to load access tokens from PostgreSQL.');
  }
});

app.post('/api/admin/security/tokens', requireHeadAdminAuth, async (req: AdminRequest, res) => {
  try {
    const label = String(req.body?.label || '').trim().slice(0, 64);
    const memberName = String(req.body?.memberName || '').trim().slice(0, 64);
    if (!memberName) {
      return res.status(400).json({ error: 'Member name is required (shown in RENZU Control when this token is used).' });
    }
    if (!label) {
      return res.status(400).json({ error: 'Token label is required (e.g. Editor Token, Reviewer Token).' });
    }

    const canAccessControl = req.body?.canAccessControl !== false;
    const canAccessPreview = req.body?.canAccessPreview !== false;
    if (!canAccessControl && !canAccessPreview) {
      return res.status(400).json({
        error: 'Each token must allow access to at least RENZU Control or RENZU Review / Preview.',
      });
    }

    const customToken = typeof req.body?.customToken === 'string' ? req.body.customToken.trim() : '';
    if (customToken && customToken.length < MIN_PASSCODE_LENGTH) {
      return res.status(400).json({
        error: `Custom access token must be at least ${MIN_PASSCODE_LENGTH} characters long.`,
      });
    }

    const prefix = canAccessControl ? 'renzu_ctl_' : 'renzu_rev_';
    const plainToken = customToken || `${prefix}${crypto.randomBytes(20).toString('hex')}`;
    const { hash, salt } = hashPasscode(plainToken);
    const tokenHint = `${plainToken.slice(0, 4)}••••${plainToken.slice(-4)}`;

    let expiresAt: Date | null = null;
    if (req.body?.expiresInDays) {
      const days = Number(req.body.expiresInDays);
      if (Number.isFinite(days) && days > 0 && days <= 3650) {
        expiresAt = new Date(Date.now() + days * 24 * 3600 * 1000);
      }
    }

    const record = await createAdminAccessTokenRecord({
      label,
      memberName,
      isHeadAdmin: false,
      tokenHash: hash,
      tokenSalt: salt,
      tokenHint,
      canAccessControl,
      canAccessPreview,
      active: true,
      expiresAt,
    });

    await logActivity('create', 'security_token', `${memberName} — ${label}`, req.adminMemberName || req.adminActor);
    res.status(201).json({
      token: record,
      plainToken,
    });
  } catch (error) {
    sendApiError(res, 'POST /api/admin/security/tokens', error, 'Failed to create access token in PostgreSQL.');
  }
});

async function handleUpdateSecurityToken(req: AdminRequest, res: Response) {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid token ID.' });
  try {
    const existingList = await listAdminAccessTokensPublic();
    const current = existingList.find((t) => t.id === id);
    if (!current) return res.status(404).json({ error: 'Access token not found.' });

    const nextActive = typeof req.body?.active === 'boolean' ? req.body.active : undefined;
    const nextLabel = typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 64) : undefined;
    const nextMemberName =
      typeof req.body?.memberName === 'string' ? req.body.memberName.trim().slice(0, 64) : undefined;
    const nextCanControl =
      typeof req.body?.canAccessControl === 'boolean' ? req.body.canAccessControl : undefined;
    const nextCanPreview =
      typeof req.body?.canAccessPreview === 'boolean' ? req.body.canAccessPreview : undefined;
    const nextCustomToken = typeof req.body?.customToken === 'string' ? req.body.customToken.trim() : '';

    // Strict immutability protection for Rayen's permanent Head Admin token
    if (current.isHeadAdmin) {
      if (nextActive === false) {
        return res.status(403).json({ error: 'The permanent Head Admin token (Rayen) cannot be revoked or disabled.' });
      }
      if (nextCanControl === false || nextCanPreview === false) {
        return res.status(403).json({ error: 'The permanent Head Admin token (Rayen) must retain full Control & Review access.' });
      }
      if (nextCustomToken) {
        return res.status(403).json({ error: 'The permanent Head Admin master token value is protected and cannot be overwritten here.' });
      }
      if (req.body?.expiresInDays) {
        return res.status(403).json({ error: 'The permanent Head Admin token (Rayen) cannot be given an expiration date.' });
      }
    }

    if (nextMemberName !== undefined && !nextMemberName) {
      return res.status(400).json({ error: 'Member name cannot be empty.' });
    }
    if (nextLabel !== undefined && !nextLabel) {
      return res.status(400).json({ error: 'Token label cannot be empty.' });
    }

    const resolvedControl = nextCanControl !== undefined ? nextCanControl : current.canAccessControl;
    const resolvedPreview = nextCanPreview !== undefined ? nextCanPreview : current.canAccessPreview;
    if (!resolvedControl && !resolvedPreview) {
      return res.status(400).json({
        error: 'Each token must keep at least one route permission (RENZU Control or RENZU Review / Preview).',
      });
    }

    if (nextCustomToken && nextCustomToken.length < MIN_PASSCODE_LENGTH) {
      return res.status(400).json({
        error: `Replacement access token must be at least ${MIN_PASSCODE_LENGTH} characters long.`,
      });
    }

    let nextExpiresAt: Date | null | undefined = undefined;
    if (req.body?.clearExpiry === true) {
      nextExpiresAt = null;
    } else if (req.body?.expiresInDays !== undefined && req.body?.expiresInDays !== '') {
      const days = Number(req.body.expiresInDays);
      if (Number.isFinite(days) && days > 0 && days <= 3650) {
        nextExpiresAt = new Date(Date.now() + days * 24 * 3600 * 1000);
      }
    }

    let secretPatch: { tokenHash: string; tokenSalt: string; tokenHint: string } | undefined;
    if (nextCustomToken) {
      const { hash, salt } = hashPasscode(nextCustomToken);
      secretPatch = {
        tokenHash: hash,
        tokenSalt: salt,
        tokenHint: `${nextCustomToken.slice(0, 4)}••••${nextCustomToken.slice(-4)}`,
      };
    }

    const updated = await updateAdminAccessTokenRecord(id, {
      ...(nextLabel ? { label: nextLabel } : {}),
      ...(nextMemberName && !current.isHeadAdmin ? { memberName: nextMemberName } : {}),
      ...(nextActive !== undefined ? { active: nextActive } : {}),
      ...(nextCanControl !== undefined ? { canAccessControl: nextCanControl } : {}),
      ...(nextCanPreview !== undefined ? { canAccessPreview: nextCanPreview } : {}),
      ...(nextExpiresAt !== undefined ? { expiresAt: nextExpiresAt } : {}),
      ...(secretPatch ? secretPatch : {}),
    });
    if (!updated) return res.status(404).json({ error: 'Access token not found.' });

    // Immediately terminate active sessions if token was revoked, restricted, or rotated
    const shouldRevokeSessions =
      nextActive === false ||
      Boolean(secretPatch) ||
      (nextCanControl === false && current.canAccessControl) ||
      (nextCanPreview === false && current.canAccessPreview);
    if (shouldRevokeSessions && !current.isHeadAdmin) {
      const revokedIds = await revokeAdminSessionsByTokenId(id);
      for (const sid of revokedIds) {
        revokeAdminTokenInMemory(sid);
      }
    }

    await logActivity(
      'update',
      'security_token',
      `${updated.memberName} — ${updated.label} (${updated.active ? 'active' : 'revoked'})`,
      req.adminMemberName || req.adminActor
    );
    res.json({ token: updated, ...(nextCustomToken ? { plainToken: nextCustomToken } : {}) });
  } catch (error) {
    sendApiError(res, `${req.method} /api/admin/security/tokens/:id`, error, 'Failed to update access token in PostgreSQL.');
  }
}

app.put('/api/admin/security/tokens/:id', requireHeadAdminAuth, handleUpdateSecurityToken);
app.patch('/api/admin/security/tokens/:id', requireHeadAdminAuth, handleUpdateSecurityToken);

app.delete('/api/admin/security/tokens/:id', requireHeadAdminAuth, async (req: AdminRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid token ID.' });
  try {
    const allTokens = await listAdminAccessTokensPublic();
    const targetRow = allTokens.find((t) => t.id === id);
    if (!targetRow) return res.status(404).json({ error: 'Access token not found.' });
    if (targetRow.isHeadAdmin) {
      return res.status(403).json({
        error: 'The permanent Head Admin token (Rayen) is protected and can never be deleted.',
      });
    }

    const revokedIds = await revokeAdminSessionsByTokenId(id);
    for (const sid of revokedIds) {
      revokeAdminTokenInMemory(sid);
    }

    const deleted = await deleteAdminAccessTokenRecord(id);
    if (!deleted) {
      return res.status(403).json({ error: 'Unable to delete this protected access token.' });
    }

    await logActivity(
      'delete',
      'security_token',
      `${deleted.memberName} — ${deleted.label}`,
      req.adminMemberName || req.adminActor
    );
    res.json({ ok: true, id: deleted.id, revokedSessions: revokedIds.length });
  } catch (error) {
    sendApiError(res, 'DELETE /api/admin/security/tokens/:id', error, 'Failed to delete access token from PostgreSQL.');
  }
});

// Active Sessions Listing & Immediate Removal (Head Admin Exclusive)
app.get('/api/admin/security/sessions', requireHeadAdminAuth, async (req: AdminRequest, res) => {
  try {
    const rows = await listActiveAdminSessions();
    const sessions = rows.map((row) => ({
      ...row,
      ipAddress: row.ipAddress || '',
      userAgent: row.userAgent || '',
      isCurrent: Boolean(req.adminSessionId && row.sessionId === req.adminSessionId),
    }));
    res.json({ sessions });
  } catch (error) {
    sendApiError(res, 'GET /api/admin/security/sessions', error, 'Failed to load active sessions from PostgreSQL.');
  }
});

app.delete('/api/admin/security/sessions/:sessionId', requireHeadAdminAuth, async (req: AdminRequest, res) => {
  const sessionId = String(req.params.sessionId || '').trim();
  if (!sessionId || sessionId.length < 16 || sessionId.length > 128) {
    return res.status(400).json({ error: 'Invalid session ID.' });
  }
  try {
    revokeAdminTokenInMemory(sessionId);
    const revoked = await revokeAdminSession(sessionId);
    if (!revoked) {
      return res.status(404).json({ error: 'Active session not found or already removed.' });
    }
    await logActivity(
      'revoke',
      'security_session',
      `Removed active session for ${revoked.memberName || revoked.actor}`,
      req.adminMemberName || req.adminActor
    );
    res.json({ ok: true, sessionId: revoked.sessionId });
  } catch (error) {
    sendApiError(res, 'DELETE /api/admin/security/sessions/:sessionId', error, 'Failed to remove active session.');
  }
});

// ============================================================================
// EARLY ACCESS SYSTEM (Public Tester Verification + Head Admin Rayen-Only CRUD)
// ============================================================================

const MIN_EARLY_ACCESS_TOKEN_LENGTH = 8;

function extractEarlyAccessSessionToken(req: Request): { token: string; source: 'bearer' | 'cookie' } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer) {
      return { token: bearer, source: 'bearer' };
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = (cookies[EARLY_ACCESS_SESSION_COOKIE] || '').trim();
  if (cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }
  return null;
}

function parseRequiredFutureDate(raw: unknown): Date | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const parsed = new Date(raw.trim());
  if (Number.isNaN(parsed.getTime())) return null;
  if (parsed.getTime() <= Date.now() + 60 * 1000) return null;
  return parsed;
}

// Public: Verify an Early Access tester token & issue an isolated tester session
app.post('/api/early-access/verify', async (req, res) => {
  const ip = getClientIp(req);
  const rate = checkEarlyAccessRateLimit(ip);
  if (!rate.allowed) {
    return res.status(429).json({
      error: `Too many invalid attempts. Please wait ${Math.ceil(rate.retryAfterSeconds / 60)} minute(s) before trying again.`,
    });
  }

  const submittedToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (!submittedToken || submittedToken.length > 256) {
    recordFailedEarlyAccessAttempt(ip);
    return res.status(400).json({ error: 'Please enter your Early Access token.' });
  }

  try {
    const candidates = await listActiveEarlyAccessTokensForAuth();
    const nowMs = Date.now();
    let matchedExpired = false;
    let matchedToken: (typeof candidates)[number] | null = null;

    for (const candidate of candidates) {
      if (verifyPasscodeHash(submittedToken, candidate.tokenHash, candidate.tokenSalt)) {
        if (new Date(candidate.expiresAt).getTime() <= nowMs) {
          matchedExpired = true;
        } else {
          matchedToken = candidate;
        }
        break;
      }
    }

    if (matchedExpired) {
      recordFailedEarlyAccessAttempt(ip);
      return res.status(403).json({
        error: 'This Early Access token has expired. Contact the RENZU creators for a fresh invitation.',
      });
    }

    if (!matchedToken) {
      recordFailedEarlyAccessAttempt(ip);
      return res.status(401).json({
        error: 'Invalid or revoked Early Access token.',
      });
    }

    clearFailedEarlyAccessAttempts(ip);
    const tokenExpiresAt = new Date(matchedToken.expiresAt);
    const issued = signEarlyAccessToken({
      tokenId: matchedToken.id,
      testerName: matchedToken.testerName,
      tokenExpiresAt,
    });

    await createEarlyAccessSession({
      sessionId: issued.sessionId,
      tokenId: matchedToken.id,
      testerName: matchedToken.testerName,
      ipHash: hashIpForAudit(ip),
      userAgent: String(req.headers['user-agent'] || '').slice(0, 240),
      expiresAt: new Date(issued.expiresAt),
    });
    touchEarlyAccessTokenUsage(matchedToken.id);
    setEarlyAccessSessionCookie(req, res, issued.token, issued.ttlSeconds);

    return res.json({
      authenticated: true,
      testerName: matchedToken.testerName,
      note: matchedToken.note || '',
      expiresAt: issued.expiresAt,
      tokenExpiresAt: tokenExpiresAt.toISOString(),
      sessionToken: issued.token,
    });
  } catch (error) {
    return sendApiError(res, 'POST /api/early-access/verify', error, 'Unable to verify Early Access token.');
  }
});

// Public: Restore/validate active Early Access tester session
app.get('/api/early-access/me', async (req, res) => {
  const extracted = extractEarlyAccessSessionToken(req);
  if (!extracted) {
    return res.json({ authenticated: false });
  }

  const payload = verifyEarlyAccessToken(extracted.token);
  if (!payload) {
    if (extracted.source === 'cookie') {
      clearEarlyAccessSessionCookie(req, res);
    }
    return res.json({ authenticated: false });
  }

  try {
    const activeSession = await getActiveEarlyAccessSession(payload.sid);
    if (activeSession.status !== 'active') {
      if (extracted.source === 'cookie') {
        clearEarlyAccessSessionCookie(req, res);
      }
      return res.json({ authenticated: false });
    }

    touchEarlyAccessSession(activeSession.sessionId);
    return res.json({
      authenticated: true,
      testerName: activeSession.testerName,
      expiresAt: activeSession.expiresAt.getTime(),
      tokenExpiresAt: activeSession.tokenExpiresAt.toISOString(),
    });
  } catch (error) {
    return sendApiError(res, 'GET /api/early-access/me', error, 'Unable to validate Early Access session.');
  }
});

// Public: Sign out of Early Access session
app.post('/api/early-access/logout', async (req, res) => {
  const extracted = extractEarlyAccessSessionToken(req);
  if (extracted?.source === 'cookie') {
    const hasCustomHeader = Boolean(req.headers['x-requested-with']);
    const origin = req.headers.origin;
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
    let sameOrigin = false;
    if (origin && expectedHost) {
      try {
        sameOrigin = new URL(origin).host.toLowerCase() === expectedHost;
      } catch {
        sameOrigin = false;
      }
    }
    if (!hasCustomHeader && !sameOrigin) {
      return res.status(403).json({ error: 'Cross-site state-changing request rejected.' });
    }
  }
  if (extracted) {
    const sid = revokeEarlyAccessTokenInMemory(extracted.token);
    if (sid) {
      await revokeEarlyAccessSession(sid).catch(() => {});
    }
  }
  clearEarlyAccessSessionCookie(req, res);
  return res.json({ ok: true });
});

// Head Admin Exclusive (Rayen ONLY): List all Early Access tokens
app.get('/api/admin/early-access/tokens', requireHeadAdminAuth, async (_req, res) => {
  try {
    const [tokensList, sessionsList] = await Promise.all([
      listEarlyAccessTokensPublic(),
      listActiveEarlyAccessSessions(),
    ]);
    res.json({ tokens: tokensList, sessions: sessionsList });
  } catch (error) {
    sendApiError(res, 'GET /api/admin/early-access/tokens', error, 'Failed to load Early Access tokens.');
  }
});

// Head Admin Exclusive (Rayen ONLY): Create a new Early Access token
app.post('/api/admin/early-access/tokens', requireHeadAdminAuth, async (req: AdminRequest, res) => {
  try {
    const testerName = String(req.body?.testerName || '').trim().slice(0, 64);
    const note = String(req.body?.note || '').trim().slice(0, 120);
    if (!testerName) {
      return res.status(400).json({ error: 'Tester username is required.' });
    }

    let expiresAt: Date | null = null;
    if (typeof req.body?.expiresAt === 'string' && req.body.expiresAt.trim()) {
      expiresAt = parseRequiredFutureDate(req.body.expiresAt);
    } else if (req.body?.expiresInDays !== undefined && req.body?.expiresInDays !== '') {
      const days = Number(req.body.expiresInDays);
      if (Number.isFinite(days) && days > 0 && days <= 3650) {
        expiresAt = new Date(Date.now() + days * 24 * 3600 * 1000);
      }
    }

    if (!expiresAt) {
      return res.status(400).json({
        error: 'A valid future expiration date is required for every Early Access token.',
      });
    }

    const customToken = typeof req.body?.customToken === 'string' ? req.body.customToken.trim() : '';
    if (customToken && customToken.length < MIN_EARLY_ACCESS_TOKEN_LENGTH) {
      return res.status(400).json({
        error: `Custom Early Access token must be at least ${MIN_EARLY_ACCESS_TOKEN_LENGTH} characters long.`,
      });
    }

    const plainToken = customToken || `renzu_ea_${crypto.randomBytes(14).toString('hex')}`;
    const { hash, salt } = hashPasscode(plainToken);
    const tokenHint = `${plainToken.slice(0, 5)}••••${plainToken.slice(-4)}`;

    const record = await createEarlyAccessTokenRecord({
      testerName,
      note,
      tokenHash: hash,
      tokenSalt: salt,
      tokenHint,
      expiresAt,
      createdBy: req.adminMemberName || 'Rayen',
    });

    await logActivity(
      'create',
      'early_access_token',
      `Early Access token for ${testerName} (expires ${expiresAt.toISOString().slice(0, 10)})`,
      req.adminMemberName || req.adminActor
    );
    res.status(201).json({ token: record, plainToken });
  } catch (error) {
    sendApiError(res, 'POST /api/admin/early-access/tokens', error, 'Failed to create Early Access token.');
  }
});

// Head Admin Exclusive (Rayen ONLY): Update an Early Access token
async function handleUpdateEarlyAccessToken(req: AdminRequest, res: Response) {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid Early Access token ID.' });

  try {
    const existingList = await listEarlyAccessTokensPublic();
    const current = existingList.find((t) => t.id === id);
    if (!current) return res.status(404).json({ error: 'Early Access token not found.' });

    const nextTesterName =
      typeof req.body?.testerName === 'string' ? req.body.testerName.trim().slice(0, 64) : undefined;
    const nextNote = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 120) : undefined;
    const nextActive = typeof req.body?.active === 'boolean' ? req.body.active : undefined;
    const nextCustomToken = typeof req.body?.customToken === 'string' ? req.body.customToken.trim() : '';

    if (nextTesterName !== undefined && !nextTesterName) {
      return res.status(400).json({ error: 'Tester username cannot be empty.' });
    }
    if (nextCustomToken && nextCustomToken.length < MIN_EARLY_ACCESS_TOKEN_LENGTH) {
      return res.status(400).json({
        error: `Replacement Early Access token must be at least ${MIN_EARLY_ACCESS_TOKEN_LENGTH} characters long.`,
      });
    }

    let nextExpiresAt: Date | undefined;
    if (typeof req.body?.expiresAt === 'string' && req.body.expiresAt.trim()) {
      const parsed = new Date(req.body.expiresAt.trim());
      if (Number.isNaN(parsed.getTime())) {
        return res.status(400).json({ error: 'Invalid expiration date format.' });
      }
      nextExpiresAt = parsed;
    }

    let secretPatch: { tokenHash: string; tokenSalt: string; tokenHint: string } | undefined;
    if (nextCustomToken) {
      const { hash, salt } = hashPasscode(nextCustomToken);
      secretPatch = {
        tokenHash: hash,
        tokenSalt: salt,
        tokenHint: `${nextCustomToken.slice(0, 5)}••••${nextCustomToken.slice(-4)}`,
      };
    }

    const updated = await updateEarlyAccessTokenRecord(id, {
      ...(nextTesterName ? { testerName: nextTesterName } : {}),
      ...(nextNote !== undefined ? { note: nextNote } : {}),
      ...(nextActive !== undefined ? { active: nextActive } : {}),
      ...(nextExpiresAt ? { expiresAt: nextExpiresAt } : {}),
      ...(secretPatch ? secretPatch : {}),
    });
    if (!updated) return res.status(404).json({ error: 'Early Access token not found.' });

    // Revoke active sessions immediately if disabled, expired, or rotated
    const expiredNow = nextExpiresAt && nextExpiresAt.getTime() <= Date.now();
    if (nextActive === false || expiredNow || Boolean(secretPatch)) {
      const revokedIds = await revokeEarlyAccessSessionsByTokenId(id);
      for (const sid of revokedIds) {
        revokeEarlyAccessTokenInMemory(sid);
      }
    }

    await logActivity(
      'update',
      'early_access_token',
      `${updated.testerName} (${updated.active ? 'active' : 'revoked'})`,
      req.adminMemberName || req.adminActor
    );
    res.json({ token: updated, ...(nextCustomToken ? { plainToken: nextCustomToken } : {}) });
  } catch (error) {
    sendApiError(res, `${req.method} /api/admin/early-access/tokens/:id`, error, 'Failed to update Early Access token.');
  }
}

app.put('/api/admin/early-access/tokens/:id', requireHeadAdminAuth, handleUpdateEarlyAccessToken);
app.patch('/api/admin/early-access/tokens/:id', requireHeadAdminAuth, handleUpdateEarlyAccessToken);

// Head Admin Exclusive (Rayen ONLY): Permanently delete an Early Access token
app.delete('/api/admin/early-access/tokens/:id', requireHeadAdminAuth, async (req: AdminRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid Early Access token ID.' });
  try {
    const revokedIds = await revokeEarlyAccessSessionsByTokenId(id);
    for (const sid of revokedIds) {
      revokeEarlyAccessTokenInMemory(sid);
    }
    const deleted = await deleteEarlyAccessTokenRecord(id);
    if (!deleted) return res.status(404).json({ error: 'Early Access token not found.' });

    await logActivity(
      'delete',
      'early_access_token',
      `Deleted Early Access token for ${deleted.testerName}`,
      req.adminMemberName || req.adminActor
    );
    res.json({ ok: true, id: deleted.id, revokedSessions: revokedIds.length });
  } catch (error) {
    sendApiError(res, 'DELETE /api/admin/early-access/tokens/:id', error, 'Failed to delete Early Access token.');
  }
});

// Head Admin Exclusive (Rayen ONLY): List & revoke active Early Access tester sessions
app.get('/api/admin/early-access/sessions', requireHeadAdminAuth, async (_req, res) => {
  try {
    const sessions = await listActiveEarlyAccessSessions();
    res.json({ sessions });
  } catch (error) {
    sendApiError(res, 'GET /api/admin/early-access/sessions', error, 'Failed to load Early Access sessions.');
  }
});

app.delete('/api/admin/early-access/sessions/:sessionId', requireHeadAdminAuth, async (req: AdminRequest, res) => {
  const sessionId = String(req.params.sessionId || '').trim();
  if (!sessionId || sessionId.length < 16 || sessionId.length > 128) {
    return res.status(400).json({ error: 'Invalid session ID.' });
  }
  try {
    revokeEarlyAccessTokenInMemory(sessionId);
    const revoked = await revokeEarlyAccessSession(sessionId);
    if (!revoked) {
      return res.status(404).json({ error: 'Early Access session not found or already ended.' });
    }
    await logActivity(
      'revoke',
      'early_access_session',
      `Ended Early Access session for ${revoked.testerName}`,
      req.adminMemberName || req.adminActor
    );
    res.json({ ok: true, sessionId: revoked.sessionId });
  } catch (error) {
    sendApiError(res, 'DELETE /api/admin/early-access/sessions/:sessionId', error, 'Failed to end Early Access session.');
  }
});

// ============================================================================
// PROTECTED ADMIN CMS ROUTES (100% PostgreSQL-Backed — Zero JSON File Fallback)
// ============================================================================

app.get('/api/admin/overview', requireAdminAuth, async (_req, res) => {
  try {
    const data = await getAdminOverview();
    res.json(data);
  } catch (error) {
    sendApiError(res, 'GET /api/admin/overview', error, 'Failed to load dashboard overview.');
  }
});

app.get('/api/admin/content', requireAdminAuth, async (_req, res) => {
  try {
    const data = await getAllAdminContent();
    res.json(data);
  } catch (error) {
    sendApiError(res, 'GET /api/admin/content', error, 'Failed to load CMS content.');
  }
});

function normalizeLanguage(raw: unknown): 'en' | 'ar' | 'fr' {
  const val = String(raw || 'en').trim().toLowerCase();
  if (val === 'ar' || val === 'fr') return val;
  return 'en';
}

function sanitizeTranslationsJson(raw: unknown): string {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return '{}';
    const out: Record<string, any> = {};
    for (const lang of ['ar', 'fr'] as const) {
      const bucket = (parsed as Record<string, any>)[lang];
      if (bucket && typeof bucket === 'object' && !Array.isArray(bucket)) {
        out[lang] = bucket;
      }
    }
    const serialized = JSON.stringify(out);
    return serialized.length <= 60000 ? serialized : '{}';
  } catch {
    return '{}';
  }
}

// Website Settings & Appearance (PUT & PATCH — preserves unspecified fields safely)
async function handleSaveSettings(req: AdminRequest, res: Response) {
  try {
    const body = req.body || {};
    const hexOr = (val: unknown, fallback: string) =>
      typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim()) ? val.trim().toUpperCase() : fallback;
    const normalizeMode = (val: unknown, fallback: string) =>
      val === 'launch' || val === 'maintenance' || val === 'live' ? val : fallback;
    const sanitizeVisiblePages = (val: unknown, fallback: string) => {
      if (val === undefined) return fallback;
      try {
        const parsed = typeof val === 'string' ? JSON.parse(val) : val;
        if (parsed && typeof parsed === 'object') {
          return JSON.stringify({
            gaming: (parsed as Record<string, unknown>).gaming !== false,
            aiPrompts: (parsed as Record<string, unknown>).aiPrompts !== false,
            projects: (parsed as Record<string, unknown>).projects !== false,
            news: (parsed as Record<string, unknown>).news !== false,
          });
        }
      } catch {
        // fall through to fallback
      }
      return fallback;
    };

    const saved = await runQuery('saveSiteSettings', async () => {
      const rows = await db.select().from(siteSettings).limit(1);
      const existing = rows[0];

      const payload = {
        siteTitle:
          body.siteTitle !== undefined
            ? String(body.siteTitle || 'RENZU').trim().slice(0, 100) || 'RENZU'
            : existing?.siteTitle || 'RENZU',
        siteTagline:
          body.siteTagline !== undefined
            ? String(body.siteTagline || '').slice(0, 200)
            : existing?.siteTagline || 'Gaming. Creativity. Technology.',
        siteDescription:
          body.siteDescription !== undefined
            ? String(body.siteDescription || '').slice(0, 500)
            : existing?.siteDescription || '',
        logoText:
          body.logoText !== undefined
            ? String(body.logoText || 'RENZU').trim().slice(0, 40) || 'RENZU'
            : existing?.logoText || 'RENZU',
        logoUrl:
          body.logoUrl !== undefined ? sanitizeSafeUrl(body.logoUrl) : existing?.logoUrl || '',
        faviconUrl:
          body.faviconUrl !== undefined ? sanitizeSafeUrl(body.faviconUrl) : existing?.faviconUrl || '',
        primaryColor:
          body.primaryColor !== undefined
            ? hexOr(body.primaryColor, existing?.primaryColor || '#FF2020')
            : existing?.primaryColor || '#FF2020',
        secondaryColor:
          body.secondaryColor !== undefined
            ? hexOr(body.secondaryColor, existing?.secondaryColor || '#8B0000')
            : existing?.secondaryColor || '#8B0000',
        backgroundColor:
          body.backgroundColor !== undefined
            ? hexOr(body.backgroundColor, existing?.backgroundColor || '#050505')
            : existing?.backgroundColor || '#050505',
        surfaceColor:
          body.surfaceColor !== undefined
            ? hexOr(body.surfaceColor, existing?.surfaceColor || '#0B0B0D')
            : existing?.surfaceColor || '#0B0B0D',
        textColor:
          body.textColor !== undefined
            ? hexOr(body.textColor, existing?.textColor || '#FFFFFF')
            : existing?.textColor || '#FFFFFF',
        visiblePagesJson: sanitizeVisiblePages(
          body.visiblePagesJson ?? body.visiblePages,
          existing?.visiblePagesJson || '{"gaming":true,"aiPrompts":true,"projects":true,"news":true}'
        ),
        siteMode:
          body.siteMode !== undefined
            ? normalizeMode(body.siteMode, existing?.siteMode || 'live')
            : existing?.siteMode || 'live',
        footerText:
          body.footerText !== undefined
            ? String(body.footerText || '© 2026 RENZU. All Rights Reserved.').slice(0, 200)
            : existing?.footerText || '© 2026 RENZU. All Rights Reserved.',
        contactEmail:
          body.contactEmail !== undefined
            ? String(body.contactEmail || '').slice(0, 150)
            : existing?.contactEmail || 'contact@renzu.example',
        contactUrl:
          body.contactUrl !== undefined ? sanitizeSafeUrl(body.contactUrl) : existing?.contactUrl || '',
        seoTitle:
          body.seoTitle !== undefined
            ? String(body.seoTitle || 'RENZU — Gaming, Creativity & Technology').trim().slice(0, 120) ||
              'RENZU — Gaming, Creativity & Technology'
            : existing?.seoTitle || 'RENZU — Gaming, Creativity & Technology',
        seoKeywords:
          body.seoKeywords !== undefined
            ? String(body.seoKeywords || '').slice(0, 500)
            : existing?.seoKeywords || '',
        seoOgImageUrl:
          body.seoOgImageUrl !== undefined
            ? sanitizeSafeUrl(body.seoOgImageUrl)
            : existing?.seoOgImageUrl || '',
        seoCanonicalUrl:
          body.seoCanonicalUrl !== undefined
            ? sanitizeSafeUrl(body.seoCanonicalUrl)
            : existing?.seoCanonicalUrl || '',
        seoTwitterHandle:
          body.seoTwitterHandle !== undefined
            ? String(body.seoTwitterHandle || '')
                .trim()
                .replace(/[^@a-zA-Z0-9_]/g, '')
                .slice(0, 32)
            : existing?.seoTwitterHandle || '',
        seoRobots:
          body.seoRobots !== undefined
            ? ['index, follow', 'noindex, nofollow', 'index, nofollow', 'noindex, follow'].includes(
                String(body.seoRobots || '').trim().toLowerCase()
              )
              ? String(body.seoRobots).trim().toLowerCase()
              : existing?.seoRobots || 'index, follow'
            : existing?.seoRobots || 'index, follow',
        privacyPolicy:
          body.privacyPolicy !== undefined
            ? String(body.privacyPolicy || '').slice(0, 8000)
            : existing?.privacyPolicy || '',
        termsOfService:
          body.termsOfService !== undefined
            ? String(body.termsOfService || '').slice(0, 8000)
            : existing?.termsOfService || '',
        defaultLanguage:
          body.defaultLanguage !== undefined
            ? normalizeLanguage(body.defaultLanguage)
            : normalizeLanguage(existing?.defaultLanguage),
        downloadButtonText:
          body.downloadButtonText !== undefined
            ? String(body.downloadButtonText || 'DOWNLOAD NOW').trim().slice(0, 48) || 'DOWNLOAD NOW'
            : existing?.downloadButtonText || 'DOWNLOAD NOW',
        translationsJson:
          body.translationsJson !== undefined
            ? sanitizeTranslationsJson(body.translationsJson)
            : existing?.translationsJson || '{}',
        updatedAt: new Date(),
      };

      const result = existing
        ? await db.update(siteSettings).set(payload).where(eq(siteSettings.id, existing.id)).returning()
        : await db.insert(siteSettings).values(payload).returning();
      return result[0];
    });

    await logActivity('update', 'settings', 'Platform appearance / website settings updated', req.adminActor);
    res.json(saved);
  } catch (error) {
    sendApiError(res, `${req.method} /api/admin/settings`, error, 'Failed to save website settings to PostgreSQL.');
  }
}

app.put('/api/admin/settings', requireAdminAuth, handleSaveSettings);
app.patch('/api/admin/settings', requireAdminAuth, handleSaveSettings);

// Homepage Sections (Transactional Upsert — PUT & PATCH)
async function handleSaveHomepage(req: AdminRequest, res: Response) {
  try {
    const sections = Array.isArray(req.body?.sections) ? req.body.sections : null;
    if (!sections || sections.length === 0) {
      return res.status(400).json({ error: 'At least one homepage section is required.' });
    }

    const updated = await runQuery('saveHomepageSections', async () => {
      return db.transaction(async (tx) => {
        for (let i = 0; i < sections.length; i++) {
          const s = sections[i];
          if (!s || typeof s.sectionKey !== 'string' || !s.sectionKey.trim()) continue;
          const sectionKey = s.sectionKey.trim().slice(0, 64);
          let configStr = '{}';
          if (typeof s.configJson === 'string') {
            try {
              // Normalize & validate JSON config
              configStr = JSON.stringify(JSON.parse(s.configJson));
            } catch {
              configStr = '{}';
            }
          } else if (s.config && typeof s.config === 'object') {
            configStr = JSON.stringify(s.config);
          }

          const values = {
            sectionKey,
            title: String(s.title || '').slice(0, 240),
            subtitle: String(s.subtitle || '').slice(0, 400),
            description: String(s.description || '').slice(0, 1200),
            visible: Boolean(s.visible),
            sortOrder: Number.isFinite(Number(s.sortOrder)) ? Number(s.sortOrder) : i,
            configJson: configStr,
            translationsJson: sanitizeTranslationsJson(s.translationsJson),
            updatedAt: new Date(),
          };

          await tx
            .insert(homepageSections)
            .values(values)
            .onConflictDoUpdate({
              target: homepageSections.sectionKey,
              set: {
                title: values.title,
                subtitle: values.subtitle,
                description: values.description,
                visible: values.visible,
                sortOrder: values.sortOrder,
                configJson: values.configJson,
                translationsJson: values.translationsJson,
                updatedAt: values.updatedAt,
              },
            });
        }
        return tx.select().from(homepageSections).orderBy(asc(homepageSections.sortOrder));
      });
    });

    await logActivity('update', 'homepage', 'Homepage sections published', req.adminActor);
    res.json({ sections: updated });
  } catch (error) {
    sendApiError(res, `${req.method} /api/admin/homepage`, error, 'Failed to save homepage sections to PostgreSQL.');
  }
}

app.put('/api/admin/homepage', requireAdminAuth, handleSaveHomepage);
app.patch('/api/admin/homepage', requireAdminAuth, handleSaveHomepage);

// News CRUD (POST, PUT, PATCH, DELETE)
app.post('/api/admin/news', requireAdminAuth, async (req: AdminRequest, res) => {
  try {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    if (!title) return res.status(400).json({ error: 'Article title is required.' });
    const content = String(b.content || '').trim() || String(b.excerpt || '').trim();
    if (!content) return res.status(400).json({ error: 'Article content is required.' });

    const inserted = await runQuery('createNewsArticle', async () => {
      const slug = await resolveUniqueSlug('news', slugify(String(b.slug || title)));
      const rows = await db
        .insert(newsArticles)
        .values({
          title,
          slug,
          excerpt: String(b.excerpt || '').trim() || content.slice(0, 180),
          content,
          coverImage: sanitizeSafeUrl(b.coverImage),
          category: String(b.category || 'Gaming News').trim() || 'Gaming News',
          tags: String(b.tags || ''),
          author: String(b.author || 'RENZU Editorial').trim() || 'RENZU Editorial',
          status: normalizeStatus(b.status),
          featured: Boolean(b.featured),
          isSample: false,
          readingTimeMinutes: estimateReadingTime(content),
          translationsJson: sanitizeTranslationsJson(b.translationsJson),
          publishedAt: parseOptionalDate(b.publishedAt),
        })
        .returning();
      return rows[0];
    });

    await logActivity('create', 'news', title, req.adminActor);
    res.status(201).json(inserted);
  } catch (error) {
    sendApiError(res, 'POST /api/admin/news', error, 'Failed to create news article in PostgreSQL.');
  }
});

async function handleUpdateNews(req: AdminRequest, res: Response) {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid article ID.' });
  try {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    if (!title) return res.status(400).json({ error: 'Article title is required.' });
    const content = String(b.content || '').trim();

    const updated = await runQuery('updateNewsArticle', async () => {
      const slug = await resolveUniqueSlug('news', slugify(String(b.slug || title)), id);
      const rows = await db
        .update(newsArticles)
        .set({
          title,
          slug,
          excerpt: String(b.excerpt || '').trim() || content.slice(0, 180),
          content,
          coverImage: sanitizeSafeUrl(b.coverImage),
          category: String(b.category || 'Gaming News').trim() || 'Gaming News',
          tags: String(b.tags || ''),
          author: String(b.author || 'RENZU Editorial').trim() || 'RENZU Editorial',
          status: normalizeStatus(b.status),
          featured: Boolean(b.featured),
          isSample: Boolean(b.isSample),
          readingTimeMinutes: estimateReadingTime(content),
          ...(b.translationsJson !== undefined
            ? { translationsJson: sanitizeTranslationsJson(b.translationsJson) }
            : {}),
          publishedAt: parseOptionalDate(b.publishedAt),
          updatedAt: new Date(),
        })
        .where(eq(newsArticles.id, id))
        .returning();
      return rows[0] ?? null;
    });

    if (!updated) return res.status(404).json({ error: 'Article not found.' });
    await logActivity('update', 'news', title, req.adminActor);
    res.json(updated);
  } catch (error) {
    sendApiError(res, `${req.method} /api/admin/news/:id`, error, 'Failed to update news article in PostgreSQL.');
  }
}

app.put('/api/admin/news/:id', requireAdminAuth, handleUpdateNews);
app.patch('/api/admin/news/:id', requireAdminAuth, handleUpdateNews);

app.delete('/api/admin/news/:id', requireAdminAuth, async (req: AdminRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid article ID.' });
  try {
    const deleted = await runQuery('deleteNewsArticle', async () => {
      const rows = await db.delete(newsArticles).where(eq(newsArticles.id, id)).returning();
      return rows[0] ?? null;
    });
    if (!deleted) return res.status(404).json({ error: 'Article not found.' });
    await logActivity('delete', 'news', deleted.title, req.adminActor);
    res.json({ ok: true, id: deleted.id });
  } catch (error) {
    sendApiError(res, 'DELETE /api/admin/news/:id', error, 'Failed to delete news article from PostgreSQL.');
  }
});

// Gaming CRUD (POST, PUT, PATCH, DELETE)
app.post('/api/admin/gaming', requireAdminAuth, async (req: AdminRequest, res) => {
  try {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    if (!title) return res.status(400).json({ error: 'Gaming post title is required.' });
    const content = String(b.content || '').trim() || String(b.description || '').trim();
    if (!content) return res.status(400).json({ error: 'Gaming post content is required.' });
    const mediaFileId = b.mediaFileId ? parseIntId(String(b.mediaFileId)) : null;

    const inserted = await runQuery('createGamingArticle', async () => {
      const slug = await resolveUniqueSlug('gaming', slugify(String(b.slug || title)));
      const rows = await db
        .insert(gamingArticles)
        .values({
          title,
          slug,
          description: String(b.description || '').trim() || content.slice(0, 180),
          content,
          coverImage: sanitizeSafeUrl(b.coverImage),
          galleryJson: sanitizeUrlArrayJson(b.galleryJson),
          category: String(b.category || 'Gaming News').trim() || 'Gaming News',
          tags: String(b.tags || ''),
          author: String(b.author || 'RENZU Gaming Desk').trim() || 'RENZU Gaming Desk',
          externalUrl: sanitizeSafeUrl(b.externalUrl),
          downloadUrl: mediaFileId ? `/api/media/${mediaFileId}/download` : sanitizeSafeUrl(b.downloadUrl),
          mediaFileId,
          downloadButtonText: String(b.downloadButtonText || '').trim().slice(0, 48),
          ctaLabel: String(b.ctaLabel || 'VISIT OFFICIAL WEBSITE').slice(0, 40),
          secondaryCtaLabel: String(b.secondaryCtaLabel || '').slice(0, 40),
          secondaryCtaUrl: sanitizeSafeUrl(b.secondaryCtaUrl),
          customCreatorsJson: sanitizeCustomCreatorsJson(b.customCreatorsJson ?? b.customCreators),
          status: normalizeStatus(b.status),
          featured: Boolean(b.featured),
          isSample: false,
          readingTimeMinutes: estimateReadingTime(content),
          translationsJson: sanitizeTranslationsJson(b.translationsJson),
          publishedAt: parseOptionalDate(b.publishedAt),
        })
        .returning();
      return rows[0];
    });

    await logActivity('create', 'gaming', title, req.adminActor);
    res.status(201).json(inserted);
  } catch (error) {
    sendApiError(res, 'POST /api/admin/gaming', error, 'Failed to create gaming article in PostgreSQL.');
  }
});

async function handleUpdateGaming(req: AdminRequest, res: Response) {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid gaming post ID.' });
  try {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    if (!title) return res.status(400).json({ error: 'Gaming post title is required.' });
    const content = String(b.content || '').trim();
    const mediaFileId = b.mediaFileId ? parseIntId(String(b.mediaFileId)) : null;

    const updated = await runQuery('updateGamingArticle', async () => {
      const slug = await resolveUniqueSlug('gaming', slugify(String(b.slug || title)), id);
      const rows = await db
        .update(gamingArticles)
        .set({
          title,
          slug,
          description: String(b.description || '').trim(),
          content,
          coverImage: sanitizeSafeUrl(b.coverImage),
          galleryJson: sanitizeUrlArrayJson(b.galleryJson),
          category: String(b.category || 'Gaming News').trim() || 'Gaming News',
          tags: String(b.tags || ''),
          author: String(b.author || 'RENZU Gaming Desk').trim() || 'RENZU Gaming Desk',
          externalUrl: sanitizeSafeUrl(b.externalUrl),
          downloadUrl: mediaFileId ? `/api/media/${mediaFileId}/download` : sanitizeSafeUrl(b.downloadUrl),
          mediaFileId,
          downloadButtonText: String(b.downloadButtonText || '').trim().slice(0, 48),
          ctaLabel: String(b.ctaLabel || 'VISIT OFFICIAL WEBSITE').slice(0, 40),
          secondaryCtaLabel: String(b.secondaryCtaLabel || '').slice(0, 40),
          secondaryCtaUrl: sanitizeSafeUrl(b.secondaryCtaUrl),
          ...(b.customCreatorsJson !== undefined || b.customCreators !== undefined
            ? { customCreatorsJson: sanitizeCustomCreatorsJson(b.customCreatorsJson ?? b.customCreators) }
            : {}),
          status: normalizeStatus(b.status),
          featured: Boolean(b.featured),
          isSample: Boolean(b.isSample),
          readingTimeMinutes: estimateReadingTime(content),
          ...(b.translationsJson !== undefined
            ? { translationsJson: sanitizeTranslationsJson(b.translationsJson) }
            : {}),
          ...(b.publishedAt ? { publishedAt: parseOptionalDate(b.publishedAt) } : {}),
          updatedAt: new Date(),
        })
        .where(eq(gamingArticles.id, id))
        .returning();
      return rows[0] ?? null;
    });

    if (!updated) return res.status(404).json({ error: 'Gaming article not found.' });
    await logActivity('update', 'gaming', title, req.adminActor);
    res.json(updated);
  } catch (error) {
    sendApiError(res, `${req.method} /api/admin/gaming/:id`, error, 'Failed to update gaming article in PostgreSQL.');
  }
}

app.put('/api/admin/gaming/:id', requireAdminAuth, handleUpdateGaming);
app.patch('/api/admin/gaming/:id', requireAdminAuth, handleUpdateGaming);

app.delete('/api/admin/gaming/:id', requireAdminAuth, async (req: AdminRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid gaming post ID.' });
  try {
    const deleted = await runQuery('deleteGamingArticle', async () => {
      const rows = await db.delete(gamingArticles).where(eq(gamingArticles.id, id)).returning();
      return rows[0] ?? null;
    });
    if (!deleted) return res.status(404).json({ error: 'Gaming article not found.' });
    await logActivity('delete', 'gaming', deleted.title, req.adminActor);
    res.json({ ok: true, id: deleted.id });
  } catch (error) {
    sendApiError(res, 'DELETE /api/admin/gaming/:id', error, 'Failed to delete gaming article from PostgreSQL.');
  }
});

// AI Prompts CRUD (POST, PUT, PATCH, DELETE)
app.post('/api/admin/prompts', requireAdminAuth, async (req: AdminRequest, res) => {
  try {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    const promptText = String(b.promptText || '').trim();
    if (!title || !promptText) {
      return res.status(400).json({ error: 'Prompt title and prompt text are required.' });
    }

    const inserted = await runQuery('createAiPrompt', async () => {
      const slug = await resolveUniqueSlug('prompts', slugify(String(b.slug || title)));
      const rows = await db
        .insert(aiPrompts)
        .values({
          title,
          slug,
          description: String(b.description || '').trim(),
          previewImage: sanitizeSafeUrl(b.previewImage),
          promptText,
          negativePrompt: String(b.negativePrompt || '').trim(),
          recommendedSettings: String(b.recommendedSettings || '').trim(),
          referenceImagesJson: sanitizeUrlArrayJson(b.referenceImagesJson),
          category: String(b.category || 'AI Photography').trim() || 'AI Photography',
          modelBadge: String(b.modelBadge || 'GEMINI').toUpperCase().slice(0, 32),
          aiToolsJson: sanitizeAiToolsJson(b.aiToolsJson ?? b.aiTools),
          aiToolUrl: sanitizeSafeUrl(b.aiToolUrl),
          tags: String(b.tags || ''),
          status: normalizeStatus(b.status),
          featured: Boolean(b.featured),
          isSample: false,
          translationsJson: sanitizeTranslationsJson(b.translationsJson),
          publishedAt: parseOptionalDate(b.publishedAt),
        })
        .returning();
      return rows[0];
    });

    await logActivity('create', 'prompt', title, req.adminActor);
    res.status(201).json(inserted);
  } catch (error) {
    sendApiError(res, 'POST /api/admin/prompts', error, 'Failed to create AI prompt in PostgreSQL.');
  }
});

async function handleUpdatePrompt(req: AdminRequest, res: Response) {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid prompt ID.' });
  try {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    const promptText = String(b.promptText || '').trim();
    if (!title || !promptText) {
      return res.status(400).json({ error: 'Prompt title and prompt text are required.' });
    }

    const updated = await runQuery('updateAiPrompt', async () => {
      const slug = await resolveUniqueSlug('prompts', slugify(String(b.slug || title)), id);
      const rows = await db
        .update(aiPrompts)
        .set({
          title,
          slug,
          description: String(b.description || '').trim(),
          previewImage: sanitizeSafeUrl(b.previewImage),
          promptText,
          negativePrompt: String(b.negativePrompt || '').trim(),
          recommendedSettings: String(b.recommendedSettings || '').trim(),
          referenceImagesJson: sanitizeUrlArrayJson(b.referenceImagesJson),
          category: String(b.category || 'AI Photography').trim() || 'AI Photography',
          modelBadge: String(b.modelBadge || 'GEMINI').toUpperCase().slice(0, 32),
          ...(b.aiToolsJson !== undefined || b.aiTools !== undefined
            ? { aiToolsJson: sanitizeAiToolsJson(b.aiToolsJson ?? b.aiTools) }
            : {}),
          aiToolUrl: sanitizeSafeUrl(b.aiToolUrl),
          tags: String(b.tags || ''),
          status: normalizeStatus(b.status),
          featured: Boolean(b.featured),
          isSample: Boolean(b.isSample),
          ...(b.translationsJson !== undefined
            ? { translationsJson: sanitizeTranslationsJson(b.translationsJson) }
            : {}),
          ...(b.publishedAt ? { publishedAt: parseOptionalDate(b.publishedAt) } : {}),
          updatedAt: new Date(),
        })
        .where(eq(aiPrompts.id, id))
        .returning();
      return rows[0] ?? null;
    });

    if (!updated) return res.status(404).json({ error: 'Prompt not found.' });
    await logActivity('update', 'prompt', title, req.adminActor);
    res.json(updated);
  } catch (error) {
    sendApiError(res, `${req.method} /api/admin/prompts/:id`, error, 'Failed to update AI prompt in PostgreSQL.');
  }
}

app.put('/api/admin/prompts/:id', requireAdminAuth, handleUpdatePrompt);
app.patch('/api/admin/prompts/:id', requireAdminAuth, handleUpdatePrompt);

app.delete('/api/admin/prompts/:id', requireAdminAuth, async (req: AdminRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid prompt ID.' });
  try {
    const deleted = await runQuery('deleteAiPrompt', async () => {
      const rows = await db.delete(aiPrompts).where(eq(aiPrompts.id, id)).returning();
      return rows[0] ?? null;
    });
    if (!deleted) return res.status(404).json({ error: 'Prompt not found.' });
    await logActivity('delete', 'prompt', deleted.title, req.adminActor);
    res.json({ ok: true, id: deleted.id });
  } catch (error) {
    sendApiError(res, 'DELETE /api/admin/prompts/:id', error, 'Failed to delete AI prompt from PostgreSQL.');
  }
});

// Manually Manageable AI Tools CRUD (Icons stored on Cloudflare R2)
app.get('/api/admin/ai-tools', requireAdminAuth, async (_req, res) => {
  try {
    const tools = await listAiTools();
    res.json({ aiTools: tools });
  } catch (error) {
    sendApiError(res, 'GET /api/admin/ai-tools', error, 'Failed to load AI tools from PostgreSQL.');
  }
});

app.post('/api/admin/ai-tools', requireAdminAuth, async (req: AdminRequest, res) => {
  try {
    const b = req.body || {};
    const name = String(b.name || '').trim().slice(0, 64);
    if (!name) return res.status(400).json({ error: 'AI tool name is required.' });

    const baseSlug = slugify(String(b.slug || name)).slice(0, 44);
    const existing = await listAiTools();
    const existingSlugs = new Set(existing.map((t) => t.slug.toLowerCase()));
    let slug = baseSlug;
    let suffix = 2;
    while (existingSlugs.has(slug)) {
      slug = `${baseSlug.slice(0, 40)}-${suffix}`;
      suffix++;
    }

    const iconUrl = sanitizeSafeUrl(b.iconUrl);
    const accentColor =
      typeof b.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.accentColor.trim())
        ? b.accentColor.trim().toUpperCase()
        : '#FF2020';

    const inserted = await createAiTool({
      slug,
      name,
      iconUrl,
      accentColor,
      sortOrder: Number.isFinite(Number(b.sortOrder)) ? Number(b.sortOrder) : existing.length,
    });
    await logActivity('create', 'ai_tool', name, req.adminActor);
    res.status(201).json(inserted);
  } catch (error) {
    sendApiError(res, 'POST /api/admin/ai-tools', error, 'Failed to add AI tool to PostgreSQL.');
  }
});

async function handleUpdateAiTool(req: AdminRequest, res: Response) {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid AI tool ID.' });
  try {
    const b = req.body || {};
    const name = b.name !== undefined ? String(b.name || '').trim().slice(0, 64) : undefined;
    if (name !== undefined && !name) {
      return res.status(400).json({ error: 'AI tool name cannot be empty.' });
    }
    const iconUrl = b.iconUrl !== undefined ? sanitizeSafeUrl(b.iconUrl) : undefined;
    const accentColor =
      typeof b.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.accentColor.trim())
        ? b.accentColor.trim().toUpperCase()
        : undefined;

    const updated = await updateAiTool(id, {
      ...(name !== undefined ? { name } : {}),
      ...(iconUrl !== undefined ? { iconUrl } : {}),
      ...(accentColor !== undefined ? { accentColor } : {}),
      ...(Number.isFinite(Number(b.sortOrder)) ? { sortOrder: Number(b.sortOrder) } : {}),
    });
    if (!updated) return res.status(404).json({ error: 'AI tool not found.' });
    await logActivity('update', 'ai_tool', updated.name, req.adminActor);
    res.json(updated);
  } catch (error) {
    sendApiError(res, `${req.method} /api/admin/ai-tools/:id`, error, 'Failed to update AI tool.');
  }
}

app.put('/api/admin/ai-tools/:id', requireAdminAuth, handleUpdateAiTool);
app.patch('/api/admin/ai-tools/:id', requireAdminAuth, handleUpdateAiTool);

app.delete('/api/admin/ai-tools/:id', requireAdminAuth, async (req: AdminRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid AI tool ID.' });
  try {
    const deleted = await deleteAiTool(id);
    if (!deleted) return res.status(404).json({ error: 'AI tool not found.' });
    await logActivity('delete', 'ai_tool', deleted.name, req.adminActor);
    res.json({ ok: true, id: deleted.id, slug: deleted.slug });
  } catch (error) {
    sendApiError(res, 'DELETE /api/admin/ai-tools/:id', error, 'Failed to delete AI tool from PostgreSQL.');
  }
});

// Projects CRUD (POST, PUT, PATCH, DELETE)
app.post('/api/admin/projects', requireAdminAuth, async (req: AdminRequest, res) => {
  try {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Project name is required.' });
    const mediaFileId = b.mediaFileId ? parseIntId(String(b.mediaFileId)) : null;
    const creatorId = b.creatorId ? parseIntId(String(b.creatorId)) : null;

    const inserted = await runQuery('createProject', async () => {
      const slug = await resolveUniqueSlug('projects', slugify(String(b.slug || name)));
      const rows = await db
        .insert(projects)
        .values({
          name,
          slug,
          shortDescription: String(b.shortDescription || '').trim(),
          fullDescription: String(b.fullDescription || '').trim(),
          iconUrl: sanitizeSafeUrl(b.iconUrl),
          previewImage: sanitizeSafeUrl(b.previewImage),
          screenshotsJson: sanitizeUrlArrayJson(b.screenshotsJson),
          category: String(b.category || 'Web Applications').trim() || 'Web Applications',
          version: String(b.version || '1.0.0').slice(0, 32),
          platformBadge: String(b.platformBadge || 'WEB').toUpperCase().slice(0, 32),
          supportedPlatforms: String(b.supportedPlatforms || 'Web'),
          fileSize: String(b.fileSize || 'N/A').slice(0, 40),
          featuresJson: sanitizeJsonStringArray(b.featuresJson),
          changelog: String(b.changelog || ''),
          systemRequirements: String(b.systemRequirements || ''),
          downloadUrl: mediaFileId ? `/api/media/${mediaFileId}/download` : sanitizeSafeUrl(b.downloadUrl),
          mediaFileId,
          downloadButtonText: String(b.downloadButtonText || '').trim().slice(0, 48),
          githubUrl: sanitizeSafeUrl(b.githubUrl),
          showGithub: b.showGithub !== false,
          verified: b.verified !== false,
          creatorId,
          customCreatorsJson: sanitizeCustomCreatorsJson(b.customCreatorsJson ?? b.customCreators),
          websiteUrl: sanitizeSafeUrl(b.websiteUrl),
          docsUrl: sanitizeSafeUrl(b.docsUrl),
          status: normalizeStatus(b.status),
          featured: Boolean(b.featured),
          isSample: false,
          translationsJson: sanitizeTranslationsJson(b.translationsJson),
          releaseDate: parseOptionalDate(b.releaseDate),
        })
        .returning();
      return rows[0];
    });

    await logActivity('create', 'project', name, req.adminActor);
    res.status(201).json(inserted);
  } catch (error) {
    sendApiError(res, 'POST /api/admin/projects', error, 'Failed to create project in PostgreSQL.');
  }
});

async function handleUpdateProject(req: AdminRequest, res: Response) {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid project ID.' });
  try {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Project name is required.' });
    const mediaFileId = b.mediaFileId ? parseIntId(String(b.mediaFileId)) : null;
    const creatorId = b.creatorId ? parseIntId(String(b.creatorId)) : null;

    const updated = await runQuery('updateProject', async () => {
      const slug = await resolveUniqueSlug('projects', slugify(String(b.slug || name)), id);
      const rows = await db
        .update(projects)
        .set({
          name,
          slug,
          shortDescription: String(b.shortDescription || '').trim(),
          fullDescription: String(b.fullDescription || '').trim(),
          iconUrl: sanitizeSafeUrl(b.iconUrl),
          previewImage: sanitizeSafeUrl(b.previewImage),
          screenshotsJson: sanitizeUrlArrayJson(b.screenshotsJson),
          category: String(b.category || 'Web Applications').trim() || 'Web Applications',
          version: String(b.version || '1.0.0').slice(0, 32),
          platformBadge: String(b.platformBadge || 'WEB').toUpperCase().slice(0, 32),
          supportedPlatforms: String(b.supportedPlatforms || 'Web'),
          fileSize: String(b.fileSize || 'N/A').slice(0, 40),
          featuresJson: sanitizeJsonStringArray(b.featuresJson),
          changelog: String(b.changelog || ''),
          systemRequirements: String(b.systemRequirements || ''),
          downloadUrl: mediaFileId ? `/api/media/${mediaFileId}/download` : sanitizeSafeUrl(b.downloadUrl),
          mediaFileId,
          downloadButtonText: String(b.downloadButtonText || '').trim().slice(0, 48),
          githubUrl: sanitizeSafeUrl(b.githubUrl),
          showGithub: b.showGithub !== false,
          verified: b.verified !== false,
          creatorId,
          ...(b.customCreatorsJson !== undefined || b.customCreators !== undefined
            ? { customCreatorsJson: sanitizeCustomCreatorsJson(b.customCreatorsJson ?? b.customCreators) }
            : {}),
          websiteUrl: sanitizeSafeUrl(b.websiteUrl),
          docsUrl: sanitizeSafeUrl(b.docsUrl),
          status: normalizeStatus(b.status),
          featured: Boolean(b.featured),
          isSample: Boolean(b.isSample),
          ...(b.translationsJson !== undefined
            ? { translationsJson: sanitizeTranslationsJson(b.translationsJson) }
            : {}),
          ...(b.releaseDate ? { releaseDate: parseOptionalDate(b.releaseDate) } : {}),
          updatedAt: new Date(),
        })
        .where(eq(projects.id, id))
        .returning();
      return rows[0] ?? null;
    });

    if (!updated) return res.status(404).json({ error: 'Project not found.' });
    await logActivity('update', 'project', name, req.adminActor);
    res.json(updated);
  } catch (error) {
    sendApiError(res, `${req.method} /api/admin/projects/:id`, error, 'Failed to update project in PostgreSQL.');
  }
}

app.put('/api/admin/projects/:id', requireAdminAuth, handleUpdateProject);
app.patch('/api/admin/projects/:id', requireAdminAuth, handleUpdateProject);

app.delete('/api/admin/projects/:id', requireAdminAuth, async (req: AdminRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid project ID.' });
  try {
    const deleted = await runQuery('deleteProject', async () => {
      const rows = await db.delete(projects).where(eq(projects.id, id)).returning();
      return rows[0] ?? null;
    });
    if (!deleted) return res.status(404).json({ error: 'Project not found.' });
    await logActivity('delete', 'project', deleted.name, req.adminActor);
    res.json({ ok: true, id: deleted.id });
  } catch (error) {
    sendApiError(res, 'DELETE /api/admin/projects/:id', error, 'Failed to delete project from PostgreSQL.');
  }
});

// Creators CRUD + Transactional Reorder (POST, PUT, PATCH, DELETE)
app.post('/api/admin/creators', requireAdminAuth, async (req: AdminRequest, res) => {
  try {
    const b = req.body || {};
    const fullName = String(b.fullName || '').trim();
    if (!fullName) return res.status(400).json({ error: 'Creator full name is required.' });
    const socialObj = typeof b.socialLinks === 'object' && b.socialLinks ? b.socialLinks : {};
    const sanitizedSocials: Record<string, string> = {};
    for (const [k, v] of Object.entries(socialObj)) {
      const safe = sanitizeSafeUrl(v);
      if (safe) sanitizedSocials[k] = safe;
    }

    const inserted = await runQuery('createCreator', async () => {
      const rows = await db
        .insert(creators)
        .values({
          fullName,
          roleTitle: String(b.roleTitle || 'Creator').trim(),
          bio: String(b.bio || '').trim(),
          avatarUrl: sanitizeSafeUrl(b.avatarUrl),
          portfolioUrl: sanitizeSafeUrl(b.portfolioUrl),
          socialLinksJson: JSON.stringify(sanitizedSocials),
          sortOrder: Number(b.sortOrder) || 0,
          visible: b.visible !== false,
          verified: b.verified !== false,
          isSample: false,
          translationsJson: sanitizeTranslationsJson(b.translationsJson),
        })
        .returning();
      return rows[0];
    });

    await logActivity('create', 'creator', fullName, req.adminActor);
    res.status(201).json(inserted);
  } catch (error) {
    sendApiError(res, 'POST /api/admin/creators', error, 'Failed to add creator to PostgreSQL.');
  }
});

async function handleUpdateCreator(req: AdminRequest, res: Response) {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid creator ID.' });
  try {
    const b = req.body || {};
    const fullName = String(b.fullName || '').trim();
    if (!fullName) return res.status(400).json({ error: 'Creator full name is required.' });
    const socialObj = typeof b.socialLinks === 'object' && b.socialLinks ? b.socialLinks : {};
    const sanitizedSocials: Record<string, string> = {};
    for (const [k, v] of Object.entries(socialObj)) {
      const safe = sanitizeSafeUrl(v);
      if (safe) sanitizedSocials[k] = safe;
    }

    const updated = await runQuery('updateCreator', async () => {
      const rows = await db
        .update(creators)
        .set({
          fullName,
          roleTitle: String(b.roleTitle || 'Creator').trim(),
          bio: String(b.bio || '').trim(),
          avatarUrl: sanitizeSafeUrl(b.avatarUrl),
          portfolioUrl: sanitizeSafeUrl(b.portfolioUrl),
          socialLinksJson: JSON.stringify(sanitizedSocials),
          sortOrder: Number(b.sortOrder) || 0,
          visible: b.visible !== false,
          verified: b.verified !== false,
          isSample: Boolean(b.isSample),
          ...(b.translationsJson !== undefined
            ? { translationsJson: sanitizeTranslationsJson(b.translationsJson) }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(creators.id, id))
        .returning();
      return rows[0] ?? null;
    });

    if (!updated) return res.status(404).json({ error: 'Creator not found.' });
    await logActivity('update', 'creator', fullName, req.adminActor);
    res.json(updated);
  } catch (error) {
    sendApiError(res, `${req.method} /api/admin/creators/:id`, error, 'Failed to update creator in PostgreSQL.');
  }
}

app.put('/api/admin/creators/:id', requireAdminAuth, handleUpdateCreator);
app.patch('/api/admin/creators/:id', requireAdminAuth, handleUpdateCreator);

app.put('/api/admin/creators-reorder', requireAdminAuth, async (req: AdminRequest, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    if (ids.length === 0) return res.status(400).json({ error: 'Creator order list cannot be empty.' });

    await runQuery('reorderCreators', async () => {
      await db.transaction(async (tx) => {
        for (let i = 0; i < ids.length; i++) {
          const id = parseIntId(String(ids[i]));
          if (id) {
            await tx.update(creators).set({ sortOrder: i, updatedAt: new Date() }).where(eq(creators.id, id));
          }
        }
      });
    });

    await logActivity('update', 'creator', 'Reordered creator roster', req.adminActor);
    res.json({ ok: true });
  } catch (error) {
    sendApiError(res, 'PUT /api/admin/creators-reorder', error, 'Failed to reorder creators in PostgreSQL.');
  }
});

app.delete('/api/admin/creators/:id', requireAdminAuth, async (req: AdminRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid creator ID.' });
  try {
    const deleted = await runQuery('deleteCreator', async () => {
      const rows = await db.delete(creators).where(eq(creators.id, id)).returning();
      return rows[0] ?? null;
    });
    if (!deleted) return res.status(404).json({ error: 'Creator not found.' });
    await logActivity('delete', 'creator', deleted.fullName, req.adminActor);
    res.json({ ok: true, id: deleted.id });
  } catch (error) {
    sendApiError(res, 'DELETE /api/admin/creators/:id', error, 'Failed to remove creator from PostgreSQL.');
  }
});

// Social Media Manager (Transactional Upsert — PUT & PATCH)
async function handleSaveSocialLinks(req: AdminRequest, res: Response) {
  try {
    const links = Array.isArray(req.body?.links) ? req.body.links : null;
    if (!links) return res.status(400).json({ error: 'Social links array is required.' });

    const updated = await runQuery('saveSocialLinks', async () => {
      return db.transaction(async (tx) => {
        for (let i = 0; i < links.length; i++) {
          const l = links[i];
          if (!l || typeof l.platform !== 'string' || !l.platform.trim()) continue;
          const platform = l.platform.trim().toLowerCase().slice(0, 32);
          await tx
            .insert(socialLinks)
            .values({
              platform,
              label: String(l.label || platform).slice(0, 64),
              url: sanitizeSafeUrl(l.url),
              visible: Boolean(l.visible),
              sortOrder: i,
              translationsJson: sanitizeTranslationsJson(l.translationsJson),
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: socialLinks.platform,
              set: {
                label: String(l.label || platform).slice(0, 64),
                url: sanitizeSafeUrl(l.url),
                visible: Boolean(l.visible),
                sortOrder: i,
                ...(l.translationsJson !== undefined
                  ? { translationsJson: sanitizeTranslationsJson(l.translationsJson) }
                  : {}),
                updatedAt: new Date(),
              },
            });
        }
        return tx.select().from(socialLinks).orderBy(asc(socialLinks.sortOrder));
      });
    });

    await logActivity('update', 'social', 'Social media channels updated', req.adminActor);
    res.json({ socialLinks: updated });
  } catch (error) {
    sendApiError(res, `${req.method} /api/admin/social-links`, error, 'Failed to update social links in PostgreSQL.');
  }
}

app.put('/api/admin/social-links', requireAdminAuth, handleSaveSocialLinks);
app.patch('/api/admin/social-links', requireAdminAuth, handleSaveSocialLinks);

// Category Management (News, Gaming, AI Prompts, Projects — POST & DELETE)
function getCategoryTable(type: string) {
  if (type === 'news') return newsCategories;
  if (type === 'gaming') return gamingCategories;
  if (type === 'ai') return aiCategories;
  if (type === 'projects') return projectCategories;
  return null;
}

app.post('/api/admin/categories/:type', requireAdminAuth, async (req: AdminRequest, res) => {
  const type = req.params.type;
  const name = String(req.body?.name || '').trim().slice(0, 64);
  if (!name) return res.status(400).json({ error: 'Category name is required.' });
  const table = getCategoryTable(type);
  if (!table) return res.status(400).json({ error: 'Invalid category type.' });

  try {
    const slug = slugify(name);
    const translationsJson = sanitizeTranslationsJson(req.body?.translationsJson);
    const inserted = await runQuery(`createCategory:${type}`, async () => {
      const rows = await db
        .insert(table)
        .values({ name, slug, sortOrder: 99, translationsJson })
        .returning();
      return rows[0];
    });
    await logActivity('create', `${type}_category`, name, req.adminActor);
    res.status(201).json(inserted);
  } catch (error) {
    sendApiError(res, `POST /api/admin/categories/${type}`, error, 'Failed to add category to PostgreSQL.');
  }
});

app.delete('/api/admin/categories/:type/:id', requireAdminAuth, async (req: AdminRequest, res) => {
  const type = req.params.type;
  const id = parseIntId(req.params.id);
  const table = getCategoryTable(type);
  if (!table) return res.status(400).json({ error: 'Invalid category type.' });
  if (!id) return res.status(400).json({ error: 'Invalid category ID.' });

  try {
    const deleted = await runQuery(`deleteCategory:${type}`, async () => {
      const rows = await db.delete(table).where(eq(table.id, id)).returning();
      return rows[0] ?? null;
    });
    if (!deleted) return res.status(404).json({ error: 'Category not found.' });
    await logActivity('delete', `${type}_category`, deleted.name, req.adminActor);
    res.json({ ok: true, id: deleted.id });
  } catch (error) {
    sendApiError(res, `DELETE /api/admin/categories/${type}/:id`, error, 'Failed to delete category from PostgreSQL.');
  }
});

// Shared helper: import / sync all objects from Cloudflare R2 into PostgreSQL media_files
// and optionally restore empty branding / SEO image slots from matching R2 assets.
async function syncCloudflareR2ToDb(options?: {
  prefix?: string;
  restoreBrandingIfEmpty?: boolean;
  actor?: string;
}): Promise<{
  bucket: string;
  totalInBucket: number;
  importedCount: number;
  updatedCount: number;
  restoredBrandingFields: string[];
}> {
  const listed = await listObjectStorageObjects({ prefix: options?.prefix, maxItems: 500 });
  const existing = await listMediaFilesMetadata();
  const existingByKey = new Map(existing.filter((f) => f.objectKey).map((f) => [f.objectKey, f]));

  let importedCount = 0;
  let updatedCount = 0;

  await runQuery('syncCloudflareR2Media', async () => {
    for (const obj of listed.items) {
      const match = existingByKey.get(obj.objectKey);
      if (!match) {
        const safeName = sanitizeFilename(obj.filename);
        await db.insert(mediaFiles).values({
          filename: `${Date.now()}-${safeName}`,
          originalName: safeName,
          mimeType: obj.mimeType,
          sizeBytes: obj.sizeBytes,
          folder: obj.folder || 'general',
          storageProvider: 's3',
          objectKey: obj.objectKey,
          publicUrl: obj.publicUrl,
          dataBase64: '',
        });
        importedCount++;
      } else if (obj.publicUrl && match.publicUrl !== obj.publicUrl) {
        await db
          .update(mediaFiles)
          .set({ publicUrl: obj.publicUrl })
          .where(eq(mediaFiles.id, match.id));
        updatedCount++;
      }
    }
  });

  const restoredBrandingFields: string[] = [];
  if (options?.restoreBrandingIfEmpty && listed.items.length > 0) {
    const r2Images = listed.items.filter(
      (item) => /^image\//i.test(item.mimeType) && Boolean(sanitizeSafeUrl(item.publicUrl))
    );
    if (r2Images.length > 0) {
      const settingsRows = await db.select().from(siteSettings).limit(1);
      const currentSettings = settingsRows[0];
      if (currentSettings) {
        const patch: Partial<typeof siteSettings.$inferInsert> = {};
        if (!currentSettings.logoUrl) {
          const wordmark =
            r2Images.find((img) => /logo2|wordmark|header-logo/i.test(img.filename)) ||
            r2Images.find((img) => /logo/i.test(img.filename) || img.folder === 'branding');
          if (wordmark?.publicUrl) {
            patch.logoUrl = wordmark.publicUrl;
            restoredBrandingFields.push('logoUrl');
          }
        }
        if (!currentSettings.faviconUrl) {
          const iconLogo =
            r2Images.find((img) => /favicon|icon|mark/i.test(img.filename)) ||
            r2Images.find(
              (img) =>
                /^logo\./i.test(img.filename) && img.publicUrl !== (patch.logoUrl || currentSettings.logoUrl)
            ) ||
            r2Images.find(
              (img) => /logo/i.test(img.filename) && img.publicUrl !== (patch.logoUrl || currentSettings.logoUrl)
            );
          if (iconLogo?.publicUrl) {
            patch.faviconUrl = iconLogo.publicUrl;
            restoredBrandingFields.push('faviconUrl');
          }
        }
        if (!currentSettings.seoOgImageUrl) {
          const seoImage =
            r2Images.find((img) => img.folder === 'seo') ||
            r2Images.find((img) => /(^|[-_])(og|seo|share|widget)([-_.]|$)/i.test(img.filename));
          if (seoImage?.publicUrl) {
            patch.seoOgImageUrl = seoImage.publicUrl;
            restoredBrandingFields.push('seoOgImageUrl');
          }
        }

        if (Object.keys(patch).length > 0) {
          await db
            .update(siteSettings)
            .set({ ...patch, updatedAt: new Date() })
            .where(eq(siteSettings.id, currentSettings.id));
        }
      }
    }
  }

  if ((importedCount > 0 || updatedCount > 0) && options?.actor) {
    await logActivity(
      'sync',
      'media',
      `Cloudflare R2 sync: ${importedCount} imported, ${updatedCount} updated`,
      options.actor
    );
  }

  return {
    bucket: listed.bucket,
    totalInBucket: listed.items.length,
    importedCount,
    updatedCount,
    restoredBrandingFields,
  };
}

// Media Library (S3-Compatible Persistent Object Storage + External URL Catalog + PostgreSQL Metadata)
app.get('/api/admin/media', requireAdminAuth, async (req, res) => {
  try {
    const storage = getObjectStorageStatus();
    let files = await listMediaFilesMetadata();
    const forceSync = String(req.query.sync || '') === '1';
    const hasIndexedR2 = files.some((f) => f.storageProvider === 's3');

    if (storage.configured && (!hasIndexedR2 || forceSync)) {
      try {
        await syncCloudflareR2ToDb({ restoreBrandingIfEmpty: true });
        files = await listMediaFilesMetadata();
      } catch (syncErr) {
        console.warn('[RENZU R2] Auto-sync on GET /api/admin/media failed:', syncErr instanceof Error ? syncErr.message : syncErr);
      }
    }

    res.json({
      storage,
      files: files.map(formatMediaResponse),
    });
  } catch (error) {
    sendApiError(res, 'GET /api/admin/media', error, 'Failed to load media library from PostgreSQL.');
  }
});

app.post('/api/admin/media/verify', requireAdminAuth, async (_req, res) => {
  try {
    const result = await verifyObjectStorageConnection();
    res.status(result.ok ? 200 : 502).json(result);
  } catch (error) {
    sendApiError(res, 'POST /api/admin/media/verify', error, 'Object storage verification failed.');
  }
});

// Import / sync objects directly from the configured Cloudflare R2 bucket into PostgreSQL media_files
app.post('/api/admin/media/sync-r2', requireAdminAuth, async (req: AdminRequest, res) => {
  try {
    const prefix = typeof req.body?.prefix === 'string' ? req.body.prefix.trim().slice(0, 120) : undefined;
    const result = await syncCloudflareR2ToDb({
      prefix,
      restoreBrandingIfEmpty: true,
      actor: req.adminActor,
    });
    const refreshed = await listMediaFilesMetadata();

    res.json({
      ok: true,
      bucket: result.bucket,
      totalInBucket: result.totalInBucket,
      importedCount: result.importedCount,
      updatedCount: result.updatedCount,
      restoredBrandingFields: result.restoredBrandingFields,
      files: refreshed.map(formatMediaResponse),
    });
  } catch (error) {
    sendApiError(res, 'POST /api/admin/media/sync-r2', error, 'Failed to import media objects from Cloudflare R2.');
  }
});

app.post('/api/admin/media/upload', requireAdminAuth, upload.single('file'), async (req: AdminRequest, res) => {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'No file provided.' });
    if (!ALLOWED_UPLOAD_MIMES.has(file.mimetype)) {
      return res.status(400).json({
        error: `Unsupported file type (${file.mimetype}). Allowed: PNG, JPEG, WebP, GIF, AVIF, PDF, ZIP, JSON, TXT, APK.`,
      });
    }

    // Require configured persistent object storage (S3/R2/B2/MinIO) — never write to local temp disk or JSON
    const storageStatus = getObjectStorageStatus();
    if (!storageStatus.configured) {
      throw new ObjectStorageNotConfiguredError(storageStatus.missingVars);
    }

    const folder =
      String(req.body?.folder || 'general')
        .replace(/[^a-z0-9_-]/gi, '')
        .slice(0, 32) || 'general';
    const safeName = sanitizeFilename(file.originalname);
    const filename = `${Date.now()}-${safeName}`;

    // 1. Upload binary object to persistent S3-compatible storage
    const uploaded = await uploadToObjectStorage({
      buffer: file.buffer,
      folder,
      filename: safeName,
      mimeType: file.mimetype,
    });

    // 2. Store ONLY URL + metadata in PostgreSQL (keep binary data separate from DB records)
    let record;
    try {
      record = await runQuery('insertMediaFile', async () => {
        const rows = await db
          .insert(mediaFiles)
          .values({
            filename,
            originalName: safeName,
            mimeType: file.mimetype,
            sizeBytes: file.size,
            folder,
            storageProvider: 's3',
            objectKey: uploaded.objectKey,
            publicUrl: uploaded.publicUrl,
            dataBase64: '',
          })
          .returning({
            id: mediaFiles.id,
            filename: mediaFiles.filename,
            originalName: mediaFiles.originalName,
            mimeType: mediaFiles.mimeType,
            sizeBytes: mediaFiles.sizeBytes,
            folder: mediaFiles.folder,
            storageProvider: mediaFiles.storageProvider,
            objectKey: mediaFiles.objectKey,
            publicUrl: mediaFiles.publicUrl,
            createdAt: mediaFiles.createdAt,
          });
        return rows[0];
      });
    } catch (dbErr) {
      // Clean up orphaned object if PostgreSQL metadata insert failed
      await deleteFromObjectStorage(uploaded.objectKey).catch(() => {});
      throw dbErr;
    }

    await logActivity('upload', 'media', safeName, req.adminActor);
    res.status(201).json(formatMediaResponse(record));
  } catch (error) {
    sendApiError(res, 'POST /api/admin/media/upload', error, 'File upload failed.');
  }
});

// Register an externally hosted persistent media/download URL in PostgreSQL metadata catalog
app.post('/api/admin/media/external', requireAdminAuth, async (req: AdminRequest, res) => {
  try {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const safeUrl = sanitizeSafeUrl(rawUrl);
    if (!safeUrl || (!safeUrl.startsWith('https://') && !safeUrl.startsWith('http://'))) {
      return res.status(400).json({ error: 'A valid http:// or https:// asset URL is required.' });
    }

    const folder =
      String(req.body?.folder || 'general')
        .replace(/[^a-z0-9_-]/gi, '')
        .slice(0, 32) || 'general';
    const rawTitle = String(req.body?.name || '').trim();
    const fallbackName = rawUrl.split('/').pop()?.split('?')[0] || 'external-asset';
    const safeName = sanitizeFilename(rawTitle || fallbackName);
    const mimeType =
      typeof req.body?.mimeType === 'string' && ALLOWED_UPLOAD_MIMES.has(req.body.mimeType)
        ? req.body.mimeType
        : /\.(png)$/i.test(safeUrl)
          ? 'image/png'
          : /\.(jpe?g)$/i.test(safeUrl)
            ? 'image/jpeg'
            : /\.(webp)$/i.test(safeUrl)
              ? 'image/webp'
              : /\.(gif)$/i.test(safeUrl)
                ? 'image/gif'
                : /\.(avif)$/i.test(safeUrl)
                  ? 'image/avif'
                  : /\.(zip)$/i.test(safeUrl)
                    ? 'application/zip'
                    : /\.(pdf)$/i.test(safeUrl)
                      ? 'application/pdf'
                      : /\.(apk)$/i.test(safeUrl)
                        ? 'application/vnd.android.package-archive'
                        : 'image/jpeg';

    const record = await runQuery('registerExternalMedia', async () => {
      const rows = await db
        .insert(mediaFiles)
        .values({
          filename: `${Date.now()}-${safeName}`,
          originalName: safeName,
          mimeType,
          sizeBytes: Math.max(0, Number(req.body?.sizeBytes) || 0),
          folder,
          storageProvider: 'external',
          objectKey: '',
          publicUrl: safeUrl,
          dataBase64: '',
        })
        .returning({
          id: mediaFiles.id,
          filename: mediaFiles.filename,
          originalName: mediaFiles.originalName,
          mimeType: mediaFiles.mimeType,
          sizeBytes: mediaFiles.sizeBytes,
          folder: mediaFiles.folder,
          storageProvider: mediaFiles.storageProvider,
          objectKey: mediaFiles.objectKey,
          publicUrl: mediaFiles.publicUrl,
          createdAt: mediaFiles.createdAt,
        });
      return rows[0];
    });

    await logActivity('create', 'media', safeName, req.adminActor);
    res.status(201).json(formatMediaResponse(record));
  } catch (error) {
    sendApiError(res, 'POST /api/admin/media/external', error, 'Failed to register external media URL.');
  }
});

app.delete('/api/admin/media/:id', requireAdminAuth, async (req: AdminRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid media ID.' });
  try {
    const deleted = await runQuery('deleteMediaFile', async () => {
      const rows = await db
        .delete(mediaFiles)
        .where(eq(mediaFiles.id, id))
        .returning({
          id: mediaFiles.id,
          originalName: mediaFiles.originalName,
          storageProvider: mediaFiles.storageProvider,
          objectKey: mediaFiles.objectKey,
        });
      return rows[0] ?? null;
    });
    if (!deleted) return res.status(404).json({ error: 'Media file not found.' });

    if (deleted.storageProvider === 's3' && deleted.objectKey) {
      await deleteFromObjectStorage(deleted.objectKey).catch((err) => {
        console.error('[RENZU ObjectStorage Error] Failed to delete S3 object:', err instanceof Error ? err.message : err);
      });
    }

    await logActivity('delete', 'media', deleted.originalName, req.adminActor);
    res.json({ ok: true, id: deleted.id });
  } catch (error) {
    sendApiError(res, 'DELETE /api/admin/media/:id', error, 'Failed to delete media file from PostgreSQL.');
  }
});

// JSON 404 handler for unknown API endpoints
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// ============================================================================
// VITE DEV / PRODUCTION STATIC FRONTEND SERVING
// ============================================================================

// ============================================================================
// PRO SEO: DYNAMIC ROBOTS.TXT, SITEMAP.XML & SERVER-SIDE META / JSON-LD INJECTION
// ============================================================================

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeJsonLd(payload: unknown): string {
  return JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function resolvePublicOrigin(req: Request, canonicalSetting?: string | null): string {
  const candidates = [canonicalSetting, process.env.APP_URL];
  for (const candidate of candidates) {
    if (candidate && typeof candidate === 'string') {
      try {
        const parsed = new URL(candidate.trim());
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          return parsed.origin.replace(/\/$/, '');
        }
      } catch {
        // ignore invalid configured URL
      }
    }
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim();
  const proto = forwardedProto || (req.secure ? 'https' : 'http');
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`).trim();
  return `${proto}://${host}`.replace(/\/$/, '');
}

function toAbsoluteSeoUrl(url: string | null | undefined, origin: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return `${origin}${trimmed}`;
  return `${origin}/${trimmed}`;
}

async function buildSeoHeadMarkup(req: Request): Promise<string> {
  try {
    const [settingsRows, socialRows] = await Promise.all([
      db.select().from(siteSettings).limit(1).catch(() => []),
      db.select().from(socialLinks).where(eq(socialLinks.visible, true)).orderBy(asc(socialLinks.sortOrder)).catch(() => []),
    ]);
    const settings = settingsRows[0] || null;
    const origin = resolvePublicOrigin(req, settings?.seoCanonicalUrl);
    const pathname = (req.path || '/').split('?')[0] || '/';
    const canonicalPageUrl = `${origin}${pathname === '/' ? '/' : pathname}`;

    const siteName = settings?.siteTitle || 'RENZU';
    let pageTitle =
      settings?.seoTitle || `${siteName} — ${settings?.siteTagline || 'Gaming, Creativity & Technology'}`;
    let pageDescription =
      settings?.siteDescription ||
      'Discover gaming content, explore the latest updates, experiment with AI prompts, and explore creative digital projects on RENZU.';
    const pageKeywords =
      settings?.seoKeywords || 'RENZU, gaming news, AI prompts, creative technology, digital projects';
    let ogType: 'website' | 'article' = 'website';
    let ogImage = toAbsoluteSeoUrl(
      settings?.seoOgImageUrl || settings?.logoUrl || '/favicon.ico',
      origin
    );
    let robots = settings?.seoRobots || 'index, follow';

    const isPrivateAdminPath =
      pathname.startsWith('/renzu-control') ||
      pathname.startsWith('/renzu-preview') ||
      pathname.startsWith('/renzu-review') ||
      pathname.startsWith('/early-access');

    const safeDecodeSegment = (raw: string): string => {
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    };

    if (isPrivateAdminPath) {
      robots = 'noindex, nofollow';
    } else if (pathname.startsWith('/news/') && pathname.length > 6) {
      const slug = safeDecodeSegment(pathname.slice(6).split('/')[0] || '');
      const res = slug ? await getPublishedNewsBySlug(slug).catch(() => null) : null;
      const item = res?.article;
      if (item) {
        pageTitle = `${item.title} | ${siteName}`;
        pageDescription = item.excerpt || pageDescription;
        ogType = 'article';
        if (item.coverImage) ogImage = toAbsoluteSeoUrl(item.coverImage, origin);
      }
    } else if (pathname.startsWith('/gaming/') && pathname.length > 8) {
      const slug = safeDecodeSegment(pathname.slice(8).split('/')[0] || '');
      const res = slug ? await getPublishedGamingBySlug(slug).catch(() => null) : null;
      const item = res?.article;
      if (item) {
        pageTitle = `${item.title} | ${siteName} Gaming`;
        pageDescription = item.description || pageDescription;
        ogType = 'article';
        if (item.coverImage) ogImage = toAbsoluteSeoUrl(item.coverImage, origin);
      }
    } else if (pathname.startsWith('/projects/') && pathname.length > 10) {
      const slug = safeDecodeSegment(pathname.slice(10).split('/')[0] || '');
      const res = slug ? await getPublishedProjectBySlug(slug).catch(() => null) : null;
      const item = res?.project;
      if (item) {
        pageTitle = `${item.name} | ${siteName} Projects`;
        pageDescription = item.shortDescription || pageDescription;
        ogType = 'article';
        if (item.previewImage || item.iconUrl) {
          ogImage = toAbsoluteSeoUrl(item.previewImage || item.iconUrl, origin);
        }
      }
    } else if (pathname.startsWith('/ai-prompts/') && pathname.length > 12) {
      const slug = safeDecodeSegment(pathname.slice(12).split('/')[0] || '');
      const res = slug ? await getPublishedPromptBySlug(slug).catch(() => null) : null;
      const item = res?.prompt;
      if (item) {
        pageTitle = `${item.title} | ${siteName} AI Prompts`;
        pageDescription = item.description || pageDescription;
        ogType = 'article';
        if (item.previewImage) ogImage = toAbsoluteSeoUrl(item.previewImage, origin);
      }
    } else if (pathname === '/news') {
      pageTitle = `Latest News & Updates | ${siteName}`;
    } else if (pathname === '/gaming') {
      pageTitle = `Gaming Zone — Releases, Mods & Tools | ${siteName}`;
    } else if (pathname === '/ai-prompts') {
      pageTitle = `AI Prompt Library — Gemini, Claude, ChatGPT & Kling | ${siteName}`;
    } else if (pathname === '/projects') {
      pageTitle = `Digital Projects & Software | ${siteName}`;
    }

    const twitterHandle = settings?.seoTwitterHandle
      ? settings.seoTwitterHandle.startsWith('@')
        ? settings.seoTwitterHandle
        : `@${settings.seoTwitterHandle}`
      : '';

    const sameAs = socialRows
      .map((s) => sanitizeSafeUrl(s.url))
      .filter((u) => /^https?:\/\//i.test(u));

    const logoAbs = toAbsoluteSeoUrl(settings?.logoUrl || '/favicon.ico', origin);
    const jsonLdGraph = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          '@id': `${origin}/#organization`,
          name: siteName,
          url: `${origin}/`,
          description: pageDescription,
          logo: {
            '@type': 'ImageObject',
            url: logoAbs,
          },
          ...(sameAs.length > 0 ? { sameAs } : {}),
        },
        {
          '@type': 'WebSite',
          '@id': `${origin}/#website`,
          url: `${origin}/`,
          name: siteName,
          description: pageDescription,
          publisher: { '@id': `${origin}/#organization` },
          inLanguage: ['en', 'fr', 'ar'],
          potentialAction: {
            '@type': 'SearchAction',
            target: `${origin}/?q={search_term_string}`,
            'query-input': 'required name=search_term_string',
          },
        },
        {
          '@type': 'WebApplication',
          '@id': `${origin}/#webapp`,
          name: siteName,
          url: `${origin}/`,
          applicationCategory: 'EntertainmentApplication',
          operatingSystem: 'All',
          description: pageDescription,
          image: ogImage,
          publisher: { '@id': `${origin}/#organization` },
        },
      ],
    };

    const lines = [
      `<title>${escapeHtmlAttr(pageTitle)}</title>`,
      `<meta name="description" content="${escapeHtmlAttr(pageDescription)}" />`,
      `<meta name="keywords" content="${escapeHtmlAttr(pageKeywords)}" />`,
      `<meta name="robots" content="${escapeHtmlAttr(robots)}" />`,
      `<meta name="author" content="${escapeHtmlAttr(siteName)}" />`,
      `<link rel="canonical" href="${escapeHtmlAttr(canonicalPageUrl)}" />`,
      `<meta property="og:site_name" content="${escapeHtmlAttr(siteName)}" />`,
      `<meta property="og:type" content="${ogType}" />`,
      `<meta property="og:title" content="${escapeHtmlAttr(pageTitle)}" />`,
      `<meta property="og:description" content="${escapeHtmlAttr(pageDescription)}" />`,
      `<meta property="og:url" content="${escapeHtmlAttr(canonicalPageUrl)}" />`,
      ...(ogImage
        ? [
            `<meta property="og:image" content="${escapeHtmlAttr(ogImage)}" />`,
            `<meta property="og:image:secure_url" content="${escapeHtmlAttr(ogImage)}" />`,
            `<meta property="og:image:width" content="1200" />`,
            `<meta property="og:image:height" content="630" />`,
            `<meta property="og:image:alt" content="${escapeHtmlAttr(pageTitle)}" />`,
          ]
        : []),
      `<meta name="twitter:card" content="summary_large_image" />`,
      ...(twitterHandle ? [`<meta name="twitter:site" content="${escapeHtmlAttr(twitterHandle)}" />`] : []),
      `<meta name="twitter:title" content="${escapeHtmlAttr(pageTitle)}" />`,
      `<meta name="twitter:description" content="${escapeHtmlAttr(pageDescription)}" />`,
      ...(ogImage ? [`<meta name="twitter:image" content="${escapeHtmlAttr(ogImage)}" />`] : []),
      `<script type="application/ld+json">${safeJsonLd(jsonLdGraph)}</script>`,
    ];
    return lines.join('\n    ');
  } catch {
    return '';
  }
}

async function injectSeoIntoHtml(template: string, req: Request): Promise<string> {
  const seoMarkup = await buildSeoHeadMarkup(req);
  if (!seoMarkup) return template;
  const markerPattern = /<!-- RENZU_SEO_HEAD_START -->[\s\S]*?<!-- RENZU_SEO_HEAD_END -->/;
  if (markerPattern.test(template)) {
    return template.replace(
      markerPattern,
      `<!-- RENZU_SEO_HEAD_START -->\n    ${seoMarkup}\n    <!-- RENZU_SEO_HEAD_END -->`
    );
  }
  return template.replace('</head>', `    ${seoMarkup}\n  </head>`);
}

async function startServer() {
  const dbConfig = validateRuntimeEnv({ isProduction: IS_PRODUCTION });
  const storageStatus = getObjectStorageStatus();
  const distDir = path.resolve(process.cwd(), 'dist');

  // Dynamic robots.txt for search engine discovery
  app.get('/robots.txt', async (req, res) => {
    const settingsRows = await db.select().from(siteSettings).limit(1).catch(() => []);
    const origin = resolvePublicOrigin(req, settingsRows[0]?.seoCanonicalUrl);
    const body = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /renzu-control',
      'Disallow: /renzu-preview',
      'Disallow: /renzu-review',
      'Disallow: /early-access',
      'Disallow: /api/',
      '',
      `Sitemap: ${origin}/sitemap.xml`,
      '',
    ].join('\n');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.send(body);
  });

  // Dynamic XML Sitemap generated from live PostgreSQL published content
  app.get('/sitemap.xml', async (req, res) => {
    try {
      const [settingsRows, entries] = await Promise.all([
        db.select().from(siteSettings).limit(1).catch(() => []),
        getSeoSitemapEntries().catch(() => ({ news: [], gaming: [], prompts: [], projects: [] })),
      ]);
      const origin = resolvePublicOrigin(req, settingsRows[0]?.seoCanonicalUrl);
      const nowIso = new Date().toISOString();

      const urls: { loc: string; lastmod: string; changefreq: string; priority: string }[] = [
        { loc: `${origin}/`, lastmod: nowIso, changefreq: 'daily', priority: '1.0' },
        { loc: `${origin}/news`, lastmod: nowIso, changefreq: 'daily', priority: '0.9' },
        { loc: `${origin}/gaming`, lastmod: nowIso, changefreq: 'daily', priority: '0.9' },
        { loc: `${origin}/ai-prompts`, lastmod: nowIso, changefreq: 'daily', priority: '0.9' },
        { loc: `${origin}/projects`, lastmod: nowIso, changefreq: 'weekly', priority: '0.9' },
      ];

      for (const item of entries.news) {
        urls.push({
          loc: `${origin}/news/${encodeURIComponent(item.slug)}`,
          lastmod: new Date(item.updatedAt).toISOString(),
          changefreq: 'weekly',
          priority: '0.8',
        });
      }
      for (const item of entries.gaming) {
        urls.push({
          loc: `${origin}/gaming/${encodeURIComponent(item.slug)}`,
          lastmod: new Date(item.updatedAt).toISOString(),
          changefreq: 'weekly',
          priority: '0.8',
        });
      }
      for (const item of entries.prompts) {
        urls.push({
          loc: `${origin}/ai-prompts/${encodeURIComponent(item.slug)}`,
          lastmod: new Date(item.updatedAt).toISOString(),
          changefreq: 'weekly',
          priority: '0.8',
        });
      }
      for (const item of entries.projects) {
        urls.push({
          loc: `${origin}/projects/${encodeURIComponent(item.slug)}`,
          lastmod: new Date(item.updatedAt).toISOString(),
          changefreq: 'weekly',
          priority: '0.8',
        });
      }

      const xml =
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        urls
          .map(
            (u) =>
              `  <url>\n` +
              `    <loc>${escapeXml(u.loc)}</loc>\n` +
              `    <lastmod>${escapeXml(u.lastmod)}</lastmod>\n` +
              `    <changefreq>${u.changefreq}</changefreq>\n` +
              `    <priority>${u.priority}</priority>\n` +
              `  </url>`
          )
          .join('\n') +
        `\n</urlset>\n`;

      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.send(xml);
    } catch (error) {
      return sendApiError(res, 'GET /sitemap.xml', error, 'Failed to generate sitemap.');
    }
  });

  // Serve RENZU logo PNG directly for /favicon.ico requests
  app.get('/favicon.ico', (_req, res) => {
    const distFavicon = path.join(distDir, 'src/assets/images/renzu-logo-mark.png');
    const rootFavicon = path.resolve(process.cwd(), 'src/assets/images/renzu-logo-mark.png');
    const targetFile = IS_PRODUCTION && fs.existsSync(distFavicon) ? distFavicon : rootFavicon;
    if (fs.existsSync(targetFile)) {
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.sendFile(targetFile);
    }
    return res.status(204).end();
  });

  // Serve standalone drop-in maintenance page directly without Vite/SPA interception
  app.get('/maintenance.html', (_req, res) => {
    const distMaintenance = path.join(distDir, 'maintenance.html');
    const rootMaintenance = path.resolve(process.cwd(), 'maintenance.html');
    const targetFile = IS_PRODUCTION && fs.existsSync(distMaintenance) ? distMaintenance : rootMaintenance;
    if (fs.existsSync(targetFile)) {
      res.setHeader('Cache-Control', 'no-store');
      return res.sendFile(targetFile);
    }
    return res.status(404).send('maintenance.html not found.');
  });

  // Serve standalone drop-in launch countdown page directly without Vite/SPA interception
  app.get('/launch.html', (_req, res) => {
    const distLaunch = path.join(distDir, 'launch.html');
    const rootLaunch = path.resolve(process.cwd(), 'launch.html');
    const targetFile = IS_PRODUCTION && fs.existsSync(distLaunch) ? distLaunch : rootLaunch;
    if (fs.existsSync(targetFile)) {
      res.setHeader('Cache-Control', 'no-store');
      return res.sendFile(targetFile);
    }
    return res.status(404).send('launch.html not found.');
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    app.get('*', async (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        let html = fs.readFileSync(indexPath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        html = await injectSeoIntoHtml(html, req);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    // On Vercel the CDN serves dist/, so the page template is moved next to the function
    const distIndexPath = IS_VERCEL
      ? path.resolve(process.cwd(), 'server-dist/index.html')
      : path.join(distDir, 'index.html');
    if (!fs.existsSync(distIndexPath)) {
      throw new Error(
        'Production build output (dist/index.html) not found. Run "npm run build" before starting in production mode.'
      );
    }
    const distIndexTemplate = fs.readFileSync(distIndexPath, 'utf-8');
    app.use(express.static(distDir, { maxAge: '1h', index: false }));
    app.use('/src/assets', express.static(path.resolve(process.cwd(), 'src/assets'), { maxAge: '7d' }));
    app.get('*', async (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      try {
        const html = await injectSeoIntoHtml(distIndexTemplate, req);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  }

  // Vercel calls the exported app for each request: no port, startup jobs or signal handlers
  if (IS_VERCEL) return;

  const server = app.listen(PORT, '0.0.0.0', () => {
    const dbTarget = dbConfig.host.startsWith('/') ? 'Unix socket' : dbConfig.host;
    console.log(
      `RENZU platform running on http://0.0.0.0:${PORT} (${IS_PRODUCTION ? 'production' : 'development'} | PostgreSQL [${dbConfig.provider}/${dbConfig.source}]: ${dbTarget}/${dbConfig.database} | Object Storage: ${storageStatus.configured ? `S3/${storageStatus.bucket}` : 'not configured'})`
    );
  });

  // Startup diagnostics & automatic idempotent schema/seed + Cloudflare R2 media sync
  ensureSeeded()
    .then(async () => {
      if (storageStatus.configured) {
        try {
          const r2Sync = await syncCloudflareR2ToDb({
            restoreBrandingIfEmpty: true,
            actor: 'System Startup',
          });
          console.log(
            `[RENZU R2] Synced bucket "${r2Sync.bucket}": ${r2Sync.totalInBucket} total (${r2Sync.importedCount} imported, ${r2Sync.updatedCount} updated${r2Sync.restoredBrandingFields.length > 0 ? `, restored ${r2Sync.restoredBrandingFields.join(', ')}` : ''}).`
          );
        } catch (r2Err) {
          console.warn(
            '[RENZU R2] Startup Cloudflare R2 sync skipped:',
            r2Err instanceof Error ? r2Err.message : r2Err
          );
        }
      }
      return pool.query(
        "select current_database() as db, current_user as usr, (select count(*)::int from information_schema.tables where table_schema = 'public') as tables, to_regclass('public.site_settings') as settings, to_regclass('public.admin_sessions') as sessions, to_regclass('public.tokens') as tokens_tbl"
      );
    })
    .then((r) => {
      const row = r.rows[0];
      console.log(`[RENZU DB] Connected to "${row.db}" as "${row.usr}" (${row.tables} public tables).`);
      if (!row.settings || !row.sessions || !row.tokens_tbl) {
        console.warn(
          '[RENZU DB] Tables are missing in this database. Run "npm run db:push" then "npm run db:seed" so admin changes can be saved.'
        );
      }
      if (dbConfig.provider !== 'neon') {
        console.warn(
          `[RENZU DB] WARNING: connected to a NON-Neon host (${dbConfig.host}). Set NEON_DATABASE_URL in .env / environment secrets to write to Neon.`
        );
      }
    })
    .catch((err) => {
      console.error('[RENZU DB] Startup connection/schema check failed:', err instanceof Error ? err.message : err);
    });

  const shutdown = (signal: string) => {
    console.log(`\nReceived ${signal}. Shutting down RENZU gracefully...`);
    server.close(async () => {
      try {
        await closePool();
      } catch (err) {
        console.error('Error closing PostgreSQL pool:', err);
      }
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

await startServer().catch((err) => {
  console.error('Failed to start RENZU server:', err instanceof Error ? err.message : err);
  process.exit(1);
});

export default app;
