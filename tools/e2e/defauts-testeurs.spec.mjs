// 11.19 : les défauts vus par les testeurs simulés sur la 11.18, et deux défauts de la fenêtre « Votre voix et vos mots ».
// De vraies places mesurées dans la vraie application. Tout est inventé : aucun enfant réel, aucun prénom. Chaque essai échoue sur le code d'avant.
import { test, expect } from '@playwright/test';
import { semerEspaces } from './graine-espaces.mjs';
import { HOME_TILE_TALK, SANS_CACHES, disableOfflineCache, openGoal, openTalkGrid, stripCards, unlockParent, visibleCards } from './support.mjs';

const juste = expect.configure({ soft: true }); // tout est mesuré, même après un écart
const fauxMicro = () => {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }), enumerateDevices: async () => [], addEventListener() {}, removeEventListener() {} } });
  window.MediaRecorder = class { constructor() { this.state = 'inactive'; this.mimeType = 'audio/wav'; } static isTypeSupported() { return true; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob([new Uint8Array(3000)], { type: 'audio/wav' }) }); this.onstop?.(); } };
};
test.beforeEach(async ({ page }, testInfo) => {
  page.setDefaultTimeout(8_000); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.addInitScript(fauxMicro);
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});
const regler = async (page, valeurs) => {
  await page.evaluate(async (l) => { const db = await import(new URL('db.js', location.href).href); for (const [k, v] of Object.entries(l)) await db.setSetting(k, v); }, valeurs);
  await page.reload(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
};
const parler = async (page) => { await page.locator(HOME_TILE_TALK).dispatchEvent('click'); await expect(visibleCards(page).first()).toBeVisible(); await page.evaluate(() => document.fonts.ready.then(() => null)); };

// Deux couleurs, posées sur le fond qui est vraiment dessous : leur contraste (règle WCAG, 3 pour un bord ou un bouton).
const contrastes = (locator) => locator.evaluate((el) => {
  const lire = (c) => { const m = /rgba?\(([^)]*)\)/.exec(c); if (!m) return [0, 0, 0, 0]; const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return [r, g, b, a]; };
  const fondDe = (n) => { for (let x = n; x; x = x.parentElement) { const c = lire(getComputedStyle(x).backgroundColor); if (c[3] > 0.99) return c; } return [255, 255, 255, 1]; };
  const lum = ([r, g, b]) => [r, g, b].map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contre = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100; };
  const s = getComputedStyle(el); const dessous = fondDe(el.parentElement); const fond = fondDe(el); const bord = parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none' ? lire(s.borderTopColor) : null;
  return { epaisseur: parseFloat(s.borderTopWidth), bordDehors: bord ? contre(bord, dessous) : 1, bordDedans: bord ? contre(bord, fond) : 1, mot: contre(lire(s.color), fond), opacite: Number(s.opacity) };
});

test('11.19 fenêtre — pendant l’enregistrement, « Arrêter » se voit mieux que les autres boutons ; dans la carte aussi', async ({ page }) => {
  await openTalkGrid(page); await unlockParent(page); await openGoal(page, 'B.1');
  await page.locator('.exercise-body .voix-btn').first().click(); const f = page.locator('#voix-picker'); await f.getByRole('button', { name: /Enregistrer ma voix/ }).click();
  const arreter = f.getByRole('button', { name: /Arrêter/ }); await expect(arreter).toBeVisible();
  const vu = await contrastes(arreter); juste(vu.epaisseur, 'un vrai bord').toBeGreaterThanOrEqual(2); juste(vu.bordDehors, 'le bord sur la fenêtre').toBeGreaterThanOrEqual(3); juste(vu.mot, 'le mot').toBeGreaterThanOrEqual(4.5); juste(vu.opacite).toBe(1);
  const eteint = await contrastes(f.getByRole('button', { name: /Écouter/ })); juste(eteint.opacite, '« Écouter » est éteint').toBeLessThan(0.6);
  await arreter.click(); await f.getByRole('button', { name: 'Terminé' }).click(); await expect(f).toHaveCount(0);
  await page.locator('#spaces [data-space="talk"]').click(); await visibleCards(page).first().click(); await expect(page.locator('#editor')).toContainText('Modifier la carte');
  const rec = page.locator('#editor [data-act="rec"]').first(); await rec.click(); await expect(page.locator('#editor [data-act="rec"]').filter({ hasText: 'Arrêter' })).toBeVisible();
  const carte = await contrastes(page.locator('#editor [data-act="rec"]').filter({ hasText: 'Arrêter' })); juste(carte.epaisseur, 'la carte : un vrai bord').toBeGreaterThanOrEqual(2); juste(carte.bordDehors, 'la carte').toBeGreaterThanOrEqual(3);
});

