import { httpClient } from '../../../core/api/client/http-client';
import type { ExamDetail, ExamPage, ExamSummary } from '../types/exam.types';

export interface ExamListQuery {
  page: number;
  pageSize: number;
  hskLevel?: number;
  search?: string;
}

interface HttpGetClient {
  get<T>(endpoint: string, options?: {
    params?: Record<string, string | number | boolean | undefined | null>;
    signal?: AbortSignal;
  }): Promise<T>;
}

interface BackendExamPage {
  items: ExamSummary[];
  page?: number;
  pageNumber?: number;
  pageSize: number;
  totalCount?: number;
  totalItems?: number;
  totalPages: number;
}

export function createMockExamReadService(client: HttpGetClient = httpClient) {
  return {
    async getExams(query: ExamListQuery, signal?: AbortSignal): Promise<ExamPage> {
      const response = await client.get<BackendExamPage>('/exams', {
        params: {
          status: 'PUBLISHED',
          examType: 'MOCK',
          page: query.page,
          pageSize: query.pageSize,
          hskLevel: query.hskLevel,
          search: query.search?.trim() || undefined,
        },
        signal,
      });
      return {
        items: response.items ?? [],
        page: response.page ?? response.pageNumber ?? query.page,
        pageSize: response.pageSize ?? query.pageSize,
        totalCount: response.totalCount ?? response.totalItems ?? 0,
        totalPages: response.totalPages ?? 0,
      };
    },

    getExamDetail(id: string, signal?: AbortSignal): Promise<ExamDetail> {
      return client.get<ExamDetail>(`/exams/${encodeURIComponent(id)}`, { signal });
    },
  };
}

export const mockExamReadService = createMockExamReadService();
