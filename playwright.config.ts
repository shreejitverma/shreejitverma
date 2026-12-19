import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { BASE_URL } from './e2e/helpers';

// E2E_BASE_URL points the suite at an already running deployment (for
// example the Worker from `npm run cf:preview`) instead of `next start`.
const externalBaseUrl = process.env.E2E_BASE_URL;

// Ephemeral signing keys and in-memory auth state (app/lib/auth/runtime.ts),
// for the `next start` server and for test code that signs in-process.
// Set here, before Playwright starts the server and its workers, so both inherit it.
process.env.AUTH_EPHEMERAL ??= '1';

// Build-time settings for the server this config builds (e2e/e2e.env): the
// fixture articles and placeholder integration values. Not applied against
// an external deployment, which was built with its own environment.
if (!externalBaseUrl) {
  for (const line of readFileSync(join(__dirname, 'e2e/e2e.env'), 'utf8').split('\n')) {
    const match = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (match) process.env[match[1]] ??= match[2];
  }
}

// giscus.app never resolves, so no spec depends on (or leaks requests to) a
// third-party widget configured with placeholder values; e2e/writing.spec.ts
// stubs it with page.route where it tests the widget.
const launchOptions = { args: ['--host-resolver-rules=MAP giscus.app ~NOTFOUND'] };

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
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions } },
    // Chromium-based mobile profile so CI only needs the chromium browser.
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions } },
  ],
  webServer: externalBaseUrl ? undefined : {
    command: 'npm run build && npm run start',
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
