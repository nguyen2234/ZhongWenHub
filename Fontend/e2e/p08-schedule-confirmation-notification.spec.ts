import { test, expect, type Page } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { apiUrl } from './helpers/api-url';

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
    await login(teacher, testCredentials.teacher);
    await teacher.goto(`${BASE}/management/teacher/classes`);
    const name = `P08 schedule ${Date.now()}`;
    await teacher.getByRole('button', { name: /Tạo Lớp Mới/i }).first().click();
    const dialog = teacher.getByRole('dialog', { name: /Tạo Lớp Học Mới/i });
    await dialog.getByRole('textbox').first().fill(name);
    const dateString = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const start = new Date();
    const end = new Date(start); end.setDate(end.getDate() + 35);
    await teacher.locator('input[type="date"]').nth(0).fill(dateString(start));
    await teacher.locator('input[type="date"]').nth(1).fill(dateString(end));
    await teacher.getByRole('button', { name: /Thêm buổi học/i }).click();
    await teacher.getByRole('button', { name: /Tạo lớp học/i }).click();
    await expect(dialog).toBeHidden();
    await teacher.getByPlaceholder(/Tìm theo tên hoặc mã lớp/i).fill(name);
    await teacher.getByRole('link', { name }).first().click();
    await expect(teacher.getByRole('heading', { name }).first()).toBeVisible();
    const classId = new URL(teacher.url()).pathname.match(/\/classes\/([^/]+)/)?.[1];
    expect(classId).toBeTruthy();
    await teacher.getByRole('tab', { name: /Học viên|Students/i }).click();
    await teacher.getByRole('button', { name: /Thêm Học Viên/i }).click();
    await teacher.getByPlaceholder(/student@zhongwenhub/i).fill(testCredentials.student.email);
    await teacher.getByRole('button', { name: /Xác nhận ghi danh/i }).click();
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
