import { and, asc, desc, eq, gt, ilike, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { getSafeDatabaseSummary } from './config.ts';
import { classifyDatabaseError, isTransientDbError } from './errors.ts';
import { db, pool } from './index.ts';
import {
  activityLogs,
  adminAccessTokens,
  adminConfig,
  adminSessions,
  aiCategories,
  aiPrompts,
  aiTools,
  creators,
  earlyAccessSessions,
  earlyAccessTokens,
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
  tokens,
  users,
} from './schema.ts';
import { ensureSeeded } from './seed.ts';

export async function runQuery<T>(label: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (firstError) {
    // Retry once on transient Neon cold-start / pooler disconnect errors
    if (isTransientDbError(firstError)) {
      await new Promise((resolve) => setTimeout(resolve, 350));
      try {
        return await fn();
      } catch (retryError) {
        const classified = classifyDatabaseError(label, retryError);
        const target = getSafeDatabaseSummary();
        const summary = `${classified.operation} (${classified.pgCode}) on ${target.hostDisplay}/${target.database}: ${classified.technicalMessage}`;
        if (classified.httpStatus >= 500) {
          console.error(`[RENZU DB Error] ${summary} [retried]`);
        } else {
          console.warn(`[RENZU DB Notice] ${summary}`);
        }
        throw classified;
      }
    }

    const classified = classifyDatabaseError(label, firstError);
    const target = getSafeDatabaseSummary();
    const summary = `${classified.operation} (${classified.pgCode}) on ${target.hostDisplay}/${target.database}: ${classified.technicalMessage}`;
    if (classified.httpStatus >= 500) {
      console.error(`[RENZU DB Error] ${summary}`);
    } else {
      console.warn(`[RENZU DB Notice] ${summary}`);
    }
    throw classified;
  }
}

export async function checkDatabaseHealth(): Promise<{ ok: boolean; latencyMs: number; code?: string }> {
  const started = Date.now();
  try {
    await pool.query('SELECT 1');
    return { ok: true, latencyMs: Date.now() - started };
  } catch (error) {
    const classified = classifyDatabaseError('checkDatabaseHealth', error);
    const target = getSafeDatabaseSummary();
    console.error('[RENZU DB Health Check Failed]', {
      code: classified.pgCode,
      message: classified.technicalMessage,
      host: target.hostDisplay,
      port: target.port,
      database: target.database,
      ssl: target.sslEnabled,
    });
    return { ok: false, latencyMs: Date.now() - started, code: classified.pgCode };
  }
}

let warnedMissingSessionsTable = false;

function isMissingTableError(error: unknown): boolean {
  const err = error as Record<string, any> | null | undefined;
  const code = String(err?.code || err?.cause?.code || '');
  return code === '42P01';
}

export async function logActivity(action: string, entityType: string, entityTitle: string, actor = 'Administrator') {
  try {
    await db.insert(activityLogs).values({ action, entityType, entityTitle, actor });
  } catch (error) {
    console.error('Failed to record activity log:', error);
  }
}

// Users (Firebase Auth sync)
export async function upsertFirebaseUser(uid: string, email: string, displayName = '', role = 'member') {
  return runQuery('upsertFirebaseUser', async () => {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const updated = await db
        .update(users)
        .set({ email, displayName: displayName || existing[0].displayName })
        .where(eq(users.uid, uid))
        .returning();
      return updated[0];
    }
    const inserted = await db
      .insert(users)
      .values({ uid, email, displayName, role })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName },
      })
      .returning();
    return inserted[0];
  });
}

// Admin Passcode Config
export async function getAdminPasscodeConfig() {
  return runQuery('getAdminPasscodeConfig', async () => {
    const rows = await db
      .select()
      .from(adminConfig)
      .where(eq(adminConfig.configKey, 'primary_passcode'))
      .limit(1);
    return rows[0] ?? null;
  });
}

export async function saveAdminPasscodeConfig(passcodeHash: string, passcodeSalt: string, sessionTtlHours = 12) {
  return runQuery('saveAdminPasscodeConfig', async () => {
    const rows = await db
      .insert(adminConfig)
      .values({
        configKey: 'primary_passcode',
        passcodeHash,
        passcodeSalt,
        sessionTtlHours,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: adminConfig.configKey,
        set: {
          passcodeHash,
          passcodeSalt,
          sessionTtlHours,
          updatedAt: new Date(),
        },
      })
      .returning();
    return rows[0];
  });
}

export async function updateAdminSessionTtl(sessionTtlHours: number) {
  return runQuery('updateAdminSessionTtl', async () => {
    const rows = await db
      .update(adminConfig)
      .set({ sessionTtlHours, updatedAt: new Date() })
      .where(eq(adminConfig.configKey, 'primary_passcode'))
      .returning();
    return rows[0] ?? null;
  });
}

// Primary Neon PostgreSQL `tokens` table (with seamless one-time migration from legacy `admin_access_tokens`)
export async function migrateLegacyAdminTokensToTokensTable(): Promise<void> {
  return runQuery('migrateLegacyAdminTokensToTokensTable', async () => {
    try {
      const existing = await db.select({ id: tokens.id }).from(tokens).limit(1);
      if (existing.length > 0) return;

      const legacyRows = await db.select().from(adminAccessTokens).orderBy(asc(adminAccessTokens.id));
      if (legacyRows.length === 0) return;

      for (const row of legacyRows) {
        await db.insert(tokens).values({
          label: row.label || 'Migrated Control Token',
          tokenHash: row.tokenHash,
          tokenSalt: row.tokenSalt,
          tokenHint: row.tokenHint || '',
          canAccessControl: true,
          canAccessPreview: true,
          active: row.active,
          lastUsedAt: row.lastUsedAt,
          expiresAt: row.expiresAt,
          createdAt: row.createdAt,
        });
      }
    } catch (err) {
      if (isMissingTableError(err)) return;
      throw err;
    }
  });
}

