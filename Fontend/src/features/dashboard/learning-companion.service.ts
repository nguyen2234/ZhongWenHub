import { httpClient } from '../../core/api/client/http-client';

export interface LearningCompanionRecommendation {
  id: string;
  priority: number;
  category: string;
  title: string;
  reason: string;
  targetRoute: string;
}

export interface LearningCompanionResponse {
  source: string;
  aiEnhanced: boolean;
  aiUnavailableReason: string | null;
  greeting: string;
  adviceSummary: string;
  generatedAtUtc: string;
  recommendations: LearningCompanionRecommendation[];
}

const ALLOWED_ROUTES = new Set(['/homework', '/vocabulary', '/learning-path', '/mock-exams', '/classes']);

/** Only return known same-app paths; normalize the backend's legacy class path. */
export function safeCompanionRoute(raw: string): string | null {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return null;
  try {
    const url = new URL(raw, 'https://zhongwenhub.invalid');
    if (url.origin !== 'https://zhongwenhub.invalid' || url.hash || url.username || url.password) return null;
    if (url.pathname === '/my-classes') url.pathname = '/classes';
    if (url.pathname === '/lesson/focus') {
      const id = url.searchParams.get('id');
      if (!id || !/^[\w-]{1,80}$/.test(id)) return null;
      return `/lesson/focus?id=${encodeURIComponent(id)}`;
    }
    if (!ALLOWED_ROUTES.has(url.pathname)) return null;
    const query = new URLSearchParams();
    if (url.pathname === '/vocabulary' && url.searchParams.get('mode') === 'flashcard') query.set('mode', 'flashcard');
    if (url.pathname === '/learning-path') {
      const level = url.searchParams.get('level');
      if (url.searchParams.get('mode') === 'hsk') query.set('mode', 'hsk');
      if (level && /^[1-6]$/.test(level)) query.set('level', level);
    }
    return `${url.pathname}${query.size ? `?${query.toString()}` : ''}`;
  } catch { return null; }
}

export const learningCompanionService = {
  getRecommendations(signal?: AbortSignal): Promise<LearningCompanionResponse> {
    return httpClient.get<LearningCompanionResponse>('/ai-companion/recommendations', { signal });
  },
};
