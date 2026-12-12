import { expect, test, type Page } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';

async function login(page: Page, role: 'student' | 'admin') {
  const credentials = testCredentials[role];
  await page.goto('/ZhongWenHub/login');
  await page.fill('#login-email', credentials.email);
  await page.fill('#login-password', credentials.password());
  await Promise.all([
    page.waitForResponse((response) => response.url().includes('/auth/login') && response.status() === 200),
    page.locator('button[type="submit"]').click(),
  ]);
  await page.waitForURL((url) => !url.pathname.endsWith('/login'));
}

test('P06 diagnostic submission and Admin AI Usage are backed by isolated runtime data', async ({ browser, request }) => {
  test.setTimeout(150_000);
  const environment = await verifyTestDatabaseOrThrow(request);
  expect(environment.databaseName).toBe('ZhongWenHub_Test');

  const student = await browser.newPage();
  await login(student, 'student');
  await student.goto('/ZhongWenHub/diagnostic-assessment');
  await expect(student.getByTestId('diagnostic-intro-screen')).toBeVisible();
  await student.getByTestId('start-diagnostic-btn').click();
  await expect(student.getByTestId('diagnostic-question-card')).toBeVisible({ timeout: 15_000 });
  const submitted = student.waitForResponse((response) => response.url().includes('/ai/diagnostic') && response.request().method() === 'POST');
  for (let index = 0; index < 12; index += 1) {
    await student.getByTestId('option-button-0').click();
    if (index < 11) await student.getByTestId('next-question-btn').click();
  }
  await student.getByTestId('submit-diagnostic-btn').click();
  const submitResponse = await submitted;
  expect(submitResponse.status()).toBe(200);
  await expect(student.getByTestId('diagnostic-result-screen')).toBeVisible({ timeout: 20_000 });
  await expect(student.getByTestId('diagnostic-limitations-notice')).toBeVisible();
  await student.close();

  const admin = await browser.newPage();
  await login(admin, 'admin');
  const aiStatsResponsePromise = admin.waitForResponse((response) => response.url().includes('/admin/operations/ai-stats') && response.status() === 200);
  await admin.goto('/ZhongWenHub/management/admin/ai-management');
  const aiStats = await (await aiStatsResponsePromise).json() as {
    totalRequests: number;
    successRequests: number;
    failedRequests: number;
    averageLatencyMs: number | null;
    totalTokens: number | null;
  };
  console.log(`[P06 AI Usage API] ${JSON.stringify(aiStats)}`);
  const panel = admin.getByRole('region', { name: 'Giám sát AI Usage và nhật ký lỗi' });
  await expect(panel).toBeVisible();
  await expect(panel.getByText('Tổng request')).toBeVisible();
  await expect(panel.getByText('Latency trung bình')).toBeVisible();
  await expect(panel.getByText('Tổng Token')).toBeVisible();
  await expect(panel.getByText(String(aiStats.totalRequests), { exact: true })).toBeVisible();
  await expect(panel.getByText(`${aiStats.successRequests} / ${aiStats.failedRequests}`, { exact: true })).toBeVisible();
  await expect(panel.getByText(aiStats.averageLatencyMs == null ? '—' : `${aiStats.averageLatencyMs} ms`, { exact: true })).toBeVisible();
  await expect(panel.getByText(aiStats.totalTokens == null ? '—' : aiStats.totalTokens.toLocaleString('vi-VN'), { exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Làm mới' })).toBeVisible();
  await expect(admin.getByLabel('Provider AI mặc định')).toHaveValue('Gemini');
  await admin.getByRole('button', { name: 'Làm mới' }).click();
  await expect(panel.getByText('Tổng request')).toBeVisible();
  await admin.close();
});
