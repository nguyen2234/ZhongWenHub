import { httpClient } from '../../../core/api/client/http-client';

export interface ConversationScenario {
  code: string;
  minHskLevel: number;
  titleVi: string;
  titleZh: string;
  descriptionVi: string;
}

export interface ConversationCorrection {
  hasError: boolean;
  errorCategory?: string | null;
  explanationVi?: string | null;
  naturalSuggestionZh?: string | null;
  naturalSuggestionPinyin?: string | null;
  naturalSuggestionVi?: string | null;
}

export interface AiConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  contentZh: string;
  pinyin?: string | null;
  contentVi?: string | null;
  correction?: ConversationCorrection | null;
  suggestedReplies: string[];
  createdAt: string;
}

export interface AiConversationSession {
  responseAudioDataUrl?: string | null;
  id: string;
  hskLevel: number;
  scenarioCode: string;
  scenarioTitle: string;
  status: 'ACTIVE' | 'COMPLETED' | string;
  showPinyin: boolean;
  showVietnamese: boolean;
  messageCount: number;
  startedAt: string;
  endedAt?: string | null;
  summaryVi?: string | null;
  pronunciationEvaluationSupported: boolean;
  speechCapabilityNote: string;
  messages: AiConversationMessage[];
}

export interface AiGeneratedExercise {
  id: string;
  hskLevel: number;
  lessonId?: string | null;
  sourceType: 'VOCABULARY' | 'GRAMMAR' | 'READING' | 'WEAKNESS' | string;
  exerciseType: 'multiple-choice' | 'fill-blank' | 'sentence-order' | 'meaning-match' | 'pinyin-match' | 'error-correction' | string;
  originTag: string;
  academicStatus: string;
  sourceReviewNote?: string | null;
  promptZh: string;
  promptPinyin?: string | null;
  promptVi?: string | null;
  options: string[];
  correctIndex?: number | null;
  correctAnswer?: string | null;
  explanationVi: string;
  createdAt: string;
}

export interface AIErrorExample {
  hanzi: string;
  pinyin: string;
  vietnamese: string;
}

export interface AIErrorAnalysisDetail {
  errorType: string;
  errorTypeLabelVi: string;
  whyIncorrectVi: string;
  whyCorrectVi: string;
  knowledgePointVi: string;
  examples: AIErrorExample[];
  recommendedPracticeAction: string;
  recommendedRoute: string;
  isAiGenerated: boolean;
  isFallback: boolean;
}

export interface NextPracticeSuggestion {
  title: string;
  skillCategory: string;
  hskLevel: number;
  actionRoute: string;
  reasonVi: string;
}

export interface AdaptiveExercise {
  id: string;
  hskLevel: number;
  skillCategory: string;
  exerciseType: string;
  originTag: string;
  academicStatus: string;
  sourceReviewNote?: string | null;
  promptZh: string;
  promptPinyin?: string | null;
  promptVi?: string | null;
  options: string[];
  difficultyTag?: string | null;
  targetConcept?: string | null;
}

export interface AdaptiveSession {
  sessionId: string;
  hskLevel: number;
  focusSkill: string;
  mode: string;
  totalQuestions: number;
  strategySummaryVi: string;
  questions: AdaptiveExercise[];
  createdAt: string;
}

export interface GenerateAdaptiveSessionPayload {
  targetHskLevel?: number;
  targetKnowledgePointId?: string;
  focusSkill?: string;
  questionCount?: number;
  availableMinutes?: number;
  preferWeakness?: boolean;
  includeSrsDue?: boolean;
}

export interface RequestErrorAnalysisPayload {
  exerciseId?: string;
  questionText?: string;
  userAnswer?: string;
  correctAnswer?: string;
  skillCategory?: string;
  hskLevel?: number;
}

export interface AiExerciseAttemptResult {
  attemptId: string;
  aiExerciseId: string;
  isCorrect: boolean;
  correctIndex?: number | null;
  correctAnswer?: string | null;
  explanationVi: string;
  skillCategory: string;
  attemptedAt: string;
  errorAnalysis?: AIErrorAnalysisDetail | null;
  nextSuggestion?: NextPracticeSuggestion | null;
}

