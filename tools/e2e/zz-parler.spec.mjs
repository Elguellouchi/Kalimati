// Contrôle (jamais à fusionner) : l'essai permanent de Parler, sur l'adresse de zz-adresse.mjs. Appareils vides, aucun autre site demandé.
import { BASE } from './zz-adresse.mjs'; import fs from 'node:fs';
// parler-une-phrase.spec.mjs — 11.15, demande d'Aziz du 27/12/2026 : « Quand j'appuie sur je veux. Ça s'affiche deux fois en haut et en bas
// et la zone de choix devient trop retricis ». Le vrai écran Parler est mesuré, écran par écran, avant et après le premier mot :
//   1. la phrase est écrite une seule fois, dans la barre du haut ;
//   2. il reste assez de rangées de mots entières, qu'un doigt peut toucher ;
//   3. sur téléphone, aucune carte ne bouge quand la phrase commence. Tout cadre ajouté au-dessus de la grille ferait échouer cet essai.
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, SANS_CACHES, disableOfflineCache } from './support.mjs';

// [écran, largeur, hauteur, rangées entières exigées après « Je veux », marges de l'iPhone : haut, droite, bas, gauche]
const TELEPHONES = [
  ['petit iPhone', 320, 568, 2], ['petit Android', 360, 640, 3], ['iPhone SE', 375, 667, 3], ['iPhone, barres de Safari', 390, 664, 3], ['iPhone 13', 390, 844, 3, [47, 0, 34, 0]],
  ['iPhone 17, celui d’Aziz', 402, 874, 3, [62, 0, 34, 0]], ['grand iPhone', 440, 956, 3, [62, 0, 34, 0]], ['grand Android', 412, 915, 3, [24, 0, 24, 0]],
];
const AZIZ = TELEPHONES.find(([nom]) => nom.includes('Aziz'));
const COUCHES = [['iPhone 17 tenu de côté', 874, 402, 1, [0, 62, 21, 62]], ['iPhone SE tenu de côté', 667, 375, 1]];
const LARGES = [['iPad mini', 744, 1133, 2], ['iPad', 820, 1180, 2], ['iPad couché', 1180, 820, 1], ['ordinateur', 1280, 800, 1]];
const LANGUES = [['français', 'fr'], ['darija, lettres arabes', 'dr', { darijaScript: 'arabe' }], ['darija, lettres latines', 'dr', { darijaScript: 'latin' }], ['arabe', 'ar'], ['amazigh', 'zgh', { amazighScript: 'both' }], ['anglais', 'en'], ['allemand', 'de']];

