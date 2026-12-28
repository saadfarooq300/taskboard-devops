import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:8080',
    channel: process.env.PW_CHANNEL,
    screenshot: 'on',
    trace: 'retain-on-failure',
  },
});
