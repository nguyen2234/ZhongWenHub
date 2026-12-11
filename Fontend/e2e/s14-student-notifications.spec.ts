import { expect, test, type Page, type Route } from '@playwright/test';

const one = '00000000-0000-0000-0000-000000000001';
const two = '00000000-0000-0000-0000-000000000002';
const notifications = [
  { id: one, title: 'Bài tập mới được giao', message: 'Giảng viên vừa giao bài tập Ôn tập câu chữ 把.', type: 'INFO', linkUrl: '/homework', isRead: false, readAt: null, createdAt: '2026-12-01T08:00:00Z' },
  { id: two, title: 'Đăng ký lớp học đã xác nhận', message: 'Yêu cầu vào lớp HSK 2 đã được xác nhận.', type: 'SUCCESS', linkUrl: '/classes/00000000-0000-0000-0000-000000000701', isRead: false, readAt: null, createdAt: '2026-11-30T14:30:00Z' },
  { id: '00000000-0000-0000-0000-000000000003', title: 'Thông tin hệ thống', message: 'Cập nhật lịch học trong tuần.', type: 'SYSTEM', linkUrl: 'https://external.example', isRead: true, readAt: '2026-11-29T09:00:00Z', createdAt: '2026-11-29T08:55:00Z' },
];

async function installNotificationFixtures(page: Page) {
  const calls: string[] = [];
  await page.route('**/api/v1/**', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    calls.push(`${request.method()} ${path}${url.search}`);
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path.endsWith('/auth/refresh')) return json({ accessToken: 'fixture-student-token', expiresIn: 900, user: { id: '00000000-0000-0000-0000-000000000601', email: 'student@example.test', displayName: 'Học viên', roles: ['STUDENT'] } });
    if (request.method() === 'GET' && path.endsWith('/notifications')) {
      const unreadOnly = url.searchParams.get('unreadOnly') === 'true';
      const items = unreadOnly ? notifications.filter((item) => !item.isRead) : notifications;
      return json({ items, unreadCount: 2 });
    }
    if (request.method() === 'POST' && path.endsWith('/read-all')) return json({ markedCount: 2 });
    if (request.method() === 'POST' && path.endsWith('/read')) return route.fulfill({ status: 204 });
    return json({});
  });
  return calls;
}

test('notification center maps API feed, unread filtering and safe student links', async ({ page }) => {
  const calls = await installNotificationFixtures(page);
  await page.goto('/ZhongWenHub/notifications');
  await expect(page.getByRole('heading', { name: 'Thông báo', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bài tập mới được giao' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Đăng ký lớp học đã xác nhận' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mở nội dung' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mở nội dung' })).toHaveCount(2);
  await page.getByRole('tab', { name: /Chưa đọc/ }).click();
  await expect(page.getByRole('heading', { name: 'Thông tin hệ thống' })).toHaveCount(0);
  expect(calls.some((call) => call.includes('unreadOnly=true'))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `/tmp/s14-notifications-${test.info().project.name}.png`, fullPage: true });
});

test('read actions persist through API and mark-all updates the displayed count', async ({ page }) => {
  const calls = await installNotificationFixtures(page);
  await page.goto('/ZhongWenHub/notifications');
  await page.getByRole('button', { name: 'Mở nội dung' }).nth(1).click();
  await expect(page).toHaveURL(/\/ZhongWenHub\/classes\/00000000-0000-0000-0000-000000000701$/);
  expect(calls.some((call) => call.includes(`/notifications/${two}/read`))).toBe(true);

  await page.goto('/ZhongWenHub/notifications');
  await page.getByRole('button', { name: 'Đọc tất cả' }).click();
  await expect(page.locator('.notifications-unread-total strong')).toHaveText('0');
  expect(calls.some((call) => call.includes('/notifications/read-all'))).toBe(true);
});

test('notification API errors have a retry state instead of an empty-feed state', async ({ page }) => {
  await installNotificationFixtures(page);
  await page.route('**/api/v1/notifications?*', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Notification service unavailable' }) }));
  await page.goto('/ZhongWenHub/notifications');
  await expect(page.getByRole('heading', { name: 'Không thể tải thông báo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Chưa có thông báo' })).toHaveCount(0);
});