export async function countAdminAccessTokens(): Promise<number> {
  return runQuery('countTokens', async () => {
    try {
      const rows = await db.select({ id: tokens.id }).from(tokens);
      return rows.length;
    } catch (err) {
      if (isMissingTableError(err)) {
        try {
          const legacy = await db.select({ id: adminAccessTokens.id }).from(adminAccessTokens);
          return legacy.length;
        } catch (legacyErr) {
          if (isMissingTableError(legacyErr)) return 0;
          throw legacyErr;
        }
      }
      throw err;
    }
  });
}

export async function listActiveAdminAccessTokens() {
  return runQuery('listActiveTokens', async () => {
    const now = new Date();
    try {
      return await db
        .select()
        .from(tokens)
        .where(
          and(
            eq(tokens.active, true),
            or(isNull(tokens.expiresAt), gt(tokens.expiresAt, now))
          )
        )
        .orderBy(desc(tokens.isHeadAdmin), asc(tokens.id));
    } catch (err) {
      if (isMissingTableError(err)) {
        try {
          const legacy = await db
            .select()
            .from(adminAccessTokens)
            .where(
              and(
                eq(adminAccessTokens.active, true),
                or(isNull(adminAccessTokens.expiresAt), gt(adminAccessTokens.expiresAt, now))
              )
            )
            .orderBy(asc(adminAccessTokens.id));
          return legacy.map((row) => ({
            ...row,
            memberName: row.label || 'Admin',
            isHeadAdmin: false,
            canAccessControl: true,
            canAccessPreview: true,
          }));
        } catch (legacyErr) {
          if (isMissingTableError(legacyErr)) return [];
          throw legacyErr;
        }
      }
      throw err;
    }
  });
}

export async function listAdminAccessTokensPublic() {
  return runQuery('listTokensPublic', async () => {
    try {
      return await db
        .select({
          id: tokens.id,
          label: tokens.label,
          memberName: tokens.memberName,
          isHeadAdmin: tokens.isHeadAdmin,
          tokenHint: tokens.tokenHint,
          canAccessControl: tokens.canAccessControl,
          canAccessPreview: tokens.canAccessPreview,
          active: tokens.active,
          lastUsedAt: tokens.lastUsedAt,
          expiresAt: tokens.expiresAt,
          createdAt: tokens.createdAt,
        })
        .from(tokens)
        .orderBy(desc(tokens.isHeadAdmin), desc(tokens.createdAt));
    } catch (err) {
      if (isMissingTableError(err)) {
        try {
          const legacy = await db
            .select({
              id: adminAccessTokens.id,
              label: adminAccessTokens.label,
              tokenHint: adminAccessTokens.tokenHint,
              active: adminAccessTokens.active,
              lastUsedAt: adminAccessTokens.lastUsedAt,
              expiresAt: adminAccessTokens.expiresAt,
              createdAt: adminAccessTokens.createdAt,
            })
            .from(adminAccessTokens)
            .orderBy(desc(adminAccessTokens.createdAt));
          return legacy.map((row) => ({
            ...row,
            memberName: row.label || 'Admin',
            isHeadAdmin: false,
            canAccessControl: true,
            canAccessPreview: true,
          }));
        } catch (legacyErr) {
          if (isMissingTableError(legacyErr)) return [];
          throw legacyErr;
        }
      }
      throw err;
    }
  });
}

export async function createAdminAccessTokenRecord(params: {
  label: string;
  memberName?: string;
  isHeadAdmin?: boolean;
  tokenHash: string;
  tokenSalt: string;
  tokenHint: string;
  canAccessControl?: boolean;
  canAccessPreview?: boolean;
  active?: boolean;
  expiresAt?: Date | null;
}) {
  return runQuery('createTokenRecord', async () => {
    const canControl = params.isHeadAdmin ? true : params.canAccessControl !== false;
    const canPreview = params.isHeadAdmin ? true : params.canAccessPreview !== false;
    const rows = await db
      .insert(tokens)
      .values({
        label: params.label,
        memberName: (params.memberName || params.label || 'Admin').trim(),
        isHeadAdmin: params.isHeadAdmin === true,
        tokenHash: params.tokenHash,
        tokenSalt: params.tokenSalt,
        tokenHint: params.tokenHint,
        canAccessControl: canControl,
        canAccessPreview: canPreview,
        active: params.isHeadAdmin ? true : params.active !== false,
        expiresAt: params.isHeadAdmin ? null : (params.expiresAt ?? null),
      })
      .returning({
        id: tokens.id,
        label: tokens.label,
        memberName: tokens.memberName,
        isHeadAdmin: tokens.isHeadAdmin,
        tokenHint: tokens.tokenHint,
        canAccessControl: tokens.canAccessControl,
        canAccessPreview: tokens.canAccessPreview,
        active: tokens.active,
        lastUsedAt: tokens.lastUsedAt,
        expiresAt: tokens.expiresAt,
        createdAt: tokens.createdAt,
      });
    return rows[0];
  });
}

export function touchAdminAccessTokenUsage(id: number): void {
  db.update(tokens)
    .set({ lastUsedAt: new Date() })
    .where(eq(tokens.id, id))
    .catch(() => {});
}

