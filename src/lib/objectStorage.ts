import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import crypto from 'crypto';

export interface ObjectStorageListedItem {
  objectKey: string;
  filename: string;
  folder: string;
  mimeType: string;
  sizeBytes: number;
  publicUrl: string;
  lastModified: string | null;
}

export interface ObjectStorageStatus {
  configured: boolean;
  provider: 's3';
  bucket: string | null;
  region: string | null;
  endpointConfigured: boolean;
  publicBaseUrlConfigured: boolean;
  forcePathStyle: boolean;
  missingVars: string[];
}

export interface ObjectStorageVerificationResult {
  ok: boolean;
  bucket: string | null;
  region: string | null;
  endpointConfigured: boolean;
  endpointNormalized: boolean;
  endpointDomain: string | null;
  publicBaseUrlConfigured: boolean;
  publicBaseUrlDomain: string | null;
  forcePathStyle: boolean;
  uploadOk: boolean;
  s3RetrieveOk: boolean;
  publicUrlOk: boolean | null;
  publicUrlStatus: number | null;
  publicUrlSamplePath: string | null;
  cleanupOk: boolean;
  error?: string;
}

export class ObjectStorageNotConfiguredError extends Error {
  readonly missingVars: string[];

  constructor(missingVars: string[]) {
    super(
      `Persistent object storage is not configured. Missing environment variable(s): ${missingVars.join(', ')}. Configure S3-compatible storage (Cloudflare R2, AWS S3, Backblaze B2, or MinIO) or attach an external HTTPS media URL.`
    );
    this.name = 'ObjectStorageNotConfiguredError';
    this.missingVars = missingVars;
  }
}

interface ResolvedS3Config {
  bucket: string;
  region: string;
  endpoint?: string;
  endpointNormalized: boolean;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl?: string;
  forcePathStyle: boolean;
}

function readEnv(name: string): string {
  const raw = (process.env[name] || '').trim();
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    return raw.slice(1, -1).trim();
  }
  return raw;
}

function normalizeEndpoint(
  rawEndpoint: string,
  bucket: string
): { endpoint?: string; normalized: boolean } {
  if (!rawEndpoint) return { endpoint: undefined, normalized: false };
  let cleaned = rawEndpoint.replace(/\/+$/, '');
  let normalized = cleaned !== rawEndpoint;
  if (!/^https?:\/\//i.test(cleaned)) {
    cleaned = `https://${cleaned}`;
    normalized = true;
  }
  try {
    const parsed = new URL(cleaned);
    // Cloudflare R2 S3 API endpoints are https://<account_id>.r2.cloudflarestorage.com.
    // If someone pasted the bucket name onto the endpoint path (e.g. .../renzu-storage),
    // strip the redundant trailing bucket segment so SDK path-style doesn't double it.
    if (
      bucket &&
      /\.r2\.cloudflarestorage\.com$/i.test(parsed.hostname) &&
      parsed.pathname.replace(/^\/+|\/+$/g, '') === bucket
    ) {
      cleaned = parsed.origin;
      normalized = true;
    }
  } catch {
    // Keep cleaned string and let S3Client validate
  }
  return { endpoint: cleaned, normalized };
}

function maskDomain(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname;
    if (/\.r2\.cloudflarestorage\.com$/i.test(host)) {
      return '<account-id>.r2.cloudflarestorage.com';
    }
    return host;
  } catch {
    return 'invalid-url';
  }
}