test('11.19 fenêtre — un bord se voit sans le flou, et le flou s’écrit aussi pour les anciens iPhone et iPad', async ({ page }) => {
  await openTalkGrid(page);
  const regarder = async (dialogue, quoi) => {
    await expect(dialogue).toBeVisible(); const vu = await contrastes(dialogue);
    juste(vu.epaisseur, `${quoi} : bord`).toBeGreaterThanOrEqual(2); juste(vu.bordDehors, `${quoi} : le bord sur la page`).toBeGreaterThanOrEqual(3); juste(vu.bordDedans, `${quoi} : le bord sur la fenêtre`).toBeGreaterThanOrEqual(3);
  };
  await page.locator('#btn-lang').click(); await regarder(page.locator('dialog.lang-dialog'), 'les langues');
  const flou = await page.locator('dialog.lang-dialog').evaluate((d) => { const s = getComputedStyle(d, '::backdrop'); return `${s.backdropFilter || ''} ${s.webkitBackdropFilter || ''}`; }); juste(flou, 'le flou est compris par ce navigateur').toContain('blur');
  await page.keyboard.press('Escape'); await unlockParent(page); await openGoal(page, 'B.1'); await page.setViewportSize({ width: 820, height: 1180 });
  await page.locator('.exercise-body .voix-btn').first().click(); await regarder(page.locator('#voix-picker'), 'votre voix, sur tablette');
});

// Un élément entier sous les yeux : ce qu'on touche en haut, au milieu et en bas est bien lui.
const entier = (locator) => locator.evaluate((el) => { const r = el.getBoundingClientRect(); return [r.top + 2, (r.top + r.bottom) / 2, r.bottom - 2].every((y) => { const la = document.elementFromPoint(r.left + r.width / 2, y); return Boolean(la) && (el === la || el.contains(la)); }); });

test('11.19 A — cabinet : après une fiche reçue, le nom et la flèche de retour restent à l’écran', async ({ page }) => {
  await openTalkGrid(page); await page.evaluate(semerEspaces); await unlockParent(page);
  const fiche = await page.evaluate(async () => {
    const c = (p) => import(new URL(p, location.href).href); const [{ buildFollowupCard }, { normalizeFollowup }] = await Promise.all([c('modules/followup.js'), c('modules/followup-schema.js')]);
    return JSON.stringify(normalizeFollowup(await buildFollowupCard({ code: 'KALI-7Q4M', pour: 'psy' })));
  });
  for (const [width, height, visible] of [[360, 739, true], [402, 874, true], [320, 568, false]]) {
    await page.setViewportSize({ width, height }); await page.locator('#spaces [data-space="home"]').click(); await page.locator('.home-therapist').click();
    await page.locator('[data-lotaa="hub-import"]').or(page.getByRole('button', { name: 'Importer une fiche Kalimati', exact: true })).first().click();
    await page.locator('.screen.cabinet input[type="file"]').setInputFiles({ name: 'kalimati-fiche-KALI-7Q4M.json', mimeType: 'application/json', buffer: Buffer.from(fiche) });
    const message = page.locator('.cab-message').filter({ hasText: 'importée' }); await expect(message).toBeVisible(); await page.waitForTimeout(250);
    juste(await entier(message), `${width} × ${height} : le message se lit`).toBe(true);
    if (!visible) continue; // 320 points : le message est plus bas que l'écran, la page descend exprès jusqu'à lui
    for (const quoi of ['h2', 'button']) juste(await entier(page.locator(`.cab-head--patient ${quoi}`).first()), `${width} × ${height} : ${quoi === 'h2' ? 'le nom du dossier' : 'la flèche de retour'} se voit en entier`).toBe(true);
  }
});

