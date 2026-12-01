// @ts-ignore
import { describe, it, expect, beforeEach } from 'bun:test';
import {
  videoManagementService,
  secondsToTimestamp,
  timestampToSeconds,
} from '../management/content-manager/services/video-management.service';
import { supportTicketService } from '../management/support/services/support-ticket.service';
import { contentIssuesService } from '../management/content-manager/services/content-issues.service';

describe('FE-13.1 Management Frontend & Evondev UI/UX Modules', () => {
  beforeEach(() => {
    videoManagementService.resetToInitial();
  });

  describe('1. Video Management Service (Content Manager)', () => {
    it('should convert seconds to mm:ss.ms timestamps correctly', () => {
      expect(secondsToTimestamp(0)).toBe('00:00.000');
      expect(secondsToTimestamp(65.5)).toBe('01:05.500');
    });

    it('should parse mm:ss.ms timestamps to seconds correctly', () => {
      expect(timestampToSeconds('00:00.000')).toBe(0);
      expect(timestampToSeconds('01:05.500')).toBe(65.5);
      expect(timestampToSeconds('invalid')).toBe(0);
    });

    it('should return default video list with HSK 1-4 demo data', () => {
      const videos = videoManagementService.getVideos();
      expect(videos.length).toBeGreaterThanOrEqual(4);
      const hsk1Video = videos.find((v) => v.hskLevel === 1);
      expect(hsk1Video).toBeDefined();
      expect(hsk1Video?.transcripts.length).toBeGreaterThan(0);
    });

    it('should filter videos accurately by HSK level, status, topic, and keyword search', () => {
      const hsk1Only = videoManagementService.getVideos({ hskLevel: 1 });
      expect(hsk1Only.every((v) => v.hskLevel === 1)).toBe(true);

      const publishedOnly = videoManagementService.getVideos({ status: 'PUBLISHED' });
      expect(publishedOnly.every((v) => v.status === 'PUBLISHED')).toBe(true);

      const searched = videoManagementService.getVideos({ search: 'chào' });
      expect(searched.length).toBeGreaterThan(0);
    });

    it('should support creating, updating, and deleting video metadata and transcripts', () => {
      const newVideo = videoManagementService.createVideo({
        title: 'Video kiểm thử HSK 2',
        description: 'Mô tả video kiểm thử',
        hskLevel: 2,
        topic: 'Giao tiếp hàng ngày',
        duration: 120,
        thumbnailUrl: 'https://example.com/thumb.jpg',
        videoUrl: 'https://example.com/video.mp4',
        lessonId: 'les-1',
        lessonTitle: 'HSK 1 - Bài 1',
        status: 'DRAFT',
        tags: ['test', 'hsk2'],
        transcripts: [
          {
            id: 'seg-test-1',
            startTime: 0,
            endTime: 5,
            startFormatted: '00:00.000',
            endFormatted: '00:05.000',
            textZh: '你好！',
            pinyin: 'Nǐ hǎo!',
            textVi: 'Xin chào!',
          },
        ],
      });

      expect(newVideo.id).toBeDefined();
      expect(newVideo.title).toBe('Video kiểm thử HSK 2');

      const updated = videoManagementService.updateVideo(newVideo.id, {
        title: 'Video kiểm thử đã sửa',
        status: 'PUBLISHED',
      });
      expect(updated?.title).toBe('Video kiểm thử đã sửa');
      expect(updated?.status).toBe('PUBLISHED');

      const deleted = videoManagementService.deleteVideo(newVideo.id);
      expect(deleted).toBe(true);
      expect(videoManagementService.getVideoById(newVideo.id)).toBeUndefined();
    });
  });

  describe('2. Support Ticket Service & Cross-Portal Content Escalation', () => {
    it('should fetch executive support KPIs from /support/tickets/metrics', async () => {
      const origFetch = globalThis.fetch;
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({ total: 10, newCount: 3, inProgress: 4, resolved: 3, urgent: 1, slaOverdue: 0 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      try {
        const metrics = await supportTicketService.getMetricsAsync();
        expect(metrics.total).toBe(10);
        expect(metrics.newCount).toBe(3);
        expect(metrics.inProgress).toBe(4);
      } finally {
        globalThis.fetch = origFetch;
      }
    });

    it('should filter tickets via API query parameters', async () => {
      const origFetch = globalThis.fetch;
      let lastUrl = '';
      globalThis.fetch = async (url: string) => {
        lastUrl = String(url);
        return new Response(JSON.stringify([{ id: 't1', status: 'NEW', priority: 'URGENT', category: 'CONTENT' }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      };
      try {
        const list = await supportTicketService.getTicketsAsync({ status: 'NEW', priority: 'URGENT', category: 'CONTENT', search: 'ngữ pháp' });
        expect(list.length).toBe(1);
        expect(lastUrl).toContain('status=NEW');
        expect(lastUrl).toContain('priority=URGENT');
        expect(lastUrl).toContain('category=CONTENT');
      } finally {
        globalThis.fetch = origFetch;
      }
    });

    it('should update ticket status and add notes via API', async () => {
      const origFetch = globalThis.fetch;
      globalThis.fetch = async (url: string) => {
        if (String(url).includes('/notes')) {
          return new Response(JSON.stringify({ id: 't1', notes: [{ id: 'n1', content: 'Ghi chú nội bộ' }], history: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ id: 't1', status: 'RESOLVED', notes: [], history: [{ action: 'RESOLVED' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      };
      try {
        const updated = await supportTicketService.updateTicketStatusAsync('t1', 'RESOLVED', 'Support', 'Done');
        expect(updated.status).toBe('RESOLVED');
        const withNote = await supportTicketService.addNoteAsync('t1', 'Ghi chú nội bộ', 'Support', true);
        expect(withNote.notes.length).toBe(1);
      } finally {
        globalThis.fetch = origFetch;
      }
    });

    it('should escalate a support ticket to Content Manager via /support/tickets/:id/escalate', async () => {
      const origFetch = globalThis.fetch;
      let calledUrl = '';
      globalThis.fetch = async (url: string) => {
        calledUrl = String(url);
        return new Response(JSON.stringify({ id: 't1', status: 'ESCALATED', notes: [], history: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      };
      try {
        const result = await supportTicketService.escalateToContentManagerAsync('t1', {
          targetContentId: 'grammar-hsk2-01',
          targetContentType: 'GRAMMAR_POINT',
          targetContentTitle: 'Cấu trúc câu chữ 把 trong HSK 2',
          title: 'Sai lệch cấu trúc câu chữ 把 trong bài giảng',
          description: 'Học viên báo phần dịch nghĩa bị đảo vị trí tân ngữ.',
          issueType: 'WRONG_MEANING',
          priority: 'HIGH',
          reportedBy: 'Student',
          supportStaffName: 'Trần Thuỳ Trang (Support)',
        });
        expect(calledUrl).toContain('/support/tickets/t1/escalate');
        expect(result.contentIssueId).toBe('grammar-hsk2-01');
        expect(result.ticket.status).toBe('ESCALATED');
      } finally {
        globalThis.fetch = origFetch;
      }
    });
  });
});
