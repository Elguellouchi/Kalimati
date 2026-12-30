// Lot 13 (L13-07) : dans un vrai navigateur, le parent exporte une grille au format ouvert (.obf/.obz),
// la réimporte, et la grille apparaît comme une grille en plus. Aucun rouge, aucun son d'échec,
// mouvement réduit respecté. Les fichiers restent sur le téléphone (téléchargement local).
import { test, expect } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { estRouge, HOME_TILE_TALK, openTalkGrid, unlockParent } from './support.mjs';

async function openParentBar(page) {
  const toggle = page.locator('#pb-toggle');
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  await expect(page.locator('#obf-export-json')).toBeVisible();
}

// La tuile « ＋ Ajouter » du parent n'est pas une carte : on ne compte que les vraies cartes.
const realCards = (page) => page.locator('main .grid button.card[data-card-id]').filter({ visible: true });

test('L13-07 a — exporter la grille en .obf et en .obz', async ({ page }) => {
  await openTalkGrid(page);
  await page.locator('.talk-cat[data-cat="manger"]').click();
  await unlockParent(page);
  await openParentBar(page);

  const obfPending = page.waitForEvent('download');
  await page.locator('#obf-export-json').click();
  const obfDownload = await obfPending;
  expect(obfDownload.suggestedFilename()).toMatch(/\.obf$/);
  const obf = JSON.parse(readFileSync(await obfDownload.path(), 'utf8'));
  expect(obf.format).toBe('open-board-0.1');
  expect(obf.name).toBe('Manger');
  expect(obf.buttons.length).toBeGreaterThan(3);
  expect(obf.grid.order.flat().filter(Boolean).length).toBe(obf.buttons.length);
  expect(obf.buttons.every((button) => typeof button.label === 'string' && button.label.length > 0)).toBe(true);
  // Lot AL (T03) : les 12 cartes de « Manger » ont une image libre dans la base. Un fichier sans aucune image est un vrai défaut.
  expect(obf.images.length).toBeGreaterThan(0);
  expect(obf.images.every((image) => image.data.startsWith('data:image/'))).toBe(true);
  expect(obf.images.every((image) => image.license && image.license.type)).toBe(true);
  // Lot 1 (1.f) : le nom du fichier et où le chercher ; Kalimati n'affirme plus qu'il est rangé.
  await expect(page.locator('#obf-status')).toContainText(obfDownload.suggestedFilename());
  await expect(page.locator('#obf-status')).toContainText('Vérifiez qu’il est bien là');

  const obzPending = page.waitForEvent('download');
  await page.locator('#obf-export-zip').click();
  const obzDownload = await obzPending;
  expect(obzDownload.suggestedFilename()).toMatch(/\.obz$/);
  const obz = readFileSync(await obzDownload.path());
  expect(obz.subarray(0, 2).toString('latin1')).toBe('PK');
  expect(obz.includes('manifest.json'), 'le classeur contient son sommaire').toBe(true);
  expect(obz.includes('images/'), 'le classeur contient des images').toBe(true);
  await expect(page.locator('#obf-status')).toContainText(obzDownload.suggestedFilename());
  await expect(page.locator('#obf-status')).toContainText('Vérifiez qu’il est bien là');
});

test('L13-07 b — importer un .obf : une nouvelle grille s’ajoute, rien n’est effacé', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const board = {
    format: 'open-board-0.1',
    id: 'e2e-grille-test',
    name: 'Grille test',
    buttons: [
      { id: 'pomme', label: 'Pomme', grid: { rows: 1, columns: 1, order: [['pomme']] } },
      { id: 'poire', label: 'Poire', grid: { rows: 1, columns: 1, order: [['poire']] } },
    ],
    grid: { rows: 1, columns: 2, order: [['pomme', 'poire']] },
  };
  const file = testInfo.outputPath('grille-test.obf');
  writeFileSync(file, JSON.stringify(board));
  const dialogs = [];
  page.on('dialog', async (dialog) => { dialogs.push(dialog.message()); await dialog.accept(); });

  await openTalkGrid(page);
  const before = await page.evaluate(async () => (await (await import('/db.js')).getAllCards()).length);
  await unlockParent(page);
  await openParentBar(page);
  await page.locator('#obf-import').setInputFiles(file);

  await expect.poll(() => dialogs.length, { timeout: 10_000 }).toBe(1);
  expect(dialogs[0]).toContain('Grille test');
  expect(dialogs[0]).toContain('2 cartes');
  await expect(page.locator('#obf-status')).toContainText('Grille importée');
  // Lot I (P02) : le hub parent est une feuille qui recouvre le haut de l’écran.
  // Le parent la referme pour voir la nouvelle grille ; aucun contrôle n’est retiré.
  await page.locator('#pb-toggle').click();
  await expect(page.locator('#parent-bar')).not.toHaveClass(/open/);
  await expect(page.locator('.talk-cat', { hasText: 'Grille test' })).toBeVisible();
  await page.locator('.talk-cat', { hasText: 'Grille test' }).click();
  await expect(realCards(page)).toHaveCount(2);
  const labels = await realCards(page).evaluateAll((elements) => elements.map((element) => element.textContent.trim()));
  expect(labels.join(' ')).toContain('Pomme');
  expect(labels.join(' ')).toContain('Poire');
  const after = await page.evaluate(async () => (await (await import('/db.js')).getAllCards()).length);
  expect(after).toBe(before + 2);
  expect(estRouge(await page.locator('#obf-status').evaluate((element) => getComputedStyle(element).color))).toBe(false);

  // La grille importée revient au démarrage suivant (elle est gardée dans le téléphone).
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.locator(HOME_TILE_TALK).click();
  await expect(page.locator('.talk-cat', { hasText: 'Grille test' })).toBeVisible();
  await page.locator('.talk-cat', { hasText: 'Grille test' }).click();
  await expect(realCards(page)).toHaveCount(2);
});

test('L13-07 c — un fichier illisible : message calme, aucun rouge, aucune alerte', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const file = testInfo.outputPath('faux.obf');
  writeFileSync(file, '<html><script>alert(1)</script></html>');
  const dialogs = [];
  page.on('dialog', async (dialog) => { dialogs.push(dialog.message()); await dialog.dismiss(); });

  await openTalkGrid(page);
  await unlockParent(page);
  await openParentBar(page);
  await page.locator('#obf-import').setInputFiles(file);
  await expect(page.locator('#obf-status')).toContainText('elle est coupée ou abîmée'); // lot 1 (1.b) : ce qui a été reçu…
  await expect(page.locator('#obf-status')).toContainText('Demandez qu’on vous le renvoie'); // … et le geste suivant
  expect(dialogs).toEqual([]);
  const color = await page.locator('#obf-status').evaluate((element) => getComputedStyle(element).color);
  expect(estRouge(color), color).toBe(false);
  await expect(page.locator('body')).not.toHaveClass(/\bis-fatal\b/); // écran « Kalimati n'a pas pu s'ouvrir »
});