export async function updateAdminAccessTokenRecord(
  id: number,
  patch: {
    label?: string;
    memberName?: string;
    active?: boolean;
    canAccessControl?: boolean;
    canAccessPreview?: boolean;
    expiresAt?: Date | null;
    tokenHash?: string;
    tokenSalt?: string;
    tokenHint?: string;
  }
) {
  return runQuery('updateTokenRecord', async () => {
    const rows = await db
      .update(tokens)
      .set({
        ...(patch.label !== undefined ? { label: patch.label } : {}),
        ...(patch.memberName !== undefined ? { memberName: patch.memberName } : {}),
        ...(patch.active !== undefined ? { active: patch.active } : {}),
        ...(patch.canAccessControl !== undefined ? { canAccessControl: patch.canAccessControl } : {}),
        ...(patch.canAccessPreview !== undefined ? { canAccessPreview: patch.canAccessPreview } : {}),
        ...(patch.expiresAt !== undefined ? { expiresAt: patch.expiresAt } : {}),
        ...(patch.tokenHash !== undefined ? { tokenHash: patch.tokenHash } : {}),
        ...(patch.tokenSalt !== undefined ? { tokenSalt: patch.tokenSalt } : {}),
        ...(patch.tokenHint !== undefined ? { tokenHint: patch.tokenHint } : {}),
      })
      .where(eq(tokens.id, id))
      .returning({
        id: tokens.id,
        label: tokens.label,
        memberName: tokens.memberName,
        isHeadAdmin: tokens.isHeadAdmin,
        tokenHint: tokens.tokenHint,
        canAccessControl: tokens.canAccessControl,
        canAccessPreview: tokens.canAccessPreview,
        active: tokens.active,
        lastUsedAt: tokens.lastUsedAt,
        expiresAt: tokens.expiresAt,
        createdAt: tokens.createdAt,
      });
    return rows[0] ?? null;
  });
}

export async function deleteAdminAccessTokenRecord(id: number) {
  return runQuery('deleteTokenRecord', async () => {
    const rows = await db
      .delete(tokens)
      .where(and(eq(tokens.id, id), eq(tokens.isHeadAdmin, false)))
      .returning({
        id: tokens.id,
        label: tokens.label,
        memberName: tokens.memberName,
      });
    return rows[0] ?? null;
  });
}

// Persistent Admin Sessions (uses PostgreSQL admin_sessions table; gracefully degrades only if table not yet migrated)
export async function createAdminSession(params: {
  sessionId: string;
  actor: string;
  memberName?: string;
  isHeadAdmin?: boolean;
  tokenId?: number | null;
  authMethod: 'passcode' | 'firebase';
  canAccessControl?: boolean;
  canAccessPreview?: boolean;
  expiresAt: Date;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{ persisted: boolean }> {
  return runQuery('createAdminSession', async () => {
    try {
      await db.insert(adminSessions).values({
        sessionId: params.sessionId,
        actor: params.actor,
        memberName: (params.memberName || params.actor || 'Admin').trim(),
        isHeadAdmin: params.isHeadAdmin === true,
        tokenId: params.tokenId ?? null,
        authMethod: params.authMethod,
        canAccessControl: params.canAccessControl !== false,
        canAccessPreview: params.canAccessPreview !== false,
        ipAddress: (params.ipAddress || '').slice(0, 100),
        userAgent: (params.userAgent || '').slice(0, 240),
        expiresAt: params.expiresAt,
        createdAt: new Date(),
        lastSeenAt: new Date(),
      });
      // Periodically clean up stale expired sessions without blocking login
      db.delete(adminSessions)
        .where(lt(adminSessions.expiresAt, new Date(Date.now() - 24 * 3600 * 1000)))
        .catch(() => {});
      return { persisted: true };
    } catch (err) {
      if (isMissingTableError(err)) {
        if (!warnedMissingSessionsTable) {
          warnedMissingSessionsTable = true;
          console.warn(
            '[RENZU Session Warning] Table "admin_sessions" does not exist yet. Run "npm run db:push" to persist sessions in PostgreSQL. Using signed HTTP-only cookie verification in the meantime.'
          );
        }
        return { persisted: false };
      }
      throw err;
    }
  });
}

export async function getActiveAdminSession(
  sessionId: string
): Promise<
  | {
      status: 'active';
      actor: string;
      memberName: string;
      isHeadAdmin: boolean;
      tokenId: number | null;
      authMethod: string;
      sessionId: string;
      canAccessControl: boolean;
      canAccessPreview: boolean;
      expiresAt: Date;
    }
  | { status: 'missing_table' }
  | { status: 'invalid' }
> {
  return runQuery('getActiveAdminSession', async () => {
    try {
      const rows = await db
        .select()
        .from(adminSessions)
        .where(
          and(
            eq(adminSessions.sessionId, sessionId),
            isNull(adminSessions.revokedAt),
            gt(adminSessions.expiresAt, new Date())
          )
        )
        .limit(1);
      const row = rows[0];
      if (!row) return { status: 'invalid' };
      return {
        status: 'active',
        actor: row.actor,
        memberName: row.memberName || row.actor || 'Admin',
        isHeadAdmin: row.isHeadAdmin === true,
        tokenId: row.tokenId ?? null,
        authMethod: row.authMethod,
        sessionId: row.sessionId,
        canAccessControl: row.canAccessControl !== false,
        canAccessPreview: row.canAccessPreview !== false,
        expiresAt: row.expiresAt,
      };
    } catch (err) {
      if (isMissingTableError(err)) {
        return { status: 'missing_table' };
      }
      throw err;
    }
  });
}

export async function listActiveAdminSessions() {
  return runQuery('listActiveAdminSessions', async () => {
    try {
      return await db
        .select({
          sessionId: adminSessions.sessionId,
          actor: adminSessions.actor,
          memberName: adminSessions.memberName,
          isHeadAdmin: adminSessions.isHeadAdmin,
          tokenId: adminSessions.tokenId,
          authMethod: adminSessions.authMethod,
          canAccessControl: adminSessions.canAccessControl,
          canAccessPreview: adminSessions.canAccessPreview,
          ipAddress: adminSessions.ipAddress,
          userAgent: adminSessions.userAgent,
          createdAt: adminSessions.createdAt,
          lastSeenAt: adminSessions.lastSeenAt,
          expiresAt: adminSessions.expiresAt,
        })
        .from(adminSessions)
        .where(and(isNull(adminSessions.revokedAt), gt(adminSessions.expiresAt, new Date())))
        .orderBy(desc(adminSessions.lastSeenAt));
    } catch (err) {
      if (isMissingTableError(err)) return [];
      throw err;
    }
  });
}

export function touchAdminSession(sessionId: string): void {
  db.update(adminSessions)
    .set({ lastSeenAt: new Date() })
    .where(eq(adminSessions.sessionId, sessionId))
    .catch(() => {});
}

export async function revokeAdminSession(sessionId: string) {
  return runQuery('revokeAdminSession', async () => {
    try {
      const rows = await db
        .update(adminSessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(adminSessions.sessionId, sessionId), isNull(adminSessions.revokedAt)))
        .returning({
          sessionId: adminSessions.sessionId,
          actor: adminSessions.actor,
          memberName: adminSessions.memberName,
        });
      return rows[0] ?? null;
    } catch (err) {
      if (isMissingTableError(err)) return null;
      throw err;
    }
  });
}

export async function revokeAdminSessionsByTokenId(tokenId: number): Promise<string[]> {
  return runQuery('revokeAdminSessionsByTokenId', async () => {
    try {
      const rows = await db
        .update(adminSessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(adminSessions.tokenId, tokenId), isNull(adminSessions.revokedAt)))
        .returning({ sessionId: adminSessions.sessionId });
      return rows.map((r) => r.sessionId);
    } catch (err) {
      if (isMissingTableError(err)) return [];
      throw err;
    }
  });
}

