import { expect, test } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';

test('Content Manager previews the bundled 80 HSK practice questions', async ({ page, request }) => {
  await verifyTestDatabaseOrThrow(request);
  await page.goto('/ZhongWenHub/login');
  await page.locator('#login-email').fill(testCredentials.contentManager.email);
  await page.locator('#login-password').fill(testCredentials.contentManager.password());
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/management/, { timeout: 15000 });
  await page.goto('/ZhongWenHub/management/content-manager/question-bank');
  await page.getByRole('button', { name: 'Import JSON/CSV' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import câu hỏi JSON/CSV' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Tải bộ bài HSK 1–4 có sẵn' }).click();
  const input = dialog.locator('textarea');
  await expect(input).not.toHaveValue('');
  const items = JSON.parse(await input.inputValue()) as Array<{ type: string }>;
  expect(items).toHaveLength(80);
  for (const type of ['matching', 'listen-fill-blank', 'listen-order', 'reading-cloze']) {
    expect(items.filter((item) => item.type === type)).toHaveLength(20);
  }
  const responsePromise = page.waitForResponse((response) =>
    response.url().includes('/question-bank/import') && response.request().method() === 'POST');
  await dialog.getByRole('button', { name: 'Kiểm tra hợp lệ' }).click();
  const response = await responsePromise;
  expect(response.ok()).toBeTruthy();
  expect(response.request().postDataJSON().dryRun).toBe(true);
  const result = await response.json();
  expect(result.totalReceived).toBe(80);
  expect(result.rejectedCount).toBe(0);
  await expect(dialog.getByRole('status')).toContainText('80');
  await dialog.getByRole('button', { name: 'Đóng', exact: true }).click();
});

// Run only after the isolated QA host has published the reviewed fixture questions.
test.describe('Published structured practice', () => {
  test.skip(!process.env.E2E_STRUCTURED_PRACTICE_PUBLISHED, 'Requires published fixtures on the isolated QA host');
  for (const type of ['matching', 'listen-fill-blank', 'listen-order', 'reading-cloze']) {
    test(type + ' renders without answer keys', async ({ page, request }) => {
      await verifyTestDatabaseOrThrow(request);
      await page.goto('/ZhongWenHub/login');
      await page.locator('#login-email').fill(testCredentials.student.email);
      await page.locator('#login-password').fill(testCredentials.student.password());
      await page.locator('button[type="submit"]').click();
      await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
      await page.goto('/ZhongWenHub/practice');
      const responsePromise = page.waitForResponse((response) =>
        response.url().includes('/question-bank/practice-sessions') &&
        response.request().method() === 'POST' && !response.url().endsWith('/submit'));
      await page.locator('[data-format-type="' + type + '"] button').click();
      const response = await responsePromise;
      expect(response.ok()).toBeTruthy();
      const session = await response.json();
      expect(session.questions.length).toBeGreaterThan(0);
      const question = session.questions[0];
      expect(question.correctAnswer).toBeUndefined();
      expect(question.correctOptionIndex).toBeUndefined();
      expect(question.correctSentence).toBeUndefined();
      expect(question.explanation).toBeUndefined();
      expect(question.matchingPairs ?? []).toHaveLength(0);
      for (const blank of question.clozeBlanks ?? []) expect(blank.answer).toBeUndefined();
      const surface = page.locator('.practice-exercise-surface');
      await expect(surface).toBeVisible();
      if (type.startsWith('listen-')) {
        expect(question.audioUrl).toBeTruthy();
        const audioResponse = page.waitForResponse((res) => res.url().includes('/audio/generated-practice/'));
        await surface.getByTitle('Phát âm thanh mẫu').click();
        const audio = await audioResponse;
        expect(audio.ok() || audio.status() === 206).toBeTruthy();
        expect(audio.headers()['content-type']).toMatch(/^audio\//);
      }
      if (type === 'matching') {
        expect(question.matchingLeftItems.length).toBeGreaterThanOrEqual(2);
        expect(question.matchingRightItems.length).toBe(question.matchingLeftItems.length);
        for (let index = 0; index < question.matchingLeftItems.length; index++) {
          await surface.getByRole('button', { name: question.matchingLeftItems[index].hanzi, exact: true }).click();
          await surface.getByRole('button', { name: question.matchingRightItems[index].meaning, exact: true }).click();
        }
      } else if (type === 'listen-order') {
        expect(question.sentenceTokens.length).toBeGreaterThanOrEqual(2);
        for (const token of question.sentenceTokens) {
          await surface.getByRole('button', { name: token, exact: true }).last().click();
        }
      } else {
        expect(question.clozeBlanks.length).toBeGreaterThan(0);
        for (let index = 0; index < question.clozeBlanks.length; index++) {
          const field = surface.getByLabel('Khoảng trống ' + (index + 1));
          if (await field.evaluate((el) => el.tagName === 'SELECT')) {
            await field.selectOption({ index: 1 });
          } else {
            await field.fill('测试');
          }
        }
      }
      await expect(page.getByRole('button', { name: /Câu tiếp theo|Nộp bài và xem kết quả/ })).toBeEnabled();
    });
  }
});
