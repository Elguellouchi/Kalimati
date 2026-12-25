// Contrôle seulement, jamais dans main : de vraies images agrandies de la barre de Parler, langue par langue.
import { test, expect } from '@playwright/test';
const LANGUES = [['fr', 'fr', {}], ['darija-arabe', 'dr', { darijaScript: 'arabe' }], ['darija-latin', 'dr', { darijaScript: 'latin' }], ['arabe', 'ar', {}], ['amazigh-zgh', 'zgh', { amazighScript: 'both' }], ['amazigh-shi-latin', 'shi', { amazighScript: 'latin' }]];
test.use({ deviceScaleFactor: 4 });
for (const [nom, lang, reglages] of LANGUES) test(`images ${nom}`, async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await page.evaluate(async ([code, autres]) => { const db = await import(new URL('db.js', location.href).href); await db.setSetting('lang', code); for (const [k, v] of Object.entries(autres)) await db.setSetting(k, v); }, [lang, reglages]);
  for (const [largeur, hauteur] of [[390, 664], [320, 568], [820, 1180]]) {
    await page.setViewportSize({ width: largeur, height: hauteur });
    await page.goto('/');
    await page.locator('.home-grid .tile-talk').dispatchEvent('click');
    await page.locator('main .grid button.card[data-card-id="c-base-je-veux"]').click();
    await page.locator('.talk-cat').nth(3).click();
    const cartes = page.locator('main .grid button.card');
    await cartes.nth(0).click();
    if (largeur > 320) await cartes.nth(3).click();
    await page.waitForTimeout(600);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('.top .phrase').screenshot({ path: `${process.env.IMAGES}/${info.project.name.slice(0, 6)}-${nom}-${largeur}.png` });
    if (nom === 'amazigh-zgh' && largeur === 390) { await page.evaluate(() => { const b = document.getElementById('strip-cards'); const p = b.parentElement; const s = b.nextSibling; b.remove(); void p.offsetHeight; p.insertBefore(b, s); }); await page.waitForTimeout(300); await page.locator('.top .phrase').screenshot({ path: `${process.env.IMAGES}/${info.project.name.slice(0, 6)}-${nom}-repose-${largeur}.png` }); }
  }
});
