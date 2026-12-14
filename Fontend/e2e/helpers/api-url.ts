/** Build API URLs from the configured browser origin so tokens follow its isolated Vite proxy. */
export function apiBaseUrl(): string {
  const origin = new URL(process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173').origin;
  if (new URL(origin).port === '5000') {
    throw new Error('E2E API requests must use the isolated frontend proxy, never the shared API port 5000.');
  }
  return `${origin}/api/v1`;
}

export function apiUrl(path: string): string {
  return `${apiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
}
