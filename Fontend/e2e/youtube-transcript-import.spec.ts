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
    page.waitForResponse(response => response.url().includes('/auth/login') && response.status() === 200),
    page.locator('button[type="submit"]').click(),
  ]);
  await page.waitForURL(url => !url.pathname.endsWith('/login'));
}

test('manager imports and reviews real YouTube captions for student learning', async ({ browser, request }) => {
  test.skip(!title || !videoId, 'Requires E2E_VIDEO_TITLE and E2E_VIDEO_ID for a published public YouTube fixture with Chinese captions.');
  test.setTimeout(180_000);
  await verifyTestDatabaseOrThrow(request);
  const managerContext = await browser.newContext();
  const studentContext = await browser.newContext();
  try {
    const manager = await managerContext.newPage();
    await login(manager, 'contentManager');
    await manager.goto('/ZhongWenHub/management/content-manager/videos');
    const searchResponse = manager.waitForResponse(response => response.url().includes('/videos/manage?') && response.url().includes('search=') && response.status() === 200);
    await manager.getByPlaceholder('Tìm theo tiêu đề hoặc mô tả...').fill(title!);
    const results = await (await searchResponse).json() as { items: Array<{ id: string }> };
    const index = results.items.findIndex(item => item.id.toLowerCase() === videoId!.toLowerCase());
    expect(index).toBeGreaterThanOrEqual(0);
    await manager.getByRole('row').nth(index + 1).getByRole('button', { name: `Quản lý phụ đề video ${title}` }).click();
    let editor = manager.getByRole('region', { name: 'Quản lý phụ đề tương tác' });
    const importButton = editor.getByRole('button', { name: 'Nhập phụ đề từ YouTube' });
    await expect(importButton).toBeEnabled();
    manager.once('dialog', dialog => void dialog.accept());
    const importResponse = manager.waitForResponse(response => response.url().toLowerCase().includes(`/videos/manage/${videoId!.toLowerCase()}/subtitles/import-youtube`) && response.request().method() === 'POST', { timeout: 90_000 });
    await importButton.click();
    const response = await importResponse;
    expect(response.status()).toBe(200);
    const draft = await response.json() as Array<{ startMs: number; endMs: number; chineseText: string; vietnameseText: string }>;
    expect(draft.length).toBeGreaterThan(0);
    const first = draft[0];
    await expect(editor.getByLabel('Tiếng Trung 1', { exact: true })).toHaveValue(first.chineseText);
    await expect(editor.getByLabel('Bắt đầu 1', { exact: true })).toHaveValue(String(first.startMs));
    await expect(editor.getByLabel('Kết thúc 1', { exact: true })).toHaveValue(String(first.endMs));
    expect(first.vietnameseText.trim().length).toBeGreaterThan(0);
    await expect(editor.getByLabel('Dịch nghĩa 1', { exact: true })).toHaveValue(first.vietnameseText);
    await editor.getByRole('button', { name: 'Lưu phụ đề' }).click();
    await expect(editor.getByRole('status')).toContainText('Đã lưu phụ đề');
    await manager.getByRole('button', { name: 'Đóng quản lý phụ đề' }).click();
    await manager.reload();
    const reSearch = manager.waitForResponse(r => r.url().includes('/videos/manage?') && r.url().includes('search=') && r.status() === 200);
    await manager.getByPlaceholder('Tìm theo tiêu đề hoặc mô tả...').fill(title!);
    const reResults = await (await reSearch).json() as { items: Array<{ id: string }> };
    const reIndex = reResults.items.findIndex(item => item.id.toLowerCase() === videoId!.toLowerCase());
    expect(reIndex).toBeGreaterThanOrEqual(0);
    await manager.getByRole('row').nth(reIndex + 1).getByRole('button', { name: `Quản lý phụ đề video ${title}` }).click();
    editor = manager.getByRole('region', { name: 'Quản lý phụ đề tương tác' });
    await expect(editor.getByLabel('Tiếng Trung 1', { exact: true })).toHaveValue(first.chineseText);
    await expect(editor.getByLabel('Dịch nghĩa 1', { exact: true })).toHaveValue(first.vietnameseText);
    const student = await studentContext.newPage();
    await login(student, 'student');
    await student.goto(`/ZhongWenHub/videos/${encodeURIComponent(videoId!)}`);
    await expect(student.getByRole('heading', { name: title! })).toBeVisible();
    const subtitles = student.getByRole('region', { name: 'Phụ đề tương tác' });
    const line = subtitles.locator('.student-video-subtitle-seek').first();
    await expect(line).toContainText(first.chineseText);
    await expect(line).toContainText(first.vietnameseText);
    expect(draft.length).toBeGreaterThan(1);
    const seekLine = subtitles.locator('.student-video-subtitle-seek').nth(1);
    await expect(seekLine).toBeEnabled({ timeout: 30_000 });
    await seekLine.click();
    await expect(subtitles.locator('.student-video-subtitle.active')).toContainText(draft[1].chineseText);
  } finally {
    await managerContext.close();
    await studentContext.close();
  }
});
