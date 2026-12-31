import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './dev-e2e',
  outputDir: './test-results/dev',
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 30_000,
  updateSnapshots: 'none',
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    ...devices['Desktop Chrome'],
    timezoneId: 'Europe/Moscow',
    navigationTimeout: 15_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
})
