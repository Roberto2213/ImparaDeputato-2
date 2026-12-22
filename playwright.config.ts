import { defineConfig, devices } from '@playwright/test';

/** Le prove girano sul sito compilato, con lo stesso percorso di GitHub Pages. */
export const BASE = '/prova/';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://localhost:4173${BASE}`, locale: 'it-IT', trace: 'on-first-retry',
    // Le prove partono da chi il tutorial l'ha già visto; il tutorial ha la sua (tutorial.spec.ts).
    storageState: { cookies: [], origins: [{ origin: 'http://localhost:4173', localStorage: [{ name: 'tutorial', value: 'visto' }] }] },
  },
  projects: [
    { name: 'computer', use: { ...devices['Desktop Chrome'] } },
    { name: 'telefono', use: { ...devices['Pixel 7'] }, testMatch: /(allenamento|aggiunte|pagine)\.spec\.ts/ },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: `http://localhost:4173${BASE}`,
    env: { BASE_PATH: BASE },
    reuseExistingServer: !process.env['CI'],
  },
});
