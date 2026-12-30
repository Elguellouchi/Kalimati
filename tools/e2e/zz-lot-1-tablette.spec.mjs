// Contrôle (jamais à fusionner) : l'essai permanent du lot 1, sur l'adresse de zz-adresse.mjs. Appareils vides, enfant inventé, aucun autre site demandé.
import { BASE } from './zz-adresse.mjs';
// Lot 1 (11.18), point 1.m (« Oui, ajoute-la », Aziz, 30/12/2026) : au premier mot, pendant la phrase et à l'effacement, rien ne change de place
// sous le doigt de l'enfant. Avant, sur tablette, la grille remontait de plus de la moitié de l'écran. Tout est mesuré dans un vrai navigateur.
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, openTalkGrid, stripCards, visibleCards } from './support.mjs';

// Chaque essai choisit lui-même la taille de l'écran : un navigateur de chaque famille suffit (Chrome et Safari), les deux autres types d'appareil mesureraient la même chose.
test.beforeEach(async ({ page }, testInfo) => {
  test.skip(!['pixel-5-chromium', 'iphone-13-webkit'].includes(testInfo.project.name), 'mesuré une fois avec Chrome, une fois avec Safari');
  const { host } = new URL(BASE); await page.context().route((u) => u.host !== host && /^https?:$/.test(u.protocol), (r) => r.abort());
  page.setDefaultTimeout(30_000); await page.emulateMedia({ reducedMotion: 'reduce' });
});
const juste = expect.configure({ soft: true }); // tout est mesuré, même après un écart
const regler = async (page, valeurs) => {
  await page.evaluate(async (l) => { const db = await import(new URL('db.js', location.href).href); for (const [k, v] of Object.entries(l)) await db.setSetting(k, v); }, valeurs);
  await page.reload(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible(); await page.locator(HOME_TILE_TALK).dispatchEvent('click'); await expect(visibleCards(page).first()).toBeVisible();
};
// Tout ce que l'enfant peut toucher, sauf ce qui dit la phrase elle-même : les mots de la barre, les suggestions, la barre des temps.
const places = (page) => page.evaluate(() => {
  const vues = {}; const n = {};
  // La barre des temps : sa place seule. Dedans, Nour quand la phrase est vide, « Hier, Maintenant, Après » ensuite.
  for (const el of document.querySelectorAll('.talk-start .card, .talk > .friend-banner, #morph-slot, .talk .grid button.card, .talk .talk-cat, .talk .quick-card, .talk .rail-chip, .talk-adult > summary, .home-grid button, .home-adult, #spaces .space-btn, .util-rail button, .strip-btn')) {
    const r = el.getBoundingClientRect(); if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
    const groupe = el.closest('.talk-start') ? 'départ' : el.closest('.friend-banner') ? 'ami' : el.id === 'morph-slot' ? 'barre des temps' : el.closest('.grid') ? 'grille' : el.closest('.talk-cat') ? 'onglets' : el.closest('.talk-rail') ? 'mots rapides' : el.closest('.oups-ligne') ? 'Oups' : el.closest('.talk-adult') ? 'options adultes' : el.closest('#spaces') ? 'menu du bas' : el.closest('.strip') ? 'barre' : el.closest('.util-rail') ? 'aides du haut' : 'accueil';
    n[groupe] = (n[groupe] || 0) + 1; vues[`${groupe}|${el.dataset.cardId || el.dataset.cat || el.id || el.dataset.space || n[groupe]}`] = [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10);
  }
  return vues;
});
// Ce qui a bougé entre deux moments, groupe par groupe, avec le plus grand écart. La croix de la barre arrive avec le premier mot : c'est voulu (1.i).
const ecarts = (a, b) => {
  const g = {};
  for (const cle of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (/^barre\|btn-(clear|back)$/.test(cle)) continue; const [groupe] = cle.split('|'); const [x, y] = [a[cle], b[cle]];
    const d = !x ? 'arrive' : !y ? 'part' : x.some((v, i) => Math.abs(v - y[i]) > 0.6) ? [y[0] - x[0], y[1] - x[1], y[2] - x[2], y[3] - x[3]].map((v) => Math.round(v)) : null; if (!d) continue;
    const e = g[groupe] = g[groupe] || { combien: 0, plus: d }; e.combien += 1; if (Array.isArray(d) && Array.isArray(e.plus) && Math.abs(d[1]) > Math.abs(e.plus[1])) e.plus = d;
  }
  return Object.entries(g).map(([k, { combien, plus }]) => `${k} ×${combien} ${Array.isArray(plus) ? `(→ ${plus[0]}, ↓ ${plus[1]}, taille ${plus[2]} × ${plus[3]})` : plus}`);
};
const toucher = async (page, id) => { const avant = await stripCards(page).count(); await page.locator(`.talk .grid button.card[data-card-id="${id}"]`).evaluate((el) => el.click()); await expect(stripCards(page)).toHaveCount(avant + 1); await page.waitForTimeout(420); }; // l'application ignore deux touchers trop proches
const bouton = async (page, id) => { await page.locator(id).evaluate((el) => el.click()); await page.waitForTimeout(150); };
const aller = async (page, cat) => { await page.locator(`.talk-cat[data-cat="${cat}"]`).evaluate((el) => el.click()); await expect(visibleCards(page).first()).toBeVisible(); await page.waitForTimeout(120); };

const TABLETTES = [[601, 962], [744, 1133], [768, 1024], [820, 1180], [962, 601], [1024, 768], [1133, 744], [1180, 820], [1366, 1024]];
const TELEPHONES = [[320, 568], [360, 640], [402, 874], [667, 375], [874, 402]];
const QUATRE = [[601, 962], [768, 1024], [1024, 768], [1180, 820]];
const LANGUES = [['darija et français', { lang: 'dr', darijaScript: 'arabe', twinLang: { a: 'dr', b: 'fr' } }], ['darija en lettres latines', { lang: 'dr', darijaScript: 'latin', twinLang: null }], ['arabe', { lang: 'ar', twinLang: null }], ['anglais', { lang: 'en', twinLang: null }], ['tamazight', { lang: 'tzm', twinLang: null }]];
// Le premier mot, d'autres mots, un retour, tout effacer, « ↩ », un nouveau départ ; puis un autre dossier, et le temps des verbes.
const parcours = async (page, dire, { long = false } = {}) => {
  let ici = await places(page); const etape = async (nom, faire) => { await faire(); await dire(nom, ecarts(ici, await places(page))); };
  await etape('premier mot, « Non »', () => toucher(page, 'c-base-non')); await etape('« Non » effacé', () => bouton(page, '#btn-back'));
  await etape('premier mot, « Je veux »', () => toucher(page, 'c-base-je-veux')); await etape('deuxième mot', () => toucher(page, 'c-base-encore'));
  await etape('✕ touché', () => bouton(page, '#btn-clear')); await etape('« ↩ » touché', () => bouton(page, '#btn-clear')); await etape('un mot enlevé', () => bouton(page, '#btn-back'));
  await aller(page, 'jouer'); ici = await places(page); await etape('dans « Jouer », une phrase longue', () => toucher(page, 'c-jouer-trampoline'));
  await etape('dans « Jouer », un mot enlevé', () => bouton(page, '#btn-back')); await etape('dans « Jouer », phrase vide', () => bouton(page, '#btn-back')); await etape('dans « Jouer », premier mot', () => toucher(page, 'c-jouer-trampoline'));
  if (!long) return;
  await etape('✕ touché', () => bouton(page, '#btn-clear')); await etape('« ↩ » parti tout seul', () => page.waitForTimeout(4300));
  const hier = page.locator('.coach-tense').first(); if (!await hier.count()) await toucher(page, 'c-jouer-trampoline'); if (!await hier.count()) return;
  await aller(page, 'actions'); ici = await places(page); await etape('« Hier » touché', () => hier.evaluate((el) => el.click())); await etape('un verbe à « Hier »', () => toucher(page, 'c-actions-manger'));
  await etape('à « Hier », ✕ touché', () => bouton(page, '#btn-clear')); await etape('« Hier » oublié après 4 secondes', () => page.waitForTimeout(4300));
};
const mesurer = async (page, nom, reglages, ecrans) => {
  await openTalkGrid(page); let premier = true;
  for (const [width, height] of ecrans) {
    await page.setViewportSize({ width, height }); await regler(page, reglages); await page.waitForTimeout(250);
    await parcours(page, async (quand, bouge) => juste(bouge, `${nom}, ${width} × ${height}, ${quand}`).toEqual([]), { long: premier }); premier = false;
  }
};
test('Lot 1 m — tablettes et ordinateur : aucune carte ne bouge, phrase vide, premier mot, phrase, effacement', async ({ page }) => { test.setTimeout(900_000); await mesurer(page, 'français', { lang: 'fr', twinLang: null }, TABLETTES); });
test('Lot 1 m — téléphones debout et couchés : aucune carte ne bouge non plus', async ({ page }) => { test.setTimeout(900_000); await mesurer(page, 'français', { lang: 'fr', twinLang: null }, TELEPHONES); });
test('Lot 1 m — darija, arabe, anglais, tamazight : aucune carte ne bouge', async ({ page }) => { test.setTimeout(900_000); for (const [nom, reglages] of LANGUES) await mesurer(page, nom, reglages, [[768, 1024], [1180, 820], [360, 640]]); });
test('Lot 1 m — « Simple », « Aide » et grand texte : aucune carte ne bouge', async ({ page }) => {
  test.setTimeout(900_000);
  for (const mode of ['simple', 'aide']) await mesurer(page, `façon « ${mode} »`, { lang: 'fr', twinLang: null, talkMode: mode }, [[768, 1024], [1180, 820]]);
  await page.evaluate(async () => (await import(new URL('modules/about.js', location.href).href)).applyLargeText(true)); await mesurer(page, 'grand texte', { lang: 'fr', twinLang: null, talkMode: 'coach' }, QUATRE);
  await expect(page.locator('html')).toHaveClass(/large-text/);
});
// Les six mots pour commencer (et « Attends ») : toujours à la même place, entiers, dans tous les dossiers et dans chaque langue.
test('Lot 1 m — les mots pour commencer se touchent depuis tous les dossiers, sans faire défiler', async ({ page }) => {
  test.setTimeout(900_000); await openTalkGrid(page); const SEPT = ['je-veux', 'oui', 'non', 'aide-moi', 'attends', 'encore', 'fini'].map((m) => `c-base-${m}`);
  const lire = () => page.evaluate((ids) => ids.map((id) => {
    const el = document.querySelector(`.rail-cards .quick-card[data-card-id="${id}"]`); if (!el) return `${id} absent`; const r = el.getBoundingClientRect(); const mot = el.querySelector('.label'); const dessus = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const zone = document.createRange(); zone.selectNodeContents(mot); const m = el.getBoundingClientRect(); const coupe = [...zone.getClientRects()].some((x) => x.width && (x.left < m.left || x.right > m.right || x.bottom > m.bottom + 1));
    return el.contains(dessus) && r.width >= 44 && r.height >= 44 && !coupe ? 'ok' : `${id} « ${mot.textContent} » ${Math.round(r.width)} × ${Math.round(r.height)}${coupe ? ' coupé' : ''}${el.contains(dessus) ? '' : ' caché'}`;
  }).filter((x) => x !== 'ok'), SEPT);
  for (const [nom, reglages] of [['français', { lang: 'fr', twinLang: null }], ...LANGUES]) for (const [width, height] of QUATRE) {
    await page.setViewportSize({ width, height }); await regler(page, reglages); for (const dossier of ['base', 'manger']) { await aller(page, dossier); juste(await lire(), `${nom}, ${width} × ${height}, dossier ${dossier}`).toEqual([]); }
    // La barre ne cache pas la grille : une rangée entière au moins reste à toucher dès l'ouverture.
    await aller(page, 'base'); const rangees = await page.evaluate(() => { const r = {}; for (const el of document.querySelectorAll('.talk .grid button.card[data-card-id]')) { if (el.style.visibility === 'hidden') continue; const b = el.getBoundingClientRect(); const libre = [b.top + 4, b.bottom - 4].every((y) => { const t = document.elementFromPoint(b.left + b.width / 2, y); return t && el.contains(t); }); (r[el.style.gridRow] ||= []).push(libre); } return Object.values(r).filter((l) => l.every(Boolean)).length; });
    juste(rangees, `${nom}, ${width} × ${height} : rangées entières à l'ouverture`).toBeGreaterThanOrEqual(height > width ? 2 : 1);
  }
});
// La phrase reste dans la barre sur l'accueil : l'effacer ne doit pas faire monter les tuiles.
test('Lot 1 m — sur l’accueil de l’enfant, effacer la phrase ne déplace aucune tuile', async ({ page }) => {
  await openTalkGrid(page);
  for (const [width, height] of [[360, 640], [402, 874], [768, 1024], [1180, 820]]) {
    await page.setViewportSize({ width, height }); await regler(page, { lang: 'fr', twinLang: null }); await toucher(page, 'c-base-je-veux'); await toucher(page, 'c-base-encore');
    await page.locator('#spaces [data-space="home"]').click(); await expect(page.locator('.home-grid')).toBeVisible(); await page.waitForTimeout(200); const ici = await places(page);
    await bouton(page, '#btn-back'); juste(ecarts(ici, await places(page)), `${width} × ${height}, un mot enlevé`).toEqual([]);
    await bouton(page, '#btn-back'); juste(ecarts(ici, await places(page)), `${width} × ${height}, phrase vide`).toEqual([]);
    // Un autre écran, puis l'accueil de nouveau : la place gardée est rendue.
    await page.locator('#spaces [data-space="home"]').click(); await page.waitForTimeout(150); expect.soft(await page.locator('#morph-slot').isVisible(), `${width} × ${height}, la place vide ne reste pas`).toBe(false);
  }
});
