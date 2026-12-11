import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: 'auth-ui-compatibility.spec.ts',
  timeout: 30000,
  expect: { timeout: 7000 },
  fullyParallel: false,
  reporter: 'list',
  use: {
    baseURL: process.env.AUTH_UI_BASE_URL || 'http://127.0.0.1:5184/ZhongWenHub/',
    screenshot: 'only-on-failure',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : undefined,
  },
  projects: [
    { name: 'desktop-chromium', use: { browserName: 'chromium', viewport: { width: 1440, height: 960 } } },
    { name: 'mobile-chromium-390', use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true } },
  ],
  webServer: process.env.AUTH_UI_BASE_URL
    ? undefined
    : {
        command: 'bunx vite --host 127.0.0.1 --port 5184 --strictPort',
        url: 'http://127.0.0.1:5184/ZhongWenHub/',
        reuseExistingServer: !process.env.CI,
        timeout: 60000,
      },
});
