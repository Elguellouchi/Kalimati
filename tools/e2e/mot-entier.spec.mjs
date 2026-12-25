// 11.11 : dans la barre de Parler, chaque mot est écrit en entier. Le grand cadre « Ta phrase » est caché sur un téléphone court : la barre est alors
// le seul endroit où l'enfant voit sa phrase. Tous les mots de Kalimati et leurs formes sont posés, langue par langue, et mesurés dans le navigateur.
// Le journal du test donne le nombre de mots coupés avec les cartes d'avant (toutes la même largeur) et avec celles d'aujourd'hui.
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, SANS_CACHES, disableOfflineCache, visibleCards } from './support.mjs';

// 11.12 : la carte a des coins ronds, et tout ce qui dépasse du rond est caché. Au bout d'une deuxième ligne, le bas d'une lettre pouvait y passer.
// `pied` : où l'on regarde, en part de la hauteur du texte (0,26 : la ligne où posent les lettres ; 0,1 : le bas d'un « p » ou d'un « g »).
const lettresRongees = () => {
  // 11.12 : la bande de couleur du haut de la carte. L'image d'une carte à deux lignes montait dessus.
  window.bandeCachee = (carte) => { const bande = getComputedStyle(carte, '::before'); return carte.querySelector('.visual').getBoundingClientRect().top < carte.getBoundingClientRect().top + parseFloat(getComputedStyle(carte).borderTopWidth) + parseFloat(bande.height) - 0.5; };
  window.lettresRongees = (carte, pied) => {
    const style = getComputedStyle(carte); const bord = parseFloat(style.borderBottomWidth); const rayon = Math.max(0, parseFloat(style.borderBottomLeftRadius) - bord); const c = carte.getBoundingClientRect();
    const zone = document.createRange(); zone.selectNodeContents(carte.querySelector('.label'));
    return [...zone.getClientRects()].filter((r) => r.width > 0.5).some((r) => {
      const bas = c.bottom - bord - (r.bottom - pied * r.height); if (bas >= rayon) return false;
      const retrait = rayon - Math.sqrt(Math.max(0, rayon ** 2 - (rayon - bas) ** 2));
      return r.left - (c.left + bord) < retrait - 0.5 || (c.right - bord) - r.right < retrait - 0.5;
    });
  };
};

test.beforeEach(async ({ page }, testInfo) => {
  await page.addInitScript(lettresRongees);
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
    const tifinagh = [...mot.querySelectorAll('.label-tif')].some((t) => t.scrollWidth > t.clientWidth + 1); // 11.12 : dans Safari, la ligne en tifinagh était réduite à presque rien
    return tifinagh || large || hauts.length > 2 || (!mot.classList.contains('amz') && boite.height + 2 < hauts.length * interligne) || boite.bottom > carte.getBoundingClientRect().bottom + 1;
  };
  const PIED = 0.26; const QUEUE = 0.1;
  const compter = (avant) => { barre.replaceChildren(...poser(avant)); const cartesPosees = [...barre.children]; return { rongees: cartesPosees.filter((c) => window.lettresRongees(c, avant ? PIED : QUEUE)).map((c) => c.querySelector('.label').textContent), pieds: cartesPosees.filter((c) => window.lettresRongees(c, PIED)).length, bandes: cartesPosees.filter(window.bandeCachee).map((c) => c.querySelector('.label').textContent), images: Math.min(...cartesPosees.map((c) => c.querySelector('.visual').offsetHeight)), coupes: cartesPosees.filter(coupe).map((c) => c.querySelector('.label').textContent), depassent: cartesPosees.filter((c) => c.offsetWidth > place).map((c) => c.querySelector('.label').textContent), larges: Math.max(...cartesPosees.map((c) => c.offsetWidth)), hauteurs: [...new Set(cartesPosees.map((c) => c.offsetHeight))] }; };
  // Les cartes d'avant : celles de la 11.10 (toutes la même largeur), puis celles de la 11.11 (la largeur du mot, mais des coins très ronds et l'image trop haute).
  const CARTE_1111 = ':root .top #strip-cards > .card.small { border-radius: 20px !important; padding: 2px; gap: 1px; } :root .top #strip-cards > .card.small > .visual { flex: 0 0 55%; height: 26px; min-height: 0; } :root .top #strip-cards > .card.small .label { flex: 0 1 auto; padding-top: 2px; } :root .top #strip-cards .card.small .label .label-tif { width: auto; max-width: 100%; overflow: hidden; }';
  const CARTE_1110 = `${CARTE_1111} @media (min-width: 601px) { :root .top #strip-cards > .card.small { width: 46px !important; min-width: 0 !important; } } @media (max-width: 600px) { :root .top #strip-cards > .card.small { width: 50px !important; min-width: 0 !important; } } :root .top .strip-cards .card.small .label:not(.amz) { max-height: 2.6em; }`;
  const avec = (regles, enUneFois) => { const feuille = document.createElement('style'); feuille.textContent = regles; document.head.append(feuille); const nombres = compter(enUneFois); feuille.remove(); return nombres; };
  const avant = avec(CARTE_1110, true); const v1111 = avec(CARTE_1111, false); const apres = compter(false);
  return { mots: textes.size, place, avant, v1111, apres };
}, lang);

