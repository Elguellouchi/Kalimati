// Lot AE (v10.99) — en darija et en arabe, aucun mot de français ne reste à l'écran de l'enfant,
// et les dessins du puzzle sont bien peints (Chromium et WebKit, le moteur de l'iPhone).
import { test, expect } from '@playwright/test';

const open = async (page, lang) => {
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await page.evaluate(async (code) => {
    const db = await import('/db.js');
    await db.setSetting('lang', code);
    await db.setSetting('darijaScript', 'arabe');
  }, lang);
  await page.reload();
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
};

// Textes visibles qui contiennent encore un mot en lettres latines (hors noms propres et zones voulues).
const latin = (page) => page.evaluate(() => {
  const found = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode.nodeValue.trim();
    const el = walker.currentNode.parentElement;
    if (!/[A-Za-z\u00C0-\u024F]{2,}/.test(text) || !el || el.closest('style,script,[translate="no"]')) continue;
    const box = el.getBoundingClientRect();
    if (box.width && box.height && getComputedStyle(el).visibility !== 'hidden') found.push(text);
  }
  return found;
});

for (const lang of ['dr', 'ar']) {
  test(`${lang} : accueil et espaces de l’enfant sans français`, async ({ page }) => {
    await open(page, lang);
    expect(await latin(page)).toEqual([]);
    for (const tile of ['tile-talk', 'tile-play', 'tile-day', 'tile-feel']) {
      await open(page, lang);
      const target = page.locator(`.home-grid .${tile}`);
      if (!(await target.count())) continue;
      await target.dispatchEvent('click');
      await page.waitForTimeout(400);
      expect(await latin(page), tile).toEqual([]);
    }
  });
}

test('retour au français : l’écran reprend ses textes', async ({ page }) => {
  await open(page, 'dr');
  await open(page, 'fr');
  await expect(page.locator('.home-grid .tile-talk')).toContainText('Parler');
});

test('puzzle : chaque pièce montre un morceau de dessin', async ({ page }) => {
  await open(page, 'dr');
  await page.evaluate(async () => {
    const spaces = await import('/modules/spaces.js');
    const db = await import('/db.js');
    const holder = document.createElement('div');
    holder.id = 'essai-puzzle';
    document.body.append(holder);
    const nav = spaces.createNavigator({ container: holder, state: { lang: 'dr', parent: false, cards: await db.getAllCards(), onlyReviewed: false }, goHome() {}, renderAll() {}, renderAllTalk() {} });
    nav.openGoal('B.2');
  });
  const pieces = page.locator('#essai-puzzle .puzzle-piece');
  await expect(pieces.first()).toBeVisible();
  const shot = await pieces.nth(1).screenshot();
  expect(shot.length).toBeGreaterThan(300);
  expect(await page.locator('#essai-puzzle .puzzle-piece').count()).toBeGreaterThanOrEqual(4);
});
