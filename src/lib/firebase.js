import { getApps, initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.appId,
);

let app = null;
let db = null;
let auth = null;
let authPromise = null;
let lastAuthError = null;

if (isFirebaseConfigured) {
  try {
    app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    db = getFirestore(app);
    auth = getAuth(app);
  } catch (err) {
    lastAuthError =
      err?.message || 'Firebase unavailable on this browser — using local storage.';
    app = null;
    db = null;
    auth = null;
  }
}

export function getLastFirebaseAuthError() {
  return lastAuthError;
}

/**
 * Ensures an anonymous (or signed-in) Firebase Auth user exists without ever
 * throwing an uncaught rejection on restricted mobile networks or WebViews.
 */
export async function ensureFirebaseSession() {
  if (!auth) return null;
  if (!authPromise) {
    authPromise = (async () => {
      try {
        if (typeof auth.authStateReady === 'function') {
          await auth.authStateReady();
        }
        const user =
          auth.currentUser || (await signInAnonymously(auth)).user;
        if (user && typeof user.getIdToken === 'function') {
          await user.getIdToken();
        }
        lastAuthError = null;
        return user;
      } catch (err) {
        lastAuthError = err?.code
          ? `${err.code}: ${err.message || 'Anonymous sign-in failed'}`
          : err?.message || 'Firebase anonymous sign-in failed';
        return null;
      } finally {
        authPromise = null;
      }
    })();
  }
  return authPromise;
}

export function stripUndefinedFields(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefinedFields(item));
  }
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      clean[k] = v && typeof v === 'object' ? stripUndefinedFields(v) : v;
    }
  }
  return clean;
}

export { app, auth, db };
