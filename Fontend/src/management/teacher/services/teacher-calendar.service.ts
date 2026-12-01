import { authTokenService } from '../../../core/api/client/auth-token.service';

export interface CalendarSessionItem {
  id: string;
  classId: string;
  className: string;
  classCode: string;
  hskLevelId: string;
  sessionDate: string; // yyyy-MM-dd
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  timezone: string;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
  locationType: string;
  meetingUrl?: string | null;
  roomLocation?: string | null;
  topic?: string | null;
  notes?: string | null;
  lessonPlanId?: string | null;
  lessonPlanTitle?: string | null;
  recurrenceGroupId?: string | null;
  rescheduledFromId?: string | null;
  cancelledReason?: string | null;
  enrolledStudentsCount: number;
  attendanceRecordedCount: number;
  relatedAssignmentsCount: number;
  isRecurringTemplate: boolean;
}

export interface CreateCalendarSessionPayload {
  classId: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  locationType?: string;
  meetingUrl?: string;
  roomLocation?: string;
  topic?: string;
  notes?: string;
  lessonPlanId?: string | null;
  repeatDaysOfWeek?: string[];
  repeatUntilDate?: string | null;
  sourceTemplateId?: string;
  originalSessionDate?: string;
}

export interface UpdateCalendarSessionPayload {
  sessionDate: string;
  startTime: string;
  endTime: string;
  locationType?: string;
  meetingUrl?: string;
  roomLocation?: string;
  topic?: string;
  notes?: string;
  lessonPlanId?: string | null;
  applyToFutureInSeries?: boolean;
}

function getApiUrl(endpoint: string): string {
  const base = (import.meta.env?.VITE_API_BASE_URL as string) || '/api/v1';
  return `${base.replace(/\/+$/, '')}/${endpoint.replace(/^\/+/, '')}`;
}

function getHeaders(): HeadersInit {
  const token = authTokenService.getAccessToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const json = await res.json();
    return json.detail || json.title || json.message || fallback;
  } catch {
    return fallback;
  }
}

export const teacherCalendarService = {
  async getTeacherCalendar(params: {
    from: string;
    to: string;
    classId?: string;
    status?: string;
  }): Promise<CalendarSessionItem[]> {
    const qs = new URLSearchParams({ from: params.from, to: params.to });
    if (params.classId && params.classId !== 'ALL') qs.append('classId', params.classId);
    if (params.status && params.status !== 'ALL') qs.append('status', params.status);

    const res = await fetch(getApiUrl(`/teacher/calendar?${qs.toString()}`), {
      method: 'GET',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể tải lịch giảng dạy.'));
    return (await res.json()) as CalendarSessionItem[];
  },

  async createSession(payload: CreateCalendarSessionPayload): Promise<CalendarSessionItem[]> {
    const res = await fetch(getApiUrl('/teacher/calendar/sessions'), {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể tạo tiết học.'));
    return (await res.json()) as CalendarSessionItem[];
  },

  async updateSession(sessionId: string, payload: UpdateCalendarSessionPayload): Promise<CalendarSessionItem> {
    const res = await fetch(getApiUrl(`/teacher/calendar/sessions/${sessionId}`), {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể cập nhật tiết học.'));
    return (await res.json()) as CalendarSessionItem;
  },

  async updateSessionStatus(
    sessionId: string,
    status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED',
    cancelledReason?: string
  ): Promise<CalendarSessionItem> {
    const res = await fetch(getApiUrl(`/teacher/calendar/sessions/${sessionId}/status`), {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ status, cancelledReason }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể cập nhật trạng thái tiết học.'));
    return (await res.json()) as CalendarSessionItem;
  },
};
