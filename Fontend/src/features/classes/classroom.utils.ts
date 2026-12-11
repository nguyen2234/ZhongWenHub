import type { StudentEnrolledClassDTO } from '../../management/teacher/types/class.types';

export interface StudentCalendarSession {
  id: string;
  classId: string;
  className: string;
  classCode: string;
  sessionDate: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  timezone?: string;
  status: string;
  locationType: string;
  meetingUrl?: string | null;
  roomLocation?: string | null;
  topic?: string | null;
  notes?: string | null;
  lessonPlanId?: string | null;
  lessonPlanTitle?: string | null;
  cancelledReason?: string | null;
}

export type ClassStatusTone = 'active' | 'upcoming' | 'completed' | 'draft' | 'neutral';

export function getClassStatus(status?: string | null): { label: string; tone: ClassStatusTone } {
  switch ((status || '').toUpperCase()) {
    case 'ACTIVE': return { label: 'Đang học', tone: 'active' };
    case 'UPCOMING': return { label: 'Sắp khai giảng', tone: 'upcoming' };
    case 'COMPLETED': return { label: 'Đã kết thúc', tone: 'completed' };
    case 'DRAFT': return { label: 'Chưa bắt đầu', tone: 'draft' };
    default: return { label: status || 'Chưa cập nhật', tone: 'neutral' };
  }
}

const HSK_LABELS: Record<string, string> = {
  'level-hsk-1': 'HSK 1', 'level-hsk-2': 'HSK 2', 'level-hsk-3': 'HSK 3',
  'level-hsk-4': 'HSK 4', 'level-hsk-5': 'HSK 5', 'level-hsk-6': 'HSK 6',
  'level-hsk-79': 'HSK 7–9',
};

export function getHskLabel(levelId?: string | null): string | null {
  if (!levelId) return null;
  return HSK_LABELS[levelId] ?? null;
}

export function getHcmDateKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function shiftDateKey(key: string, days: number): string {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export function formatClassDate(value?: string | null, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
  if (!value) return 'Chưa cập nhật';
  const dateOnly = value.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  const date = dateOnly ? new Date(`${dateOnly}T12:00:00+07:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Chưa cập nhật';
  return new Intl.DateTimeFormat('vi-VN', { ...options, timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
}

export function sortClassSessions(sessions: StudentCalendarSession[]): StudentCalendarSession[] {
  return [...sessions].sort((a, b) => `${a.sessionDate}T${a.startTime}`.localeCompare(`${b.sessionDate}T${b.startTime}`));
}

export function getNextClassSession(sessions: StudentCalendarSession[], fromDate = getHcmDateKey(), now = Date.now()): StudentCalendarSession | null {
  return sortClassSessions(sessions).find((session) =>
    session.sessionDate >= fromDate && session.status.toUpperCase() === 'SCHEDULED' && getHcmSessionTimestamp(session) >= now
  ) ?? null;
}

export function getHcmSessionTimestamp(session: Pick<StudentCalendarSession, 'sessionDate' | 'startTime'>): number {
  const time = /^\d{2}:\d{2}$/.test(session.startTime) ? session.startTime : '00:00';
  const timestamp = Date.parse(`${session.sessionDate}T${time}:00+07:00`);
  return Number.isNaN(timestamp) ? Number.MAX_SAFE_INTEGER : timestamp;
}

export function resolveSafeMeetingUrl(value?: string | null, baseUrl = typeof window !== 'undefined' ? window.location.href : 'https://localhost/'): string | null {
  if (!value?.trim()) return null;
  try {
    const target = new URL(value.trim(), baseUrl);
    const base = new URL(baseUrl);
    if (target.username || target.password) return null;
    if (target.protocol === 'https:') return target.href;
    if (target.protocol === 'http:' && target.origin === base.origin) return target.href;
    return null;
  } catch {
    return null;
  }
}

export function groupSessionsByClass(sessions: StudentCalendarSession[]): Map<string, StudentCalendarSession[]> {
  const grouped = new Map<string, StudentCalendarSession[]>();
  for (const session of sortClassSessions(sessions)) {
    const list = grouped.get(session.classId) ?? [];
    list.push(session);
    grouped.set(session.classId, list);
  }
  return grouped;
}

export function getEnrolledClassSearchText(item: StudentEnrolledClassDTO): string {
  return [item.name, item.code, item.teacherName, getHskLabel(item.hskLevelId)].filter(Boolean).join(' ').toLocaleLowerCase('vi');
}
