import { defineConfig, devices } from '@playwright/test';

/**
 * E2E_BASE_URL: test a server that already runs, for example the dev server (npm run e2e:dev).
 * Without it, Playwright builds the site and serves the production files.
 */
const external = process.env.E2E_BASE_URL;
const port = 4848;

// The 3D bench needs WebGL 2. These flags give it a software renderer, which works without a graphics card.
const launchOptions = { args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 3,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: {
    baseURL: external ?? `http://localhost:${port}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions,
  },
  projects: [
    { name: 'desktop', testIgnore: /mobile[^/]*\.spec\.ts$/, use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', testMatch: /mobile[^/]*\.spec\.ts$/, use: { ...devices['iPhone 13'], browserName: 'chromium' } },
  ],
  webServer: external ? undefined : {
    // --ignore-lock: without it, astro stops at once when another preview of this folder runs, or goes to the background.
    command: `npm run build && npx astro preview --port ${port} --ignore-lock`,
    url: `http://localhost:${port}`,
    reuseExistingServer: true,
    timeout: 240_000,
  },
});
