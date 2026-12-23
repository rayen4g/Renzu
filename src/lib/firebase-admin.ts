import fs from 'fs';
import path from 'path';
import type { Auth } from 'firebase-admin/auth';

function resolveFirebaseProjectId(): string | null {
  const envProjectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  if (envProjectId) return envProjectId;

  // Optional fallback for environments that provide firebase-applet-config.json
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
      if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        return parsed.projectId.trim();
      }
    }
  } catch {
    // Firebase Admin is optional; ignore malformed or absent local config
  }

  return null;
}

const projectId = resolveFirebaseProjectId();
let resolvedAdminAuth: Auth | null = null;

// Loaded only when Google sign-in is configured: the SDK fails to load on some hosts
// (ERR_REQUIRE_ESM on Vercel) and must never take the whole server down with it.
if (projectId && (process.env.ADMIN_ALLOWED_EMAILS || '').trim()) {
  try {
    const { initializeApp, getApps } = await import('firebase-admin/app');
    const { getAuth } = await import('firebase-admin/auth');
    if (!getApps().length) {
      initializeApp({ projectId });
    }
    resolvedAdminAuth = getAuth();
  } catch (error) {
    console.warn('[RENZU Auth Warning] Failed to initialize optional Firebase Admin SDK:', error);
    resolvedAdminAuth = null;
  }
}

export const adminAuth: Auth | null = resolvedAdminAuth;
export const isFirebaseAdminEnabled = Boolean(resolvedAdminAuth);
