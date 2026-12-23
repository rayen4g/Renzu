import { initializeApp, getApps, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';

function resolveClientFirebaseConfig(): FirebaseOptions | null {
  const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY || '').trim();
  const authDomain = (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim();
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const appId = (import.meta.env.VITE_FIREBASE_APP_ID || '').trim();

  if (apiKey && authDomain && projectId) {
    return {
      apiKey,
      authDomain,
      projectId,
      ...(appId ? { appId } : {}),
    };
  }

  return null;
}

const config = resolveClientFirebaseConfig();
let resolvedAuth: Auth | null = null;
let resolvedProvider: GoogleAuthProvider | null = null;

if (config) {
  const app = getApps().length ? getApps()[0] : initializeApp(config);
  resolvedAuth = getAuth(app);
  resolvedProvider = new GoogleAuthProvider();
}

export const auth = resolvedAuth;
export const googleAuthProvider = resolvedProvider;
export const isFirebaseClientEnabled = Boolean(resolvedAuth && resolvedProvider);
