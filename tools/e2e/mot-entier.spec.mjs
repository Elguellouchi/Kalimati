// 11.11 : dans la barre de Parler, chaque mot est écrit en entier. Le grand cadre « Ta phrase » est caché sur un téléphone court : la barre est alors
// le seul endroit où l'enfant voit sa phrase. Tous les mots de Kalimati et leurs formes sont posés, langue par langue, et mesurés dans le navigateur.
// Le journal du test donne le nombre de mots coupés avec les cartes d'avant (toutes la même largeur) et avec celles d'aujourd'hui.
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, SANS_CACHES, disableOfflineCache, visibleCards } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

const ECRITURES = [
  ['français', 'fr'], ['darija, lettres arabes', 'dr', { darijaScript: 'arabe' }], ['darija, lettres latines', 'dr', { darijaScript: 'latin' }], ['arabe', 'ar'],
  ...['shi', 'tzm', 'rif', 'zgh'].map((lang) => [`amazigh ${lang}, deux écritures`, lang, { amazighScript: 'both' }]),
  ['amazigh zgh, lettres latines', 'zgh', { amazighScript: 'latin' }], ['amazigh zgh, tifinagh', 'zgh', { amazighScript: 'tifinagh' }],
  ['anglais', 'en'], ['espagnol', 'es'], ['allemand', 'de'], ['italien', 'it'], ['portugais', 'pt'], ['néerlandais', 'nl'], ['turc', 'tr'], ['chinois', 'zh'],
];

async function ouvrir(page, lang, reglages = {}) {
  await page.evaluate(async ({ lang: code, reglages: autres }) => {
    const db = await import(new URL('db.js', location.href).href);
    await db.setSetting('lang', code);
    for (const [cle, valeur] of Object.entries(autres)) await db.setSetting(cle, valeur);
  }, { lang, reglages });
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.locator(HOME_TILE_TALK).dispatchEvent('click');
  await visibleCards(page).first().click();
  await expect(page.locator('#strip-cards button.card')).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
}

// Pose tous les mots dans la vraie barre, avec la vraie carte, et rend ceux qui ne se lisent pas en entier.
const mesurer = (page, lang) => page.evaluate(async (code) => {
  const charger = (p) => import(new URL(p, location.href).href);
  const [{ defaultCards }, { LEXIQUE }, { planLexiqueApplication }, L, { inflectStrip }, { motsDeLaPhrase }, { ecrireEnEntier }, { arabicText }, db] = await Promise.all([
    charger('data.js'), charger('modules/lexique-data.js'), charger('modules/lexique-core.js'), charger('modules/languages.js'), charger('modules/morphology.js'),
    charger('modules/phrase-enfant.js'), charger('modules/mot-entier.js'), charger('modules/ecran-arabe.js'), charger('db.js')]);
  const scriptMode = (await db.getSetting('amazighScript')) || 'both';
  const base = defaultCards();
  const cartes = [...new Map([...base, ...planLexiqueApplication({ words: LEXIQUE.words, cards: base, cols: 4 }).additions.map((a) => a.card || a)].map((c) => [c.id, c])).values()];
  const amazigh = L.isAmazighLang(code);
  const label = (card, l) => { const mot = L.cardWord(card, l, { scriptMode }); return l === 'ar' && !L.hasWord(card, l) ? arabicText(card.fr, l) || mot : mot; };
  const textes = new Set(cartes.map((c) => label(c, code)));
  const phrase = (cards, tense) => { const strip = cards.map((card) => ({ card, lang: code })); motsDeLaPhrase(strip, inflectStrip(strip, { tense, lang: amazigh ? code : null, scriptMode }), label).forEach((mot) => mot && textes.add(mot)); };
  if (code === 'fr' || code === 'dr' || amazigh) {
    const veux = cartes.find((c) => c.fr === 'Je veux'); const sujets = cartes.filter((c) => ['Moi', 'Papa', 'Maman'].includes(c.fr));
    for (const carte of cartes) for (const temps of ['present', 'past', 'future']) { phrase([veux, carte], temps); if (carte.gram === 'verb') for (const sujet of sujets) phrase([sujet, carte], temps); }
  }
  const barre = document.getElementById('strip-cards'); const modele = barre.querySelector('button.card'); const place = barre.clientWidth;
  modele.querySelector('.visual')?.replaceChildren();
  const poser = (avant) => [...textes].map((texte) => {
    const carte = modele.cloneNode(true); const mot = carte.querySelector('.label'); const propre = String(texte).replace(/\s*([?!:])/g, '\u00A0$1'); // comme fillLabel (app.js)
    const parts = amazigh && scriptMode === 'both' ? propre.split(' · ') : [];
    if (parts.length === 2) { const bas = document.createElement('span'); bas.className = 'label-tif'; bas.textContent = parts[1]; mot.replaceChildren(parts[0], bas); } else mot.textContent = propre;
    if (!avant) ecrireEnEntier(mot);
    return carte;
  });
  const coupe = (carte) => {
    const mot = carte.querySelector('.label'); const boite = mot.getBoundingClientRect(); const style = getComputedStyle(mot);
    const zone = document.createRange(); zone.selectNodeContents(mot); const traits = [...zone.getClientRects()].filter((r) => r.width > 0.5);
    const hauts = []; for (const r of traits) if (!hauts.some((y) => Math.abs(y - r.top) < 4)) hauts.push(r.top);
    const large = traits.some((r) => r.left < boite.left - 1 || r.right > boite.right + 1);
    const interligne = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.1;
    return large || hauts.length > 2 || (!mot.classList.contains('amz') && boite.height + 2 < hauts.length * interligne) || boite.bottom > carte.getBoundingClientRect().bottom + 1;
  };
  const compter = (avant) => { barre.replaceChildren(...poser(avant)); const cartesPosees = [...barre.children]; return { coupes: cartesPosees.filter(coupe).map((c) => c.querySelector('.label').textContent), larges: Math.max(...cartesPosees.map((c) => c.offsetWidth)), hauteurs: [...new Set(cartesPosees.map((c) => c.offsetHeight))] }; };
  const ancien = document.createElement('style'); // les cartes d'avant la 11.11
  ancien.textContent = '@media (min-width: 601px) { :root .top #strip-cards > .card.small { width: 46px !important; min-width: 0 !important; } } @media (max-width: 600px) { :root .top #strip-cards > .card.small { width: 50px !important; min-width: 0 !important; } } :root .top .strip-cards .card.small .label:not(.amz) { max-height: 2.6em; }';
  document.head.append(ancien); const avant = compter(true); ancien.remove(); const apres = compter(false);
  return { mots: textes.size, place, avant, apres };
}, lang);

