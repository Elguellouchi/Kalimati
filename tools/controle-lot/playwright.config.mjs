// Branche de contrôle, jamais fusionnée : photos des vrais écrans, sur les machines de GitHub. Aucun site en ligne, aucune donnée de famille.
import { defineConfig, devices } from '@playwright/test';
const webkit = (width, height, scale = 2, plus = {}) => ({ ...devices['iPhone 13'], browserName: 'webkit', viewport: { width, height }, deviceScaleFactor: scale, ...plus });
export default defineConfig({
  testDir: '.', testMatch: '*.spec.mjs', timeout: 240_000, expect: { timeout: 12_000 }, workers: 2, fullyParallel: true, retries: 0, reporter: 'list', outputDir: '/tmp/sortie-tests',
  use: { baseURL: 'http://127.0.0.1:4173', actionTimeout: 10_000, locale: 'fr-FR', timezoneId: 'Africa/Casablanca' },
  projects: [
    { name: 'iphone', use: webkit(390, 664) },
    { name: 'petit', use: webkit(320, 568) },
    { name: 'grand', use: webkit(360, 640) },
    { name: 'tablette', use: webkit(1180, 820, 1) },
    { name: 'petite-tablette', use: { ...devices['Pixel 5'], viewport: { width: 1024, height: 600 }, deviceScaleFactor: 1 } },
    { name: 'android', use: { ...devices['Pixel 5'], deviceScaleFactor: 2 } },
  ],
});