export interface SkillStatistic {
  skillCategory: string;
  labelVi: string;
  totalAttempts: number;
  correctAttempts: number;
  incorrectAttempts: number;
  accuracyPercent: number;
  hasData: boolean;
  weakTopics: string[];
}

export interface ErrorAnalysisWeakPoint {
  topicTitle: string;
  skillCategory: string;
  hskLevel: number;
  totalAttempts: number;
  incorrectAttempts: number;
  accuracyPercent: number;
  evidenceVi: string;
  suggestedActionRoute: string;
}

export interface ErrorAnalysisReport {
  totalAttemptsAnalyzed: number;
  overallAccuracyPercent: number;
  hasAudioEvaluation: boolean;
  audioEvaluationNote: string;
  skills: SkillStatistic[];
  weakPoints: ErrorAnalysisWeakPoint[];
  generatedAt: string;
}

export interface LearningRecommendationItem {
  id: string;
  priority: number;
  category: string;
  title: string;
  reason: string;
  actionLabel: string;
  destinationRoute: string;
  badge: string;
}

export interface PersonalizedLearningPlan {
  currentHskLevel: number;
  dailyGoalMinutes: number;
  streakDays: number;
  dueSrsWordsCount: number;
  masteredWordsCount: number;
  completedLessonsCount: number;
  totalStudyMinutesLast7Days: number;
  activeDaysLast7Days: number;
  overallAccuracyPercent: number;
  recommendations: LearningRecommendationItem[];
  aiCoachingExplanationVi?: string | null;
  aiFocusTipVi?: string | null;
  usedLlmExplanation: boolean;
  generatedAt: string;
}

export interface SkillCompetency {
  skillCategory: string;
  labelVi: string;
  totalAttempts: number;
  correctAttempts: number;
  accuracyPercent: number;
  masteryScore: number;
  masteryPercent: number;
  confidenceScore: number;
  masteryTier: 'NOT_ASSESSED' | 'NOVICE' | 'EMERGING' | 'COMPETENT' | 'MASTERED' | string;
  isMeasuredRealData: boolean;
  weakTopics: string[];
}

export interface WeakConcept {
  conceptCode: string;
  knowledgePointId: string;
  titleVi: string;
  skillCategory: string;
  hskLevel: number;
  masteryScore: number;
  masteryTier: string;
  totalAttempts: number;
  incorrectAttempts: number;
  confidenceScore: number;
  evidenceStatus: 'INSUFFICIENT_EVIDENCE' | 'TENTATIVE' | 'CONFIRMED' | string;
  evidenceVi: string;
  recommendedActionRoute: string;
}

export interface CompetencyProfile {
  userId: string;
  assessmentStatus: 'NOT_ASSESSED' | 'IN_PROGRESS' | 'ASSESSED' | 'CALIBRATED' | string;
  selectedHskLevel: number;
  estimatedHskLevel: number | null;
  confidenceScore: number;
  overallMasteryPercent: number;
  totalEvaluations: number;
  unclassifiedEvaluationsCount: number;
  lowReliabilitySessionCount: number;
  sessionQualityNoteVi: string;
  hasSpeakingAudioData: boolean;
  speakingAudioNote: string;
  macroSkills: SkillCompetency[];
  topWeakConcepts: WeakConcept[];
  topStrengths: string[];
  lastAssessedAt: string;
  recentSnapshots?: CompetencySnapshot[];
}

export interface CompetencySnapshot {
  sessionId: string;
  knowledgePointId: string;
  titleVi: string;
  skillCategory: string;
  totalAttempts: number;
  incorrectAttempts: number;
  masteryScore: number;
  confidenceScore: number;
  evidenceStatus: string;
  assessedAt: string;
}

export interface RecommendationItemV2 {
  id: string;
  category: 'srs-due' | 'weak-skill' | 'resume-lesson' | 'next-lesson' | 'ai-conversation' | string;
  title: string;
  priority: number;
  utilityScore: number;
  reason: string;
  pedagogicalGoalVi: string;
  evidenceData: Record<string, unknown>;
  estimatedMinutes: number;
  destinationRoute: string;
  badge: string;
  actionLabel: string;
}