// Dans la page : les rangées entières et touchables, la place de la première carte, et les endroits où la phrase est écrite hors de la barre.
function lireParler() {
  const boite = (el) => { if (!el) return null; const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 1 && r.height > 1 ? r : null; };
  // Vrai si le milieu de l'élément est à l'écran et que rien ne le couvre : c'est ce qu'un doigt touche.
  const touchable = (el, marge = 0) => { const r = boite(el); if (!r) return false; return [r.top + marge, r.top + r.height / 2, r.bottom - marge].every((y) => { const t = y >= 0 && y < innerHeight && document.elementFromPoint(r.left + r.width / 2, y); return Boolean(t && (el.contains(t) || t.contains(el))); }); };
  const grille = document.querySelector('main .grid');
  const rangees = new Map();
  for (const el of grille.querySelectorAll('button.card[data-card-id]')) {
    if (el.style.visibility === 'hidden') continue;
    const cle = getComputedStyle(el).gridRowStart;
    rangees.set(cle, [...(rangees.get(cle) || []), touchable(el, 4)]);
  }
  // Les petites voyelles de l'arabe ne comptent pas : « أُرِيدُ » et « أريد » sont le même mot à l'écran.
  const texte = (t) => t.replace(/[\u0640\u064B-\u065F\u0670]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const bande = [...document.querySelectorAll('#strip-cards .label')].map((n) => n.textContent.replace(/\s+/g, ' ').trim());
  const phrase = texte(bande.join(' '));
  const repetee = !phrase ? [] : [...document.querySelectorAll('body *')]
    .filter((el) => !el.closest('#strip, .grid, .talk-rail, .suggest-row, script, style') && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
    .filter((el) => texte(el.textContent).includes(phrase) && touchable(el)).map((el) => `${el.tagName}.${el.className} « ${el.textContent.trim()} »`);
  return { bande, repetee, entieres: [...rangees.values()].filter((r) => r.every(Boolean)).length, haut: Math.round(boite(grille.querySelector('button.card[data-card-id]')).top), defile: document.querySelector('.board-scroll').scrollTop + document.getElementById('view').scrollTop,
    deborde: document.documentElement.scrollWidth - document.documentElement.clientWidth };
}

test.beforeEach(async ({ page }, testInfo) => {
  const { host } = new URL(BASE); await page.context().route((u) => u.host !== host && /^https?:$/.test(u.protocol), (r) => r.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

const marges = (page, [haut, droite, bas, gauche] = [0, 0, 0, 0]) => page.evaluate((m) => Object.entries(m).forEach(([cote, n]) => document.documentElement.style.setProperty(`--safe-area-inset-${cote}`, `${n}px`)), { top: haut, right: droite, bottom: bas, left: gauche });
async function ouvrir(page, [, width, height, , bords]) {
  await page.setViewportSize({ width, height });
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 90_000 });
  expect(await page.evaluate(() => document.querySelector('meta[name="kalimati-version"]').content)).toBe(process.env.ZZ_NEUVE || 'v11.15');
  await marges(page, bords);
  await page.locator(HOME_TILE_TALK).dispatchEvent('click');
  await expect(page.locator('main .grid button.card[data-card-id="c-base-je-veux"]')).toBeAttached();
  await page.evaluate(() => document.fonts.ready);
}
const poserLeMot = async (page, id, n) => { await page.locator(`main .grid button.card[data-card-id="${id}"]`).first().click(); await expect(page.locator('#strip-cards button.card')).toHaveCount(n); };

// La phrase « Je veux », puis « Je veux jouer au trampoline », touchée pour de vrai.
async function verifier(page, ecran, nom, { bouge = false } = {}) {
  const [, , , exigees] = ecran;
  const vide = await page.evaluate(lireParler);
  await poserLeMot(page, 'c-base-je-veux', 1);
  const un = await page.evaluate(lireParler);
  expect.soft(un.repetee, `${nom} : « ${un.bande[0]} » est écrit une seule fois, dans la barre`).toEqual([]);
  expect.soft(un.entieres, `${nom} : rangées de mots entières et touchables après « Je veux »`).toBeGreaterThanOrEqual(exigees);
  await page.locator('.talk-cat[data-cat="jouer"]').click();
  await poserLeMot(page, 'c-jouer-trampoline', 2);
  const deux = await page.evaluate(lireParler);
  expect.soft(deux.repetee, `${nom} : « ${deux.bande.join(' ')} » est écrit une seule fois`).toEqual([]);
  expect.soft(deux.entieres, `${nom} : rangées après deux mots`).toBeGreaterThanOrEqual(Math.min(exigees, 2));
  for (const lu of [vide, un, deux]) expect.soft(lu.deborde, `${nom} : rien ne dépasse de l’écran`).toBeLessThanOrEqual(1);
  if (!bouge) expect.soft([un.haut, deux.haut + deux.defile], `${nom} : la première rangée reste à la même place quand la phrase commence`).toEqual([vide.haut, vide.haut]);
  return { vide, un, deux };
}

test('une phrase a — téléphones tenus droit : phrase écrite une fois, trois rangées de mots, aucune carte ne bouge', async ({ page }) => {
  test.setTimeout(400_000);
  for (const ecran of TELEPHONES) {
    await ouvrir(page, ecran);
    const { vide, un } = await verifier(page, ecran, ecran[0]);
    expect.soft(un.entieres, `${ecran[0]} : le premier mot n’enlève aucune rangée`).toBeGreaterThanOrEqual(vide.entieres);
  }
});

test('une phrase b — tablettes, ordinateur et téléphones tenus de côté : phrase écrite une fois, des mots à toucher', async ({ page }) => {
  test.setTimeout(400_000);
  for (const ecran of COUCHES) { await ouvrir(page, ecran); await verifier(page, ecran, ecran[0]); }
  for (const ecran of LARGES) { await ouvrir(page, ecran); await verifier(page, ecran, ecran[0], { bouge: true }); }
});

test('une phrase c — dans la langue de l’enfant, sens de lecture compris', async ({ page }) => {
  test.setTimeout(600_000); // 21 ouvertures : une minute et demie sur une machine chargée
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  for (const [nom, lang, reglages = {}] of LANGUES) {
    await page.evaluate(async (valeurs) => { const db = await import(new URL('db.js', location.href).href); for (const [cle, valeur] of Object.entries(valeurs)) await db.setSetting(cle, valeur); }, { lang, ...reglages });
    for (const ecran of [AZIZ, COUCHES[0], LARGES[1]]) { await ouvrir(page, ecran); await verifier(page, ecran, `${nom}, ${ecran[0]}`, { bouge: ecran === LARGES[1] }); }
  }
});

test('une phrase d — dire, effacer, remettre et « Je montre » : tout se fait depuis la barre', async ({ page }) => {
  await ouvrir(page, AZIZ);
  await poserLeMot(page, 'c-base-je-veux', 1);
  for (const id of ['btn-play', 'btn-back', 'btn-clear']) { const r = await page.locator(`#${id}`).boundingBox(); expect(Math.min(r.width, r.height), id).toBeGreaterThanOrEqual(44); }
  await page.locator('#btn-play').click();
  await page.locator('#btn-clear').click();
  await expect(page.locator('#strip-cards button.card')).toHaveCount(0);
  await page.locator('#btn-clear').click(); // le même bouton remet la phrase pendant 4 secondes
  await expect(page.locator('#strip-cards button.card')).toHaveCount(1);
  // « Je montre » : l'adulte montre des mots ; la phrase de l'enfant n'est pas recopiée là non plus.
  await page.locator('.talk-adult > summary').click();
  await page.locator('.model-toggle').click();
  await expect(page.locator('.talk.modeling')).toBeVisible();
  expect((await page.evaluate(lireParler)).repetee).toEqual([]);
});

test('une phrase e — sans Internet : le message est écrit une fois, Toilettes, Pause et Aide gardent leurs mots', async ({ page }) => {
  for (const ecran of [TELEPHONES[0], AZIZ, COUCHES[0]]) {
    await ouvrir(page, ecran);
    await page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }); window.dispatchEvent(new Event('offline')); });
    await expect(page.locator('#offline-banner')).toBeVisible(); await expect(page.locator('#net-pill')).toBeHidden();
    for (const id of ['toilet', 'kid-pause', 'kid-aide']) expect((await page.locator(`#${id}`).boundingBox()).width, `${ecran[0]} : ${id}`).toBeGreaterThanOrEqual(54);
  }
});

