// Branche de contrôle, jamais fusionnée : photos avant et après, sur les machines de GitHub. Aucun site en ligne, aucune donnée de famille.
import { defineConfig, devices } from '@playwright/test';
const PORT = Number(process.env.PORT || 4173);
export default defineConfig({
  testDir: '.', testMatch: 'photos.spec.mjs', timeout: 240_000, expect: { timeout: 12_000 }, workers: 2, fullyParallel: true, retries: 0, reporter: 'list', outputDir: '/tmp/sortie-tests',
  use: { baseURL: `http://127.0.0.1:${PORT}`, actionTimeout: 10_000, locale: 'fr-FR' },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 13'], browserName: 'webkit', viewport: { width: 390, height: 664 }, deviceScaleFactor: 2 } },
    { name: 'android', use: { ...devices['Pixel 5'], deviceScaleFactor: 2, permissions: ['microphone'], launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${process.env.SON_MICRO || '/tmp/silence.wav'}`] } } },
  ],
});
