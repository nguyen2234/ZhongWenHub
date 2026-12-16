import { expect, test, type Page } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { apiUrl } from './helpers/api-url';
import { authHeaders, createDraftClass, fixtureToken } from './helpers/unified-class-fixture';

const base = '/ZhongWenHub';

export async function login(page: Page, credential: { email: string; password: () => string }, landing: RegExp) {
  await page.goto(base + '/login');
  await page.getByPlaceholder('Email hoặc tên đăng nhập').fill(credential.email);
  await page.locator('input[type="password"]').fill(credential.password());
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(landing);
}

test('Review classes and pay with one action', async ({ browser, request }, testInfo) => {
  test.setTimeout(90_000);
  await verifyTestDatabaseOrThrow(request);
  const teacherToken = await fixtureToken(request, testCredentials.teacher);
  const studentToken = await fixtureToken(request, testCredentials.student);
  const walletResponse = await request.get(apiUrl('/wallet/me'), { headers: authHeaders(studentToken) });
  expect(walletResponse.ok()).toBe(true);
  const { balanceVnd } = await walletResponse.json() as { balanceVnd: number };
  const title = 'QA lớp thanh toán ' + Date.now();
  const rejectedTitle = 'QA lớp từ chối ' + Date.now();
  const { packageId } = await createDraftClass(request, teacherToken, title, balanceVnd + 1000);
  const rejected = await createDraftClass(request, teacherToken, rejectedTitle);
  for (const id of [packageId, rejected.packageId]) {
    const submitted = await request.post(apiUrl('/teacher/packages/' + id + '/submit-approval'), { headers: authHeaders(teacherToken) });
    expect(submitted.ok()).toBe(true);
  }

  const reviewerContext = await browser.newContext();
  const studentContext = await browser.newContext();
  try {
    const reviewer = await reviewerContext.newPage();
    await reviewer.setViewportSize({ width: 1440, height: 900 });
    await login(reviewer, testCredentials.contentManager, /\/management\/content-manager\/dashboard/);
    await reviewer.goto(base + '/management/content-manager/courses');
    await expect(reviewer.getByRole('heading', { name: 'Duyệt lớp học' })).toBeVisible();
    const navigation = reviewer.getByRole('navigation', { name: 'Admin Navigation' });
    const links = await navigation.getByRole('link').allTextContents();
    const overview = links.findIndex(text => text.trim() === 'Tổng quan');
    expect(overview).toBeGreaterThanOrEqual(0);
    expect(links[overview + 1]).toContain('Duyệt lớp học');
    await reviewer.getByRole('searchbox', { name: 'Tìm lớp hoặc giáo viên' }).fill(title);
    const row = reviewer.getByRole('row').filter({ hasText: title });
    await expect(row).toHaveCount(1);
    await reviewer.screenshot({ path: testInfo.outputPath('review-desktop.png') });
    await row.getByRole('button', { name: 'Phê duyệt' }).click();
    await expect(reviewer.getByRole('status')).toContainText('Đã phê duyệt');
    await reviewer.getByRole('searchbox', { name: 'Tìm lớp hoặc giáo viên' }).fill(rejectedTitle);
    await reviewer.getByRole('row').filter({ hasText: rejectedTitle }).getByRole('button', { name: 'Từ chối' }).click();
    await reviewer.getByLabel('Lý do từ chối lớp ' + rejectedTitle).fill('Cần bổ sung nội dung.');
    await reviewer.getByRole('button', { name: 'Xác nhận từ chối' }).click();
    await expect(reviewer.getByRole('status')).toContainText('Đã từ chối');
    await reviewer.setViewportSize({ width: 390, height: 844 });
    await expect(reviewer.getByText(rejectedTitle).first()).toBeVisible();
    expect(await reviewer.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await reviewer.screenshot({ path: testInfo.outputPath('review-mobile.png') });

    const student = await studentContext.newPage();
    await student.route('https://img.vietqr.io/**', route => route.abort());
    await login(student, testCredentials.student, /\/dashboard/);
    await student.goto(base + '/classes');
    const card = student.getByRole('article').filter({ hasText: title });
    await expect(card.getByRole('button', { name: 'Xem chương trình' })).toHaveCount(0);
    await card.getByRole('button', { name: /Tìm hiểu & đăng ký/i }).click();
    const details = student.getByRole('dialog', { name: title });
    await expect(details.getByText(/Số dư ví:/)).toBeVisible();
    await details.getByRole('button', { name: 'Thanh toán', exact: true }).click();
    const topup = student.getByRole('dialog', { name: 'Nạp tiền vào ví' });
    await expect(topup).toBeVisible();
    await topup.getByLabel('Số tiền nạp (VND)').fill('2000');
    const payment = student.waitForResponse(r => r.url().includes('/payments/vietqr/orders') && r.request().method() === 'POST');
    await topup.getByRole('button', { name: 'Tạo mã QR' }).click();
    const response = await payment;
    expect(response.ok()).toBe(true);
    expect(response.request().postDataJSON()).toMatchObject({ targetType: 'WALLET_TOPUP', amountVnd: 2000, paymentMethod: 'QR' });
    await expect(student.getByRole('heading', { name: 'Thông tin chuyển khoản' })).toBeVisible();
    await student.getByRole('dialog', { name: 'Nạp tiền vào ví' }).getByRole('button', { name: 'Đóng' }).click();

    const claims = JSON.parse(Buffer.from(studentToken.split('.')[1], 'base64url').toString()) as Record<string, string>;
    const userId = claims.sub || claims.nameid || claims['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'];
    expect(userId).toBeTruthy();
    const adminToken = await fixtureToken(request, testCredentials.admin);
    const adjusted = await request.post(apiUrl('/admin/wallet/adjust'), {
      headers: authHeaders(adminToken), data: { userId, amountVnd: 5000, reason: 'Synthetic isolated UI test' },
    });
    expect(adjusted.ok(), 'synthetic wallet adjustment').toBe(true);
    await details.getByRole('button', { name: 'Thanh toán', exact: true }).click();
    const confirm = student.getByRole('dialog', { name: 'Xác nhận thanh toán' });
    await expect(confirm).toBeVisible();
    const purchase = student.waitForResponse(r => r.url().includes('/payments/vietqr/orders') && r.request().method() === 'POST');
    await confirm.getByRole('button', { name: 'Xác nhận thanh toán' }).click();
    const paid = await purchase;
    expect(paid.ok()).toBe(true);
    expect(paid.request().postDataJSON()).toMatchObject({ targetId: packageId, paymentMethod: 'WALLET' });
    await expect(details.getByRole('status')).toContainText('Thanh toán thành công');
  } finally {
    await Promise.all([reviewerContext.close(), studentContext.close()]);
  }
});
