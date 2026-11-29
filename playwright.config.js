import { defineConfig } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 4173;
// Test output never lands in the repository: PW_OUT (absolute path) or the system temp dir.
const OUT = process.env.PW_OUT || join(tmpdir(), 'prepper-test-results');

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.js',
  outputDir: OUT,
  fullyParallel: true,
  workers: process.env.PW_WORKERS ? Number(process.env.PW_WORKERS) : 4,
  retries: 0,
  timeout: 45000,
  expect: { timeout: 8000 },
  reporter: 'list',
  forbidOnly: !!process.env.CI,
  webServer: {
    command: 'node tests/helpers/server.js',
    url: `http://localhost:${PORT}/index.html`,
    reuseExistingServer: !process.env.CI,
    env: { PORT: String(PORT) },
    stdout: 'ignore',
  },
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'en-US',
    timezoneId: 'Europe/Berlin',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    trace: 'off',
    screenshot: 'off',
    video: 'off',
    acceptDownloads: true,
  },
  projects: [
    { name: 'chromium-desktop', use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } } },
    { name: 'ipad-landscape', use: { browserName: 'chromium', viewport: { width: 1180, height: 820 }, hasTouch: true } },
    { name: 'ipad-portrait', use: { browserName: 'chromium', viewport: { width: 820, height: 1180 }, hasTouch: true } },
    { name: 'phone', use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
});