// ============================================================================
// EARLY ACCESS TOKENS & TESTER SESSIONS (Neon PostgreSQL)
// ============================================================================

export async function listEarlyAccessTokensPublic() {
  return runQuery('listEarlyAccessTokensPublic', async () => {
    try {
      return await db
        .select({
          id: earlyAccessTokens.id,
          testerName: earlyAccessTokens.testerName,
          note: earlyAccessTokens.note,
          tokenHint: earlyAccessTokens.tokenHint,
          active: earlyAccessTokens.active,
          expiresAt: earlyAccessTokens.expiresAt,
          lastUsedAt: earlyAccessTokens.lastUsedAt,
          usageCount: earlyAccessTokens.usageCount,
          createdBy: earlyAccessTokens.createdBy,
          createdAt: earlyAccessTokens.createdAt,
        })
        .from(earlyAccessTokens)
        .orderBy(desc(earlyAccessTokens.createdAt));
    } catch (err) {
      if (isMissingTableError(err)) return [];
      throw err;
    }
  });
}

export async function listActiveEarlyAccessTokensForAuth() {
  return runQuery('listActiveEarlyAccessTokensForAuth', async () => {
    try {
      return await db
        .select()
        .from(earlyAccessTokens)
        .where(eq(earlyAccessTokens.active, true))
        .orderBy(desc(earlyAccessTokens.createdAt));
    } catch (err) {
      if (isMissingTableError(err)) return [];
      throw err;
    }
  });
}

export async function createEarlyAccessTokenRecord(params: {
  testerName: string;
  note?: string;
  tokenHash: string;
  tokenSalt: string;
  tokenHint: string;
  expiresAt: Date;
  createdBy?: string;
}) {
  return runQuery('createEarlyAccessTokenRecord', async () => {
    const rows = await db
      .insert(earlyAccessTokens)
      .values({
        testerName: params.testerName.trim(),
        note: (params.note || '').trim(),
        tokenHash: params.tokenHash,
        tokenSalt: params.tokenSalt,
        tokenHint: params.tokenHint,
        active: true,
        expiresAt: params.expiresAt,
        usageCount: 0,
        createdBy: (params.createdBy || 'Rayen').trim(),
      })
      .returning({
        id: earlyAccessTokens.id,
        testerName: earlyAccessTokens.testerName,
        note: earlyAccessTokens.note,
        tokenHint: earlyAccessTokens.tokenHint,
        active: earlyAccessTokens.active,
        expiresAt: earlyAccessTokens.expiresAt,
        lastUsedAt: earlyAccessTokens.lastUsedAt,
        usageCount: earlyAccessTokens.usageCount,
        createdBy: earlyAccessTokens.createdBy,
        createdAt: earlyAccessTokens.createdAt,
      });
    return rows[0];
  });
}

export async function updateEarlyAccessTokenRecord(
  id: number,
  patch: {
    testerName?: string;
    note?: string;
    active?: boolean;
    expiresAt?: Date;
    tokenHash?: string;
    tokenSalt?: string;
    tokenHint?: string;
  }
) {
  return runQuery('updateEarlyAccessTokenRecord', async () => {
    const rows = await db
      .update(earlyAccessTokens)
      .set({
        ...(patch.testerName !== undefined ? { testerName: patch.testerName.trim() } : {}),
        ...(patch.note !== undefined ? { note: patch.note.trim() } : {}),
        ...(patch.active !== undefined ? { active: patch.active } : {}),
        ...(patch.expiresAt !== undefined ? { expiresAt: patch.expiresAt } : {}),
        ...(patch.tokenHash !== undefined ? { tokenHash: patch.tokenHash } : {}),
        ...(patch.tokenSalt !== undefined ? { tokenSalt: patch.tokenSalt } : {}),
        ...(patch.tokenHint !== undefined ? { tokenHint: patch.tokenHint } : {}),
      })
      .where(eq(earlyAccessTokens.id, id))
      .returning({
        id: earlyAccessTokens.id,
        testerName: earlyAccessTokens.testerName,
        note: earlyAccessTokens.note,
        tokenHint: earlyAccessTokens.tokenHint,
        active: earlyAccessTokens.active,
        expiresAt: earlyAccessTokens.expiresAt,
        lastUsedAt: earlyAccessTokens.lastUsedAt,
        usageCount: earlyAccessTokens.usageCount,
        createdBy: earlyAccessTokens.createdBy,
        createdAt: earlyAccessTokens.createdAt,
      });
    return rows[0] ?? null;
  });
}

export async function deleteEarlyAccessTokenRecord(id: number) {
  return runQuery('deleteEarlyAccessTokenRecord', async () => {
    const rows = await db
      .delete(earlyAccessTokens)
      .where(eq(earlyAccessTokens.id, id))
      .returning({
        id: earlyAccessTokens.id,
        testerName: earlyAccessTokens.testerName,
      });
    return rows[0] ?? null;
  });
}

