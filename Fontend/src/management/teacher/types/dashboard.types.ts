import type { ClassSummaryDTO, LocationType } from './class.types';

export type TeacherDashboardRange = 'today' | '7d' | '30d' | '90d' | 'custom';
export type TeacherDashboardMetricGroup =
  | 'all'
  | 'classes'
  | 'assignments'
  | 'packages'
  | 'students'
  | 'support';

export interface TeacherDashboardFilter {
  range: TeacherDashboardRange;
  startDate?: string;
  endDate?: string;
  classId?: string;
  status?: string;
  metricGroup?: TeacherDashboardMetricGroup;
}

export interface TeacherKPIMetrics {
  totalClassesCount: number;
  activeClassesCount: number;
  totalEnrolledStudents: number;
  upcomingSessionsCount: number;
  activeAssignmentsCount: number;
  pendingSubmissionsCount: number;
  publishedResultsCount: number;
  assignmentCompletionRate: number;
  averageAttendanceRate: number | null;
  pendingPackageEnrollmentsCount: number;
  pendingPackageApprovalsCount: number;
  atRiskStudentsCount: number;
  unreadSupportCount: number;
  unreadNotificationsCount: number;
  weeklyTeachingHours: number;
}

export interface TeacherDashboardTimePoint {
  dateKey: string;
  dateLabel: string;
  assignmentsAssigned: number;
  submissionsCount: number;
  averageScore?: number | null;
  packageEnrollments: number;
  learningActivities: number;
}

export interface TeacherClassPerformanceBar {
  classId: string;
  className: string;
  classCode: string;
  studentCount: number;
  averageScore?: number | null;
  completionRate: number;
}

export interface TeacherDashboardCharts {
  timeSeries: TeacherDashboardTimePoint[];
  classPerformance: TeacherClassPerformanceBar[];
  completedSubmissions: number;
  inProgressSubmissions: number;
  pendingGradingSubmissions: number;
}

export interface UpcomingDueAssignment {
  id: string;
  title: string;
  classId?: string;
  className: string;
  dueDate?: string;
  submittedCount: number;
  targetCount: number;
}

export interface PendingPackageEnrollmentItem {
  enrollmentId: string;
  packageId: string;
  packageTitle: string;
  studentId: string;
  studentName: string;
  agreedPriceVnd: number;
  createdAt: string;
}

export interface AtRiskStudentItem {
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  averageScore?: number | null;
  attendanceRate?: number | null;
  reason: string;
}

export interface TeacherSupportSummaryItem {
  ticketId: string;
  ticketCode: string;
  subject: string;
  status: string;
  updatedAt: string;
}

export interface UpcomingTeachingSession {
  id: string;
  classId: string;
  className: string;
  classCode: string;
  hskLevelName: string;
  hskLevelColor: string;
  dayOfWeekText: string;
  dateFormatted: string;
  timeRange: string;
  locationType: LocationType;
  meetingUrl?: string;
  roomLocation?: string;
  enrolledStudentsCount: number;
  lessonTopicPreview?: string;
  isToday: boolean;
}

export interface DemoSubmissionItem {
  id: string;
  assignmentId?: string;
  assignmentTitle: string;
  classId: string;
  className: string;
  studentId: string;
  studentName: string;
  studentAvatarUrl?: string;
  submittedAt: string;
  submittedTimeAgo: string;
  status: 'SUBMITTED' | 'GRADING' | 'GRADED' | 'LATE';
  score?: number;
}

export interface RecentClassActivity {
  id: string;
  timestamp: string;
  timeAgo: string;
  type: 'ENROLLMENT' | 'SUBMISSION' | 'SCHEDULE' | 'SYSTEM';
  title: string;
  description: string;
  classId?: string;
}

export interface TeacherQuickAction {
  id: string;
  label: string;
  description: string;
  path: string;
  iconName: string;
  badge?: string;
}

export interface TeacherDashboardDTO {
  teacherId: string;
  teacherName: string;
  teacherEmail: string;
  filterStartUtc?: string;
  filterEndUtc?: string;
  metrics: TeacherKPIMetrics;
  charts?: TeacherDashboardCharts;
  upcomingSessions: UpcomingTeachingSession[];
  activeClasses: ClassSummaryDTO[];
  upcomingDueAssignments?: UpcomingDueAssignment[];
  pendingSubmissions: DemoSubmissionItem[];
  pendingEnrollments?: PendingPackageEnrollmentItem[];
  atRiskStudents?: AtRiskStudentItem[];
  openSupportTickets?: TeacherSupportSummaryItem[];
  recentActivities: RecentClassActivity[];
  quickActions: TeacherQuickAction[];
}
