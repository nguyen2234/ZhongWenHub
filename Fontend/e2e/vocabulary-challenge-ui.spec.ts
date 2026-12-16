import { expect, test } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';

test('Vocabulary challenge submits selections for server grading', async ({ page, request }) => {
  await verifyTestDatabaseOrThrow(request);
  const questions = [
    { id: 'q1', type: 'multiple-choice', skill: 'vocabulary', hskLevel: 2, title: 'Chọn nghĩa thứ nhất', instruction: 'Chọn đáp án', promptHanzi: '你好', options: ['Xin chào', 'Cảm ơn'] },
    { id: 'q2', type: 'multiple-choice', skill: 'vocabulary', hskLevel: 2, title: 'Chọn nghĩa thứ hai', instruction: 'Chọn đáp án', promptHanzi: '谢谢', options: ['Xin chào', 'Cảm ơn'] },
  ];
  let submitted: unknown;
  await page.route('**/api/v1/question-bank/practice-sessions**', async route => {
    const request = route.request();
    if (request.method() !== 'POST') return route.continue();
    if (request.url().endsWith('/submit')) {
      submitted = request.postDataJSON();
      return route.fulfill({ json: {
        sessionId: 'session-1', totalQuestions: 2, correctCount: 1, xpAwarded: 5,
        questionResults: [
          { questionId: 'q1', title: 'Chọn nghĩa thứ nhất', isCorrect: true },
          { questionId: 'q2', title: 'Chọn nghĩa thứ hai', isCorrect: false },
        ],
      } });
    }
    return route.fulfill({ json: { sessionId: 'session-1', questions } });
  });
  await page.goto('/ZhongWenHub/login');
  await page.getByPlaceholder('Email hoặc tên đăng nhập').fill(testCredentials.student.email);
  await page.locator('input[type="password"]').fill(testCredentials.student.password());
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto('/ZhongWenHub/games');
  const challenge = page.getByRole('region', { name: 'Thử thách từ vựng' });
  await challenge.getByLabel('Cấp độ').selectOption('2');
  await challenge.getByRole('button', { name: 'Bắt đầu thử thách' }).click();
  await expect(challenge.getByText('Câu 1 / 2')).toBeVisible();
  await challenge.getByRole('button', { name: 'A. Xin chào' }).click();
  await challenge.getByRole('button', { name: 'Câu tiếp theo' }).click();
  await challenge.getByRole('button', { name: 'A. Xin chào' }).click();
  await challenge.getByRole('button', { name: 'Nộp thử thách' }).click();
  await expect(challenge.getByText('Đúng 1 / 2 câu')).toBeVisible();
  expect(submitted).toMatchObject({ answers: [
    { questionId: 'q1', selectedOption: 0 }, { questionId: 'q2', selectedOption: 0 },
  ] });
  expect(JSON.stringify(submitted)).not.toContain('isCorrect');
});