export function touchEarlyAccessTokenUsage(id: number): void {
  db.update(earlyAccessTokens)
    .set({
      lastUsedAt: new Date(),
      usageCount: sql`${earlyAccessTokens.usageCount} + 1`,
    })
    .where(eq(earlyAccessTokens.id, id))
    .catch(() => {});
}

export async function createEarlyAccessSession(params: {
  sessionId: string;
  tokenId: number;
  testerName: string;
  ipHash?: string;
  userAgent?: string;
  expiresAt: Date;
}) {
  return runQuery('createEarlyAccessSession', async () => {
    await db.insert(earlyAccessSessions).values({
      sessionId: params.sessionId,
      tokenId: params.tokenId,
      testerName: params.testerName.trim(),
      ipHash: (params.ipHash || '').slice(0, 128),
      userAgent: (params.userAgent || '').slice(0, 240),
      expiresAt: params.expiresAt,
      createdAt: new Date(),
      lastSeenAt: new Date(),
    });
    // Non-blocking cleanup of expired sessions older than 24h
    db.delete(earlyAccessSessions)
      .where(lt(earlyAccessSessions.expiresAt, new Date(Date.now() - 24 * 3600 * 1000)))
      .catch(() => {});
  });
}

export async function getActiveEarlyAccessSession(sessionId: string): Promise<
  | {
      status: 'active';
      sessionId: string;
      tokenId: number;
      testerName: string;
      expiresAt: Date;
      tokenExpiresAt: Date;
    }
  | { status: 'invalid' }
> {
  return runQuery('getActiveEarlyAccessSession', async () => {
    try {
      const now = new Date();
      const rows = await db
        .select({
          sessionId: earlyAccessSessions.sessionId,
          tokenId: earlyAccessSessions.tokenId,
          sessionExpiresAt: earlyAccessSessions.expiresAt,
          testerName: earlyAccessTokens.testerName,
          tokenActive: earlyAccessTokens.active,
          tokenExpiresAt: earlyAccessTokens.expiresAt,
        })
        .from(earlyAccessSessions)
        .innerJoin(earlyAccessTokens, eq(earlyAccessSessions.tokenId, earlyAccessTokens.id))
        .where(
          and(
            eq(earlyAccessSessions.sessionId, sessionId),
            isNull(earlyAccessSessions.revokedAt),
            gt(earlyAccessSessions.expiresAt, now),
            eq(earlyAccessTokens.active, true),
            gt(earlyAccessTokens.expiresAt, now)
          )
        )
        .limit(1);
      const row = rows[0];
      if (!row || !row.tokenActive) return { status: 'invalid' };
      return {
        status: 'active',
        sessionId: row.sessionId,
        tokenId: row.tokenId,
        testerName: row.testerName,
        expiresAt: row.sessionExpiresAt,
        tokenExpiresAt: row.tokenExpiresAt,
      };
    } catch (err) {
      if (isMissingTableError(err)) return { status: 'invalid' };
      throw err;
    }
  });
}

export async function listActiveEarlyAccessSessions() {
  return runQuery('listActiveEarlyAccessSessions', async () => {
    try {
      const now = new Date();
      return await db
        .select({
          sessionId: earlyAccessSessions.sessionId,
          tokenId: earlyAccessSessions.tokenId,
          testerName: earlyAccessTokens.testerName,
          tokenHint: earlyAccessTokens.tokenHint,
          userAgent: earlyAccessSessions.userAgent,
          createdAt: earlyAccessSessions.createdAt,
          lastSeenAt: earlyAccessSessions.lastSeenAt,
          expiresAt: earlyAccessSessions.expiresAt,
        })
        .from(earlyAccessSessions)
        .innerJoin(earlyAccessTokens, eq(earlyAccessSessions.tokenId, earlyAccessTokens.id))
        .where(
          and(
            isNull(earlyAccessSessions.revokedAt),
            gt(earlyAccessSessions.expiresAt, now),
            eq(earlyAccessTokens.active, true),
            gt(earlyAccessTokens.expiresAt, now)
          )
        )
        .orderBy(desc(earlyAccessSessions.lastSeenAt));
    } catch (err) {
      if (isMissingTableError(err)) return [];
      throw err;
    }
  });
}

export function touchEarlyAccessSession(sessionId: string): void {
  db.update(earlyAccessSessions)
    .set({ lastSeenAt: new Date() })
    .where(eq(earlyAccessSessions.sessionId, sessionId))
    .catch(() => {});
}

export async function revokeEarlyAccessSession(sessionId: string) {
  return runQuery('revokeEarlyAccessSession', async () => {
    try {
      const rows = await db
        .update(earlyAccessSessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(earlyAccessSessions.sessionId, sessionId), isNull(earlyAccessSessions.revokedAt)))
        .returning({
          sessionId: earlyAccessSessions.sessionId,
          testerName: earlyAccessSessions.testerName,
        });
      return rows[0] ?? null;
    } catch (err) {
      if (isMissingTableError(err)) return null;
      throw err;
    }
  });
}

export async function revokeEarlyAccessSessionsByTokenId(tokenId: number): Promise<string[]> {
  return runQuery('revokeEarlyAccessSessionsByTokenId', async () => {
    try {
      const rows = await db
        .update(earlyAccessSessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(earlyAccessSessions.tokenId, tokenId), isNull(earlyAccessSessions.revokedAt)))
        .returning({ sessionId: earlyAccessSessions.sessionId });
      return rows.map((r) => r.sessionId);
    } catch (err) {
      if (isMissingTableError(err)) return [];
      throw err;
    }
  });
}

