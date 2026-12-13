import { expect, test, type Page } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';

async function login(page: Page) {
  await page.goto('/ZhongWenHub/login');
  await page.fill('#login-email', testCredentials.student.email);
  await page.fill('#login-password', testCredentials.student.password());
  await Promise.all([
    page.waitForResponse((response) => response.url().includes('/auth/login') && response.status() === 200),
    page.locator('button[type="submit"]').click(),
  ]);
  await page.waitForURL((url) => !url.pathname.endsWith('/login'));
}

test('P06 personalized path and competency profile load for the authenticated student', async ({ page, request }) => {
  test.setTimeout(90_000);
  const environment = await verifyTestDatabaseOrThrow(request);
  expect(environment.environment).toBe('Testing');
  expect(environment.isTestDatabase).toBe(true);
  expect(environment.databaseName).toMatch(/^ZhongWenHub_MigrationVerify_[0-9a-f]{32}$/);
  await login(page);

  const responses: Array<{ url: string; status: number }> = [];
  page.on('response', (response) => {
    if (/learning-path|recommendations|competency-profile/.test(response.url())) {
      responses.push({ url: response.url(), status: response.status() });
    }
  });
  await page.goto('/ZhongWenHub/learning-path');
  await expect(page.getByRole('heading', { name: 'Giáo trình & lộ trình' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Lộ trình học cá nhân' })).toBeVisible({ timeout: 20_000 });
  await page.goto('/ZhongWenHub/learning-results?tab=competency');
  await expect(page.getByRole('heading', { name: 'Hồ sơ năng lực tiếng Trung' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('tabpanel', { name: 'Đánh giá năng lực' })).toBeVisible();
  expect(responses.length).toBeGreaterThan(0);
  expect(responses.every((item) => item.status >= 200 && item.status < 400), JSON.stringify(responses)).toBe(true);
  console.log(`[P06 path/competency] ${JSON.stringify(responses)}`);
});
