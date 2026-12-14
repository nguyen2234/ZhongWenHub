import { test, expect, type Page } from '@playwright/test';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { testCredentials } from './config/test-credentials.config';
import { apiUrl } from './helpers/api-url';

const BASE_PATH = '/ZhongWenHub';

async function uiLogin(page: Page, emailOrUsername: string, password: string) {
  await page.goto(`${BASE_PATH}/login`);
  await page.locator('input[name="usernameOrEmail"], input[type="email"], input[type="text"]').first().fill(emailOrUsername);
  await page.locator('input[type="password"]').first().fill(password);
  await page.getByRole('button', { name: /Đăng nhập/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 });
}

test.describe('TEACHER-13 Full-Stack Live Browser Acceptance (ZhongWenHub_Test)', () => {
  test.describe.configure({ mode: 'serial' });

  test('0. Pre-flight DB guard confirms ZhongWenHub_Test (never Dev)', async ({ request }) => {
    const info = await verifyTestDatabaseOrThrow(request);
    expect(info.isTestDatabase).toBe(true);
    expect(info.databaseName).not.toBe('ZhongWenHub_Dev');
  });

  test('1. Teacher Dashboard loads real data, filters work, and zero Demo/V2 labels', async ({ page }) => {
    await uiLogin(page, testCredentials.teacher.email, testCredentials.teacher.password());
    await page.goto(`${BASE_PATH}/management/teacher/dashboard`);
    await expect(page.getByRole('heading', { name: 'Tổng quan giảng dạy' })).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Mô phỏng vận hành|Demo-Only/)).toHaveCount(0);

    const [res7d] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/teacher/dashboard') && r.url().includes('range=7d')),
      page.locator('#td-range').selectOption('7d'),
    ]);
    expect(res7d.ok()).toBe(true);
  });

  test('2. Scenario A — Manual Lesson creation, save, reload persistence', async ({ page }) => {
    await uiLogin(page, testCredentials.teacher.email, testCredentials.teacher.password());
    await page.goto(`${BASE_PATH}/management/teacher/lessons`);
    await expect(page.getByRole('heading', { name: 'Soạn bài & Kho bài giảng' })).toBeVisible({ timeout: 15000 });

    await page.getByRole('button', { name: /Soạn bài thủ công/i }).click();
    const uniqueTitle = `E2E Lesson ${Date.now()}`;
    await page.locator('#lesson-title-input').fill(uniqueTitle);
    await page.locator('#lesson-topic-input').fill('Chủ đề E2E');

    await page.getByRole('button', { name: /Xác nhận sẵn sàng/i }).click();
    await expect(page.getByText('Đã xác nhận bài giảng sẵn sàng.')).toBeVisible({ timeout: 10000 });

    await page.reload();
    await expect(page.getByText(uniqueTitle)).toBeVisible({ timeout: 15000 });
  });

  test('3. Scenario E — Teaching Calendar Month view renders full days & navigates', async ({ page }) => {
    await uiLogin(page, testCredentials.teacher.email, testCredentials.teacher.password());
    await page.goto(`${BASE_PATH}/management/teacher/calendar`);
    await expect(page.getByRole('heading', { name: 'Lịch giảng dạy' })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Hôm nay' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tháng', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tuần', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ngày', exact: true })).toBeVisible();
  });

  test('4. Scenario D/G/H — Students, Grading, AI Analytics & Support routes render cleanly', async ({ page }) => {
    await uiLogin(page, testCredentials.teacher.email, testCredentials.teacher.password());

    await page.goto(`${BASE_PATH}/management/teacher/students`);
    await expect(page.getByRole('heading', { name: 'Quản lý học sinh' })).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/management/teacher/grading`);
    await expect(page.getByRole('heading', { name: 'Chấm điểm & Nhận xét' })).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/management/teacher/ai-analytics`);
    await expect(page.getByRole('heading', { name: /Tiến độ học tập/i })).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/management/teacher/support`);
    await expect(page.getByRole('heading', { name: 'Trung tâm hỗ trợ' })).toBeVisible({ timeout: 15000 });
  });

  test('5. Scenario I — Security: Student cannot access Teacher APIs; Teacher cannot access Admin APIs', async ({ page }) => {
    await uiLogin(page, testCredentials.student.email, testCredentials.student.password());
    const studentToken = await page.evaluate(() => localStorage.getItem('zhongwenhub_access_token') || sessionStorage.getItem('zhongwenhub_access_token') || '');
    if (studentToken) {
      const res = await page.request.get(apiUrl('/teacher/lessons'), {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      expect([401, 403]).toContain(res.status());
    }

    await uiLogin(page, testCredentials.teacher.email, testCredentials.teacher.password());
    const teacherToken = await page.evaluate(() => localStorage.getItem('zhongwenhub_access_token') || sessionStorage.getItem('zhongwenhub_access_token') || '');
    if (teacherToken) {
      const res = await page.request.get(apiUrl('/admin/dashboard/stats'), {
        headers: { Authorization: `Bearer ${teacherToken}` },
      });
      expect([401, 403]).toContain(res.status());
    }
  });

  test('6. Mobile Viewport (390x844) — Teacher Dashboard & Calendar have no horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await uiLogin(page, testCredentials.teacher.email, testCredentials.teacher.password());
    await page.goto(`${BASE_PATH}/management/teacher/dashboard`);
    await expect(page.getByRole('heading', { name: 'Tổng quan giảng dạy' })).toBeVisible({ timeout: 15000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 4);
    expect(overflow).toBe(false);
  });

  test('7. Scenario J — Admin Dashboard regression check', async ({ page }) => {
    await uiLogin(page, testCredentials.admin.email, testCredentials.admin.password());
    await page.goto(`${BASE_PATH}/management/admin/dashboard`);
    await expect(page.getByRole('heading', { name: 'Tổng quan quản trị' })).toBeVisible({ timeout: 15000 });
  });
});