export async function getSeoSitemapEntries() {
  return runQuery('getSeoSitemapEntries', async () => {
    const [newsRows, gamingRows, promptRows, projectRows] = await Promise.all([
      db
        .select({ slug: newsArticles.slug, updatedAt: newsArticles.updatedAt })
        .from(newsArticles)
        .where(eq(newsArticles.status, 'published'))
        .orderBy(desc(newsArticles.updatedAt)),
      db
        .select({ slug: gamingArticles.slug, updatedAt: gamingArticles.updatedAt })
        .from(gamingArticles)
        .where(eq(gamingArticles.status, 'published'))
        .orderBy(desc(gamingArticles.updatedAt)),
      db
        .select({ slug: aiPrompts.slug, updatedAt: aiPrompts.updatedAt })
        .from(aiPrompts)
        .where(eq(aiPrompts.status, 'published'))
        .orderBy(desc(aiPrompts.updatedAt)),
      db
        .select({ slug: projects.slug, updatedAt: projects.updatedAt })
        .from(projects)
        .where(eq(projects.status, 'published'))
        .orderBy(desc(projects.updatedAt)),
    ]);
    return {
      news: newsRows,
      gaming: gamingRows,
      prompts: promptRows,
      projects: projectRows,
    };
  });
}

// AI Tools Catalog CRUD
export async function listAiTools() {
  return runQuery('listAiTools', async () => {
    try {
      return await db
        .select()
        .from(aiTools)
        .orderBy(asc(aiTools.sortOrder), asc(aiTools.id));
    } catch (err) {
      if (isMissingTableError(err)) return [];
      throw err;
    }
  });
}

export async function createAiTool(params: {
  slug: string;
  name: string;
  iconUrl: string;
  accentColor: string;
  sortOrder?: number;
}) {
  return runQuery('createAiTool', async () => {
    const rows = await db
      .insert(aiTools)
      .values({
        slug: params.slug,
        name: params.name,
        iconUrl: params.iconUrl,
        accentColor: params.accentColor,
        sortOrder: params.sortOrder ?? 50,
      })
      .returning();
    return rows[0];
  });
}

export async function updateAiTool(
  id: number,
  params: {
    name?: string;
    iconUrl?: string;
    accentColor?: string;
    sortOrder?: number;
  }
) {
  return runQuery('updateAiTool', async () => {
    const rows = await db
      .update(aiTools)
      .set({
        ...(params.name !== undefined ? { name: params.name } : {}),
        ...(params.iconUrl !== undefined ? { iconUrl: params.iconUrl } : {}),
        ...(params.accentColor !== undefined ? { accentColor: params.accentColor } : {}),
        ...(params.sortOrder !== undefined ? { sortOrder: params.sortOrder } : {}),
        updatedAt: new Date(),
      })
      .where(eq(aiTools.id, id))
      .returning();
    return rows[0] ?? null;
  });
}

export async function deleteAiTool(id: number) {
  return runQuery('deleteAiTool', async () => {
    const rows = await db.delete(aiTools).where(eq(aiTools.id, id)).returning();
    return rows[0] ?? null;
  });
}

// Public Bootstrap
export async function getPublicBootstrap() {
  return runQuery('getPublicBootstrap', async () => {
    await ensureSeeded();
    const [settingsRows, sections, socials, latestNews, visibleCreators, publishedProjects, toolRows] =
      await Promise.all([
        db.select().from(siteSettings).limit(1),
        db.select().from(homepageSections).orderBy(asc(homepageSections.sortOrder)),
        db.select().from(socialLinks).where(eq(socialLinks.visible, true)).orderBy(asc(socialLinks.sortOrder)),
        db
          .select()
          .from(newsArticles)
          .where(eq(newsArticles.status, 'published'))
          .orderBy(desc(newsArticles.featured), desc(newsArticles.publishedAt))
          .limit(6),
        db.select().from(creators).where(eq(creators.visible, true)).orderBy(asc(creators.sortOrder)),
        db
          .select()
          .from(projects)
          .where(eq(projects.status, 'published'))
          .orderBy(desc(projects.featured), desc(projects.releaseDate)),
        listAiTools(),
      ]);

    return {
      settings: settingsRows[0] ?? null,
      sections,
      socialLinks: socials,
      latestNews,
      creators: visibleCreators,
      projects: publishedProjects,
      aiTools: toolRows,
    };
  });
}

// Unique slug generator preventing PostgreSQL 23505 collisions on similar titles
export async function resolveUniqueSlug(
  tableName: 'news' | 'gaming' | 'prompts' | 'projects',
  baseSlug: string,
  excludeId?: number
): Promise<string> {
  const table =
    tableName === 'news'
      ? newsArticles
      : tableName === 'gaming'
        ? gamingArticles
        : tableName === 'prompts'
          ? aiPrompts
          : projects;

  const cleanBase = (baseSlug || 'item').slice(0, 72);
  let candidate = cleanBase;
  for (let suffix = 1; suffix <= 50; suffix++) {
    const rows = await db
      .select({ id: table.id })
      .from(table)
      .where(
        excludeId
          ? and(eq(table.slug, candidate), ne(table.id, excludeId))
          : eq(table.slug, candidate)
      )
      .limit(1);
    if (rows.length === 0) return candidate;
    candidate = `${cleanBase}-${suffix + 1}`;
  }
  return `${cleanBase}-${Date.now().toString(36)}`;
}

