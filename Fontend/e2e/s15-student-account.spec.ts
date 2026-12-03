import { expect, test, type Page, type Route } from '@playwright/test';

const profileRecord = { id: '00000000-0000-0000-0000-000000000001', username: 'student', email: 'student@example.test', displayName: 'Nguyễn Minh', avatarUrl: null, roles: ['STUDENT'], status: 'ACTIVE', createdAt: '2025-02-01T00:00:00Z' };
const learningState = (level = 3, minutes = 30) => ({
  schemaVersion: 1, studentId: profileRecord.id, selectedHskLevel: level, currentLessonId: '', completedLessonIds: [], lessonProgress: {},
  exerciseAttempts: [], userVocabStates: {}, userSrsStates: {}, weakKnowledgePoints: [], xpTotal: 0, rewardedEventIds: [],
  streakDays: 0, lastActivityDate: '', dailyGoal: { targetMinutes: minutes, targetXp: 50 }, dailyActivityHistory: {},
});

async function installAccountFixtures(page: Page, failProfileSave = false) {
  const calls: { method: string; path: string; body?: Record<string, unknown> }[] = [];
  let displayName = profileRecord.displayName;
  let hsk = 3;
  let minutes = 30;
  await page.route('**/api/v1/**', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    const body = request.postData() ? request.postDataJSON() as Record<string, unknown> : undefined;
    calls.push({ method, path, body });
    const json = (value: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(value) });
    if (path.endsWith('/auth/refresh')) return json({ accessToken: 'fixture-student-token', expiresIn: 900, user: { ...profileRecord, displayName } });
    if (path.endsWith('/auth/me') && method === 'GET') return json({ ...profileRecord, displayName });
    if (path.endsWith('/auth/me') && method === 'PUT') {
      if (failProfileSave) return json({ detail: 'Profile service unavailable' }, 503);
      displayName = String(body?.displayName ?? displayName);
      return json({ ...profileRecord, displayName });
    }
    if (path.endsWith('/learning/me/preferences') && method === 'PUT') {
      hsk = Number(body?.selectedHskLevel ?? hsk);
      minutes = Number(body?.targetDailyMinutes ?? minutes);
      return json(learningState(hsk, minutes));
    }
    if (path.endsWith('/learning/me')) return json(learningState(hsk, minutes));
    return json({});
  });
  return calls;
}

test('profile displays the authenticated user and saves only the validated display name', async ({ page }) => {
  const calls = await installAccountFixtures(page);
  await page.goto('/ZhongWenHub/profile');
  await expect(page.getByRole('heading', { name: 'Hồ sơ cá nhân', exact: true })).toBeVisible();
  await expect(page.getByText('student@example.test')).toBeVisible();
  await page.getByLabel('Tên hiển thị').fill('Nguyễn Mai');
  await page.getByRole('button', { name: 'Lưu hồ sơ' }).click();
  await expect(page.getByRole('status')).toContainText('đã được cập nhật');
  expect(calls.find((call) => call.method === 'PUT' && call.path.endsWith('/auth/me'))?.body).toEqual({ displayName: 'Nguyễn Mai' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `/tmp/s15-profile-${test.info().project.name}.png`, fullPage: true });
});

test('profile errors keep the draft and do not report a failed save as successful', async ({ page }) => {
  await installAccountFixtures(page, true);
  await page.goto('/ZhongWenHub/profile');
  await page.getByLabel('Tên hiển thị').fill('Nguyễn Mai');
  await page.getByRole('button', { name: 'Lưu hồ sơ' }).click();
  await expect(page.getByRole('alert')).toContainText('Profile service unavailable');
  await expect(page.getByLabel('Tên hiển thị')).toHaveValue('Nguyễn Mai');
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('settings load and persist only Backend-supported learning goals', async ({ page }) => {
  const calls = await installAccountFixtures(page);
  await page.goto('/ZhongWenHub/settings');
  await expect(page.getByRole('heading', { name: 'Mục tiêu học tập', exact: true })).toBeVisible();
  await expect(page.getByLabel('Cấp độ đang học')).toHaveValue('3');
  await expect(page.getByLabel('Mục tiêu học mỗi ngày')).toHaveValue('30');
  await expect(page.getByText('Tốc độ phát âm mẫu')).toHaveCount(0);
  await expect(page.getByText(/Nhắc nhở duy trì chuỗi/)).toHaveCount(0);
  await page.getByLabel('Cấp độ đang học').selectOption('5');
  await page.getByLabel('Mục tiêu học mỗi ngày').fill('60');
  await page.getByRole('button', { name: 'Lưu mục tiêu' }).click();
  await expect(page.getByRole('status')).toContainText('đã được lưu');
  expect(calls.find((call) => call.method === 'PUT' && call.path.endsWith('/learning/me/preferences'))?.body).toEqual({ selectedHskLevel: 5, targetDailyMinutes: 60 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `/tmp/s15-settings-${test.info().project.name}.png`, fullPage: true });
});

test('settings distinguish API errors from loaded preferences', async ({ page }) => {
  await installAccountFixtures(page);
  await page.route('**/api/v1/learning/me', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Learning service unavailable' }) }));
  await page.goto('/ZhongWenHub/settings');
  await expect(page.getByRole('heading', { name: 'Chưa tải được cài đặt' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible();
});
