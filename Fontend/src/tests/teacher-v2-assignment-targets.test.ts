import { afterEach, describe, expect, it, mock } from 'bun:test';
import { authTokenService } from '../core/api/client/auth-token.service';
import { assignmentService } from '../management/teacher/services/assignment.service';

describe('Teacher assignment target API contract', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = originalFetch; authTokenService.clearTokens(); });

  it('sends individual active-student targets separately from class-wide ids', async () => {
    authTokenService.setSession({ accessToken: 'teacher-assignment-test' });
    let createBody: any;
    globalThis.fetch = mock(async (url: any, init?: RequestInit) => {
      if (String(url).includes('/teacher/assignments') && init?.method === 'POST') {
        createBody = JSON.parse(String(init.body));
        return Response.json({ id: 'assignment-1' });
      }
      return Response.json({ id: 'assignment-1', status: 'DRAFT', hskLevelId: 'level-hsk-1', questions: [], targets: [] });
    }) as typeof fetch;

    await assignmentService.createAssignment({
      title: 'Bài củng cố', hskLevelId: 'level-hsk-1', maxAttempts: 1, retakePolicy: 'HIGHEST_SCORE', passingPoints: 1,
      allowLateSubmission: false, latePenaltyPercent: 0, shuffleQuestions: false, showCorrectAnswers: true,
      questions: [{ questionBankId: 'q-1', orderIndex: 0, points: 1 }], targets: [],
      individualTargets: [{ classId: 'class-1', studentId: 'student-1', dueDate: '2026-12-10' }],
    });

    expect(createBody.classIds).toEqual([]);
    expect(createBody.individualTargets).toEqual([{ classId: 'class-1', studentId: 'student-1', dueDate: '2026-12-10' }]);
  });
});
