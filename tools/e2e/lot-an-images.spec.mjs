// Lot AN — chaque mot montre son propre dessin, dans la vraie application, sur un profil neuf.
// AN-1 : les mots du lexique posés comme le fait le bouton de l'adulte, quatre dossiers relus carte par carte.
// AN-2 : un emoji ou un mot changés par la famille gardent leur image, et les trois styles d'images restent justes.
// AN-3 : sans internet, les nouveaux dessins s'affichent encore (Chromium seulement, décision D-2, voir offline.spec.mjs).
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { disableOfflineCache, HOME_TILE_TALK, SANS_CACHES, visibleCards, waitCachedApp } from './support.mjs';

const MOTS = JSON.parse(readFileSync(new URL('../../assets/images-mots.json', import.meta.url), 'utf8'));
const dessinDe = (cardId) => (MOTS[cardId.replace(/^[wc]-/, '')] || '').split('|')[0];

test.beforeEach(async ({ page }, info) => {
  if (info.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

// Pose tous les mots du lexique. `customized` : le mot est gardé par la famille, donc visible de l'enfant sans attendre la relecture.
async function poserLeLexique(page, changer = {}) {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.evaluate(async (parMot) => {
    const db = await import('/db.js');
    const { LEXIQUE } = await import('/modules/lexique-data.js');
    const { planLexiqueApplication } = await import('/modules/lexique-core.js');
    const { toutesLesPlaces } = await import('/modules/lexique-view.js');
    const cards = toutesLesPlaces(await db.getAllCards(), 4);
    const plan = planLexiqueApplication({ words: LEXIQUE.words, cards, cols: 4, revision: LEXIQUE.revision });
    const refaites = new Map(plan.changed.map((c) => [c.id, c]));
    await db.putCards([...cards.map((c) => refaites.get(c.id) || c), ...plan.additions].map((c) => (c.id.startsWith('w-')
      ? { ...c, ...(parMot[c.id] || {}), lexicon: { ...c.lexicon, customized: true } } : c)));
  }, changer);
  await page.reload();
}

async function ouvrirParler(page) {
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.locator(HOME_TILE_TALK).dispatchEvent('click');
  await expect(visibleCards(page).first()).toBeVisible({ timeout: 20_000 });
}

async function dossier(page, id) {
  await page.locator(`[data-cat="${id}"]`).first().dispatchEvent('click');
  await expect(page.locator(`main .grid button.card[data-card-id^="w-${id}-"]`).first()).toBeVisible();
  // Tout descendre une fois : les dessins se chargent quand on les approche.
  await page.evaluate(async () => {
    for (const carte of document.querySelectorAll('main .grid button.card')) { carte.scrollIntoView({ block: 'center' }); await new Promise((ok) => requestAnimationFrame(ok)); }
  });
  await expect.poll(() => page.$$eval('main .grid .visual img', (l) => l.every((i) => i.complete && i.naturalWidth > 0)), { timeout: 20_000 }).toBe(true);
  return page.$$eval('main .grid button.card', (l) => l.map((c) => ({
    id: c.dataset.cardId, src: c.querySelector('.visual img')?.getAttribute('src') || '', texte: c.querySelector('.visual')?.textContent.trim() || '',
  })));
}

test('AN-1 — quatre dossiers : chaque mot du lexique montre son dessin, et aucun ne se répète partout', async ({ page }) => {
  test.setTimeout(120_000);
  await poserLeLexique(page);
  await ouvrirParler(page);
  const vues = new Map();
  for (const id of ['animaux', 'actions', 'ecole', 'temps']) {
    const cartes = (await dossier(page, id)).filter((c) => c.id.startsWith('w-'));
    expect(cartes.length, id).toBeGreaterThan(15);
    for (const carte of cartes) {
      expect(carte.src, carte.id).toContain(dessinDe(carte.id));
      vues.set(carte.src, (vues.get(carte.src) || 0) + 1);
    }
  }
  expect(Math.max(...vues.values())).toBeLessThanOrEqual(2);
});

test('AN-2 — un emoji ou un mot changés par la famille restent, dans les trois styles d’images', async ({ page }) => {
  test.setTimeout(120_000);
  await poserLeLexique(page, {
    'w-animaux-chien': { emoji: '🦮' },
    'w-animaux-lapin': { labels: { fr: 'Ma peluche', dr: 'Ma peluche', ar: 'لعبتي' }, emoji: '🧸' },
  });
  for (const style of ['mulberry', 'openmoji', 'system']) {
    await page.evaluate(async (s) => { const { setVisualStyle } = await import('/modules/visuals.js'); await setVisualStyle(s); }, style);
    await page.reload();
    await ouvrirParler(page);
    const cartes = new Map((await dossier(page, 'animaux')).map((c) => [c.id, c]));
    const image = (id) => `${cartes.get(id).src} ${cartes.get(id).texte}`;
    expect(image('w-animaux-chien'), style).not.toContain(dessinDe('w-animaux-chien'));
    expect(image('w-animaux-chien'), style).toMatch(/1F9AE|1f9ae|🦮/);
    expect(image('w-animaux-lapin'), style).toMatch(/1F9F8|teddy|🧸/i);
    // Un mot sans emoji juste montre son dessin dans les trois styles, jamais l'emoji de la catégorie.
    expect(image('w-animaux-cigale'), style).toContain(dessinDe('w-animaux-cigale'));
    expect([...cartes.keys()].filter((id) => /1F43E|🐾/.test(image(id))), style).toEqual([]);
  }
});

test('AN-3 — sans internet, les dessins du lexique s’affichent', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'pixel-5-chromium', 'hors ligne : Chromium seulement (décision D-2)');
  test.setTimeout(180_000);
  await poserLeLexique(page);
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await waitCachedApp(page);
  // Les dessins se rangent après l'ouverture, sans la bloquer : on attend le dernier de la liste.
  const voulus = [...new Set(Object.values(MOTS).map((v) => `./assets/${v.split('|')[0]}`))];
  await expect.poll(() => page.evaluate(async (l) => { let manque = 0; for (const f of l) if (!(await caches.match(f, { ignoreSearch: true }))) manque += 1; return manque; }, voulus), { timeout: 120_000 }).toBe(0);
  await context.setOffline(true);
  await page.reload();
  await ouvrirParler(page);
  for (const id of ['nature', 'metiers']) {
    const cartes = (await dossier(page, id)).filter((c) => c.id.startsWith('w-'));
    for (const carte of cartes) expect(carte.src, carte.id).toContain(dessinDe(carte.id));
  }
});