for (const [i, moitie] of [ECRITURES.slice(0, 10), ECRITURES.slice(10)].entries()) for (const largeur of i ? [320] : [320, 360]) {
  test(`mot entier ${i ? 'b' : 'a'} — à ${largeur} points de large, la barre de Parler ne coupe aucun mot : ${moitie.map(([nom]) => nom).join(' ; ')}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: largeur, height: 568 });
    await page.goto('/');
    await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
    for (const [nom, lang, reglages] of moitie) {
      await ouvrir(page, lang, reglages);
      const { mots, place, avant, v1111, apres } = await mesurer(page, lang);
      console.log(`MOTS COUPÉS ${nom} : ${mots} mots et formes, avant ${avant.coupes.length}, en 11.11 ${v1111.coupes.length}, après ${apres.coupes.length}, lettres rongées par le coin rond : 11.10 ${avant.pieds}, 11.11 ${v1111.pieds}, maintenant ${apres.pieds} (${apres.rongees.length} au plus strict${apres.rongees.length ? ` : ${apres.rongees.slice(0, 5).join(' | ')}` : ''}), bande de couleur cachée : 11.10 ${avant.bandes.length}, 11.11 ${v1111.bandes.length}, maintenant ${apres.bandes.length}, image la plus petite ${apres.images} points, carte la plus large ${apres.larges} sur ${place} points, plus larges que la barre ${apres.depassent.length}${apres.coupes.length ? `, restent : ${apres.coupes.slice(0, 12).join(' | ')}` : ''}${apres.depassent.length ? `, dépassent : ${apres.depassent.slice(0, 8).join(' | ')}` : ''}`);
      expect(mots, nom).toBeGreaterThan(900);
      expect.soft(apres.coupes, `${nom} : mots coupés`).toEqual([]);
      expect.soft(apres.rongees, `${nom} : lettres rongées par le coin rond de la carte`).toEqual([]);
      expect.soft(apres.bandes, `${nom} : l’image cache la bande de couleur`).toEqual([]);
      expect.soft(apres.images, `${nom} : l’image reste assez grande`).toBeGreaterThanOrEqual(20);
      // À 360 points, chaque mot tient dans la barre. À 320, une ou deux formes dépassent de quelques points : la barre glisse, le mot reste entier.
      if (largeur >= 360) expect.soft(apres.depassent, `${nom} : mots plus larges que la barre`).toEqual([]);
      else { expect.soft(apres.depassent.length, `${nom} : mots plus larges que la barre à 320 points : ${apres.depassent.join(' | ')}`).toBeLessThanOrEqual(2); expect.soft(apres.larges - place, nom).toBeLessThanOrEqual(10); }
      expect.soft(apres.hauteurs, `${nom} : toutes les cartes gardent la même hauteur`).toEqual(avant.hauteurs);
    }
  });
}

test('mot entier c — « Je veux jouer au trampoline », touché pour de vrai : mot entier, visible, grille à la même place, mots rapides entiers', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  for (const [width, height] of [[320, 568], [360, 640], [375, 667], [390, 844], [820, 1180]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.locator(HOME_TILE_TALK).dispatchEvent('click');
    const lieu = `${width} × ${height}`;
    const hauteurs = () => page.evaluate(() => [Math.round(document.querySelector('.top').getBoundingClientRect().height), Math.round(document.querySelector('.phrase').getBoundingClientRect().height)]);
    await page.locator('main .grid button.card[data-card-id="c-base-je-veux"]').click();
    await expect(page.locator('#strip-cards button.card')).toHaveCount(1);
    const une = await hauteurs();
    await page.locator('.talk-cat').filter({ hasText: 'Jouer' }).first().click();
    await page.locator('main .grid button.card').filter({ hasText: 'Trampoline' }).first().click();
    await expect(page.locator('#strip-cards .label').last()).toHaveText('jouer au trampoline');
    expect.soft(await hauteurs(), `${lieu} : la barre garde sa hauteur, la grille ne descend pas`).toEqual(une);
    await expect.soft.poll(() => page.evaluate(() => { const [a, b] = [document.getElementById('strip-cards'), document.querySelector('#strip-cards button.card:last-child')].map((el) => el.getBoundingClientRect()); return b.left >= a.left - 1 && b.right <= a.right + 1; }), { message: `${lieu} : le dernier mot se voit en entier` }).toBe(true);
    const vu = await page.evaluate(() => {
      const depasse = (mot) => { const zone = document.createRange(); zone.selectNodeContents(mot); const m = mot.getBoundingClientRect(); return [...zone.getClientRects()].some((r) => r.right > m.right + 1 || r.left < m.left - 1); };
      return { lignes: [...document.querySelectorAll('#strip-cards button.card:last-child .ligne')].map((l) => l.textContent), coupes: [...document.querySelectorAll('#strip-cards .label, .rail-cards .label')].filter((mot) => mot.getClientRects().length && depasse(mot)).map((mot) => mot.textContent),
        bandes: [...document.querySelectorAll('#strip-cards button.card')].filter(window.bandeCachee).map((carte) => carte.querySelector('.label').textContent),
        rongees: [...document.querySelectorAll('#strip-cards button.card, .rail-cards button.card')].filter((carte) => carte.getClientRects().length && window.lettresRongees(carte, 0.1)).map((carte) => carte.querySelector('.label').textContent),
        boutons: [...document.querySelectorAll('#strip .strip-btn')].filter((b) => b.getClientRects().length).map((b) => Math.min(b.offsetWidth, b.offsetHeight)), deborde: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    expect.soft(vu.lignes, lieu).toEqual(['jouer au', 'trampoline']);
    expect.soft(vu.coupes, `${lieu} : mots coupés dans la barre et les mots rapides`).toEqual([]);
    expect.soft(vu.rongees, `${lieu} : lettres rongées par le coin rond d’une carte`).toEqual([]);
    expect.soft(vu.bandes, `${lieu} : l’image cache la bande de couleur`).toEqual([]);
    expect.soft(Math.min(...vu.boutons), `${lieu} : boutons d’au moins 44 points`).toBeGreaterThanOrEqual(44);
    expect.soft(vu.deborde, `${lieu} : rien ne dépasse de l’écran`).toBeLessThanOrEqual(1);
  }
});
