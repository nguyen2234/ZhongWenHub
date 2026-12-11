import { authTokenService } from '../../../core/api/client/auth-token.service';

/** CalendarSessionItemDto returned by the read-only Teacher calendar endpoint. */
export interface CalendarSessionItem {
  id: string;
  classId: string;
  className: string;
  classCode: string;
  hskLevelId: string;
  sessionDate: string;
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

function getApiUrl(endpoint: string): string {
  const base = (import.meta.env?.VITE_API_BASE_URL as string) || '/api/v1';
  return `${base.replace(/\/+$/, '')}/${endpoint.replace(/^\/+/, '')}`;
}

async function parseError(response: Response): Promise<string> {
  try {
    const problem = await response.json();
    return problem.detail || problem.title || problem.message || 'Không thể tải lịch giảng dạy.';
  } catch {
    return 'Không thể tải lịch giảng dạy.';
  }
}

export const teacherCalendarService = {
  async getTeacherCalendar(params: { from: string; to: string; classId?: string; status?: string }): Promise<CalendarSessionItem[]> {
    const query = new URLSearchParams({ from: params.from, to: params.to });
    if (params.classId && params.classId !== 'ALL') query.set('classId', params.classId);
    if (params.status && params.status !== 'ALL') query.set('status', params.status);

    const token = authTokenService.getAccessToken();
    const response = await fetch(getApiUrl(`/teacher/calendar?${query.toString()}`), {
      method: 'GET',
      headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (response.status === 401) {
      authTokenService.clearTokens();
      throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    }
    if (!response.ok) throw new Error(await parseError(response));

    const data: unknown = await response.json();
    if (!Array.isArray(data)) throw new Error('Dữ liệu lịch giảng dạy từ máy chủ không đúng định dạng.');
    return data as CalendarSessionItem[];
  },
};
