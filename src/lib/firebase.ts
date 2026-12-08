import { initializeApp } from 'firebase/app';
import {
  type Auth,
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';

interface ClientFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  measurementId?: string;
}

const localConfigModules = import.meta.glob('../../firebase-applet-config.json', {
  eager: true,
}) as Record<string, { default?: Partial<ClientFirebaseConfig> }>;

const fileConfig: Partial<ClientFirebaseConfig> =
  Object.values(localConfigModules)[0]?.default ?? {};

const resolvedConfig: ClientFirebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY || fileConfig.apiKey || '').trim(),
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || fileConfig.authDomain || '').trim(),
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID || fileConfig.projectId || '').trim(),
  storageBucket: (
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    fileConfig.storageBucket ||
    ''
  ).trim(),
  messagingSenderId: (
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    fileConfig.messagingSenderId ||
    ''
  ).trim(),
  appId: (import.meta.env.VITE_FIREBASE_APP_ID || fileConfig.appId || '').trim(),
  measurementId: (
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID ||
    fileConfig.measurementId ||
    ''
  ).trim(),
};

export const isFirebaseConfigured = Boolean(resolvedConfig.apiKey && resolvedConfig.projectId);

let initializedAuth: Auth | null = null;
if (isFirebaseConfigured) {
  const app = initializeApp(resolvedConfig);
  initializedAuth = getAuth(app);
  void setPersistence(initializedAuth, browserLocalPersistence).catch(() => {
    // Fallback to default in-memory/session persistence if browser storage is restricted
  });
}

export const auth: Auth | null = initializedAuth;

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const firebaseProjectConfig = {
  projectId: resolvedConfig.projectId,
  authDomain: resolvedConfig.authDomain,
};
