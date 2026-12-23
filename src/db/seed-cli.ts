import 'dotenv/config';
import { validateRuntimeEnv } from './config.ts';
import { closePool } from './index.ts';
import { ensureSeeded } from './seed.ts';

async function main() {
  const dbConfig = validateRuntimeEnv();
  const hostDisplay = dbConfig.host.startsWith('/') ? 'Unix socket' : dbConfig.host;
  console.log(`[RENZU Seed] Connecting to PostgreSQL (${hostDisplay} / ${dbConfig.database})...`);

  const result = await ensureSeeded();
  if (result.seeded) {
    console.log('[RENZU Seed] Initial platform seed completed successfully.');
  } else {
    console.log('[RENZU Seed] Database already initialized — existing records preserved (0 duplicates created).');
  }
}

main()
  .catch((err) => {
    console.error('[RENZU Seed] Seed failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
