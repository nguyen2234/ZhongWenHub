import { authTokenService } from '../../../core/api/client/auth-token.service';
import type { RecentUser } from '../types/dashboard.types';

function getApiUrl(endpoint: string): string {
  const base = (import.meta.env?.VITE_API_BASE_URL as string) || '/api/v1';
  const cleanBase = base.replace(/\/+$/, '');
  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  return `${cleanBase}/${cleanEndpoint}`;
}

export type DashboardRange = 'today' | '7d' | '30d' | '90d' | 'custom';
export type DashboardMetricGroup =
  | 'all'
  | 'users'
  | 'learning'
  | 'vip'
  | 'teaching'
  | 'classes'
  | 'ai'
  | 'support'
  | 'revenue';

export interface AdminDashboardFilter {
  range: DashboardRange;
  startDate?: string;
  endDate?: string;
  role?: string;
  vipPlan?: string;
  status?: string;
  teacherId?: string;
  classId?: string;
  category?: DashboardMetricGroup;
}

export interface AdminActivityItem {
  id: string;
  actionText: string;
  targetName: string;
  actorName: string;
  timeAgo: string;
  timestamp: string;
  category?: string;
}

export interface AdminDashboardDailyPoint {
  date: string;
  label: string;
  userRegistrations: number;
  learningSessions: number;
  completedLessons: number;
  practiceSubmissions: number;
  vipSubscriptions: number;
  packageEnrollments: number;
  assignmentSubmissions: number;
  aiRequests: number;
  confirmedRevenueVnd: number;
}

export interface AdminDashboardDistributionItem {
  key: string;
  label: string;
  count: number;
  percentage: number;
}

export interface AdminDashboardAiFeatureItem {
  feature: string;
  totalRequests: number;
  successRequests: number;
  failedRequests: number;
  avgLatencyMs: number;
  totalTokens: number;
}

export interface AdminDashboardStats {
  appliedRange: string;
  appliedStartDateUtc: string;
  appliedEndDateUtc: string;
  totalStudents: number;
  activeStudentsInRange: number;
  newUsersInRange: number;
  totalTeachers: number;
  activeTeachersInRange: number;
  totalStaff: number;
  totalCourses?: number | null;
  totalClasses?: number | null;
  activeClassesCount: number;
  newClassesInRange: number;
  activeVipSubscriptions: number;
  newVipSubscriptionsInRange: number;
  totalPackageEnrollments: number;
  newPackageEnrollmentsInRange: number;
  pendingSupportTickets?: number | null;
  newSupportTicketsInRange: number;
  openSupportTickets: number;
  inProgressSupportTickets: number;
  resolvedSupportTickets: number;
  activeUsers: number;
  lockedUsers: number;
  newUsers30d: number;
  totalLearningSessionsInRange: number;
  totalCompletedLessonsInRange: number;
  totalAssignmentsInRange: number;
  totalAssignmentSubmissionsInRange: number;
  totalAiRequestsInRange: number;
  aiSuccessRequestsInRange: number;
  aiFailedRequestsInRange: number;
  recentAiFailuresCount: number;
  confirmedTransactionsInRange: number;
  confirmedRevenueVndInRange: number;
  totalVocabularies: number;
  totalGrammarPoints: number;
  totalCharacters: number;
  totalLessons: number;
  totalExercises: number;
  totalVideos: number;
  totalExams: number;
  pendingModerationCount: number;
  dailySeries: AdminDashboardDailyPoint[];
  vipPlanDistribution: AdminDashboardDistributionItem[];
  roleDistribution: AdminDashboardDistributionItem[];
  supportByStatus: AdminDashboardDistributionItem[];
  aiByFeature: AdminDashboardAiFeatureItem[];
  teacherOptions: { id: string; name: string }[];
  classOptions: { id: string; name: string; teacherId: string }[];
  recentActivities: AdminActivityItem[];
}

class AdminDashboardService {
  public async fetchDashboardStats(filter?: Partial<AdminDashboardFilter>): Promise<AdminDashboardStats> {
    const token = authTokenService.getAccessToken();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const params = new URLSearchParams();
    if (filter?.range) params.set('range', filter.range);
    if (filter?.range === 'custom') {
      if (filter.startDate) params.set('startDate', filter.startDate);
      if (filter.endDate) params.set('endDate', filter.endDate);
    }
    if (filter?.role && filter.role !== 'ALL') params.set('role', filter.role);
    if (filter?.vipPlan && filter.vipPlan !== 'ALL') params.set('vipPlan', filter.vipPlan);
    if (filter?.status && filter.status !== 'ALL') params.set('status', filter.status);
    if (filter?.teacherId) params.set('teacherId', filter.teacherId);
    if (filter?.classId) params.set('classId', filter.classId);
    if (filter?.category && filter.category !== 'all') params.set('category', filter.category);

    const qs = params.toString();
    const res = await fetch(getApiUrl(`admin/dashboard/stats${qs ? `?${qs}` : ''}`), {
      headers,
      credentials: 'include',
    });

    if (!res.ok) {
      let msg = `Không thể tải dữ liệu Dashboard (HTTP ${res.status})`;
      try {
        const err = await res.json();
        if (err?.message) msg = err.message;
      } catch {
        // ignore JSON parse error
      }
      throw new Error(msg);
    }

    return await res.json();
  }

  public async fetchRecentUsers(limit: number = 5): Promise<RecentUser[]> {
    const token = authTokenService.getAccessToken();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(getApiUrl(`admin/users?page=1&pageSize=${limit}`), {
      headers,
      credentials: 'include',
    });

    if (!res.ok) {
      throw new Error(`Không thể tải danh sách người dùng gần đây (HTTP ${res.status})`);
    }

    const data = await res.json();
    if (!data || !Array.isArray(data.items)) {
      return [];
    }

    return data.items.map((item: any) => ({
      id: item.id,
      name: item.name || 'Người dùng',
      email: item.email,
      hskLevel: item.hskLevel || 'HSK 1',
      joinedAt: item.joinedAt || 'Gần đây',
      status: (item.status === 'ACTIVE' ? 'active' : item.status === 'PENDING' ? 'pending' : 'inactive') as 'active' | 'inactive' | 'pending',
    }));
  }
}

export const adminDashboardService = new AdminDashboardService();
