import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getPoolConfig } from './config.ts';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_IDLE_CODES = new Set(['ECONNRESET', 'EPIPE', 'ETIMEDOUT', '57P01', '57P02', '57P03']);

function isExpectedIdleDisconnect(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string };
  if (e.code && TRANSIENT_IDLE_CODES.has(e.code)) return true;
  const msg = String(e.message || '');
  return (
    msg.includes('Connection terminated unexpectedly') ||
    msg.includes('Connection terminated') ||
    msg.includes('server closed the connection unexpectedly') ||
    msg.includes('terminating connection due to administrator command')
  );
}

export const createPool = (): Pool => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(getPoolConfig());

    global._postgresPool.on('error', (err) => {
      if (isExpectedIdleDisconnect(err)) {
        // Normal for serverless/scale-to-zero PostgreSQL (Neon / Cloud SQL);
        // pg.Pool discards the idle socket and opens a fresh client on the next query.
        console.warn('[RENZU DB] Idle PostgreSQL client closed by server; pool will reconnect automatically.');
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      console.error('[RENZU DB] Idle SQL pool client error:', message);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });

export async function closePool(): Promise<void> {
  if (global._postgresPool) {
    const activePool = global._postgresPool;
    global._postgresPool = undefined;
    await activePool.end();
  }
}
