// safari-reel.spec.mjs — Lot K (K0) : les quatre défauts vus sur le vrai iPhone d'Aziz.
// Le profil « iphone-13-safari-reel » simule 390 × 664 (barres de Safari visibles).
// Ces tests mesurent le vrai cadre, pas une capture d'écran : ils doivent d'abord échouer,
// puis rester verts après les corrections (K1 à K4).
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK } from './support.mjs';

const REEL = 'iphone-13-safari-reel';

// Mesure les rangées entièrement visibles dans la zone de défilement de la grille.
function rowsInGrid() {
  const grid = document.querySelector('main .grid');
  if (!grid) return { error: 'grille absente' };
  const box = grid.getBoundingClientRect();
  const cols = Number.parseInt(getComputedStyle(grid).getPropertyValue('--cols'), 10) || 3;
  const cards = [...grid.querySelectorAll('button.card[data-card-id]')].filter((el) => {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return style.visibility !== 'hidden' && style.display !== 'none' && rect.width > 0 && rect.height > 0;
  });
  const rows = new Map();
  for (const el of cards) {
    const rect = el.getBoundingClientRect();
    const key = Math.round(rect.top);
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push({
      top: rect.top,
      bottom: rect.bottom,
      inside: rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1,
      card: el,
    });
  }
  const full = [...rows.values()].filter((list) => list.length >= cols && list.every((item) => item.inside));
  return {
    cols,
    gridTop: Math.round(box.top),
    gridBottom: Math.round(box.bottom),
    viewport: window.innerHeight,
    fullRows: full.length,
    rows: [...rows.values()].map((list) => ({ count: list.length, inside: list.every((item) => item.inside), top: Math.round(list[0].top) })),
  };
}

// Chaque carte visible dans la grille : image décodée (ou pictogramme non vide) + libellé dans sa boîte.
function cardsLookWhole() {
  const grid = document.querySelector('main .grid');
  const box = grid.getBoundingClientRect();
  const faults = [];
  for (const el of grid.querySelectorAll('button.card[data-card-id]')) {
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const label = (el.querySelector('.label')?.textContent || '').trim();
    const img = el.querySelector('img');
    const picto = el.querySelector('.visual');
    const pictoText = (picto?.textContent || '').replace(/\s+/g, '');
    const pictoBg = picto ? getComputedStyle(picto).backgroundImage : 'none';
    const emojiText = (el.querySelector('.emoji')?.textContent || '').trim();
    const imageOk = (img && img.complete && img.naturalWidth > 0)
      || pictoText.length > 0
      || (pictoBg && pictoBg !== 'none')
      || emojiText.length > 0
      || Boolean(picto?.querySelector('svg'));
    const clippedTop = rect.top < box.top - 1;
    if (!label) faults.push({ id: el.dataset.cardId, why: 'libellé vide' });
    else if (!imageOk) faults.push({ id: el.dataset.cardId, why: 'image vide' });
    else if (clippedTop) faults.push({ id: el.dataset.cardId, why: `coupée en haut (${Math.round(rect.top)} < ${Math.round(box.top)})` });
  }
  return faults;
}

async function openTalk(page) {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.locator(HOME_TILE_TALK).dispatchEvent('click');
  await expect(page.locator('main .grid button.card').filter({ visible: true }).first()).toBeVisible({ timeout: 5000 });
}

async function tapNCards(page, n) {
  const cards = page.locator('main .grid button.card[data-card-id]').filter({ visible: true });
  const labels = [];
  for (let i = 0; i < n; i += 1) {
    const card = cards.nth(i);
    labels.push(((await card.locator('.label').textContent()) || '').trim());
    await card.click();
    await page.waitForTimeout(120);
  }
  return labels;
}

async function openCalmBubbles(page) {
  await page.locator('#calm').click();
  await expect(page.locator('.calm-overlay')).toBeVisible();
  // Le jeu démarre seul 400 ms après l'ouverture du coin calme.
  await expect.poll(() => page.locator('.calm-bubble').count(), { timeout: 8000 }).toBeGreaterThanOrEqual(3);
  // « Encore des bulles » redémarre le jeu si le compteur stagne.
  const encore = page.getByRole('button', { name: /Encore des bulles/ });
  if (await encore.count()) await encore.click();
  await expect.poll(() => page.locator('.calm-bubble').count(), { timeout: 8000 }).toBeGreaterThanOrEqual(3);
}

function bubblesInField() {
  const field = document.querySelector('.calm-field');
  if (!field) return { error: 'cadre des bulles absent', bubbles: [] };
  const box = field.getBoundingClientRect();
  const bubbles = [...field.querySelectorAll('.calm-bubble')].map((el) => {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      opacity: Number(style.opacity),
      inside: rect.left >= box.left - 1 && rect.right <= box.right + 1 && rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1,
      animation: style.animationName,
      transform: style.transform,
      top: Math.round(rect.top),
      bottom: Math.round(rect.bottom),
    };
  });
  return { field: { top: Math.round(box.top), bottom: Math.round(box.bottom) }, bubbles };
}

