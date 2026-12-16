import { test, expect, type Page } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { apiUrl } from './helpers/api-url';
import { configureWeeklySchedule, createApprovedClass, enrollFreeClass } from './helpers/unified-class-fixture';

const BASE = '/ZhongWenHub';

async function login(page: Page, credential: { email: string; password: () => string }) {
  await page.goto(`${BASE}/login`);
  await page.getByPlaceholder('Email hoặc tên đăng nhập').fill(credential.email);
  await page.getByPlaceholder('Nhập mật khẩu').fill(credential.password());
  const response = page.waitForResponse(r => r.url().includes('/auth/login') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  const result = await response;
  expect(result.ok()).toBe(true);
  await page.waitForURL(url => !url.pathname.endsWith('/login'));
  const body = await result.json() as { accessToken?: string; AccessToken?: string };
  const token = body.accessToken || body.AccessToken;
  expect(token).toBeTruthy();
  return token!;
}

test('Confirmed class schedule notifies only enrolled students once', async ({ browser, request }) => {
  test.setTimeout(90000);
  await verifyTestDatabaseOrThrow(request);
  const contexts = await Promise.all(Array.from({ length: 3 }, () => browser.newContext()));
  try {
    const [teacher, student, other] = await Promise.all(contexts.map(c => c.newPage()));
    for (const page of [teacher, student, other]) page.setDefaultTimeout(12000);
    const teacherToken = await login(teacher, testCredentials.teacher);
    const name = `P08 schedule ${Date.now()}`;
    const { packageId, classId } = await createApprovedClass(request, teacherToken, name);
    await enrollFreeClass(request, packageId);
    await configureWeeklySchedule(request, classId, teacherToken);
    await teacher.goto(`${BASE}/management/teacher/classes/${classId}`);
    await expect(teacher.getByRole('heading', { name }).first()).toBeVisible();
    await teacher.getByRole('tab', { name: /Học viên|Students/i }).click();
    await expect(teacher.getByRole('table').getByText(testCredentials.student.email).first()).toBeVisible();
    await teacher.getByRole('tab', { name: /Lịch Dạy/i }).click();
    const confirmed = teacher.waitForResponse(r => r.url().includes(`/teacher/classes/${classId}/schedules/confirm`) && r.request().method() === 'POST');
    await teacher.getByRole('button', { name: /Xác nhận lịch chính thức/i }).click();
    expect((await confirmed).ok()).toBe(true);

    const token = await login(student, testCredentials.student);
    const headers = { Authorization: `Bearer ${token}` };
    const getFeed = async () => {
      const response = await student.request.get(apiUrl('/notifications?limit=100'), { headers });
      expect(response.ok()).toBe(true);
      return (await response.json() as { items: Array<{ id: string; title: string; message: string; linkUrl: string; isRead: boolean; readAt?: string }> }).items;
    };
    const notice = (await getFeed()).find(n => n.title === 'Lịch học đã được xác nhận' && n.message.includes(name));
    expect(notice).toBeTruthy();
    expect(notice!.linkUrl).toBe('/classes');
    expect(notice!.isRead).toBe(false);
    await student.getByRole('button', { name: 'Thông báo', exact: true }).click();
    const item = student.getByRole('button').filter({ hasText: 'Lịch học đã được xác nhận' }).filter({ hasText: name });
    await expect(item).toBeVisible();
    const marked = student.waitForResponse(r => r.url().includes(`/notifications/${notice!.id}/read`) && r.request().method() === 'POST');
    await item.click();
    expect((await marked).ok()).toBe(true);
    await expect.poll(() => new URL(student.url()).pathname).toBe(`${BASE}/classes`);
    const read = (await getFeed()).find(n => n.id === notice!.id);
    expect(read?.isRead).toBe(true);
    expect(read?.readAt).toBeTruthy();
    const otherToken = await login(other, testCredentials.studentB);
    const otherHeaders = { Authorization: `Bearer ${otherToken}` };
    const otherFeed = await other.request.get(apiUrl('/notifications?limit=100'), { headers: otherHeaders });
    expect(otherFeed.ok()).toBe(true);
    const otherItems = (await otherFeed.json() as { items: Array<{ id: string }> }).items;
    expect(otherItems.some(n => n.id === notice!.id)).toBe(false);
    const denied = await other.request.post(apiUrl(`/notifications/${notice!.id}/read`), { headers: otherHeaders });
    expect(denied.status()).toBe(404);
  } finally {
    await Promise.all(contexts.map(c => c.close()));
  }
});
