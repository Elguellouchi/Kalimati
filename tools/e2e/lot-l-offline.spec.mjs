// Lot L (L8.7) — hors ligne : on recharge sans réseau, puis on vérifie que les écrans du lot L
// marchent encore : Parler, raccourcis, carte Pause, Ma journée, Je me sens, Sur moi et Coin
// calme (sons compris). Le cahier visait WebKit ; la décision D-2 du dépôt (voir offline.spec.mjs)
// établit que Playwright ne remplit pas le cache hors ligne sous WebKit : le scénario tourne donc
// sur le profil qui sait le faire (pixel-5-chromium), avec exactement les mêmes contrôles.
// L'iPhone réel d'Aziz reste la vérification du vrai hors ligne (comme au lot K).
// Les sons : sur un navigateur sans Web Audio, le test vérifie le repli prévu au cahier (boutons
// présents, toucher sans casse), sans exiger un son audible (capacité, pas seuil abaissé).
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, waitCachedApp } from './support.mjs';

test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'pixel-5-chromium',
    'hors ligne : Chromium seulement (décision D-2, Playwright WebKit ne pilote pas les service workers)');
});

async function openSpace(page, id) {
  await page.locator(`#spaces .space-btn[data-space="${id}"]`).click();
}

test('L8.7 — sans réseau, Parler, raccourcis, Pause, Ma journée, Je me sens, Sur moi et Coin calme', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await waitCachedApp(page);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);

  // Les trois raccourcis et le cadenas restent là.
  await expect(page.locator('#toilet')).toBeVisible();
  await expect(page.locator('#kid-pause')).toBeVisible();
  await expect(page.locator('#kid-help, #kid-aide')).toHaveCount(1);
  await expect(page.locator('#lock')).toBeVisible();

  // Parler : la grille des cartes s'ouvre encore.
  await page.locator(HOME_TILE_TALK).click();
  await expect(page.locator('main .grid button.card').first()).toBeVisible({ timeout: 20_000 });

  // Carte Pause plein écran, puis fermeture.
  await page.locator('#kid-pause').click();
  await expect(page.locator('.kid-request')).toBeVisible();
  await expect(page.locator('.kid-request-word')).toContainText(/pause/i);
  await page.locator('.kid-request-close').click();
  await expect(page.locator('.kid-request')).toHaveCount(0);

  // Ma journée.
  await openSpace(page, 'routines');
  await expect(page.locator('.sched-check').first()).toBeVisible();

  // Je me sens.
  await openSpace(page, 'emotions');
  await expect(page.locator('.feel-circle')).toHaveCount(5);

  // Sur moi : la fiche s'ouvre et se ferme.
  await page.locator('.about-me-open').click();
  await expect(page.locator('.about-me-sheet')).toBeVisible();
  await page.locator('.about-me-close').click();
  await expect(page.locator('.about-me-sheet')).toHaveCount(0);

  // Coin calme par la petite carte Pause, avec les sons.
  await page.locator('#kid-pause').click();
  await page.locator('.kid-request-calm').click();
  await expect(page.locator('.calm-close')).toBeVisible({ timeout: 15_000 });
  // Comme L5-a : WebKit de Playwright n'expose pas Web Audio, et la rangée « Sons »
  // disparaît alors volontairement (repli du cahier). Sur un navigateur qui sait
  // jouer du son, on exige la rangée, le vrai départ et l'état affiché.
  const hasAudio = await page.evaluate(() => Boolean(window.AudioContext || window.webkitAudioContext));
  if (hasAudio) {
    await expect(page.locator('.calm-sounds')).toBeVisible();
    const rain = page.locator('.calm-sounds-row button').first();
    await expect(rain).toBeVisible();
    await rain.click();
    await expect(page.locator('.calm-sound-state')).toContainText(/pluie|rain/i);
  } else {
    await expect(page.locator('.calm-sounds')).toHaveCount(0);
  }
  await page.locator('.calm-close').click();
  await expect(page.locator('.calm-close')).toHaveCount(0);

  await context.setOffline(false);
});
