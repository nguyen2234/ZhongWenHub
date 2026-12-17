import { describe, expect, it } from 'bun:test';
import type { PracticeQuestionItem, BackendPracticeSubmitResult, SubmitPracticeAnswerPayload } from '../features/practice/services/practice-question-bank.service';
import { submitPracticeSessionFlow } from '../features/practice/practice-session-flow';

const questions: PracticeQuestionItem[] = [
  { id: 'q1', type: 'multiple-choice', skill: 'vocabulary', title: 'Chọn từ phù hợp', instruction: 'Chọn một đáp án', options: ['我', '你'], explanation: '', sourceType: 'multiple-choice' },
  { id: 'q2', type: 'fill-blank', skill: 'grammar', title: 'Điền từ', instruction: 'Hoàn thành câu', explanation: '', sourceType: 'fill-blank' },
];

const serverResult: BackendPracticeSubmitResult = {
  sessionId: 'session-9', status: 'COMPLETED', totalQuestions: 2, correctCount: 1, accuracy: 50,
  xpAwarded: 5, alreadyCompleted: false, timeSpentSeconds: 87, completedAt: '2026-12-02T00:00:00Z',
  questionResults: [
    { questionId: 'q1', title: 'Chọn từ phù hợp', skill: 'vocabulary', hskLevel: 1, difficulty: 'EASY', isCorrect: true, givenAnswer: '我' },
    { questionId: 'q2', title: 'Điền từ', skill: 'grammar', hskLevel: 1, difficulty: 'MEDIUM', isCorrect: false, givenAnswer: '他' , correctAnswer: '她', explanation: 'Dùng đại từ phù hợp với chủ thể.' },
  ],
  updatedWeakAreas: [],
};

describe('Student personal practice flow', () => {
  it('submits one recorded answer per question and keeps an unanswered question explicit', async () => {
    let received: { sessionId: string; answers: SubmitPracticeAnswerPayload[]; time: number } | undefined;
    const flow = await submitPracticeSessionFlow(async (sessionId, answers, time) => {
      received = { sessionId, answers, time };
      return serverResult;
    }, { id: 'session-9', mode: 'skill', title: 'Từ vựng', hskLevel: 1 }, questions, {
      q1: { questionId: 'q1', selectedOption: 0 },
    }, 87);

    expect(received).toEqual({ sessionId: 'session-9', answers: [
      { questionId: 'q1', selectedOption: 0 },
      { questionId: 'q2', selectedOption: null },
    ], time: 87 });
    expect(flow.result).toMatchObject({ sessionId: 'session-9', totalQuestions: 2, correctAnswers: 1, accuracy: 50, xpEarned: 5, timeSpentSeconds: 87, mistakeIds: ['q2'], weakPoints: [{ title: 'Điền từ', count: 1 }] });
  });

  it('uses server review keys and explanations in results without grading before submit', async () => {
    const submitted: SubmitPracticeAnswerPayload[] = [
      { questionId: 'q1', selectedOption: 1 },
      { questionId: 'q2', textAnswer: '他' },
    ];
    const { response } = await submitPracticeSessionFlow(async (_id, answers) => {
      expect(answers).toEqual(submitted);
      return serverResult;
    }, { id: 'session-9', mode: 'quick', title: 'Luyện tổng hợp', hskLevel: 1 }, questions, {
      q1: submitted[0], q2: submitted[1],
    }, 87);

    expect(response.questionResults[1]).toMatchObject({ isCorrect: false, correctAnswer: '她', explanation: 'Dùng đại từ phù hợp với chủ thể.' });
    expect(questions[0].correctOptionIndex).toBeUndefined();
    expect(questions[0].explanation).toBe('');
  });

  it('preserves selection, hint, and skip telemetry in the submitted answer payload', async () => {
    const answers: SubmitPracticeAnswerPayload[] = [];
    await submitPracticeSessionFlow(async (_id, payload) => {
      answers.push(...payload);
      return serverResult;
    }, { id: 'session-9', mode: 'quick', title: 'Luyện nhanh', hskLevel: 1 }, questions, {
      q1: { questionId: 'q1', selectedOption: 0, selectionChangeCount: 2, answerRevisionCount: 3, hintOpenCount: 1 },
      q2: { questionId: 'q2', wasSkipped: true, responseTimeMs: 4000 },
    }, 87);

    expect(answers).toEqual([
      { questionId: 'q1', selectedOption: 0, selectionChangeCount: 2, answerRevisionCount: 3, hintOpenCount: 1 },
      { questionId: 'q2', wasSkipped: true, responseTimeMs: 4000 },
    ]);
  });

  it('propagates submit failures so the active session can be retried', async () => {
    await expect(submitPracticeSessionFlow(async () => { throw new Error('server unavailable'); },
      { id: 'session-9', mode: 'quick', title: 'Luyện nhanh', hskLevel: 1 }, questions, {}, 20)).rejects.toThrow('server unavailable');
  });
});
