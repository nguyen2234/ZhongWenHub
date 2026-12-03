import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { authTokenService } from '../core/api/client/auth-token.service';
import { teacherCalendarService } from '../management/teacher/services/teacher-calendar.service';

describe('Teacher V2 read-only calendar API contract', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => authTokenService.setSession({ accessToken: 'calendar-test-token' }));
  afterEach(() => {
    globalThis.fetch = originalFetch;
    authTokenService.clearTokens();
  });

  it('loads official calendar rows using the documented GET filters and bearer token', async () => {
    let requestedUrl = '';
    let requestInit: RequestInit | undefined;
    const rows = [{ id: 'session-1', classId: 'class-1', sessionDate: '2026-12-03', status: 'SCHEDULED' }];
    globalThis.fetch = mock(async (url: any, init?: RequestInit) => {
      requestedUrl = String(url);
      requestInit = init;
      return Response.json(rows);
    }) as typeof fetch;

    const result = await teacherCalendarService.getTeacherCalendar({
      from: '2026-12-01', to: '2026-12-31', classId: 'class-1', status: 'SCHEDULED',
    });

    expect(requestedUrl).toContain('/api/v1/teacher/calendar?');
    const query = new URL(requestedUrl, 'http://localhost').searchParams;
    expect(query.get('from')).toBe('2026-12-01');
    expect(query.get('to')).toBe('2026-12-31');
    expect(query.get('classId')).toBe('class-1');
    expect(query.get('status')).toBe('SCHEDULED');
    expect(requestInit?.method).toBe('GET');
    expect(new Headers(requestInit?.headers).get('Authorization')).toBe('Bearer calendar-test-token');
    expect(result).toEqual(rows);
  });

  it('surfaces API and malformed-response errors instead of converting them into an empty calendar', async () => {
    globalThis.fetch = mock(async () => new Response(JSON.stringify({ detail: 'No access to class' }), { status: 403 })) as typeof fetch;
    await expect(teacherCalendarService.getTeacherCalendar({ from: '2026-12-01', to: '2026-12-31' })).rejects.toThrow('No access to class');

    globalThis.fetch = mock(async () => Response.json({ items: [] })) as typeof fetch;
    await expect(teacherCalendarService.getTeacherCalendar({ from: '2026-12-01', to: '2026-12-31' })).rejects.toThrow('không đúng định dạng');
  });

  it('exposes no calendar mutation methods because official sessions are read-only', () => {
    expect(Object.keys(teacherCalendarService)).toEqual(['getTeacherCalendar']);
  });
});
