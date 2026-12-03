import { afterEach, describe, expect, it, mock } from 'bun:test';
import { VideoLearningService } from '../features/videos/services/video-learning.service';
import { releaseVideoElement, resolveSafeMediaUrl, resolveYouTubeEmbedUrl } from '../features/videos/services/video-media';

const originalFetch = globalThis.fetch;

afterEach(() => { globalThis.fetch = originalFetch; });

describe('Student video experience data contracts', () => {
  it('maps server DTO fields and paged navigation values without inventing content', async () => {
    globalThis.fetch = mock(async () => new Response(JSON.stringify({
      items: [{ id: 'video-1', title: 'Chào hỏi', sourceType: 'YouTube', youTubeVideoId: 'abcdefghijk', durationSeconds: 94, hskLevel: 1, topic: 'Giao tiếp', status: 'Published', thumbnailUrl: '', viewCount: 12 }],
      totalItems: 13, pageNumber: 2, pageSize: 12, totalPages: 2, hasPreviousPage: true, hasNextPage: false,
    }), { status: 200 })) as unknown as typeof fetch;

    const result = await new VideoLearningService().fetchVideos({ search: ' chào ', hskLevel: 1, topic: 'Giao tiếp', page: 2, pageSize: 12 });
    expect(result.items[0]).toMatchObject({ youtubeVideoId: 'abcdefghijk', durationFormatted: '01:34', viewCount: 12, transcriptPdfUrl: null });
    expect(result).toMatchObject({ totalItems: 13, page: 2, totalPages: 2, hasPreviousPage: true, hasNextPage: false });
  });

  it('serializes search, HSK, topic, and server pagination filters', async () => {
    let requestUrl = '';
    globalThis.fetch = mock(async (input: string | URL | Request) => {
      requestUrl = String(input);
      return new Response(JSON.stringify({ items: [], totalItems: 0, page: 1, pageSize: 12, totalPages: 0 }), { status: 200 });
    }) as unknown as typeof fetch;
    await new VideoLearningService().fetchVideos({ search: '你好', hskLevel: 4, topic: 'Ẩm thực', page: 3, pageSize: 12 });
    const query = new URL(requestUrl, 'https://local.test').searchParams;
    expect(query.get('search')).toBe('你好');
    expect(query.get('hskLevel')).toBe('4');
    expect(query.get('topic')).toBe('Ẩm thực');
    expect(query.get('page')).toBe('3');
    expect(query.get('pageSize')).toBe('12');
  });

  it('uses API topics and surfaces unavailable endpoint instead of fake topic defaults', async () => {
    globalThis.fetch = mock(async () => new Response(JSON.stringify(['Chủ đề thật']), { status: 200 })) as unknown as typeof fetch;
    expect(await new VideoLearningService().fetchTopics()).toEqual(['Chủ đề thật']);
    globalThis.fetch = mock(async () => new Response('unavailable', { status: 503 })) as unknown as typeof fetch;
    await expect(new VideoLearningService().fetchTopics()).rejects.toThrow('503');
  });

  it('accepts secure same-origin/HTTPS media and rejects unsafe schemes and malformed YouTube IDs', () => {
    expect(resolveSafeMediaUrl('/cdn/video.mp4', 'https://study.test/ZhongWenHub/')).toBe('https://study.test/cdn/video.mp4');
    expect(resolveSafeMediaUrl('https://media.test/video.mp4', 'https://study.test/')).toBe('https://media.test/video.mp4');
    expect(resolveSafeMediaUrl('javascript:alert(1)', 'https://study.test/')).toBeNull();
    expect(resolveSafeMediaUrl('http://external.test/video.mp4', 'https://study.test/')).toBeNull();
    expect(resolveYouTubeEmbedUrl('abcdefghijk')).toBe('https://www.youtube-nocookie.com/embed/abcdefghijk?playsinline=1&rel=0');
    expect(resolveYouTubeEmbedUrl('javascript:alert(1)')).toBeNull();
  });

  it('releases the active HTML video source on navigation or unmount', () => {
    const calls = { pause: 0, removeAttribute: 0, load: 0 };
    const player = {
      pause: () => { calls.pause++; },
      removeAttribute: (name: string) => { if (name === 'src') calls.removeAttribute++; },
      load: () => { calls.load++; },
    };
    releaseVideoElement(player);
    expect(calls).toEqual({ pause: 1, removeAttribute: 1, load: 1 });
  });
});
