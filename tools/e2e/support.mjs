// Aides communes des tests E2E (Lot 0, L0-03). Elles ouvrent la vraie application sur le serveur
// local tools/serve.mjs et touchent les vraies cartes : aucun bouchon, aucun code d'exemple.
import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';

// Le nom du troisième profil de playwright.config.js : un Chromium où le cache hors ligne n'existe pas.
export const SANS_CACHES = 'chromium-sans-caches';

// Appareil D2 du cahier (Chrome sur iPhone) : ni window.caches, ni service worker qui s'installe.
// L'application doit quand même fonctionner : modules/app-update.js attrape déjà l'échec de register().
export function disableOfflineCache() {
  Object.defineProperty(window, 'caches', { configurable: true, get: () => undefined });
  if (navigator.serviceWorker) navigator.serviceWorker.register = () => Promise.reject(new TypeError('service worker indisponible'));
}

export const HOME_TILE_TALK = '.home-grid .tile-talk';
export const visibleCards = (page) => page.locator('main .grid button.card').filter({ visible: true });
export const stripCards = (page) => page.locator('#strip-cards button.card');

export const gridCardIds = (page) => page.$$eval('main .grid button.card', (els) => els.map((el) => el.dataset.cardId));

// Ouvrir l'application puis entrer dans l'espace Parler : renvoie le temps mesuré, en millisecondes.
export async function openTalkGrid(page, path = '/') {
  const start = Date.now();
  await page.goto(path);
  const loaded = Date.now();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  const homeVisible = Date.now();
  await page.locator(HOME_TILE_TALK).dispatchEvent('click');
  const clicked = Date.now();
  await expect(visibleCards(page).first()).toBeVisible({ timeout: 3000 });
  const elapsed = Date.now() - start;
  console.log(`ouverture : navigation ${loaded - start} ms, accueil ${homeVisible - loaded} ms, toucher ${clicked - homeVisible} ms, grille ${Date.now() - clicked} ms`);
  return elapsed;
}

export const openTrialTalkGrid = (page) => openTalkGrid(page, '/essai/');

// Lot AL (T03) : le vrai nom trouvé, quelle que soit la version. Avec un numéro écrit en dur, « aucun cache d'essai »
// restait vrai pour toujours après un changement de version.
export async function trialCacheName(page) {
  return page.evaluate(async () =>
    (await caches.keys()).find((name) => /^kalimati-essai-v\d/.test(name)) || null);
}

// Ouvrir le mode adulte au clavier. Lot AL (T03) : on garde la touche jusqu'à ce que le cadenas soit vraiment ouvert.
// Avec une durée fixe (3,1 s pour un appui de 3 s), un navigateur chargé relâchait trop tôt et le test criait à tort.
export async function unlockParent(page) {
  await page.locator('#lock').focus();
  await page.keyboard.down('Space');
  try {
    await expect(page.locator('body')).toHaveClass(/\bparent\b/, { timeout: 10_000 });
  } finally {
    await page.keyboard.up('Space');
  }
}

// Règle « aucun rouge » : vrai si la couleur rendue par le navigateur est un rouge (teinte à 18° près, vraie couleur).
// Lot AL (T03) : l'ancienne règle ne voyait que les rouges très vifs ; #C0392B, #B3261E ou #E57373 passaient.
// Pêche, ambre et prune, les couleurs d'attention de Kalimati, ne sont pas des rouges. Une couleur illisible est une erreur.
export function estRouge(couleur) {
  const texte = String(couleur || '').trim();
  const entier = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(texte);
  const relatif = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/.exec(texte);
  const lu = entier || relatif;
  if (!lu) throw new Error(`couleur illisible : « ${texte} »`);
  if (lu[4] !== undefined && Number.parseFloat(lu[4]) === 0) return false; // transparent
  const [r, g, b] = lu.slice(1, 4).map((valeur) => Number(valeur) / (entier ? 255 : 1));
  const max = Math.max(r, g, b);
  const ecart = max - Math.min(r, g, b);
  if (max !== r || ecart === 0) return false;
  const teinte = 60 * ((g - b) / ecart); // 0° = rouge pur, négatif vers le rose, positif vers l'orange
  return Math.abs(teinte) <= 18 && ecart / max >= 0.35 && max >= 0.35;
}

