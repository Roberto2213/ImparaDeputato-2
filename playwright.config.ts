import { defineConfig, devices } from '@playwright/test';

/** Le prove girano sul sito compilato, con lo stesso percorso di GitHub Pages. */
export const BASE = '/prova/';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://localhost:4173${BASE}`, locale: 'it-IT', trace: 'on-first-retry' },
  projects: [
    { name: 'computer', use: { ...devices['Desktop Chrome'] } },
    { name: 'telefono', use: { ...devices['Pixel 7'] }, testMatch: /(allenamento|pagine)\.spec\.ts/ },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: `http://localhost:4173${BASE}`,
    env: { BASE_PATH: BASE },
    reuseExistingServer: !process.env['CI'],
  },
});
