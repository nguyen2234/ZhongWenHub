import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173/ZhongWenHub';

test.describe('Auth Hardening, Content Manager Real APIs & Responsive UI Acceptance', () => {
  test('AUTH-001: unauthenticated guest at / and /dashboard is redirected to /login', async ({ page }) => {
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login/);

    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login/);
  });

  test('AUTH-002 & CM-REAL: Content Manager logs in, sees real user identity (no Minh Anh), and loads real APIs', async ({ page }) => {
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    await page.locator('input[type="text"], input[type="email"], input[name="email"]').first().fill('contentmanager@zhongwenhub.edu.vn');
    await page.locator('input[type="password"]').first().fill('ContentManager123!');
    await page.locator('button[type="submit"]').first().click();

    await page.waitForURL(/\/management\/content-manager/, { timeout: 15000 });
    await page.waitForLoadState('networkidle');

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('Minh Anh');
    expect(bodyText).not.toContain('admin@zhongwenhub.edu.vn');
    expect(bodyText).not.toContain('Dashboard V2');

    // Navigate to Moderation and Issues pages
    await page.goto(`${BASE_URL}/management/content-manager/moderation`, { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toContainText(/Kiểm duyệt/i);

    await page.goto(`${BASE_URL}/management/content-manager/issues`, { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toContainText(/báo cáo lỗi/i);
  });

  test('UI-RESPONSIVE: Student dashboard & AI floating button have no bottom-nav overlap across viewports', async ({ page }) => {
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    await page.locator('input[type="text"], input[type="email"], input[name="email"]').first().fill('student@zhongwenhub.edu.vn');
    await page.locator('input[type="password"]').first().fill('StudentPassword123!');
    await page.locator('button[type="submit"]').first().click();

    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await page.waitForLoadState('networkidle');

    const viewports = [
      { width: 1920, height: 1080 },
      { width: 1440, height: 900 },
      { width: 1366, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
      { width: 375, height: 812 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      const aiBtn = page.locator('.ai-tutor-floating-btn');
      await expect(aiBtn.first()).toBeVisible();
      if ((await aiBtn.count()) > 0) {
        const btnBox = await aiBtn.first().boundingBox();
        const nav = page.locator('.student-bottom-nav');
        if (vp.width < 1024) await expect(nav.first()).toBeVisible();
        if (vp.width < 1024 && (await nav.count()) > 0 && (await nav.first().isVisible())) {
          const navBox = await nav.first().boundingBox();
          if (btnBox && navBox) {
            expect(btnBox.y + btnBox.height).toBeLessThanOrEqual(navBox.y + 1);
          }
        }
      }
    }
  });
});