// Le dossier « Mes premiers mots » du premier démarrage : trois images, une seule rangée.
const troisMots = (page) => page.evaluate(async () => {
  const db = await import(new URL('db.js', location.href).href); const cards = await db.getAllCards(); const id = 'obf-essai3';
  await db.putCards(['c-manger-pain', 'c-boire-eau', 'c-base-encore'].map((w, i) => ({ ...cards.find((x) => x.id === w), id: `onb-essai-${i + 1}`, wordId: w, cat: id, order: i, gridRow: 1, gridCol: i + 1, positions: { 4: { row: 1, col: i + 1 } }, hidden: false })));
  await db.updateSetting('obfGrids', () => [{ id, name: 'Mes premiers mots', emoji: '⭐', color: '#F4B400', colorSoft: '#C9B273' }]); return id;
});
const oups = (page) => page.locator('.oups-ligne .rail-chip');
const rangee = (page) => page.locator('#suggest-row').evaluate((row) => { const b = [...row.querySelectorAll('button')].map((x) => x.getBoundingClientRect()); return { n: b.length, lignes: new Set(b.map((r) => Math.round(r.top))).size, sort: b.some((r) => r.right > document.documentElement.clientWidth + 0.5 || r.left < -0.5), coupes: [...row.querySelectorAll('.label')].filter((l) => l.scrollWidth > l.clientWidth + 1 || l.scrollHeight > l.clientHeight + 1).map((l) => l.textContent), haut: Math.round(row.getBoundingClientRect().height) }; });

test('11.19 B — téléphone de 320 points : « Oups » reste sous les yeux, les mots proposés tiennent sur une ligne, entiers', async ({ page }) => {
  test.setTimeout(120_000); await page.setViewportSize({ width: 320, height: 568 }); await openTalkGrid(page); const cat = await troisMots(page);
  for (const [nom, reglages] of [['français', { lang: 'fr' }], ['darija', { lang: 'dr' }], ['darija', { lang: 'dr', darijaScript: 'arabe' }], ['darija en lettres latines', { lang: 'dr', darijaScript: 'latin' }], ['allemand', { lang: 'de' }]]) {
    await regler(page, { onboardingDone: true, twinLang: null, ...reglages }); await parler(page);
    await page.locator(`.talk-cat[data-cat="${cat}"]`).click(); await expect(visibleCards(page)).toHaveCount(3); await page.waitForTimeout(200);
    juste(await entier(oups(page)), `${nom} : « Oups » est entier à l’écran`).toBe(true);
    const place = () => oups(page).evaluate((el) => Math.round(el.getBoundingClientRect().top)); const avant = await place();
    // Un mot, puis un autre dossier : les mots proposés changent, rien ne descend, aucun mot n'est coupé.
    for (let i = 0; i < 3; i += 1) {
      await visibleCards(page).nth(i).click(); await juste(stripCards(page)).toHaveCount(i + 1); const r = await rangee(page);
      juste(r.n, `${nom}, mot ${i + 1} : au moins deux mots proposés`).toBeGreaterThanOrEqual(2); juste([r.lignes, r.sort, r.coupes], `${nom}, mot ${i + 1} : ${JSON.stringify(r)}`).toEqual([1, false, []]); juste(await place(), `${nom}, mot ${i + 1} : « Oups » ne bouge pas`).toBe(avant);
    }
  }
  // Tous les mots de Kalimati, trois par trois, dans la vraie rangée : jamais deux lignes, jamais un mot coupé.
  await regler(page, { lang: 'fr' }); await parler(page); const pires = [];
  for (const cat2 of ['base', 'manger', 'boire', 'jouer', 'actions', 'emotions', 'lieux', 'vetements']) {
    const onglet = page.locator(`.talk-cat[data-cat="${cat2}"]`); if (!await onglet.count()) continue; await onglet.click(); await page.waitForTimeout(80);
    for (let i = 0; i < Math.min(4, await visibleCards(page).count()); i += 1) { await visibleCards(page).nth(i).click(); const r = await rangee(page); if (r.n && (r.lignes !== 1 || r.sort || r.coupes.length)) pires.push([cat2, i, r]); }
  }
  juste(pires).toEqual([]);
});

