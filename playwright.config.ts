import { defineConfig, devices } from '@playwright/test';

export const E2E_ADMIN = { email: 'e2e@example.com', password: 'e2e test password long' };
const PORT = 4399;

/**
 * Runs against the production build (`npm run build` first) with a fresh data folder,
 * so the tests see exactly what visitors and the owner will.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: [
      'rm -rf .e2e-data',
      `DATA_DIR=.e2e-data ADMIN_PASSWORD='${E2E_ADMIN.password}' node scripts/admin-user.ts ${E2E_ADMIN.email} "Test Owner"`,
      `DATA_DIR=.e2e-data HOST=127.0.0.1 PORT=${PORT} node dist/server/entry.mjs`,
    ].join(' && '),
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
