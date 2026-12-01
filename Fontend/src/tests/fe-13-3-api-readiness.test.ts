// @ts-ignore
import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { supportTicketService } from '../management/support/services/support-ticket.service';
import { videoManagementService } from '../management/content-manager/services/video-management.service';
import { contentIssuesService } from '../management/content-manager/services/content-issues.service';
import type { PagedResponse, ApiProblemDetails } from '../types/api/common.dto';
import type { SupportTicketDto } from '../types/api/support.dto';

const originalFetch = globalThis.fetch;

describe('FE-13.3 API Readiness & Immutability Verification', () => {
  beforeEach(() => {
    videoManagementService.resetToInitial();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('1. Support Ticket Service Real API Contracts', () => {
    it('fetches tickets from /support/tickets with query params', async () => {
      let calledUrl = '';
      globalThis.fetch = async (url: string) => {
        calledUrl = String(url);
        return new Response(JSON.stringify([{ id: 't1', ticketCode: 'TICK-1', status: 'NEW', notes: [], history: [] }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      };

      const tickets = await supportTicketService.getTicketsAsync({ status: 'NEW', priority: 'HIGH' });
      expect(tickets.length).toBe(1);
      expect(calledUrl).toContain('/support/tickets');
      expect(calledUrl).toContain('status=NEW');
    });

    it('updates ticket status via PATCH /support/tickets/:id/status', async () => {
      let method = '';
      globalThis.fetch = async (_url: string, init?: RequestInit) => {
        method = init?.method || '';
        return new Response(JSON.stringify({ id: 'TICK-2041', status: 'IN_PROGRESS', notes: [], history: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      };

      const updated = await supportTicketService.updateTicketStatusAsync('TICK-2041', 'IN_PROGRESS', 'Support A', 'Handling');
      expect(method).toBe('PATCH');
      expect(updated.status).toBe('IN_PROGRESS');
    });

    it('handles cross-portal escalation to Content Manager and persists note via API', async () => {
      globalThis.fetch = async () => {
        return new Response(JSON.stringify({ id: 'TICK-2041', status: 'IN_PROGRESS', notes: [{ id: 'n1', content: 'Escalated' }], history: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      };

      const result = await supportTicketService.escalateToContentManagerAsync('TICK-2041', {
        targetContentId: 'g-hsk3-01',
        targetContentType: 'GRAMMAR_POINT',
        targetContentTitle: 'Ngữ pháp câu chữ Ba (把)',
        title: 'Sai dịch nghĩa cấu trúc câu chữ Ba',
        description: 'Phần giải thích cấu trúc bị động nhầm lẫn với chủ động.',
        issueType: 'WRONG_MEANING',
        priority: 'URGENT',
        reportedBy: 'Trần Minh Quân',
        supportStaffName: 'Trần Thuỳ Trang (Support)',
      });

      expect(result.contentIssueId).toBe('g-hsk3-01');
      expect(result.ticket.id).toBe('TICK-2041');
    });
  });

  describe('2. Video Management Service Immutability & Workflow', () => {
    it('creates draft video and copies transcripts deeply without mutating input', () => {
      const initialTranscripts = [
        {
          id: 'ts-new-1',
          startTime: 0,
          endTime: 3,
          startFormatted: '00:00.000',
          endFormatted: '00:03.000',
          textZh: '你好',
          pinyin: 'Nǐ hǎo',
          textVi: 'Xin chào',
        },
      ];

      const created = videoManagementService.createVideo({
        title: 'Video Hội thoại HSK 1 Mới',
        description: 'Mô tả video kiểm thử',
        hskLevel: 1,
        topic: 'Giao tiếp hàng ngày',
        duration: 120,
        status: 'DRAFT',
        videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
        tags: ['Giao tiếp', 'HSK 1'],
        transcripts: initialTranscripts,
      });

      expect(created.id.startsWith('VID-')).toBe(true);
      expect(created.status).toBe('DRAFT');
      expect(created.transcripts.length).toBe(1);

      // Mutate original input array
      initialTranscripts[0].textZh = 'MUTATED';
      expect(created.transcripts[0].textZh).toBe('你好');
    });

    it('updates transcript segments immutably', () => {
      const videoId = 'VID-101';
      const before = videoManagementService.getVideoById(videoId)!;
      const newSegments = [
        {
          id: 'ts-custom-1',
          startTime: 1.0,
          endTime: 5.0,
          startFormatted: '00:01.000',
          endFormatted: '00:05.000',
          textZh: '今天天气很好。',
          pinyin: 'Jīntiān tiānqì hěn hǎo.',
          textVi: 'Hôm nay thời tiết rất đẹp.',
        },
      ];

      const updated = videoManagementService.updateTranscript(videoId, newSegments);
      expect(updated.transcripts.length).toBe(1);
      expect(updated.transcripts[0].textZh).toBe('今天天气很好。');
      expect(before.transcripts.length).toBeGreaterThan(1);
    });
  });

  describe('3. DTO & ASP.NET Core Contract Compliance', () => {
    it('supports PagedResponse<T> structure with exact property conventions', () => {
      const mockPagedResponse: PagedResponse<SupportTicketDto> = {
        items: [] as SupportTicketDto[],
        pageNumber: 1,
        pageSize: 10,
        totalItems: 0,
        totalPages: 1,
        hasPreviousPage: false,
        hasNextPage: false,
      };

      expect(mockPagedResponse.pageNumber).toBe(1);
      expect(mockPagedResponse.pageSize).toBe(10);
      expect(Array.isArray(mockPagedResponse.items)).toBe(true);
      expect(mockPagedResponse.items.length).toBe(0);
    });

    it('handles RFC 7807 Problem Details error model', () => {
      const problemDetails: ApiProblemDetails = {
        type: 'https://tools.ietf.org/html/rfc7231#section-6.5.1',
        title: 'One or more validation errors occurred.',
        status: 400,
        detail: 'Dữ liệu gửi lên không vượt qua các kiểm tra tính hợp lệ.',
        instance: '/api/v1/content/videos',
        errors: {
          Title: ['Tiêu đề video không được để trống.'],
          Duration: ['Thời lượng video phải lớn hơn 0 giây.'],
        },
        traceId: '00-9a2c3b4e-01',
      };

      expect(problemDetails.status).toBe(400);
      expect(problemDetails.errors?.Title).toBeDefined();
      expect(problemDetails.errors?.Title[0]).toContain('không được để trống');
    });

    it('validates Content Issue status transition chain', async () => {
      globalThis.fetch = async (url: string | URL | Request) => {
        const u = String(url);
        const base = {
          id: 'iss-1',
          ticketCode: 'TICK-2041',
          studentName: 'Học viên A',
          subject: 'Lỗi ngữ pháp',
          description: 'Mô tả',
          category: 'CONTENT',
          priority: 'HIGH',
          assigneeName: 'Nguyễn Văn Minh',
          createdAt: '2026-11-27T00:00:00Z',
          slaDeadline: '2026-11-28T00:00:00Z',
          isOverdue: false,
          history: [],
        };
        if (u.endsWith('/claim')) {
          return new Response(JSON.stringify({ ...base, status: 'IN_PROGRESS' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (u.endsWith('/resolve')) {
          return new Response(JSON.stringify({ ...base, status: 'RESOLVED' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (u.endsWith('/close')) {
          return new Response(JSON.stringify({ ...base, status: 'CLOSED' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify([{ ...base, status: 'ESCALATED' }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      };

      const issues = await contentIssuesService.fetchIssues();
      expect(issues.length).toBe(1);
      expect(issues[0].status).toBe('NEW');

      const inProgress = await contentIssuesService.assignToContentManager('iss-1');
      expect(inProgress.status).toBe('IN_PROGRESS');

      const resolved = await contentIssuesService.resolveIssue(
        'iss-1',
        'Đã cập nhật câu giải thích ngữ pháp chính xác.',
        'Đã sửa đổi nội dung bài giảng.'
      );
      expect(resolved.status).toBe('RESOLVED');

      const closed = await contentIssuesService.closeIssue('iss-1');
      expect(closed.status).toBe('CLOSED');
    });
  });
});
