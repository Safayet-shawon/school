import { defineConfig, devices } from '@playwright/test';

/** Uses the installed Chrome. Set PW_CHANNEL=msedge, or empty for Playwright's own Chromium. */
const channel = process.env.PW_CHANNEL ?? 'chrome';
const chrome = channel ? { channel } : {};

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 4,
  /** Pages are slower when four browsers share a CPU. */
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    // Some browsers refuse service workers, so nothing may depend on one.
    serviceWorkers: 'block',
    baseURL: 'http://localhost:3000',
    trace: 'retain-on-failure',
    ...chrome,
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], ...chrome, viewport: { width: 1440, height: 900 } },
      testIgnore: /mobile/,
    },
    { name: 'mobile', use: { ...devices['Pixel 7'], ...chrome }, testMatch: /mobile/ },
  ],
  webServer: {
    command: 'corepack pnpm start',
    url: 'http://localhost:3000/en/login',
    reuseExistingServer: true,
  },
});
