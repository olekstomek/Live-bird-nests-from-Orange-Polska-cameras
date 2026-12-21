// Browser tests of both versions of the page (index.html and single-file/index.html). See tests/page.spec.mjs.
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    locale: 'en-GB',
    viewport: { width: 1600, height: 1000 },
    trace: 'off',
  },
  projects: [{
    name: 'chromium',
    // PW_CHROMIUM: path to an already installed Chromium (optional; CI installs Playwright's own)
    use: { ...devices['Desktop Chrome'], launchOptions: { executablePath: process.env.PW_CHROMIUM || undefined } },
  }],
  webServer: {
    command: `node tools/serve.mjs ${PORT}`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
  },
});
