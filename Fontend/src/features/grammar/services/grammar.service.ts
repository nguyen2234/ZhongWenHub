import type { GrammarPoint, GrammarExample, GrammarPracticeExercise } from '../types/grammar.types';
import { httpClient } from '../../../core/api/client/http-client';

export interface GrammarFilterParams {
  hskLevel?: number | null;
  category?: string | null;
  searchQuery?: string;
  page?: number;
  pageSize?: number;
}

export interface GrammarListResponse {
  items: GrammarPoint[];
  totalItems: number;
  totalPages: number;
  page: number;
  pageSize: number;
}

function parseJson(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  try { return JSON.parse(raw); } catch { return null; }
}

export function mapGrammarExamples(raw: unknown): GrammarExample[] {
  const parsed = parseJson(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.map((item: any) => ({
    chinese: item?.chinese || item?.zh || item?.hanzi || '',
    pinyin: item?.pinyin || '',
    vietnamese: item?.vietnamese || item?.meaningVi || item?.meaning || '',
  }));
}

export function mapGrammarPractice(raw: unknown): GrammarPracticeExercise | undefined {
  const parsed = parseJson(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
  const data = parsed as Record<string, unknown>;
  const standardAnswer = typeof data.standardAnswer === 'string' ? data.standardAnswer.trim() : '';
  const prompt = typeof data.prompt === 'string' ? data.prompt.trim() : '';
  if (!standardAnswer || !prompt) return undefined;
  return {
    prompt,
    scrambledWords: Array.isArray(data.scrambledWords) ? data.scrambledWords.filter((word): word is string => typeof word === 'string') : [],
    standardAnswer,
    acceptableAnswers: Array.isArray(data.acceptableAnswers) ? data.acceptableAnswers.filter((answer): answer is string => typeof answer === 'string') : [],
    hint: typeof data.hint === 'string' ? data.hint : undefined,
    explanation: typeof data.explanation === 'string' ? data.explanation : '',
  };
}

export function mapGrammarPointDto(dto: any): GrammarPoint {
  return {
    id: String(dto.id ?? ''),
    code: String(dto.code ?? ''),
    title: String(dto.title ?? ''),
    pinyinTitle: String(dto.pinyinTitle ?? ''),
    hskLevel: Number(dto.hskLevel ?? 1),
    category: String(dto.category ?? 'cơ bản') as GrammarPoint['category'],
    structure: String(dto.structureFormula ?? dto.structure ?? ''),
    explanation: String(dto.explanation ?? ''),
    difficulty: String(dto.difficulty ?? 'Dễ') as GrammarPoint['difficulty'],
    examples: mapGrammarExamples(dto.examplesJson ?? dto.examples),
    practice: mapGrammarPractice(dto.practiceJson ?? dto.practice),
    lessonId: dto.lessonId ? String(dto.lessonId) : null,
  };
}

export function evaluateGrammarAnswer(input: string, practice: GrammarPracticeExercise): boolean {
  const normalize = (value: string) => value.replace(/[.,!?。！？\s]/g, '').toLowerCase();
  const answer = normalize(input);
  return answer.length > 0 && [practice.standardAnswer, ...(practice.acceptableAnswers ?? [])].some((item) => normalize(item) === answer);
}

export class GrammarService {
  static async fetchGrammarPointsAsync(params: GrammarFilterParams = {}): Promise<GrammarListResponse> {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const response = await httpClient.get<any>('/content/grammar', {
      params: {
        page,
        pageSize,
        status: 'PUBLISHED',
        hskLevel: params.hskLevel || undefined,
        category: params.category === 'all' ? undefined : params.category || undefined,
        search: params.searchQuery?.trim() || undefined,
      },
    });
    const rawItems = Array.isArray(response) ? response : (Array.isArray(response?.items) ? response.items : []);
    const totalItems = Number(response?.totalItems ?? rawItems.length);
    return {
      items: rawItems.map(mapGrammarPointDto),
      totalItems,
      totalPages: Number(response?.totalPages ?? Math.max(1, Math.ceil(totalItems / pageSize))),
      page: Number(response?.pageNumber ?? response?.page ?? page),
      pageSize: Number(response?.pageSize ?? pageSize),
    };
  }
}
