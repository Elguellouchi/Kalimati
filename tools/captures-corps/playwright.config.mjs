// Branche de contrôle, à ne jamais fusionner : photos des écrans d'aujourd'hui, pour dessiner « Mon corps » dans le même style.
import { defineConfig, devices } from '@playwright/test';
const PORT = 4173;
export default defineConfig({
  testDir: '.', testMatch: /adulte\.spec\.mjs$/, timeout: 90_000, workers: 1, reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'off', video: 'off', timezoneId: 'Africa/Casablanca', locale: 'fr-MA' },
  projects: [
    { name: 'petit-telephone', use: { ...devices['iPhone SE'], browserName: 'webkit', viewport: { width: 375, height: 667 }, deviceScaleFactor: 2 } },
    { name: 'tablette', use: { ...devices['iPad Pro 11'], browserName: 'webkit', viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1.5 } },
  ],
  webServer: { command: 'node tools/serve.mjs --artifact', cwd: '../..', url: `http://127.0.0.1:${PORT}`, reuseExistingServer: false, timeout: 60_000 },
});
