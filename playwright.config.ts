import { defineConfig, devices } from '@playwright/test';

/**
 * Pruebas E2E contra la build de producción (`vite preview`).
 * En CI se usa el Chromium de Playwright; en local se puede apuntar a otro Chrome con CHROME_PATH.
 */
const chromePath = process.env.CHROME_PATH;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'es-ES',
    acceptDownloads: true,
    trace: 'retain-on-failure',
    ...(chromePath ? { launchOptions: { executablePath: chromePath, args: ['--no-sandbox'] } } : {}),
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testIgnore: /mobile\.spec\.ts/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
