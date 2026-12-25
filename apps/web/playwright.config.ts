import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: 'native-mobile.spec.ts',
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'] },
      testIgnore: ['delivery.spec.ts', 'spyglass.spec.ts', 'quote-typography.spec.ts'],
    },
    {
      name: 'mobile-safari',
      use: { ...devices['iPhone 15'] },
      testMatch: ['quote-typography.spec.ts', 'native-mobile.spec.ts', 'favorites.spec.ts'],
    },
  ],
  webServer: {
    command: `bun run db:migrate:local && bun run db:seed:local && vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}/api/quote/today`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
