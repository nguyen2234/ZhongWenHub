import { httpClient } from '../../../core/api/client/http-client';
import type {
  ExamDetail,
  ExamPage,
  ExamSummary,
  SaveExamAnswersResponse,
  ServerExamAnswerPayload,
  ServerExamAttempt,
  ServerExamResult,
  StudentExamHistoryItem,
} from '../types/exam.types';

export interface ExamListQuery {
  page: number;
  pageSize: number;
  hskLevel?: number;
  search?: string;
}

interface HttpClientLike {
  get<T>(endpoint: string, options?: {
    params?: Record<string, string | number | boolean | undefined | null>;
    signal?: AbortSignal;
  }): Promise<T>;
  post?<T>(endpoint: string, body?: unknown, options?: { signal?: AbortSignal }): Promise<T>;
  put?<T>(endpoint: string, body?: unknown, options?: { signal?: AbortSignal }): Promise<T>;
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

interface BackendAttemptHistoryPage {
  items: StudentExamHistoryItem[];
  page?: number;
  pageNumber?: number;
  pageSize: number;
  totalCount?: number;
  totalItems?: number;
  totalPages: number;
}

export function createMockExamReadService(client: HttpClientLike = httpClient) {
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

    startAttempt(examId: string, signal?: AbortSignal): Promise<ServerExamAttempt> {
      if (!client.post) throw new Error('HTTP client does not support POST.');
      return client.post<ServerExamAttempt>(`/exams/${encodeURIComponent(examId)}/attempts/start`, undefined, { signal });
    },

    getAttempt(attemptId: string, signal?: AbortSignal): Promise<ServerExamAttempt> {
      return client.get<ServerExamAttempt>(`/exams/attempts/${encodeURIComponent(attemptId)}`, { signal });
    },

    saveAttemptAnswers(
      attemptId: string,
      payload: {
        clientSequence: number;
        currentQuestionIndex: number;
        flaggedQuestionIds: string[];
        answers: Record<string, ServerExamAnswerPayload>;
      },
      signal?: AbortSignal
    ): Promise<SaveExamAnswersResponse> {
      if (!client.put) throw new Error('HTTP client does not support PUT.');
      return client.put<SaveExamAnswersResponse>(
        `/exams/attempts/${encodeURIComponent(attemptId)}/answers`,
        payload,
        { signal }
      );
    },

    submitAttempt(
      attemptId: string,
      payload?: {
        currentQuestionIndex?: number;
        flaggedQuestionIds?: string[];
        answers?: Record<string, ServerExamAnswerPayload>;
      },
      signal?: AbortSignal
    ): Promise<ServerExamResult> {
      if (!client.post) throw new Error('HTTP client does not support POST.');
      return client.post<ServerExamResult>(
        `/exams/attempts/${encodeURIComponent(attemptId)}/submit`,
        payload ?? {},
        { signal }
      );
    },

    getAttemptResult(attemptId: string, signal?: AbortSignal): Promise<ServerExamResult> {
      return client.get<ServerExamResult>(`/exams/attempts/${encodeURIComponent(attemptId)}/result`, { signal });
    },

    async getMyAttempts(page = 1, pageSize = 20, signal?: AbortSignal) {
      const response = await client.get<BackendAttemptHistoryPage>('/exams/attempts/my', {
        params: { page, pageSize },
        signal,
      });
      return {
        items: response.items ?? [],
        page: response.page ?? response.pageNumber ?? page,
        pageSize: response.pageSize ?? pageSize,
        totalCount: response.totalCount ?? response.totalItems ?? 0,
        totalPages: response.totalPages ?? 0,
      };
    },
  };
}

export const mockExamReadService = createMockExamReadService();
