/** Accept only same-origin paths or secure HTTP media URLs from the API. */
export function resolveSafeMediaUrl(value: string | null | undefined, baseUrl = typeof window !== 'undefined' ? window.location.href : 'https://localhost/'): string | null {
  if (!value?.trim()) return null;
  try {
    const resolved = new URL(value.trim(), baseUrl);
    const base = new URL(baseUrl);
    if (resolved.protocol !== 'https:' && resolved.origin !== base.origin) return null;
    if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') return null;
    if (resolved.username || resolved.password) return null;
    return resolved.href;
  } catch {
    return null;
  }
}

export function resolveYouTubeEmbedUrl(videoId: string | null | undefined): string | null {
  const id = videoId?.trim();
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  return `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0`;
}

export function releaseVideoElement(video: Pick<HTMLVideoElement, 'pause' | 'removeAttribute' | 'load'> | null): void {
  if (!video) return;
  video.pause();
  video.removeAttribute('src');
  video.load();
}
