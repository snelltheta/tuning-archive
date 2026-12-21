import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30000,
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4322', launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } },
  webServer: { command: 'node tests/serve.mjs 4322', url: 'http://localhost:4322/', reuseExistingServer: !process.env.CI, timeout: 60000 },
});
