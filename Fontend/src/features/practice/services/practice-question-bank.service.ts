import { httpClient } from '../../../core/api/client/http-client';
import {
  normalizeBackendExerciseType,
  normalizeSkillCategory,
  parseBracketedTokens,
  type SharedExerciseItem,
} from '../../exercise-engine';

export interface AdaptiveWeakArea {
  key: string;
  category: string;
  title: string;
  hskLevel: number;
  recommendedSkill?: string;
  accuracy: number;
  totalAttempts: number;
  wrongCount: number;
  weaknessScore: number;
  reason: string;
}

export interface PracticeStatBucket {
  key: string;
  label: string;
  totalAttempts: number;
  correctCount: number;
  accuracy: number;
}

export interface AdaptiveRecommendationsResponse {
  totalPublishedQuestions: number;
  publishedByHsk: Record<number, number>;
  publishedBySkill: Record<string, number>;
  publishedByDifficulty: Record<string, number>;
  publishedByType?: Record<string, number>;
  publishedByTypeAndHsk?: Record<string, Record<number, number>>;
  availableHskLevels?: number[];
  availableHskLevelsByType?: Record<string, number[]>;
  mistakeReviewCount: number;
  weakAreas: AdaptiveWeakArea[];
  skillStats?: PracticeStatBucket[];
  hskStats?: PracticeStatBucket[];
  grammarStats?: PracticeStatBucket[];
}

export interface StudentPracticeQuestionPayload {
  id: string;
  type: string;
  skill: string;
  hskLevel: number;
  difficulty: string;
  title: string;
  instruction: string;
  promptHanzi?: string;
  promptPinyin?: string;
  promptVietnamese?: string;
  audioUrl?: string;
  matchingPairs?: SharedExerciseItem['matchingPairs'];
  matchingLeftItems?: SharedExerciseItem['matchingLeftItems'];
  matchingRightItems?: SharedExerciseItem['matchingRightItems'];
  sentenceTokens?: string[];
  readingPassage?: string;
  clozeBlanks?: SharedExerciseItem['clozeBlanks'];
  options: string[];
  optionsJson?: string;
  xpReward: number;
  lessonId?: string;
  grammarPointId?: string;
  knowledgePointId?: string;
  selectionReasonCode?: string;
  selectionReasonLabel?: string;
}

export interface PracticeQuestionItem extends SharedExerciseItem {
  sourceType?: string;
  selectionReasonCode?: string;
  selectionReasonLabel?: string;
  knowledgePointId?: string;
}

function normalizeDifficultyToUi(raw?: string): 'easy' | 'medium' | 'hard' {
  const v = (raw || '').toUpperCase();
  if (v === 'EASY') return 'easy';
  if (v === 'HARD') return 'hard';
  return 'medium';
}

