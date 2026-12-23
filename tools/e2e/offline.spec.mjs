// Lot 0, exigence L0-03 (e) : réseau coupé, l'application doit encore s'ouvrir.
// Décision D-2 (24/11/2026) : ce scénario tourne seulement sur Chromium. Playwright ne pilote pas
// les service workers sous WebKit (le cache hors ligne ne se remplit pas dans le navigateur d'essai),
// et le profil « chromium-sans-caches » n'a volontairement aucun cache : c'est justement le scénario (d).
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, openTalkGrid, waitCachedApp } from './support.mjs';

test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'pixel-5-chromium',
    'scénario hors ligne : Chromium seulement (décision D-2)');
});

test('e — réseau coupé : l’application s’ouvre encore', async ({ page, context }) => {
  await openTalkGrid(page);
  await waitCachedApp(page);

  await context.setOffline(true);
  const start = Date.now();
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 20_000 });
  await page.locator(HOME_TILE_TALK).click();
  const cards = page.locator('main .grid button.card').filter({ visible: true });
  await expect(cards.first()).toBeVisible({ timeout: 20_000 });
  const ms = Date.now() - start;
  console.log(`réseau coupé : application rouverte en ${ms} ms`);
  expect(ms).toBeLessThan(20_000);

  await context.setOffline(false);
});

// Lot AJ : les images d'étapes choisies par Aziz s'affichent, avec et sans réseau.
test('les images d’étapes (robinet fermé, mains sous l’eau) s’affichent aussi réseau coupé', async ({ page, context }) => {
  await openTalkGrid(page);
  await waitCachedApp(page);
  const attendu = ['tap_closed.svg vue', 'tap_closed.svg vue', 'tap_closed.svg vue', 'tap_closed.svg vue', 'wash_hands___to.svg vue', 'toothpaste.svg vue'];
  const images = () => page.evaluate(async (voulu) => {
    const { sequenceBoard } = await import('/modules/widgets.js');
    const pas = [['🛑', 'Fermer le robinet'], ['🛑', 'Fermer le robinet sans gaspiller l’eau'], ['🚰', 'Fermer le robinet'], ['🚰', 'Fermer le robinet et sortir doucement'], ['🙌', 'Se laver les mains'], ['🪥', 'Mettre un petit pois de dentifrice']];
    const board = sequenceBoard(pas); board.element.style.cssText = 'position:fixed;inset:0;z-index:900;background:#fff;overflow:auto';
    document.body.append(board.element);
    // Lot AL (T03) : on attend les images, dix secondes au plus, au lieu d'une durée fixe de 1,5 s trop courte sur une machine chargée.
    const lire = () => [...board.element.querySelectorAll('.step img')].map((i) => `${i.src.split('/').pop()} ${i.naturalWidth > 0 ? 'vue' : 'absente'}`);
    const fin = performance.now() + 10_000;
    while (performance.now() < fin && lire().join() !== voulu.join()) await new Promise((r) => { setTimeout(r, 100); });
    const vues = lire();
    board.element.remove();
    return vues;
  }, attendu);
  expect(await images()).toEqual(attendu);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 20_000 });
  expect(await images()).toEqual(attendu);
  await context.setOffline(false);
});
