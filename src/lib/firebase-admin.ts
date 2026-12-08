import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getServerFirebaseConfig } from './firebase-config.server.ts';

const firebaseConfig = getServerFirebaseConfig();

if (!getApps().length) {
  if (firebaseConfig.projectId) {
    initializeApp({
      projectId: firebaseConfig.projectId,
    });
  } else {
    initializeApp();
  }
}

export const adminAuth: Auth = getAuth();
