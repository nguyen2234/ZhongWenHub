import type { LearningVideo, LearningVideoQuery, PagedVideoResponse } from '../types/video-learning.types';
import { authTokenService } from '../../../core/api/client/auth-token.service';

function getApiUrl(endpoint: string): string {
  const base = (import.meta.env?.VITE_API_BASE_URL as string) || '/api/v1';
  const cleanBase = base.replace(/\/+$/, '');
  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  return `${cleanBase}/${cleanEndpoint}`;
}

function getAuthHeaders(): HeadersInit {
  const token = authTokenService.getAccessToken();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export class VideoLearningService {
  public async fetchLearningData(id: string): Promise<{ subtitles: Array<{ id: string; order: number; startMs: number; endMs: number; chineseText: string; pinyin: string | null; vietnameseText: string | null; vocabularyId: string | null; vocabularyHanzi: string | null; vocabularyPinyin: string | null; vocabularyMeaningVi: string | null }>; progress: { positionSeconds: number; viewedSeconds: number; isCompleted: boolean } | null }> {
    const response = await fetch(getApiUrl(`/videos/${encodeURIComponent(id)}/learning-data`), { headers: getAuthHeaders() });
    if (!response.ok) throw new Error(`Không tải được phụ đề và tiến độ (${response.status}).`);
    return response.json();
  }

  public async saveProgress(id: string, positionSeconds: number, viewedDeltaSeconds: number, markCompleted = false) {
    const response = await fetch(getApiUrl(`/videos/${encodeURIComponent(id)}/progress`), {
      method: 'PUT', headers: getAuthHeaders(), body: JSON.stringify({ positionSeconds, viewedDeltaSeconds, markCompleted }),
    });
    if (!response.ok) throw new Error(`Không lưu được tiến độ (${response.status}).`);
    return response.json() as Promise<{ positionSeconds: number; viewedSeconds: number; isCompleted: boolean }>;
  }

  /**
   * Fetch paginated list of published learning videos with search and filters
   */
  public async fetchVideos(query: LearningVideoQuery = {}): Promise<PagedVideoResponse> {
    const params = new URLSearchParams();

    if (query.page && query.page > 0) {
      params.append('page', String(query.page));
    }
    if (query.pageSize && query.pageSize > 0) {
      params.append('pageSize', String(query.pageSize));
    }
    if (query.search?.trim()) {
      params.append('search', query.search.trim());
    }
    if (query.hskLevel && query.hskLevel !== 'all') {
      params.append('hskLevel', String(query.hskLevel));
    }
    if (query.topic && query.topic !== 'all') {
      params.append('topic', query.topic.trim());
    }
    if (query.sourceType && query.sourceType !== 'all') {
      params.append('sourceType', query.sourceType.trim());
    }

    const queryString = params.toString();
    const endpoint = queryString ? `/videos?${queryString}` : '/videos';

    const response = await fetch(getApiUrl(endpoint), {
      method: 'GET',
      headers: getAuthHeaders(),
    });

    if (response.status === 401) {
      throw new Error('Yêu cầu đăng nhập để xem danh sách video (401)');
    }
    if (response.status === 403) {
      throw new Error('Bạn không có quyền truy cập danh sách video (403)');
    }
    if (!response.ok) {
      throw new Error(`Lỗi tải danh sách video (${response.status}): ${response.statusText}`);
    }

    const data = await response.json();
    if (!data || typeof data !== 'object' || !Array.isArray(data.items)) {
      throw new Error('Dữ liệu danh sách video từ máy chủ không hợp lệ.');
    }

    const rawItems: any[] = data.items;
    const items: LearningVideo[] = rawItems.map((item) => {
      if (!item || typeof item !== 'object' || !item.id || typeof item.title !== 'string') {
        throw new Error('Cấu trúc video trong danh sách từ máy chủ không hợp lệ.');
      }
      return {
        ...item,
        youtubeVideoId: item.youtubeVideoId ?? item.youTubeVideoId ?? null,
        durationFormatted: item.durationFormatted ?? VideoLearningService.formatDuration(item.durationSeconds ?? 0),
        transcriptPdfPath: item.transcriptPdfPath ?? null,
        transcriptPdfName: item.transcriptPdfName ?? null,
        transcriptPdfSizeBytes: item.transcriptPdfSizeBytes ?? null,
        transcriptPdfUrl: item.transcriptPdfUrl ?? null,
        viewCount: typeof item.viewCount === 'number' ? item.viewCount : 0,
      };
    });

    return {
      items,
      totalItems: typeof data.totalItems === 'number' ? data.totalItems : items.length,
      page: data.page ?? data.pageNumber ?? 1,
      pageNumber: data.pageNumber ?? data.page ?? 1,
      pageSize: data.pageSize ?? 12,
      totalPages: typeof data.totalPages === 'number' ? data.totalPages : (items.length > 0 ? 1 : 0),
      hasPreviousPage: !!data.hasPreviousPage,
      hasNextPage: !!data.hasNextPage,
    };
  }

  /**
   * Format duration seconds to MM:SS or HH:MM:SS
   */
  public static formatDuration(seconds: number): string {
    const s = Math.max(0, seconds || 0);
    const hours = Math.floor(s / 3600);
    const minutes = Math.floor((s % 3600) / 60);
    const remainingSeconds = s % 60;
    if (hours > 0) {
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
    }
    return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
  }

  /**
   * Fetch single video detail by ID
   */
  public async fetchVideoById(id: string): Promise<LearningVideo | null> {
    const cleanId = id?.trim();
    if (!cleanId) {
      return null;
    }

    const response = await fetch(getApiUrl(`/videos/${encodeURIComponent(cleanId)}`), {
      method: 'GET',
      headers: getAuthHeaders(),
    });

    if (response.status === 404) {
      return null;
    }
    if (response.status === 401) {
      throw new Error('Yêu cầu đăng nhập để xem bài học video này (401)');
    }
    if (response.status === 403) {
      throw new Error('Bạn không có quyền truy cập video này (403)');
    }
    if (!response.ok) {
      throw new Error(`Lỗi máy chủ khi tải video (${response.status})`);
    }

    const item = await response.json();
    if (!item || typeof item !== 'object' || !item.id || typeof item.title !== 'string') {
      throw new Error('Dữ liệu bài học video từ máy chủ không hợp lệ.');
    }

    return {
      ...item,
      youtubeVideoId: item.youtubeVideoId ?? item.youTubeVideoId ?? null,
      durationFormatted: item.durationFormatted ?? VideoLearningService.formatDuration(item.durationSeconds ?? 0),
      transcriptPdfPath: item.transcriptPdfPath ?? null,
      transcriptPdfName: item.transcriptPdfName ?? null,
      transcriptPdfSizeBytes: item.transcriptPdfSizeBytes ?? null,
      transcriptPdfUrl: item.transcriptPdfUrl ?? null,
      viewCount: typeof item.viewCount === 'number' ? item.viewCount : 0,
    } as LearningVideo;
  }

  /**
   * Fetch available video topics
   */
  public async fetchTopics(): Promise<string[]> {
    const response = await fetch(getApiUrl('/videos/topics'), {
      method: 'GET',
      headers: getAuthHeaders(),
    });
    if (!response.ok) throw new Error(`Lỗi tải chủ đề video (${response.status}).`);
    const list = await response.json();
    if (!Array.isArray(list) || list.some((topic) => typeof topic !== 'string')) {
      throw new Error('Danh sách chủ đề video từ máy chủ không hợp lệ.');
    }
    return list;
  }
}

export const videoLearningService = new VideoLearningService();