function resolveS3Config(): { config: ResolvedS3Config | null; status: ObjectStorageStatus } {
  const bucket = readEnv('S3_BUCKET');
  const accessKeyId = readEnv('S3_ACCESS_KEY_ID');
  const secretAccessKey = readEnv('S3_SECRET_ACCESS_KEY');
  const rawEndpoint = readEnv('S3_ENDPOINT');
  const { endpoint, normalized: endpointNormalized } = normalizeEndpoint(rawEndpoint, bucket);
  const region = readEnv('S3_REGION') || (endpoint ? 'auto' : 'us-east-1');
  const rawPublicBase = readEnv('S3_PUBLIC_BASE_URL').replace(/\/+$/, '');
  const publicBaseUrl = rawPublicBase
    ? /^https?:\/\//i.test(rawPublicBase)
      ? rawPublicBase
      : `https://${rawPublicBase}`
    : undefined;

  // Custom S3-compatible endpoints (Cloudflare R2, MinIO, B2) require path-style addressing
  // by default so TLS wildcards (e.g. *.r2.cloudflarestorage.com) match without cert mismatch.
  const rawPathStyle = readEnv('S3_FORCE_PATH_STYLE').toLowerCase();
  const forcePathStyle =
    rawPathStyle === 'true'
      ? true
      : rawPathStyle === 'false'
        ? false
        : Boolean(endpoint);

  const missingVars: string[] = [];
  if (!bucket) missingVars.push('S3_BUCKET');
  if (!accessKeyId) missingVars.push('S3_ACCESS_KEY_ID');
  if (!secretAccessKey) missingVars.push('S3_SECRET_ACCESS_KEY');

  const status: ObjectStorageStatus = {
    configured: missingVars.length === 0,
    provider: 's3',
    bucket: bucket || null,
    region: missingVars.length === 0 ? region : null,
    endpointConfigured: Boolean(endpoint),
    publicBaseUrlConfigured: Boolean(publicBaseUrl),
    forcePathStyle,
    missingVars,
  };

  if (missingVars.length > 0) {
    return { config: null, status };
  }

  return {
    config: {
      bucket,
      region,
      endpoint,
      endpointNormalized,
      accessKeyId,
      secretAccessKey,
      publicBaseUrl,
      forcePathStyle,
    },
    status,
  };
}

let cachedClient: S3Client | null = null;
let cachedSignature = '';

function getS3Client(cfg: ResolvedS3Config): S3Client {
  const sig = `${cfg.bucket}|${cfg.region}|${cfg.endpoint || ''}|${cfg.accessKeyId}|${cfg.forcePathStyle}`;
  if (cachedClient && cachedSignature === sig) {
    return cachedClient;
  }
  cachedClient = new S3Client({
    region: cfg.region,
    ...(cfg.endpoint ? { endpoint: cfg.endpoint } : {}),
    forcePathStyle: cfg.forcePathStyle,
    // Cloudflare R2 compatibility for @aws-sdk/client-s3 v3.729+ flexible checksums
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
  cachedSignature = sig;
  return cachedClient;
}

export function getObjectStorageStatus(): ObjectStorageStatus {
  return resolveS3Config().status;
}

function buildPublicUrlForKey(config: ResolvedS3Config, objectKey: string): string {
  const cleanKey = objectKey.replace(/^\/+/, '');
  if (config.publicBaseUrl) {
    return `${config.publicBaseUrl}/${cleanKey}`;
  }
  if (!config.endpoint) {
    return `https://${config.bucket}.s3.${config.region}.amazonaws.com/${cleanKey}`;
  }
  return '';
}

function inferMimeTypeFromKey(key: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.zip')) return 'application/zip';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.txt')) return 'text/plain';
  if (lower.endsWith('.apk')) return 'application/vnd.android.package-archive';
  return 'application/octet-stream';
}

export async function uploadToObjectStorage(params: {
  buffer: Buffer;
  folder: string;
  filename: string;
  mimeType: string;
}): Promise<{ objectKey: string; publicUrl: string; bucket: string }> {
  const { config, status } = resolveS3Config();
  if (!config) {
    throw new ObjectStorageNotConfiguredError(status.missingVars);
  }

  const cleanFolder = params.folder.replace(/[^a-z0-9_-]/gi, '').slice(0, 32) || 'general';
  const uniquePrefix = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  const objectKey = `renzu/${cleanFolder}/${uniquePrefix}-${params.filename}`;

  const client = getS3Client(config);
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: objectKey,
      Body: params.buffer,
      ContentType: params.mimeType,
      CacheControl: 'public, max-age=31536000, immutable',
    })
  );

  const publicUrl = buildPublicUrlForKey(config, objectKey);

  return {
    objectKey,
    publicUrl,
    bucket: config.bucket,
  };
}

