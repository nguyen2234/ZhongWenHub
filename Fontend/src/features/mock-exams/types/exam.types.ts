export type ExamSectionName = 'Nghe hiểu' | 'Đọc hiểu' | 'Viết' | string;

export interface ExamSummary {
  id: string;
  code: string;
  title: string;
  hskLevel: number;
  examType: string;
  description?: string | null;
  instructions?: string | null;
  durationMinutes: number;
  passingScore: number;
  totalPoints: number;
  questionCount: number;
  attemptCount: number;
  status: string;
}

export interface ExamQuestionItem {
  id: string;
  sectionName: ExamSectionName;
  orderIndex: number;
  points: number;
  exerciseTitle: string;
  exerciseType: string;
  exerciseSkill: string;
  hskLevel: number;
  promptHanzi?: string | null;
  promptPinyin?: string | null;
  promptVietnamese?: string | null;
  audioUrl?: string | null;
  optionsJson?: string | null;
  correctOptionIndex?: number | null;
  correctAnswer?: string | null;
  explanation?: string | null;
}

export interface ExamDetail extends ExamSummary {
  questions: ExamQuestionItem[];
}

export interface ExamPage {
  items: ExamSummary[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export type ExamAnswer = { kind: 'option'; value: number } | { kind: 'text'; value: string };
export type ExamSessionStatus = 'in-progress' | 'completed';

/** Local browser state only. The current backend has no Student exam-attempt API. */
export interface ExamSessionRecord {
  examId: string;
  startedAt: number;
  currentQuestionIndex: number;
  answers: Record<string, ExamAnswer>;
  flaggedQuestionIds: string[];
  status: ExamSessionStatus;
  completedAt?: number;
}

export interface ExamQuestionResult {
  questionId: string;
  sectionName: string;
  points: number;
  earnedPoints: number;
  status: 'correct' | 'incorrect' | 'unanswered';
  answerLabel: string;
  correctAnswerLabel: string;
  explanation?: string;
}

export interface LocalExamResult {
  score: number;
  maxScore: number;
  passingScore: number;
  isPassed: boolean;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  questions: ExamQuestionResult[];
}

export interface ServerExamAnswerPayload {
  kind: 'option' | 'text';
  optionIndex?: number | null;
  textValue?: string | null;
}

export interface ServerExamAttempt {
  attemptId: string;
  examId: string;
  examCode: string;
  examTitle: string;
  hskLevel: number;
  examType: string;
  description?: string | null;
  instructions?: string | null;
  durationMinutes: number;
  passingScore: number;
  totalPoints: number;
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED' | string;
  examContentVersion?: string | null;
  version: number;
  startedAt: string;
  expiresAt: string;
  serverNow: string;
  remainingSeconds: number;
  submittedAt?: string | null;
  currentQuestionIndex: number;
  flaggedQuestionIds: string[];
  answers: Record<string, ServerExamAnswerPayload>;
  questions: ExamQuestionItem[];
}

export interface SaveExamAnswersResponse {
  attemptId: string;
  version: number;
  status: string;
  expiresAt: string;
  serverNow: string;
  remainingSeconds: number;
  staleIgnored: boolean;
}

export interface ServerExamQuestionResult {
  questionId: string;
  sectionName: string;
  orderIndex: number;
  points: number;
  earnedPoints: number;
  status: 'correct' | 'incorrect' | 'unanswered';
  exerciseTitle: string;
  exerciseType: string;
  promptHanzi?: string | null;
  promptPinyin?: string | null;
  promptVietnamese?: string | null;
  audioUrl?: string | null;
  studentAnswerLabel: string;
  correctOptionIndex?: number | null;
  correctAnswer?: string | null;
  correctAnswerLabel: string;
  explanation?: string | null;
}

export interface ServerExamResult {
  attemptId: string;
  examId: string;
  examCode: string;
  examTitle: string;
  hskLevel: number;
  status: string;
  score: number;
  maxScore: number;
  passingScore: number;
  isPassed: boolean;
  timeSpentSeconds: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  startedAt: string;
  expiresAt: string;
  submittedAt: string;
  xpAwarded: number;
  questions: ServerExamQuestionResult[];
}

export interface StudentExamHistoryItem {
  attemptId: string;
  examId: string;
  examCode: string;
  examTitle: string;
  hskLevel: number;
  examType: string;
  status: string;
  score: number;
  maxScore: number;
  passingScore: number;
  isPassed: boolean;
  timeSpentSeconds: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  startedAt: string;
  expiresAt: string;
  submittedAt?: string | null;
}