export interface PersonalizedLearningPlanV2 {
  userId: string;
  assessmentStatus: string;
  currentHskLevel: number;
  estimatedHskLevel?: number | null;
  availableMinutes: number;
  confidenceScore: number;
  overallMasteryPercent: number;
  dueSrsCount: number;
  masteredWordsCount: number;
  inProgressLessonId?: string | null;
  streakDays: number;
  recommendations: RecommendationItemV2[];
  aiCoachingExplanationVi?: string | null;
  aiFocusTipVi?: string | null;
  usedLlmExplanation: boolean;
  generatedAt: string;
}

export const aiLearningEngineService = {
  getScenarios: () => httpClient.get<ConversationScenario[]>('/ai/conversations/scenarios'),

  listConversations: () => httpClient.get<AiConversationSession[]>('/ai/conversations'),

  getConversation: (sessionId: string) =>
    httpClient.get<AiConversationSession>(`/ai/conversations/${sessionId}`),

  startConversation: (payload: {
    hskLevel: number;
    scenarioCode: string;
    showPinyin: boolean;
    showVietnamese: boolean;
  }) => httpClient.post<AiConversationSession>('/ai/conversations/start', payload, { timeoutMs: 35000 }),

  sendConversationMessage: (
    sessionId: string,
    payload: { message: string; requestVietnamese?: boolean }
  ) =>
    httpClient.post<AiConversationSession>(`/ai/conversations/${sessionId}/messages`, payload, {
      timeoutMs: 35000,
    }),

  updateConversationPreferences: (
    sessionId: string,
    payload: { showPinyin: boolean; showVietnamese: boolean }
  ) =>
    httpClient.put<AiConversationSession>(
      `/ai/conversations/${sessionId}/preferences`,
      payload
    ),

  endConversation: (sessionId: string) =>
    httpClient.post<AiConversationSession>(`/ai/conversations/${sessionId}/end`, {}),

  listAiExercises: (hskLevel?: number, lessonId?: string) => {
    const params = new URLSearchParams();
    if (hskLevel) params.set('hskLevel', String(hskLevel));
    if (lessonId) params.set('lessonId', lessonId);
    const qs = params.toString();
    return httpClient.get<AiGeneratedExercise[]>(`/ai/exercises${qs ? `?${qs}` : ''}`);
  },

  generateAiExercises: (payload: {
    hskLevel: number;
    lessonId?: string;
    sourceType: string;
    exerciseType: string;
    count: number;
  }) => httpClient.post<AiGeneratedExercise[]>('/ai/exercises/generate', payload, { timeoutMs: 35000 }),

  submitAiExerciseAttempt: (
    exerciseId: string,
    payload: { selectedIndex?: number; userAnswer?: string; sessionId?: string; responseTimeMs?: number; selectionChangeCount?: number; answerRevisionCount?: number; hintOpenCount?: number; wasSkipped?: boolean }
  ) => httpClient.post<AiExerciseAttemptResult>(`/ai/exercises/${exerciseId}/attempts`, payload),

  generateAdaptiveSession: (payload: GenerateAdaptiveSessionPayload) =>
    httpClient.post<AdaptiveSession>('/ai/exercises/adaptive/session', payload, { timeoutMs: 35000 }),

  explainErrorDetail: (payload: RequestErrorAnalysisPayload) =>
    httpClient.post<AIErrorAnalysisDetail>('/ai/error-analysis/explain', payload, { timeoutMs: 35000 }),

  getErrorAnalysis: () => httpClient.get<ErrorAnalysisReport>('/ai/error-analysis'),

  getPersonalizedPlan: (explain = false) =>
    httpClient.get<PersonalizedLearningPlan>(`/ai/recommendations?explain=${explain ? 'true' : 'false'}`, {
      timeoutMs: 35000,
    }),

  getCompetencyProfile: (sessionId?: string) => httpClient.get<CompetencyProfile>(`/ai/competency-profile${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''}`),

  getRecommendationsV2: (availableMinutes = 20, explain = false) => {
    const params = new URLSearchParams();
    if (availableMinutes) params.set('availableMinutes', String(availableMinutes));
    if (explain) params.set('explain', 'true');
    const qs = params.toString();
    return httpClient.get<PersonalizedLearningPlanV2>(`/ai/recommendations/v2${qs ? `?${qs}` : ''}`, {
      timeoutMs: 35000,
    });
  },
};
