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
    test.setTimeout(90_000);
    const cmContext = await browser.newContext();
    const cm = await cmContext.newPage();
    await login(cm, 'contentManager');
    await cm.goto('/ZhongWenHub/management/content-manager/videos');
    const search = cm.getByPlaceholder('Tìm theo tiêu đề hoặc mô tả...');
    const filteredVideosResponse = cm.waitForResponse((response) =>
      response.url().includes('/videos/manage?') && response.url().includes('search=') && response.status() === 200,
    );
    await search.fill(title!);
    const videosResponse = await filteredVideosResponse;
    const result = await videosResponse.json() as { items: Array<{ id: string }> };
    const targetIndex = result.items.findIndex((video) => video.id.toLowerCase() === videoId!.toLowerCase());
    expect(targetIndex, `Target video ${videoId} must appear in the UI search results`).toBeGreaterThanOrEqual(0);
    const row = cm.getByRole('row').nth(targetIndex + 1);
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: `Chỉnh sửa video ${title}` }).click();
    await expect(cm.getByRole('region', { name: 'Quản lý phụ đề tương tác' })).toBeVisible();
    const editor = cm.getByRole('region', { name: 'Quản lý phụ đề tương tác' });
    const vocabulary = await cm.evaluate(async () => {
      const response = await fetch('/api/v1/content/vocabularies?page=1&pageSize=10');
      if (!response.ok) throw new Error(`Vocabulary fixture lookup failed: ${response.status}`);
      return response.json();
    }) as { items: Array<{ id: string; hanzi: string; pinyin: string; meaningVi: string }> };
    expect(vocabulary.items.length).toBeGreaterThan(0);
    const linkedWord = vocabulary.items[0];
    const vocabularyId = linkedWord.id;
    const subtitleJson = (endMs: number) => JSON.stringify([{ startMs: 1250, endMs, chineseText: '你好', pinyin: 'Nǐ hǎo', vietnameseText: 'Xin chào', vocabularyId }]);
    await editor.getByLabel('Nhập phụ đề JSON').fill(subtitleJson(2375));
    await editor.getByRole('button', { name: 'Nhập JSON' }).click();
    await editor.getByRole('button', { name: 'Lưu phụ đề' }).click();
    await expect(editor.getByRole('status')).toContainText('Đã lưu phụ đề');
    await cm.reload();
    await cm.getByPlaceholder('Tìm theo tiêu đề hoặc mô tả...').fill(title!);
    const reloadedVideos = await cm.waitForResponse((response) => response.url().includes('/videos/manage?') && response.url().includes('search=') && response.status() === 200);
    const reloadedResult = await reloadedVideos.json() as { items: Array<{ id: string }> };
    const reloadedIndex = reloadedResult.items.findIndex((video) => video.id.toLowerCase() === videoId!.toLowerCase());
    expect(reloadedIndex, `Target video ${videoId} must remain in the UI search results after reload`).toBeGreaterThanOrEqual(0);
    const reloadedRow = cm.getByRole('row').nth(reloadedIndex + 1);
    const persistedSubtitlesResponse = cm.waitForResponse((response) =>
      response.url().toLowerCase().includes(`/videos/manage/${videoId!.toLowerCase()}/subtitles`) && response.request().method() === 'GET' && response.status() === 200,
    );
    await reloadedRow.getByRole('button', { name: `Chỉnh sửa video ${title}` }).click();
    await persistedSubtitlesResponse;
    const reloadedEditor = cm.getByRole('region', { name: 'Quản lý phụ đề tương tác' });
    await expect(reloadedEditor.getByLabel('Bắt đầu 1')).toHaveValue('1250');
    await expect(reloadedEditor.getByLabel('Kết thúc 1')).toHaveValue('2375');
    await expect(reloadedEditor.getByLabel('Tiếng Trung 1')).toHaveValue('你好');
    await expect(reloadedEditor.getByLabel('Pinyin 1')).toHaveValue('Nǐ hǎo');
    await expect(reloadedEditor.getByLabel('Dịch nghĩa 1')).toHaveValue('Xin chào');
    await expect(reloadedEditor.getByLabel('Từ vựng 1')).toHaveValue(vocabularyId);
    await reloadedEditor.getByLabel('Nhập phụ đề JSON').fill(subtitleJson(2410));
    await reloadedEditor.getByRole('button', { name: 'Nhập JSON' }).click();
    await reloadedEditor.getByRole('button', { name: 'Lưu phụ đề' }).click();
    await expect(reloadedEditor.getByRole('status')).toContainText('Đã lưu phụ đề');
    await cm.getByRole('button', { name: 'Hủy bỏ' }).click();
    const publishRow = cm.getByRole('row').nth(reloadedIndex + 1);
    await publishRow.getByLabel(`Trạng thái video ${title}`).selectOption('Published');
    await expect(cm.getByRole('status').filter({ hasText: 'Đã chuyển trạng thái sang' })).toContainText('Published');
    await cmContext.close();

    const studentContext = await browser.newContext();
    const student = await studentContext.newPage();
    await login(student, 'student');
    const learningDataResponse = student.waitForResponse((response) =>
      response.url().toLowerCase().includes(`/videos/${videoId!.toLowerCase()}/learning-data`) && response.status() === 200,
    );
    const libraryResponse = student.waitForResponse((response) => response.url().includes('/videos?') && response.status() === 200);
    await student.goto('/ZhongWenHub/videos');
    await expect(student.getByRole('heading', { name: 'Học qua video' })).toBeVisible();
    const library = await libraryResponse.then((response) => response.json()) as { items: Array<{ id: string }> };
    const libraryIndex = library.items.findIndex((video) => video.id.toLowerCase() === videoId!.toLowerCase());
    expect(libraryIndex, `Target video ${videoId} must appear in the student library`).toBeGreaterThanOrEqual(0);
    await student.getByRole('button', { name: `Xem ${title}` }).nth(libraryIndex).click();
    await expect(student.getByRole('heading', { name: title! })).toBeVisible();
    await learningDataResponse;
    const playerFrame = student.frameLocator('iframe[title^="Video:"]');
    await student.locator('iframe[title^="Video:"]').waitFor({ state: 'visible' });
    await playerFrame.locator('video').waitFor({ state: 'visible', timeout: 25_000 });
    await playerFrame.getByRole('button', { name: 'Play video' }).click();
    await expect.poll(() => playerFrame.locator('video').evaluate((video) => (video as HTMLVideoElement).currentTime), { timeout: 15_000 }).toBeGreaterThan(0);
    const subtitle = student.getByRole('button', { name: /你好/ });
    await expect(subtitle).toContainText('Nǐ hǎo');
    await expect(subtitle).toContainText('Xin chào');
    await subtitle.click();
    await expect(subtitle).toContainText('1.250s');
    await expect(student.locator('.student-video-subtitle.active')).toContainText('你好');
    await student.getByRole('button', { name: 'Ẩn Pinyin' }).click();
    await expect(subtitle).not.toContainText('Nǐ hǎo');
    await student.getByRole('button', { name: 'Hiện Pinyin' }).click();
    await expect(subtitle).toContainText('Nǐ hǎo');
    await student.getByRole('button', { name: 'Ẩn dịch nghĩa' }).click();
    await expect(subtitle).not.toContainText('Xin chào');
    await student.getByRole('button', { name: 'Hiện dịch nghĩa' }).click();
    await expect(subtitle).toContainText('Xin chào');
    const vocabularyLink = student.getByRole('link').filter({ hasText: linkedWord.hanzi }).first();
    await expect(vocabularyLink).toContainText(linkedWord.pinyin);
    await expect(vocabularyLink).toContainText(linkedWord.meaningVi);
    await vocabularyLink.click();
    await expect(student).toHaveURL(/vocabulary\?wordId=/);
    await expect(student.getByText(linkedWord.hanzi, { exact: true })).toBeVisible();
    await student.goto(`/ZhongWenHub/videos/${encodeURIComponent(videoId!)}`);
    await expect(student.getByRole('heading', { name: title! })).toBeVisible();
    await expect(student.getByText(/Vị trí lưu 1 giây/)).toBeVisible();
    await student.reload();
    await expect(student.getByText(/Vị trí lưu 1 giây/)).toBeVisible();
    await student.goto('/ZhongWenHub/profile');
    await student.getByRole('button', { name: 'Đăng xuất' }).click();
    await expect(student).toHaveURL(/\/login$/);
    await login(student, 'student');
    await student.goto('/ZhongWenHub/videos');
    await student.getByRole('button', { name: `Xem ${title}` }).nth(libraryIndex).click();
    await expect(student.getByText(/Vị trí lưu 1 giây/)).toBeVisible();
    await student.getByRole('button', { name: /你好/ }).click();
    await student.getByRole('button', { name: 'Đánh dấu đã hoàn thành' }).click();
    await expect(student.getByText(/Đã hoàn thành/)).toBeVisible();
    await expect(student.getByRole('button', { name: 'Đánh dấu đã hoàn thành' })).toHaveCount(0);
    await student.reload();
    await expect(student.getByText(/Đã hoàn thành/)).toBeVisible();
    await studentContext.close();
  });
});
