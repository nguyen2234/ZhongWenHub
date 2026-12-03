import { afterEach, describe, expect, it } from 'bun:test';
import { authTokenService } from '../core/api/client/auth-token.service';
import {
  calculatePercent,
  formatDateOnly,
  getCompletedLessonCount,
  getHskProgressDisplay,
  getHskProgressRows,
  getKnowledgeHighlights,
  getOfficialPracticeSessions,
  getRecentActivities,
  STUDENT_PROGRESS_ROUTES,
  summarizeHomework,
  summarizeVocabulary,
} from '../features/progress/services/progress-view-model';
import { loadStudentProgressSources } from '../features/progress/services/student-progress.service';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  authTokenService.clearTokens();
});

describe('Student learning progress behavior', () => {
  it('maps the authenticated learning, path, practice and homework APIs without local demo progress', async () => {
    authTokenService.setTokens({ accessToken: 'student-access-token' });
    const requested: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      requested.push(url);
      if (url.includes('/learning/me')) return new Response(JSON.stringify({
        studentId: 'student-current', selectedHskLevel: 3, completedLessonIds: ['lesson-a', 'lesson-a'],
        lessonProgress: {}, exerciseAttempts: [], userVocabStates: {}, userSrsStates: {}, weakKnowledgePoints: [],
        xpTotal: 0, streakDays: 0, dailyActivityHistory: {},
        hskProgress: [{ hskLevel: 3, courseId: 'course-3', title: 'HSK 3', totalLessons: 3, publishedLessons: 3, completedLessons: 1, percent: 33, isComingSoon: false }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
      if (url.includes('/learning-path/progress')) return new Response(JSON.stringify({ selectedHskLevel: 3, pathProgressPercent: 0, activeMilestoneOrder: 1, totalMilestones: 0, completedMilestones: 0, todayCompletedTasks: 0, todayTotalTasks: 0, currentStreakDays: 0, totalXp: 0, prioritySkills: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
      if (url.includes('/learning-path/current')) return new Response(null, { status: 204 });
      if (url.includes('/learning-path/goals')) return new Response(JSON.stringify({ targetHskLevel: 1, dailyStudyMinutes: 30, studyDaysPerWeek: 5, prioritySkills: [], intensityMode: 'balanced', updatedAt: null }), { status: 200, headers: { 'content-type': 'application/json' } });
      if (url.includes('/question-bank/practice-history')) return new Response(JSON.stringify([]), { status: 200, headers: { 'content-type': 'application/json' } });
      if (url.includes('/student/homework')) return new Response(JSON.stringify([]), { status: 200, headers: { 'content-type': 'application/json' } });
      return new Response('missing route', { status: 404 });
    }) as typeof fetch;

    const sources = await loadStudentProgressSources();
    expect(sources.learning).toMatchObject({ status: 'success', data: { studentId: 'student-current', xpTotal: 0, streakDays: 0 } });
    expect(sources.currentPath).toEqual({ status: 'success', data: null });
    expect(sources.practiceHistory).toEqual({ status: 'success', data: [] });
    expect(sources.homework).toEqual({ status: 'success', data: [] });
    expect(requested.some((url) => url.includes('/mock-exams'))).toBe(false);
    expect(requested.some((url) => url.includes('/student/homework'))).toBe(true);
    expect(requested.some((url) => url.includes('/question-bank/practice-history'))).toBe(true);
  });

  it('keeps zero, no-records, and API failure as distinct states', async () => {
    authTokenService.setTokens({ accessToken: 'student-access-token' });
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/learning/me')) return new Response(JSON.stringify({ studentId: 'student-current', completedLessonIds: [], userVocabStates: {}, weakKnowledgePoints: [], dailyActivityHistory: {}, xpTotal: 0, streakDays: 0 }), { status: 200, headers: { 'content-type': 'application/json' } });
      if (url.includes('/learning-path/current')) return new Response(null, { status: 204 });
      if (url.includes('/question-bank/practice-history')) return new Response('service down', { status: 503 });
      if (url.includes('/learning-path/progress')) return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
      if (url.includes('/learning-path/goals')) return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
      if (url.includes('/student/homework')) return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
      return new Response('', { status: 404 });
    }) as typeof fetch;
    const sources = await loadStudentProgressSources();
    expect(sources.learning).toMatchObject({ status: 'success', data: { xpTotal: 0 } });
    expect(sources.homework).toEqual({ status: 'success', data: [] });
    expect(sources.practiceHistory.status).toBe('error');
    if (sources.practiceHistory.status === 'error') expect(sources.practiceHistory.error).toContain('503');
  });

  it('uses unique lesson IDs and safe denominators for vocabulary mastery', () => {
    expect(getCompletedLessonCount({ completedLessonIds: ['a', 'a', 'b'] } as never)).toBe(2);
    expect(calculatePercent(1, 4)).toBe(25);
    expect(calculatePercent(3, 0)).toBeNull();
    expect(calculatePercent(5, 4)).toBe(100);
    const vocabulary = summarizeVocabulary({ userVocabStates: {
      a: { status: 'mastered', isDueToday: false },
      b: { status: 'learning', isDueToday: true },
      c: { status: 'learning', isDueToday: false },
      d: { status: 'reviewing', isDueToday: true },
    } } as never);
    expect(vocabulary).toMatchObject({ total: 4, due: 2, mastered: 1, masteryPercent: 25, byStatus: { mastered: 1, learning: 2, reviewing: 1 } });
    expect(summarizeVocabulary({ userVocabStates: {} } as never).masteryPercent).toBeNull();
  });

  it('uses API percentages and orders date-only activity without timezone shifts', () => {
    const state = { hskProgress: [
      { hskLevel: 3, courseId: 'c3', title: 'HSK 3', percent: 33, totalLessons: 3, publishedLessons: 3, completedLessons: 1 },
      { hskLevel: 1, courseId: 'c1', title: 'HSK 1', percent: 50, totalLessons: 2, publishedLessons: 2, completedLessons: 1 },
    ] } as never;
    expect(getHskProgressRows(state).map((row) => [row.hskLevel, row.percent])).toEqual([[1, 50], [3, 33]]);
    expect(getHskProgressDisplay({ hskLevel: 2, courseId: 'c2', title: 'HSK 2', totalLessons: 8, publishedLessons: 5, completedLessons: 2, inProgressLessons: 1, percent: 25, isComingSoon: false })).toEqual({ percent: 25, activityLabel: '2/8 bài theo giáo trình · 5 đã xuất bản' });
    expect(getHskProgressDisplay({ hskLevel: 5, courseId: 'c5', title: 'HSK 5', totalLessons: 0, publishedLessons: 0, completedLessons: 0, inProgressLessons: 0, percent: 0, isComingSoon: true }).percent).toBeNull();
    const activities = getRecentActivities({
      late: { date: '2026-11-30', minutes: 9 },
      early: { date: '2026-11-01', minutes: 2 },
      invalid: { date: 'not-a-date', minutes: 88 },
    } as never);
    expect(activities.map((row) => row.date)).toEqual(['2026-11-01', '2026-11-30']);
    expect(formatDateOnly('2026-12-01')).toContain('01');
  });

  it('deduplicates homework by assignment and includes only graded server scores', () => {
    const summary = summarizeHomework([
      { assignmentId: 'a', title: 'A', className: 'Lớp 1', status: 'GRADED', bestScore: 82, maxScore: 100, isPassed: true },
      { assignmentId: 'a', title: 'A', className: 'Lớp 2', status: 'IN_PROGRESS', bestScore: null, maxScore: 100 },
      { assignmentId: 'b', title: 'B', className: 'Lớp 1', status: 'GRADED', bestScore: 0, maxScore: 100, isPassed: false },
      { assignmentId: 'c', title: 'C', className: 'Lớp 3', status: 'SUBMITTED', bestScore: null, maxScore: 100 },
    ]);
    expect(summary).toEqual({ uniqueAssignments: 3, gradedCount: 2, averageBestScore: 41, passedCount: 1 });
  });

  it('maps Backend mastery classifications directly without inventing skill scores', () => {
    const weak = { id: 'weak-1', topicTitle: '把字句', masteryLevel: 'WEAK', accuracy: 38, totalAttempts: 8, correctAttempts: 3 };
    const strong = { id: 'strong-1', topicTitle: '数词', masteryLevel: 'MASTERED', accuracy: 92, totalAttempts: 12, correctAttempts: 11 };
    const awaiting = { id: 'wait-1', topicTitle: '听力词组', masteryLevel: 'INSUFFICIENT_DATA', accuracy: 50, totalAttempts: 1, correctAttempts: 0 };
    expect(getKnowledgeHighlights([weak, strong, awaiting] as never)).toEqual({ strengths: [strong], needsPractice: [weak], insufficient: [awaiting] });
  });

  it('keeps practice history from the official practice service and exposes intended destinations', () => {
    const history = getOfficialPracticeSessions([
      { sessionId: 'older', status: 'COMPLETED', startedAt: '2026-11-01T10:00:00Z' },
      { sessionId: 'newer', status: 'COMPLETED', startedAt: '2026-12-01T10:00:00Z' },
    ] as never);
    expect(history.map((item) => item.sessionId)).toEqual(['newer', 'older']);
    expect(STUDENT_PROGRESS_ROUTES).toEqual({ learningPath: '/learning-path', vocabulary: '/vocabulary', practice: '/practice', homework: '/homework' });
  });
});
