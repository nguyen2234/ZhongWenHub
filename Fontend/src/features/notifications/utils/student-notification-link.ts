/** Accept only same-app Student destinations for notification deep links. */
export const getSafeStudentNotificationPath = (linkUrl?: string | null): string | null => {
  const raw = linkUrl?.trim();
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\') || /[\u0000-\u001f]/.test(raw)) return null;

  try {
    const parsed = new URL(raw, 'https://student.invalid');
    if (parsed.origin !== 'https://student.invalid') return null;
    const pathname = decodeURIComponent(parsed.pathname);
    const allowed =
      /^\/(dashboard|learning-path|vocabulary|grammar|practice|mock-exams|games|packages|learning-results|subscription|support|ai-tutor|ai-live|conversation|ai-grading|ai-analytics|diagnostic-assessment|progress|leaderboard|achievements|profile|settings|notifications)\/?$/.test(pathname) ||
      /^\/(classes|videos|lesson)(\/[A-Za-z0-9_-]+){0,2}\/?$/.test(pathname) ||
      /^\/homework(\/[A-Za-z0-9_-]+){0,3}\/?$/.test(pathname);
    return allowed ? `${parsed.pathname}${parsed.search}${parsed.hash}` : null;
  } catch {
    return null;
  }
};
