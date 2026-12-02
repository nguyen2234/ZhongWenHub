import { normalizeAnswerText } from '../../exercise-engine/utils/answer-grading';
import type {
  ExamAnswer,
  ExamDetail,
  ExamQuestionItem,
  ExamSessionRecord,
  LocalExamResult,
} from '../types/exam.types';

export const EXAM_SESSION_STORAGE_KEY = 'zwh.student.mock-exam-session.v1';
export const EXAM_RUNNER_CACHE_KEY = 'zwh.student.mock-exam-runner.v1';

export type ExamQuestionMode = 'choice' | 'text' | 'unsupported';

export function parseExamOptions(rawOptions?: string | null): string[] {
  if (!rawOptions?.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(rawOptions);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((option) => {
      if (typeof option === 'string' || typeof option === 'number') return String(option);
      if (option && typeof option === 'object') {
        const item = option as Record<string, unknown>;
        return String(item.text ?? item.label ?? item.value ?? '');
      }
      return '';
    }).filter(Boolean);
  } catch {
    return [];
  }
}

export function getExamQuestionMode(question: ExamQuestionItem): ExamQuestionMode {
  const type = question.exerciseType.trim().toLowerCase().replaceAll('_', '-');
  const isListeningQuestion =
    type.startsWith('listen') ||
    type === 'listening' ||
    question.exerciseSkill.toLowerCase().includes('listen') ||
    question.sectionName.toLowerCase().includes('nghe');
  if (isListeningQuestion) return 'unsupported';
  if (type === 'multiple-choice') {
    const options = parseExamOptions(question.optionsJson);
    return options.length > 1 && Number.isInteger(question.correctOptionIndex) &&
      Number(question.correctOptionIndex) >= 0 && Number(question.correctOptionIndex) < options.length
      ? 'choice'
      : 'unsupported';
  }
  if (
    ['fill-blank', 'fill-in-the-blank', 'chinese-to-vietnamese', 'vietnamese-to-chinese', 'sentence-order'].includes(type) &&
    Boolean(question.correctAnswer?.trim())
  ) return 'text';
  return 'unsupported';
}

export function getExamUnsupportedReasons(exam: ExamDetail): string[] {
  return exam.questions.flatMap((question) => {
    const mode = getExamQuestionMode(question);
    if (mode !== 'unsupported') return [];
    const type = question.exerciseType.trim().toLowerCase();
    if (
      type.startsWith('listen') ||
      type === 'listening' ||
      question.exerciseSkill.toLowerCase().includes('listen') ||
      question.sectionName.toLowerCase().includes('nghe')
    ) {
      return [`Câu ${question.orderIndex}: API đề thi chưa trả đường dẫn âm thanh.`];
    }
    return [`Câu ${question.orderIndex}: dạng “${question.exerciseType || 'không xác định'}” chưa có giao diện làm bài an toàn.`];
  });
}

export function createExamSession(examId: string, now = Date.now()): ExamSessionRecord {
  return {
    examId,
    startedAt: now,
    currentQuestionIndex: 0,
    answers: {},
    flaggedQuestionIds: [],
    status: 'in-progress',
  };
}

export function updateExamAnswer(
  session: ExamSessionRecord,
  questionId: string,
  answer: ExamAnswer
): ExamSessionRecord {
  if (session.status !== 'in-progress') return session;
  return { ...session, answers: { ...session.answers, [questionId]: answer } };
}

export function navigateExamQuestion(
  session: ExamSessionRecord,
  targetIndex: number,
  questionCount: number
): ExamSessionRecord {
  if (session.status !== 'in-progress' || questionCount < 1) return session;
  const index = Math.max(0, Math.min(questionCount - 1, Math.trunc(targetIndex)));
  return { ...session, currentQuestionIndex: index };
}

export function toggleExamQuestionFlag(session: ExamSessionRecord, questionId: string): ExamSessionRecord {
  if (session.status !== 'in-progress') return session;
  const flaggedQuestionIds = session.flaggedQuestionIds.includes(questionId)
    ? session.flaggedQuestionIds.filter((id) => id !== questionId)
    : [...session.flaggedQuestionIds, questionId];
  return { ...session, flaggedQuestionIds };
}

