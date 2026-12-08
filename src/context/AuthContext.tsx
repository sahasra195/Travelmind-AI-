import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  type Auth,
  type User,
  createUserWithEmailAndPassword,
  deleteUser,
  getRedirectResult,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';

function requireFirebaseAuth(): Auth {
  if (!auth) {
    throw new Error(
      'Firebase Authentication is not configured. Add VITE_FIREBASE_* environment variables or a local firebase-applet-config.json file.'
    );
  }
  return auth;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  syncError: string | null;
  redirectError: unknown | null;
  clearRedirectError: () => void;
  signInWithGoogle: () => Promise<'signed_in' | 'redirecting'>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [redirectError, setRedirectError] = useState<unknown | null>(null);
  const [, setProfileRevision] = useState(0);
  const lastSyncedUidRef = useRef<string | null>(null);
  const signingUpRef = useRef(false);

  const syncAccountToBackend = async (firebaseUser: User, explicitDisplayName?: string) => {
    try {
      const token = await firebaseUser.getIdToken(Boolean(explicitDisplayName));
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(
          explicitDisplayName ? { displayName: explicitDisplayName } : {}
        ),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setSyncError(body.error || 'Account signed in, but profile sync failed.');
        return;
      }
      lastSyncedUidRef.current = firebaseUser.uid;
      setSyncError(null);
    } catch {
      setSyncError('Account signed in, but unable to reach backend profile service.');
    }
  };

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }

    const firebaseAuth = auth;
    let active = true;
    let authStateReady = false;
    let redirectChecked = false;

    const finishLoading = () => {
      if (active && authStateReady && redirectChecked) {
        setLoading(false);
      }
    };

    void getRedirectResult(firebaseAuth)
      .then(async (result) => {
        if (!active) return;
        if (result?.user) {
          setUser(result.user);
          await syncAccountToBackend(result.user);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setRedirectError(err);
        }
      })
      .finally(() => {
        redirectChecked = true;
        finishLoading();
      });

    const unsubscribe = onAuthStateChanged(firebaseAuth, (firebaseUser) => {
      if (!active) return;
      setUser(firebaseUser);
      authStateReady = true;
      finishLoading();

      if (!firebaseUser) {
        lastSyncedUidRef.current = null;
        setSyncError(null);
      } else if (!signingUpRef.current && lastSyncedUidRef.current !== firebaseUser.uid) {
        void syncAccountToBackend(firebaseUser);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = async (): Promise<'signed_in' | 'redirecting'> => {
    const firebaseAuth = requireFirebaseAuth();
    setRedirectError(null);
    try {
      const cred = await signInWithPopup(firebaseAuth, googleAuthProvider);
      await syncAccountToBackend(cred.user);
      return 'signed_in';
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-browser'
      ) {
        await signInWithRedirect(firebaseAuth, googleAuthProvider);
        return 'redirecting';
      }
      throw err;
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    const firebaseAuth = requireFirebaseAuth();
    setRedirectError(null);
    const cred = await signInWithEmailAndPassword(firebaseAuth, email, password);
    await syncAccountToBackend(cred.user);
  };

  const signUpWithEmail = async (name: string, email: string, password: string) => {
    const firebaseAuth = requireFirebaseAuth();
    setRedirectError(null);
    const trimmedName = name.trim();
    signingUpRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(firebaseAuth, email, password);
      if (trimmedName) {
        await updateProfile(cred.user, { displayName: trimmedName });
        await cred.user.reload();
        setUser(firebaseAuth.currentUser || cred.user);
        setProfileRevision((n) => n + 1);
      }
      await syncAccountToBackend(firebaseAuth.currentUser || cred.user, trimmedName || undefined);
    } finally {
      signingUpRef.current = false;
    }
  };

  const sendPasswordReset = async (email: string) => {
    const firebaseAuth = requireFirebaseAuth();
    await sendPasswordResetEmail(firebaseAuth, email);
  };

  const updateDisplayName = async (displayName: string) => {
    const firebaseAuth = requireFirebaseAuth();
    const trimmed = displayName.trim();
    if (!firebaseAuth.currentUser || !trimmed) return;
    await updateProfile(firebaseAuth.currentUser, { displayName: trimmed });
    await firebaseAuth.currentUser.reload();
    setUser(firebaseAuth.currentUser);
    setProfileRevision((n) => n + 1);
  };

  const deleteAccount = async () => {
    const firebaseAuth = requireFirebaseAuth();
    const current = firebaseAuth.currentUser;
    if (!current) {
      throw new Error('Please sign in first.');
    }
    const token = await current.getIdToken(true);
    const res = await fetch('/api/profile', {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body.error || 'Unable to delete account records.');
    }

    if (!body.firebaseDeleted) {
      try {
        await deleteUser(current);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code === 'auth/requires-recent-login') {
          await signOut(firebaseAuth);
          lastSyncedUidRef.current = null;
          return;
        }
        throw err;
      }
    }

    lastSyncedUidRef.current = null;
    setSyncError(null);
    await signOut(firebaseAuth).catch(() => {});
  };

  const logout = async () => {
    lastSyncedUidRef.current = null;
    setSyncError(null);
    setRedirectError(null);
    if (auth) {
      await signOut(auth);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        syncError,
        redirectError,
        clearRedirectError: () => setRedirectError(null),
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        updateDisplayName,
        deleteAccount,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
