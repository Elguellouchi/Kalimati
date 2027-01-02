// 11.21 — la darija en lettres latines, dans de vrais navigateurs. Avant, 35 jeux au moins disaient du français avec la voix du téléphone,
// et l'écran restait en français. Ici : chaque jeu est ouvert et touché, puis les écrans de l'enfant et ceux de l'adulte, cadenas ouvert.
// Les trajets de l'enfant (autocollants, histoire, routine, coin calme, bande de phrase) sont dans lot-ag-parcours-sans-francais.spec.mjs.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache, poserLecteurLatin, unlockParent } from './support.mjs';

test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
  // Un faux téléphone note ce que sa voix reçoit ; les sons enregistrés sont notés quand l'application les demande.
  await page.addInitScript(() => {
    window.dits = []; window.sons = [];
    const faux = { speaking: false, pending: false, getVoices: () => [], resume() {}, cancel() {}, pause() {}, addEventListener() {}, removeEventListener() {},
      speak(u) { if (u.text.trim()) window.dits.push(`${u.lang} | ${u.text}`); setTimeout(() => u.onend?.(), 0); } };
    Object.defineProperty(window, 'speechSynthesis', { value: faux, configurable: true });
    window.AudioContext = undefined; window.webkitAudioContext = undefined;
    window.Audio = class { constructor(url = '') { this.src = url; } load() {} addEventListener() {} removeEventListener() {} play() { window.sons.push(this.src || ''); setTimeout(() => this.onended?.(), 0); return Promise.resolve(); } pause() {} };
  });
});

async function ouvrirEnLatin(page, reglages = {}) {
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await page.evaluate(async (autres) => {
    const db = await import('/db.js');
    for (const [cle, valeur] of Object.entries({ lang: 'dr', darijaScript: 'latin', ...autres })) await db.setSetting(cle, valeur);
  }, reglages);
  await page.reload();
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await page.waitForTimeout(500);
}

// Tout ce qui se voit et tout ce que lit un lecteur d'écran, dans la zone demandée.
const restes = (page, zone = 'body') => page.evaluate((selecteur) => {
  const vus = new Set();
  for (const racine of document.querySelectorAll(selecteur)) {
    const marche = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
    while (marche.nextNode()) {
      const el = marche.currentNode.parentElement; if (!el || el.closest('style,script,[translate="no"]') || !el.getClientRects().length) continue;
      if (window.pasEncoreDarija(marche.currentNode.nodeValue)) vus.add(marche.currentNode.nodeValue.trim());
    }
    for (const el of racine.querySelectorAll('[aria-label],[placeholder],[data-invite],[data-titre]')) if (el.getClientRects().length && !el.closest('[translate="no"]')) for (const nom of ['aria-label', 'placeholder', 'data-invite', 'data-titre']) if (el.getAttribute(nom) && window.pasEncoreDarija(el.getAttribute(nom))) vus.add(`${nom} : ${el.getAttribute(nom)}`);
  }
  return [...vus];
}, zone);

// Les 134 jeux, en quatre parts : le vrai écran, la vraie peinture, un toucher sur 🔊 puis sur deux boutons.
// Partie 2 (02/01/2027) : cadenas fermé, puis ouvert. L'enfant et l'adulte ne lisent plus les mêmes mots ; neuf écrans n'existent que pour l'adulte.
for (const part of [0, 1, 2, 3]) {
  test(`jeux, part ${part + 1} sur 4 : la darija écrite et dite, jamais du français`, async ({ page }, testInfo) => {
    test.skip(!['iphone-13-webkit', 'pixel-5-chromium'].includes(testInfo.project.name), 'un iPhone et un Android suffisent pour ouvrir tous les jeux');
    test.setTimeout(240_000);
    await ouvrirEnLatin(page); await poserLecteurLatin(page, { arabeAdmis: true });
    const jeux = await page.evaluate(async (p) => {
      const { REGISTRY } = await import('/modules/spaces.js'); const { NEXT_EXERCISES } = await import('/modules/ex-next.js');
      return Object.keys({ ...REGISTRY, ...NEXT_EXERCISES }).filter((_, i) => i % 4 === p);
    }, part);
    expect(jeux.length).toBeGreaterThan(30);
    const francais = []; let entendus = 0; let reserves = 0;
    for (const id of jeux) for (const adulte of [false, true]) {
      const ouvert = await page.evaluate(async ([jeu, adulte]) => {
        const spaces = await import('/modules/spaces.js'); const db = await import('/db.js');
        (await import('/modules/widgets.js')).markGameDemoSeen(jeu, { persist: false });
        document.getElementById('essai')?.remove(); window.dits.length = 0; window.sons.length = 0;
        const boite = document.createElement('div'); boite.id = 'essai'; boite.style.cssText = 'position:fixed;inset:0;overflow:auto;z-index:900;background:#fff'; document.body.append(boite);
        window.cartes ||= await db.getAllCards(); document.body.classList.toggle('parent', adulte);
        spaces.createNavigator({ container: boite, state: { lang: 'dr', parent: adulte, cards: window.cartes, onlyReviewed: false }, goHome() {}, renderAll() {}, renderAllTalk() {} }).openGoal(jeu);
        return (await import('/modules/ecrans-adulte.js')).ouvertA(jeu, adulte);
      }, [id, adulte]);
      if (!ouvert) { reserves += 1; continue; }
      const qui = `${id}, cadenas ${adulte ? 'ouvert' : 'fermé'}`;
      await page.waitForTimeout(250);
      for (const quoi of ['🔊', '', '']) {
        await page.evaluate((signe) => { const liste = [...document.querySelectorAll('#essai button')].filter((b) => b.offsetParent && !b.disabled && !/🎙|⏭|←|→|⚙/.test(b.textContent)); (signe ? liste.find((b) => b.textContent.includes(signe)) : liste.filter((b) => !b.textContent.includes('🔊'))[Math.floor(liste.length / 2)] || liste[0])?.click(); }, quoi);
        await page.waitForTimeout(120);
      }
      const { dits, sons } = await page.evaluate(() => ({ dits: [...window.dits], sons: [...window.sons] })); entendus += sons.length;
      francais.push(...(await restes(page, '#essai')).map((t) => `${qui} écrit : ${t}`), ...dits.filter((t) => /\| .*[A-Za-z\u00C0-\u024F]{2}/.test(t)).map((t) => `${qui} dit : ${t}`), ...sons.filter((t) => t.includes('voix/fr/')).map((t) => `${qui} son : ${t}`));
    }
    expect(reserves, 'les écrans de l’adulte ne sont pas tous oubliés').toBeLessThan(jeux.length / 4);
    expect(entendus, 'les jeux parlent vraiment').toBeGreaterThan(jeux.length / 2);
    expect(francais).toEqual([]);
  });
}

