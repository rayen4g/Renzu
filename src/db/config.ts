import 'dotenv/config';
import type { PoolConfig } from 'pg';

export interface ResolvedDatabaseConfig {
  host: string;
  port?: number;
  user: string;
  password: string;
  database: string;
  ssl: boolean | { rejectUnauthorized: boolean };
  source: 'neon_database_url' | 'database_url' | 'neon_sql_env' | 'sql_env';
  isUnixSocket: boolean;
  provider: 'neon' | 'postgresql' | 'unix-socket';
}

let loggedSocketSslNotice = false;

let loggedFallbackWarnings = new Set<string>();

function stripSurroundingQuotes(value: string): string {
  let current = value.trim();
  // Repeatedly peel nested quotes/backticks (e.g. "'postgresql://...'" or `postgresql://...`)
  for (let i = 0; i < 4; i++) {
    const wrapped =
      (current.startsWith('"') && current.endsWith('"')) ||
      (current.startsWith("'") && current.endsWith("'")) ||
      (current.startsWith('`') && current.endsWith('`'));
    if (wrapped && current.length >= 2) {
      current = current.slice(1, -1).trim();
    } else {
      break;
    }
  }
  return current;
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Extracts a usable PostgreSQL connection URI from common copy-paste formats:
 * - Neon Console default: psql 'postgresql://user:pass@host/db?sslmode=require'
 * - .env lines pasted as secret values: NEON_DATABASE_URL="postgresql://..."
 * - export DATABASE_URL='postgresql://...'
 * - Raw user:pass@host/db without scheme
 */
function extractPostgresUrl(rawUrl: string): string {
  let cleaned = stripSurroundingQuotes(rawUrl).replace(/[\r\n]+/g, ' ').trim();
  if (!cleaned) return '';

  // Strip accidental `export ` or `VAR_NAME=` prefix pasted into a secret value
  cleaned = cleaned.replace(/^export\s+/i, '').trim();
  const envAssignMatch = cleaned.match(/^[A-Z0-9_]+\s*=\s*(.+)$/i);
  if (envAssignMatch && !/^postgres(ql)?:\/\//i.test(cleaned)) {
    cleaned = stripSurroundingQuotes(envAssignMatch[1]);
  }

  // Strip Neon Console `psql ...` wrapper (e.g. `psql 'postgresql://...'` or `psql -d "postgresql://..."`)
  if (/^psql\b/i.test(cleaned)) {
    cleaned = cleaned.replace(/^psql\b(?:\s+-[a-zA-Z]+)*/i, '').trim();
    cleaned = stripSurroundingQuotes(cleaned);
  }

  // If a postgres:// or postgresql:// URI appears anywhere inside the string, extract it cleanly
  const schemeMatch = cleaned.match(/postgres(?:ql)?:\/\//i);
  if (schemeMatch && schemeMatch.index !== undefined) {
    const startIdx = schemeMatch.index;
    const prevChar = startIdx > 0 ? cleaned[startIdx - 1] : '';
    let slice = cleaned.slice(startIdx);
    if (prevChar === "'" || prevChar === '"' || prevChar === '`') {
      const closingIdx = slice.indexOf(prevChar);
      if (closingIdx > 0) {
        slice = slice.slice(0, closingIdx);
      }
    } else {
      // Stop at trailing whitespace or shell punctuation if there's an extra flag/comment after the URL
      const spaceIdx = slice.search(/\s/);
      if (spaceIdx > 0) {
        slice = slice.slice(0, spaceIdx);
      }
    }
    cleaned = stripSurroundingQuotes(slice);
  } else if (!/^[a-z0-9+.-]+:\/\//i.test(cleaned) && /^[^:\s]+:[^@\s]+@[^/\s]+\/[^\s]+$/.test(cleaned)) {
    // Handle `user:password@host/dbname` pasted without the `postgresql://` scheme
    cleaned = `postgresql://${cleaned}`;
  }

  // Normalize scheme case (`POSTGRESQL://` -> `postgresql://`)
  return cleaned.replace(/^postgres(ql)?:\/\//i, (m) => m.toLowerCase());
}

function detectProvider(host: string): 'neon' | 'postgresql' | 'unix-socket' {
  if (host.startsWith('/')) return 'unix-socket';
  if (/\.neon\.tech$/i.test(host) || host.toLowerCase().includes('neon')) return 'neon';
  return 'postgresql';
}

function parseSslSetting(
  host: string,
  explicitSsl?: string | null
): boolean | { rejectUnauthorized: boolean } {
  const normalized = stripSurroundingQuotes(explicitSsl || '').toLowerCase();

  // PostgreSQL over Unix domain sockets (e.g. /cloudsql/...) NEVER supports TLS/SSL.
  // Passing ssl: true on a Unix socket causes pg to throw "The server does not support SSL connections".
  if (host.startsWith('/')) {
    if (
      !loggedSocketSslNotice &&
      normalized &&
      normalized !== 'false' &&
      normalized !== '0' &&
      normalized !== 'disable' &&
      normalized !== 'off'
    ) {
      loggedSocketSslNotice = true;
      console.info(
        '[RENZU DB] Unix domain socket host detected; disabling TLS/SSL for local socket transport (SQL_SSL applies to TCP hosts such as Neon).'
      );
    }
    return false;
  }

  if (normalized === 'false' || normalized === '0' || normalized === 'disable' || normalized === 'off') {
    return false;
  }
  if (normalized === 'no-verify' || normalized === 'allow' || normalized === 'prefer') {
    return { rejectUnauthorized: false };
  }
  if (
    normalized === 'true' ||
    normalized === '1' ||
    normalized === 'require' ||
    normalized === 'verify-ca' ||
    normalized === 'verify-full'
  ) {
    return { rejectUnauthorized: true };
  }

  // Auto-detect sensible default when SQL_SSL is omitted:
  // - Localhost does not use TLS by default
  // - Remote PostgreSQL hosts (such as Neon *.neon.tech) enforce verified TLS
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
    return false;
  }

  return { rejectUnauthorized: true };
}

/**
 * Fallback parser for PostgreSQL URIs that contain unescaped special characters
 * in the password (such as #, ?, @, %, or spaces) which break Node's strict `new URL()`.
 */
function parsePostgresUrlFallback(cleanedUrl: string): {
  host: string;
  port?: number;
  user: string;
  password: string;
  database: string;
  sslMode?: string | null;
} | null {
  const protoMatch = cleanedUrl.match(/^(postgres(?:ql)?):\/\/(.+)$/i);
  if (!protoMatch) return null;

  const rest = protoMatch[2];
  // Find the last `@` that separates userinfo from host[:port]/database[?query].
  // Because host/db shouldn't contain `@`, searching before the query string (or last `@` overall) handles `@` in passwords.
  const atIdx = rest.lastIndexOf('@');
  if (atIdx <= 0) return null;

  const userInfo = rest.slice(0, atIdx);
  const hostAndPath = rest.slice(atIdx + 1);

  const colonIdx = userInfo.indexOf(':');
  const user = safeDecodeURIComponent(colonIdx >= 0 ? userInfo.slice(0, colonIdx) : userInfo);
  const password = safeDecodeURIComponent(colonIdx >= 0 ? userInfo.slice(colonIdx + 1) : '');

  // Split query string from host/path
  const queryIdx = hostAndPath.indexOf('?');
  const pathPart = queryIdx >= 0 ? hostAndPath.slice(0, queryIdx) : hostAndPath;
  const queryString = queryIdx >= 0 ? hostAndPath.slice(queryIdx + 1) : '';
  const searchParams = new URLSearchParams(queryString);

  const slashIdx = pathPart.indexOf('/');
  const hostPortPart = slashIdx >= 0 ? pathPart.slice(0, slashIdx) : pathPart;
  const dbPart = slashIdx >= 0 ? pathPart.slice(slashIdx + 1) : '';

  let host = '';
  let port: number | undefined;

  if (hostPortPart.startsWith('[')) {
    // IPv6 host like [::1]:5432
    const closeBracket = hostPortPart.indexOf(']');
    if (closeBracket > 0) {
      host = hostPortPart.slice(1, closeBracket);
      const afterBracket = hostPortPart.slice(closeBracket + 1);
      if (afterBracket.startsWith(':')) {
        const parsedPort = Number(afterBracket.slice(1));
        if (Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535) {
          port = parsedPort;
        }
      }
    }
  } else {
    const portColon = hostPortPart.lastIndexOf(':');
    if (portColon > 0) {
      const maybePort = Number(hostPortPart.slice(portColon + 1));
      if (Number.isInteger(maybePort) && maybePort > 0 && maybePort <= 65535) {
        host = safeDecodeURIComponent(hostPortPart.slice(0, portColon));
        port = maybePort;
      } else {
        host = safeDecodeURIComponent(hostPortPart);
      }
    } else {
      host = safeDecodeURIComponent(hostPortPart);
    }
  }

  if (!host) {
    host = safeDecodeURIComponent(searchParams.get('host') || '');
  }

  const database = safeDecodeURIComponent(dbPart.replace(/^\/+/, '').replace(/#.*$/, ''));
  const isUnixSocket = host.startsWith('/');
  return {
    host,
    port: port ?? (isUnixSocket ? undefined : 5432),
    user,
    password,
    database,
    sslMode: searchParams.get('sslmode') || process.env.SQL_SSL,
  };
}

function parseDatabaseUrl(
  rawUrl: string,
  source: 'neon_database_url' | 'database_url' | 'neon_sql_env' | 'sql_env'
): ResolvedDatabaseConfig {
  const cleanedUrl = extractPostgresUrl(rawUrl);

  let host = '';
  let database = '';
  let user = '';
  let password = '';
  let port: number | undefined;
  let sslMode: string | null | undefined;
  let parsedWithStandardUrl = false;

  try {
    const parsed = new URL(cleanedUrl);
    if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
      throw new Error(
        `Unsupported database protocol "${parsed.protocol}". RENZU requires PostgreSQL (postgresql://).`
      );
    }
    host = safeDecodeURIComponent(parsed.hostname || parsed.searchParams.get('host') || '');
    database = safeDecodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
    user = safeDecodeURIComponent(parsed.username || '');
    password = safeDecodeURIComponent(parsed.password || '');
    const isUnixSocket = host.startsWith('/');
    port = parsed.port ? Number(parsed.port) : isUnixSocket ? undefined : 5432;
    sslMode = parsed.searchParams.get('sslmode') || process.env.SQL_SSL;
    parsedWithStandardUrl = Boolean(host && database && user && password);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Unsupported database protocol')) {
      throw err;
    }
  }

  if (!parsedWithStandardUrl) {
    const fallback = parsePostgresUrlFallback(cleanedUrl);
    if (fallback) {
      host = fallback.host;
      port = fallback.port;
      user = fallback.user;
      password = fallback.password;
      database = fallback.database;
      sslMode = fallback.sslMode;
    } else if (!host && !database && !user && !password) {
      throw new Error(
        'Invalid PostgreSQL connection URL format. Expected postgresql://user:password@host:5432/dbname?sslmode=require'
      );
    }
  }

  const isUnixSocket = host.startsWith('/');
  const missing: string[] = [];
  if (!host) missing.push('host');
  if (!database) missing.push('database name');
  if (!user) missing.push('username');
  if (!password) missing.push('password');

  if (missing.length > 0) {
    throw new Error(`PostgreSQL connection URL is missing required component(s): ${missing.join(', ')}.`);
  }

  return {
    host,
    ...(port && Number.isFinite(port) ? { port } : {}),
    user,
    password,
    database,
    ssl: parseSslSetting(host, sslMode),
    source,
    isUnixSocket,
    provider: detectProvider(host),
  };
}

function normalizeHostAndPort(rawHost: string, rawPort: string): { host: string; port?: number } {
  let host = stripSurroundingQuotes(rawHost);
  let port: number | undefined = rawPort ? Number(rawPort) : undefined;

  if (rawPort && (!Number.isInteger(port) || (port as number) <= 0 || (port as number) > 65535)) {
    throw new Error(`Invalid SQL_PORT value "${rawPort}". Expected an integer between 1 and 65535.`);
  }

  // Keep Unix domain sockets intact
  if (host.startsWith('/')) {
    return { host };
  }

  // Handle accidental protocol prefix or trailing slash in SQL_HOST
  host = host.replace(/^https?:\/\//i, '').replace(/\/+$/, '');

  // Handle host:port format pasted into SQL_HOST
  const colonIdx = host.lastIndexOf(':');
  if (colonIdx > 0 && !host.includes(']')) {
    const maybePort = Number(host.slice(colonIdx + 1));
    if (Number.isInteger(maybePort) && maybePort > 0 && maybePort <= 65535) {
      host = host.slice(0, colonIdx);
      if (!port) port = maybePort;
    }
  }

  return { host, port: port || 5432 };
}

function logCandidateFallbackWarning(envVarName: string, err: unknown): void {
  const message = err instanceof Error ? err.message : String(err);
  const key = `${envVarName}:${message}`;
  if (loggedFallbackWarnings.has(key)) return;
  loggedFallbackWarnings.add(key);
  console.warn(
    `[RENZU DB Warning] Ignoring malformed ${envVarName} (${message}) and checking fallback PostgreSQL credentials.`
  );
}

export function getDatabaseConfig(options?: { preferAdmin?: boolean }): ResolvedDatabaseConfig {
  const preferAdmin = Boolean(options?.preferAdmin);
  const parseErrors: string[] = [];

  // 1. Explicit NEON_DATABASE_URL (cannot be overwritten by hosting platforms that inject SQL_* vars)
  const neonUrl = stripSurroundingQuotes(process.env.NEON_DATABASE_URL || '');
  if (neonUrl) {
    try {
      return parseDatabaseUrl(neonUrl, 'neon_database_url');
    } catch (err) {
      logCandidateFallbackWarning('NEON_DATABASE_URL', err);
      parseErrors.push(`NEON_DATABASE_URL: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // 2. Standard DATABASE_URL (takes priority over runtime-injected SQL_* socket vars)
  const databaseUrl = stripSurroundingQuotes(process.env.DATABASE_URL || '');
  if (databaseUrl) {
    try {
      return parseDatabaseUrl(databaseUrl, 'database_url');
    } catch (err) {
      logCandidateFallbackWarning('DATABASE_URL', err);
      parseErrors.push(`DATABASE_URL: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // 3. Dedicated split NEON_SQL_* variables (for platforms where SQL_* is managed by the preview host)
  const neonHostRaw = stripSurroundingQuotes(process.env.NEON_SQL_HOST || '');
  const neonDbName = stripSurroundingQuotes(process.env.NEON_SQL_DB_NAME || '');
  const neonUser = stripSurroundingQuotes(process.env.NEON_SQL_USER || '');
  const neonPassword = stripSurroundingQuotes(process.env.NEON_SQL_PASSWORD || '');
  const neonPortRaw = stripSurroundingQuotes(process.env.NEON_SQL_PORT || '');

  if (neonHostRaw && neonDbName && neonUser && neonPassword) {
    if (/postgres(?:ql)?:\/\//i.test(neonHostRaw)) {
      try {
        return parseDatabaseUrl(neonHostRaw, 'neon_sql_env');
      } catch (err) {
        logCandidateFallbackWarning('NEON_SQL_HOST', err);
        parseErrors.push(`NEON_SQL_HOST: ${err instanceof Error ? err.message : String(err)}`);
      }
    } else {
      const { host, port } = normalizeHostAndPort(neonHostRaw, neonPortRaw);
      const isUnixSocket = host.startsWith('/');
      return {
        host,
        ...(port ? { port } : {}),
        user: neonUser,
        password: neonPassword,
        database: neonDbName,
        ssl: parseSslSetting(host, process.env.NEON_SQL_SSL || process.env.SQL_SSL || 'true'),
        source: 'neon_sql_env',
        isUnixSocket,
        provider: detectProvider(host),
      };
    }
  }

  // 4. Standard split SQL_* variables (Neon / Cloud SQL / standard PostgreSQL)
  const sqlHostRaw = stripSurroundingQuotes(process.env.SQL_HOST || '');
  const sqlDbName = stripSurroundingQuotes(process.env.SQL_DB_NAME || '');
  const sqlUser = stripSurroundingQuotes(
    (preferAdmin ? process.env.SQL_ADMIN_USER : undefined) ||
      process.env.SQL_USER ||
      ''
  );
  const sqlPassword = stripSurroundingQuotes(
    (preferAdmin ? process.env.SQL_ADMIN_PASSWORD : undefined) ||
      process.env.SQL_PASSWORD ||
      ''
  );
  const sqlPortRaw = stripSurroundingQuotes(process.env.SQL_PORT || '');

  // If someone pasted a full postgres:// URI directly into SQL_HOST, parse it gracefully
  if (/postgres(?:ql)?:\/\//i.test(sqlHostRaw)) {
    try {
      return parseDatabaseUrl(sqlHostRaw, 'sql_env');
    } catch (err) {
      parseErrors.push(`SQL_HOST: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const hasAnySqlVar = Boolean(sqlHostRaw || sqlDbName || sqlUser || sqlPassword);

  if (sqlHostRaw && sqlDbName && sqlUser && sqlPassword) {
    const { host, port } = normalizeHostAndPort(sqlHostRaw, sqlPortRaw);
    const isUnixSocket = host.startsWith('/');
    return {
      host,
      ...(port ? { port } : {}),
      user: sqlUser,
      password: sqlPassword,
      database: sqlDbName,
      ssl: parseSslSetting(host, process.env.SQL_SSL),
      source: 'sql_env',
      isUnixSocket,
      provider: detectProvider(host),
    };
  }

  if (parseErrors.length > 0) {
    throw new Error(
      `Unable to resolve a valid PostgreSQL connection.\n${parseErrors.join('\n')}`
    );
  }

  const missing: string[] = [];
  if (!sqlHostRaw) missing.push('SQL_HOST');
  if (!sqlUser) missing.push(preferAdmin ? 'SQL_USER (or SQL_ADMIN_USER)' : 'SQL_USER');
  if (!sqlPassword) missing.push(preferAdmin ? 'SQL_PASSWORD (or SQL_ADMIN_PASSWORD)' : 'SQL_PASSWORD');
  if (!sqlDbName) missing.push('SQL_DB_NAME');

  const hint = hasAnySqlVar
    ? `Incomplete PostgreSQL configuration. Missing: ${missing.join(', ')}.`
    : `No PostgreSQL configuration found. Set ${missing.join(', ')} (or NEON_DATABASE_URL / DATABASE_URL) in your .env file.`;

  throw new Error(
    `${hint}\nCopy .env.example to .env and configure your Neon or PostgreSQL credentials.`
  );
}

export function getPoolConfig(): PoolConfig {
  const cfg = getDatabaseConfig();
  return {
    host: cfg.host,
    ...(cfg.port ? { port: cfg.port } : {}),
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    ssl: cfg.ssl,
    max: Number(process.env.SQL_POOL_MAX) || 10,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 20000,
    allowExitOnIdle: true,
    keepAlive: true,
    keepAliveInitialDelayMillis: 5000,
  };
}

export function getSafeDatabaseSummary(): {
  hostDisplay: string;
  port: number | null;
  database: string;
  sslEnabled: boolean;
  source: ResolvedDatabaseConfig['source'];
  provider: ResolvedDatabaseConfig['provider'];
} {
  try {
    const cfg = getDatabaseConfig();
    return {
      hostDisplay: cfg.isUnixSocket ? 'unix-socket' : cfg.host,
      port: cfg.port ?? null,
      database: cfg.database,
      sslEnabled: Boolean(cfg.ssl),
      source: cfg.source,
      provider: cfg.provider,
    };
  } catch {
    return {
      hostDisplay: 'unconfigured',
      port: null,
      database: 'unknown',
      sslEnabled: false,
      source: 'sql_env',
      provider: 'postgresql',
    };
  }
}

export function validateRuntimeEnv(options?: { isProduction?: boolean }): ResolvedDatabaseConfig {
  const dbConfig = getDatabaseConfig();

  const portRaw = (process.env.PORT || '').trim();
  if (portRaw) {
    const parsedPort = Number(portRaw);
    if (!Number.isInteger(parsedPort) || parsedPort <= 0 || parsedPort > 65535) {
      throw new Error(`Invalid PORT environment variable "${portRaw}". Expected a valid TCP port (1–65535).`);
    }
  }

  const envPasscode = (process.env.RENZU_ADMIN_PASSCODE || '').trim();
  if (envPasscode && envPasscode.length < 14) {
    console.warn(
      '[RENZU Config Warning] RENZU_ADMIN_PASSCODE is set but shorter than 14 characters; it will be ignored until it is at least 14 characters long.'
    );
  }

  if (options?.isProduction && !(process.env.SESSION_SECRET || '').trim()) {
    console.warn(
      '[RENZU Config Warning] SESSION_SECRET is not set in production. An ephemeral random secret is being used, so admin sessions will reset whenever the server restarts.'
    );
  }

  return dbConfig;
}
