// Branche de contrôle, jamais fusionnée : la sauvegarde avant et après, sur les machines de GitHub. Aucun site en ligne, aucune donnée de famille.
import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: '.', testMatch: '*.spec.mjs', timeout: 240_000, expect: { timeout: 12_000 }, workers: 3, fullyParallel: true, retries: 0, reporter: 'list', outputDir: '/tmp/sortie-tests',
  use: { baseURL: 'http://127.0.0.1:4173', actionTimeout: 10_000, locale: 'fr-FR' },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 13'], browserName: 'webkit', viewport: { width: 390, height: 664 }, deviceScaleFactor: 2 } },
    { name: 'android', use: { ...devices['Pixel 5'], viewport: { width: 360, height: 640 }, deviceScaleFactor: 2 } },
    { name: 'petit', use: { ...devices['iPhone 13'], browserName: 'webkit', viewport: { width: 320, height: 568 }, deviceScaleFactor: 2 } },
  ],
});