function shuffledCopy<T>(items: T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

export interface BackendPracticeSession {
  sessionId: string;
  hskLevel?: number;
  skill?: string;
  difficulty?: string;
  mode: string;
  status: string;
  totalQuestions: number;
  correctCount: number;
  xpAwarded: number;
  accuracy: number;
  timeSpentSeconds: number;
  startedAt: string;
  completedAt?: string;
  questions: StudentPracticeQuestionPayload[];
}

export interface SubmitPracticeAnswerPayload {
  questionId: string;
  responseTimeMs?: number;
  selectionChangeCount?: number;
  answerRevisionCount?: number;
  hintOpenCount?: number;
  wasSkipped?: boolean;
  selectedOption?: number | null;
  orderedTokens?: string[];
  matchedPairs?: string[];
  matchingSelections?: Array<{ leftId: string; rightId: string }>;
  textAnswer?: string;
  clozeAnswers?: string[];
}

export interface BackendQuestionResultItem {
  questionId: string;
  title: string;
  skill: string;
  hskLevel: number;
  difficulty: string;
  isCorrect: boolean;
  givenAnswer: string;
  correctAnswer?: string;
  correctOptionIndex?: number;
  explanation?: string;
}

export interface BackendPracticeSubmitResult {
  sessionId: string;
  status: string;
  totalQuestions: number;
  correctCount: number;
  accuracy: number;
  xpAwarded: number;
  alreadyCompleted: boolean;
  timeSpentSeconds: number;
  completedAt: string;
  questionResults: BackendQuestionResultItem[];
  updatedWeakAreas: AdaptiveWeakArea[];
}

export interface PracticeSessionHistoryItem {
  sessionId: string;
  hskLevel?: number;
  skill?: string;
  difficulty?: string;
  mode: string;
  status: string;
  totalQuestions: number;
  correctCount: number;
  accuracy: number;
  xpAwarded: number;
  timeSpentSeconds: number;
  startedAt: string;
  completedAt?: string;
}

export function adaptPracticeQuestionToShared(q: StudentPracticeQuestionPayload): PracticeQuestionItem {
  const normalizedType = normalizeBackendExerciseType(q.type);
  const options = Array.isArray(q.options) ? q.options.map(String) : [];
  let sentenceTokens: string[] | undefined = Array.isArray(q.sentenceTokens) ? q.sentenceTokens.map(String) : undefined;
  if ((normalizedType === 'sentence-order' || normalizedType === 'listen-order') && options.length === 0 && !sentenceTokens) {
    const tokens = parseBracketedTokens(q.promptHanzi);
    if (tokens.length > 0) sentenceTokens = tokens;
  }

  return {
    id: q.id,
    sourceType: q.type,
    type: normalizedType,
    skill: normalizeSkillCategory(q.skill),
    hskLevel: q.hskLevel || 1,
    difficulty: normalizeDifficultyToUi(q.difficulty),
    title: q.title,
    instruction: q.instruction,
    promptHanzi: q.promptHanzi,
    promptPinyin: q.promptPinyin,
    promptVietnamese: q.promptVietnamese,
    audioUrl: q.audioUrl,
    matchingPairs: Array.isArray(q.matchingPairs) ? q.matchingPairs : undefined,
    matchingLeftItems: Array.isArray(q.matchingLeftItems) ? shuffledCopy(q.matchingLeftItems) : undefined,
    matchingRightItems: Array.isArray(q.matchingRightItems) ? shuffledCopy(q.matchingRightItems) : undefined,
    options: options.length > 0 ? options : undefined,
    sentenceTokens,
    readingPassage: q.readingPassage,
    clozeBlanks: Array.isArray(q.clozeBlanks) ? q.clozeBlanks.map((blank) => ({ id: String(blank.id), options: blank.options })) : undefined,
    // Intentionally omit correctOptionIndex / correctSentence / explanation before submission
    explanation: '',
    xpReward: q.xpReward || 10,
    grammarPoint: q.grammarPointId,
    knowledgePointId: q.knowledgePointId,
    selectionReasonCode: q.selectionReasonCode,
    selectionReasonLabel: q.selectionReasonLabel,
  };
}

class PracticeQuestionBankService {
  private readonly baseEndpoint = '/question-bank';

  async getRecommendations(): Promise<AdaptiveRecommendationsResponse> {
    return httpClient.get<AdaptiveRecommendationsResponse>(`${this.baseEndpoint}/recommendations`);
  }

  async createPracticeSession(params: {
    hskLevel?: number;
    skill?: string;
    difficulty?: string;
    type?: string;
    questionCount?: number;
    mode?: string;
    prioritizeWeakness?: boolean;
  }): Promise<BackendPracticeSession> {
    return httpClient.post<BackendPracticeSession>(`${this.baseEndpoint}/practice-sessions`, {
      hskLevel: params.hskLevel ?? null,
      skill: params.skill ?? null,
      difficulty: params.difficulty ?? null,
      type: params.type ?? null,
      questionCount: params.questionCount ?? 10,
      mode: params.mode ?? 'random',
      prioritizeWeakness: Boolean(params.prioritizeWeakness),
    });
  }

  async submitPracticeSession(
    sessionId: string,
    answers: SubmitPracticeAnswerPayload[],
    timeSpentSeconds: number
  ): Promise<BackendPracticeSubmitResult> {
    return httpClient.post<BackendPracticeSubmitResult>(
      `${this.baseEndpoint}/practice-sessions/${sessionId}/submit`,
      { answers, timeSpentSeconds }
    );
  }

  async getPracticeHistory(limit = 10): Promise<PracticeSessionHistoryItem[]> {
    return httpClient.get<PracticeSessionHistoryItem[]>(`${this.baseEndpoint}/practice-history`, {
      params: { limit },
    });
  }

  async reportQuestion(
    questionId: string,
    reason: string,
    details?: string
  ): Promise<{ questionId: string; reviewStatus: string; tags: string; message: string }> {
    return httpClient.post(`${this.baseEndpoint}/${questionId}/report`, {
      reason,
      details,
    });
  }
}

export const practiceQuestionBankService = new PracticeQuestionBankService();
