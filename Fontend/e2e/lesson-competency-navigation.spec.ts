import { expect, test } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { apiUrl } from './helpers/api-url';

test('Legacy lesson links open published lessons and competency reloads on return', async ({ page, request }) => {
  await verifyTestDatabaseOrThrow(request);
  const lessonsResponse = await request.get(apiUrl('/content/lessons?page=1&pageSize=1'));
  expect(lessonsResponse.ok()).toBe(true);
  const lessons = await lessonsResponse.json() as { items: Array<{ id: string }> };
  expect(lessons.items.length).toBeGreaterThan(0);
  const id = lessons.items[0].id;

  await page.goto('/ZhongWenHub/login');
  await page.getByPlaceholder('Email hoặc tên đăng nhập').fill(testCredentials.student.email);
  await page.locator('input[type="password"]').fill(testCredentials.student.password());
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto('/ZhongWenHub/lesson/focus?id=' + id);
  await expect(page).toHaveURL(url => url.pathname.endsWith('/lesson') && url.searchParams.get('id') === id);
  await expect(page.locator('.lesson-studio-hero h1')).toBeVisible();
  await page.goto('/ZhongWenHub/lesson/' + id + '/focus');
  await expect(page).toHaveURL(url => url.pathname.endsWith('/lesson') && url.searchParams.get('id') === id);
  await expect(page.locator('.lesson-studio-hero h1')).toBeVisible();

  const profileResponse = () => page.waitForResponse(r => r.url().includes('/ai/competency-profile') && r.request().method() === 'GET');
  const first = profileResponse();
  await page.goto('/ZhongWenHub/learning-results?tab=competency');
  expect((await first).ok()).toBe(true);
  await expect(page.getByRole('heading', { name: 'Hồ sơ năng lực tiếng Trung' })).toBeVisible();
  await page.getByRole('button', { name: 'Lộ trình cá nhân', exact: true }).click();
  await expect(page).toHaveURL(/\/learning-path/);
  await page.getByRole('button', { name: 'Kết quả học tập', exact: true }).click();
  const returned = profileResponse();
  await page.getByRole('tab', { name: 'Đánh giá năng lực' }).click();
  expect((await returned).ok()).toBe(true);
});
