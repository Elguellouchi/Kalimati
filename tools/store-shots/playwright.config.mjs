// Lot AC — captures d'écran pour l'App Store (et Google Play), fabriquées depuis la vraie application.
// Tailles exigées par Apple : iPhone 6,9 pouces 1290 × 2796, iPad 13 pouces 2064 × 2752.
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
      name: 'iphone-6-9',
      use: { ...devices['iPhone 14 Pro Max'], browserName: 'webkit', viewport: { width: 430, height: 932 }, deviceScaleFactor: 3 },
    },
    {
      // Google Play : le grand côté doit faire moins du double du petit. 412 × 732 en 2,5 = 1030 × 1830 (rapport 1,78).
      name: 'android-phone',
      use: { ...devices['iPhone 14 Pro Max'], browserName: 'webkit', viewport: { width: 412, height: 732 }, deviceScaleFactor: 2.5 },
    },
    {
      name: 'ipad-13',
      use: { ...devices['iPad Pro 11'], browserName: 'webkit', viewport: { width: 1032, height: 1376 }, deviceScaleFactor: 2 },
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
