// Contrôle (jamais à fusionner) : l'essai permanent du lot 1, sur l'adresse de zz-adresse.mjs. Appareils vides, enfant inventé, aucun autre site demandé.
import { BASE } from './zz-adresse.mjs';
// Lot 1 (11.18), « Oui, les quatre » (Aziz, 30/12/2026) : ▶ garde sa place, la page de l'adulte défile, un double toucher n'écrit rien, une page s'ouvre en haut.
// Ici, de vraies places mesurées et de vrais doigts. Tout est inventé : aucun enfant réel, aucun prénom. Chaque essai échoue sur la 11.15.
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, SANS_CACHES, disableOfflineCache, openTalkGrid, stripCards, unlockParent, visibleCards } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  const { host } = new URL(BASE); await page.context().route((u) => u.host !== host && /^https?:$/.test(u.protocol), (r) => r.abort());
  page.setDefaultTimeout(30_000); await page.emulateMedia({ reducedMotion: 'reduce' });
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

const regler = async (page, valeurs) => {
  await page.evaluate(async (l) => { const db = await import(new URL('db.js', location.href).href); for (const [k, v] of Object.entries(l)) await db.setSetting(k, v); }, valeurs);
  await page.reload(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible(); await page.locator(HOME_TILE_TALK).dispatchEvent('click'); await expect(visibleCards(page).first()).toBeVisible();
};
const place = (page, id) => page.locator(id).evaluate((el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 10) / 10); });
const espace = (page, id) => page.locator(`#spaces [data-space="${id}"]`).click();
// Les réglages du parent s'ouvrent parfois avec le cadenas : repliés, ou ouverts, quand l'essai en a besoin.
const replier = async (page, oui = true) => { const b = page.locator('#pb-toggle'); if ((await b.getAttribute('aria-expanded') === 'true') === oui) await b.click(); await expect(b).toHaveAttribute('aria-expanded', String(!oui)); };
const haut = (page) => page.locator('#view').evaluate((el) => Math.round(el.scrollTop));
const descendre = async (page, y = 420) => { await page.locator('#view').evaluate((el, n) => { el.scrollTop = n; }, y); return haut(page); };
const milieu = async (locator) => { const b = await locator.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

// L'invite tient-elle dans sa place ? Le texte est récrit à côté, avec la même police et la même largeur : ni plus large, ni plus haut que la barre.
const inviteTient = (page) => page.evaluate(async () => {
  const { TEXTES_PARLER } = await import(new URL('modules/parler-textes.js', location.href).href);
  const rangee = document.querySelector('#strip-cards'); const s = getComputedStyle(rangee, '::before');
  const doigt = /👆/.test(s.content); const large = rangee.clientWidth - parseFloat(s.left) - parseFloat(s.right); const copie = document.createElement('div');
  Object.assign(copie.style, { position: 'fixed', left: 0, top: 0, width: `${large}px`, fontFamily: s.fontFamily, fontSize: s.fontSize, fontWeight: s.fontWeight, lineHeight: s.lineHeight, letterSpacing: s.letterSpacing, visibility: 'hidden' });
  document.body.append(copie); const trop = [];
  if (doigt) { copie.style.width = 'max-content'; copie.textContent = '👆'; const l = copie.getBoundingClientRect().width; copie.remove(); return { doigt, large: Math.round(large), trop: l > large + 2 ? [`👆 ${Math.round(l)}`] : [] }; }
  const langues = document.documentElement.dir === 'rtl' ? ['ar', 'dr'] : Object.keys(TEXTES_PARLER.invite).filter((l) => !['ar', 'dr'].includes(l));
  for (const l of langues) { copie.textContent = TEXTES_PARLER.invite[l]; if (copie.scrollWidth > Math.ceil(large) + 1 || copie.offsetHeight > rangee.clientHeight + 2) trop.push(`${l} ${copie.scrollWidth}/${Math.round(large)} × ${copie.offsetHeight}/${rangee.clientHeight}`); }
  copie.remove(); return { large: Math.round(large), police: s.fontSize, trop };
});

const ECRANS = [[320, 568], [360, 640], [390, 664], [402, 874], [430, 932], [667, 375], [768, 1024], [1180, 820]];
const juste = expect.configure({ soft: true }); // tout est mesuré, même après un écart
const LANGUES = [['français', { lang: 'fr', twinLang: null }], ['français et darija', { lang: 'fr', twinLang: { a: 'fr', b: 'dr' } }], ['arabe', { lang: 'ar', twinLang: null }], ['darija et français', { lang: 'dr', twinLang: { a: 'dr', b: 'fr' } }]];
for (const [nom, reglages] of LANGUES) {
  test(`Lot 1 i — ${nom} : ▶ reste à la même place, phrase vide, premier mot, « ↩ »`, async ({ page }) => {
    test.setTimeout(120_000);
    await openTalkGrid(page); await regler(page, { onboardingDone: true, ...reglages });
    await expect(page.locator('#btn-twin')).toBeVisible({ visible: Boolean(reglages.twinLang) });
    let tour = 0; // une carte différente à chaque écran : la même, retouchée tout de suite, ne compte pas pour l'enfant qui tremble
    for (const [width, height] of nom === 'français' ? ECRANS : ECRANS.filter(([w]) => ![430, 1180].includes(w))) {
      const ici = `${nom}, ${width} points`; await page.setViewportSize({ width, height }); await page.waitForTimeout(80);
      const vide = await place(page, '#btn-play'); const cartes = await place(page, 'main .grid button.card >> nth=0');
      juste(vide[0] >= 0 && vide[0] + vide[2] <= width, `${ici} : ▶ est dans l’écran`).toBe(true);
      await juste(page.locator('#btn-clear'), `${ici} : la croix est invisible`).toBeHidden();
      const invite = await inviteTient(page); juste(invite.trop, `${ici} : l’invite tient dans sa place (${JSON.stringify(invite)})`).toEqual([]);
      await visibleCards(page).nth(tour % 4).click(); tour += 1; await juste(stripCards(page)).toHaveCount(1); await juste(page.locator('#btn-clear')).toBeVisible();
      juste(await place(page, '#btn-play'), `${ici} : ▶ ne bouge pas au premier mot`).toEqual(vide); if (width <= 600) juste(await place(page, 'main .grid button.card >> nth=0'), `${ici} : les cartes non plus`).toEqual(cartes);
      const croix = await place(page, '#btn-clear'); juste(croix[0] >= 0 && croix[0] + croix[2] <= width + 0.5, `${ici} : la croix est dans l’écran`).toBe(true);
      // Le doigt revient là où ▶ était : la phrase est dite, le mot reste.
      await page.mouse.click(vide[0] + vide[2] / 2, vide[1] + vide[3] / 2); await page.waitForTimeout(60); await juste(stripCards(page), `${ici} : le mot n’est pas effacé`).toHaveCount(1);
      await page.locator('#btn-clear').click(); await juste(page.locator('#btn-clear')).toHaveText('↩'); await juste(stripCards(page)).toHaveCount(0);
      juste(await place(page, '#btn-play'), `${ici} : ▶ ne bouge pas avec « ↩ »`).toEqual(vide); juste(await place(page, '#btn-clear'), `${ici} : « ↩ » garde la place de la croix`).toEqual(croix);
      await page.locator('#btn-clear').click(); await juste(stripCards(page)).toHaveCount(1); juste(await place(page, '#btn-play'), `${ici} : ▶ ne bouge pas quand la phrase revient`).toEqual(vide);
      await page.locator('#btn-back').click(); await juste(stripCards(page)).toHaveCount(0); juste(await place(page, '#btn-play'), `${ici} : ▶ ne bouge pas quand le dernier mot part`).toEqual(vide);
    }
  });
}

// Un vrai doigt qui glisse : seul Chrome sait le refaire ici. C'est aussi le navigateur du défaut (Android).
const glisser = async (page, [x, y], dy) => { const cdp = await page.context().newCDPSession(page); const doigt = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points }); await doigt('touchStart', [{ x, y }]); for (let i = 1; i <= 14; i += 1) { await doigt('touchMove', [{ x, y: y + (dy * i) / 14 }]); await page.waitForTimeout(16); } await page.waitForTimeout(80); await doigt('touchEnd', []); await cdp.detach(); await page.waitForTimeout(250); };
const montrer = (page) => page.locator('.model-toggle').first().evaluate((el) => el.click());
test('Lot 1 j — cadenas ouvert et « Je montre » : la page défile où que le doigt se pose ; cadenas fermé, rien ne change', async ({ page, browserName, isMobile }) => {
  test.setTimeout(90_000); await page.setViewportSize({ width: 393, height: 600 }); await openTalkGrid(page);
  const zone = page.locator('.talk > .board-scroll'); const style = () => zone.evaluate((el) => { const s = getComputedStyle(el); return [s.overflowY, s.overscrollBehaviorY]; });
  const doigt = browserName === 'chromium' && isMobile;
  // L'enfant : la grille défile seule, la page ne bouge pas.
  expect(await style()).toEqual(['auto', 'contain']);
  if (doigt) { const p = await milieu(visibleCards(page).nth(5)); await glisser(page, p, -260); expect(await haut(page), 'enfant : la page ne bouge pas').toBe(0); const reste = await zone.evaluate((el) => el.scrollHeight - el.clientHeight); expect(await zone.evaluate((el) => el.scrollTop), `enfant : la grille monte sous le doigt (elle peut monter de ${reste})`).toBeGreaterThan(Math.min(40, reste - 2)); }
  await page.setViewportSize({ width: 393, height: 727 });
  for (const [nom, preparer] of [['« Je montre », cadenas fermé', async () => { await montrer(page); await expect(page.locator('.talk.modeling')).toHaveCount(1); }],
    ['« Je montre », cadenas ouvert', () => unlockParent(page)], ['cadenas ouvert', async () => { await montrer(page); await expect(page.locator('.talk.modeling')).toHaveCount(0); }]]) {
    await preparer(); await espace(page, 'talk'); await expect(visibleCards(page).first()).toBeVisible();
    if (nom.startsWith('«') && !await page.locator('.talk.modeling').count()) await montrer(page);
    expect((await style())[1], `${nom} : la zone des cartes ne retient plus le doigt`).toBe('auto'); expect(['visible', 'clip'], nom).toContain((await style())[0]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${nom} : rien ne dépasse de côté`).toBeLessThanOrEqual(1);
    const reste = await page.locator('#view').evaluate((el) => el.scrollHeight - el.clientHeight); expect(reste, `${nom} : la page est plus haute que l’écran`).toBeGreaterThan(100);
    if (!doigt) continue;
    const cartes = await visibleCards(page).evaluateAll((l) => { const v = document.querySelector('#view').getBoundingClientRect(); return l.map((el) => el.getBoundingClientRect()).filter((r) => r.top > v.top + 8 && r.bottom < v.bottom - 8).map((r) => [r.left + r.width / 2, r.top + r.height / 2]); });
    expect(cartes.length, `${nom} : des cartes sont sous les yeux`).toBeGreaterThan(2);
    for (const p of [cartes[0], cartes.at(-1), [10, cartes[0][1]]]) { await descendre(page, 0); await glisser(page, p, -220); expect(await haut(page), `${nom} : le doigt posé en ${p.map(Math.round)} fait monter la page`).toBeGreaterThan(60); await glisser(page, [p[0], 420], 220); expect(await haut(page), `${nom} : et la fait redescendre`).toBeLessThan(60); }
    expect(await stripCards(page).count(), `${nom} : glisser ne choisit aucune carte`).toBe(0);
  }
});

const notes = (page) => page.evaluate(async () => { const charger = (p) => import(new URL(p, location.href).href); const [db, c] = await Promise.all([charger('db.js'), charger('modules/carnet.js')]); return c.normalizeCarnet(await db.getSetting(c.CARNET_KEY, [])).length; });
const deuxFois = async (page, [x, y], ms) => { await page.mouse.click(x, y); await page.waitForTimeout(ms); await page.mouse.click(x, y); };
test('Lot 1 k — un double toucher sur « ＋ Noter » n’écrit rien ; un vrai choix marche du premier coup', async ({ page }) => {
  test.setTimeout(90_000); await openTalkGrid(page); await unlockParent(page); await replier(page); await espace(page, 'home');
  const plus = page.locator('.carnet-quick-btn').first(); await expect(plus).toBeVisible(); const fenetre = page.locator('[data-fenetre="carnet-choix"]'); const choix = fenetre.locator('.carnet-tag');
  // Où tombent les choix : on amène « ＋ Noter » exactement dessous.
  await plus.click(); await expect(choix.first()).toBeVisible(); await page.waitForTimeout(700); const cibles = await choix.evaluateAll((l) => l.map((el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })); await fenetre.locator('.carnet-close').click(); await expect(fenetre).toHaveCount(0);
  let essais = 0;
  for (const [x, y] of cibles) {
    if (essais === 3) break;
    await page.locator('#view').evaluate((el) => { el.scrollTop = 0; }); const b0 = await plus.boundingBox(); await page.locator('#view').evaluate((el, n) => { el.scrollTop = n; }, b0.y + b0.height / 2 - y); const b = await plus.boundingBox();
    if (Math.abs(b.y + b.height / 2 - y) > b.height / 2 - 3) continue; // la page n'est pas assez longue pour l'amener là
    const p = [Math.min(Math.max(x, b.x + 6), b.x + b.width - 6), y]; await page.waitForTimeout(700); essais += 1;
    for (const ms of [40, 140, 260]) {
      await deuxFois(page, p, ms); await page.waitForTimeout(250); expect(await notes(page), `deux touchers à ${ms} ms : aucune note`).toBe(0); await expect(fenetre, 'la liste est ouverte, rien n’est choisi').toBeVisible(); await expect(choix.first()).toBeVisible();
      await page.waitForTimeout(700); await fenetre.locator('.carnet-close').click(); await expect(fenetre).toHaveCount(0); await page.waitForTimeout(700);
    }
  }
  expect(essais, 'au moins une place où un choix s’ouvre sous le doigt').toBeGreaterThan(0);
  await plus.click(); await page.waitForTimeout(650); await fenetre.locator('[data-tag]').first().click(); await expect.poll(() => notes(page), 'un vrai choix écrit sa note du premier coup').toBe(1);
});

test('Lot 1 k bis — « Enregistrer le fichier » touché deux fois ne dit pas « je l’ai trouvé » à la place du parent', async ({ page, browserName }) => {
  await openTalkGrid(page); await unlockParent(page); await replier(page, false); await page.locator('#export').click(); const bouton = page.locator('#backup-save'); await expect(bouton).toBeVisible(); await bouton.scrollIntoViewIfNeeded(); await page.waitForTimeout(700);
  const attente = page.waitForEvent('download'); await deuxFois(page, await milieu(bouton), 180); await attente; await page.waitForTimeout(400);
  await expect(page.locator('#backup-panel').getByRole('button', { name: 'Je l’ai trouvé' }), browserName).toBeVisible();
  expect(await page.evaluate(async () => (await (await import(new URL('db.js', location.href).href)).getSetting('lastBackupAt')) || 0), 'la sauvegarde n’est pas dite faite').toBe(0);
  await page.waitForTimeout(700); await page.locator('#backup-panel').getByRole('button', { name: 'Je l’ai trouvé' }).click(); await expect(page.locator('#backup-panel')).toContainText('Gardez aussi une copie ailleurs');
});

test('Lot 1 l — chaque page s’ouvre en haut ; une note, une photo ou une relecture ne la remontent pas', async ({ page }) => {
  test.setTimeout(90_000); await page.setViewportSize({ width: 390, height: 664 }); await openTalkGrid(page); await unlockParent(page); await replier(page); await espace(page, 'home');
  const plus = page.locator('.carnet-quick-btn').first(); await expect(plus).toBeVisible();
  for (const [de, vers] of [['home', 'talk'], ['talk', 'home'], ['progress', 'home'], ['home', 'progress'], ['progress', 'talk'], ['session', 'home'], ['routines', 'home'], ['home', 'home']]) {
    await espace(page, de); await expect.poll(() => page.locator('#view').evaluate((el) => el.scrollHeight - el.clientHeight), `${de} est plus haut que l’écran`).toBeGreaterThan(60);
    expect(await descendre(page), `${de} : la page descend`).toBeGreaterThan(30); await espace(page, vers); await page.waitForTimeout(250); expect(await haut(page), `de ${de} à ${vers} : la page s’ouvre en haut`).toBe(0);
  }
  // Le même écran, redessiné, ne bouge pas.
  await espace(page, 'home'); await page.waitForTimeout(400); const ici = await descendre(page, 260); expect(ici).toBeGreaterThan(100);
  for (const [quoi, faire] of [['une relecture', () => document.dispatchEvent(new CustomEvent('kalimati-data-updated'))], ['une photo reçue', () => document.dispatchEvent(new CustomEvent('visual-changed', { detail: {} }))]]) { await page.evaluate(faire); await page.waitForTimeout(500); expect(Math.abs(await haut(page) - ici), `${quoi} : la page ne bouge pas`).toBeLessThanOrEqual(2); }
  await descendre(page, 0); await plus.scrollIntoViewIfNeeded(); const avant = await haut(page); await plus.click(); await page.waitForTimeout(700); await page.locator('[data-fenetre="carnet-choix"] .carnet-tag').first().click(); await page.waitForTimeout(700); await page.getByRole('button', { name: 'Non merci' }).click();
  await expect(page.locator('[data-fenetre="carnet-choix"]')).toHaveCount(0); await page.waitForTimeout(200); expect(Math.abs(await haut(page) - avant), 'une note ajoutée : la page ne bouge pas').toBeLessThanOrEqual(2);
  // Le cadenas se ferme en bas de l'accueil : l'enfant voit le haut du sien.
  await descendre(page); await page.waitForTimeout(1600); await page.locator('#lock').click(); await expect(page.locator('body')).not.toHaveClass(/\bparent\b/); expect(await haut(page), 'l’enfant voit le haut de son accueil').toBe(0);
});
