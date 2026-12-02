import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against the exported web build (npm run export:web:e2e), served with the
 * cross-origin headers expo-sqlite needs. They use development auth (OTP 123456) and sample data,
 * so they need no backend. Native flows for Android are in maestro/.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:8099',
    ...devices['Pixel 5'],
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: {
    command: 'node scripts/serve-web.js dist 8099',
    port: 8099,
    reuseExistingServer: !process.env.CI,
  },
});
