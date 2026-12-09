// son-delai.spec.mjs — Lot K (K4) : le son part-il avec le doigt ?
// Mesure, pour 10 cartes de « Mes mots » puis 10 de « Manger », le délai entre
// `pointerdown` sur la carte et le vrai début de lecture (événement `playing`).
// Trois cas : premier toucher à froid, toucher répété, réseau ralenti (800 ms).
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK } from './support.mjs';

const PROFILES = ['iphone-13-safari-reel', 'pixel-5-chromium'];

// Instrumente la page : date du pointerdown et date du premier `playing` d'un média.
function instrument() {
  if (window.__tapInstrumented) return;
  window.__tapInstrumented = true;
  window.__press = { at: 0, card: null };
  window.__audioStart = 0;
  document.addEventListener('pointerdown', (event) => {
    const card = event.target.closest?.('button.card[data-card-id]');
    if (!card) return;
    window.__press = { at: performance.now(), card: card.dataset.cardId };
    window.__audioStart = 0;
  }, true);
  const nativePlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function play(...args) {
    const media = this;
    media.addEventListener('playing', () => {
      if (window.__press.at && !window.__audioStart) window.__audioStart = performance.now();
    }, { once: true });
    return nativePlay.apply(media, args);
  };
}

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};

async function openTalk(page) {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.locator(HOME_TILE_TALK).dispatchEvent('click');
  await expect(page.locator('main .grid button.card').filter({ visible: true }).first()).toBeVisible({ timeout: 5000 });
}

async function tapAndMeasure(page, cards, index, holdMs = 120) {
  const card = cards.nth(index % (await cards.count()));
  await card.scrollIntoViewIfNeeded();
  const box = await card.boundingBox();
  if (!box) return null;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.evaluate(() => { window.__press = { at: 0, card: null }; window.__audioStart = 0; });
  await page.mouse.down();
  await page.waitForTimeout(holdMs);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.__audioStart), { timeout: 5000 }).toBeGreaterThan(0);
  return page.evaluate(() => Math.round(window.__audioStart - window.__press.at));
}

async function measureCategory(page, category, count = 10, holdMs = 120) {
  const firstCard = page.locator('main .grid button.card[data-card-id]').filter({ visible: true }).first();
  if (category) {
    const pill = page.locator(`.talk-cat[data-cat="${category}"]`);
    // Lot K (K4) : ne pas recliquer une catégorie déjà ouverte. Un second clic relance le
    // rendu et la grille précédente reste visible un instant : on mesurerait une carte périmée.
    const active = await pill.evaluate((el) => el.classList.contains('active'));
    if (!active) {
      const beforeId = await firstCard.getAttribute('data-card-id');
      await pill.click();
      // On attend que la grille affiche vraiment les cartes de la nouvelle catégorie.
      await expect.poll(() => firstCard.getAttribute('data-card-id'), { timeout: 5000 }).not.toBe(beforeId);
    }
    await expect(firstCard).toBeVisible();
  }
  const cards = page.locator('main .grid button.card[data-card-id]').filter({ visible: true });
  const delays = [];
  for (let i = 0; i < count; i += 1) {
    const delay = await tapAndMeasure(page, cards, i, holdMs);
    if (delay !== null) delays.push(delay);
    await page.waitForTimeout(500); // laisse le cooldown de 400 ms passer
  }
  return delays;
}

test.describe('Lot K — délai du son', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(!PROFILES.includes(testInfo.project.name), 'mesure sur iPhone réel et Chromium Android');
    await page.addInitScript(instrument);
  });

  test('premier toucher à froid et toucher répété', async ({ page }) => {
    await openTalk(page);
    const firstBase = await measureCategory(page, null, 6);
    const firstManger = await measureCategory(page, 'manger', 6);
    const first = [...firstBase, ...firstManger];
    const repeatedCards = page.locator('main .grid button.card[data-card-id]').filter({ visible: true });
    const repeated = [];
    for (let i = 0; i < 10; i += 1) {
      repeated.push(await tapAndMeasure(page, repeatedCards, 0));
      await page.waitForTimeout(450);
    }
    console.log('K4 premier toucher (froid) :', JSON.stringify(first));
    console.log('K4 toucher répété :', JSON.stringify(repeated));
    expect(median(first), 'médiane au premier toucher d’une catégorie ouverte').toBeLessThan(300);
    expect(median(repeated), 'médiane au toucher répété').toBeLessThan(150);
    expect(Math.max(...repeated), 'maximum au toucher répété').toBeLessThan(300);
  });

  test('réseau ralenti (800 ms sur les mp3) : aucun toucher muet > 400 ms', async ({ page, context }) => {
    test.skip(test.info().project.name !== 'iphone-13-safari-reel', 'condition réseau mesurée sur WebKit réel');
    await context.route('**/voix/**/*.mp3', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 800));
      await route.continue();
    });
    await openTalk(page);
    await page.locator('.talk-cat[data-cat="manger"]').click();
    await expect(page.locator('main .grid button.card[data-card-id]').filter({ visible: true }).first()).toBeVisible();
    await page.waitForTimeout(2500); // laisse le préchargement de la catégorie se faire
    const delays = await measureCategory(page, 'manger', 10, 80);
    console.log('K4 réseau ralenti (800 ms) :', JSON.stringify(delays));
    expect(Math.max(...delays), 'aucun toucher muet de plus de 400 ms').toBeLessThan(400);
  });
});
