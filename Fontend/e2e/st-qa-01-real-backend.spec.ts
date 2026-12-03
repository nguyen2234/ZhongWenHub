import { expect, test } from '@playwright/test';

const rawBase = (process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173/ZhongWenHub').replace(/\/$/, '');
const BASE = rawBase.endsWith('/ZhongWenHub') ? rawBase : `${rawBase}/ZhongWenHub`;

test.describe('ST-QA-01 Real Backend & SQL Server E2E', () => {
  test('unauthenticated users are redirected to /login from student and focus routes', async ({ page }) => {
    for (const protectedPath of ['/dashboard', '/lesson/focus', '/homework/test-id/run']) {
      await page.goto(`${BASE}${protectedPath}`);
      await expect(page).toHaveURL(/\/ZhongWenHub\/login/);
    }
  });

  test('all 4 roles log in against real ASP.NET Core + SQL Server and redirect to their portals', async ({ page }) => {
    const accounts = [
      { email: 'admin@gmail.com', password: 'admin', expectedPath: /\/management\/admin\/dashboard/ },
      { email: 'content@gmail.com', password: 'Content123!', expectedPath: /\/management\/content-manager\/dashboard/ },
      { email: 'teacher@zhongwenhub.edu.vn', password: 'TeacherPassword123!', expectedPath: /\/management\/teacher\/dashboard/ },
      { email: 'student@zhongwenhub.edu.vn', password: 'StudentPassword123!', expectedPath: /\/ZhongWenHub\/dashboard/ },
    ];

    for (const acc of accounts) {
      await page.goto(`${BASE}/login`);
      await page.locator('#login-email').fill(acc.email);
      await page.locator('#login-password').fill(acc.password);
      await page.locator('button[type="submit"]').click();
      await expect(page).toHaveURL(acc.expectedPath, { timeout: 15000 });
      await page.context().clearCookies();
      await page.evaluate(() => {
        localStorage.clear();
        sessionStorage.clear();
      });
    }
  });

  test('authenticated student navigates core modules and focus route keeps scoped burgundy theme', async ({ page }) => {
    await page.goto(`${BASE}/login`);
    await page.locator('#login-email').fill('student@zhongwenhub.edu.vn');
    await page.locator('#login-password').fill('StudentPassword123!');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/ZhongWenHub\/dashboard/, { timeout: 15000 });

    const studentPaths = [
      '/learning-path',
      '/vocabulary',
      '/grammar',
      '/mock-exams',
      '/videos',
      '/classes',
      '/packages',
      '/homework',
      '/notifications',
      '/profile',
      '/settings',
      '/ai-tutor',
    ];

    for (const routePath of studentPaths) {
      await page.goto(`${BASE}${routePath}`);
      await expect(page.locator('.student-app-shell')).toBeVisible({ timeout: 10000 });
      const primary = await page.locator('.student-app-shell').evaluate((el) => getComputedStyle(el).getPropertyValue('--primary').trim());
      expect(primary).toBe('#641c2b');
    }

    // Focus route outside StudentLayout must remain protected and keep .student-theme-scope
    await page.goto(`${BASE}/lesson/focus`);
    await expect(page).toHaveURL(/\/ZhongWenHub\/lesson\/focus/);
    await expect(page.locator('.student-theme-scope')).toBeVisible({ timeout: 10000 });
    const focusPrimary = await page.locator('.student-theme-scope').evaluate((el) => getComputedStyle(el).getPropertyValue('--primary').trim());
    expect(focusPrimary).toBe('#641c2b');
  });
});
