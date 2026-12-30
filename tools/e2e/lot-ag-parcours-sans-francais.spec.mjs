// Lot AG (v11.06) — tout ce qui n'apparaît qu'après une action, en darija et en arabe : aucun mot français, écrit ou dit.
// 11.21 : les mêmes trajets aussi en darija écrite en lettres latines (« latin »). Là, un mot en lettres latines n'est plus une preuve : support.mjs dit ce qui est du français.
// Défaut du parent (22/12) : « quand on gagne un autocollant, le message est en français ». Les contrôles d'avant ouvraient
// toujours un jeu d'abord, ce qui mettait la bonne langue. Ici, on part de l'accueil, sans passer par un jeu.
// Le témoin regarde chaque image dessinée : un message qui passe une demi-seconde est vu aussi.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache, poserLecteurLatin } from './support.mjs';
const codeDe = (lang) => (lang === 'latin' ? 'dr' : lang); const ecritureDe = (lang) => (lang === 'latin' ? 'latin' : 'arabe');

test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

// Faux téléphone et témoin, posés avant l'application.
const poser = (page) => page.addInitScript(() => {
  window.dits = []; window.sons = []; window.vus = new Set();
  const fake = { speaking: false, pending: false, getVoices: () => [], resume() {}, cancel() {}, pause() {}, addEventListener() {}, removeEventListener() {}, speak(u) { window.dits.push(`${u.lang} | ${u.text}`); setTimeout(() => u.onend && u.onend(), 0); } };
  Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
  window.AudioContext = undefined; window.webkitAudioContext = undefined;
  window.Audio = class { constructor(url = '') { this.src = url; } load() {} addEventListener() {} removeEventListener() {} play() { window.sons.push(this.src || ''); setTimeout(() => this.onended && this.onended(), 0); return Promise.resolve(); } pause() {} };
  const NOMS = /\b(?:Kalimati|Lina|KALI-[\w-]*|ABC|PDF|QR|ARASAAC)\b/g;
  const suspect = (text) => (window.pasEncoreDarija ? window.pasEncoreDarija(text) : /[A-Za-z\u00C0-\u024F]{2,}/.test(text.replace(NOMS, '')));
  const lire = () => {
    if (window.temoin && document.body) {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = walker.currentNode.nodeValue.trim();
        const el = walker.currentNode.parentElement;
        if (!el || !suspect(text) || el.closest('style,script,[translate="no"]')) continue;
        const box = el.getBoundingClientRect();
        if (box.width && box.height && getComputedStyle(el).visibility !== 'hidden') window.vus.add(text);
      }
      for (const el of document.querySelectorAll('[aria-label]')) if (el.offsetParent && !el.closest('[translate="no"]') && suspect(el.getAttribute('aria-label'))) window.vus.add(`aria : ${el.getAttribute('aria-label')}`);
    }
    requestAnimationFrame(lire);
  };
  requestAnimationFrame(lire);
});

const accueil = async (page, lang, ecriture = ecritureDe(lang)) => {
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await page.evaluate(async ([code, script]) => {
    const db = await import('/db.js');
    await db.setSetting('lang', code); await db.setSetting('darijaScript', script);
  }, [codeDe(lang), ecriture]);
  await page.reload();
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  if (lang === 'latin') await poserLecteurLatin(page);
  await page.waitForTimeout(600);
  await page.evaluate(() => { window.vus.clear(); window.dits.length = 0; window.sons.length = 0; window.temoin = true; });
};

const verdict = async (page, etape) => {
  await page.waitForTimeout(400);
  const { vus, dits, sons } = await page.evaluate(() => ({ vus: [...window.vus], dits: window.dits.filter((x) => /\| .*[A-Za-z\u00C0-\u024F]{2}/.test(x)), sons: window.sons.filter((x) => x.includes('voix/fr/')) }));
  expect.soft(vus, `${etape} : français à l’écran`).toEqual([]);
  expect.soft(dits, `${etape} : français dit`).toEqual([]);
  expect.soft(sons, `${etape} : enregistrement français`).toEqual([]);
  // Lot AL (T01) : une phrase restée en français n'est pas dite du tout en darija ou en arabe. Ce silence passait pour un bon résultat.
  const muettes = await page.evaluate(async () => (await import('/speech.js')).textesFrancaisNonDits());
  expect.soft(muettes, `${etape} : phrase pas traduite, donc jamais dite`).toEqual([]);
  await page.evaluate(() => { window.vus.clear(); window.dits.length = 0; window.sons.length = 0; });
};
const toucher = (page, selector, n = 0) => page.locator(selector).nth(n).dispatchEvent('click');
const parle = async (page) => expect.poll(() => page.evaluate(() => window.dits.length + window.sons.length)).toBeGreaterThan(0);