test('11.19 C — accueil : aucune bande vide après un changement de langue, sur un petit téléphone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 }); await openTalkGrid(page); await regler(page, { onboardingDone: true, lang: 'fr', twinLang: null }); await parler(page);
  await page.locator('.talk-cat[data-cat="manger"]').click(); await visibleCards(page).first().click(); await expect(stripCards(page)).toHaveCount(1);
  await page.locator('#spaces [data-space="home"]').click(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  // La barre des temps garde sa place dans la même langue (lot 1) ; dans une autre langue, elle est vide sur ce téléphone.
  const vide = () => page.locator('#morph-slot').evaluate((s) => { const contenu = [...s.querySelectorAll('button')].filter((b) => b.getClientRects().length).length; return { haut: Math.round(s.getBoundingClientRect().height), contenu }; });
  for (const code of ['it', 'fr', 'es', 'dr', 'de']) {
    await page.locator('#btn-lang').click(); await page.locator(`.lang-dialog .lang-choice[lang^="${code === 'dr' ? 'ar-MA' : code}"]`).first().click(); await expect(page.locator('.lang-dialog')).toHaveCount(0); await page.waitForTimeout(250);
    const v = await vide(); juste(v.contenu > 0 || v.haut < 12, `${code} : ${JSON.stringify(v)}`).toBe(true);
  }
});

