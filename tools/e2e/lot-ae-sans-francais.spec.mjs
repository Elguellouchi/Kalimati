// Lot AE (v10.99) — en darija et en arabe, aucun mot de français ne reste à l'écran de l'enfant,
// et les dessins du puzzle sont bien peints (Chromium et WebKit, le moteur de l'iPhone).
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache } from './support.mjs';

// Lot AL (T01) : le profil « sans cache » (Chrome d'iPhone) jouait ces essais avec le cache.
test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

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
      await expect(target).toHaveCount(1); // Lot AL (T01) : une tuile disparue était sautée sans le dire
      await target.dispatchEvent('click');
      await expect(page.locator('body'), `${tile} ouvre son écran`).not.toHaveClass(/\bscreen-home\b/);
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

const openGame = (page, goal, lang = 'dr') => page.evaluate(async ([id, l]) => {
  const spaces = await import('/modules/spaces.js');
  const db = await import('/db.js');
  const widgets = await import('/modules/widgets.js');
  await (await import('/modules/visuals.js')).loadVisuals();
  widgets.markGameDemoSeen(id, { persist: false });
  document.getElementById('essai-jeu')?.remove();
  const holder = document.createElement('div');
  holder.id = 'essai-jeu';
  holder.style.cssText = 'position:fixed;inset:0;overflow:auto;z-index:9999;background:#fff';
  document.body.append(holder);
  spaces.createNavigator({ container: holder, state: { lang: l, parent: false, cards: await db.getAllCards(), onlyReviewed: false }, goHome() {}, renderAll() {}, renderAllTalk() {} }).openGoal(id);
}, [goal, lang]);

// Une pièce « vide » n'a que le dégradé du ciel : ni couleur franche, ni blanc pur.
const pieceHasDrawing = async (page, piece) => {
  const data = (await piece.screenshot()).toString('base64');
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const px = g.getImageData(8, 8, c.width - 16, c.height - 16).data;
    let n = 0;
    for (let i = 0; i < px.length; i += 4) { const low = Math.min(px[i], px[i + 1], px[i + 2]); if (low < 176 || low > 250) n += 1; }
    return n > px.length / 4 / 50;
  }, data);
};

for (const goal of ['B.2', 'B.14']) {
  test(`puzzle ${goal} : aucune pièce vide`, async ({ page }) => {
    await open(page, 'dr');
    await openGame(page, goal);
    const pieces = page.locator('#essai-jeu .puzzle-piece');
    await expect(pieces.first()).toBeVisible();
    const n = await pieces.count();
    expect(n).toBeGreaterThanOrEqual(4);
    for (let i = 0; i < n; i += 1) await expect.poll(() => pieceHasDrawing(page, pieces.nth(i)), { message: `pièce ${i + 1}` }).toBe(true);
  });
}

test('jeux : le pictogramme du mot, pas l’emoji du téléphone', async ({ page }) => {
  await open(page, 'dr');
  for (const goal of ['B.1', 'B.7', 'B.8', 'B.13', 'C.5', 'C.6', 'G.4']) {
    await openGame(page, goal);
    await expect(page.locator('#essai-jeu .visual :is(image, img)').first(), goal).toBeAttached();
    await page.waitForTimeout(300);
    expect(await page.locator('#essai-jeu .concept-visual text').count(), goal).toBe(0);
  }
});

test('« Trouve l’intrus » : au moins trois images, même au premier niveau', async ({ page }) => {
  await open(page, 'dr');
  await openGame(page, 'B.10');
  await expect.poll(() => page.locator('#essai-jeu .choices .choice').count()).toBeGreaterThanOrEqual(3);
});

for (const lang of ['dr', 'ar']) {
  test(`${lang} : une étape de la journée n’est jamais dite en français`, async ({ page }) => {
    await page.addInitScript(() => {
      window.dits = [];
      const fake = { speaking: false, pending: false, getVoices: () => [], resume() {}, cancel() {}, pause() {}, addEventListener() {}, removeEventListener() {}, speak(u) { window.dits.push(u.text); setTimeout(() => u.onend && u.onend(), 0); } };
      Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
      window.sons = []; // Lot AG : l'étape peut être dite entièrement par la voix enregistrée
      window.AudioContext = undefined; window.webkitAudioContext = undefined; // sinon le son part sans passer par Audio
      window.Audio = class { constructor(url = '') { this.src = url; } load() {} addEventListener() {} removeEventListener() {} play() { window.sons.push(this.src || ''); return Promise.reject(new Error('muet')); } pause() {} };
    });
    await open(page, lang);
    await page.evaluate(async () => {
      const { sayCard } = await import('/speech.js');
      const { getActiveLang } = await import('/modules/section-i18n.js');
      await sayCard({ id: 'step-x', fr: 'Faire le lit', dr: 'Nrettab', ar: 'نرتب النموسية', audios: {} }, getActiveLang());
    });
    const said = (await page.evaluate(() => window.dits)).filter((x) => x.trim());
    const sons = await page.evaluate(() => window.sons);
    expect(said.length + sons.length).toBeGreaterThan(0);
    expect(sons.join(' ')).not.toContain('voix/fr/');
    expect(said.join(' ')).not.toMatch(/[A-Za-z]{2}/);
  });
}
