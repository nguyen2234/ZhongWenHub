import { authTokenService } from '../../../core/api/client/auth-token.service';
import type { PaginatedResponse } from '../../shared/types';

export interface TeacherStudentClassBadge {
  classId: string;
  className: string;
  classCode: string;
  memberStatus: string;
}

export interface TeacherStudentListItem {
  studentId: string;
  fullName: string;
  classes: TeacherStudentClassBadge[];
  joinedAt: string;
  assignedCount: number;
  completedCount: number;
  averageScore?: number | null;
  recentResultSummary?: string | null;
  attendanceRate?: number | null;
  weakFocusHint?: string | null;
}

export interface TeacherStudentFilter {
  search?: string;
  classId?: string;
  status?: string;
  joinedFrom?: string;
  joinedTo?: string;
  performanceTier?: string;
  sortField?: string;
  sortDirection?: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface TeacherStudentDetail {
  studentId: string;
  fullName: string;
  classes: TeacherStudentClassBadge[];
  joinedAt: string;
  assignedCount: number;
  completedCount: number;
  averageScore?: number | null;
  attendanceRate?: number | null;
  assignments: Array<{
    submissionId: string;
    assignmentId: string;
    assignmentTitle: string;
    classId: string;
    className: string;
    status: string;
    score?: number | null;
    maxScore: number;
    isResultPublished: boolean;
    submittedAt?: string | null;
    feedbackNote?: string | null;
  }>;
  attendances: Array<{
    id: string;
    classId: string;
    className: string;
    attendanceDate: string;
    status: string;
    notes?: string | null;
  }>;
  commonWeaknesses: string[];
  notes: Array<{
    id: string;
    classId?: string | null;
    category: string;
    note: string;
    createdAt: string;
  }>;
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

export const teacherStudentService = {
  async getStudents(filter: TeacherStudentFilter): Promise<PaginatedResponse<TeacherStudentListItem>> {
    const qs = new URLSearchParams({
      page: String(filter.page),
      pageSize: String(filter.pageSize),
    });
    if (filter.search) qs.append('search', filter.search);
    if (filter.classId && filter.classId !== 'ALL') qs.append('classId', filter.classId);
    if (filter.status && filter.status !== 'ALL') qs.append('status', filter.status);
    if (filter.joinedFrom) qs.append('joinedFrom', filter.joinedFrom);
    if (filter.joinedTo) qs.append('joinedTo', filter.joinedTo);
    if (filter.performanceTier && filter.performanceTier !== 'ALL') qs.append('performanceTier', filter.performanceTier);
    if (filter.sortField) qs.append('sortField', filter.sortField);
    if (filter.sortDirection) qs.append('sortDirection', filter.sortDirection);

    const res = await fetch(getApiUrl(`/teacher/students?${qs.toString()}`), {
      method: 'GET',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể tải danh sách học sinh.'));
    const json = await res.json();
    const pageNumber = json.pageNumber || json.page || filter.page;
    return {
      items: json.items || [],
      totalItems: json.totalItems || 0,
      currentPage: pageNumber,
      page: pageNumber,
      pageSize: json.pageSize || filter.pageSize,
      totalPages: json.totalPages || Math.ceil((json.totalItems || 0) / filter.pageSize) || 1,
    };
  },

  async getStudentDetail(studentId: string): Promise<TeacherStudentDetail> {
    const res = await fetch(getApiUrl(`/teacher/students/${studentId}`), {
      method: 'GET',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể tải hồ sơ học sinh.'));
    return (await res.json()) as TeacherStudentDetail;
  },

  async addNote(studentId: string, payload: { classId?: string; category: string; note: string }) {
    const res = await fetch(getApiUrl(`/teacher/students/${studentId}/notes`), {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể lưu ghi chú chuyên môn.'));
    return await res.json();
  },
};