for (const [i, moitie] of [ECRITURES.slice(0, 10), ECRITURES.slice(10)].entries()) {
  test(`mot entier ${i ? 'b' : 'a'} — la barre de Parler ne coupe aucun mot : ${moitie.map(([nom]) => nom).join(' ; ')}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 320, height: 568 }); // le plus étroit et le plus court
    await page.goto('/');
    await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
    for (const [nom, lang, reglages] of moitie) {
      await ouvrir(page, lang, reglages);
      const { mots, place, avant, apres } = await mesurer(page, lang);
      console.log(`MOTS COUPÉS ${nom} : ${mots} mots et formes, avant ${avant.coupes.length}, après ${apres.coupes.length}, carte la plus large ${apres.larges} sur ${place} points${apres.coupes.length ? `, restent : ${apres.coupes.slice(0, 12).join(' | ')}` : ''}`);
      expect(mots, nom).toBeGreaterThan(900);
      expect.soft(apres.coupes, `${nom} : mots coupés`).toEqual([]);
      expect.soft(apres.hauteurs, `${nom} : toutes les cartes gardent la même hauteur`).toEqual(avant.hauteurs);
    }
  });
}

test('mot entier c — « Je veux jouer au trampoline » : mot entier, dernier mot visible, grille à la même place, mots rapides entiers', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  for (const [width, height] of [[320, 568], [360, 640], [375, 667], [390, 844], [820, 1180]]) {
    await page.setViewportSize({ width, height });
    await ouvrir(page, 'fr');
    const lieu = `${width} × ${height}`;
    const vu = await page.evaluate(async () => {
      const charger = (p) => import(new URL(p, location.href).href);
      const { ecrireEnEntier } = await charger('modules/mot-entier.js');
      const barre = document.getElementById('strip-cards'); const grille = document.querySelector('.talk .grid'); const premiere = barre.querySelector('button.card');
      const haut = () => [Math.round(document.querySelector('.top').getBoundingClientRect().height), Math.round(grille.getBoundingClientRect().top)];
      const une = haut();
      const cartes = ['je veux', 'jouer au trampoline'].map((texte) => { const carte = premiere.cloneNode(true); const mot = carte.querySelector('.label'); mot.textContent = texte; ecrireEnEntier(mot); return carte; });
      barre.replaceChildren(...cartes); const derniere = cartes[1]; barre.scrollLeft = derniere.offsetLeft + derniere.offsetWidth - barre.clientWidth + 6;
      const [a, b] = [barre.getBoundingClientRect(), derniere.getBoundingClientRect()];
      const rapides = [...document.querySelectorAll('.rail-cards .label')].filter((mot) => mot.getClientRects().length).filter((mot) => { const zone = document.createRange(); zone.selectNodeContents(mot); const m = mot.getBoundingClientRect(); return [...zone.getClientRects()].some((r) => r.right > m.right + 1 || r.left < m.left - 1); }).map((mot) => mot.textContent);
      return { memePlace: JSON.stringify(une) === JSON.stringify(haut()), visible: b.left >= a.left - 1 && b.right <= a.right + 1, lignes: [...derniere.querySelectorAll('.ligne')].map((l) => [l.textContent, l.scrollWidth <= l.clientWidth + 1]), rapides, deborde: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    expect.soft(vu.lignes, lieu).toEqual([['jouer au', true], ['trampoline', true]]);
    expect.soft(vu.memePlace, `${lieu} : la grille ne bouge pas`).toBe(true);
    expect.soft(vu.visible, `${lieu} : le dernier mot se voit en entier`).toBe(true);
    expect.soft(vu.rapides, `${lieu} : mots rapides coupés`).toEqual([]);
    expect.soft(vu.deborde, `${lieu} : rien ne dépasse de l’écran`).toBeLessThanOrEqual(1);
  }
});
