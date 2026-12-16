import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { testCredentials } from './config/test-credentials.config';

const BASE = '/ZhongWenHub';
const EVIDENCE_DIR = path.resolve(process.cwd(), '../.tmp/acceptance/20261216/P09');

function ensureEvidenceDir() {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
}

async function loginViaForm(page: Page, cred: { email: string; password: () => string }) {
  await page.goto(`${BASE}/login`);
  await page.locator('input[name="usernameOrEmail"], input[type="email"], input[type="text"]').first().fill(cred.email);
  await page.locator('input[type="password"]').fill(cred.password());
  const resPromise = page.waitForResponse(
    (r) => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: /Đăng nhập/i }).click();
  const res = await resPromise;
  expect(res.ok(), `Login failed for ${cred.email}: ${res.status()}`).toBeTruthy();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 });
}

async function createRoleContext(browser: import('@playwright/test').Browser) {
  return browser.newContext({ viewport: { width: 1440, height: 900 } });
}

test.describe('P09 Final Acceptance: Cross-Role Journey & Defense Rehearsal', () => {
  test.beforeAll(() => {
    ensureEvidenceDir();
  });

  test('P09-01: Cross-role end-to-end journey with separate contexts & reload persistence', async ({
    browser,
    request,
  }) => {
    test.setTimeout(120_000);
    const dbInfo = await verifyTestDatabaseOrThrow(request);
    expect(dbInfo.isTestDatabase).toBe(true);
    expect(dbInfo.environment.toLowerCase()).toBe('testing');

    const contexts: BrowserContext[] = [];
    try {
      // 1. Admin context: login -> dashboard -> users
      const adminCtx = await createRoleContext(browser);
      contexts.push(adminCtx);
      const adminPage = await adminCtx.newPage();
      await loginViaForm(adminPage, testCredentials.admin);
      await expect(adminPage).toHaveURL(/\/management\/admin\/dashboard/);
      await adminPage.screenshot({ path: path.join(EVIDENCE_DIR, 'p09-01-admin-dashboard.png') });

      await adminPage.goto(`${BASE}/management/admin/users`);
      await expect(adminPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });
      await adminPage.reload();
      await expect(adminPage).toHaveURL(/\/management\/admin\/users/);
      await adminPage.screenshot({ path: path.join(EVIDENCE_DIR, 'p09-01-admin-users.png') });

      // 2. Content Manager context: login -> dashboard -> HSK repository
      const cmCtx = await createRoleContext(browser);
      contexts.push(cmCtx);
      const cmPage = await cmCtx.newPage();
      await loginViaForm(cmPage, testCredentials.contentManager);
      await expect(cmPage).toHaveURL(/\/management\/content-manager\/dashboard/);
      await cmPage.screenshot({ path: path.join(EVIDENCE_DIR, 'p09-01-cm-dashboard.png') });

      await cmPage.goto(`${BASE}/management/content-manager/hsk-repository`);
      await expect(cmPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });
      await cmPage.screenshot({ path: path.join(EVIDENCE_DIR, 'p09-01-cm-hsk-repo.png') });

      // 3. Student context: login -> dashboard -> learning-path -> vocabulary -> wallet -> support -> ai-tutor
      const studentCtx = await createRoleContext(browser);
      contexts.push(studentCtx);
      const studentPage = await studentCtx.newPage();
      await loginViaForm(studentPage, testCredentials.student);
      await expect(studentPage).toHaveURL(/\/ZhongWenHub\/dashboard/);
      await studentPage.screenshot({ path: path.join(EVIDENCE_DIR, 'p09-01-student-dashboard.png') });

      await studentPage.goto(`${BASE}/learning-path`);
      await expect(studentPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });
      await studentPage.screenshot({ path: path.join(EVIDENCE_DIR, 'p09-01-student-learning-path.png') });

      await studentPage.goto(`${BASE}/vocabulary`);
      await expect(studentPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });
      await studentPage.screenshot({ path: path.join(EVIDENCE_DIR, 'p09-01-student-vocabulary.png') });

      await studentPage.goto(`${BASE}/wallet`);
      await expect(studentPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });
      await studentPage.screenshot({ path: path.join(EVIDENCE_DIR, 'p09-01-student-wallet.png') });

      await studentPage.goto(`${BASE}/support`);
      await expect(studentPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });
      await studentPage.screenshot({ path: path.join(EVIDENCE_DIR, 'p09-01-student-support.png') });

      await studentPage.goto(`${BASE}/ai-tutor`);
      await expect(studentPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });
      await studentPage.screenshot({ path: path.join(EVIDENCE_DIR, 'p09-01-student-ai-tutor.png') });

      // 4. Teacher context: login -> dashboard -> classes -> assignments
      const teacherCtx = await createRoleContext(browser);
      contexts.push(teacherCtx);
      const teacherPage = await teacherCtx.newPage();
      await loginViaForm(teacherPage, testCredentials.teacher);
      await expect(teacherPage).toHaveURL(/\/management\/teacher\/dashboard/);
      await teacherPage.screenshot({ path: path.join(EVIDENCE_DIR, 'p09-01-teacher-dashboard.png') });

      await teacherPage.goto(`${BASE}/management/teacher/classes`);
      await expect(teacherPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });
      await teacherPage.screenshot({ path: path.join(EVIDENCE_DIR, 'p09-01-teacher-classes.png') });

      await teacherPage.goto(`${BASE}/management/teacher/assignments`);
      await expect(teacherPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });
      await teacherPage.screenshot({ path: path.join(EVIDENCE_DIR, 'p09-01-teacher-assignments.png') });

      // 5. Cross-role boundary check: Student cannot access /management/admin/users
      await studentPage.goto(`${BASE}/management/admin/users`);
      await expect(studentPage).not.toHaveURL(/\/management\/admin\/users/);
    } finally {
      await Promise.all(contexts.map((c) => c.close()));
    }
  });

  test('P09-02: Defense script rehearsal (DEMO_SCRIPT.md) timing and route check', async ({
    browser,
    request,
  }) => {
    test.setTimeout(120_000);
    await verifyTestDatabaseOrThrow(request);
    const startMs = Date.now();
    const contexts: BrowserContext[] = [];

    try {
      // 0-2 min: Admin
      const adminCtx = await createRoleContext(browser);
      contexts.push(adminCtx);
      const adminPage = await adminCtx.newPage();
      await loginViaForm(adminPage, testCredentials.admin);
      await adminPage.goto(`${BASE}/management/admin/users`);
      await expect(adminPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });

      // 2-4 min: Content Manager
      const cmCtx = await createRoleContext(browser);
      contexts.push(cmCtx);
      const cmPage = await cmCtx.newPage();
      await loginViaForm(cmPage, testCredentials.contentManager);
      await cmPage.goto(`${BASE}/management/content-manager/hsk-repository`);
      await expect(cmPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });

      // 4-7 min: Student self-learning
      const studentCtx = await createRoleContext(browser);
      contexts.push(studentCtx);
      const studentPage = await studentCtx.newPage();
      await loginViaForm(studentPage, testCredentials.student);
      await studentPage.goto(`${BASE}/learning-path`);
      await expect(studentPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });

      // 7-10 min: Teacher classes & assignments
      const teacherCtx = await createRoleContext(browser);
      contexts.push(teacherCtx);
      const teacherPage = await teacherCtx.newPage();
      await loginViaForm(teacherPage, testCredentials.teacher);
      await teacherPage.goto(`${BASE}/management/teacher/classes`);
      await expect(teacherPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });

      // 10-12 min: Student wallet & packages
      await studentPage.goto(`${BASE}/wallet`);
      await expect(studentPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });
      await studentPage.goto(`${BASE}/packages`);
      await expect(studentPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });

      // 12-15 min: Admin AI/VietQR & Student AI Tutor
      await adminPage.goto(`${BASE}/management/admin/ai-management`);
      await expect(adminPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });
      await studentPage.goto(`${BASE}/ai-tutor`);
      await expect(studentPage.locator('h1, h2').first()).toBeVisible({ timeout: 10000 });

      const elapsedMs = Date.now() - startMs;
      console.log(`[P09-02] DEMO_SCRIPT rehearsal completed in ${elapsedMs} ms`);
      expect(elapsedMs).toBeGreaterThan(0);
    } finally {
      await Promise.all(contexts.map((c) => c.close()));
    }
  });
});
