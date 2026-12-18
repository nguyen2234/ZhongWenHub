import { test, expect, type Page } from '@playwright/test';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { testCredentials } from './config/test-credentials.config';

const BASE_PATH = '/ZhongWenHub';

async function uiLogin(page: Page) {
  await page.goto(`${BASE_PATH}/login`);
  await page.locator('input[name="usernameOrEmail"], input[type="email"], input[type="text"]').first().fill(testCredentials.student.email);
  await page.locator('input[type="password"]').first().fill(testCredentials.student.password());
  await page.getByRole('button', { name: /Đăng nhập/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 });
}

test('1920x1080 desktop viewport renders learner pages without horizontal overflow', async ({ page, request }) => {
  const database = await verifyTestDatabaseOrThrow(request);
  expect(database.isTestDatabase).toBe(true);
  expect(page.viewportSize()).toEqual({ width: 1920, height: 1080 });

  await uiLogin(page);

  const routes = [
    { path: '/dashboard', heading: /Chào/ },
    { path: '/practice', heading: /Luyện tập/ },
    { path: '/learning-path', heading: 'Giáo trình & lộ trình' },
    { path: '/classes', heading: 'Lớp học' },
    { path: '/conversation', heading: 'Hội thoại AI' },
    { path: '/ai-tutor?mode=live', heading: 'Luyện nói với AI' },
  ];

  for (const route of routes) {
    await page.goto(`${BASE_PATH}${route.path}`);
    await expect(page.getByRole('heading', { name: route.heading, exact: typeof route.heading === 'string' })).toBeVisible({ timeout: 15000 });

    const layout = await page.evaluate(() => ({
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      viewportHeight: window.innerHeight,
    }));
    expect(layout.viewportWidth).toBe(1920);
    expect(layout.viewportHeight).toBe(1080);
    expect(layout.documentWidth, `${route.path} should not scroll horizontally`).toBeLessThanOrEqual(layout.viewportWidth + 2);
  }
});
