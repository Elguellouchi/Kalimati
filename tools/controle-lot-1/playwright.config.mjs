// Branche de contrôle, jamais fusionnée : photos avant / après du lot 1, sur un petit et un grand téléphone.
import { defineConfig } from '@playwright/test';
const PORT = Number(process.env.PORT || 4173);
const base = { isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'fr-FR', serviceWorkers: 'block' };
export default defineConfig({
  testDir: '.', testMatch: 'photos.spec.mjs', timeout: 90_000, expect: { timeout: 6_000 }, workers: 2, fullyParallel: true, retries: 1, reporter: 'list', outputDir: '/tmp/sortie-tests',
  use: { baseURL: `http://127.0.0.1:${PORT}`, actionTimeout: 8_000 },
  projects: [
    { name: 'petit', use: { ...base, browserName: 'chromium', viewport: { width: 360, height: 640 } } },
    { name: 'grand', use: { ...base, browserName: 'webkit', viewport: { width: 402, height: 874 } } },
  ],
  webServer: { command: 'node tools/serve.mjs --artifact', cwd: process.cwd(), url: `http://127.0.0.1:${PORT}`, reuseExistingServer: false, timeout: 30_000, stdout: 'ignore', stderr: 'pipe' },
});
