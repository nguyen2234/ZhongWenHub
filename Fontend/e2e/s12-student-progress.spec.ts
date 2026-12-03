import { expect, test, type Page, type Route } from '@playwright/test';

async function installProgressFixtures(page: Page) {
  const calls: string[] = [];
  await page.route('**/api/v1/**', async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    calls.push(`${request.method()} ${path}`);
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

    if (path.endsWith('/auth/refresh')) return json({ accessToken: 'fixture-student-token', expiresIn: 900, user: { id: 'student-progress-fixture', email: 'student@example.test', displayName: 'Học viên thử nghiệm', roles: ['STUDENT'], currentHskLevel: 2 } });
    if (path.endsWith('/learning/me')) return json({
      studentId: 'student-progress-fixture', selectedHskLevel: 2,
      completedLessonIds: ['lesson-1', 'lesson-2', 'lesson-2'], lessonProgress: {}, exerciseAttempts: [],
      userVocabStates: {
        vocab1: { vocabularyId: 'vocab1', status: 'mastered', isDueToday: false },
        vocab2: { vocabularyId: 'vocab2', status: 'learning', isDueToday: true },
      }, userSrsStates: {}, weakKnowledgePoints: [
        { id: 'weak-1', knowledgePointId: 'grammar-ba', topicTitle: '把字句', category: 'grammar', hskLevel: 2, totalAttempts: 8, correctAttempts: 3, incorrectAttempts: 5, accuracy: 38, masteryLevel: 'WEAK', trend: 'stagnant', evidence: '8 lượt luyện tập', suggestedPractice: { title: 'Luyện lại câu chữ 把', route: '/practice', exerciseIds: [] }, lastEvaluatedAt: '2026-12-01T10:00:00Z' },
        { id: 'strong-1', knowledgePointId: 'numbers', topicTitle: 'Số từ', category: 'grammar', hskLevel: 2, totalAttempts: 12, correctAttempts: 11, incorrectAttempts: 1, accuracy: 92, masteryLevel: 'MASTERED', trend: 'improving', evidence: '12 lượt luyện tập', suggestedPractice: { title: 'Ôn thêm', route: '/practice', exerciseIds: [] }, lastEvaluatedAt: '2026-12-01T10:00:00Z' },
      ], xpTotal: 248, streakDays: 4,
      dailyGoal: { targetMinutes: 30, targetXp: 50 },
      dailyActivityHistory: {
        '2026-11-30': { date: '2026-11-30', minutes: 18, xpEarned: 20, completedLessons: ['lesson-1'], exercisesCompleted: 4, reviewsCompleted: 3 },
        '2026-12-01': { date: '2026-12-01', minutes: 32, xpEarned: 40, completedLessons: ['lesson-2'], exercisesCompleted: 7, reviewsCompleted: 2 },
      },
      hskProgress: [{ hskLevel: 2, courseId: 'course-hsk2', title: 'HSK 2 · Giáo trình chuẩn', totalLessons: 20, publishedLessons: 10, completedLessons: 2, inProgressLessons: 1, percent: 20, isComingSoon: false }],
    });
    if (path.endsWith('/learning-path/progress')) return json({ selectedHskLevel: 2, estimatedHskLevel: null, pathProgressPercent: 25, activeMilestoneOrder: 1, totalMilestones: 4, completedMilestones: 1, todayCompletedTasks: 0, todayTotalTasks: 0, currentStreakDays: 4, totalXp: 248, prioritySkills: ['vocabulary'], nextRecommendedActionVi: null });
    if (path.endsWith('/learning-path/current')) return json({ id: 'path-1', userId: 'student-progress-fixture', title: 'Củng cố nền tảng HSK 2', targetHskLevel: 2, totalEstimatedWeeks: 8, totalLessonsCount: 8, completedLessonsCount: 2, overallProgressPercent: 25, status: 'ACTIVE', milestones: [], generatedAt: '2026-11-01T10:00:00Z' });
    if (path.endsWith('/learning-path/goals')) return json({ targetHskLevel: 2, dailyStudyMinutes: 30, studyDaysPerWeek: 5, prioritySkills: ['vocabulary'], intensityMode: 'balanced', updatedAt: '2026-11-01T10:00:00Z' });
    if (path.endsWith('/question-bank/practice-history')) return json([{ sessionId: 'practice-1', hskLevel: 2, skill: 'grammar', mode: 'practice', status: 'COMPLETED', totalQuestions: 20, correctCount: 17, accuracy: 85, xpAwarded: 25, timeSpentSeconds: 520, startedAt: '2026-12-01T08:00:00Z', completedAt: '2026-12-01T08:10:00Z' }]);
    if (path.endsWith('/student/homework')) return json([{ assignmentId: 'assignment-1', title: 'Ôn tập câu chữ 把', className: 'HSK 2 tối', status: 'GRADED', attemptsUsed: 1, bestScore: 91, maxScore: 100, isPassed: true, lastSubmissionId: 'submission-1' }]);
    return json({});
  });
  return calls;
}

