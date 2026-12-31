// Branche de contrôle, jamais fusionnée : écrans vrais de la 11.19, sur un téléphone simulé.
import { defineConfig } from '@playwright/test';
const PORT = Number(process.env.PORT || 4173);
// Fuseau choisi pour qu'il fasse jour à l'écran : la nuit, l'accueil dit « Bonne nuit ».
const base = { isMobile: true, hasTouch: true, deviceScaleFactor: 3, viewport: { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: 'Australia/Brisbane', serviceWorkers: 'block', acceptDownloads: true, reducedMotion: 'reduce' };
export default defineConfig({
  testDir: '.', testMatch: 'ecrans.spec.mjs', timeout: 120_000, expect: { timeout: 8_000 }, workers: 4, fullyParallel: true, retries: 0, reporter: 'list', outputDir: '/tmp/sortie-tests',
  use: { baseURL: `http://127.0.0.1:${PORT}`, actionTimeout: 8_000 },
  projects: [
    { name: 'webkit', grepInvert: /-grand-/, use: { ...base, browserName: 'webkit' } },
    // Les mêmes vrais écrans, plus fins : pour une carte montrée en grand.
    { name: 'grand', grep: /-grand-/, use: { ...base, browserName: 'webkit', deviceScaleFactor: 8 } },
  ],
  webServer: { command: 'node tools/serve.mjs --artifact', cwd: process.cwd(), url: `http://127.0.0.1:${PORT}`, reuseExistingServer: false, timeout: 60_000, stdout: 'ignore', stderr: 'pipe' },
});
