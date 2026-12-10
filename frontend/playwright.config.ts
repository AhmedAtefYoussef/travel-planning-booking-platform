import { defineConfig, devices } from '@playwright/test';

/**
 * Full-stack smoke tests (CI job "fullstack-e2e"): the real NestJS API on an in-memory, seeded MongoDB
 * (backend/scripts/start-e2e-server.ts) behind the built Next.js app, which proxies /api exactly as in
 * production. Run `npm run build` first, then `npm run test:e2e`.
 */
const API_PORT = Number(process.env.E2E_API_PORT ?? 3100);
const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3101);
const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 30_000,
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm run e2e:server',
      cwd: '../backend',
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      env: {
        PORT: String(API_PORT),
        CORS_ORIGINS: `http://127.0.0.1:${WEB_PORT}`,
      },
      timeout: 180_000,
      reuseExistingServer: !CI,
      stdout: 'pipe',
    },
    {
      command: `npx next start --port ${WEB_PORT} --hostname 127.0.0.1`,
      url: `http://127.0.0.1:${WEB_PORT}/`,
      env: {
        BACKEND_URL: `http://127.0.0.1:${API_PORT}`,
        SITE_URL: `http://127.0.0.1:${WEB_PORT}`,
      },
      timeout: 120_000,
      reuseExistingServer: !CI,
    },
  ],
});
