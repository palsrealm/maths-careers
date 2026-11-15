import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  use: { baseURL: 'http://localhost:4173', viewport: { width: 1024, height: 768 }, hasTouch: true, serviceWorkers: 'allow' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1024, height: 768 }, hasTouch: true } }],
  webServer: { command: 'npm run build && npm run preview -- --port 4173 --strictPort', port: 4173, timeout: 180_000, reuseExistingServer: false },
});