test('une phrase f — le bouton de la barre des temps écrit la phrase seulement quand elle dit plus que la barre', async ({ page }) => {
  await ouvrir(page, LARGES[1]);
  await poserLeMot(page, 'c-base-je-veux', 1);
  const bouton = page.locator('#morph-slot .coach-sentence');
  await expect(bouton).toHaveText('🔊 Dire la phrase');
  await page.locator('.talk-cat[data-cat="manger"]').click(); await poserLeMot(page, 'c-manger-pain', 2);
  await expect(bouton).toHaveText('🔊 Dire la phrase');
  await page.locator('.talk-cat[data-cat="jouer"]').click(); await poserLeMot(page, 'c-jouer-dessin-anime', 3);
  await expect(bouton).toHaveText('🔊 Je veux manger du pain et regarder le dessin animé');
  // Téléphone tourné pendant la phrase : la même pastille passe sur la ligne des onglets, puis revient.
  await page.setViewportSize({ width: 402, height: 874 });
  await expect(page.locator('.talk-cats > .coach-inline')).toHaveCount(1); await expect(page.locator('#morph-slot')).toBeHidden();
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(page.locator('.talk-cats > .coach-inline')).toHaveCount(0); await expect(bouton).toBeVisible();
});

test('images : iPhone d’Aziz, « Je veux » en français et en darija', async ({ browser, browserName }) => {
  test.skip(browserName !== 'webkit'); test.setTimeout(300_000); fs.mkdirSync('/tmp/images', { recursive: true }); const { host } = new URL(BASE);
  for (const [nom, lang] of [['francais', 'fr'], ['darija', 'dr']]) {
    const contexte = await browser.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, baseURL: BASE, reducedMotion: 'reduce' }); await contexte.route((u) => u.host !== host && /^https?:$/.test(u.protocol), (r) => r.abort());
    const page = await contexte.newPage(); await page.goto('/'); await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 90_000 }); await page.evaluate(async (l) => { const db = await import(new URL('db.js', location.href).href); await db.setSetting('lang', l); if (l === 'dr') await db.setSetting('darijaScript', 'arabe'); }, lang);
    await ouvrir(page, AZIZ); await poserLeMot(page, 'c-base-je-veux', 1); await page.waitForTimeout(3000); const lu = await page.evaluate(lireParler); console.log('LIGNE', nom, JSON.stringify(lu)); expect(lu.repetee).toEqual([]); expect(lu.entieres).toBeGreaterThanOrEqual(3);
    await page.screenshot({ path: `/tmp/images/en-ligne-${nom}.png` }); await contexte.close();
  }
});
