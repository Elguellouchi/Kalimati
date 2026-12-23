// son-delai.spec.mjs — Lot K (K4) : le son part-il avec le doigt ?
// Mesure, pour 6 cartes de « Mes mots » puis 6 de « Manger », le délai entre
// `pointerdown` sur la carte et le vrai début de lecture (événement `playing`).
// Trois cas : premier toucher à froid, toucher répété, réseau ralenti (800 ms).
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK } from './support.mjs';

const PROFILES = ['iphone-13-safari-reel', 'pixel-5-chromium'];

// Instrumente la page : date du pointerdown et date du vrai début du son, par les deux chemins.
// Lot K ter : soit l'événement `playing` d'un HTMLMediaElement, soit l'appel à
// AudioBufferSourceNode.start (Web Audio). L'heure de départ ajoute la latence du contexte
// (baseLatency + outputLatency) quand le navigateur la donne.
function instrument() {
  if (window.__tapInstrumented) return;
  window.__tapInstrumented = true;
  window.__press = { at: 0, card: null };
  window.__audioStart = 0;
  window.__bufferStarts = 0;
  document.addEventListener('pointerdown', (event) => {
    const card = event.target.closest?.('button.card[data-card-id]');
    if (!card) return;
    window.__press = { at: performance.now(), card: card.dataset.cardId };
    window.__audioStart = 0;
  }, true);
  const nativePlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function play(...args) {
    const media = this;
    media.addEventListener('playing', () => {
      if (window.__press.at && !window.__audioStart) window.__audioStart = performance.now();
    }, { once: true });
    return nativePlay.apply(media, args);
  };
  if (typeof AudioBufferSourceNode !== 'undefined' && AudioBufferSourceNode.prototype) {
    const nativeStart = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function start(...args) {
      if (window.__press.at && !window.__audioStart) {
        const ctx = this.context;
        let latency = 0;
        if (ctx) {
          if (Number.isFinite(ctx.baseLatency)) latency += ctx.baseLatency * 1000;
          if (Number.isFinite(ctx.outputLatency)) latency += ctx.outputLatency * 1000;
        }
        window.__audioStart = performance.now() + latency;
      }
      window.__bufferStarts += 1;
      return nativeStart.apply(this, args);
    };
  }
  // K4 : les lecteurs préparés par `voice-ready.js` ne sont pas dans le DOM. On garde une
  // trace de leur état pour attendre qu'un mp3 soit vraiment chargé avant de mesurer.
  window.__audios = [];
  const NativeAudio = window.Audio;
  function TrackedAudio(...args) {
    const audio = new NativeAudio(...args);
    window.__audios.push(audio);
    return audio;
  }
  TrackedAudio.prototype = NativeAudio.prototype;
  window.Audio = TrackedAudio;
}

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};

async function openTalk(page) {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  // KB2 : on mesure le téléphone déjà installé. Au tout premier lancement, le Service Worker
  // met en cache plus de mille fichiers en arrière-plan et sature le réseau quelques secondes ;
  // ce n'est pas le cas visé. On attend que le cache hors ligne ne grossisse plus.
  await page.evaluate(async () => {
    if (!navigator.serviceWorker) return;
    await navigator.serviceWorker.ready;
    if (typeof caches === 'undefined') return;
    const name = (await caches.keys()).find((key) => /^kalimati-v\d/.test(key));
    if (!name) return;
    let previous = -1;
    let stable = 0;
    const start = performance.now();
    while (performance.now() - start < 15000 && stable < 3) {
      const size = (await (await caches.open(name)).keys()).length;
      stable = size === previous ? stable + 1 : 0;
      previous = size;
      if (stable < 3) await new Promise((resolve) => setTimeout(resolve, 150));
    }
  });
  await page.locator(HOME_TILE_TALK).dispatchEvent('click');
  await expect(page.locator('main .grid button.card').filter({ visible: true }).first()).toBeVisible({ timeout: 5000 });
}

async function tapAndMeasure(page, cards, index, holdMs = 120) {
  const card = cards.nth(index % (await cards.count()));
  await card.scrollIntoViewIfNeeded();
  const box = await card.boundingBox();
  if (!box) return null;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.evaluate(() => { window.__press = { at: 0, card: null }; window.__audioStart = 0; });
  await page.mouse.down();
  await page.waitForTimeout(holdMs);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.__audioStart), { timeout: 5000 }).toBeGreaterThan(0);
  return page.evaluate(() => Math.round(window.__audioStart - window.__press.at));
}