export async function listObjectStorageObjects(options?: {
  prefix?: string;
  maxItems?: number;
}): Promise<{ bucket: string; items: ObjectStorageListedItem[] }> {
  const { config, status } = resolveS3Config();
  if (!config) {
    throw new ObjectStorageNotConfiguredError(status.missingVars);
  }

  const client = getS3Client(config);
  const maxItems = Math.max(1, Math.min(500, options?.maxItems ?? 300));
  const items: ObjectStorageListedItem[] = [];
  let continuationToken: string | undefined;

  while (items.length < maxItems) {
    const res = await client.send(
      new ListObjectsV2Command({
        Bucket: config.bucket,
        Prefix: options?.prefix || undefined,
        MaxKeys: Math.min(200, maxItems - items.length),
        ContinuationToken: continuationToken,
      })
    );

    const contents = res.Contents || [];
    for (const obj of contents) {
      const key = obj.Key || '';
      if (!key || key.endsWith('/') || key.includes('/_verify/') || key.startsWith('_verify/')) {
        continue;
      }
      const segments = key.split('/').filter(Boolean);
      const rawFilename = segments[segments.length - 1] || 'asset';
      // Strip timestamp-hex prefix if uploaded by RENZU for a cleaner display name
      const cleanOriginal = rawFilename.replace(/^\d{10,}-[a-f0-9]{8,}-/i, '') || rawFilename;
      let folder = 'cloudflare-r2';
      if (segments[0] === 'renzu' && segments.length >= 3) {
        folder = segments[1];
      } else if (segments.length >= 2) {
        folder = segments[0];
      }
      items.push({
        objectKey: key,
        filename: cleanOriginal,
        folder: folder.replace(/[^a-z0-9_-]/gi, '').slice(0, 32) || 'general',
        mimeType: inferMimeTypeFromKey(key),
        sizeBytes: Number(obj.Size || 0),
        publicUrl: buildPublicUrlForKey(config, key),
        lastModified: obj.LastModified ? obj.LastModified.toISOString() : null,
      });
      if (items.length >= maxItems) break;
    }

    if (!res.IsTruncated || !res.NextContinuationToken) break;
    continuationToken = res.NextContinuationToken;
  }

  items.sort((a, b) => {
    const ta = a.lastModified ? Date.parse(a.lastModified) : 0;
    const tb = b.lastModified ? Date.parse(b.lastModified) : 0;
    return tb - ta;
  });

  return { bucket: config.bucket, items };
}

export async function deleteFromObjectStorage(objectKey: string): Promise<void> {
  if (!objectKey) return;
  const { config } = resolveS3Config();
  if (!config) return;
  const client = getS3Client(config);
  await client.send(
    new DeleteObjectCommand({
      Bucket: config.bucket,
      Key: objectKey,
    })
  );
}

export async function fetchFromObjectStorage(objectKey: string): Promise<{
  bytes: Buffer;
  contentType?: string;
} | null> {
  if (!objectKey) return null;
  const { config } = resolveS3Config();
  if (!config) return null;
  const client = getS3Client(config);
  const response = await client.send(
    new GetObjectCommand({
      Bucket: config.bucket,
      Key: objectKey,
    })
  );
  if (!response.Body) return null;
  const byteArray = await response.Body.transformToByteArray();
  return {
    bytes: Buffer.from(byteArray),
    contentType: response.ContentType,
  };
}

/**
 * Safely uploads a tiny temporary verification file to the configured S3/R2 bucket,
 * verifies S3 API retrieval and optional public URL retrieval, and deletes the temporary
 * file in a finally block. Never exposes credentials.
 */
