// Contrôle seulement, jamais à fusionner : images du bouton « Oups » et de la barre d'aide.
import { test, expect } from '@playwright/test';
test.use({ deviceScaleFactor: 3 });
for (const [nom, lang, reglages] of [['darija', 'dr', { darijaScript: 'arabe' }], ['darija-latin', 'dr', { darijaScript: 'latin' }], ['francais', 'fr', {}], ['arabe', 'ar', {}]]) test(`images ${nom}`, async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/'); await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await page.evaluate(async ([code, autres]) => { const db = await import(new URL('db.js', location.href).href); await db.setSetting('lang', code); for (const [k, v] of Object.entries(autres)) await db.setSetting(k, v); }, [lang, reglages]);
  for (const [l, h, quoi] of [[390, 844, '.oups-ligne'], [820, 1180, '.rail-help']]) {
    await page.setViewportSize({ width: l, height: h }); await page.goto('/');
    await page.locator('.home-grid .tile-talk').dispatchEvent('click'); await expect(page.locator(quoi)).toBeVisible();
    await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(500);
    const base = `${process.env.IMAGES}/${process.env.CODE}-${info.project.name.slice(0, 6)}-${nom}-${l}`;
    await page.locator(quoi).screenshot({ path: `${base}-bouton.png` }); await page.screenshot({ path: `${base}-ecran.png` });
  }
});
