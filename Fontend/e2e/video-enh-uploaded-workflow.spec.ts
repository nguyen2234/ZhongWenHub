import { expect, test, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';

async function login(page: Page, role: 'admin' | 'contentManager' | 'student' | 'studentB' | 'teacher' | 'teacherB') {
  const credentials = testCredentials[role];
  await page.goto('/ZhongWenHub/login');
  await page.fill('#login-email', credentials.email);
  await page.fill('#login-password', credentials.password());
  const response = await Promise.all([
    page.waitForResponse((response) => response.url().includes('/auth/login') && response.status() === 200),
    page.locator('button[type="submit"]').click(),
  ]).then(([loginResponse]) => loginResponse);
  await page.waitForURL((url) => !url.pathname.endsWith('/login'));
  return (await response.json() as { accessToken: string }).accessToken;
}

test.describe('VIDEO-ENH uploaded HTML5 workflow', () => {
  test.describe.configure({ mode: 'serial' });

  test('manager uploads a real WebM fixture; student plays, seeks, resumes and completes it', async ({ browser, request }) => {
    test.setTimeout(150_000);
    await verifyTestDatabaseOrThrow(request);

    // Create a short but valid local WebM by recording changing canvas frames in Chromium.
    const fixturePage = await browser.newPage();
    const fixtureBase64 = await fixturePage.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 180;
      const context = canvas.getContext('2d')!;
      const stream = canvas.captureStream(15);
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      const stopped = new Promise<Blob>((resolve) => { recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType })); });
      recorder.start();
      for (let frame = 0; frame < 105; frame += 1) {
        context.fillStyle = `hsl(${frame * 3}, 55%, 48%)`;
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.fillStyle = 'white';
        context.font = '28px sans-serif';
        context.fillText(`ZhongWenHub ${frame}`, 24, 90);
        await new Promise((resolve) => setTimeout(resolve, 67));
      }
      recorder.stop();
      const blob = await stopped;
      stream.getTracks().forEach((track) => track.stop());
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary);
    });
    await fixturePage.close();
    const fixtureDirectory = path.resolve(process.cwd(), '..', '.tmp', 'acceptance', 'video-upload');
    await mkdir(fixtureDirectory, { recursive: true });
    const title = `QA Uploaded Video ${Date.now()}`;
    const fixturePath = path.join(fixtureDirectory, `${title}.webm`);
    await writeFile(fixturePath, Buffer.from(fixtureBase64, 'base64'));

    const manager = await browser.newPage();
    const managerToken = await login(manager, 'contentManager');
    await manager.goto('/ZhongWenHub/management/content-manager/videos');
    await manager.getByRole('button', { name: 'Thêm video' }).click();
    const editor = manager.getByRole('dialog');
    await editor.getByLabel('Nguồn video').selectOption('Uploaded');
    await editor.getByLabel('Tệp video').setInputFiles(fixturePath);
    const createdResponsePromise = manager.waitForResponse((response) => response.url().includes('/videos/manage') && response.request().method() === 'POST' && response.status() === 201);
    await editor.getByRole('button', { name: 'Thêm video', exact: true }).click();
    const created = await (await createdResponsePromise).json() as { id: string; storagePath: string; sourceType: string };
    expect(created.sourceType).toBe('Uploaded');
    expect(created.storagePath).toBeTruthy();

    await manager.getByPlaceholder('Tìm theo tiêu đề hoặc mô tả...').fill(title);
    const vocabulary = await manager.evaluate(async () => {
      const response = await fetch('/api/v1/content/vocabularies?page=1&pageSize=1');
      if (!response.ok) throw new Error(`Vocabulary fixture lookup failed: ${response.status}`);
      return response.json();
    }) as { items: Array<{ id: string }> };
    expect(vocabulary.items.length).toBeGreaterThan(0);
    const row = manager.getByRole('row').filter({ hasText: title }).first();
    await row.getByRole('button', { name: `Chỉnh sửa video ${title}` }).click();
    const subtitles = manager.getByRole('region', { name: 'Quản lý phụ đề tương tác' });
    await subtitles.getByLabel('Nhập phụ đề JSON').fill(JSON.stringify([{ startMs: 1250, endMs: 2375, chineseText: '你好', pinyin: 'Nǐ hǎo', vietnameseText: 'Xin chào', vocabularyId: vocabulary.items[0].id }]));
    await subtitles.getByRole('button', { name: 'Nhập JSON' }).click();
    await subtitles.getByRole('button', { name: 'Lưu phụ đề' }).click();
    await expect(subtitles.getByRole('status')).toContainText('Đã lưu phụ đề');
    await manager.getByRole('button', { name: 'Hủy bỏ' }).click();

    const student = await browser.newPage();
    await login(student, 'student');
    const learningDataRequest = student.waitForRequest((request) => request.url().includes(`/videos/${created.id}/learning-data`));
    await student.goto('/ZhongWenHub/videos');
    await student.getByRole('button', { name: `Xem ${title}` }).click();
    await expect(student.getByRole('heading', { name: title })).toBeVisible();
    const authHeader = (await learningDataRequest).headers()['authorization'];
    expect(authHeader).toMatch(/^Bearer .+/);
    const learningStateBefore = await student.request.get('/api/v1/learning/me', { headers: { authorization: authHeader! } });
    expect(learningStateBefore.status()).toBe(200);
    const xpBefore = (await learningStateBefore.json() as { xpTotal: number }).xpTotal;
    const rejectedSubtitleWrite = await student.request.put(`/api/v1/videos/manage/${created.id}/subtitles`, { headers: { authorization: authHeader! }, data: [] });
    expect(rejectedSubtitleWrite.status()).toBe(403);
    const rejectedPosition = await student.request.put(`/api/v1/videos/${created.id}/progress`, { headers: { authorization: authHeader! }, data: { positionSeconds: -1, viewedDeltaSeconds: 0 } });
    expect(rejectedPosition.status()).toBe(400);
    const studentLearningData = await student.request.get(`/api/v1/videos/${created.id}/learning-data`, { headers: { authorization: authHeader! } });
    expect(studentLearningData.status()).toBe(200);
    const learnerOnlyPayload = { positionSeconds: 0, viewedDeltaSeconds: 0 };
    for (const token of [managerToken, ...await Promise.all((['teacher', 'admin'] as const).map(async (role) => {
      const rolePage = await browser.newPage();
      try { return await login(rolePage, role); } finally { await rolePage.close(); }
    }))]) {
      const headers = { authorization: `Bearer ${token}` };
      expect((await student.request.get(`/api/v1/videos/${created.id}/learning-data`, { headers })).status()).toBe(403);
      expect((await student.request.put(`/api/v1/videos/${created.id}/progress`, { headers, data: learnerOnlyPayload })).status()).toBe(403);
    }
    const player = student.locator('video[aria-label="' + title + '"]');
    const detail = await student.evaluate(async (id) => (await fetch(`/api/v1/videos/${id}`)).json(), created.id);
    const resolvedMediaUrl = new URL(detail.videoUrl, await student.evaluate(() => location.href)).href;
    const resolvedMediaResponse = await student.request.get(resolvedMediaUrl);
    expect(resolvedMediaResponse.status(), `Media URL ${resolvedMediaUrl} returned ${resolvedMediaResponse.status()}`).toBe(200);
    await expect.poll(() => player.evaluate((element) => (element as HTMLVideoElement).currentSrc), { timeout: 10_000 }).toBe(resolvedMediaUrl);
    await expect.poll(() => player.evaluate((element) => (element as HTMLVideoElement).readyState), { timeout: 20_000 }).toBeGreaterThanOrEqual(2);
    await expect.poll(() => player.evaluate((element) => (element as HTMLVideoElement).duration), { timeout: 20_000 }).toBeGreaterThan(5);
    await player.evaluate((element) => (element as HTMLVideoElement).play());
    await expect.poll(() => player.evaluate((element) => (element as HTMLVideoElement).currentTime), { timeout: 15_000 }).toBeGreaterThan(0.5);
    await expect(student.locator('.student-video-subtitle.active')).toContainText('你好');
    await player.evaluate((element) => (element as HTMLVideoElement).pause());
    await student.getByRole('button', { name: /你好/ }).click();
    await expect.poll(() => player.evaluate((element) => Math.abs((element as HTMLVideoElement).currentTime - 1.25))).toBeLessThan(0.1);
    await expect(student.locator('.student-video-subtitle.active')).toContainText('你好');
    const vocabularyLink = student.locator('.student-video-vocabulary');
    await expect(vocabularyLink).toBeVisible();
    await expect(vocabularyLink).toHaveAttribute('href', new RegExp(encodeURIComponent(vocabulary.items[0].id)));
    await player.evaluate((element) => (element as HTMLVideoElement).play());
    await expect.poll(() => player.evaluate((element) => (element as HTMLVideoElement).currentTime), { timeout: 10_000 }).toBeGreaterThan(1.4);
    await student.reload();
    await expect(student.getByText(/Vị trí lưu/)).toBeVisible({ timeout: 10_000 });
    await student.goto('/ZhongWenHub/profile');
    await student.getByRole('button', { name: 'Đăng xuất' }).click();
    await expect(student).toHaveURL(/\/login$/);
    await login(student, 'student');
    await student.goto(`/ZhongWenHub/videos/${created.id}`);
    await expect(student.getByText(/Vị trí lưu/)).toBeVisible({ timeout: 10_000 });
    await student.getByRole('button', { name: 'Đánh dấu đã hoàn thành' }).click();
    await expect(student.getByText(/Đã hoàn thành/)).toBeVisible();
    await expect(student.getByText(/\+\s*\d+\s*XP/i)).toHaveCount(0);
    const concurrentSaves = await Promise.all([1.0, 1.1].map((positionSeconds) => student.request.put(`/api/v1/videos/${created.id}/progress`, { headers: { authorization: authHeader! }, data: { positionSeconds, viewedDeltaSeconds: 0.1 } })));
    expect(concurrentSaves.map((response) => response.status()).every((status) => status === 200)).toBe(true);
    const concurrentCompletions = await Promise.all(Array.from({ length: 8 }, (_, index) =>
      student.request.put(`/api/v1/videos/${created.id}/progress`, {
        headers: { authorization: authHeader! },
        data: { positionSeconds: 1.25, viewedDeltaSeconds: 0, markCompleted: true },
      }),
    ));
    expect(concurrentCompletions.map((response) => response.status())).toEqual(Array(8).fill(200));
    const completionResults = await Promise.all(concurrentCompletions.map((response) => response.json() as Promise<{ isCompleted: boolean; completedAt: string | null }>));
    expect(completionResults.every((progress) => progress.isCompleted && progress.completedAt === completionResults[0].completedAt)).toBe(true);
    const learningDataResponse = await student.request.get(`/api/v1/videos/${created.id}/learning-data`, { headers: { authorization: authHeader! } });
    const learningData = await learningDataResponse.json() as { subtitles: Array<{ startMs: number; endMs: number; vocabularyId: string | null }>; progress: { isCompleted: boolean; completedAt: string | null; positionSeconds: number } };
    expect(learningData.subtitles).toEqual(expect.arrayContaining([expect.objectContaining({ startMs: 1250, endMs: 2375, vocabularyId: vocabulary.items[0].id })]));
    expect(learningData.progress.isCompleted).toBe(true);
    expect(learningData.progress.completedAt).toBe(completionResults[0].completedAt);
    expect(learningData.progress.positionSeconds).toBeGreaterThanOrEqual(1.25);
    expect(learningData.progress.positionSeconds).toBeLessThanOrEqual(1.32);
    const learningStateAfter = await student.request.get('/api/v1/learning/me', { headers: { authorization: authHeader! } });
    expect(learningStateAfter.status()).toBe(200);
    const xpAfter = (await learningStateAfter.json() as { xpTotal: number }).xpTotal;
    expect(xpAfter).toBe(xpBefore);

    // A second authenticated student receives and writes only their own progress row.
    const secondStudent = await browser.newPage();
    await login(secondStudent, 'studentB');
    const secondLearningRequest = secondStudent.waitForRequest((request) => request.url().includes(`/videos/${created.id}/learning-data`));
    await secondStudent.goto(`/ZhongWenHub/videos/${created.id}`);
    await expect(secondStudent.getByRole('heading', { name: title })).toBeVisible();
    const secondAuthHeader = (await secondLearningRequest).headers()['authorization'];
    const secondaryProfileResponse = await secondStudent.request.get('/api/v1/auth/me', { headers: { authorization: secondAuthHeader! } });
    expect((await secondaryProfileResponse.json() as { email: string }).email).toBe(testCredentials.studentB.email);
    const secondInitial = await secondStudent.request.get(`/api/v1/videos/${created.id}/learning-data`, { headers: { authorization: secondAuthHeader! } });
    expect(secondInitial.status()).toBe(200);
    const secondInitialData = await secondInitial.json() as Record<string, unknown>;
    expect(secondInitialData.progress ?? null).toBeNull();
    const secondSave = await secondStudent.request.put(`/api/v1/videos/${created.id}/progress`, { headers: { authorization: secondAuthHeader! }, data: { positionSeconds: 2, viewedDeltaSeconds: 2 } });
    expect(secondSave.status()).toBe(200);
    const secondOwnData = await secondStudent.request.get(`/api/v1/videos/${created.id}/learning-data`, { headers: { authorization: secondAuthHeader! } });
    expect((await secondOwnData.json() as { progress: { positionSeconds: number } }).progress.positionSeconds).toBe(2);
    const originalOwnData = await student.request.get(`/api/v1/videos/${created.id}/learning-data`, { headers: { authorization: authHeader! } });
    expect((await originalOwnData.json() as { progress: { positionSeconds: number; isCompleted: boolean } }).progress).toMatchObject({ positionSeconds: 1.25, isCompleted: true });
    await secondStudent.close();

    // Published-only read and manager-only publication are enforced at the API boundary.
    const anonymousRead = await request.get(`/api/v1/videos/${created.id}/learning-data`);
    expect(anonymousRead.status()).toBe(401);
    const anonymousStatusChange = await request.patch(`/api/v1/videos/manage/${created.id}/status`, { data: { status: 'Draft' } });
    expect(anonymousStatusChange.status()).toBe(401);
    const forbiddenStatusChange = await student.request.patch(`/api/v1/videos/manage/${created.id}/status`, { headers: { authorization: authHeader! }, data: { status: 'Draft' } });
    expect(forbiddenStatusChange.status()).toBe(403);
    await manager.goto('/ZhongWenHub/management/content-manager/videos');
    await manager.getByPlaceholder('Tìm theo tiêu đề hoặc mô tả...').fill(title);
    const uploadedRow = manager.getByRole('row').filter({ hasText: title }).first();
    await uploadedRow.getByRole('button', { name: `Chỉnh sửa video ${title}` }).click();
    const invalidSubtitles = manager.getByRole('region', { name: 'Quản lý phụ đề tương tác' });
    await invalidSubtitles.getByLabel('Nhập phụ đề JSON').fill(JSON.stringify([{ startMs: 0, endMs: 999999, chineseText: '不应保存', pinyin: 'Bù yīng bǎocún', vietnameseText: 'Không được lưu', vocabularyId: null }]));
    await invalidSubtitles.getByRole('button', { name: 'Nhập JSON' }).click();
    const rejectedSubtitleResponse = manager.waitForResponse((response) => response.url().includes(`/videos/manage/${created.id}/subtitles`) && response.request().method() === 'PUT');
    await invalidSubtitles.getByRole('button', { name: 'Lưu phụ đề' }).click();
    expect((await rejectedSubtitleResponse).status()).toBe(400);
    const preservedData = await student.request.get(`/api/v1/videos/${created.id}/learning-data`, { headers: { authorization: authHeader! } });
    expect((await preservedData.json() as { subtitles: Array<{ chineseText: string }> }).subtitles).toEqual(expect.arrayContaining([expect.objectContaining({ chineseText: '你好' })]));
    await manager.getByRole('button', { name: 'Hủy bỏ' }).click();
    const statusSelect = uploadedRow.getByLabel(`Trạng thái video ${title}`);
    await statusSelect.selectOption('Draft');
    await expect(statusSelect).toHaveValue('Draft');
    const unpublishedRead = await student.request.get(`/api/v1/videos/${created.id}/learning-data`, { headers: { authorization: authHeader! } });
    expect(unpublishedRead.status()).toBe(404);
    await manager.close();
    await student.close();
  });
});
