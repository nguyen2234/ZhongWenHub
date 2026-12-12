import { test, expect } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';

const BASE = '/ZhongWenHub';

async function login(page: import('@playwright/test').Page) {
  await page.goto(`${BASE}/login`);
  await page.locator('input[name="usernameOrEmail"], input[type="email"], input[type="text"]').first().fill(testCredentials.teacher.email);
  await page.locator('input[type="password"]').fill(testCredentials.teacher.password());
  const response = page.waitForResponse((r) => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST');
  await page.getByRole('button', { name: /Đăng nhập/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'));
  expect((await response).ok()).toBeTruthy();
}

test.describe('P05 real Teacher workflows (ZhongWenHub_Test)', () => {
  test.describe.configure({ mode: 'serial' });

  test('preflight confirms isolated Testing database', async ({ request }) => {
    expect((await verifyTestDatabaseOrThrow(request)).isTestDatabase).toBe(true);
  });

  test('Teacher creates and reloads a lesson draft', async ({ page }) => {
    await login(page);
    await page.goto(`${BASE}/management/teacher/lessons`);
    await page.getByRole('button', { name: /Soạn bài thủ công/i }).click();
    const title = `P05 QA lesson ${Date.now()}`;
    await page.locator('#lesson-title-input').fill(title);
    await page.locator('#lesson-topic-input').fill('P05 runtime persistence');
    await page.getByRole('button', { name: 'Lưu bản nháp' }).click();
    await expect(page.getByText('Đã lưu bản nháp bài giảng.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Kho bài giảng/i }).click();
    await expect(page.getByRole('cell', { name: title })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('cell', { name: title })).toBeVisible();
  });

  test('Teacher creates and reloads an assignment draft', async ({ page }) => {
    await login(page);
    await page.goto(`${BASE}/management/teacher/assignments`);
    await page.getByRole('button', { name: 'Tạo bài tập', exact: true }).click();
    const title = `P05 QA assignment ${Date.now()}`;
    const titleInput = page.getByRole('dialog').getByPlaceholder('VD: Ôn luyện từ vựng HSK 3 - Bài 1 đến 5');
    await expect(titleInput).toBeVisible();
    await titleInput.fill(title);
    await expect(titleInput).toHaveValue(title);
    await page.getByRole('button', { name: 'Lưu bản nháp' }).click();
    await expect(page.getByRole('dialog')).toBeHidden({ timeout: 15000 });
    await expect(page.getByRole('table').getByText(title, { exact: true })).toBeVisible({ timeout: 15000 });
    await page.reload();
    await expect(page.getByRole('table').getByText(title, { exact: true })).toBeVisible({ timeout: 15000 });
  });
});