export async function installMainWorkerFixture(page, source, label = 'main') {
  const localRoot = fileURLToPath(new URL('../../', import.meta.url));
  const root = process.env.SERVE_ROOT
    ? path.resolve(process.env.SERVE_ROOT)
    : path.resolve(localRoot, '..', `${path.basename(localRoot)}-e2e`, '_site');
  const filename = `g0.main-worker-fixture-${process.pid}-${label}.js`;
  const fixturePath = path.join(root, filename);
  const fixtureUrl = `/${filename}`;
  const cleanup = () => rmSync(fixturePath, { force: true });
  writeFileSync(fixturePath, source);
  try {
    // Le vrai sw.js ne s'installe pas pendant cet essai : il prendrait la place de celui qu'on étudie à l'ouverture suivante (11.13).
    await page.addInitScript(() => {
      const register = navigator.serviceWorker.register.bind(navigator.serviceWorker);
      navigator.serviceWorker.register = (url, options) => (new URL(url, location.href).pathname === '/sw.js' ? Promise.reject(new TypeError('sw.js mis de côté pour cet essai')) : register(url, options));
    });
    await page.goto('/');
    await page.evaluate(async (url) => {
      await navigator.serviceWorker.register(url, { scope: '/' });
    }, fixtureUrl);
    await expect.poll(() => page.evaluate(async (url) => {
      const registration = await navigator.serviceWorker.getRegistration('/');
      return Boolean(
        registration?.waiting?.scriptURL.endsWith(url)
        || registration?.active?.scriptURL.endsWith(url),
      );
    }, fixtureUrl), { timeout: 30_000 }).toBe(true);
    await page.evaluate(async (url) => {
      const registration = await navigator.serviceWorker.getRegistration('/');
      if (registration?.waiting?.scriptURL.endsWith(url)) {
        registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    }, fixtureUrl);
    await expect.poll(() => page.evaluate(async (url) =>
      (await navigator.serviceWorker.getRegistration('/'))?.active?.scriptURL.endsWith(url) || false,
    fixtureUrl), { timeout: 30_000 }).toBe(true);
    await page.reload();
    await expect.poll(() => page.evaluate((url) =>
      navigator.serviceWorker.controller?.scriptURL.endsWith(url) || false,
    fixtureUrl), { timeout: 20_000 }).toBe(true);
    return cleanup;
  } catch (error) {
    cleanup();
    throw error;
  }
}

// Toucher trois cartes du tableau et rendre leurs identifiants, dans l'ordre.
export async function tapThreeCards(page) {
  const cards = visibleCards(page);
  await expect(cards.nth(2)).toBeVisible(); // trois cartes au moins dans le tableau
  const picked = [];
  for (let i = 0; i < 3; i += 1) {
    const card = cards.nth(i);
    picked.push(await card.getAttribute('data-card-id'));
    await card.click();
    await page.waitForTimeout(150); // la bande de phrase s'affiche après le toucher
  }
  return picked;
}

// Le service worker a-t-il gardé l'application dans son cache ? (scénario « réseau coupé »)
export async function waitCachedApp(page) {
  await expect.poll(async () => page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg || !reg.active) return 'pas de service worker actif';
    const main = (await caches.keys()).find((key) => /^kalimati(?:-essai)?-v\d/.test(key));
    if (!main) return 'pas de cache principal';
    const cache = await caches.open(main);
    const [html, js] = await Promise.all([cache.match('./index.html'), cache.match('./app.js')]);
    return html && js ? `cache ${main} prêt` : 'cache incomplet';
  }), { timeout: 20_000 }).toMatch(/prêt/);
}