for (const lang of ['dr', 'ar', 'latin']) {
  test(`${lang} : un jeu joué jusqu’à la cinquième étoile, erreurs comprises`, async ({ page }) => {
    test.setTimeout(150000);
    await poser(page);
    await accueil(page, lang);
    await page.evaluate(async (l) => {
      const spaces = await import('/modules/spaces.js'); const db = await import('/db.js');
      const holder = document.createElement('div'); holder.id = 'essai'; holder.style.cssText = 'position:fixed;inset:0;overflow:auto;z-index:900;background:#fff';
      document.body.append(holder);
      (await import('/modules/widgets.js')).markGameDemoSeen('B.1', { persist: false });
      // Quatre étoiles déjà gagnées : la cinquième demande une bonne réponse du premier coup dans le jeu.
      const { addStar } = await import('/modules/rewards-kids.js');
      for (let i = 0; i < 4; i += 1) { addStar(); await new Promise((r) => { setTimeout(r, 1550); }); }
      spaces.createNavigator({ container: holder, state: { lang: l, parent: false, cards: await db.getAllCards(), onlyReviewed: false }, goHome() {}, renderAll() {}, renderAllTalk() {} }).openGoal('B.1');
    }, codeDe(lang));
    // On touche les images une par une : les mauvaises réponses et l'aide passent aussi devant le témoin.
    // Une limite de temps, pas de touchers : en darija chaque manche attend la fin du vrai son (54 s pour cinq étoiles, 38 s en arabe).
    const fin = Date.now() + 90000;
    for (let i = 0; Date.now() < fin && !(await page.locator('.kid-overlay .theme-tile').count()); i += 1) {
      await page.evaluate((n) => {
        const list = [...document.querySelectorAll('#essai .choices .choice:not(.right):not(.wrong)')].filter((el) => el.offsetParent);
        const next = [...document.querySelectorAll('#essai .next-btn, #essai .btn.next')].find((el) => el.offsetParent);
        (list[n % Math.max(1, list.length)] || next)?.click();
      }, i);
      await page.waitForTimeout(450);
    }
    await expect(page.locator('.kid-overlay .theme-tile').first()).toBeVisible();
    await verdict(page, 'jeu gagné, autocollant');
  });

  test(`${lang} : cinq étoiles hors des jeux, autocollant, jardin, habits de Nour, fin de la routine`, async ({ page }) => {
    test.setTimeout(90000);
    await poser(page);
    await accueil(page, lang);
    await toucher(page, '.home-grid .tile-day');
    await expect(page.locator('.sched-check').first()).toBeVisible();
    await verdict(page, 'Ma journée');
    // Cinq étoiles gagnées hors des écrans de jeu (ateliers, soins, tableaux) : la barre d'étoiles n'a jamais été affichée.
    await page.evaluate(async () => {
      const { addStar } = await import('/modules/rewards-kids.js');
      for (let i = 0; i < 5; i += 1) { addStar(); await new Promise((r) => { setTimeout(r, 1550); }); }
    });
    await expect(page.locator('.kid-overlay .theme-tile').first()).toBeVisible();
    await parle(page);
    await verdict(page, 'choisir un thème');
    await toucher(page, '.kid-overlay .theme-tile');
    await expect(page.locator('.kid-overlay .sticker-pick').first()).toBeVisible();
    await verdict(page, 'choisir un autocollant');
    await toucher(page, '.kid-overlay .sticker-pick');
    await expect(page.locator('.kid-overlay .sticker-new')).toBeVisible();
    await verdict(page, 'autocollant gagné');
    await toucher(page, '.kid-overlay .btn.primary');
    await expect(page.locator('.kid-overlay .garden')).toBeVisible();
    await verdict(page, 'jardin');
    await toucher(page, '.kid-overlay .btn.primary');
    await expect(page.locator('.kid-overlay .wardrobe-item').first()).toBeVisible();
    await verdict(page, 'habiller Nour');
    const habits = await page.locator('.kid-overlay .wardrobe-item').count();
    for (let i = 0; i < habits; i += 1) { await toucher(page, '.kid-overlay .wardrobe-item', i); await page.waitForTimeout(60); }
    await verdict(page, 'choisir un habit, ou pas assez d’étoiles');
    await toucher(page, '.kid-overlay .garden-head .btn');
    for (let i = 0; i < 25 && await page.locator('.sched-row:not(.done) .sched-check').count(); i += 1) {
      await page.locator('.sched-row:not(.done) .sched-check').first().dispatchEvent('click');
      await page.waitForTimeout(350);
      if (await page.locator('.kid-overlay').count()) await page.evaluate(() => document.querySelector('.kid-overlay').click());
    }
    await expect(page.locator('.sched-row:not(.done)'), 'toutes les étapes sont cochées').toHaveCount(0);
    await page.waitForTimeout(1500);
    await verdict(page, 'routine finie');
  });

  test(`${lang} : histoire jusqu’à la fin, ami gagné, album, jardin vide`, async ({ page }) => {
    test.setTimeout(90000);
    await poser(page);
    await accueil(page, lang);
    await page.evaluate(async () => { (await import('/modules/rewards-kids.js')).openGarden(); });
    await expect(page.locator('.kid-overlay')).toBeVisible();
    await verdict(page, 'jardin vide');
    await page.evaluate(async (l) => {
      document.querySelector('.kid-overlay').click();
      const holder = document.createElement('div'); holder.id = 'essai'; holder.style.cssText = 'position:fixed;inset:0;overflow:auto;z-index:900;background:#fff';
      document.body.append(holder);
      const { storiesView } = await import('/modules/stories.js');
      const view = storiesView({ isParent: () => false, lang: () => l, onCleanup() {} });
      holder.append(view.element || await view);
    }, codeDe(lang));
    await expect(page.locator('#essai .section-tile').first()).toBeVisible();
    await toucher(page, '#essai .section-tile');
    for (let i = 0; i < 12 && await page.locator('#essai .story-page').count(); i += 1) {
      await toucher(page, '#essai .story-page');
      await page.waitForTimeout(120);
      await page.locator('#essai .btn.primary').last().dispatchEvent('click');
      await page.waitForTimeout(250);
    }
    await expect(page.locator('#essai .story-page'), 'l’histoire est allée jusqu’à la fin').toHaveCount(0);
    await verdict(page, 'histoire finie');
    await page.evaluate(async (l) => {
      const spaces = await import('/modules/spaces.js'); const db = await import('/db.js');
      const { recordTrial } = await import('/modules/aba.js');
      const holder = document.getElementById('essai'); holder.replaceChildren();
      (await import('/modules/widgets.js')).markGameDemoSeen('B.1', { persist: false });
      spaces.createNavigator({ container: holder, state: { lang: l, parent: false, cards: await db.getAllCards(), onlyReviewed: false }, goHome() {}, renderAll() {}, renderAllTalk() {} }).openGoal('B.1');
      await new Promise((r) => { setTimeout(r, 500); });
      // 11.07 (réponse 49) : l'autocollant de l'ami arrive après 5 réussites, plus 3.
      for (let i = 0; i < 5; i += 1) await recordTrial('B.1', 'plus', { item: `i${i}`, meta: { engine: 'R1' } });
    }, codeDe(lang));
    await expect(page.locator('.friend-reward-card')).toBeVisible();
    await verdict(page, 'ami gagné');
    await toucher(page, '.friend-reward-card .btn.ghost');
    await parle(page);
    await toucher(page, '.friend-reward-card .btn.primary');
    await expect(page.locator('.album-dialog')).toBeVisible();
    await toucher(page, '.album-friend-card.is-unlocked');
    await verdict(page, 'album des amis');
  });

  test(`${lang} : langue changée sans recharger, puis autocollant, album et masque`, async ({ page }) => {
    await poser(page);
    await accueil(page, 'fr', ecritureDe(lang));
    await page.evaluate(() => { window.temoin = false; });
    // Lot AL (T01) : le vrai geste, le bouton de langue puis la fenêtre. Avant, l'essai touchait un bouton caché des réglages et avalait l'erreur.
    await toucher(page, '#btn-lang');
    await toucher(page, `.lang-dialog .lang-choice[lang="${{ dr: 'ar-MA', ar: 'ar-SA', latin: 'ar-Latn' }[lang]}"]`);
    await expect.poll(() => page.evaluate(async () => (await import('/modules/section-i18n.js')).getActiveLang())).toBe(codeDe(lang));
    if (lang === 'latin') await poserLecteurLatin(page);
    await page.waitForTimeout(1500);
    await page.evaluate(() => { window.vus.clear(); window.dits.length = 0; window.sons.length = 0; window.temoin = true; });
    await verdict(page, 'accueil après le changement');
    await page.evaluate(async () => { (await import('/modules/rewards-kids.js')).openStickerPicker(); });
    await expect(page.locator('.kid-overlay .theme-tile').first()).toBeVisible();
    await verdict(page, 'autocollant après le changement');
    // Écrans ouverts avec la valeur par défaut des fonctions (« fr ») : c'était la cause du défaut.
    await page.evaluate(async () => {
      document.querySelector('.kid-overlay').click();
      const friends = await import('/modules/friends.js');
      await friends.unlockFriendSticker('nour');
      await friends.openFriendsAlbumModal();
    });
    await toucher(page, '.album-friend-card.is-unlocked');
    await verdict(page, 'album ouvert sans langue');
    await page.evaluate(async () => {
      document.querySelector('.album-dialog').remove();
      const holder = document.createElement('div'); holder.id = 'essai'; holder.style.cssText = 'position:fixed;inset:0;overflow:auto;z-index:900;background:#fff';
      document.body.append(holder);
      holder.append((await import('/modules/voice-mask.js')).voiceMaskWorkshop({ onCleanup() {} }));
    });
    await expect(page.locator('#essai .voice-mask')).toBeVisible();
    const masques = await page.locator('#essai button').all();
    expect(masques.length).toBeGreaterThan(0);
    for (const b of masques) { await b.dispatchEvent('click'); await page.waitForTimeout(80); }
    await verdict(page, 'atelier des masques');
  });

  test(`${lang} : aide, pause, toilettes, coin calme, bande de phrase et cadenas`, async ({ page }) => {
    test.setTimeout(90000);
    await poser(page);
    await accueil(page, lang);
    const ouverts = 'dialog[open] button, [role="dialog"] button, .calm button, .calm-overlay button';
    const raccourcis = await page.locator('.util:visible').count();
    expect(raccourcis).toBeGreaterThan(2);
    // Chaque bouton du haut, puis tout ce que sa fenêtre propose.
    for (let r = 0; r < raccourcis; r += 1) {
      const bouton = page.locator('.util:visible').nth(r);
      const id = (await bouton.getAttribute('data-kind')) || (await bouton.getAttribute('id')) || `raccourci ${r + 1}`;
      await bouton.dispatchEvent('click');
      await page.waitForTimeout(500);
      for (let i = 0; i < 14; i += 1) {
        const reste = await page.evaluate(([sel, n]) => {
          const list = [...document.querySelectorAll(sel)].filter((el) => el.offsetParent && !el.disabled);
          list[n]?.click();
          return n < list.length;
        }, [ouverts, i]);
        if (!reste) break;
        await page.waitForTimeout(120);
      }
      await verdict(page, id);
      await page.goto('/');
      await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
      if (lang === 'latin') await poserLecteurLatin(page);
      await page.waitForTimeout(600);
      await page.evaluate(() => { window.vus.clear(); window.dits.length = 0; window.sons.length = 0; window.temoin = true; });
    }
    // Parler : phrase composée, dite, effacée, reprise.
    await toucher(page, '.home-grid .tile-talk');
    await expect(page.locator('#grid .card, .grid .card').first()).toBeVisible();
    for (let i = 0; i < 4; i += 1) { await toucher(page, '#grid .card, .grid .card', i); await page.waitForTimeout(200); }
    await expect(page.locator('#strip-cards button.card'), 'la phrase contient des mots').not.toHaveCount(0);
    await page.evaluate(async () => {
      for (const b of document.querySelectorAll('.strip-btn, #strip button')) { if (b.id !== 'btn-lang' && b.offsetParent) { b.click(); await new Promise((r) => { setTimeout(r, 250); }); } }
    });
    await verdict(page, 'bande de phrase');
  });
}
