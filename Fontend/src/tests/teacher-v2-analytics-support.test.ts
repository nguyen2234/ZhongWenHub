import { afterEach, describe, expect, it, mock } from 'bun:test';
import { authTokenService } from '../core/api/client/auth-token.service';
import { teacherAnalyticsService } from '../management/teacher/services/teacher-analytics.service';
import { getTeacherVisibleSupportNotes, teacherSupportService } from '../management/teacher/services/teacher-support.service';

describe('Teacher V2 analytics and support API contracts', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = originalFetch; authTokenService.clearTokens(); });

  it('requests scoped analytics with the documented date range and AI flag', async () => {
    const urls: string[] = [];
    globalThis.fetch = mock(async (url: any) => { urls.push(String(url)); return Response.json({ submissionCount: 4, gradedCount: 3, completionRate: 75, averageScorePercent: null, scoreDistribution: [] }); }) as typeof fetch;
    const classResult = await teacherAnalyticsService.getClass('class-1', { from: '2026-11-01', to: '2026-11-30', includeAi: false });
    await teacherAnalyticsService.getStudent('student-1', { includeAi: true });
    expect(urls[0]).toBe('/api/v1/teacher/analytics/class?classId=class-1&from=2026-11-01&to=2026-11-30&includeAi=false');
    expect(urls[1]).toBe('/api/v1/teacher/analytics/student?studentId=student-1&includeAi=true');
    expect(classResult.averageScorePercent).toBeNull();
  });

  it('uses the owner support endpoints and public reply payload', async () => {
    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    globalThis.fetch = mock(async (url: any, init?: RequestInit) => {
      calls.push({ url: String(url), method: init?.method || 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return Response.json({ id: 'ticket-1', notes: [] });
    }) as typeof fetch;
    await teacherSupportService.listMine();
    await teacherSupportService.create({ subject: 'Lỗi lớp', description: 'Không vào được lớp', category: 'TECHNICAL', priority: 'MEDIUM' });
    await teacherSupportService.reply('ticket-1', 'Đã thử lại');
    expect(calls.map(({ url, method }) => [url, method])).toEqual([
      ['/api/v1/support/tickets/me', 'GET'], ['/api/v1/support/tickets', 'POST'], ['/api/v1/support/tickets/ticket-1/replies', 'POST'],
    ]);
    expect(calls[2].body).toEqual({ content: 'Đã thử lại', isInternal: false });
  });

  it('never renders internal staff notes in the teacher conversation', () => {
    expect(getTeacherVisibleSupportNotes([
      { id: 'public', author: 'Teacher', content: 'Public reply', createdAt: '', isInternal: false, authorRole: 'TEACHER' },
      { id: 'internal', author: 'Admin', content: 'Internal note', createdAt: '', isInternal: true, authorRole: 'ADMIN' },
    ]).map((note) => note.content)).toEqual(['Public reply']);
  });
});
