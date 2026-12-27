import { defineConfig, devices } from '@playwright/test';

/** Uses the installed Chrome. Set PW_CHANNEL=msedge, or empty for Playwright's own Chromium. */
const channel = process.env.PW_CHANNEL ?? 'chrome';
const chrome = channel ? { channel } : {};

/** Set PW_PORT when something else already uses port 3000. */
const port = process.env.PW_PORT ?? '3000';

/**
 * Firefox and WebKit run the tests of what browsers do differently. They have to be
 * installed first, so they join only when asked: PW_ENGINES=1 playwright install firefox webkit
 */
const engines = process.env.PW_ENGINES
  ? [
      {
        name: 'firefox',
        use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } },
        testMatch: /browsers\.spec/,
      },
      {
        name: 'webkit',
        use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } },
        testMatch: /browsers\.spec/,
      },
      {
        name: 'webkit-phone',
        use: devices['iPhone 14'],
        testMatch: /browsers-mobile\.spec/,
      },
    ]
  : [];

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: process.env.CI ? 2 : 3,
  timeout: 60_000,
  // A test that passes only the second time is reported as flaky, not as passed.
  retries: process.env.CI ? 1 : 0,
  /** Pages are slower when several browsers share a CPU. */
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['github'], ['list']] : [['list']],
  use: {
    // Some browsers refuse service workers, so nothing may depend on one.
    serviceWorkers: 'block',
    baseURL: `http://localhost:${port}`,
    // Recording every run makes the browsers slow enough to fail on their own.
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], ...chrome, viewport: { width: 1440, height: 900 } },
      testIgnore: /mobile/,
    },
    { name: 'mobile', use: { ...devices['Pixel 7'], ...chrome }, testMatch: /mobile/ },
    ...engines,
  ],
  webServer: {
    command: `corepack pnpm start -p ${port}`,
    url: `http://localhost:${port}/en/login`,
    reuseExistingServer: true,
  },
});