test('progress workspace renders backend records and navigation without horizontal overflow', async ({ page }) => {
  const calls = await installProgressFixtures(page);
  await page.goto('/ZhongWenHub/progress');
  await expect(page.getByRole('heading', { name: 'Tiến độ học tập', exact: true })).toBeVisible();
  await expect(page.getByText('Củng cố nền tảng HSK 2')).toBeVisible();
  await expect(page.getByText('20%', { exact: true })).toBeVisible();
  await expect(page.getByText('248 XP')).toBeVisible();
  await expect(page.locator('.homework-grade strong')).toHaveText('91 điểm');
  await expect(page.getByText('85%', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Điểm mạnh và nội dung cần củng cố' })).toBeVisible();
  await expect(page.getByText('把字句')).toBeVisible();
  expect(await page.locator('.student-app-shell').evaluate((node) => getComputedStyle(node).getPropertyValue('--primary').trim())).toBe('#641c2b');
  expect(calls).toContain('GET /api/v1/learning/me');
  expect(calls).toContain('GET /api/v1/learning-path/progress');
  expect(calls).toContain('GET /api/v1/question-bank/practice-history');
  expect(calls).toContain('GET /api/v1/student/homework');
  expect(calls.some((call) => call.includes('/mock-exams'))).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `/tmp/s12-progress-${test.info().project.name}.png`, fullPage: true });
  await page.locator('.lower-grid').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `/tmp/s12-progress-lower-${test.info().project.name}.png` });

  await page.getByRole('button', { name: 'Mở kho từ vựng' }).click();
  await expect(page).toHaveURL(/\/ZhongWenHub\/vocabulary$/);
});

test('real zeroes and no-record states are shown without placeholder chart values', async ({ page }) => {
  await page.route('**/api/v1/**', async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path.endsWith('/auth/refresh')) return json({ accessToken: 'fixture-student-token', expiresIn: 900, user: { id: 'student-zero', email: 'zero@example.test', displayName: 'Học viên', roles: ['STUDENT'] } });
    if (path.endsWith('/learning/me')) return json({ studentId: 'student-zero', completedLessonIds: [], userVocabStates: {}, weakKnowledgePoints: [], xpTotal: 0, streakDays: 0, dailyActivityHistory: {}, hskProgress: [] });
    if (path.endsWith('/learning-path/current')) return route.fulfill({ status: 204 });
    if (path.endsWith('/question-bank/practice-history') || path.endsWith('/student/homework')) return json([]);
    if (path.endsWith('/learning-path/progress') || path.endsWith('/learning-path/goals')) return json({});
    return json({});
  });
  await page.goto('/ZhongWenHub/progress');
  await expect(page.getByRole('heading', { name: 'Tiến độ học tập', exact: true })).toBeVisible();
  await expect(page.getByText('248 XP')).toHaveCount(0);
  await expect(page.locator('.activity-column')).toHaveCount(0);
  await expect(page.getByText('Chưa có ngày học được ghi nhận')).toBeVisible();
  await expect(page.getByText('Chưa có phiên luyện tập được lưu')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
