// Contrôle seulement (jamais à fusionner) : images avant et après, à la taille exacte de l'image d'Aziz (1206 x 2622).
import { test, expect } from '@playwright/test';
const { CODE = 'apres', SORTIE = '/tmp/sortie' } = process.env;
const ECRANS = [['iphone', 402, 874, [62, 0, 34, 0]], ['iphone-de-cote', 874, 402, [0, 62, 21, 62]], ['ipad', 820, 1180, [24, 0, 20, 0]], ['ipad-de-cote', 1180, 820, [24, 0, 20, 0]]];
const LANGUES = [['francais', { lang: 'fr' }], ['darija', { lang: 'dr', darijaScript: 'arabe' }]];
for (const [nom, width, height, m] of ECRANS) for (const [langue, r] of LANGUES) test(`${nom} ${langue}`, async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const contexte = await browser.newContext({ baseURL, viewport: { width, height }, deviceScaleFactor: nom.startsWith('ipad') ? 2 : 3, isMobile: true, hasTouch: true, reducedMotion: 'reduce', colorScheme: 'light', locale: 'fr-FR' });
  const page = await contexte.newPage();
  const image = (etat) => page.screenshot({ path: `${SORTIE}/${CODE}-${nom}-${langue}-${etat}.png`, scale: 'device' });
  await page.goto('/'); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 25_000 });
  await page.evaluate(async (v) => { const db = await import(new URL('db.js', location.href).href); for (const [k, x] of Object.entries(v)) await db.setSetting(k, x); }, r);
  await page.goto('/'); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 25_000 });
  await page.evaluate((b) => ['top', 'right', 'bottom', 'left'].forEach((c, i) => document.documentElement.style.setProperty(`--safe-area-inset-${c}`, `${b[i]}px`)), m);
  await page.locator('.home-grid .tile-talk').dispatchEvent('click');
  const mot = (id) => page.locator(`main .grid button.card[data-card-id="${id}"]`).first();
  await expect(mot('c-base-je-veux')).toBeAttached(); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(1200); await image('0-rien');
  await mot('c-base-je-veux').click(); await page.waitForTimeout(1500); await image('1-je-veux');
  await page.locator('.talk-cat[data-cat="jouer"]').click(); await mot('c-jouer-trampoline').click(); await page.waitForTimeout(1500); await image('2-trampoline');
  await contexte.close();
});
