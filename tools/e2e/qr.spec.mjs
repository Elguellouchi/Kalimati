// Lot 15 (L15-07) : dans un vrai navigateur, le parent envoie la grille « Manger » par QR,
// lit le texte de secours, le colle dans la réception, confirme, et retrouve la même grille
// après redémarrage. Un texte abîmé donne un message calme, sans rouge. Mouvement réduit respecté.
import { test, expect } from '@playwright/test';
import { estRouge, HOME_TILE_TALK, openTalkGrid, unlockParent } from './support.mjs';

const realCards = (page) => page.locator('main .grid button.card[data-card-id]').filter({ visible: true });

async function openParentBar(page) {
  const toggle = page.locator('#pb-toggle');
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  await expect(page.locator('#qr-send-btn')).toBeVisible();
}

async function openMangerAsParent(page) {
  await openTalkGrid(page);
  await page.locator('.talk-cat[data-cat="manger"]').click();
  await unlockParent(page);
  await openParentBar(page);
}

async function sendParts(page) {
  await page.locator('#qr-send-btn').click();
  await expect(page.locator('#qr-dialog')).toBeVisible();
  await expect.poll(async () => page.locator('#qr-dialog .qr-canvas').count()).toBeGreaterThan(0);
  const parts = await page.locator('#qr-send-text').inputValue();
  expect(parts).toMatch(/^KLI15:1\/\d+:/);
  // Lot AL (A18-11) : un seul QR à la fois, en grand ; « → » montre le suivant.
  const canvasCount = await page.locator('#qr-dialog .qr-canvas').count();
  expect(canvasCount).toBe(1);
  const total = parts.split('\n').filter(Boolean).length;
  await expect(page.locator('#qr-dialog .qr-part figcaption')).toContainText(`1 / ${total}`);
  if (total > 1) {
    await page.getByRole('button', { name: 'QR suivant' }).click();
    await expect(page.locator('#qr-dialog .qr-part figcaption')).toContainText(`2 / ${total}`);
  }
  await expect(page.locator('#qr-license, #qr-dialog .qr-license')).toContainText('ARASAAC');
  await page.locator('#qr-dialog').getByRole('button', { name: 'Fermer', exact: true }).click();
  await expect(page.locator('#qr-dialog')).not.toBeVisible();
  return { parts, canvasCount };
}

test('L15-07 a — envoyer la grille « Manger » : QR visible et texte de secours', async ({ page }) => {
  await openMangerAsParent(page);
  const { parts } = await sendParts(page);
  // Le texte de secours est exactement celui qu'on peut recoller sur l'autre téléphone.
  expect(parts).toContain('KLI15:1/');
  const status = await page.locator('#qr-status').textContent();
  expect(status).toMatch(/QR Code/);
  expect(estRouge(await page.locator('#qr-status').evaluate((element) => getComputedStyle(element).color))).toBe(false);
  // Les pictogrammes de la base sont rappelés, et la promesse de confidentialité est affichée.
  await page.locator('#qr-send-btn').click();
  await expect(page.locator('#qr-dialog')).toContainText('Aucune photo, aucune voix, aucun prénom');
  await expect(page.locator('#qr-dialog')).toContainText('ARASAAC');
  await page.locator('#qr-dialog').getByRole('button', { name: 'Fermer', exact: true }).click();
});

test('L15-07 b — recevoir le texte collé : même grille, rien d’effacé, gardée après redémarrage', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openMangerAsParent(page);
  const before = await realCards(page).count();
  // Le mot seul voyage (pas la légende de photo « sub », pas la voix) : on compare donc les libellés.
  const cardLabels = (page) => realCards(page).evaluateAll((elements) => elements
    .map((element) => element.querySelector('.label')?.textContent.trim() || '')
    .sort());
  const labelsBefore = await cardLabels(page);
  const { parts } = await sendParts(page);

  const dialogs = [];
  page.on('dialog', async (dialog) => { dialogs.push(dialog.message()); await dialog.accept(); });

  await page.locator('#qr-receive-btn').click();
  await expect(page.locator('#qr-dialog')).toBeVisible();
  await expect(page.locator('#qr-receive-text')).toBeVisible();
  await page.locator('#qr-receive-text').fill(parts);
  await page.locator('#qr-do-import').click();
  await expect.poll(() => dialogs.length, { timeout: 10_000 }).toBe(1);
  expect(dialogs[0]).toContain('cartes');
  expect(dialogs[0]).toContain('Rien n’est effacé');

  await expect(page.locator('#qr-status')).toContainText('Nouvelle grille ajoutée');
  await expect(page.locator('.talk-cat', { hasText: 'Grille reçue' })).toBeVisible();
  await expect(page.locator('#qr-dialog')).not.toBeVisible();
  // Lot AL (T03) : c'est bien la grille reçue qui est ouverte. Sans cela, on comparait peut-être « Manger » avec elle-même.
  await expect(page.locator('.talk-cat[aria-current="true"]')).toContainText('Grille reçue');
  const after = await realCards(page).count();
  expect(after).toBe(before);
  const labelsAfter = await cardLabels(page);
  expect(labelsAfter).toEqual(labelsBefore);
  expect(estRouge(await page.locator('#qr-status').evaluate((element) => getComputedStyle(element).color))).toBe(false);

  // La grille reçue est dans le téléphone : elle revient au démarrage suivant.
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.locator(HOME_TILE_TALK).click();
  await expect(page.locator('.talk-cat', { hasText: 'Grille reçue' })).toBeVisible();
  await page.locator('.talk-cat', { hasText: 'Grille reçue' }).click();
  await expect(realCards(page)).toHaveCount(before);
  expect(await cardLabels(page), 'les mêmes mots après redémarrage').toEqual(labelsBefore);
});

test('L15-07 c — texte abîmé ou incomplet : message calme, aucun rouge, rien ajouté', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openMangerAsParent(page);
  const dialogs = [];
  page.on('dialog', async (dialog) => { dialogs.push(dialog.message()); await dialog.dismiss(); });

  await page.locator('#qr-receive-btn').click();
  await page.locator('#qr-receive-text').fill('bonjour, ceci n’est pas une grille');
  await page.locator('#qr-do-import').click();
  await expect(page.locator('#qr-dialog-status')).toContainText('Kalimati ne reconnaît pas ce texte'); // lot 1 (1.b)
  await expect(page.locator('#qr-dialog-status')).toContainText('touchez « Partager la grille »');
  expect(estRouge(await page.locator('#qr-dialog-status').evaluate((element) => getComputedStyle(element).color))).toBe(false);

  // Un morceau sur deux : la famille voit ce qui manque, sans alerte.
  await page.locator('#qr-receive-text').fill('KLI15:1/2:AAAA');
  await page.locator('#qr-do-import').click();
  await expect(page.locator('#qr-dialog-status')).toContainText('Morceaux reçus : 1 sur 2.');
  expect(dialogs).toEqual([]);
  await expect(page.locator('.talk-cat', { hasText: 'Grille reçue' })).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/\bis-fatal\b/); // écran « Kalimati n'a pas pu s'ouvrir »
});
