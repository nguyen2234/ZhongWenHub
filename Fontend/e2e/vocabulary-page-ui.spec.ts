import { expect, test } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';

test('Vocabulary page omits redundant secondary navigation', async ({ page, request }) => {
  await verifyTestDatabaseOrThrow(request);
  await page.goto('/ZhongWenHub/login');
  await page.getByPlaceholder('Email hoặc tên đăng nhập').fill(testCredentials.student.email);
  await page.locator('input[type="password"]').fill(testCredentials.student.password());
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto('/ZhongWenHub/vocabulary');
  await expect(page.getByRole('heading', { name: 'Học từ trong ngữ cảnh' })).toBeVisible();
  await expect(page.locator('.student-vocabulary-page .student-secondary-nav')).toHaveCount(0);
  await expect(page.getByPlaceholder('Tìm chữ Hán, Pinyin hoặc nghĩa tiếng Việt')).toBeVisible();
});
