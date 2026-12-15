import { test, expect, type Page } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { apiUrl } from './helpers/api-url';

const BASE = '/ZhongWenHub';

async function login(page: Page, credential: { email: string; password: () => string }) {
  await page.goto(`${BASE}/login`);
  await page.locator('input[name="usernameOrEmail"], input[type="email"], input[type="text"]').first().fill(credential.email);
  await page.locator('input[type="password"]').fill(credential.password());
  const response = page.waitForResponse((r) => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST');
  await page.getByRole('button', { name: /Đăng nhập/i }).click();
  const result = await response;
  expect(result.ok(), 'fixture login must succeed').toBe(true);
  await page.waitForURL((url) => !url.pathname.endsWith('/login'));
  const data = await result.json() as { accessToken?: string; AccessToken?: string };
  const token = data.accessToken || data.AccessToken || '';
  expect(token).not.toBe('');
  return token;
}

test('Free class enrollment notifies only its student and opens classes', async ({ browser, request }) => {
  test.setTimeout(90000);
  await verifyTestDatabaseOrThrow(request);
  const contexts = await Promise.all(Array.from({ length: 4 }, () => browser.newContext()));
  try {
    const [teacher, manager, student, other] = await Promise.all(contexts.map((context) => context.newPage()));
    for (const page of [teacher, manager, student, other]) page.setDefaultTimeout(12000);
    const teacherToken = await login(teacher, testCredentials.teacher);
    const headers = { Authorization: `Bearer ${teacherToken}` };
    const stamp = Date.now().toString().slice(-8);
    const title = `P08 free class ${stamp}`;
    // Create synthetic setup through the same authenticated APIs used by the UI.
    const classResponse = await teacher.request.post(apiUrl('/teacher/classes'), { headers, data: {
      name: title, code: `P08-${stamp}`, description: 'Synthetic notification fixture', hskLevelId: 'level-hsk-1', capacity: 10,
      startDate: new Date(Date.now() + 86400000).toISOString(), locationType: 'ONLINE',
      meetingUrl: 'https://meet.zhongwenhub.test/p08', schedules: [{ dayOfWeek: 'MONDAY', startTime: '19:00', endTime: '20:00' }],
    } });
    expect(classResponse.ok(), `create class: ${classResponse.status()}`).toBe(true);
    const cls = await classResponse.json() as { id: string };
    const packageResponse = await teacher.request.post(apiUrl('/teacher/packages'), { headers, data: {
      title, description: 'Synthetic free enrollment fixture', hskLevelId: 'level-hsk-1', feeVnd: 0,
      totalSessions: 10, scheduleSummary: 'T2 19:00 - 20:00', linkedClassId: cls.id, assignmentTemplates: [],
    } });
    expect(packageResponse.ok(), `create package: ${packageResponse.status()}`).toBe(true);
    await teacher.goto(`${BASE}/management/teacher/packages`);
    const card = teacher.locator('article.tpkg-package', { hasText: title });
    await card.getByRole('button', { name: /Gửi phê duyệt/i }).click();
    await expect(card.getByText('Chờ duyệt')).toBeVisible();

    await login(manager, testCredentials.contentManager);
    await manager.goto(`${BASE}/management/content-manager/courses`);
    await manager.getByRole('button', { name: 'Chờ duyệt' }).click();
    await manager.locator('tr', { hasText: title }).getByRole('button', { name: 'Phê duyệt' }).click();
    await expect(manager.getByText(`Đã phê duyệt khóa học "${title}"`)).toBeVisible();
    // Content Manager approval opens the current course workflow directly.
    await teacher.goto(`${BASE}/management/teacher/packages`);
    await expect(card.getByText('Đang mở đăng ký')).toBeVisible();

    const studentToken = await login(student, testCredentials.student);
    await student.goto(`${BASE}/packages`);
    const studentCard = student.locator('article.package-card', { hasText: title });
    await studentCard.getByRole('button', { name: /Tìm hiểu & đăng ký/i }).click();
    await student.getByRole('button', { name: 'Ghi danh miễn phí' }).click();
    await expect(student.getByRole('link', { name: 'Mở lớp học' })).toBeVisible();

    const feedResponse = await student.request.get(apiUrl('/notifications?limit=100'), { headers: { Authorization: `Bearer ${studentToken}` } });
    expect(feedResponse.ok()).toBe(true);
    const feed = await feedResponse.json() as { items: Array<{ id: string; title: string; message: string; linkUrl: string; isRead: boolean }> };
    const notice = feed.items.find((item) => item.title === 'Đăng ký gói học đã được xác nhận' && item.message.includes(title));
    expect(notice, 'student enrollment confirmation').toBeTruthy();
    expect(notice!.linkUrl).toBe('/classes');
    expect(notice!.isRead).toBe(false);
    await student.getByRole('button', { name: 'Đóng chi tiết gói học' }).click();
    await student.getByRole('button', { name: 'Thông báo', exact: true }).click();
    const item = student.getByRole('button').filter({ hasText: 'Đăng ký gói học đã được xác nhận' }).filter({ hasText: title });
    await expect(item).toBeVisible();
    const marked = student.waitForResponse((r) => r.url().includes(`/notifications/${notice!.id}/read`) && r.request().method() === 'POST');
    await item.click();
    expect((await marked).ok()).toBe(true);
    await expect.poll(() => new URL(student.url()).pathname).toBe(`${BASE}/classes`);
    const readResponse = await student.request.get(apiUrl('/notifications?limit=100'), { headers: { Authorization: `Bearer ${studentToken}` } });
    const readFeed = await readResponse.json() as { items: Array<{ id: string; isRead: boolean; readAt?: string }> };
    expect(readFeed.items.find((entry) => entry.id === notice!.id)).toMatchObject({ isRead: true });
    expect(readFeed.items.find((entry) => entry.id === notice!.id)?.readAt).toBeTruthy();

    const otherToken = await login(other, testCredentials.studentB);
    const otherHeaders = { Authorization: `Bearer ${otherToken}` };
    const otherFeed = await other.request.get(apiUrl('/notifications?limit=100'), { headers: otherHeaders });
    expect(otherFeed.ok()).toBe(true);
    const otherItems = (await otherFeed.json() as { items: Array<{ id: string }> }).items;
    expect(otherItems.some((entry) => entry.id === notice!.id)).toBe(false);
    const denied = await other.request.post(apiUrl(`/notifications/${notice!.id}/read`), { headers: otherHeaders });
    expect(denied.status()).toBe(404);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
