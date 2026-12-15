import { afterEach, describe, expect, it } from 'bun:test';
import { authTokenService } from '../core/api/client/auth-token.service';
import { studentAttemptService } from '../features/homework/services/student-attempt.service';
import { studentHomeworkService } from '../features/homework/services/student-homework.service';
import { isHomeworkPastDue, mapBackendHomeworkQuestionType } from '../features/homework/homework.utils';
import type { StudentQuestionAnswer } from '../features/homework/types/student-homework.types';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; authTokenService.clearTokens(); });

describe('Student homework behavior against the backend contract', () => {
  it('maps server submission state, attempts, score and latest submission without inventing policy values', async () => {
    authTokenService.setTokens({ accessToken: 'student-token' });
    globalThis.fetch = (async () => new Response(JSON.stringify([{
      assignmentId: 'asgn-11', title: 'Bài luyện cấu trúc câu', description: 'Hoàn thành phần 1',
      hskLevelId: 'level-hsk-2', classId: 'class-3', className: 'HSK 2 tối', dueDate: null,
      timeLimitMinutes: 0, maxAttempts: 2, attemptsUsed: 1, status: 'GRADING',
      bestScore: 72, maxScore: 100, isPassed: true, lastSubmissionId: 'submission-11',
    }]), { status: 200 })) as typeof fetch;
    const list = await studentHomeworkService.getMyAssignments('student-11');
    expect(list[0]).toMatchObject({ status: 'GRADING', attemptsUsed: 1, bestScore: 72, lastSubmissionId: 'submission-11', className: 'HSK 2 tối' });
    expect(list[0].questionCount).toBeUndefined();
    expect(list[0].allowLateSubmission).toBeUndefined();
    expect(list[0].passingPoints).toBeUndefined();
  });

  it('keeps API and malformed-payload errors distinct from an empty assignment list', async () => {
    authTokenService.setTokens({ accessToken: 'student-token' });
    globalThis.fetch = (async () => new Response('[]', { status: 200 })) as typeof fetch;
    await expect(studentHomeworkService.getMyAssignments('student-11')).resolves.toEqual([]);
    globalThis.fetch = (async () => new Response(JSON.stringify({ detail: 'Không thể tải bài tập lúc này.' }), { status: 503 })) as typeof fetch;
    await expect(studentHomeworkService.getMyAssignments('student-11')).rejects.toThrow('Không thể tải bài tập lúc này.');
    globalThis.fetch = (async () => new Response(JSON.stringify({ data: [] }), { status: 200 })) as typeof fetch;
    await expect(studentHomeworkService.getMyAssignments('student-11')).rejects.toThrow('Dữ liệu bài tập không đúng định dạng.');
  });

  it('compares absolute deadlines at the server timestamp and treats missing or invalid deadlines as unknown', () => {
    const now = Date.parse('2026-12-02T05:00:00Z');
    expect(isHomeworkPastDue('2026-12-02T04:59:59Z', now)).toBe(true);
    expect(isHomeworkPastDue('2026-12-02T05:00:00Z', now)).toBe(false);
    expect(isHomeworkPastDue('2026-12-02T05:00:01Z', now)).toBe(false);
    expect(isHomeworkPastDue(undefined, now)).toBe(false);
    expect(isHomeworkPastDue('not-a-date', now)).toBe(false);
  });

  it('maps single choice, true/false, fill blank and essay safely; blocks unsupported multi-select payloads', () => {
    expect(mapBackendHomeworkQuestionType('SINGLE_CHOICE')).toMatchObject({ exerciseType: 'multiple-choice', supported: true });
    expect(mapBackendHomeworkQuestionType('TRUE_FALSE')).toMatchObject({ exerciseType: 'multiple-choice', supported: true });
    expect(mapBackendHomeworkQuestionType('FILL_BLANK')).toMatchObject({ exerciseType: 'fill-blank', supported: true });
    expect(mapBackendHomeworkQuestionType('ESSAY')).toMatchObject({ exerciseType: 'fill-blank', supported: true });
    expect(mapBackendHomeworkQuestionType('MULTIPLE_CHOICE').supported).toBe(false);
  });

  it('maps the start response to a sanitized runner and carries the server submission identity', async () => {
    authTokenService.setTokens({ accessToken: 'student-token' });
    globalThis.fetch = (async () => new Response(JSON.stringify({
      submissionId: 'sub-runner', assignmentId: 'asgn-runner', title: 'Ngữ pháp', description: 'Làm câu hỏi',
      timeLimitMinutes: 15, maxAttempts: 2, attemptNumber: 1, startedAt: '2026-12-02T05:00:00Z', totalPoints: 10,
      questions: [
        { id: 'q-choice', prompt: '选择', questionType: 'SINGLE_CHOICE', options: ['A', 'B'], points: 5, orderIndex: 0 },
        { id: 'q-essay', prompt: '说明', questionType: 'ESSAY', options: null, points: 5, orderIndex: 1, correctAnswer: 'hidden' },
      ],
    }), { status: 200 })) as typeof fetch;
    const runner = await studentHomeworkService.getAssignmentRunner('asgn-runner', 'student-11');
    expect(runner).toMatchObject({ submissionId: 'sub-runner', attemptNumber: 1, timeLimitMinutes: 15 });
    expect(runner?.questions.map((question) => [question.exerciseType, question.isSupported])).toEqual([['multiple-choice', true], ['fill-blank', true]]);
    expect(JSON.stringify(runner)).not.toContain('hidden');
  });

  it('preserves a student draft when submission fails and coalesces concurrent submit clicks', async () => {
    authTokenService.setTokens({ accessToken: 'student-token' });
    const studentId = 'student-homework-lock';
    const attemptId = `submission-lock-${Date.now()}`;
    const attempt = studentAttemptService.rememberServerAttempt({ submissionId: attemptId, assignmentId: 'asgn-lock', startedAt: new Date().toISOString(), timeLimitMinutes: 20 }, studentId);
    const answer: StudentQuestionAnswer = { questionId: 'question-lock', exerciseType: 'multiple-choice' as never, value: 'B', answeredAt: new Date().toISOString() };
    const draftResponse = () => new Response(JSON.stringify({ draftVersion: 1, staleIgnored: false }), { status: 200 });
    globalThis.fetch = (async () => draftResponse()) as typeof fetch;
    await studentAttemptService.saveAttemptAnswers(attemptId, studentId, { 'question-lock': answer }, 1);
    let calls = 0;
    let submittedPayload: unknown;
    globalThis.fetch = (async (input: RequestInfo | URL, options?: RequestInit) => {
      if (String(input).endsWith('/draft')) return draftResponse();
      calls++;
      submittedPayload = JSON.parse(String(options?.body));
      await new Promise((resolve) => setTimeout(resolve, 10));
      return new Response(JSON.stringify({ submissionId: attemptId, assignmentId: 'asgn-lock', status: 'GRADING', score: 0, maxScore: 100, isPassed: false, submittedAt: new Date().toISOString(), timeSpentSeconds: 93 }), { status: 200 });
    }) as typeof fetch;
    const answers = { 'question-lock': answer };
    const [first, second] = await Promise.all([
      studentAttemptService.submitAttempt(attemptId, studentId, answers, 93),
      studentAttemptService.submitAttempt(attemptId, studentId, answers, 93),
    ]);
    expect(calls).toBe(1);
    expect(submittedPayload).toMatchObject({ timeSpentSeconds: 93, answers: [{ questionId: 'question-lock', selectedOption: 'B' }] });
    expect(first.status).toBe('GRADING');
    expect(second.status).toBe('GRADING');

    const failedId = `submission-failed-${Date.now()}`;
    studentAttemptService.rememberServerAttempt({ submissionId: failedId, assignmentId: 'asgn-lock', startedAt: new Date().toISOString() }, studentId);
    globalThis.fetch = (async () => draftResponse()) as typeof fetch;
    await studentAttemptService.saveAttemptAnswers(failedId, studentId, answers, 2);
    globalThis.fetch = (async () => new Response(JSON.stringify({ detail: 'Mạng tạm thời gián đoạn.' }), { status: 503 })) as typeof fetch;
    await expect(studentAttemptService.submitAttempt(failedId, studentId, answers, 30)).rejects.toThrow('Mạng tạm thời gián đoạn.');
    const stillActive = await studentAttemptService.getActiveAttempt('asgn-lock', studentId);
    expect(stillActive?.answers['question-lock'].value).toBe('B');
    expect(attempt.status).toBe('IN_PROGRESS');
  });

  it('isolates answer drafts by both account and server submission id', async () => {
    const submissionId = `shared-id-${Date.now()}`;
    const firstStudent = `student-a-${Date.now()}`;
    const secondStudent = `student-b-${Date.now()}`;
    studentAttemptService.rememberServerAttempt({ submissionId, assignmentId: 'asgn-scope' }, firstStudent);
    studentAttemptService.rememberServerAttempt({ submissionId, assignmentId: 'asgn-scope' }, secondStudent);

    await studentAttemptService.saveAttemptAnswers(submissionId, secondStudent, {
      q1: { questionId: 'q1', exerciseType: 'multiple-choice' as never, value: 'B', answeredAt: new Date().toISOString() },
    }, 1);

    const first = await studentAttemptService.getAttemptsForStudent(firstStudent);
    const second = await studentAttemptService.getAttemptsForStudent(secondStudent);
    expect(first[0].answers).toEqual({});
    expect(second[0].answers.q1.value).toBe('B');
    studentAttemptService.clearUserCache(firstStudent);
    studentAttemptService.clearUserCache(secondStudent);
  });

  it('maps server grading, feedback and answer review response without revealing unavailable review', async () => {
    authTokenService.setTokens({ accessToken: 'student-token' });
    let requestUrl = '';
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requestUrl = String(input);
      return new Response(JSON.stringify({ submissionId: 'submission-result', assignmentId: 'asgn-result', assignmentTitle: 'Bài viết', score: 0, maxScore: 100, isPassed: false, status: 'GRADING', timeSpentSeconds: 70, submittedAt: '2026-12-02T05:00:00Z', feedbackNote: null, showReview: false, reviewQuestions: null }), { status: 200 });
    }) as typeof fetch;
    const result = await studentHomeworkService.getResult('submission-result');
    expect(requestUrl).toContain('/student/homework/submissions/submission-result/result');
    expect(result).toMatchObject({ status: 'GRADING', showReview: false, reviewQuestions: null, score: 0 });

    globalThis.fetch = (async () => new Response(JSON.stringify({ submissionId: 'submission-graded', assignmentId: 'asgn-result', assignmentTitle: 'Bài viết', score: 82, maxScore: 100, isPassed: true, status: 'GRADED', timeSpentSeconds: 70, submittedAt: '2026-12-02T05:00:00Z', feedbackNote: 'Lập luận rõ ràng.', showReview: true, reviewQuestions: [{ questionId: 'q-1', prompt: '说明', questionType: 'ESSAY', studentAnswer: '内容', correctAnswer: null, explanation: null, pointsEarned: 82, maxPoints: 100, isCorrect: true }] }), { status: 200 })) as typeof fetch;
    const graded = await studentHomeworkService.getResult('submission-graded');
    expect(graded).toMatchObject({ status: 'GRADED', score: 82, feedbackNote: 'Lập luận rõ ràng.', showReview: true, reviewQuestions: [{ studentAnswer: '内容', pointsEarned: 82 }] });
  });
});
