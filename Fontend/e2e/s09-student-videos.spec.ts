import { expect, test, type Page, type Route } from '@playwright/test';

const video = {
  id: 'video-01', title: 'Gọi món tại nhà hàng', description: 'Hội thoại tiếng Trung về gọi món và trao đổi với nhân viên.',
  sourceType: 'Uploaded', youtubeVideoId: null, storagePath: null, videoUrl: '/fixtures/lesson.mp4',
  thumbnailUrl: 'https://images.example.test/food.jpg', durationSeconds: 305, durationFormatted: '05:05',
  hskLevel: 2, topic: 'Ẩm thực & Mua sắm', status: 'Published', viewCount: 42,
  lessonId: 'lesson-2', lessonTitle: 'Ở nhà hàng', transcriptPdfUrl: '/fixtures/transcript.pdf', transcriptPdfName: 'Hội thoại.pdf',
  createdAt: '2026-11-30T10:00:00Z', updatedAt: null,
};
const secondVideo = { ...video, id: 'video-02', title: 'Mua rau ở chợ', videoUrl: null, youtubeVideoId: 'abcdefghijk', transcriptPdfUrl: null, transcriptPdfName: null };

async function installFixtures(page: Page) {
  const calls: string[] = [];
  await page.route('**/api/v1/**', async (route: Route) => {
    const url = new URL(route.request().url());
    calls.push(`${route.request().method()} ${url.pathname}${url.search}`);
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path.endsWith('/auth/refresh')) return json({ accessToken: 'fixture-token', expiresIn: 900, user: { id: 'student', email: 'student@example.test', displayName: 'Học viên', roles: ['STUDENT'], currentHskLevel: 2 } });
    if (path.endsWith('/videos/topics')) return json(['Ẩm thực & Mua sắm', 'Giao tiếp hàng ngày']);
    if (path.match(/\/videos\/video-\d+$/)) return json(path.endsWith('video-02') ? secondVideo : video);
    if (path.endsWith('/videos')) return json({ items: [video, secondVideo], totalItems: 2, page: Number(url.searchParams.get('page') ?? 1), pageNumber: Number(url.searchParams.get('page') ?? 1), pageSize: 12, totalPages: 1, hasPreviousPage: false, hasNextPage: false });
    return json({});
  });
  return calls;
}

test('student video library search, filters, detail playback and related navigation use API fixtures', async ({ page }) => {
  const calls = await installFixtures(page);
  await page.addInitScript(() => {
    const state = { paused: 0, removed: 0, loaded: 0 };
    Object.assign(window, { __videoCleanup: state });
    const pause = HTMLMediaElement.prototype.pause;
    const removeAttribute = Element.prototype.removeAttribute;
    const load = HTMLMediaElement.prototype.load;
    HTMLMediaElement.prototype.pause = function () { state.paused++; return pause.call(this); };
    Element.prototype.removeAttribute = function (name) { if (this instanceof HTMLVideoElement && name === 'src') state.removed++; return removeAttribute.call(this, name); };
    HTMLMediaElement.prototype.load = function () { state.loaded++; return load.call(this); };
  });
  await page.goto('/ZhongWenHub/videos');
  await expect(page.getByRole('heading', { name: 'Học qua video' })).toBeVisible();
  expect(await page.getByRole('main').count()).toBe(1);
  await expect(page.getByRole('button', { name: /Gọi món tại nhà hàng/ })).toBeVisible();
  await page.getByLabel('Tìm video').fill('nhà hàng');
  await expect.poll(() => calls.some((call) => call.includes('search=nh%C3%A0+h%C3%A0ng'))).toBe(true);
  await page.getByLabel('Lọc theo cấp độ HSK').selectOption('2');
  await expect.poll(() => calls.some((call) => call.includes('hskLevel=2'))).toBe(true);
  await page.getByRole('button', { name: /Gọi món tại nhà hàng/ }).click();
  await expect(page.getByRole('heading', { name: 'Gọi món tại nhà hàng' })).toBeVisible();
  expect(await page.getByRole('main').count()).toBe(1);
  await expect(page.getByLabel('Trình phát video').locator('video')).toHaveAttribute('preload', 'metadata');
  await expect(page.getByLabel('Tốc độ phát')).toBeVisible();
  await expect(page.getByRole('link', { name: /Ở nhà hàng/ })).toHaveAttribute('href', '/ZhongWenHub/lesson/lesson-2');
  await expect(page.getByRole('link', { name: /Hội thoại.pdf/ })).toBeVisible();
  expect(calls.some((call) => call.includes('GET /api/v1/videos/video-01'))).toBe(true);
  await expect(page.getByRole('heading', { name: 'Video cùng chủ đề' })).toBeVisible();
  await page.getByRole('link', { name: /Mua rau ở chợ/ }).click();
  await expect(page.getByRole('heading', { name: 'Mua rau ở chợ' })).toBeVisible();
  const cleanup = await page.evaluate(() => (window as typeof window & { __videoCleanup: { paused: number; removed: number; loaded: number } }).__videoCleanup);
  expect(cleanup.paused).toBeGreaterThan(0);
  expect(cleanup.removed).toBeGreaterThan(0);
  expect(cleanup.loaded).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `/tmp/s09-videos-${test.info().project.name}.png`, fullPage: true });
});

test('invalid playback URL renders a safe unavailable state', async ({ page }) => {
  await installFixtures(page);
  await page.route('**/api/v1/videos/video-01', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...video, videoUrl: 'javascript:alert(1)' }) }));
  await page.goto('/ZhongWenHub/videos/video-01');
  await expect(page.getByText('Nguồn phát không khả dụng')).toBeVisible();
  expect(await page.locator('iframe').count()).toBe(0);
});