export function getExamRemainingSeconds(
  session: Pick<ExamSessionRecord, 'startedAt'>,
  durationMinutes: number,
  now = Date.now()
): number {
  const deadline = session.startedAt + Math.max(0, durationMinutes) * 60_000;
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function completeExamSession(session: ExamSessionRecord, now = Date.now()): ExamSessionRecord {
  if (session.status === 'completed') return session;
  return { ...session, status: 'completed', completedAt: now };
}

export function completeExamWhenExpired(
  session: ExamSessionRecord,
  durationMinutes: number,
  now = Date.now()
): ExamSessionRecord {
  if (session.status === 'completed' || getExamRemainingSeconds(session, durationMinutes, now) > 0) return session;
  return completeExamSession(session, now);
}

export function scoreExamLocally(exam: ExamDetail, session: ExamSessionRecord): LocalExamResult {
  const questions = [...exam.questions].sort((a, b) => a.orderIndex - b.orderIndex);
  const results = questions.map((question) => {
    const answer = session.answers[question.id];
    const mode = getExamQuestionMode(question);
    const options = parseExamOptions(question.optionsJson);
    const answerLabel = answer?.kind === 'option'
      ? options[answer.value] ?? ''
      : answer?.kind === 'text' ? answer.value.trim() : '';
    const correctAnswerLabel = mode === 'choice'
      ? options[Number(question.correctOptionIndex)] ?? ''
      : String(question.correctAnswer ?? '').trim();
    const isAnswered = Boolean(answer && answerLabel.length > 0);
    const isCorrect = isAnswered && (
      mode === 'choice'
        ? answer?.kind === 'option' && answer.value === question.correctOptionIndex
        : answer?.kind === 'text' && normalizeAnswerText(answer.value) === normalizeAnswerText(question.correctAnswer)
    );
    return {
      questionId: question.id,
      sectionName: question.sectionName,
      points: Math.max(0, question.points),
      earnedPoints: isCorrect ? Math.max(0, question.points) : 0,
      status: !isAnswered ? 'unanswered' as const : isCorrect ? 'correct' as const : 'incorrect' as const,
      answerLabel,
      correctAnswerLabel,
      explanation: question.explanation?.trim() || undefined,
    };
  });
  const score = results.reduce((sum, question) => sum + question.earnedPoints, 0);
  const maxScore = results.reduce((sum, question) => sum + question.points, 0);
  return {
    score,
    maxScore,
    passingScore: exam.passingScore,
    isPassed: maxScore > 0 && score >= exam.passingScore,
    correctCount: results.filter((question) => question.status === 'correct').length,
    incorrectCount: results.filter((question) => question.status === 'incorrect').length,
    unansweredCount: results.filter((question) => question.status === 'unanswered').length,
    questions: results,
  };
}

export function readStoredExamSession(storage?: Pick<Storage, 'getItem'> | null): ExamSessionRecord | null {
  try {
    const source = storage === undefined
      ? (typeof window !== 'undefined' ? window.sessionStorage : null)
      : storage;
    if (!source) return null;
    const raw = source.getItem(EXAM_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ExamSessionRecord;
    if (
      typeof parsed.examId === 'string' &&
      Number.isFinite(parsed.startedAt) &&
      ['in-progress', 'completed'].includes(parsed.status) &&
      parsed.answers && typeof parsed.answers === 'object'
    ) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function makeSafeExamRunnerCache(exam: ExamDetail): ExamDetail {
  return {
    ...exam,
    questions: exam.questions.map(({ correctOptionIndex: _correctOptionIndex, correctAnswer: _correctAnswer, explanation: _explanation, ...question }) => question),
  };
}

export function readStoredExamRunner(storage?: Pick<Storage, 'getItem'> | null): ExamDetail | null {
  try {
    const source = storage === undefined
      ? (typeof window !== 'undefined' ? window.sessionStorage : null)
      : storage;
    if (!source) return null;
    const raw = source.getItem(EXAM_RUNNER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ExamDetail;
    return typeof parsed.id === 'string' && Array.isArray(parsed.questions) ? parsed : null;
  } catch {
    return null;
  }
}

export function persistExamSession(session: ExamSessionRecord | null, storage: Pick<Storage, 'setItem' | 'removeItem'> | null = typeof window !== 'undefined' ? window.sessionStorage : null): void {
  if (!storage) return;
  if (!session) storage.removeItem(EXAM_SESSION_STORAGE_KEY);
  else storage.setItem(EXAM_SESSION_STORAGE_KEY, JSON.stringify(session));
}

export function persistExamRunner(exam: ExamDetail | null, storage: Pick<Storage, 'setItem' | 'removeItem'> | null = typeof window !== 'undefined' ? window.sessionStorage : null): void {
  if (!storage) return;
  if (exam) storage.setItem(EXAM_RUNNER_CACHE_KEY, JSON.stringify(makeSafeExamRunnerCache(exam)));
  else storage.removeItem(EXAM_RUNNER_CACHE_KEY);
}
