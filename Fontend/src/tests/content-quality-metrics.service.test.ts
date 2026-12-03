// @ts-ignore
import { afterEach, describe, expect, it } from 'bun:test';
import { httpClient } from '../core/api/client/http-client';
import { qualityMetricsService } from '../management/content-manager/services/quality-metrics.service';

const originalGet = httpClient.get.bind(httpClient);
const noDataMetrics = {
  totalCourses: 0, totalLessons: 0, totalVocabularies: 0, totalGrammarPoints: 0, totalExercises: 0, totalExams: 0,
  totalContentItems: 0, publishedCount: 0, draftCount: 0, pendingReviewCount: 0, archivedCount: 0,
  incompleteCount: 0, missingRequiredFieldsCount: 0, invalidAnswerExercisesCount: 0,
  qualityPassRate: null, qualityStatus: 'NO_DATA' as const, formulaDescription: 'No content available',
  escalatedIssuesOpenCount: 0, escalatedIssuesOverdueCount: 0, escalatedIssuesResolvedCount: 0, avgIssueResolutionHours: null,
  hskDistribution: [],
};

afterEach(() => { httpClient.get = originalGet; });

describe('Content Manager Quality Metrics API contract', () => {
  it('calls the documented endpoint and sends only supported filters', async () => {
    let captured: { url: string; params?: Record<string, unknown> } | null = null;
    httpClient.get = (async (url: string, options?: { params?: Record<string, unknown> }) => {
      captured = { url, params: options?.params };
      return noDataMetrics;
    }) as typeof httpClient.get;

    const response = await qualityMetricsService.fetch({ hskLevel: 3, contentType: 'GRAMMAR', status: 'PUBLISHED' });
    expect(captured).toEqual({ url: '/content/quality-metrics', params: { hskLevel: 3, contentType: 'GRAMMAR', status: 'PUBLISHED', from: undefined, to: undefined } });
    expect(response.qualityStatus).toBe('NO_DATA');
    expect(response.qualityPassRate).toBeNull();
    expect(response.totalContentItems).toBe(0);
  });

  it('omits ALL filters and preserves explicit UTC date range values', async () => {
    let capturedParams: Record<string, unknown> | undefined;
    httpClient.get = (async (_url: string, options?: { params?: Record<string, unknown> }) => {
      capturedParams = options?.params;
      return noDataMetrics;
    }) as typeof httpClient.get;

    await qualityMetricsService.fetch({ contentType: 'ALL', status: 'ALL', from: '2026-01-01T00:00:00.000Z', to: '2026-01-31T23:59:59.999Z' });
    expect(capturedParams).toEqual({ hskLevel: undefined, contentType: undefined, status: undefined, from: '2026-01-01T00:00:00.000Z', to: '2026-01-31T23:59:59.999Z' });
  });

  it('rejects an invalid server payload instead of displaying fabricated metrics', async () => {
    httpClient.get = (async () => ({ ...noDataMetrics, hskDistribution: null })) as typeof httpClient.get;
    await expect(qualityMetricsService.fetch()).rejects.toThrow('không đúng định dạng');
  });
});
