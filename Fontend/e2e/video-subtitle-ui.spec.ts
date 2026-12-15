import { expect, test } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';

test('Video subtitles follow playback and can be toggled', async ({ page, request }) => {
  await verifyTestDatabaseOrThrow(request);
  const id = '11111111-1111-4111-8111-111111111111';
  const noSubtitlesId = '22222222-2222-4222-8222-222222222222';
  const video = {
    id, title: 'Video phụ đề thử nghiệm', description: 'Dữ liệu thử nghiệm',
    sourceType: 'YouTube', youtubeVideoId: 'abcdefghijk', thumbnailUrl: '',
    durationSeconds: 20, durationFormatted: '00:20', hskLevel: 1, topic: 'HSK',
    status: 'Published', viewCount: 0, lessonId: null, lessonTitle: null,
  };
  const segment = {
    id: 's1', order: 1, startMs: 1000, endMs: 4000, chineseText: '你好',
    pinyin: 'Nǐ hǎo', vietnameseText: 'Xin chào', vocabularyId: null,
  };
  await page.addInitScript(() => {
    const mock = window as unknown as {
      __qaTime: number;
      __qaState: number;
      __qaCaptionPolicy: number;
      YT: { Player: unknown };
    };
    mock.__qaTime = 1.5;
    mock.__qaState = 1;
    mock.YT = { Player: class {
      constructor(_element: HTMLElement, options: { playerVars: { cc_load_policy: number }; events: { onReady: (event: { target: unknown }) => void } }) {
        mock.__qaCaptionPolicy = options.playerVars.cc_load_policy;
        setTimeout(() => options.events.onReady({ target: this }), 0);
      }
      getCurrentTime() { return mock.__qaTime; }
      getPlayerState() { return mock.__qaState; }
      seekTo(seconds: number) { mock.__qaTime = seconds; }
      destroy() {}
    } };
  });
  await page.route('**/api/v1/videos**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/learning-data')) {
      await route.fulfill({ json: { subtitles: url.pathname.includes(noSubtitlesId) ? [] : [segment], progress: null } });
    } else if (url.pathname.endsWith('/progress')) {
      await route.fulfill({ json: { positionSeconds: 1.5, viewedSeconds: 1, isCompleted: false } });
    } else if (url.pathname.endsWith('/' + id) || url.pathname.endsWith('/' + noSubtitlesId)) {
      await route.fulfill({ json: { ...video, id: url.pathname.endsWith(noSubtitlesId) ? noSubtitlesId : id } });
    } else {
      await route.fulfill({ json: { items: [], totalItems: 0 } });
    }
  });
  await page.goto('/ZhongWenHub/login');
  await page.getByPlaceholder('Email hoặc tên đăng nhập').fill(testCredentials.student.email);
  await page.locator('input[type="password"]').fill(testCredentials.student.password());
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto('/ZhongWenHub/videos/' + id);
  const overlay = page.locator('.student-video-caption-overlay');
  await expect(overlay).toContainText('你好');
  await expect(overlay).toContainText('Nǐ hǎo');
  await page.getByRole('button', { name: 'Ẩn Pinyin' }).click();
  await expect(overlay).not.toContainText('Nǐ hǎo');
  await page.getByRole('button', { name: 'Ẩn dịch nghĩa' }).click();
  await expect(overlay).not.toContainText('Xin chào');
  await page.getByRole('button', { name: 'Ẩn phụ đề' }).click();
  await expect(overlay).toHaveCount(0);
  await page.getByRole('button', { name: 'Hiện phụ đề' }).click();
  await expect(overlay).toContainText('你好');
  await page.evaluate(() => {
    const mock = window as unknown as { __qaTime: number; __qaState: number };
    mock.__qaState = 2;
    mock.__qaTime = 6;
  });
  await expect(overlay).toHaveCount(0);
  await page.getByRole('button', { name: /你好/ }).click();
  await expect(overlay).toContainText('你好');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto('/ZhongWenHub/videos/' + noSubtitlesId);
  await expect(page.getByText(/Video chưa có phụ đề học tập/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __qaCaptionPolicy: number }).__qaCaptionPolicy)).toBe(1);
});