async function measureCategory(page, category, count = 10, holdMs = 120) {
  const firstCard = page.locator('main .grid button.card[data-card-id]').filter({ visible: true }).first();
  if (category) {
    const pill = page.locator(`.talk-cat[data-cat="${category}"]`);
    // Lot K (K4) : ne pas recliquer une catégorie déjà ouverte. Un second clic relance le
    // rendu et la grille précédente reste visible un instant : on mesurerait une carte périmée.
    const active = await pill.evaluate((el) => el.classList.contains('active'));
    if (!active) {
      const beforeId = await firstCard.getAttribute('data-card-id');
      await pill.click();
      // On attend que la grille affiche vraiment les cartes de la nouvelle catégorie.
      await expect.poll(() => firstCard.getAttribute('data-card-id'), { timeout: 5000 }).not.toBe(beforeId);
    }
    await expect(firstCard).toBeVisible();
  }
  const cards = page.locator('main .grid button.card[data-card-id]').filter({ visible: true });
  const delays = [];
  for (let i = 0; i < count; i += 1) {
    const delay = await tapAndMeasure(page, cards, i, holdMs);
    if (delay !== null) delays.push(delay);
    await page.waitForTimeout(500); // laisse le cooldown de 400 ms passer
  }
  return delays;
}

// Lot K bis (KB2) : une catégorie jamais ouverte, touchée tout de suite après son ouverture.
async function openFreshCategory(page, category) {
  const pill = page.locator(`.talk-cat[data-cat="${category}"]`);
  await expect(pill).toBeVisible();
  await pill.click();
  const first = page.locator('main .grid button.card[data-card-id]').filter({ visible: true }).first();
  await expect(first).toBeVisible();
  return first;
}

async function measureFreshCategory(page, category, count = 5, holdMs = 80) {
  await openFreshCategory(page, category);
  const cards = page.locator('main .grid button.card[data-card-id]').filter({ visible: true });
  const delays = [];
  for (let i = 0; i < count; i += 1) {
    const delay = await tapAndMeasure(page, cards, i, holdMs);
    if (delay !== null) delays.push(delay);
  }
  return delays;
}

// Lot K ter : la première carte visible a-t-elle un mp3 livré, et ce mp3 est-il décodé en
// mémoire ? Le contrôle ne s'applique que si le navigateur expose Web Audio (sinon on reste
// sur HTMLMediaElement, ce qui est le comportement voulu sur un Safari iOS sans AudioSession).
async function firstCardVoice(page) {
  return page.evaluate(async () => {
    const supported = typeof AudioBufferSourceNode !== 'undefined'
      && (typeof AudioContext !== 'undefined' || typeof webkitAudioContext !== 'undefined');
    if (!supported) return { supported: false, url: null };
    const first = document.querySelector('main .grid button.card[data-card-id]');
    if (!first) return { supported: true, url: null };
    const db = await import('/db.js');
    const { defaultVoiceUrl } = await import('/speech.js');
    const { bufferReady } = await import('/modules/voice-audio.js');
    const card = await db.getCard(first.dataset.cardId);
    const url = defaultVoiceUrl(card, 'fr');
    return { supported: true, url, ready: Boolean(url && bufferReady(url)) };
  });
}

async function waitForBuffer(page, url) {
  await expect.poll(() => page.evaluate(async (target) => {
    const { bufferReady } = await import('/modules/voice-audio.js');
    return bufferReady(target);
  }, url), { timeout: 20_000 }).toBe(true);
}

const GITHUB_WEBKIT_REASON = "WebKit Linux de GitHub : lecteur audio ~200-300 ms par son, non représentatif d'un iPhone ; mesuré en local (décision Aziz 10/12)";
const GITHUB_WEBKIT = (project) => process.env.GITHUB_ACTIONS === 'true' && project === 'iphone-13-safari-reel';

