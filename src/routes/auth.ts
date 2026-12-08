import { Router } from 'express';
import { getServerFirebaseConfig } from '../lib/firebase-config.server.ts';

const router = Router();

interface AuthStatusCache {
  checkedAt: number;
  emailPasswordEnabled: boolean;
  providerCheckMessage: string;
  authorizedDomains: string[];
}

let statusCache: AuthStatusCache | null = null;
const ENABLED_CACHE_TTL_MS = 60 * 1000;
const DISABLED_CACHE_TTL_MS = 5 * 1000;

async function fetchAuthorizedDomains(apiKey: string): Promise<string[]> {
  if (!apiKey) return [];
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects?key=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) return [];
    const data = (await res.json().catch(() => ({}))) as { authorizedDomains?: string[] };
    return Array.isArray(data.authorizedDomains) ? data.authorizedDomains : [];
  } catch {
    return [];
  }
}

async function probeEmailPasswordStatus(forceRefresh = false): Promise<AuthStatusCache> {
  const firebaseConfig = getServerFirebaseConfig();
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
    return {
      checkedAt: Date.now(),
      emailPasswordEnabled: false,
      providerCheckMessage:
        'Firebase client configuration is not set yet. Configure VITE_FIREBASE_* environment variables or copy firebase-applet-config.example.json to firebase-applet-config.json.',
      authorizedDomains: [],
    };
  }

  const ttl = statusCache?.emailPasswordEnabled ? ENABLED_CACHE_TTL_MS : DISABLED_CACHE_TTL_MS;
  if (!forceRefresh && statusCache && Date.now() - statusCache.checkedAt < ttl) {
    return statusCache;
  }

  let emailPasswordEnabled = false;
  let providerCheckMessage = 'Unable to verify Email/Password provider status.';
  const syntheticProbeCredential = ['probe', Date.now().toString(36), 'noop'].join('-');

  const [authorizedDomains, signInProbe] = await Promise.all([
    fetchAuthorizedDomains(firebaseConfig.apiKey),
    fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'provider-check@invalid.travelmind.local',
          password: syntheticProbeCredential,
          returnSecureToken: false,
        }),
        signal: AbortSignal.timeout(5000),
      }
    )
      .then(async (r) => ({
        ok: r.ok,
        data: (await r.json().catch(() => ({}))) as { error?: { message?: string } },
      }))
      .catch(() => null),
  ]);

  if (!signInProbe) {
    emailPasswordEnabled = false;
    providerCheckMessage = 'Could not reach Firebase Auth identity service.';
  } else {
    const msg = signInProbe.data?.error?.message || '';
    if (msg === 'PASSWORD_LOGIN_DISABLED' || msg === 'OPERATION_NOT_ALLOWED') {
      emailPasswordEnabled = false;
      providerCheckMessage =
        'Email/Password sign-in is currently disabled in Firebase Console for this project.';
    } else if (
      msg === 'EMAIL_NOT_FOUND' ||
      msg === 'INVALID_LOGIN_CREDENTIALS' ||
      msg === 'INVALID_PASSWORD' ||
      signInProbe.ok
    ) {
      emailPasswordEnabled = true;
      providerCheckMessage = 'Email/Password sign-in is enabled.';
    } else {
      emailPasswordEnabled = false;
      providerCheckMessage = msg ? `Firebase Auth status: ${msg}` : providerCheckMessage;
    }
  }

  statusCache = {
    checkedAt: Date.now(),
    emailPasswordEnabled,
    providerCheckMessage,
    authorizedDomains,
  };
  return statusCache;
}

router.get('/status', async (req, res) => {
  const firebaseConfig = getServerFirebaseConfig();
  const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
  const probe = await probeEmailPasswordStatus(forceRefresh);
  const rawHost = (req.get('x-forwarded-host') || req.get('host') || '')
    .split(',')[0]
    .trim()
    .split(':')[0];
  const requestHost = /^[a-z0-9.-]{1,253}$/i.test(rawHost) ? rawHost : '';
  const currentHostAuthorized =
    !requestHost ||
    requestHost === 'localhost' ||
    requestHost === '127.0.0.1' ||
    probe.authorizedDomains.some((d) => d.toLowerCase() === requestHost.toLowerCase());

  const projectSlug = firebaseConfig.projectId || '_';

  res.json({
    configured: Boolean(firebaseConfig.apiKey && firebaseConfig.projectId),
    projectId: firebaseConfig.projectId,
    authDomain: firebaseConfig.authDomain,
    googleSignInConfigured: Boolean(firebaseConfig.oAuthClientId),
    emailPasswordEnabled: probe.emailPasswordEnabled,
    providerCheckMessage: probe.providerCheckMessage,
    authorizedDomains: probe.authorizedDomains,
    currentHostAuthorized,
    consoleProvidersUrl: `https://console.firebase.google.com/project/${projectSlug}/authentication/providers`,
    consoleSettingsUrl: `https://console.firebase.google.com/project/${projectSlug}/authentication/settings`,
  });
});

export default router;
