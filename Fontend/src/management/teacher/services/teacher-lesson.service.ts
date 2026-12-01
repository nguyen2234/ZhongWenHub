import { authTokenService } from '../../../core/api/client/auth-token.service';
import type { PaginatedResponse } from '../../shared/types';

export interface LessonVocabularyItem {
  hanzi: string;
  pinyin: string;
  meaning: string;
  example?: string;
}

export interface LessonGrammarItem {
  pattern: string;
  explanation: string;
  examples: string[];
}

export interface LessonExampleItem {
  zh: string;
  pinyin: string;
  vi: string;
}

export interface LessonTeachingStage {
  stage: string;
  durationMinutes: number;
  teacherActivity: string;
  studentActivity: string;
}

export interface LessonPracticeActivity {
  title: string;
  instructions: string;
}

export interface LessonReviewQuestion {
  question: string;
  answer: string;
}

export interface LessonCustomSection {
  id: string;
  title: string;
  content: string;
}

export interface TeacherLessonSections {
  objectives: string;
  keyKnowledge: string;
  vocabularies: LessonVocabularyItem[];
  grammarPoints: LessonGrammarItem[];
  examples: LessonExampleItem[];
  teachingFlow: LessonTeachingStage[];
  practiceActivities: LessonPracticeActivity[];
  reviewQuestions: LessonReviewQuestion[];
  summary: string;
  notesAndReferences: string;
  customSections: LessonCustomSection[];
}

export interface TeacherLessonSummary {
  id: string;
  title: string;
  hskLevelId: string;
  topic: string;
  durationMinutes: number;
  status: 'DRAFT' | 'READY' | 'ARCHIVED';
  sourceType: 'MANUAL' | 'AI' | 'DUPLICATED';
  currentVersion: number;
  usageCount: number;
  createdAt: string;
  updatedAt?: string | null;
}

export interface TeacherLessonDetail extends TeacherLessonSummary {
  aiPromptSummary?: string | null;
  sections: TeacherLessonSections;
}

export interface SaveTeacherLessonPayload {
  title: string;
  hskLevelId: string;
  topic: string;
  durationMinutes: number;
  status: 'DRAFT' | 'READY' | 'ARCHIVED';
  sourceType: 'MANUAL' | 'AI' | 'DUPLICATED';
  aiPromptSummary?: string;
  sections: TeacherLessonSections;
}

export interface GenerateAILessonRequest {
  topic: string;
  hskLevelId: string;
  durationMinutes: number;
  objectives?: string;
  weakAreasToReinforce?: string;
  targetAudience?: string;
  customInstructions?: string;
}

export interface GenerateAILessonResponse {
  title: string;
  hskLevelId: string;
  topic: string;
  durationMinutes: number;
  sections: TeacherLessonSections;
  provider: string;
  model: string;
  latencyMs: number;
}

export const EMPTY_LESSON_SECTIONS: TeacherLessonSections = {
  objectives: '',
  keyKnowledge: '',
  vocabularies: [],
  grammarPoints: [],
  examples: [],
  teachingFlow: [],
  practiceActivities: [],
  reviewQuestions: [],
  summary: '',
  notesAndReferences: '',
  customSections: [],
};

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

export const teacherLessonService = {
  async getLessons(params: {
    search?: string;
    hskLevelId?: string;
    topic?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResponse<TeacherLessonSummary>> {
    const qs = new URLSearchParams({
      page: String(params.page ?? 1),
      pageSize: String(params.pageSize ?? 15),
    });
    if (params.search) qs.append('search', params.search);
    if (params.hskLevelId && params.hskLevelId !== 'ALL') qs.append('hskLevelId', params.hskLevelId);
    if (params.topic) qs.append('topic', params.topic);
    if (params.status && params.status !== 'ALL') qs.append('status', params.status);

    const res = await fetch(getApiUrl(`/teacher/lessons?${qs.toString()}`), {
      method: 'GET',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể tải kho bài giảng.'));
    const json = await res.json();
    const pageNumber = json.pageNumber || json.page || params.page || 1;
    const pageSize = json.pageSize || params.pageSize || 15;
    return {
      items: json.items || [],
      totalItems: json.totalItems || 0,
      currentPage: pageNumber,
      page: pageNumber,
      pageSize,
      totalPages: json.totalPages || Math.ceil((json.totalItems || 0) / pageSize) || 1,
    };
  },

  async getLessonById(id: string): Promise<TeacherLessonDetail> {
    const res = await fetch(getApiUrl(`/teacher/lessons/${id}`), {
      method: 'GET',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể tải chi tiết bài giảng.'));
    return (await res.json()) as TeacherLessonDetail;
  },

  async createLesson(payload: SaveTeacherLessonPayload): Promise<TeacherLessonDetail> {
    const res = await fetch(getApiUrl('/teacher/lessons'), {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể tạo bài giảng.'));
    return (await res.json()) as TeacherLessonDetail;
  },

  async updateLesson(id: string, payload: SaveTeacherLessonPayload): Promise<TeacherLessonDetail> {
    const res = await fetch(getApiUrl(`/teacher/lessons/${id}`), {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể cập nhật bài giảng.'));
    return (await res.json()) as TeacherLessonDetail;
  },

  async duplicateLesson(id: string): Promise<TeacherLessonDetail> {
    const res = await fetch(getApiUrl(`/teacher/lessons/${id}/duplicate`), {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể nhân bản bài giảng.'));
    return (await res.json()) as TeacherLessonDetail;
  },

  async deleteOrArchiveLesson(id: string): Promise<void> {
    const res = await fetch(getApiUrl(`/teacher/lessons/${id}`), {
      method: 'DELETE',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể lưu trữ/xóa bài giảng.'));
  },

  async generateWithAI(payload: GenerateAILessonRequest): Promise<GenerateAILessonResponse> {
    const res = await fetch(getApiUrl('/teacher/lessons/ai-generate'), {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể sinh bài giảng bằng AI.'));
    return (await res.json()) as GenerateAILessonResponse;
  },

  async regenerateSection(payload: {
    sectionKey: string;
    topic: string;
    hskLevelId: string;
    instruction?: string;
    currentSectionJson?: string;
  }): Promise<{ sectionKey: string; value: unknown; provider: string; model: string }> {
    const res = await fetch(getApiUrl('/teacher/lessons/ai-regenerate-section'), {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Không thể tạo lại phần bài giảng bằng AI.'));
    return await res.json();
  },
};
