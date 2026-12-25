// Lot AC — captures d'écran pour l'App Store (et Google Play), fabriquées depuis la vraie application.
// Tailles Google Play (branche google-play-captures-11.12) : téléphone 1080 × 1920, tablettes 7 et 10 pouces en 9:16.
// Lancement : npx playwright test -c tools/store-shots/playwright.config.mjs (machine GitHub, workflow captures-stores.yml).
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PORT || 4173);

export default defineConfig({
  testDir: '.',
  testMatch: /shots\.spec\.mjs$/,
  outputDir: '../../test-results/store-shots',
  timeout: 120_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'off', video: 'off', timezoneId: 'Africa/Casablanca', locale: 'fr-MA' },
  projects: [
    {
      // Google Play, téléphone : 432 × 768 en 2,5 = 1080 × 1920 (9:16). Au moins 1 080 px : Google peut mettre l'appli en avant.
      name: 'android-phone',
      use: { ...devices['iPhone 14 Pro Max'], browserName: 'webkit', viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5 },
    },
    {
      // Google Play, tablette 7 pouces : 9:16 exigé, chaque côté entre 320 et 3 840 px. 576 × 1024 en 2 = 1152 × 2048.
      name: 'android-tablette-7',
      use: { ...devices['iPad Pro 11'], browserName: 'webkit', viewport: { width: 576, height: 1024 }, deviceScaleFactor: 2 },
    },
    {
      // Google Play, tablette 10 pouces : 9:16 exigé, chaque côté entre 1 080 et 7 680 px. 810 × 1440 en 2 = 1620 × 2880.
      name: 'android-tablette-10',
      use: { ...devices['iPad Pro 11'], browserName: 'webkit', viewport: { width: 810, height: 1440 }, deviceScaleFactor: 2 },
    },
  ],
  webServer: {
    command: 'node tools/serve.mjs --artifact',
    cwd: '../..',
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
