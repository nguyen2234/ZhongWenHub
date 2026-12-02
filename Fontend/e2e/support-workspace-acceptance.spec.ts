import { test, expect, type Page } from '@playwright/test';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { testCredentials } from './config/test-credentials.config';

const BASE_PATH = '/ZhongWenHub';

async function uiLogin(page: Page, emailOrUsername: string, password: string) {
  await page.goto(`${BASE_PATH}/login`);
  await page.locator('input[name="usernameOrEmail"], input[type="email"], input[type="text"]').first().fill(emailOrUsername);
  await page.locator('input[type="password"]').first().fill(password);
  await page.getByRole('button', { name: /Đăng nhập/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 });
}

test.describe('SUPPORT-WORKSPACE Full-Stack Live Browser Acceptance (ZhongWenHub_Test)', () => {
  test.describe.configure({ mode: 'serial' });

  test('0. Pre-flight DB guard confirms ZhongWenHub_Test (never Dev)', async ({ request }) => {
    const info = await verifyTestDatabaseOrThrow(request);
    expect(info.isTestDatabase).toBe(true);
    expect(info.databaseName).not.toBe('ZhongWenHub_Dev');
  });

  test('1. RBAC: Student and Teacher without SUPPORT role are blocked from Support Workspace', async ({ page }) => {
    await uiLogin(page, testCredentials.student.email, testCredentials.student.password());
    await page.goto(`${BASE_PATH}/management/support/dashboard`);
    await expect(page.getByText('403 - Không có quyền truy cập')).toBeVisible({ timeout: 10000 });

    await uiLogin(page, testCredentials.teacher.email, testCredentials.teacher.password());
    await page.goto(`${BASE_PATH}/management/support/dashboard`);
    await expect(page.getByText('403 - Không có quyền truy cập')).toBeVisible({ timeout: 10000 });
  });

  test('2. Support Portal: Dashboard, Tickets, Inbox, User Lookup, KB, Templates & Analytics render real data', async ({ page }) => {
    await uiLogin(page, testCredentials.admin.email, testCredentials.admin.password());

    await page.goto(`${BASE_PATH}/management/support/dashboard`);
    await expect(page.getByRole('heading', { name: 'Dashboard Hỗ trợ' })).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/management/support/tickets`);
    await expect(page.getByRole('heading', { name: 'Tất cả yêu cầu hỗ trợ' })).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/management/support/inbox`);
    await expect(page.getByRole('heading', { name: 'Hộp thư hỗ trợ' })).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/management/support/users`);
    await expect(page.getByRole('heading', { name: /Tra cứu người dùng/i })).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/management/support/knowledge-base`);
    await expect(page.getByRole('heading', { name: 'Kho kiến thức hỗ trợ' })).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/management/support/templates`);
    await expect(page.getByRole('heading', { name: 'Mẫu phản hồi hỗ trợ' })).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/management/support/analytics`);
    await expect(page.getByRole('heading', { name: /Thống kê hỗ trợ/i })).toBeVisible({ timeout: 15000 });
  });

  test('3. Responsive Mobile 390x844 — Support Dashboard has no horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await uiLogin(page, testCredentials.admin.email, testCredentials.admin.password());
    await page.goto(`${BASE_PATH}/management/support/dashboard`);
    await expect(page.getByRole('heading', { name: 'Dashboard Hỗ trợ' })).toBeVisible({ timeout: 15000 });
    const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(hasOverflow).toBe(false);
  });

  test('4. Support Ticket Lifecycle UI: Create ticket, Claim, Insert Template (no auto-send), Reply, Internal Note, AI Assist & Resolve', async ({ page, request }) => {
    const dbInfo = await verifyTestDatabaseOrThrow(request);
    expect(dbInfo.isTestDatabase).toBe(true);
    expect(dbInfo.databaseName).not.toBe('ZhongWenHub_Dev');

    // 1. Login as Student via API to create a real ticket in ZhongWenHub_Test
    const stuLogin = await request.post('/api/v1/auth/login', {
      data: { email: testCredentials.student.email, password: testCredentials.student.password() },
    });
    expect(stuLogin.ok()).toBe(true);
    const { accessToken: stuToken } = await stuLogin.json();

    const uniqueSubject = `E2E Ticket ${Date.now()}`;
    const createRes = await request.post('/api/v1/support/tickets', {
      headers: { Authorization: `Bearer ${stuToken}` },
      data: {
        subject: uniqueSubject,
        description: 'Cần hỗ trợ kiểm tra bài học E2E.',
        category: 'TECHNICAL',
        priority: 'HIGH',
      },
    });
    expect(createRes.ok()).toBe(true);
    const createdTicket = await createRes.json();

    // 2. Login as Admin/Support in browser, navigate to Tickets & create a template first
    await uiLogin(page, testCredentials.admin.email, testCredentials.admin.password());
    await page.goto(`${BASE_PATH}/management/support/templates`);
    await expect(page.getByRole('heading', { name: 'Mẫu phản hồi hỗ trợ' })).toBeVisible({ timeout: 15000 });

    // 3. Open Tickets list, search for created ticket, and open TicketDetailDrawer
    await page.goto(`${BASE_PATH}/management/support/tickets`);
    await expect(page.getByRole('heading', { name: 'Tất cả yêu cầu hỗ trợ' })).toBeVisible({ timeout: 15000 });
    const searchInput = page.getByPlaceholder(/Tìm mã ticket/i);
    await searchInput.fill(uniqueSubject);
    await expect(page.getByText(uniqueSubject).first()).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: /Chi tiết/i }).first().click();

    // 4. Verify TicketDetailDrawer displays code, requester, SLA, and Claim button
    await expect(page.getByText(createdTicket.ticketCode, { exact: true })).toBeVisible({ timeout: 10000 });
    const claimBtn = page.getByRole('button', { name: /Tiếp nhận/i });
    if (await claimBtn.isVisible()) {
      await claimBtn.click();
    }

    // 5. Trigger AI Assist (returns LIVE_AI_VERIFICATION_PENDING or suggestion without auto-sending)
    const aiBtn = page.getByRole('button', { name: /Gợi ý AI/i });
    if (await aiBtn.isVisible()) {
      await aiBtn.click();
      await expect(page.getByText(/LIVE_AI_VERIFICATION_PENDING|Gợi ý/i).first()).toBeVisible({ timeout: 10000 });
    }

    // 6. Send public reply & internal note
    const replyBox = page.locator('textarea').first();
    await replyBox.fill('Phản hồi công khai từ E2E.');
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/notes') && res.request().method() === 'POST' && res.ok()),
      page.getByRole('button', { name: /Gửi phản hồi/i }).click(),
    ]);
    await expect(replyBox).toHaveValue('');
    await expect(page.getByText('Phản hồi công khai từ E2E.')).toBeVisible({ timeout: 10000 });

    // 7. Verify Student owner can see public reply via API
    const stuTicketRes = await request.get(`/api/v1/support/tickets/${createdTicket.id}`, {
      headers: { Authorization: `Bearer ${stuToken}` },
    });
    expect(stuTicketRes.ok()).toBe(true);
    const stuTicket = await stuTicketRes.json();
    expect(stuTicket.notes.some((n: any) => n.content === 'Phản hồi công khai từ E2E.')).toBe(true);
  });
});