// Le dessin de chaque carte : son vrai carré, marge enlevée. Et la place de chaque carte, avec le code d'avant remis à côté.
const mesurer = (page) => page.evaluate(() => {
  const grille = document.querySelector('.talk .grid'); const cartes = [...grille.querySelectorAll('button.card')].filter((c) => c.getClientRects().length);
  const dessins = cartes.flatMap((c) => { const i = c.querySelector(':scope > .visual > img:is(.visual-picto, .visual-moji)'); if (!i) return []; const s = getComputedStyle(i); return [Math.min(i.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), i.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom))]; });
  // Un mot est coupé quand on ne le lit pas en entier : hors de sa ligne, hors de sa carte, ou rogné de plus d'un quart.
  const lisible = (l, bord) => { const w = document.createTreeWalker(l, NodeFilter.SHOW_TEXT); const cadre = l.getBoundingClientRect(); for (let t = w.nextNode(); t; t = w.nextNode()) for (const m of t.data.matchAll(/\S+/g)) { const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); for (const q of r.getClientRects()) { if (!q.width) continue; const bas = Math.min(cadre.bottom, bord.bottom); const haut = Math.max(cadre.top, bord.top); if (q.bottom - bas > q.height / 4 || haut - q.top > q.height / 4 || q.left < Math.max(cadre.left, bord.left) - 1.5 || q.right > Math.min(cadre.right, bord.right) + 1.5) return false; } } return true; };
  const coupes = cartes.filter((c) => [...c.querySelectorAll(':scope > :is(.label, .twin-label, .sub)')].some((l) => l.getClientRects().length && !lisible(l, c.getBoundingClientRect()))).map((c) => c.textContent);
  const places = () => cartes.map((c) => { const r = c.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 2) / 2).join(' '); });
  const apres = places(); const avantCss = document.createElement('style'); avantCss.textContent = '.talk > .board-scroll > .grid .card > .visual { flex: 0 0 42px !important; height: 42px !important; min-height: 0 !important; }'; document.head.append(avantCss); const avant = places(); avantCss.remove();
  return { cartes: cartes.length, n: dessins.length, petit: Math.round(Math.min(...dessins) * 10) / 10, grand: Math.round(Math.max(...dessins) * 10) / 10, coupes, bougent: apres.filter((p, i) => p !== avant[i]).length };
});
const TAILLES = [[5, 'Petites'], [4, 'Moyennes'], [3, 'Grandes'], [2, 'Très grandes']];
for (const [nom, reglages] of [['français', { lang: 'fr' }], ['darija', { lang: 'dr' }], ['français et darija, texte plus grand', { lang: 'fr', twinLang: { a: 'fr', b: 'dr' }, grand: true }]]) {
  test(`11.19 D — ${nom} : le dessin grandit avec la carte, de « Petites » à « Très grandes », sans couper un mot ni bouger une carte`, async ({ page }) => {
    test.setTimeout(150_000); await openTalkGrid(page); const { grand, ...valeurs } = reglages; if (grand) await page.evaluate(() => globalThis.KalimatiStorage.setItem('kalimati-large-text', '1'));
    const vues = {};
    for (const [cols, taille] of TAILLES) {
      await regler(page, { onboardingDone: true, twinLang: null, ...valeurs, cols }); await parler(page);
      const reel = await page.locator('.talk .grid').evaluate((g) => Number(getComputedStyle(g).getPropertyValue('--cols'))); expect(reel, 'la taille choisie est affichée').toBe(cols);
      for (const [width, height] of [[320, 568], [360, 640], [390, 664], [430, 932], [600, 900], [740, 360], [844, 390], [768, 1024], [1180, 820]]) {
        await page.setViewportSize({ width, height }); await page.waitForTimeout(120); const m = await mesurer(page); m.repere = width < 360 ? m.grand : m.petit; (vues[`${width} × ${height}`] ||= []).push(m); const ici = `${taille}, ${width} × ${height} : ${JSON.stringify(m)}`;
        juste(m.n, ici).toBeGreaterThan(3); juste(m.coupes, `mots entiers, ${ici}`).toEqual([]); if (width >= 360 || cols < 4) juste(m.grand - m.petit, `même taille sur toutes les cartes, ${ici}`).toBeLessThanOrEqual(1); // 320 points : un dessin cède un peu quand son mot a deux lignes
        if (width <= 600 || height <= 500) juste(m.bougent, `aucune carte ne bouge, ${ici}`).toBe(0); juste(m.petit, `le dessin se voit, ${ici}`).toBeGreaterThanOrEqual(26);
      }
    }
    console.log(`dessins (${nom}) : ${JSON.stringify(Object.fromEntries(Object.entries(vues).map(([k, v]) => [k, v.map((m) => (m.grand - m.petit > 1 ? `${m.petit}-${m.grand}` : m.petit))])))}`);
    for (const [ecran, v] of Object.entries(vues)) for (let i = 1; i < v.length; i += 1) {
      const couche = Number(ecran.split(' × ')[1]) <= 500; // téléphone tenu de côté : toutes les cartes ont la même hauteur
      if (couche) juste(v[i].repere, `${ecran}, ${TAILLES[i][1]}`).toBeGreaterThanOrEqual(v[i - 1].repere - 0.5); else juste(v[i].repere, `${ecran}, ${TAILLES[i][1]} plus grand que ${TAILLES[i - 1][1]}`).toBeGreaterThan(v[i - 1].repere);
    }
  });
}

// Le même regard, dans tous les dossiers : « C'est quoi ? » gardait seulement la moitié de « شنو هادا؟ », et « طوموبيل » débordait de sa carte.
for (const lang of ['fr', 'dr']) {
  test(`11.19 D bis — ${lang === 'fr' ? 'français, avec la darija dessous' : 'darija'} : sur petit téléphone, chaque mot de chaque dossier se lit en entier`, async ({ page }) => {
    test.setTimeout(150_000); await openTalkGrid(page);
    for (const [cols, taille] of TAILLES.slice(0, 2)) {
      await regler(page, { onboardingDone: true, twinLang: null, lang, cols }); await parler(page); const dossiers = await page.locator('.talk-cat[data-cat]').evaluateAll((l) => l.map((x) => x.dataset.cat)); let vues = 0;
      for (const [width, height] of [[320, 568], [360, 640], [390, 664]]) {
        await page.setViewportSize({ width, height });
        for (const d of dossiers) { await page.locator(`.talk-cat[data-cat="${d}"]`).first().dispatchEvent('click'); await page.waitForTimeout(60); const m = await mesurer(page); vues += m.cartes; juste(m.coupes, `${taille}, ${width} × ${height}, dossier « ${d} »`).toEqual([]); }
      }
      juste(vues, `${taille} : toutes les cartes sont regardées`).toBeGreaterThan(200);
    }
  });
}

