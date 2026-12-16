// @ts-ignore
import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import type { UserRole } from '../types/roles';
import { ROLE_DEFAULT_PATHS } from '../types/roles';
import { adminRolePermissionService } from '../management/admin/roles/services/role-permission.service';
import { managementAuthService } from '../management/shared/services/management-auth.service';
import { contentModerationService } from '../management/content-manager/services/content-moderation.service';
import { contentIssuesService } from '../management/content-manager/services/content-issues.service';
import { qualityMetricsService } from '../management/content-manager/services/quality-metrics.service';

const originalFetch = globalThis.fetch;

describe('Phase FE-12: Content Manager Workspace & Real API Architecture', () => {
  beforeEach(() => {
    globalThis.fetch = async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      const method = (init?.method || 'GET').toUpperCase();

      if (u.includes('/content/quality-metrics') && method === 'GET') {
        return new Response(JSON.stringify({
          totalCourses: 1, totalLessons: 2, totalVocabularies: 1, totalGrammarPoints: 1,
          totalExercises: 2, totalExams: 1, totalContentItems: 8,
          publishedCount: 4, draftCount: 2, pendingReviewCount: 1, archivedCount: 1,
          incompleteCount: 2, missingRequiredFieldsCount: 2, invalidAnswerExercisesCount: 1,
          qualityPassRate: 75, qualityStatus: 'READY', formulaDescription: 'valid / total',
          escalatedIssuesOpenCount: 3, escalatedIssuesOverdueCount: 1, escalatedIssuesResolvedCount: 5,
          avgIssueResolutionHours: 3.5,
          hskDistribution: [{ hskLevel: 1, totalCount: 4, publishedCount: 3, verifiedPercent: 75 }],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (u.includes('/content/lessons') && method === 'GET') {
        return new Response(
          JSON.stringify({
            items: [
              { id: 'les-1', title: 'Bài 1', hanziTitle: '你好', hskLevel: 1, status: 'PENDING_REVIEW' },
              { id: 'les-2', title: 'Bài 2', hanziTitle: '谢谢', hskLevel: 1, status: 'PUBLISHED' },
            ],
            totalCount: 2,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (u.includes('/content/vocabularies') && method === 'GET') {
        return new Response(
          JSON.stringify({
            items: [{ id: 'voc-1', hanzi: '好', pinyin: 'hǎo', meaningVi: 'tốt', hskLevel: 1, status: 'PUBLISHED' }],
            totalCount: 1,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (u.includes('/content/grammar') && method === 'GET') {
        return new Response(
          JSON.stringify({
            items: [{ id: 'gr-1', title: 'Câu chữ 是', hskLevel: 1, status: 'DRAFT' }],
            totalCount: 1,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (u.includes('/review') && method === 'PUT') {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (u.endsWith('/support/tickets/escalated/content-manager') && method === 'GET') {
        return new Response(
          JSON.stringify([
            {
              id: 't-esc-1',
              ticketCode: 'TICK-101',
              studentName: 'Nguyễn An',
              subject: 'Sai pinyin bài 1',
              description: 'Chữ 好 hiển thị sai dấu',
              category: 'CONTENT',
              priority: 'HIGH',
              status: 'ESCALATED',
              assigneeName: 'Chưa phân công',
              createdAt: '2026-11-27T00:00:00Z',
              slaDeadline: '2026-11-28T00:00:00Z',
              isOverdue: false,
              attachments: [{ id: 'att-1', fileName: 'screen.png', contentType: 'image/png', sizeBytes: 4, uploadedByName: 'Student', uploadedByRole: 'STUDENT', uploadedAt: '2026-11-27T00:00:00Z' }],
              history: [],
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (u.includes('/support/tickets/escalated/content-manager/t-esc-1/claim') && method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 't-esc-1',
            ticketCode: 'TICK-101',
            studentName: 'Nguyễn An',
            subject: 'Sai pinyin bài 1',
            description: 'Chữ 好 hiển thị sai dấu',
            category: 'CONTENT',
            priority: 'HIGH',
            status: 'IN_PROGRESS',
            assigneeName: 'Content Manager',
            createdAt: '2026-11-27T00:00:00Z',
            slaDeadline: '2026-11-28T00:00:00Z',
            isOverdue: false,
            history: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (u.includes('/support/tickets/escalated/content-manager/t-esc-1/resolve') && method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 't-esc-1',
            ticketCode: 'TICK-101',
            studentName: 'Nguyễn An',
            subject: 'Sai pinyin bài 1',
            description: 'Chữ 好 hiển thị sai dấu',
            category: 'CONTENT',
            priority: 'HIGH',
            status: 'RESOLVED',
            assigneeName: 'Content Manager',
            createdAt: '2026-11-27T00:00:00Z',
            slaDeadline: '2026-11-28T00:00:00Z',
            isOverdue: false,
            history: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('1. Role & Permission System Alignment', () => {
    it('defines CONTENT_MANAGER in UserRole type and default path config', () => {
      const cmRole: UserRole = 'CONTENT_MANAGER';
      expect(cmRole).toBe('CONTENT_MANAGER');
      expect(ROLE_DEFAULT_PATHS.CONTENT_MANAGER).toBe('/management/content-manager/dashboard');
    });

    it('provisions CONTENT_MANAGER with native RBAC content management access', () => {
      const cmRole = adminRolePermissionService.getRoleByCode('CONTENT_MANAGER');
      expect(cmRole).toBeDefined();
      expect(cmRole?.code).toBe('CONTENT_MANAGER');
      managementAuthService.switchRole('CONTENT_MANAGER');
      expect(managementAuthService.canManageContent()).toBe(true);
      expect(managementAuthService.canAccessWorkspace('CONTENT_MANAGER')).toBe(true);
    });

    it('enforces that TEACHER cannot access content management approval workspace', () => {
      managementAuthService.switchRole('TEACHER');
      expect(managementAuthService.canManageContent()).toBe(false);
      expect(managementAuthService.canAccessWorkspace('CONTENT_MANAGER')).toBe(false);
    });
  });

  describe('2. Real-API Content Moderation Lifecycle', () => {
    it('fetches real moderation items from /content/* and supports approve/reject/unpublish', async () => {
      const items = await contentModerationService.fetchModerationItems();
      expect(items.length).toBe(4);
      const pending = items.find((i) => i.status === 'PENDING_REVIEW');
      expect(pending).toBeDefined();

      const published = await contentModerationService.approveAndPublish(pending!.id, 'Đạt chuẩn');
      expect(published.status).toBe('PUBLISHED');

      const draft = await contentModerationService.unpublishToDraft(published.id, 'Cần sửa lại');
      expect(draft.status).toBe('DRAFT');
    });

    it('rejects an incomplete moderation load instead of presenting partial API failure as an empty queue', async () => {
      globalThis.fetch = async () => new Response(JSON.stringify({ title: 'Unavailable' }), { status: 503, headers: { 'Content-Type': 'application/problem+json' } });
      await expect(contentModerationService.fetchModerationItems()).rejects.toThrow('Không thể tải đầy đủ học liệu');
    });

  });

  describe('3. Real-API Content Issue Escalation Workflow', () => {
    it('fetches escalated tickets from /support/tickets/escalated/content-manager and supports claim/resolve', async () => {
      const issues = await contentIssuesService.fetchIssues();
      expect(issues.length).toBe(1);
      expect(issues[0].status).toBe('NEW');
      expect(issues[0].attachments?.[0].fileName).toBe('screen.png');

      const claimed = await contentIssuesService.assignToContentManager('t-esc-1');
      expect(claimed.status).toBe('IN_PROGRESS');

      const resolved = await contentIssuesService.resolveIssue('t-esc-1', 'Đã sửa pinyin', 'Đã cập nhật');
      expect(resolved.status).toBe('RESOLVED');
    });
  });

  describe('4. Real Quality Metrics API contract', () => {
    it('maps Backend totals, statuses, quality result, support issues, and HSK distribution without sampling', async () => {
      const metrics = await qualityMetricsService.fetch();
      expect(metrics.totalContentItems).toBe(8);
      expect(metrics.qualityPassRate).toBe(75);
      expect(metrics.qualityStatus).toBe('READY');
      expect(metrics.missingRequiredFieldsCount).toBe(2);
      expect(metrics.invalidAnswerExercisesCount).toBe(1);
      expect(metrics.escalatedIssuesOverdueCount).toBe(1);
      expect(metrics.hskDistribution[0]).toEqual({ hskLevel: 1, totalCount: 4, publishedCount: 3, verifiedPercent: 75 });
    });
  });
});
