import { auth } from '../lib/firebase.ts';

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly retryable: boolean;

  constructor(message: string, status: number, code?: string, retryable = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

function sanitizeErrorText(rawMessage: unknown, status: number): string {
  if (typeof rawMessage !== 'string' || !rawMessage.trim()) {
    if (status === 503) {
      return 'The service is temporarily busy due to high demand. Please try again in a few moments.';
    }
    if (status === 429) {
      return 'Too many requests right now. Please wait a few seconds and try again.';
    }
    if (status === 504 || status === 408) {
      return 'The request took longer than expected. Please try again.';
    }
    return `Unable to complete request (${status}). Please try again.`;
  }

  const trimmed = rawMessage.trim();
  const looksLikeJsonOrHtml =
    trimmed.startsWith('{') ||
    trimmed.startsWith('[') ||
    trimmed.startsWith('<') ||
    trimmed.includes('UNAVAILABLE') ||
    trimmed.includes('RESOURCE_EXHAUSTED') ||
    trimmed.includes('GEMINI_API_KEY');

  if (!looksLikeJsonOrHtml) {
    return trimmed;
  }

  if (status === 429 || trimmed.includes('RESOURCE_EXHAUSTED')) {
    return 'Our AI planner is temporarily busy. Please wait a few seconds and try again.';
  }
  if (status === 504 || status === 408 || trimmed.toUpperCase().includes('TIMEOUT')) {
    return 'The request timed out while waiting for the AI service. Please try again.';
  }
  return 'Our AI travel service is temporarily busy due to high demand. Please click Try Again in a moment.';
}

async function getAuthHeaders(forceRefresh = false): Promise<Record<string, string>> {
  const user = auth?.currentUser;
  if (!user) {
    throw new ApiError('Please sign in to access this feature.', 401, 'AUTH_REQUIRED', false);
  }
  const token = await user.getIdToken(forceRefresh);
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function fetchJsonWithAuth<T>(
  url: string,
  init: RequestInit,
  authenticated: boolean
): Promise<T> {
  const buildHeaders = async (forceRefresh = false): Promise<Record<string, string>> => {
    const base =
      init.body !== undefined ? { 'Content-Type': 'application/json' } : ({} as Record<string, string>);
    if (!authenticated) return base;
    return { ...base, ...(await getAuthHeaders(forceRefresh)) };
  };

  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: await buildHeaders(false) });
  } catch {
    throw new ApiError(
      'Unable to reach the TravelMind AI server. Please check your connection and try again.',
      0,
      'NETWORK_ERROR',
      true
    );
  }

  if (authenticated && res.status === 401 && auth?.currentUser) {
    try {
      res = await fetch(url, { ...init, headers: await buildHeaders(true) });
    } catch {
      throw new ApiError(
        'Unable to reach the TravelMind AI server. Please check your connection and try again.',
        0,
        'NETWORK_ERROR',
        true
      );
    }
  }

  const data = (await res.json().catch(() => ({}))) as {
    error?: unknown;
    code?: string;
    retryable?: boolean;
  };
  if (!res.ok) {
    const cleanMsg = sanitizeErrorText(data.error, res.status);
    throw new ApiError(
      cleanMsg,
      res.status,
      typeof data.code === 'string' ? data.code : undefined,
      Boolean(data.retryable)
    );
  }
  return data as T;
}

export async function apiGet<T>(url: string, authenticated = false): Promise<T> {
  return fetchJsonWithAuth<T>(url, { method: 'GET' }, authenticated);
}

export async function apiPost<T>(
  url: string,
  body: unknown,
  authenticated = true,
  signal?: AbortSignal
): Promise<T> {
  return fetchJsonWithAuth<T>(
    url,
    { method: 'POST', body: JSON.stringify(body), ...(signal ? { signal } : {}) },
    authenticated
  );
}

export async function apiPatch<T>(url: string, body: unknown): Promise<T> {
  return fetchJsonWithAuth<T>(
    url,
    { method: 'PATCH', body: JSON.stringify(body) },
    true
  );
}

export async function apiPut<T>(url: string, body: unknown): Promise<T> {
  return fetchJsonWithAuth<T>(
    url,
    { method: 'PUT', body: JSON.stringify(body) },
    true
  );
}

export async function apiDelete<T>(url: string): Promise<T> {
  return fetchJsonWithAuth<T>(url, { method: 'DELETE' }, true);
}
