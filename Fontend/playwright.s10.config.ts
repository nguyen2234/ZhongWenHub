import { defineConfig } from '@playwright/test';

/** Student classroom browser checks use mocked API fixtures, not live backend/database data. */
export default defineConfig({
  testDir: './e2e',
  testMatch: 's10-student-classroom.spec.ts',
  timeout: 30000,
  expect: { timeout: 7000 },
  fullyParallel: false,
  reporter: 'list',
  use: {
    baseURL: process.env.S10_BASE_URL || 'http://127.0.0.1:5174',
    screenshot: 'only-on-failure',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : undefined,
  },
  projects: [
    { name: 'desktop-chromium', use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } },
    { name: 'mobile-chromium', use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true } },
  ],
});
