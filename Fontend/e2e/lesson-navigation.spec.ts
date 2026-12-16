import { expect, test } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { apiUrl } from './helpers/api-url';

test('Published lessons can be changed without blocking the sidebar', async ({ page, request }) => {
  await verifyTestDatabaseOrThrow(request);
  const courses = await request.get(apiUrl('/content/courses?hskLevel=1&status=PUBLISHED'));
  expect(courses.ok()).toBe(true);
  let pair: string[] = [];
  for (const course of await courses.json() as { id: string }[]) {
    const response = await request.get(apiUrl(`/content/lessons?courseId=${course.id}&status=PUBLISHED&pageSize=100`));
    expect(response.ok()).toBe(true);
    const groups = new Map<string, { id: string; lessonNumber: number }[]>();
    for (const lesson of (await response.json()).items as { id: string; unitId: string | null; lessonNumber: number }[]) {
      const key = lesson.unitId ?? '';
      groups.set(key, [...(groups.get(key) ?? []), lesson]);
    }
    const group = [...groups.values()].find(items => items.length >= 2);
    if (group) { pair = group.sort((a, b) => a.lessonNumber - b.lessonNumber).slice(0, 2).map(item => item.id.toLowerCase()); break; }
  }
  expect(pair, 'Testing database needs two published HSK 1 lessons in one unit').toHaveLength(2);
  const [first, second] = pair;
  for (const id of [first, second]) {
    const response = await request.get(apiUrl(`/content/lessons/${id}`));
    expect(response.ok()).toBe(true);
    expect((await response.json()).status).toBe('PUBLISHED');
  }
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/ZhongWenHub/login');
  await page.getByPlaceholder('Email hoặc tên đăng nhập').fill(testCredentials.student.email);
  await page.locator('input[type="password"]').fill(testCredentials.student.password());
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto(`/ZhongWenHub/lesson?id=${first}`);
  await expect(page.locator('.lesson-studio-hero h1')).toBeVisible();
  await page.getByRole('button', { name: 'Bài tiếp theo', exact: true }).last().click();
  await expect(page).toHaveURL(url => url.searchParams.get('id')?.toLowerCase() === second);
  await expect(page.locator('.lesson-studio-hero h1')).toBeVisible();
  await expect.poll(() => page.locator('.student-main-scroll').evaluate(node => node.scrollTop)).toBe(0);
  await page.getByRole('button', { name: 'Bài trước', exact: true }).click();
  await expect(page).toHaveURL(url => url.searchParams.get('id')?.toLowerCase() === first);
  await expect(page.locator('.lesson-studio-hero h1')).toBeVisible();
  await page.getByRole('button', { name: 'Từ vựng HSK', exact: true }).click();
  await expect(page).toHaveURL(/\/vocabulary/);
  expect(errors.filter(message => /maximum update depth|too many re-renders/i.test(message))).toEqual([]);
});
