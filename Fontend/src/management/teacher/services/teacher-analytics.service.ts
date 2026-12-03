import { httpClient } from '../../../core/api/client/http-client';

export interface TeacherAnalyticsInterpretation {
  summary: string;
  masteredAreas: string[];
  weakAreas: string[];
  recommendations: string[];
  recommendedLessonTopic?: string | null;
  recommendedAssignmentTopic?: string | null;
  provider: string;
  model: string;
}
export interface ScoreTrendPoint { date: string; title: string; scorePercent: number; }
export interface ScoreDistributionBucket { label: string; count: number; }
interface AnalyticsBase {
  fromUtc: string; toUtc: string; submissionCount: number; gradedCount: number;
  completionRate: number; averageScorePercent: number | null; passRate: number | null;
  attendanceRate: number | null; insufficientData: boolean; insufficientDataReason?: string | null;
  interpretationStatus: 'READY' | 'SKIPPED' | 'INSUFFICIENT_DATA' | 'UNAVAILABLE';
  interpretationErrorCode?: string | null; interpretation?: TeacherAnalyticsInterpretation | null;
}
export interface StudentLearningAnalytics extends AnalyticsBase {
  studentId: string; studentName: string; assignedCount: number; scoreTrend: ScoreTrendPoint[]; weakQuestionTypes: string[];
}
export interface ClassLearningAnalytics extends AnalyticsBase {
  classId: string; className: string; studentCount: number; scoreDistribution: ScoreDistributionBucket[];
  atRiskStudents: Array<{ studentId: string; studentName: string; classId: string; className: string; averageScore: number | null; attendanceRate: number | null; reason: string; }>
}
const query = (params: Record<string, string | boolean | undefined>) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => { if (value !== undefined && value !== '') search.set(key, String(value)); });
  return search.toString();
};
export const teacherAnalyticsService = {
  getStudent: (studentId: string, options: { from?: string; to?: string; includeAi?: boolean } = {}) =>
    httpClient.get<StudentLearningAnalytics>(`/teacher/analytics/student?${query({ studentId, ...options })}`),
  getClass: (classId: string, options: { from?: string; to?: string; includeAi?: boolean } = {}) =>
    httpClient.get<ClassLearningAnalytics>(`/teacher/analytics/class?${query({ classId, ...options })}`),
};