test('11.19 E — moments difficiles : rien n’est coché d’avance, ce qui manque est dit sous les yeux, rien n’est effacé', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 }); await openTalkGrid(page); await unlockParent(page); await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
  await page.getByRole('button', { name: 'Ouvrir le journal ABC' }).click(); const garder = page.getByRole('button', { name: /Enregistrer l’observation/ }); await expect(garder).toBeVisible();
  const notes = () => page.evaluate(async () => (await import(new URL('db.js', location.href).href)).getAllAbcLogs());
  await juste(page.locator('.abc-chip.on'), 'aucune réponse à l’ouverture').toHaveCount(0); await juste(page.locator('main input[type="number"]').first()).toHaveValue('');
  await page.locator('main input[maxlength="140"]').fill('à table'); await garder.click(); await page.waitForTimeout(300); expect(await notes(), 'rien n’est écrit sans réponse').toHaveLength(0);
  const manque = page.locator('.abc-manque'); await expect(manque).toContainText('ce qui s’est passé, puis l’intensité'); expect(await entier(manque), 'le message est sous les yeux').toBe(true); await expect(page.locator('main input[maxlength="140"]')).toHaveValue('à table');
  await page.locator('.abc-chip').filter({ hasText: 'Fuite / quitter' }).click(); await expect(manque).toContainText('de 1 à 4'); await page.locator('.abc-chip').filter({ hasText: '3 · Élevé' }).click(); await expect(manque).toBeHidden();
  await garder.click(); await expect(page.locator('.abc-history-row')).toHaveCount(1); await expect(page.locator('.abc-history-row')).toContainText('Fuite / quitter la table'); await expect(page.locator('.abc-history-row')).toContainText('Durée non notée'); await expect(page.locator('.abc-history-row')).not.toContainText('0 s');
  const [un] = await notes(); expect([un.behavior, un.intensity, un.replacement, un.note]).toEqual(['elope', 3, '', 'à table']); await expect(page.locator('.abc-chip.on')).toHaveCount(0);
});

// Chaque pièce va à sa place, avec les vrais gestes du doigt.
const finirPuzzle = (page) => page.evaluate(() => { const area = document.querySelector('.puzzle-area'); const large = parseFloat(area.querySelector('.puzzle-frame').style.width); [...area.querySelectorAll('.puzzle-piece')].forEach((p, i) => { const [w, ht, x, y] = ['width', 'height', 'left', 'top'].map((k) => parseFloat(p.style[k])); const cols = Math.round(large / w); p.setPointerCapture = () => {}; const e = (type, cx, cy) => p.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: cx, clientY: cy, bubbles: true })); const [dx, dy] = [4 + (i % cols) * w - x, 4 + Math.floor(i / cols) * ht - y]; e('pointerdown', 0, 0); e('pointermove', dx, dy); e('pointerup', dx, dy); }); });
test('11.19 E bis — puzzle fini : « sans aide » n’est pas coché d’avance, un toucher dit ce qui s’est passé', async ({ page }) => {
  await openTalkGrid(page); await unlockParent(page); await openGoal(page, 'B.14'); await expect(page.locator('.puzzle-piece').first()).toBeVisible(); await finirPuzzle(page);
  await expect(page.getByRole('button', { name: '✅ Sans aide' })).toBeVisible(); await expect(page.locator('main input[type="checkbox"]:checked').filter({ visible: true })).toHaveCount(0);
  const essais = () => page.evaluate(async () => (await (await import(new URL('db.js', location.href).href)).getAllTrials()).filter((t) => t.goalId === 'B.14').map((t) => t.result)); expect(await essais()).toEqual([]);
  await page.getByRole('button', { name: '👉 Avec aide' }).click(); await expect.poll(essais).toEqual(['prompt']);
});
