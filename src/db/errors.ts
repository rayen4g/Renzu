export interface DatabaseErrorDetails {
  operation: string;
  pgCode: string;
  httpStatus: number;
  publicMessage: string;
  technicalMessage: string;
  isTransient: boolean;
}

function extractPgError(error: unknown): { code: string; message: string; constraint?: string } {
  const err = error as Record<string, any> | null | undefined;
  const cause = (err?.cause as Record<string, any> | undefined) || undefined;
  const code = String(err?.code || cause?.code || '');
  const message = String(err?.message || cause?.message || 'Unknown database error');
  const constraint = String(err?.constraint || cause?.constraint || '');
  return { code, message, constraint };
}

function sanitizeTechnicalMessage(message: string): string {
  // Strip any accidental credential URI fragments before logging
  return message.replace(/(postgres(?:ql)?:\/\/)([^:@\s]+):([^@\s]+)@/gi, '$1***:***@');
}

export class DatabaseOperationError extends Error {
  readonly operation: string;
  readonly pgCode: string;
  readonly httpStatus: number;
  readonly publicMessage: string;
  readonly technicalMessage: string;
  readonly isTransient: boolean;

  constructor(details: DatabaseErrorDetails, cause?: unknown) {
    super(details.publicMessage, { cause });
    this.name = 'DatabaseOperationError';
    this.operation = details.operation;
    this.pgCode = details.pgCode;
    this.httpStatus = details.httpStatus;
    this.publicMessage = details.publicMessage;
    this.technicalMessage = details.technicalMessage;
    this.isTransient = details.isTransient;
  }
}

export function classifyDatabaseError(operation: string, error: unknown): DatabaseOperationError {
  if (error instanceof DatabaseOperationError) {
    return error;
  }

  const { code, message } = extractPgError(error);
  const lower = message.toLowerCase();
  const safeMsg = sanitizeTechnicalMessage(message);

  // Unique constraint violation (e.g. duplicate slug or category name)
  if (code === '23505') {
    return new DatabaseOperationError(
      {
        operation,
        pgCode: code,
        httpStatus: 409,
        publicMessage: 'A record with this unique identifier or name already exists in the database.',
        technicalMessage: safeMsg,
        isTransient: false,
      },
      error
    );
  }

  // Foreign key / Not-null / Invalid input syntax
  if (code === '23503' || code === '23502' || code === '22P02' || code === '22001') {
    return new DatabaseOperationError(
      {
        operation,
        pgCode: code,
        httpStatus: 400,
        publicMessage: 'Invalid or incomplete data submitted for PostgreSQL storage.',
        technicalMessage: safeMsg,
        isTransient: false,
      },
      error
    );
  }

  // SSL / TLS mismatch (e.g. SSL enabled against a Unix socket or non-SSL Postgres, or Neon requiring SSL)
  if (
    lower.includes('does not support ssl') ||
    (lower.includes('ssl') && (lower.includes('required') || lower.includes('certificate') || lower.includes('handshake')))
  ) {
    return new DatabaseOperationError(
      {
        operation,
        pgCode: code || 'SSL_ERROR',
        httpStatus: 503,
        publicMessage: 'Database connection unavailable due to an SSL configuration mismatch.',
        technicalMessage: safeMsg,
        isTransient: false,
      },
      error
    );
  }

  // Transient Neon cold-start / pooler disconnect / network blip
  if (
    code === '57P01' ||
    code === '57P02' ||
    code === '57P03' ||
    code === '08006' ||
    code === '08003' ||
    code === '08000' ||
    code === 'ECONNRESET' ||
    code === 'EPIPE' ||
    lower.includes('connection terminated unexpectedly') ||
    lower.includes('socket hang up')
  ) {
    return new DatabaseOperationError(
      {
        operation,
        pgCode: code || 'CONNECTION_RESET',
        httpStatus: 503,
        publicMessage: 'Database connection was interrupted. Your changes were not saved—please try again.',
        technicalMessage: safeMsg,
        isTransient: true,
      },
      error
    );
  }

  // Host unreachable / DNS / timeout
  if (
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    code === 'ETIMEDOUT' ||
    code === 'ENETUNREACH' ||
    lower.includes('timeout exceeded') ||
    lower.includes('connection timeout')
  ) {
    return new DatabaseOperationError(
      {
        operation,
        pgCode: code || 'CONNECTION_UNAVAILABLE',
        httpStatus: 503,
        publicMessage: 'Neon PostgreSQL database is unreachable. Verify database settings and try again.',
        technicalMessage: safeMsg,
        isTransient: true,
      },
      error
    );
  }

  // PostgreSQL authentication or authorization failure
  if (code === '28P01' || code === '28000') {
    return new DatabaseOperationError(
      {
        operation,
        pgCode: code,
        httpStatus: 503,
        publicMessage: 'Database authentication failed on the server. Check PostgreSQL credentials.',
        technicalMessage: safeMsg,
        isTransient: false,
      },
      error
    );
  }

  // Database does not exist
  if (code === '3D000') {
    return new DatabaseOperationError(
      {
        operation,
        pgCode: code,
        httpStatus: 503,
        publicMessage: 'Configured PostgreSQL database was not found.',
        technicalMessage: safeMsg,
        isTransient: false,
      },
      error
    );
  }

  // Missing table or column (unapplied migration) or DDL privilege error
  if (code === '42P01' || code === '42703' || code === '42501') {
    return new DatabaseOperationError(
      {
        operation,
        pgCode: code,
        httpStatus: 503,
        publicMessage:
          code === '42501'
            ? 'Database role lacks permission for this schema operation. Apply migrations using the database owner role.'
            : 'Database schema is missing required tables or columns. Run "npm run db:push" and retry.',
        technicalMessage: safeMsg,
        isTransient: false,
      },
      error
    );
  }

  return new DatabaseOperationError(
    {
      operation,
      pgCode: code || 'DB_QUERY_ERROR',
      httpStatus: 500,
      publicMessage: 'Database request failed. Your changes were not saved—please try again shortly.',
      technicalMessage: safeMsg,
      isTransient: false,
    },
    error
  );
}

export function isTransientDbError(error: unknown): boolean {
  const { code, message } = extractPgError(error);
  const lower = message.toLowerCase();
  return (
    code === '57P01' ||
    code === '57P03' ||
    code === '08006' ||
    code === '08003' ||
    code === 'ECONNRESET' ||
    code === 'EPIPE' ||
    lower.includes('connection terminated unexpectedly')
  );
}
