import { describe, expect, it } from 'bun:test';
import { createMockExamReadService } from '../features/mock-exams/services/mock-exam.service';
import {
  completeExamSession, completeExamWhenExpired, createExamSession, getExamQuestionMode, getExamRemainingSeconds,
  getExamUnsupportedReasons, makeSafeExamRunnerCache, navigateExamQuestion, parseExamOptions,
  persistExamRunner, persistExamSession, readStoredExamRunner, readStoredExamSession,
  scoreExamLocally, toggleExamQuestionFlag, updateExamAnswer,
} from '../features/mock-exams/utils/exam-session';
import type { ExamDetail } from '../features/mock-exams/types/exam.types';

const exam: ExamDetail = {
  id: 'exam-1', code: 'HSK1-MOCK-01', title: 'Đề HSK 1', hskLevel: 1, examType: 'MOCK',
  durationMinutes: 40, passingScore: 12, totalPoints: 20, questionCount: 2, attemptCount: 7,
  status: 'PUBLISHED',
  questions: [
    {
      id: 'q1', sectionName: 'Đọc hiểu', orderIndex: 1, points: 8, exerciseTitle: 'Chọn đáp án',
      exerciseType: 'multiple-choice', exerciseSkill: 'reading', hskLevel: 1,
      promptHanzi: '他在看书。', optionsJson: '["Đọc sách", "Ăn cơm"]',
      correctOptionIndex: 0, correctAnswer: 'Đọc sách', explanation: '看书 nghĩa là đọc sách.',
    },
    {
      id: 'q2', sectionName: 'Đọc hiểu', orderIndex: 2, points: 12, exerciseTitle: 'Điền từ',
      exerciseType: 'fill-blank', exerciseSkill: 'grammar', hskLevel: 1,
      promptVietnamese: 'Điền đáp án đúng.', correctAnswer: '你好', explanation: 'Lời chào cơ bản.',
    },
  ],
};

describe('Student HSK exam behavior', () => {
  it('initializes a local attempt without inventing server attempt ids', () => {
    expect(createExamSession('exam-1', 1_000)).toEqual({
      examId: 'exam-1', startedAt: 1_000, currentQuestionIndex: 0, answers: {},
      flaggedQuestionIds: [], status: 'in-progress',
    });
  });

  it('keeps and updates answers and clamps question navigation', () => {
    const started = createExamSession('exam-1', 1_000);
    const answered = updateExamAnswer(started, 'q1', { kind: 'option', value: 1 });
    const changed = updateExamAnswer(answered, 'q2', { kind: 'text', value: '你好' });
    expect(changed.answers).toEqual({ q1: { kind: 'option', value: 1 }, q2: { kind: 'text', value: '你好' } });
    expect(navigateExamQuestion(changed, 99, 2).currentQuestionIndex).toBe(1);
    expect(navigateExamQuestion(changed, -4, 2).currentQuestionIndex).toBe(0);
  });

  it('toggles review flags and derives countdown from the absolute start time', () => {
    const started = createExamSession('exam-1', 10_000);
    expect(toggleExamQuestionFlag(started, 'q1').flaggedQuestionIds).toEqual(['q1']);
    expect(toggleExamQuestionFlag(toggleExamQuestionFlag(started, 'q1'), 'q1').flaggedQuestionIds).toEqual([]);
    expect(getExamRemainingSeconds(started, 1, 10_000)).toBe(60);
    expect(getExamRemainingSeconds(started, 1, 25_001)).toBe(45);
    expect(getExamRemainingSeconds(started, 1, 80_000)).toBe(0);
  });

  it('completes a timed-out attempt once and ignores later completion calls', () => {
    const started = createExamSession('exam-1', 10_000);
    expect(completeExamWhenExpired(started, 1, 69_000)).toBe(started);
    const completed = completeExamWhenExpired(started, 1, 70_000);
    expect(completed).toMatchObject({ status: 'completed', completedAt: 70_000 });
    expect(completeExamSession(completed, 90_000)).toBe(completed);
    expect(updateExamAnswer(completed, 'q1', { kind: 'option', value: 0 })).toBe(completed);
  });

  it('maps real exam metadata and applies the question points and passing threshold returned by the API', () => {
    const session = updateExamAnswer(
      updateExamAnswer(createExamSession('exam-1', 0), 'q1', { kind: 'option', value: 0 }),
      'q2', { kind: 'text', value: '你好！' },
    );
    const result = scoreExamLocally(exam, session);
    expect(result).toMatchObject({
      score: 20, maxScore: 20, passingScore: 12, isPassed: true,
      correctCount: 2, incorrectCount: 0, unansweredCount: 0,
    });
    expect(result.questions.map((item) => item.earnedPoints)).toEqual([8, 12]);
    const partial = scoreExamLocally(exam, updateExamAnswer(createExamSession('exam-1', 0), 'q2', { kind: 'text', value: '错' }));
    expect(partial).toMatchObject({ score: 0, correctCount: 0, incorrectCount: 1, unansweredCount: 1 });
  });

  it('maps backend choice content and disables question types without required media or a renderer', () => {
    expect(parseExamOptions(exam.questions[0].optionsJson)).toEqual(['Đọc sách', 'Ăn cơm']);
    expect(getExamQuestionMode(exam.questions[0])).toBe('choice');
    expect(getExamQuestionMode(exam.questions[1])).toBe('text');
    const listening = { ...exam.questions[0], sectionName: 'Nghe hiểu', exerciseType: 'listen-choice', exerciseSkill: 'listening' };
    expect(getExamQuestionMode(listening)).toBe('unsupported');
    expect(getExamQuestionMode({ ...exam.questions[0], exerciseSkill: 'listening', exerciseType: 'multiple-choice' })).toBe('unsupported');
    expect(getExamUnsupportedReasons({ ...exam, questions: [listening] })).toEqual([
      'Câu 1: API đề thi chưa trả đường dẫn âm thanh.',
    ]);
  });

  it('restores a browser-tab attempt without persisting answer keys in the cached question package', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
    };
    const safe = makeSafeExamRunnerCache(exam);
    expect(safe.questions[0]).not.toHaveProperty('correctOptionIndex');
    expect(safe.questions[0]).not.toHaveProperty('correctAnswer');
    expect(safe.questions[0]).not.toHaveProperty('explanation');

    const session = updateExamAnswer(createExamSession('exam-1', 50), 'q1', { kind: 'option', value: 0 });
    persistExamSession(session, storage);
    persistExamRunner(exam, storage);
    expect(readStoredExamSession(storage)).toEqual(session);
    expect(readStoredExamRunner(storage)?.questions[0]).not.toHaveProperty('correctOptionIndex');
  });

  it('uses published mock-exam filters and propagates API failures without fixtures', async () => {
    let request: { endpoint: string; params?: Record<string, string | number | boolean | undefined | null> } | undefined;
    const service = createMockExamReadService({
      get: async <T>(endpoint: string, options?: { params?: Record<string, string | number | boolean | undefined | null> }) => {
        request = { endpoint, params: options?.params };
        return { items: [], page: 1, pageSize: 10, totalCount: 0, totalPages: 0 } as T;
      },
    });
    await service.getExams({ page: 1, pageSize: 10, hskLevel: 3, search: 'test' });
    expect(request).toEqual({ endpoint: '/exams', params: { status: 'PUBLISHED', examType: 'MOCK', page: 1, pageSize: 10, hskLevel: 3, search: 'test' } });
    const failedService = createMockExamReadService({ get: async () => { throw new Error('network down'); } });
    await expect(failedService.getExamDetail('exam-1')).rejects.toThrow('network down');
  });
});