// Public Content Queries (strictly published only)
export async function getPublishedNews(category?: string, search?: string) {
  return runQuery('getPublishedNews', async () => {
    await ensureSeeded();
    const [categories, all] = await Promise.all([
      db.select().from(newsCategories).orderBy(asc(newsCategories.sortOrder)),
      db
        .select()
        .from(newsArticles)
        .where(eq(newsArticles.status, 'published'))
        .orderBy(desc(newsArticles.featured), desc(newsArticles.publishedAt)),
    ]);

    const items = all.filter((item) => {
      if (category && category !== 'All' && item.category !== category) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.excerpt.toLowerCase().includes(q) ||
          item.tags.toLowerCase().includes(q) ||
          (item.translationsJson || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    return { categories, items };
  });
}

export async function getPublishedNewsBySlug(slug: string) {
  return runQuery('getPublishedNewsBySlug', async () => {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(newsArticles)
      .where(eq(newsArticles.slug, slug))
      .limit(1);
    const article = rows[0];
    if (!article || article.status !== 'published') return null;

    const related = await db
      .select()
      .from(newsArticles)
      .where(eq(newsArticles.status, 'published'))
      .orderBy(desc(newsArticles.publishedAt))
      .limit(4);

    return {
      article,
      related: related.filter((r) => r.id !== article.id).slice(0, 3),
    };
  });
}

export async function getPublishedGaming(category?: string, search?: string) {
  return runQuery('getPublishedGaming', async () => {
    await ensureSeeded();
    const [categories, all] = await Promise.all([
      db.select().from(gamingCategories).orderBy(asc(gamingCategories.sortOrder)),
      db
        .select()
        .from(gamingArticles)
        .where(eq(gamingArticles.status, 'published'))
        .orderBy(desc(gamingArticles.featured), desc(gamingArticles.publishedAt)),
    ]);

    const filtered = all.filter((item) => {
      if (category && category !== 'All' && item.category !== category) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.tags.toLowerCase().includes(q) ||
          (item.translationsJson || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    return { categories, items: filtered };
  });
}

export async function getPublishedGamingBySlug(slug: string) {
  return runQuery('getPublishedGamingBySlug', async () => {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(gamingArticles)
      .where(eq(gamingArticles.slug, slug))
      .limit(1);
    const article = rows[0];
    if (!article || article.status !== 'published') return null;

    const related = await db
      .select()
      .from(gamingArticles)
      .where(eq(gamingArticles.status, 'published'))
      .orderBy(desc(gamingArticles.publishedAt))
      .limit(4);

    return {
      article,
      related: related.filter((r) => r.id !== article.id).slice(0, 3),
    };
  });
}

export async function getPublishedPrompts(category?: string, model?: string, search?: string) {
  return runQuery('getPublishedPrompts', async () => {
    await ensureSeeded();
    const [categories, all, toolsList] = await Promise.all([
      db.select().from(aiCategories).orderBy(asc(aiCategories.sortOrder)),
      db
        .select()
        .from(aiPrompts)
        .where(eq(aiPrompts.status, 'published'))
        .orderBy(desc(aiPrompts.featured), desc(aiPrompts.publishedAt)),
      listAiTools(),
    ]);

    const filtered = all.filter((item) => {
      if (category && category !== 'All' && item.category !== category) return false;
      if (model && model !== 'ALL' && item.modelBadge.toUpperCase() !== model.toUpperCase()) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.promptText.toLowerCase().includes(q) ||
          item.tags.toLowerCase().includes(q) ||
          (item.translationsJson || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    return { categories, items: filtered, aiTools: toolsList };
  });
}

export async function getPublishedPromptBySlug(slug: string) {
  return runQuery('getPublishedPromptBySlug', async () => {
    await ensureSeeded();
    const [rows, toolsList] = await Promise.all([
      db.select().from(aiPrompts).where(eq(aiPrompts.slug, slug)).limit(1),
      listAiTools(),
    ]);
    const prompt = rows[0];
    if (!prompt || prompt.status !== 'published') return null;

    const related = await db
      .select()
      .from(aiPrompts)
      .where(eq(aiPrompts.status, 'published'))
      .orderBy(desc(aiPrompts.publishedAt))
      .limit(4);

    return {
      prompt,
      aiTools: toolsList,
      related: related.filter((r) => r.id !== prompt.id).slice(0, 3),
    };
  });
}

export async function getPublishedProjects(category?: string, search?: string) {
  return runQuery('getPublishedProjects', async () => {
    await ensureSeeded();
    const [categories, all] = await Promise.all([
      db.select().from(projectCategories).orderBy(asc(projectCategories.sortOrder)),
      db
        .select()
        .from(projects)
        .where(eq(projects.status, 'published'))
        .orderBy(desc(projects.featured), desc(projects.releaseDate)),
    ]);

    const filtered = all.filter((item) => {
      if (category && category !== 'All' && item.category !== category) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.shortDescription.toLowerCase().includes(q) ||
          item.platformBadge.toLowerCase().includes(q) ||
          (item.translationsJson || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    return { categories, items: filtered };
  });
}

export async function getPublishedProjectBySlug(slug: string) {
  return runQuery('getPublishedProjectBySlug', async () => {
    await ensureSeeded();
    const rows = await db.select().from(projects).where(eq(projects.slug, slug)).limit(1);
    const project = rows[0];
    if (!project || project.status !== 'published') return null;

    const [related, creatorRows] = await Promise.all([
      db
        .select()
        .from(projects)
        .where(eq(projects.status, 'published'))
        .orderBy(desc(projects.releaseDate))
        .limit(4),
      project.creatorId
        ? db.select().from(creators).where(eq(creators.id, project.creatorId)).limit(1)
        : Promise.resolve([]),
    ]);

    return {
      project,
      creator: creatorRows[0] ?? null,
      related: related.filter((r) => r.id !== project.id).slice(0, 3),
    };
  });
}

export async function globalPublicSearch(query: string) {
  return runQuery('globalPublicSearch', async () => {
    await ensureSeeded();
    const trimmed = query.trim();
    if (!trimmed) {
      return { news: [], gaming: [], prompts: [], projects: [] };
    }
    const pattern = `%${trimmed}%`;

    const [newsRes, gamingRes, promptsRes, projectsRes] = await Promise.all([
      db
        .select()
        .from(newsArticles)
        .where(
          or(
            ilike(newsArticles.title, pattern),
            ilike(newsArticles.excerpt, pattern),
            ilike(newsArticles.tags, pattern),
            ilike(newsArticles.translationsJson, pattern)
          )
        )
        .limit(12),
      db
        .select()
        .from(gamingArticles)
        .where(
          or(
            ilike(gamingArticles.title, pattern),
            ilike(gamingArticles.description, pattern),
            ilike(gamingArticles.tags, pattern),
            ilike(gamingArticles.translationsJson, pattern)
          )
        )
        .limit(12),
      db
        .select()
        .from(aiPrompts)
        .where(
          or(
            ilike(aiPrompts.title, pattern),
            ilike(aiPrompts.description, pattern),
            ilike(aiPrompts.promptText, pattern),
            ilike(aiPrompts.modelBadge, pattern),
            ilike(aiPrompts.translationsJson, pattern)
          )
        )
        .limit(12),
      db
        .select()
        .from(projects)
        .where(
          or(
            ilike(projects.name, pattern),
            ilike(projects.shortDescription, pattern),
            ilike(projects.category, pattern),
            ilike(projects.platformBadge, pattern),
            ilike(projects.translationsJson, pattern)
          )
        )
        .limit(12),
    ]);

    return {
      news: newsRes.filter((r) => r.status === 'published').slice(0, 6),
      gaming: gamingRes.filter((r) => r.status === 'published').slice(0, 6),
      prompts: promptsRes.filter((r) => r.status === 'published').slice(0, 6),
      projects: projectsRes.filter((r) => r.status === 'published').slice(0, 6),
    };
  });
}

// Media Files
export async function getMediaFileById(id: number) {
  return runQuery('getMediaFileById', async () => {
    const rows = await db.select().from(mediaFiles).where(eq(mediaFiles.id, id)).limit(1);
    return rows[0] ?? null;
  });
}

export async function listMediaFilesMetadata() {
  return runQuery('listMediaFilesMetadata', async () => {
    await ensureSeeded();
    return db
      .select({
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
      })
      .from(mediaFiles)
      .orderBy(desc(mediaFiles.createdAt));
  });
}

// Admin Dashboard Overview
export async function getAdminOverview() {
  return runQuery('getAdminOverview', async () => {
    await ensureSeeded();
    const [allNews, allGaming, allPrompts, allProjects, allCreators, allMedia, logs] = await Promise.all([
      db.select().from(newsArticles),
      db.select().from(gamingArticles),
      db.select().from(aiPrompts),
      db.select().from(projects),
      db.select().from(creators),
      db.select({ id: mediaFiles.id, sizeBytes: mediaFiles.sizeBytes }).from(mediaFiles),
      db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(15),
    ]);

    const publishedNews = allNews.filter((i) => i.status === 'published').length;
    const publishedGaming = allGaming.filter((i) => i.status === 'published').length;
    const publishedPrompts = allPrompts.filter((i) => i.status === 'published').length;
    const publishedProjects = allProjects.filter((i) => i.status === 'published').length;

    const draftCount =
      allNews.filter((i) => i.status === 'draft').length +
      allGaming.filter((i) => i.status === 'draft').length +
      allPrompts.filter((i) => i.status === 'draft').length +
      allProjects.filter((i) => i.status === 'draft').length;

    const totalMediaBytes = allMedia.reduce((acc, m) => acc + (m.sizeBytes || 0), 0);

    return {
      stats: {
        publishedArticles: publishedNews,
        totalNews: allNews.length,
        gamingPosts: publishedGaming,
        totalGaming: allGaming.length,
        aiPrompts: publishedPrompts,
        totalPrompts: allPrompts.length,
        projects: publishedProjects,
        totalProjects: allProjects.length,
        creators: allCreators.length,
        drafts: draftCount,
        mediaCount: allMedia.length,
        totalMediaBytes,
      },
      distribution: [
        { label: 'News', published: publishedNews, drafts: allNews.filter((i) => i.status === 'draft').length },
        { label: 'Gaming', published: publishedGaming, drafts: allGaming.filter((i) => i.status === 'draft').length },
        { label: 'AI Prompts', published: publishedPrompts, drafts: allPrompts.filter((i) => i.status === 'draft').length },
        { label: 'Projects', published: publishedProjects, drafts: allProjects.filter((i) => i.status === 'draft').length },
      ],
      recentActivity: logs,
    };
  });
}

// Admin Full Lists
export async function getAllAdminContent() {
  return runQuery('getAllAdminContent', async () => {
    await ensureSeeded();
    const [
      settingsRows,
      sections,
      news,
      newsCats,
      gaming,
      gamingCats,
      prompts,
      aiCats,
      toolRows,
      projectRows,
      projectCats,
      creatorRows,
      socials,
    ] = await Promise.all([
      db.select().from(siteSettings).limit(1),
      db.select().from(homepageSections).orderBy(asc(homepageSections.sortOrder)),
      db.select().from(newsArticles).orderBy(desc(newsArticles.updatedAt)),
      db.select().from(newsCategories).orderBy(asc(newsCategories.sortOrder)),
      db.select().from(gamingArticles).orderBy(desc(gamingArticles.updatedAt)),
      db.select().from(gamingCategories).orderBy(asc(gamingCategories.sortOrder)),
      db.select().from(aiPrompts).orderBy(desc(aiPrompts.updatedAt)),
      db.select().from(aiCategories).orderBy(asc(aiCategories.sortOrder)),
      listAiTools(),
      db.select().from(projects).orderBy(desc(projects.updatedAt)),
      db.select().from(projectCategories).orderBy(asc(projectCategories.sortOrder)),
      db.select().from(creators).orderBy(asc(creators.sortOrder)),
      db.select().from(socialLinks).orderBy(asc(socialLinks.sortOrder)),
    ]);

    return {
      settings: settingsRows[0] ?? null,
      sections,
      news,
      newsCategories: newsCats,
      gaming,
      gamingCategories: gamingCats,
      prompts,
      aiCategories: aiCats,
      aiTools: toolRows,
      projects: projectRows,
      projectCategories: projectCats,
      creators: creatorRows,
      socialLinks: socials,
    };
  });
}
