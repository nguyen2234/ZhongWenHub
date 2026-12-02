import { defineConfig } from '@playwright/test';

/** S13 browser checks use API fixtures; they are not live Backend integration tests. */
export default defineConfig({
  testDir: './e2e',
  testMatch: 's13-student-packages.spec.ts',
  timeout: 30000,
  expect: { timeout: 7000 },
  fullyParallel: false,
  reporter: 'list',
  use: {
    baseURL: process.env.S13_BASE_URL || 'http://127.0.0.1:5179',
    screenshot: 'only-on-failure',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : undefined,
  },
  projects: [
    { name: 'desktop-chromium', use: { browserName: 'chromium', viewport: { width: 1440, height: 960 } } },
    { name: 'mobile-chromium-390', use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true } },
  ],
});
