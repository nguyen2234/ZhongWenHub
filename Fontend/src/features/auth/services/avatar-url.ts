const apiBase = (import.meta.env?.VITE_API_BASE_URL as string | undefined) || '/api/v1';

function apiOrigin(): string | null {
  try { return new URL(apiBase).origin; } catch { return typeof window !== 'undefined' ? window.location.origin : null; }
}

/** Accept only same-origin or configured-API images; uploaded avatar paths are allowlisted. */
export function resolveSafeAvatarUrl(value?: string | null): string | null {
  if (!value || typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || raw.startsWith('//') || raw.includes('\\') || /[\u0000-\u001f]/.test(raw)) return null;
  if (raw.startsWith('/')) {
    if (!raw.startsWith('/uploads/avatars/') || raw.split('/').some((part) => part === '..')) return null;
    const origin = apiOrigin();
    return origin ? new URL(raw, origin).toString() : raw;
  }
  try {
    const url = new URL(raw);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    const allowed = new Set([apiOrigin(), typeof window !== 'undefined' ? window.location.origin : null].filter(Boolean));
    return allowed.has(url.origin) ? url.toString() : null;
  } catch { return null; }
}
