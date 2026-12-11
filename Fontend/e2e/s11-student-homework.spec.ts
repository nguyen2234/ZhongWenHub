import { expect, test, type Page, type Route } from '@playwright/test';

const assignments = [
  { assignmentId: 'hw-01', title: 'Bài tập câu chữ 把', description: 'Hoàn thành bài tập được giao cho tuần này.', hskLevelId: 'level-hsk-2', classId: 'class-02', className: 'HSK 2 buổi tối', dueDate: '2026-12-18T16:00:00Z', timeLimitMinutes: 30, maxAttempts: 2, attemptsUsed: 0, status: 'NOT_STARTED', bestScore: null, maxScore: 100, isPassed: null, lastSubmissionId: null },
  { assignmentId: 'hw-02', title: 'Ôn tập từ vựng Bài 4', description: 'Đã nộp, hiện đang chờ giáo viên chấm.', hskLevelId: 'level-hsk-2', classId: 'class-02', className: 'HSK 2 buổi tối', dueDate: '2026-11-28T16:00:00Z', timeLimitMinutes: 0, maxAttempts: 1, attemptsUsed: 1, status: 'GRADING', bestScore: null, maxScore: 20, isPassed: false, lastSubmissionId: 'sub-02' },
  { assignmentId: 'hw-03', title: 'Bài đọc ngắn', description: 'Bài chưa nộp đã qua hạn.', hskLevelId: 'level-hsk-2', classId: 'class-02', className: 'HSK 2 buổi tối', dueDate: '2026-11-27T16:00:00Z', timeLimitMinutes: 0, maxAttempts: 1, attemptsUsed: 0, status: 'NOT_STARTED', bestScore: null, maxScore: 20, isPassed: null, lastSubmissionId: null },
];

async function installFixtures(page: Page) {
  const calls: string[] = [];
  await page.route('**/api/v1/**', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    calls.push(`${request.method()} ${path}`);
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path.endsWith('/auth/refresh')) return json({ accessToken: 'fixture-student-token', expiresIn: 900, user: { id: 'student-fixture', email: 'student@example.test', displayName: 'Học viên', roles: ['STUDENT'], currentHskLevel: 2 } });
    if (path.endsWith('/student/homework')) return json(assignments);
    if (path.endsWith('/student/homework/hw-01/start')) return json({ submissionId: 'sub-01', assignmentId: 'hw-01', title: assignments[0].title, description: assignments[0].description, timeLimitMinutes: 30, maxAttempts: 2, attemptNumber: 1, startedAt: new Date().toISOString(), totalPoints: 100, questions: [{ id: 'q-01', prompt: '我___中文。', questionType: 'SINGLE_CHOICE', options: ['学习', '学习了'], points: 10, orderIndex: 0 }] });
    if (path.endsWith('/student/homework/submissions/sub-01/submit')) return json({ submissionId: 'sub-01', assignmentId: 'hw-01', assignmentTitle: assignments[0].title, score: 90, maxScore: 100, isPassed: true, status: 'GRADED', timeSpentSeconds: 44, submittedAt: new Date().toISOString(), feedbackNote: 'Tiếp tục duy trì nhé.', showReview: true, reviewQuestions: [] });
    if (path.endsWith('/student/homework/submissions/sub-01/result')) return json({ submissionId: 'sub-01', assignmentId: 'hw-01', assignmentTitle: assignments[0].title, score: 90, maxScore: 100, isPassed: true, status: 'GRADED', timeSpentSeconds: 44, submittedAt: new Date().toISOString(), feedbackNote: 'Tiếp tục duy trì nhé.', showReview: true, reviewQuestions: [] });
    if (path.endsWith('/student/homework/submissions/sub-02/result')) return json({ submissionId: 'sub-02', assignmentId: 'hw-02', assignmentTitle: assignments[1].title, score: 0, maxScore: 20, isPassed: false, status: 'GRADING', timeSpentSeconds: 95, submittedAt: '2026-12-02T05:00:00Z', feedbackNote: null, showReview: false, reviewQuestions: null });
    return json({});
  });
  return calls;
}

test('homework list filters real assignment states, opens details, and stays within mobile width', async ({ page }) => {
  const calls = await installFixtures(page);
  await page.goto('/ZhongWenHub/homework');
  await expect(page.getByRole('heading', { name: 'Bài tập', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Bài tập câu chữ 把', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Chờ chấm/ }).click();
  await expect(page.getByRole('link', { name: 'Ôn tập từ vựng Bài 4', exact: true })).toBeVisible();
  await expect(page.getByText('Bài tập câu chữ 把')).toHaveCount(0);
  await page.getByRole('button', { name: /Quá hạn/ }).click();
  await expect(page.getByRole('link', { name: 'Bài đọc ngắn', exact: true })).toBeVisible();
  await expect(page.locator('.hw-assignment-list').getByText('Nộp muộn')).toHaveCount(0);
  await page.getByRole('button', { name: /Tất cả/ }).click();
  await page.getByRole('link', { name: 'Bài tập câu chữ 把', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Bài tập câu chữ 把' })).toBeVisible();
  await expect(page.getByText('30 phút')).toBeVisible();
  expect(calls.some((call) => call === 'GET /api/v1/student/homework')).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `/tmp/s11-homework-${test.info().project.name}.png`, fullPage: true });
});

test('grading result hides unannounced score and review from backend response', async ({ page }) => {
  await installFixtures(page);
  await page.goto('/ZhongWenHub/homework/hw-02/result/sub-02');
  await expect(page.getByRole('heading', { name: 'Bài đã được nộp' })).toBeVisible();
  await expect(page.getByText('Đang chờ giáo viên chấm và công bố kết quả.')).toBeVisible();
  await expect(page.getByText('Xem lại bài làm')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('runner starts one server attempt and submits the answer once', async ({ page }) => {
  const calls = await installFixtures(page);
  await page.goto('/ZhongWenHub/homework/hw-01/run');
  await expect(page.getByRole('heading', { name: '我___中文。' })).toBeVisible();
  expect(calls.filter((call) => call === 'POST /api/v1/student/homework/hw-01/start')).toHaveLength(1);
  await page.getByRole('button', { name: /学习$/ }).click();
  await page.getByRole('button', { name: 'Nộp bài' }).click();
  await page.getByRole('button', { name: 'Xác nhận nộp' }).click();
  await expect(page.getByRole('heading', { name: 'Đã ghi nhận bài làm' })).toBeVisible();
  expect(calls.filter((call) => call === 'POST /api/v1/student/homework/submissions/sub-01/submit')).toHaveLength(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