test.describe('Lot K — délai du son', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(!PROFILES.includes(testInfo.project.name), 'mesure sur iPhone réel et Chromium Android');
    await page.addInitScript(instrument);
  });

  test('premier toucher à froid et toucher répété', async ({ page }) => {
    // Décision d'Aziz (10/12) : sur GitHub seulement, ces mesures de temps sont sautées pour le
    // profil Safari réel. Seuils inchangés ; elles tournent toujours en local.
    test.skip(GITHUB_WEBKIT(test.info().project.name), GITHUB_WEBKIT_REASON);
    await openTalk(page);
    const firstBase = await measureCategory(page, null, 6);
    const firstManger = await measureCategory(page, 'manger', 6);
    const first = [...firstBase, ...firstManger];
    // Lot K ter : on vérifie d'abord que le mp3 de la carte répétée est bien décodé en mémoire.
    // Ce contrôle n'a de sens que là où Web Audio existe ; sinon la mesure reste celle d'hier.
    const voice = await firstCardVoice(page);
    if (voice.supported && voice.url) {
      await waitForBuffer(page, voice.url);
    }
    const startsBefore = await page.evaluate(() => window.__bufferStarts || 0);
    const repeatedCards = page.locator('main .grid button.card[data-card-id]').filter({ visible: true });
    const repeated = [];
    for (let i = 0; i < 10; i += 1) {
      repeated.push(await tapAndMeasure(page, repeatedCards, 0));
      await page.waitForTimeout(450);
    }
    console.log('K4 premier toucher (froid) :', JSON.stringify(first));
    console.log('K4 toucher répété :', JSON.stringify(repeated));
    // Lot AL (T03) : chaque toucher a été mesuré. Une carte sans mesure était sautée en silence, et le plus grand délai d'une liste vide
    // est « moins l'infini », donc toujours sous la limite.
    expect(first, 'douze premiers touchers mesurés').toHaveLength(12);
    expect(repeated.every(Number.isFinite), 'dix touchers répétés mesurés').toBe(true);
    if (voice.supported && voice.url) {
      const startsAfter = await page.evaluate(() => window.__bufferStarts || 0);
      console.log('K ter départs Web Audio (toucher répété) :', startsAfter - startsBefore);
      // Le tampon est prêt : les dix touchers doivent passer par AudioBufferSourceNode.start.
      expect(startsAfter - startsBefore, 'quand le buffer est prêt, c’est Web Audio qui joue').toBe(10);
    }
    expect(median(first), 'médiane au premier toucher d’une catégorie ouverte').toBeLessThan(300);
    expect(median(repeated), 'médiane au toucher répété').toBeLessThan(150);
    expect(Math.max(...repeated), 'maximum au toucher répété').toBeLessThan(300);
  });

  test('KB2 — après 3 s de repos, une catégorie jamais ouverte parle au premier toucher', async ({ page }) => {
    // Décision d'Aziz (10/12) : sur GitHub seulement, ces mesures de temps sont sautées pour le
    // profil Safari réel. Seuils inchangés ; elles tournent toujours en local.
    test.skip(GITHUB_WEBKIT(test.info().project.name), GITHUB_WEBKIT_REASON);
    await openTalk(page);
    // L'enfant (ou l'adulte) ne touche plus rien : c'est le moment où l'appareil est au repos.
    await page.waitForTimeout(3000);
    const delays = await measureFreshCategory(page, 'manger', 5);
    console.log('KB2 catégorie neuve, réseau normal :', JSON.stringify(delays));
    expect(delays, 'cinq touchers mesurés').toHaveLength(5);
    expect(median(delays), 'médiane au premier toucher d’une catégorie jamais ouverte').toBeLessThan(300);
    expect(Math.max(...delays), 'maximum au premier toucher d’une catégorie jamais ouverte').toBeLessThan(300);
  });

  test('KB2 — catégorie jamais ouverte, réseau ralenti 800 ms après 5 s de repos', async ({ page, context }) => {
    // Décision d'Aziz (10/12) : sur GitHub seulement, ces mesures de temps sont sautées pour le
    // profil Safari réel. Seuils inchangés ; elles tournent toujours en local.
    test.skip(GITHUB_WEBKIT(test.info().project.name), GITHUB_WEBKIT_REASON);
    test.skip(test.info().project.name !== 'iphone-13-safari-reel', 'condition réseau mesurée sur WebKit réel');
    await context.route('**/voix/**/*.mp3', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 800));
      await route.continue();
    });
    await openTalk(page);
    await page.waitForTimeout(5000);
    const delays = await measureFreshCategory(page, 'boire', 5);
    console.log('KB2 catégorie neuve, réseau ralenti (800 ms) :', JSON.stringify(delays));
    expect(delays, 'cinq touchers mesurés').toHaveLength(5);
    expect(Math.max(...delays), 'maximum au premier toucher sous latence').toBeLessThan(400);
  });

  test('réseau ralenti (800 ms sur les mp3) : aucun toucher muet > 400 ms', async ({ page, context }) => {
    test.skip(test.info().project.name !== 'iphone-13-safari-reel', 'condition réseau mesurée sur WebKit réel');
    await context.route('**/voix/**/*.mp3', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 800));
      await route.continue();
    });
    await openTalk(page);
    await page.locator('.talk-cat[data-cat="manger"]').click();
    await expect(page.locator('main .grid button.card[data-card-id]').filter({ visible: true }).first()).toBeVisible();
    // K4 : on attend que le mp3 de la première carte soit réellement chargé (le préchargement
    // est volontairement non bloquant). Avant, une attente fixe de 2,5 s suffisait sur une
    // machine au repos, pas sous charge : le premier toucher payait alors le réseau ralenti.
    const waited = await page.evaluate(async () => {
      const first = document.querySelector('main .grid button.card[data-card-id]');
      if (!first) return { url: null, ready: false };
      const db = await import('/db.js');
      const { defaultVoiceUrl } = await import('/speech.js');
      const card = await db.getCard(first.dataset.cardId);
      const url = defaultVoiceUrl(card, 'fr');
      return { url, ready: false };
    });
    const absolute = await page.evaluate((relative) => new URL(relative, location.href).href, waited.url);
    expect(waited.url, 'la première carte de « Manger » doit avoir un mp3 livré').toBeTruthy();
    await expect.poll(() => page.evaluate((target) => (window.__audios || [])
      .some((audio) => audio.src === target && audio.readyState >= 2), absolute), { timeout: 15_000 })
      .toBe(true);
    const delays = await measureCategory(page, 'manger', 10, 80);
    console.log('K4 réseau ralenti (800 ms) :', JSON.stringify(delays));
    expect(delays, 'dix touchers mesurés').toHaveLength(10);
    expect(Math.max(...delays), 'aucun toucher muet de plus de 400 ms').toBeLessThan(400);
  });
});
