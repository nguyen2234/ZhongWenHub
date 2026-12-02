// @ts-ignore
import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import type { UserRole } from '../types/roles';
import { ROLE_DEFAULT_PATHS } from '../types/roles';
import { adminRolePermissionService } from '../management/admin/roles/services/role-permission.service';
import { managementAuthService } from '../management/shared/services/management-auth.service';
import { contentModerationService } from '../management/content-manager/services/content-moderation.service';
import { contentIssuesService } from '../management/content-manager/services/content-issues.service';
import { contentAuditService } from '../management/content-manager/services/content-audit.service';

const originalFetch = globalThis.fetch;

describe('Phase FE-12: Content Manager Workspace & Real API Architecture', () => {
  beforeEach(() => {
    globalThis.fetch = async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      const method = (init?.method || 'GET').toUpperCase();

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

    it('rejects unsupported selfPublish types instead of returning fake success', async () => {
      await expect(
        contentModerationService.selfPublish({
          contentId: 'les-new',
          contentType: 'CURRICULUM_LESSON',
          title: 'Unsupported quick publish',
          hskLevel: 1,
          previewData: { title: 'Unsupported quick publish' },
          changesSummary: 'Test',
        })
      ).rejects.toThrow();
    });
  });

  describe('3. Real-API Content Issue Escalation Workflow', () => {
    it('fetches escalated tickets from /support/tickets/escalated/content-manager and supports claim/resolve', async () => {
      const issues = await contentIssuesService.fetchIssues();
      expect(issues.length).toBe(1);
      expect(issues[0].status).toBe('NEW');

      const claimed = await contentIssuesService.assignToContentManager('t-esc-1');
      expect(claimed.status).toBe('IN_PROGRESS');

      const resolved = await contentIssuesService.resolveIssue('t-esc-1', 'Đã sửa pinyin', 'Đã cập nhật');
      expect(resolved.status).toBe('RESOLVED');
    });
  });

  describe('4. Real-API Audit & Quality Metrics', () => {
    it('computes quality metrics and snapshots from real backend endpoints', async () => {
      const { snapshots, metrics } = await contentAuditService.fetchAuditData();
      expect(snapshots.length).toBe(3);
      expect(metrics.totalItems).toBe(4);
      expect(metrics.newIssuesCount).toBe(1);
    });

    it('restores matching contentId+version payload via PUT before publishing and rejects missing version', async () => {
      const putCalls: Array<{ url: string; body: string }> = [];
      globalThis.fetch = async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        const method = (init?.method || 'GET').toUpperCase();
        if (method === 'PUT') {
          putCalls.push({ url: u, body: String(init?.body || '') });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      };

      contentAuditService.createSnapshot({
        contentId: 'voc-restore-1',
        contentType: 'HSK_CHARACTER',
        contentTitle: '好 (hǎo)',
        version: 1,
        status: 'PUBLISHED',
        changedBy: 'CM',
        changedByRole: 'Quản lý học liệu',
        changeType: 'PUBLISH',
        summary: 'v1',
        snapshotPayload: { hanzi: '好', pinyin: 'hǎo', meaning: 'tốt (v1)' },
      });

      const restored = await contentAuditService.restoreVersion('voc-restore-1', 1);
      expect(restored.changeType).toBe('RESTORE');
      expect(putCalls.length).toBe(2);
      expect(putCalls[0].url).toContain('/content/vocabularies/voc-restore-1');
      expect(putCalls[0].body).toContain('tốt (v1)');
      expect(putCalls[1].url).toContain('/content/vocabularies/voc-restore-1/review');

      await expect(contentAuditService.restoreVersion('voc-restore-1', 999)).rejects.toThrow();
    });
  });
});
