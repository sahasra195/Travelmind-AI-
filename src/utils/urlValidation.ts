export function isSafeImageUrl(value: string | null | undefined): boolean {
  if (value === null || value === undefined || value === '') {
    return true;
  }
  const trimmed = value.trim();
  if (trimmed.startsWith('/src/assets/')) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeImageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  return isSafeImageUrl(value) ? value.trim() : null;
}

export function isSafeExternalHttpUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeExternalHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  return isSafeExternalHttpUrl(value) ? value.trim() : null;
}

export function isSafeDataImageUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
}

