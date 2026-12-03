import { expect, test, type Page, type Route } from '@playwright/test';

const roles = [
  { role: 'ADMIN', path: '/management/admin/dashboard' },
  { role: 'CONTENT_MANAGER', path: '/management/content-manager/dashboard' },
  { role: 'TEACHER', path: '/management/teacher/dashboard' },
  { role: 'STUDENT', path: '/dashboard' },
] as const;

type FixtureRole = typeof roles[number]['role'];
type LoginReply = { status?: number; body?: unknown; role?: FixtureRole };

function userFor(role: FixtureRole) {
  return { id: `fixture-${role.toLowerCase()}`, username: `fixture_${role.toLowerCase()}`, email: `${role.toLowerCase()}@example.test`, displayName: `Người dùng ${role}`, roles: [role], createdAt: '2026-01-01T00:00:00Z' };
}

async function installApiFixtures(page: Page, getLoginReply: (body: Record<string, unknown>) => LoginReply = () => ({ role: 'STUDENT' })) {
  const calls: Array<{ method: string; path: string; body?: Record<string, unknown> }> = [];
  let refreshUser: ReturnType<typeof userFor> | null = null;
  await page.route('**/api/v1/**', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    let body: Record<string, unknown> | undefined;
    try {
      const parsed = request.postDataJSON?.();
      if (parsed && typeof parsed === 'object') body = parsed as Record<string, unknown>;
    } catch {
      body = undefined;
    }
    calls.push({ method: request.method(), path, body });
    const json = (payload: unknown, status = 200, headers: Record<string, string> = {}) => route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(payload) });

    if (path.endsWith('/auth/refresh')) {
      if (!refreshUser) return json({ title: 'Unauthenticated', detail: 'No session' }, 401);
      return json({ accessToken: 'fixture-access-token-refreshed', expiresIn: 900, tokenType: 'Bearer', user: refreshUser }, 200, { 'set-cookie': 'refreshToken=fixture-refresh-rotated; Path=/api/v1/auth; HttpOnly; SameSite=Lax' });
    }
    if (path.endsWith('/auth/login')) {
      const reply = getLoginReply(body ?? {});
      if (reply.status && reply.status >= 400) return json(reply.body ?? { title: 'Authentication failed', detail: 'Request failed' }, reply.status);
      const user = userFor(reply.role ?? 'STUDENT');
      refreshUser = user;
      return json({ accessToken: 'fixture-access-token', expiresIn: 900, tokenType: 'Bearer', user }, 200, { 'set-cookie': 'refreshToken=fixture-refresh-token; Path=/api/v1/auth; HttpOnly; SameSite=Lax' });
    }
    if (path.endsWith('/auth/register')) {
      const user = userFor('STUDENT');
      refreshUser = user;
      return json({ accessToken: 'fixture-register-token', expiresIn: 900, tokenType: 'Bearer', user }, 201, { 'set-cookie': 'refreshToken=fixture-register-refresh; Path=/api/v1/auth; HttpOnly; SameSite=Lax' });
    }
    if (path.endsWith('/auth/forgot-password')) return json({ success: true, message: 'Nếu email tồn tại, hướng dẫn khôi phục sẽ được gửi.' });
    if (path.endsWith('/auth/reset-password')) return json({ success: true, message: 'Mật khẩu đã được cập nhật.' });
    if (path.endsWith('/auth/change-password')) return json({ message: 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại trên các thiết bị khác.' });
    if (path.endsWith('/auth/logout')) { refreshUser = null; return json({ message: 'Đăng xuất thành công.' }); }
    if (path.endsWith('/auth/me') && refreshUser) return json(refreshUser);
    if (path.includes('notifications') || path.includes('enrolled-classes')) return json([]);
    return json({});
  });
  return calls;
}

