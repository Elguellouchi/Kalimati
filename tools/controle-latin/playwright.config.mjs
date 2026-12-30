// Branche de contrôle, jamais fusionnée : un petit téléphone, deux navigateurs.
import { defineConfig } from '@playwright/test';
const PORT = Number(process.env.PORT || 4173);
const base = { isMobile: true, hasTouch: true, locale: 'fr-FR' };
export default defineConfig({
  testDir: '.', testMatch: 'regards.spec.mjs', timeout: 90_000, expect: { timeout: 8_000 }, workers: 3, fullyParallel: true, retries: 0, reporter: 'list', outputDir: '/tmp/sortie-tests',
  use: { baseURL: `http://127.0.0.1:${PORT}`, actionTimeout: 8_000 },
  projects: [{ name: 'android', use: { ...base, browserName: 'chromium' } }, { name: 'iphone', use: { ...base, browserName: 'webkit' } }],
  webServer: { command: 'node tools/serve.mjs --artifact', cwd: process.cwd(), url: `http://127.0.0.1:${PORT}`, reuseExistingServer: false, timeout: 30_000, stdout: 'ignore', stderr: 'pipe' },
});
