import { defineConfig, devices } from '@playwright/test';

// E2E_BASE_URL points the suite at an already running deployment (for
// example the Worker from `npm run cf:preview`) instead of `next start`.
const externalBaseUrl = process.env.E2E_BASE_URL;

// Ephemeral signing keys and in-memory auth state (app/lib/auth/runtime.ts),
// for the `next start` server and for test code that signs in-process.
// Set here, before Playwright starts the server and its workers, so both inherit it.
process.env.AUTH_EPHEMERAL ??= '1';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: externalBaseUrl ?? 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    // Chromium-based mobile profile so CI only needs the chromium browser.
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: externalBaseUrl ? undefined : {
    command: 'npm run build && npm run start',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