async function signInAs(page: Page, role: FixtureRole = 'STUDENT') {
  await page.goto('./login');
  await page.getByLabel('Email hoặc tên đăng nhập').fill(`${role.toLowerCase()}@example.test`);
  await page.locator('#login-password').fill('Password123!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(new RegExp(roles.find((item) => item.role === role)!.path.replaceAll('/', '\\/')));
}

test.describe('AUTH-UI: browser fixture compatibility (not Backend integration)', () => {
  for (const { role, path } of roles) {
    test(`successful ${role} login redirects to the Backend role home`, async ({ page }, testInfo) => {
      const calls = await installApiFixtures(page, () => ({ role }));
      await page.goto('./login');
      await expect(page.getByRole('heading', { name: 'Đăng nhập', exact: true })).toBeVisible();
      await expect(page.getByText('Tiếp tục từ nơi bạn đã dừng lại trong hành trình học tiếng Trung.')).toBeVisible();
      await page.screenshot({ path: `/tmp/auth-login-${testInfo.project.name}.png`, fullPage: true });
      await page.getByLabel('Email hoặc tên đăng nhập').fill(`${role.toLowerCase()}@example.test`);
      await page.locator('#login-password').fill('Password123!');
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await page.waitForURL(new RegExp(path.replaceAll('/', '\\/')));
      const loginCall = calls.find((call) => call.path.endsWith('/auth/login'));
      expect(loginCall?.body).toMatchObject({ usernameOrEmail: `${role.toLowerCase()}@example.test`, password: 'Password123!', rememberMe: false });
      expect(loginCall?.body).not.toHaveProperty('role');
      expect(loginCall?.body).not.toHaveProperty('email');
    });
  }

  test('shows incorrect-password and manually locked account responses without client lockout', async ({ page }) => {
    await installApiFixtures(page, (body) => body.usernameOrEmail === 'locked@example.test'
      ? { status: 403, body: { title: 'Tài khoản bị khóa', detail: 'Tài khoản của bạn đã bị khóa theo quyết định của quản trị viên.' } }
      : { status: 401, body: { title: 'Xác thực thất bại', detail: 'Tài khoản hoặc mật khẩu không chính xác.' } });
    await page.goto('./login');
    await page.getByLabel('Email hoặc tên đăng nhập').fill('wrong@example.test');
    await page.locator('#login-password').fill('WrongPassword1!');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Email hoặc mật khẩu không chính xác');
    await page.getByLabel('Email hoặc tên đăng nhập').fill('locked@example.test');
    await page.locator('#login-password').fill('Password123!');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('đã bị khóa theo quyết định của quản trị viên');
  });

  test('public registration sends no role and returns to the Student dashboard', async ({ page }) => {
    const calls = await installApiFixtures(page);
    await page.goto('./register');
    await page.getByLabel('Họ và tên').fill('Nguyễn An');
    await page.locator('#register-email').fill('an@example.test');
    await page.locator('#register-password').fill('Student123A');
    await page.locator('#register-confirm-password').fill('Student123A');
    await page.getByRole('checkbox').check();
    await page.screenshot({ path: `/tmp/auth-register-${test.info().project.name}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Tạo tài khoản học viên' }).click();
    await page.waitForURL(/\/dashboard$/);
    const request = calls.find((call) => call.path.endsWith('/auth/register'))?.body;
    expect(request).toMatchObject({ fullName: 'Nguyễn An', email: 'an@example.test', password: 'Student123A', confirmPassword: 'Student123A' });
    expect(request).not.toHaveProperty('role');
    expect(request).not.toHaveProperty('username');
  });

  test('forgot and reset password use Backend-supported requests including confirmation', async ({ page }) => {
    const calls = await installApiFixtures(page);
    await page.goto('./forgot-password');
    await page.getByLabel('Email tài khoản').fill('student@example.test');
    await page.getByRole('button', { name: 'Gửi hướng dẫn' }).click();
    await expect(page.getByRole('heading', { name: 'Kiểm tra hộp thư' })).toBeVisible();
    await page.goto('./reset-password?email=student%40example.test&token=reset-fixture-token');
    await page.locator('#reset-new-password').fill('NewPassword123');
    await page.locator('#reset-confirm-password').fill('NewPassword123');
    await page.getByRole('button', { name: 'Đặt lại mật khẩu' }).click();
    await expect(page.getByRole('heading', { name: 'Mật khẩu đã đổi' })).toBeVisible();
    const resetRequest = calls.find((call) => call.path.endsWith('/auth/reset-password'))?.body;
    expect(resetRequest).toMatchObject({ email: 'student@example.test', token: 'reset-fixture-token', newPassword: 'NewPassword123', confirmPassword: 'NewPassword123' });
  });

  test('change password requires a session and uses current/new/confirm contract', async ({ page }) => {
    const calls = await installApiFixtures(page);
    await signInAs(page);
    await page.goto('./change-password');
    await page.locator('#change-current-password').fill('Password123!');
    await page.locator('#change-new-password').fill('NextPassword123');
    await page.locator('#change-confirm-password').fill('NextPassword123');
    await page.getByRole('button', { name: 'Cập nhật mật khẩu' }).click();
    await expect(page.getByRole('heading', { name: 'Mật khẩu đã đổi' })).toBeVisible();
    expect(calls.find((call) => call.path.endsWith('/auth/change-password'))?.body).toEqual({ currentPassword: 'Password123!', newPassword: 'NextPassword123', confirmPassword: 'NextPassword123' });
    await page.getByRole('button', { name: 'Đăng nhập lại' }).click();
    await page.waitForURL(/\/login$/);
    expect(calls.some((call) => call.path.endsWith('/auth/logout'))).toBe(true);
  });

  test('refresh uses HttpOnly cookie and keeps access token out of storage', async ({ page }) => {
    await installApiFixtures(page);
    await signInAs(page);
    const cookie = (await page.context().cookies()).find((item) => item.name === 'refreshToken');
    expect(cookie?.httpOnly).toBe(true);
    expect(await page.evaluate(() => document.cookie)).not.toContain('fixture-refresh-token');
    expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => /token/i.test(key)))).toEqual([]);
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto('./dashboard');
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test('an unauthenticated guest is redirected once to login', async ({ page }) => {
    await installApiFixtures(page);
    await page.goto('./dashboard');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Đăng nhập', exact: true })).toBeVisible();
  });

  test('Student cannot open an Admin management route', async ({ page }) => {
    await installApiFixtures(page, () => ({ role: 'STUDENT' }));
    await signInAs(page);
    await page.goto('./management/admin/dashboard');
    await expect(page.getByRole('alert')).toContainText('403 - Không có quyền truy cập');
  });
});
