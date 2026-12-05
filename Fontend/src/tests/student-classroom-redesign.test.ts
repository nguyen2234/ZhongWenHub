import { afterEach, describe, expect, it, mock } from 'bun:test';
import { authTokenService } from '../core/api/client/auth-token.service';
import { teacherPortalService } from '../management/teacher/services/teacher-portal.service';
import { formatClassDate, getClassStatus, getHcmDateKey, getHcmSessionTimestamp, getHskLabel, getNextClassSession, groupSessionsByClass, resolveSafeMeetingUrl, shiftDateKey, sortClassSessions, type StudentCalendarSession } from '../features/classes/classroom.utils';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; authTokenService.clearTokens(); });

const enrolledClass = {
  id: 'class-1', name: 'HSK 2 tối', code: 'CLS-02', hskLevelId: 'level-hsk-2', teacherName: 'Cô Lý',
  status: 'ACTIVE', locationType: 'ONLINE', startDate: '2026-11-01', schedulesSummary: 'T3 (19:00–20:30)', enrolledAt: '2026-10-20T10:00:00Z',
};
const event = (overrides: Partial<StudentCalendarSession> = {}): StudentCalendarSession => ({
  id: 'event-1', classId: 'class-1', className: 'HSK 2 tối', classCode: 'CLS-02', sessionDate: '2026-12-05',
  dayOfWeek: 'SATURDAY', startTime: '19:00', endTime: '20:30', timezone: 'Asia/Ho_Chi_Minh', status: 'SCHEDULED',
  locationType: 'ONLINE', meetingUrl: 'https://meet.example.test/room', roomLocation: null, topic: 'Bài 5', notes: null,
  lessonPlanId: null, lessonPlanTitle: null, cancelledReason: null, ...overrides,
});

describe('Student classroom API and presentation behavior', () => {
  it('loads only the current student enrollment endpoint and preserves class DTO fields', async () => {
    authTokenService.setSession({ accessToken: 'student-token' });
    let calledUrl = '';
    globalThis.fetch = mock(async (input: string | URL | Request) => {
      calledUrl = String(input);
      return new Response(JSON.stringify([enrolledClass]), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as unknown as typeof fetch;

    const classes = await teacherPortalService.getMyEnrolledClasses();
    expect(calledUrl).toContain('/api/v1/teacher/my-enrolled-classes');
    expect(classes[0]).toMatchObject({ id: 'class-1', teacherName: 'Cô Lý', status: 'ACTIVE', hskLevelId: 'level-hsk-2' });
  });

  it('maps a student-owned class detail and returns access errors for unenrolled classes', async () => {
    authTokenService.setSession({ accessToken: 'student-token' });
    let calledUrl = '';
    globalThis.fetch = mock(async (input: string | URL | Request) => {
      calledUrl = String(input);
      return new Response(JSON.stringify(enrolledClass), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as unknown as typeof fetch;
    const detail = await teacherPortalService.getMyEnrolledClassById('class-1');
    expect(calledUrl).toContain('/api/v1/teacher/my-enrolled-classes/class-1');
    expect(detail).toMatchObject({ id: 'class-1', name: 'HSK 2 tối', teacherName: 'Cô Lý' });

    globalThis.fetch = mock(async () => new Response(JSON.stringify({ detail: 'Bạn chưa được ghi danh.' }), { status: 404 })) as unknown as typeof fetch;
    await expect(teacherPortalService.getMyEnrolledClassById('not-enrolled')).rejects.toThrow('chưa được ghi danh');
  });

  it('requests student calendar only for the date range and keeps returned session status and time', async () => {
    authTokenService.setSession({ accessToken: 'student-token' });
    let requestUrl = '';
    globalThis.fetch = mock(async (input: string | URL | Request) => {
      requestUrl = String(input);
      return new Response(JSON.stringify([event({ status: 'CANCELLED', meetingUrl: null, cancelledReason: 'Giáo viên bận' })]), { status: 200 });
    }) as unknown as typeof fetch;
    const sessions = await teacherPortalService.getStudentCalendar('2026-12-01', '2026-12-31');
    const query = new URL(requestUrl, 'https://local.test').searchParams;
    expect(requestUrl).toContain('/api/v1/student/calendar');
    expect(query.get('from')).toBe('2026-12-01');
    expect(query.get('to')).toBe('2026-12-31');
    expect(sessions[0]).toMatchObject({ status: 'CANCELLED', startTime: '19:00', cancelledReason: 'Giáo viên bận' });
  });

  it('distinguishes a genuinely empty calendar from an API failure', async () => {
    authTokenService.setSession({ accessToken: 'student-token' });
    globalThis.fetch = mock(async () => new Response('[]', { status: 200 })) as unknown as typeof fetch;
    await expect(teacherPortalService.getStudentCalendar('2026-12-01', '2026-12-31')).resolves.toEqual([]);

    globalThis.fetch = mock(async () => new Response(JSON.stringify({ detail: 'Lịch đang tạm thời không khả dụng.' }), { status: 503 })) as unknown as typeof fetch;
    await expect(teacherPortalService.getStudentCalendar('2026-12-01', '2026-12-31')).rejects.toThrow('Lịch đang tạm thời không khả dụng.');
  });

  it('classifies real lifecycle values, maps known HSK IDs, and never invents a label for unknown IDs', () => {
    expect(getClassStatus('COMPLETED')).toEqual({ label: 'Đã kết thúc', tone: 'completed' });
    expect(getClassStatus('UPCOMING').label).toBe('Sắp khai giảng');
    expect(getHskLabel('level-hsk-2')).toBe('HSK 2');
    expect(getHskLabel('unknown-level')).toBeNull();
  });

  it('orders events by server date/time, picks the next scheduled session and groups by owned class ID', () => {
    const sessions = [event({ id: 'late', sessionDate: '2026-12-06' }), event({ id: 'cancelled', status: 'CANCELLED', sessionDate: '2026-12-04' }), event({ id: 'early', sessionDate: '2026-12-05', startTime: '08:00' })];
    expect(sortClassSessions(sessions).map((item) => item.id)).toEqual(['cancelled', 'early', 'late']);
    expect(getNextClassSession(sessions, '2026-12-04', Date.parse('2026-12-05T07:00:00+07:00'))?.id).toBe('early');
    expect(getHcmSessionTimestamp(event({ sessionDate: '2026-12-05', startTime: '19:00' }))).toBe(Date.parse('2026-12-05T19:00:00+07:00'));
    expect(groupSessionsByClass(sessions).get('class-1')).toHaveLength(3);
    const afterEveningSession = Date.parse('2026-12-05T20:00:00+07:00');
    expect(getNextClassSession([event({ id: 'already-started', sessionDate: '2026-12-05', startTime: '19:00' }), event({ id: 'tomorrow', sessionDate: '2026-12-06' })], '2026-12-05', afterEveningSession)?.id).toBe('tomorrow');
  });

  it('formats date ranges in Vietnam time and refuses unsafe meeting URLs', () => {
    expect(shiftDateKey('2026-12-01', 1)).toBe('2026-12-02');
    expect(getHcmDateKey(new Date('2026-12-01T18:00:00Z'))).toBe('2026-12-02');
    expect(formatClassDate('not-a-date')).toBe('Chưa cập nhật');
    expect(resolveSafeMeetingUrl('javascript:alert(1)', 'https://app.example.test/')).toBeNull();
    expect(resolveSafeMeetingUrl('http://evil.example/meet', 'https://app.example.test/')).toBeNull();
    expect(resolveSafeMeetingUrl('https://meet.example.test/room', 'https://app.example.test/')).toBe('https://meet.example.test/room');
  });
});