async function unlockParent(page) {
  await page.locator('#lock').focus();
  await page.keyboard.down('Space');
  await page.waitForTimeout(3100);
  await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
}

async function openLexique(page) {
  await unlockParent(page);
  await page.locator('.space-btn').filter({ hasText: 'Progrès' }).click();
  await expect(page.locator('#lexique')).toBeVisible({ timeout: 10_000 });
}

test.describe('Lot K — vrai Safari 390 × 664', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== REEL, 'mesure sur le profil iphone-13-safari-reel uniquement');
  });

  test('a — Parler au repos : au moins 3 rangées complètes', async ({ page }) => {
    await openTalk(page);
    const measure = await page.evaluate(rowsInGrid);
    console.log('K0 a — Parler au repos :', JSON.stringify(measure));
    expect(measure.fullRows, `rangées complètes : ${JSON.stringify(measure.rows)}`).toBeGreaterThanOrEqual(3);
  });

  test('b — Parler après 1 puis 3 cartes : 3 rangées et phrase lisible', async ({ page }) => {
    await openTalk(page);
    const one = await tapNCards(page, 1);
    let measure = await page.evaluate(rowsInGrid);
    console.log('K0 b — après 1 carte :', JSON.stringify(measure));
    expect(measure.fullRows, `1 carte : ${JSON.stringify(measure.rows)}`).toBeGreaterThanOrEqual(3);
    const stripOne = await page.locator('#strip-cards .label').allTextContents();
    expect(stripOne.join(' ')).toContain(one[0]);

    const three = await tapNCards(page, 3);
    measure = await page.evaluate(rowsInGrid);
    console.log('K0 b — après 3 cartes :', JSON.stringify(measure));
    expect(measure.fullRows, `3 cartes : ${JSON.stringify(measure.rows)}`).toBeGreaterThanOrEqual(3);
    const strip = await page.locator('#strip-cards .label').allTextContents();
    for (const word of three) expect(strip.join(' ')).toContain(word);
  });

  test('c — chaque carte visible a son image et son libellé, aucune coupée en haut', async ({ page }) => {
    await openTalk(page);
    const faults = await page.evaluate(cardsLookWhole);
    console.log('K0 c — cartes incomplètes :', JSON.stringify(faults));
    expect(faults).toEqual([]);
  });

  test('d — Bulles : 3 bulles visibles dans le cadre (clair, sombre, mouvement réduit)', async ({ page }) => {
    for (const variant of ['clair', 'sombre', 'reduit']) {
      if (variant === 'sombre') await page.emulateMedia({ colorScheme: 'dark' });
      if (variant === 'reduit') { await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' }); }
      await page.goto('/');
      await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
      await openCalmBubbles(page);
      const result = await page.evaluate(bubblesInField);
      console.log(`K0 d — bulles (${variant}) :`, JSON.stringify(result));
      const visible = result.bubbles.filter((bubble) => bubble.width > 0 && bubble.height > 0 && bubble.opacity > 0.5 && bubble.inside);
      expect(visible.length, `${variant} : ${JSON.stringify(result.bubbles)}`).toBeGreaterThanOrEqual(3);
      await page.locator('.calm-close').click();
    }
  });

  test('e — Lexique : ni liste de mots ni défilement au chargement', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
    await openLexique(page);
    const words = page.locator('#lexique .lexique-word');
    expect(await words.count(), 'aucune ligne de mot dans le DOM visible').toBe(0);
    const visibleWords = page.locator('#lexique .lexique-word').filter({ visible: true });
    expect(await visibleWords.count()).toBe(0);
    await expect(page.locator('#lexique .lexique-review-card')).toBeVisible();
    await expect(page.locator('[data-stat="status-relu-clinique"]')).toHaveCount(1);
    await expect(page.locator('[data-stat="status-relu-langue"]')).toHaveCount(1);
    await expect(page.locator('[data-stat="status-brouillon"]')).toHaveCount(1);
    const search = page.getByRole('button', { name: /Chercher un mot/ }).first();
    await expect(search).toBeVisible();
    const bottom = await search.evaluate((el) => el.getBoundingClientRect().bottom);
    const viewport = await page.evaluate(() => window.innerHeight);
    console.log('K0 e — bas du bouton Chercher :', bottom, 'sur', viewport);
    expect(bottom, 'le haut de l’écran tient sans défilement').toBeLessThanOrEqual(viewport);
  });
});
