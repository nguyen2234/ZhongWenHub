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
