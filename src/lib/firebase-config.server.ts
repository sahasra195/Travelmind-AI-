import fs from 'node:fs';
import path from 'node:path';

export interface ServerFirebaseConfig {
  projectId: string;
  apiKey: string;
  authDomain: string;
  appId: string;
  storageBucket: string;
  messagingSenderId: string;
  measurementId: string;
  firestoreDatabaseId: string;
  oAuthClientId: string;
  recaptchaSiteKey: string;
}

let cachedConfig: ServerFirebaseConfig | null = null;

function readLocalConfigFile(): Partial<ServerFirebaseConfig> {
  try {
    const filePath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(filePath)) return {};
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerFirebaseConfig>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getServerFirebaseConfig(): ServerFirebaseConfig {
  if (cachedConfig) return cachedConfig;

  const fileCfg = readLocalConfigFile();

  cachedConfig = {
    projectId: (
      process.env.FIREBASE_PROJECT_ID ||
      process.env.VITE_FIREBASE_PROJECT_ID ||
      fileCfg.projectId ||
      ''
    ).trim(),
    apiKey: (
      process.env.FIREBASE_API_KEY ||
      process.env.VITE_FIREBASE_API_KEY ||
      fileCfg.apiKey ||
      ''
    ).trim(),
    authDomain: (
      process.env.FIREBASE_AUTH_DOMAIN ||
      process.env.VITE_FIREBASE_AUTH_DOMAIN ||
      fileCfg.authDomain ||
      ''
    ).trim(),
    appId: (
      process.env.FIREBASE_APP_ID ||
      process.env.VITE_FIREBASE_APP_ID ||
      fileCfg.appId ||
      ''
    ).trim(),
    storageBucket: (
      process.env.FIREBASE_STORAGE_BUCKET ||
      process.env.VITE_FIREBASE_STORAGE_BUCKET ||
      fileCfg.storageBucket ||
      ''
    ).trim(),
    messagingSenderId: (
      process.env.FIREBASE_MESSAGING_SENDER_ID ||
      process.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
      fileCfg.messagingSenderId ||
      ''
    ).trim(),
    measurementId: (
      process.env.FIREBASE_MEASUREMENT_ID ||
      process.env.VITE_FIREBASE_MEASUREMENT_ID ||
      fileCfg.measurementId ||
      ''
    ).trim(),
    firestoreDatabaseId: (
      process.env.FIREBASE_DATABASE_ID ||
      fileCfg.firestoreDatabaseId ||
      ''
    ).trim(),
    oAuthClientId: (
      process.env.FIREBASE_OAUTH_CLIENT_ID ||
      process.env.VITE_FIREBASE_OAUTH_CLIENT_ID ||
      fileCfg.oAuthClientId ||
      ''
    ).trim(),
    recaptchaSiteKey: (
      process.env.FIREBASE_RECAPTCHA_SITE_KEY ||
      fileCfg.recaptchaSiteKey ||
      ''
    ).trim(),
  };

  return cachedConfig;
}