export async function verifyObjectStorageConnection(): Promise<ObjectStorageVerificationResult> {
  const { config, status } = resolveS3Config();
  if (!config) {
    return {
      ok: false,
      bucket: status.bucket,
      region: status.region,
      endpointConfigured: status.endpointConfigured,
      endpointNormalized: false,
      endpointDomain: null,
      publicBaseUrlConfigured: status.publicBaseUrlConfigured,
      publicBaseUrlDomain: null,
      forcePathStyle: status.forcePathStyle,
      uploadOk: false,
      s3RetrieveOk: false,
      publicUrlOk: null,
      publicUrlStatus: null,
      publicUrlSamplePath: null,
      cleanupOk: false,
      error: `Missing environment variables: ${status.missingVars.join(', ')}`,
    };
  }

  const probePayload = `renzu-r2-verify-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  let uploadedKey = '';
  let uploadOk = false;
  let s3RetrieveOk = false;
  let publicUrlOk: boolean | null = null;
  let publicUrlStatus: number | null = null;
  let publicUrlSamplePath: string | null = null;
  let cleanupOk = false;
  let errorMessage: string | undefined;

  try {
    const uploaded = await uploadToObjectStorage({
      buffer: Buffer.from(probePayload, 'utf8'),
      folder: '_verify',
      filename: 'r2-healthcheck.txt',
      mimeType: 'text/plain',
    });
    uploadedKey = uploaded.objectKey;
    uploadOk = true;
    publicUrlSamplePath = uploaded.publicUrl
      ? `https://${maskDomain(uploaded.publicUrl)}/${uploaded.objectKey}`
      : null;

    // 1. Verify S3 GetObject retrieval
    const retrieved = await fetchFromObjectStorage(uploadedKey);
    s3RetrieveOk = Boolean(retrieved && retrieved.bytes.toString('utf8') === probePayload);
    if (!s3RetrieveOk) {
      errorMessage = 'S3 GetObject did not return matching payload content.';
    }

    // 2. Verify Public Base URL HTTP GET retrieval (if S3_PUBLIC_BASE_URL is configured)
    if (uploaded.publicUrl) {
      try {
        const res = await fetch(uploaded.publicUrl, { method: 'GET', cache: 'no-store' });
        publicUrlStatus = res.status;
        const body = await res.text();
        publicUrlOk = res.ok && body === probePayload;
        if (!publicUrlOk && !errorMessage) {
          errorMessage = `Public URL returned HTTP ${res.status} (expected 200 with matching content).`;
        }
      } catch (pubErr: any) {
        publicUrlOk = false;
        if (!errorMessage) {
          errorMessage = `Public URL fetch failed: ${pubErr?.message || String(pubErr)}`;
        }
      }
    }
  } catch (err: any) {
    const code = err?.Code || err?.code || err?.name || 'S3Error';
    const httpStatus = err?.$metadata?.httpStatusCode;
    errorMessage = `${code}${httpStatus ? ` (HTTP ${httpStatus})` : ''}: ${err?.message || String(err)}`;
  } finally {
    if (uploadedKey) {
      try {
        await deleteFromObjectStorage(uploadedKey);
        cleanupOk = true;
      } catch (delErr: any) {
        cleanupOk = false;
        if (!errorMessage) {
          errorMessage = `Cleanup DeleteObject failed: ${delErr?.message || String(delErr)}`;
        }
      }
    }
  }

  const ok =
    uploadOk &&
    s3RetrieveOk &&
    cleanupOk &&
    (config.publicBaseUrl ? publicUrlOk === true : true);

  return {
    ok,
    bucket: config.bucket,
    region: config.region,
    endpointConfigured: Boolean(config.endpoint),
    endpointNormalized: config.endpointNormalized,
    endpointDomain: maskDomain(config.endpoint),
    publicBaseUrlConfigured: Boolean(config.publicBaseUrl),
    publicBaseUrlDomain: maskDomain(config.publicBaseUrl),
    forcePathStyle: config.forcePathStyle,
    uploadOk,
    s3RetrieveOk,
    publicUrlOk,
    publicUrlStatus,
    publicUrlSamplePath,
    cleanupOk,
    ...(errorMessage ? { error: errorMessage } : {}),
  };
}