// Lot AL (T02-31) : ouvrir un jeu depuis Progrès et lire ses essais. Ces aides étaient recopiées dans trois fichiers.
const SECTIONS = {
  B: 'B. Performance visuelle',
  C: 'C. Langage réceptif',
  G: 'G. Dénomination',
  H: 'H. Intraverbal',
  Q: 'Q. Lecture',
  R: 'R. Mathématiques',
  T: 'T. Orthographe',
};
// Un jeu qui plante est remplacé par une phrase d'excuse posée seule dans .exercise-body (spaces.js, mount). L'ancien contrôle
// cherchait « Exercice indisponible », un texte qui n'est plus jamais écrit : un jeu cassé passait pour ouvert.
export async function expectJeuOuvert(page) {
  await expect(page.locator('.exercise-body > :not(p.note)').first()).toBeVisible();
  await expect(page.locator('.exercise-body > p.note')).toHaveCount(0);
}
export async function openGoal(page, goalId) {
  const space = page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' });
  await space.click();
  const all = page.locator('.goal-filter[data-filter="all"]');
  await expect(all).toBeVisible();
  await all.click();
  const section = page.locator('details.dash-section').filter({ hasText: SECTIONS[goalId[0]] });
  await expect(section).toBeVisible();
  if (await section.getAttribute('open') === null) await section.locator('summary').click();
  const exactId = new RegExp(`^${goalId.replace('.', '\\.')}$`);
  const row = section.locator('.dash-row').filter({ has: page.locator('strong', { hasText: exactId }) });
  await expect(row).toBeVisible();
  await row.click();
  await expect(page.locator('.exercise-body')).toBeVisible();
  await expect(page.locator('.level-bar')).toBeVisible();
  // L Q-04 : chaque jeu traité affiche le menu Palier, en ligne comme hors ligne.
  await expect(page.locator('.level-bar select[aria-label="Paliers"]')).toBeVisible();
  await expect(page.locator('.level-bar .level-not-following')).toHaveCount(0);
  await expectJeuOuvert(page);
}
export async function trialsOf(page, goalId) {
  return page.evaluate(async (id) => {
    const db = await import(new URL('db.js', location.href).href);
    const rows = await db.getTrialsOf(id);
    return rows.sort((a, b) => (a.ts || 0) - (b.ts || 0)).map((t) => ({
      result: t.result, prompt: t.prompt, item: t.item, meta: t.meta || {},
    }));
  }, goalId);
}

// 11.21 : en darija écrite en lettres latines, un mot en lettres latines n'est plus une preuve de français. Le lecteur rend « vrai » si :
// l'écran pouvait encore écrire ce texte en darija, un mot est resté en lettres arabes (une lettre ou une syllabe à lire a le droit d'y être),
// un petit mot du français est là, qu'aucun mot de la darija n'écrit pareil, ou un nom français que les jeux savent écrire autrement (« … m3a lunettes »).
// En lettres latines, l'écran colle « l- » à son mot (signe invisible U+2060) pour qu'il ne finisse jamais une ligne. Le reste du texte est comparé tel quel.
export const texteColle = (texte) => new RegExp(`^\\s*${texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/-/g, '-\u2060?').replace(/\s+/g, '\\s+')}\\s*$`);
export const poserLecteurLatin = (page, { arabeAdmis = false } = {}) => page.evaluate(async (admis) => {
  const [{ texteEcran, ecritParLEcran }, { chargerEcritureLatine }] = [await import('/modules/ecran-arabe.js'), await import('/modules/ecriture-latine.js')];
  await chargerEcritureLatine();
  const PETITS = /(?<![\p{L}\d’'])(?:des|du|une?|est|sont|pour|avec|sans|dans|sur|sous|vous|votre|vos|nous|notre|nos|je|tu|il|elle|ils|elles|aux?|et|ou(?! wla i)|pas|ne|qui|que|quoi|cette|cet?|mon|ton|son|mes|tes|ses|très|bien|mots?|voix|images?|enfant|jour|jouer|dire|parler|toucher|touchez|choisir|choisissez|écoutez|regardez|fermer|ouvrir|terminé|encore|suivant|retour)(?![\p{L}\d’'])/iu;
  const [{ GAME_WORDS_DR }, { MOTS_LATINS }] = [await import('/modules/game-words-dr.js'), await import('/modules/section-i18n-dr-latin.js')];
  const mots = (t) => String(t).toLowerCase().match(/[\p{L}\d’']+/gu) || [];
  const darija = new Set([...MOTS_LATINS.split('|').flatMap((x) => mots(x.slice(x.indexOf(' ')))), ...Object.values(GAME_WORDS_DR).flatMap((x) => mots(x[1]))]);
  const noms = new Set(Object.keys(GAME_WORDS_DR).filter((x) => /^\p{L}{4,}$/u.test(x) && !darija.has(x)));
  const connus = new Map();
  window.pasEncoreDarija = (texte) => {
    const t = String(texte ?? '').trim(); if (!/\p{L}{2}/u.test(t)) return false;
    if (!connus.has(t)) connus.set(t, (!ecritParLEcran(t) && texteEcran(t) !== t) || (!admis && /[\u0621-\u064A]{3,}/.test(t)) || PETITS.test(t) || mots(t).some((m) => noms.has(m)));
    return connus.get(t);
  };
}, arabeAdmis);
