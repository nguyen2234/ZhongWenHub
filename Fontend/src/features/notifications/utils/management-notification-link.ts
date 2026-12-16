/** Restrict management notification navigation to internal workspace routes. */
export function getSafeManagementNotificationPath(linkUrl?: string | null): string | null {
  const raw = linkUrl?.trim();
  if (!raw || !raw.startsWith('/management/') || raw.includes('\\') || /[\u0000-\u001f]/.test(raw)) return null;
  const path = raw.split(/[?#]/, 1)[0];
  if (!/^\/management\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\/?$/.test(path)) return null;
  try {
    const parsed = new URL(raw, 'https://management.invalid');
    if (parsed.origin !== 'https://management.invalid') return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}
