import { afterEach, describe, expect, it, mock } from 'bun:test';
import { teachingPackageService } from '../management/teacher/services/teaching-package.service';
import { teacherCalendarService } from '../management/teacher/services/teacher-calendar.service';
import { authTokenService } from '../core/api/client/auth-token.service';

describe('Teacher V2 package and attendance contracts', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = originalFetch; authTokenService.clearTokens(); });

  it('submits a package to the documented Admin approval queue instead of publishing a draft', async () => {
    let requestedUrl = '';
    let requestInit: RequestInit | undefined;
    globalThis.fetch = mock(async (url: any, init?: RequestInit) => {
      requestedUrl = String(url); requestInit = init;
      return Response.json({ id: 'pkg-1', status: 'PENDING_APPROVAL' });
    }) as typeof fetch;

    const result = await teachingPackageService.submitForApproval('pkg-1');
    expect(requestedUrl).toContain('/api/v1/teacher/packages/pkg-1/submit-approval');
    expect(requestInit?.method).toBe('POST');
    expect(result.status).toBe('PENDING_APPROVAL');
  });

  it('sends the selected enrollment destination class to the Backend approval endpoint', async () => {
    let requestedUrl = '';
    let requestInit: RequestInit | undefined;
    globalThis.fetch = mock(async (url: any, init?: RequestInit) => {
      requestedUrl = String(url); requestInit = init;
      return Response.json({ id: 'enr-1', status: 'APPROVED', targetClassId: 'class-7' });
    }) as typeof fetch;

    const result = await teachingPackageService.approveEnrollment('enr-1', 'class-7', 'Lịch đã xác nhận');
    expect(requestedUrl).toContain('/api/v1/teacher/packages/enrollments/enr-1/approve');
    expect(JSON.parse(String(requestInit?.body))).toEqual({ targetClassId: 'class-7', note: 'Lịch đã xác nhận' });
    expect(result.targetClassId).toBe('class-7');
  });

  it('requests only real dated calendar sessions for the selected class and local date', async () => {
    let requestedUrl = '';
    globalThis.fetch = mock(async (url: any) => { requestedUrl = String(url); return Response.json([]); }) as typeof fetch;
    await teacherCalendarService.getTeacherCalendar({ from: '2026-12-03', to: '2026-12-03', classId: 'class-7' });
    const query = new URL(requestedUrl, 'http://localhost').searchParams;
    expect(query.get('from')).toBe('2026-12-03');
    expect(query.get('to')).toBe('2026-12-03');
    expect(query.get('classId')).toBe('class-7');
  });
});
