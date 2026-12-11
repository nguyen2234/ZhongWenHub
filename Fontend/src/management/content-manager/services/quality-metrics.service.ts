import { httpClient } from '../../../core/api/client/http-client';

export type QualityContentType = 'ALL' | 'COURSE' | 'LESSON' | 'VOCABULARY' | 'GRAMMAR' | 'EXERCISE' | 'EXAM';
export type QualityContentStatus = 'ALL' | 'DRAFT' | 'PENDING_REVIEW' | 'PUBLISHED' | 'ARCHIVED';

export interface QualityMetricsFilters {
  hskLevel?: number;
  contentType?: QualityContentType;
  status?: QualityContentStatus;
  from?: string;
  to?: string;
}

export interface ContentQualityMetrics {
  totalCourses: number; totalLessons: number; totalVocabularies: number; totalGrammarPoints: number;
  totalExercises: number; totalExams: number; totalContentItems: number;
  publishedCount: number; draftCount: number; pendingReviewCount: number; archivedCount: number;
  incompleteCount: number; missingRequiredFieldsCount: number; invalidAnswerExercisesCount: number;
  qualityPassRate: number | null; qualityStatus: 'NO_DATA' | 'READY'; formulaDescription: string;
  escalatedIssuesOpenCount: number; escalatedIssuesOverdueCount: number; escalatedIssuesResolvedCount: number;
  avgIssueResolutionHours: number | null;
  hskDistribution: Array<{ hskLevel: number; totalCount: number; publishedCount: number; verifiedPercent: number }>;
}

class QualityMetricsService {
  async fetch(filters: QualityMetricsFilters = {}): Promise<ContentQualityMetrics> {
    const params = {
      hskLevel: filters.hskLevel,
      contentType: filters.contentType && filters.contentType !== 'ALL' ? filters.contentType : undefined,
      status: filters.status && filters.status !== 'ALL' ? filters.status : undefined,
      from: filters.from || undefined,
      to: filters.to || undefined,
    };
    const result = await httpClient.get<ContentQualityMetrics>('/content/quality-metrics', { params });
    if (!result || !Array.isArray(result.hskDistribution) || !['NO_DATA', 'READY'].includes(result.qualityStatus)) {
      throw new Error('Dữ liệu thống kê chất lượng không đúng định dạng máy chủ trả về.');
    }
    return result;
  }
}

export const qualityMetricsService = new QualityMetricsService();
