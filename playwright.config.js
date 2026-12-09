// L0-03 / L0-04 : configuration des tests qui ouvrent la vraie application dans un vrai navigateur.
// Trois profils : un iPhone (WebKit), un Android modeste (Chromium), et un Chromium sans window.caches
// pour simuler le Chrome d'iPhone, où le cache hors ligne n'existe pas (appareil D2 du cahier).
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PORT || 4173);
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tools/e2e',
  outputDir: './test-results',
  timeout: 45_000,
  expect: { timeout: 5_000 },
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'off',
    video: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'iphone-13-webkit',
      testIgnore: ['**/lot4-migration.spec.mjs', '**/lot5-migration.spec.mjs'],
      use: { ...devices['iPhone 13'], browserName: 'webkit' },
      grepInvert: /latence/,
    },
    {
      name: 'pixel-5-chromium',
      testIgnore: ['**/lot4-migration.spec.mjs', '**/lot5-migration.spec.mjs'],
      use: { ...devices['Pixel 5'] },
    },
    {
      name: 'chromium-sans-caches',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // Lot K (K0) : le vrai espace utile de l'iPhone d'Aziz, barres de Safari visibles.
      // WebKit + tactile, mais 390 × 664 au lieu des 844 px simulés : les écrans doivent
      // tenir dans la main, pas seulement dans la fenêtre de test.
      name: 'iphone-13-safari-reel',
      testIgnore: ['**/lot4-migration.spec.mjs', '**/lot5-migration.spec.mjs'],
      use: { ...devices['iPhone 13'], browserName: 'webkit', viewport: { width: 390, height: 664 } },
      grepInvert: /latence/,
    },
  ],
  webServer: {
    command: 'node tools/serve.mjs --artifact',
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 30_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
