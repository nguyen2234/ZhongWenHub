import { afterEach, describe, expect, it, mock } from 'bun:test';
import { authTokenService } from '../core/api/client/auth-token.service';
import { teacherCurriculumService } from '../management/teacher/services/teacher-curriculum.service';
import { teacherPortalService } from '../management/teacher/services/teacher-portal.service';

describe('Teacher V2 curriculum API contract', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = originalFetch; authTokenService.clearTokens(); });

  it('uses Teacher-scoped system and personal curriculum routes', async () => {
    const urls: string[] = [];
    globalThis.fetch = mock(async (url: any) => { urls.push(String(url)); return Response.json([]); }) as typeof fetch;
    await teacherCurriculumService.getSystemCurricula();
    await teacherCurriculumService.getMyCurricula();
    expect(urls).toEqual(['/api/v1/teacher/curricula/system', '/api/v1/teacher/curricula']);
  });

  it('copies a system version and saves personal lessons through documented endpoints', async () => {
    const calls: Array<{ url: string; method?: string }> = [];
    globalThis.fetch = mock(async (url: any, init?: RequestInit) => { calls.push({ url: String(url), method: init?.method }); return Response.json({ id: 'personal-1' }); }) as typeof fetch;
    await teacherCurriculumService.copySystemCurriculum('system-1');
    await teacherCurriculumService.addLesson('personal-1', { unitNumber: 1, lessonNumber: 1, title: '你好' });
    expect(calls).toEqual([
      { url: '/api/v1/teacher/curricula/system/system-1/copy', method: 'POST' },
      { url: '/api/v1/teacher/curricula/personal-1/lessons', method: 'POST' },
    ]);
  });

  it('sets either system course or personal curriculum as an immutable class snapshot source', async () => {
    let body: unknown;
    globalThis.fetch = mock(async (_url: any, init?: RequestInit) => { body = JSON.parse(String(init?.body)); return Response.json({ success: true }); }) as typeof fetch;
    await teacherPortalService.setClassCurriculum('class-1', { teacherCurriculumId: 'personal-1' });
    expect(body).toEqual({ teacherCurriculumId: 'personal-1' });
  });
});