test('les écrans de l’enfant : Accueil, Parler, Jeux, Ma journée, Émotions', async ({ page }) => {
  test.setTimeout(90_000);
  await ouvrirEnLatin(page); await poserLecteurLatin(page);
  expect.soft(await restes(page), 'Accueil').toEqual([]);
  for (const espace of ['talk', 'session', 'routines', 'emotions']) {
    await page.locator(`#spaces [data-space="${espace}"]`).dispatchEvent('click');
    await page.waitForTimeout(900);
    expect.soft(await restes(page), espace).toEqual([]);
  }
});

test('les boutons de Parler parlent darija, jamais avec la voix du téléphone', async ({ page }) => {
  test.setTimeout(90_000);
  await ouvrirEnLatin(page); await poserLecteurLatin(page);
  await page.locator('#spaces [data-space="talk"]').dispatchEvent('click');
  await expect(page.locator('.talk')).toBeVisible();
  // Sur un téléphone, seul « Oups » se voit ; sur un grand écran, les trois. Les quatre boutons sont dans la page : chacun est essayé, partout.
  const puces = page.locator('.rail-chip'); const n = await puces.count(); expect(n).toBe(4); expect(await puces.filter({ visible: true }).count()).toBeGreaterThan(0);
  for (let i = 0; i < n; i += 1) { await puces.nth(i).dispatchEvent('click'); await page.waitForTimeout(250); }
  const { dits, sons } = await page.evaluate(() => ({ dits: window.dits, sons: window.sons }));
  expect(sons.filter((x) => x.includes('/voix/dr/')).length).toBeGreaterThan(2);
  expect(dits).toEqual([]); expect(sons.filter((x) => x.includes('voix/fr/'))).toEqual([]);
});

test('les écrans de l’adulte, cadenas ouvert : la darija, jamais du français', async ({ page }) => {
  test.setTimeout(150_000);
  await ouvrirEnLatin(page); await unlockParent(page); await poserLecteurLatin(page);
  for (const espace of ['home', 'talk', 'session', 'routines', 'emotions', 'progress']) {
    await page.locator(`#spaces [data-space="${espace}"]`).dispatchEvent('click');
    await page.waitForTimeout(1200);
    await page.evaluate(() => document.querySelectorAll('main details').forEach((d) => { d.open = true; }));
    await page.waitForTimeout(500);
    expect.soft(await restes(page), espace).toEqual([]);
  }
});

test('changer d’écriture sans recharger : latin, arabe, latin', async ({ page }) => {
  await ouvrirEnLatin(page); await poserLecteurLatin(page);
  const titre = page.locator('.home-grid .tile-talk');
  await expect(titre).toContainText(/[a-z]{3}/); await expect(titre).not.toContainText(/[\u0621-\u064A]{3}/);
  const ecrire = (script) => page.evaluate(async (s) => { const db = await import('/db.js'); await db.setSetting('darijaScript', s); }, script);
  await ecrire('arabe'); await page.reload(); await expect(titre).toContainText(/[\u0621-\u064A]{3}/); await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await ecrire('latin'); await page.reload(); await expect(titre).toContainText(/[a-z]{3}/); await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});
