import { expect, test, type Page } from '@playwright/test';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { testCredentials } from './config/test-credentials.config';

const title = process.env.E2E_VIDEO_TITLE;
const videoId = process.env.E2E_VIDEO_ID;

async function login(page: Page, role: 'contentManager' | 'student') {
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

test.describe('VIDEO-ENH real role separated workflow', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(!title || !videoId, 'Requires a disposable ZhongWenHub_Test video fixture via E2E_VIDEO_TITLE and E2E_VIDEO_ID.');

  test.beforeAll(async ({ request }) => {
    await verifyTestDatabaseOrThrow(request);
  });

  test('manager saves millisecond subtitles, then student watches, seeks, resumes and completes', async ({ browser }) => {
    const cmContext = await browser.newContext();
    const cm = await cmContext.newPage();
    await login(cm, 'contentManager');
    await cm.goto('/ZhongWenHub/management/content-manager/videos');
    const search = cm.getByPlaceholder('Tìm theo tiêu đề hoặc mô tả...');
    await search.fill(title!);
    const row = cm.getByRole('row').filter({ hasText: title! });
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: `Chỉnh sửa video ${title}` }).click();
    await expect(cm.getByRole('region', { name: 'Quản lý phụ đề tương tác' })).toBeVisible();
    const editor = cm.getByRole('region', { name: 'Quản lý phụ đề tương tác' });
    await editor.getByLabel('Nhập phụ đề JSON').fill('[{"startMs":1250,"endMs":2375,"chineseText":"你好","pinyin":"Nǐ hǎo","vietnameseText":"Xin chào"}]');
    await editor.getByRole('button', { name: 'Nhập JSON' }).click();
    await editor.getByRole('button', { name: 'Lưu phụ đề' }).click();
    await expect(editor.getByRole('status')).toContainText('Đã lưu phụ đề');
    await cm.getByLabel(`Trạng thái video ${title}`).selectOption('Published');
    await expect(cm.getByRole('status')).toContainText('Published');
    await cmContext.close();

    const studentContext = await browser.newContext();
    const student = await studentContext.newPage();
    await login(student, 'student');
    await student.goto(`/ZhongWenHub/videos/${encodeURIComponent(videoId!)}`);
    await expect(student.getByRole('heading', { name: title! })).toBeVisible();
    const subtitle = student.getByRole('button', { name: /你好/ });
    await expect(subtitle).toContainText('Nǐ hǎo');
    await expect(subtitle).toContainText('Xin chào');
    await subtitle.click();
    await expect(subtitle).toContainText('1.250s');
    const response = await request.get(`/api/v1/videos/${encodeURIComponent(videoId!)}/learning-data`);
    expect(response.status()).toBe(200);
    await student.getByRole('button', { name: 'Đánh dấu đã hoàn thành' }).click();
    await expect(student.getByText(/Đã hoàn thành/)).toBeVisible();
    await student.reload();
    await expect(student.getByText(/Đã hoàn thành/)).toBeVisible();
    await studentContext.close();
  });
});
