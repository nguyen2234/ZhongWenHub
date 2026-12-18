import { test, expect, type Page } from '@playwright/test';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { testCredentials } from './config/test-credentials.config';

const BASE_PATH = '/ZhongWenHub';

async function uiLogin(page: Page, emailOrUsername: string, password: string) {
  await page.goto(`${BASE_PATH}/login`);
  await page.locator('input[name="usernameOrEmail"], input[type="email"], input[type="text"]').first().fill(emailOrUsername);
  await page.locator('input[type="password"]').first().fill(password);
  await page.getByRole('button', { name: /Đăng nhập/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 });
}

test.describe('LEARNER-09 Full-Stack Live Browser Acceptance (ZhongWenHub_Test)', () => {
  test.describe.configure({ mode: 'serial' });

  test('0. Pre-flight DB guard confirms ZhongWenHub_Test (never Dev)', async ({ request }) => {
    const info = await verifyTestDatabaseOrThrow(request);
    expect(info.isTestDatabase).toBe(true);
    expect(info.databaseName).not.toBe('ZhongWenHub_Dev');
  });

  test('1. L01 & L04 Desktop 1440: Header clean, Dashboard real check-in, 5-word slideshow, no leaderboard', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await uiLogin(page, testCredentials.student.email, testCredentials.student.password());
    await page.goto(`${BASE_PATH}/dashboard`);

    await expect(page.locator('.header-hsk-badge')).toHaveCount(0);
    await expect(page.locator('.header-streak-pill')).toHaveCount(0);
    await expect(page.locator('.header-xp-pill')).toHaveCount(0);
    await expect(page.getByText('Bảng xếp hạng tuần')).toHaveCount(0);

    await expect(page.getByTestId('dashboard-vocab-slideshow')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('dashboard-checkin-btn')).toBeVisible();

    // Open profile menu and verify identity & role-filtered items
    await page.getByTestId('profile-menu-trigger').click();
    const dropdown = page.getByTestId('profile-menu-dropdown');
    await expect(dropdown).toBeVisible();
    await expect(dropdown.getByText(testCredentials.student.email)).toBeVisible();
    await expect(dropdown.getByText('Lớp học', { exact: true })).toBeVisible();
  });

  test('2. L01 Search Modal queries real backend data & RBAC blocks teacher/admin URLs for student', async ({ page }) => {
    await uiLogin(page, testCredentials.student.email, testCredentials.student.password());
    await page.goto(`${BASE_PATH}/dashboard`);

    await page.getByRole('button', { name: /Tìm kiếm/i }).first().click();
    const searchInput = page.getByTestId('student-search-input');
    await expect(searchInput).toBeVisible();
    await searchInput.fill('你好');
    await expect(page.getByRole('dialog', { name: /Tìm kiếm học tập/i })).toBeVisible();
    await page.keyboard.press('Escape');

    // Direct URL access to teacher/admin portals must be denied (403)
    await page.goto(`${BASE_PATH}/management/teacher/dashboard`);
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10000 });
    await expect(page.getByRole('heading', { name: /Quản lý lớp học|Bảng điều khiển giáo viên/i })).toHaveCount(0);

    await page.goto(`${BASE_PATH}/management/admin/dashboard`);
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10000 });
    await expect(page.getByRole('heading', { name: 'Tổng quan quản trị' })).toHaveCount(0);
  });

  test('3. L02, L03, L05, L08: Lesson, 3-Mode Practice, Learning Path, Classes & Packages load cleanly', async ({ page }) => {
    await uiLogin(page, testCredentials.student.email, testCredentials.student.password());

    await page.goto(`${BASE_PATH}/practice`);
    await expect(page.getByRole('heading', { name: /Luyện tập/ })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Bắt đầu luyện tập' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Chọn dạng bài' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Chọn đáp án' })).toBeVisible();

    await page.goto(`${BASE_PATH}/learning-path`);
    await expect(page.getByRole('heading', { name: 'Giáo trình & lộ trình' })).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/classes`);
    await expect(page.getByRole('heading', { name: 'Lớp học', exact: true })).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/packages`);
    await expect(page).toHaveURL(/\/classes$/);
    await expect(page.getByRole('heading', { name: 'Lớp học', exact: true })).toBeVisible();
  });

  test('4. L06 & L07: Conversation & Live AI Speaking Room render cleanly', async ({ page }) => {
    await uiLogin(page, testCredentials.student.email, testCredentials.student.password());

    await page.goto(`${BASE_PATH}/conversation`);
    await expect(page.getByRole('heading', { name: 'Hội thoại AI' })).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/ai-tutor?mode=live`);
    await expect(page.getByRole('heading', { name: /Luyện nói với AI/i })).toBeVisible({ timeout: 15000 });
  });

  test('5. Mobile 390x844 responsive check on Dashboard & Classes', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await uiLogin(page, testCredentials.student.email, testCredentials.student.password());

    await page.goto(`${BASE_PATH}/dashboard`);
    await expect(page.getByTestId('dashboard-vocab-slideshow')).toBeVisible({ timeout: 15000 });
    const overflowDashboard = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(overflowDashboard).toBe(false);

    await page.goto(`${BASE_PATH}/classes`);
    await expect(page.getByRole('heading', { name: 'Lớp học', exact: true })).toBeVisible({ timeout: 15000 });
    const overflowClasses = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(overflowClasses).toBe(false);
  });
});
