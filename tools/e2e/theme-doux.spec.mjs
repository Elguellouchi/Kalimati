import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, SANS_CACHES, disableOfflineCache, visibleCards } from './support.mjs';

async function observeTheme(page, { installed = false, savedTheme = null, keyPrefix = '', migrated = false } = {}) {
  await page.addInitScript(({ installed, savedTheme, keyPrefix, migrated }) => {
    window.__themeEvents = [];
    window.__firstVisibleTheme = null;
    // Lot I : la migration de thème est notée par « kalimati-theme-migrated » = 'i1'.
    // « migrated: true » simule un parent déjà migré (il peut alors garder « scolaire »).
    if (migrated) localStorage.setItem(`${keyPrefix}kalimati-theme-migrated`, 'i1');
    if (savedTheme) localStorage.setItem(`${keyPrefix}kalimati-theme`, savedTheme);
    if (installed) {
      localStorage.setItem(`${keyPrefix}kalimati-pb-open`, '1');
      localStorage.setItem(`${keyPrefix}kalimati-rewards-v1`, '{}');
      localStorage.setItem(`${keyPrefix}kalimati-children`, '[]');
    }
    const setAttribute = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (name, value) {
      if (this === document.documentElement && name === 'data-theme') window.__themeEvents.push(String(value));
      return setAttribute.call(this, name, value);
    };
    const capture = () => {
      if (!window.__firstVisibleTheme && document.body && getComputedStyle(document.body).visibility !== 'hidden') {
        window.__firstVisibleTheme = document.documentElement.getAttribute('data-theme');
      }
    };
    document.addEventListener('DOMContentLoaded', () => {
      requestAnimationFrame(capture);
      new MutationObserver(capture).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    });
  }, { installed, savedTheme, keyPrefix, migrated });
}

// WebKit de Playwright refuse le clone des Blob : ce codec de test en conserve les octets exacts.
function installMediaCodec() {
  if (window.__kalimatiTestMediaCodec) return;
  const marker = '__kalimatiTestBlob';
  const sources = new WeakMap();

  function encode(value) {
    if (value instanceof Blob) {
      const stored = sources.get(value);
      if (!stored) throw new Error('Média de test non issu du décodeur');
      return stored;
    }
    if (Array.isArray(value)) return value.map(encode);
    if (value && Object.getPrototypeOf(value) === Object.prototype) {
      return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, encode(entry)]));
    }
    return value;
  }

  function decode(value) {
    if (value && value[marker]) {
      const blob = new Blob([value.bytes], { type: value.type });
      sources.set(blob, value);
      return blob;
    }
    if (Array.isArray(value)) return value.map(decode);
    if (value && Object.getPrototypeOf(value) === Object.prototype) {
      return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, decode(entry)]));
    }
    return value;
  }

  async function encodeSeed(value) {
    if (value instanceof Blob) return { [marker]: true, type: value.type, bytes: await value.arrayBuffer() };
    if (Array.isArray(value)) return Promise.all(value.map(encodeSeed));
    if (value && Object.getPrototypeOf(value) === Object.prototype) {
      const entries = await Promise.all(Object.entries(value).map(async ([key, entry]) => [key, await encodeSeed(entry)]));
      return Object.fromEntries(entries);
    }
    return value;
  }

  const nativePut = IDBObjectStore.prototype.put;
  const nativeAdd = IDBObjectStore.prototype.add;
  IDBObjectStore.prototype.put = function (value, key) {
    return nativePut.call(this, this.name === 'cards' ? encode(value) : value, key);
  };
  IDBObjectStore.prototype.add = function (value, key) {
    return nativeAdd.call(this, this.name === 'cards' ? encode(value) : value, key);
  };

  const resultGetter = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'result').get;
  function decodeResult(request) {
    let decoded;
    let ready = false;
    Object.defineProperty(request, 'result', {
      configurable: true,
      get() {
        const value = resultGetter.call(this);
        if (!ready) { decoded = decode(value); ready = true; }
        return decoded;
      },
    });
    return request;
  }

  const nativeGetAll = IDBObjectStore.prototype.getAll;
  const nativeGet = IDBObjectStore.prototype.get;
  IDBObjectStore.prototype.getAll = function (...args) {
    const request = nativeGetAll.apply(this, args);
    return this.name === 'cards' ? decodeResult(request) : request;
  };
  IDBObjectStore.prototype.get = function (...args) {
    const request = nativeGet.apply(this, args);
    return this.name === 'cards' ? decodeResult(request) : request;
  };

  window.__kalimatiTestMediaCodec = Object.freeze({ encodeSeed });
}

async function ensureMediaPersistence(page) {
  const probe = await page.evaluate(async () => {
    const name = `kalimati-e2e-blob-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const open = indexedDB.open(name, 1);
    const db = await new Promise((resolve, reject) => {
      open.onupgradeneeded = () => open.result.createObjectStore('probe');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const outcome = await new Promise((resolve) => {
      let settled = false;
      const finish = (value) => { if (!settled) { settled = true; clearTimeout(timer); resolve(value); } };
      const transaction = db.transaction('probe', 'readwrite');
      const request = transaction.objectStore('probe').put(new Blob(['ok'], { type: 'application/octet-stream' }), 'blob');
      request.onerror = () => {};
      transaction.oncomplete = () => finish({ supported: true, error: '' });
      transaction.onerror = () => finish({ supported: false, error: String(request.error?.message || transaction.error?.message || 'erreur inconnue') });
      transaction.onabort = () => finish({ supported: false, error: String(request.error?.message || transaction.error?.message || 'transaction interrompue') });
      const timer = setTimeout(() => finish({ supported: false, error: 'délai dépassé' }), 5000);
    });
    db.close();
    await new Promise((resolve) => {
      const removal = indexedDB.deleteDatabase(name);
      removal.onsuccess = removal.onerror = removal.onblocked = () => resolve();
    });
    return outcome;
  });
  if (!probe.supported) {
    await page.addInitScript(installMediaCodec);
    await page.evaluate(installMediaCodec);
  }
  return probe.supported ? 'native' : 'codec';
}

async function seedMediaCard(page) {
  await ensureMediaPersistence(page);
  await page.evaluate(async () => {
    const db = await import('/db.js');
    const [photoBytes, voiceBytes] = await Promise.all([
      fetch('/icons/icon-192.png').then((response) => response.arrayBuffer()),
      fetch('/voix/fr/c-manger-pain.mp3').then((response) => response.arrayBuffer()),
    ]);
    const card = {
      id: 'test-doux-filter', wordId: 'test-doux-filter', cat: 'manger', gram: 'noun',
      fr: 'Carte neutre filtre', dr: '', ar: '', emoji: '🙂', sub: '', sayFr: '', sayAr: '',
      photo: new Blob([photoBytes], { type: 'image/png' }), video: null,
      audios: { fr: new Blob([voiceBytes], { type: 'audio/mpeg' }) }, audioFr: null, audioDr: null,
      hidden: false, order: 10000, gridRow: null, gridCol: null, positions: {},
    };
    const stored = window.__kalimatiTestMediaCodec ? await window.__kalimatiTestMediaCodec.encodeSeed(card) : card;
    await db.putCard(stored);
    await db.setSetting('lang', 'fr');
    await db.setSetting('cols', 4);
  });
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
}

function expectNeutralMedia(snapshot) {
  const card = snapshot.find((entry) => entry.id === 'test-doux-filter');
  expect(card.media.photo).toMatchObject({
    type: 'image/png', sha256: '55d2c84ab9448f8730ce26ca1190613e229689112f6d3b00e045375603a81ad2',
  });
  expect(card.media['audio:fr']).toMatchObject({
    type: 'audio/mpeg', sha256: '412a587d2c1fe70de9fe3802c548f3fd020ce46b9e6582728db3f3f9efffd6d2',
  });
}

async function seedInstalledCards(page, { calm = false } = {}) {
  await page.route('**/modules/demarrage.js', async (route) => {
    await page.evaluate(async (withCalm) => {
      const db = await import('/db.js');
      const cards = Array.from({ length: 3 }, (_, index) => ({
        id: `test-v1045-${index}`, wordId: `test-v1045-${index}`, cat: 'manger', gram: 'noun',
        fr: `Carte neutre ${index}`, dr: '', ar: '', emoji: '🙂', hidden: false, order: index,
        positions: { 4: { row: 1, col: index + 1 } }, gridRow: 1, gridCol: index + 1,
      }));
      await db.putCards(cards);
      await db.setSetting('seeded', true);
      await db.setSetting('lang', 'fr');
      await db.setSetting('cols', 4);
      // Lot L (L1.1) : Coin calme n'est plus dans la rangée par défaut. L'audit KB1 le
      // remet parmi les trois raccourcis, comme un parent peut le faire.
      if (withCalm) await db.setSetting('kidShortcuts', ['toilets', 'pause', 'calme']);
    }, calm);
    await route.continue();
  });
}

async function unlockParent(page) {
  await page.locator('#lock').focus();
  await page.keyboard.down('Space');
  // La touche reste enfoncée jusqu'à l'ouverture (3 secondes), sans durée fixe : une machine lente ne fait plus échouer le test.
  await expect(page.locator('body')).toHaveClass(/\bparent\b/, { timeout: 10_000 });
  await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
}

// Certains écrans arrivent après un import (Ma journée, Progrès). Sans cette attente, on mesurait l'écran d'attente.
async function waitForLoadedView(page) {
  await expect(page.locator('#view :is(.skeleton, .skeleton-tiles, .pg-skel)').filter({ visible: true })).toHaveCount(0, { timeout: 15_000 });
}

async function openDisplaySettings(page) {
  await unlockParent(page);
  await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
  const box = page.locator('.card-box').filter({ has: page.locator('summary', { hasText: '🎨 Thème et texte' }) });
  await expect(box).toBeVisible();
  await box.locator('summary').click();
  return box;
}

async function openTalk(page) {
  await page.locator('#spaces .space-btn').filter({ hasText: 'Parler' }).click();
  await expect(visibleCards(page).first()).toBeVisible();
}

async function protectedCardSnapshot(page) {
  return page.evaluate(async () => {
    const db = await import('/db.js');
    const cards = await db.getAllCards();
    cards.sort((a, b) => a.id.localeCompare(b.id));
    return Promise.all(cards.map(async (card) => {
      const mediaEntries = [
        ['photo', card.photo], ['video', card.video],
        ...Object.entries(card.audios || {}).map(([lang, blob]) => [`audio:${lang}`, blob]),
      ];
      const media = await Promise.all(mediaEntries.map(async ([key, blob]) => [key, blob ? {
        type: blob.type, size: blob.size,
        sha256: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), (byte) => byte.toString(16).padStart(2, '0')).join(''),
      } : null]));
      return {
        id: card.id, wordId: card.wordId, hidden: card.hidden, positions: card.positions,
        gridRow: card.gridRow, gridCol: card.gridCol, order: card.order, visualKey: card.visualKey,
        cat: card.cat, gram: card.gram, emoji: card.emoji, sub: card.sub, sayFr: card.sayFr, sayAr: card.sayAr,
        media: Object.fromEntries(media),
      };
    }));
  });
}

async function assertNoHorizontalOverflow(page, label) {
  const geometry = await page.evaluate(() => ({
    width: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    viewWidth: document.querySelector('#view')?.clientWidth || 0,
    viewScrollWidth: document.querySelector('#view')?.scrollWidth || 0,
  }));
  expect.soft(geometry.width, label).toBe(390);
  expect.soft(geometry.scrollWidth, label).toBeLessThanOrEqual(geometry.width);
  expect.soft(geometry.viewScrollWidth, label).toBeLessThanOrEqual(geometry.viewWidth);
}

async function auditDouxScreen(page, countHues = false) {
  const audit = await page.evaluate((countHues) => {
    const parseColor = (value) => {
      // Une couleur faite avec color-mix() se lit « color(srgb 0.9 0.8 0.7 / 0.5) » : elle était ignorée sans rien dire.
      const mixed = value.match(/color\(srgb ([^)]+)\)/);
      if (mixed) {
        const [r, g, b, a = 1] = mixed[1].split(/[\s/]+/).filter(Boolean).map(Number);
        return { r: r * 255, g: g * 255, b: b * 255, a };
      }
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const parts = match[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
    };
    const hsl = ({ r, g, b }) => {
      const values = [r, g, b].map((channel) => channel / 255);
      const max = Math.max(...values); const min = Math.min(...values);
      const delta = max - min;
      const lightness = (max + min) / 2;
      const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
      let hue = 0;
      if (delta) {
        if (max === values[0]) hue = 60 * (((values[1] - values[2]) / delta) % 6);
        else if (max === values[1]) hue = 60 * ((values[2] - values[0]) / delta + 2);
        else hue = 60 * ((values[0] - values[1]) / delta + 4);
      }
      return { hue: (hue + 360) % 360, saturation, lightness };
    };
    const name = (element) => `${element.tagName}.${element.getAttribute('class') || ''}`;
    const isRed = (color) => {
      const { hue, saturation } = hsl(color);
      return (saturation >= 0.35 && (hue <= 12 || hue >= 350))
        || (saturation >= 0.6 && (hue <= 25 || hue >= 325));
    };
    const visible = (element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (rect.width <= 0 || rect.height <= 0 || style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
      if (style.clip !== 'auto' || style.clipPath !== 'none') return false;
      return !element.matches('.skip-link') || element.matches(':focus');
    };
    const layers = (value) => {
      const result = [];
      let depth = 0; let start = 0;
      for (let index = 0; index <= value.length; index += 1) {
        const character = value[index];
        if (character === '(') depth += 1;
        if (character === ')') depth -= 1;
        if ((character === ',' && depth === 0) || index === value.length) {
          const layer = value.slice(start, index).trim();
          if (layer) result.push(layer);
          start = index + 1;
        }
      }
      return result;
    };
    const blend = (front, back) => {
      const alpha = front.a;
      return {
        r: front.r * alpha + back.r * (1 - alpha),
        g: front.g * alpha + back.g * (1 - alpha),
        b: front.b * alpha + back.b * (1 - alpha),
        a: 1,
      };
    };
    const background = (element) => {
      const stack = [];
      let image = false;
      for (let node = element; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.backgroundImage !== 'none') image = true;
        const color = parseColor(style.backgroundColor);
        if (color && color.a > 0) stack.push(color);
      }
      if (image) return null;
      let base = { r: 244, g: 241, b: 234, a: 1 };
      for (let index = stack.length - 1; index >= 0; index -= 1) base = blend(stack[index], base);
      return base;
    };
    const luminance = ({ r, g, b }) => {
      const channels = [r, g, b].map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    const hues = new Set();
    const red = []; const gradients = []; const animations = []; const saturated = []; const white = []; const shadows = []; const contrast = [];
    let measuredTexts = 0;
    const colorProperties = ['color', 'backgroundColor', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor', 'outlineColor', 'textDecorationColor'];
    const surfaces = [document.body, ...document.querySelectorAll('body *')].filter(visible);
    const inspect = (element, style, suffix = '') => {
      const label = `${name(element)}${suffix}`;
      for (const property of colorProperties) {
        const color = parseColor(style[property]);
        if (!color || color.a === 0) continue;
        if (isRed(color)) red.push(`${label} ${property}: ${style[property]}`);
        if (countHues) {
          const colorHsl = hsl(color);
          const neutral = colorHsl.saturation <= 0.12
            || (colorHsl.hue >= 15 && colorHsl.hue <= 60)
            || (colorHsl.lightness >= 0.84 && colorHsl.saturation <= 0.25);
          if (!neutral) hues.add(Math.round(colorHsl.hue / 15) * 15 % 360);
        }
      }
      if (style.backgroundImage.includes('gradient(')) gradients.push(label);
      for (const property of ['animationDuration', 'transitionDuration']) {
        const durations = style[property].split(',').map((value) => parseFloat(value));
        if (durations.some((value) => value > 0)) animations.push(`${label} ${property}: ${style[property]}`);
      }
      if (suffix) return;
      const rect = element.getBoundingClientRect();
      const bg = parseColor(style.backgroundColor);
      if (rect.width >= 48 && rect.height >= 48 && bg && bg.a > 0) {
        if (hsl(bg).saturation > 0.45) saturated.push(`${label}: ${style.backgroundColor}`);
        if (bg.r >= 250 && bg.g >= 250 && bg.b >= 250) white.push(`${label}: ${style.backgroundColor}`);
      }
      for (const layer of layers(style.boxShadow)) {
        if (layer === 'none') continue;
        const lengths = (layer.replace(/rgba?\([^)]*\)/g, '').match(/-?\d*\.?\d+px/g) || []).map(parseFloat);
        const blur = lengths[2] ?? 0;
        const color = parseColor(layer);
        if (blur > 4) shadows.push(`${label} flou ${blur}px: ${layer}`);
        if (!/\binset\b/.test(layer) && (!color || color.a > 0.12)) shadows.push(`${label} opacité: ${layer}`);
      }
      // Lot K bis (KB1) : le « z » du visage « Fatigué » est un trait d'illustration SVG
      // (fill bleu), pas un texte d'interface. Le lecteur de couleur ci-dessus lit `color`,
      // pas `fill` : il annonçait 1,03:1 pour un dessin. On ne mesure donc le contraste
      // que sur le vrai texte HTML ; les autres contrôles (rouge, ombres) restent entiers.
      if (element.ownerSVGElement || element.tagName.toLowerCase() === 'svg') return;
      for (const node of element.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
        const text = node.textContent.trim().replace(/\s+/g, ' ').slice(0, 50);
        const foreground = parseColor(style.color);
        const behind = background(element);
        if (!foreground || foreground.a === 0 || !behind) continue;
        measuredTexts += 1;
        const front = blend(foreground, behind);
        const first = luminance(front); const second = luminance(behind);
        const ratio = (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
        if (ratio < 4.5) contrast.push(`${label}: ${ratio.toFixed(2)} — ${text}`);
      }
    };
    for (const element of surfaces) {
      inspect(element, getComputedStyle(element));
      for (const pseudo of ['::before', '::after']) {
        const style = getComputedStyle(element, pseudo);
        if (style.content !== 'none' && style.display !== 'none' && style.visibility !== 'hidden') inspect(element, style, pseudo);
      }
    }
    return { red, gradients, animations, saturated, white, shadows, contrast, measuredTexts, hues: [...hues].sort((a, b) => a - b) };
  }, countHues);
  expect(audit.measuredTexts, 'aucun texte mesuré : le contrôle serait vide').toBeGreaterThan(0);
  return audit;
}

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
  // Lot J bis : la boucle de vérification peut figer l'heure (08:30 puis 17:30)
  // sans ralentir les minuteurs réels de l'application.
  const fixed = process.env.KALIMATI_TEST_CLOCK;
  if (fixed) await page.clock.setFixedTime(new Date(`2026-12-08T${fixed}:00`));
});

test('Lot 9 — un téléphone neuf démarre en Doux', async ({ page }) => {
  await observeTheme(page);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'doux');
  expect(await page.evaluate(() => window.__firstVisibleTheme)).toBe('doux');
  expect(await page.evaluate(() => localStorage.getItem('kalimati-theme'))).toBe('doux');
  expect(await page.evaluate(() => localStorage.getItem('kalimati-themeHistory'))).toBeNull();
  await unlockParent(page);
  await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
  await page.getByRole('button', { name: 'Ouvrir Mots dits', exact: true }).click();
  const journal = page.locator('.utterance-journal');
  await expect(journal).toHaveAttribute('aria-busy', 'false');
  await expect(journal.locator('p[role="status"]').first()).toHaveText('');
  await journal.locator('.utterance-history summary').click();
  await expect(journal.locator('.utterance-history-list')).toHaveText('Aucun changement enregistré.');
});

test('Lot 9 — un téléphone v10.45 sans marqueur lexique ni thème passe une seule fois en Doux dès le premier affichage', async ({ page }) => {
  await observeTheme(page, { installed: true });
  await seedInstalledCards(page);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'doux');
  const boot = await page.evaluate(async () => ({
    firstVisible: window.__firstVisibleTheme,
    events: window.__themeEvents,
    theme: localStorage.getItem('kalimati-theme'),
    migrated: localStorage.getItem('kalimati-theme-migrated'),
    history: localStorage.getItem('kalimati-themeHistory'),
    lexiqueMarker: localStorage.getItem('kalimati-lexique-v1-seen'),
    cards: (await (await import('/db.js')).getAllCards()).filter((card) => card.id.startsWith('test-v1045-')).length,
  }));
  expect(boot.firstVisible).toBe('doux');
  expect(boot.events[0]).toBe('doux');
  expect(boot.events).not.toContain('scolaire');
  expect(boot.theme).toBe('doux');
  expect(boot.migrated).toBe('i1');
  expect(boot.history).toBeNull();
  expect(boot.lexiqueMarker).toBe('1');
  expect(boot.cards).toBe(3); // les cartes déjà installées sont toujours là
});

test('Lot 9 — des données IndexedDB seules n’empêchent pas le thème Doux par défaut ni sa note de migration', async ({ page }) => {
  await observeTheme(page);
  await seedInstalledCards(page);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'doux');
  const boot = await page.evaluate(() => ({
    firstVisible: window.__firstVisibleTheme,
    events: window.__themeEvents,
    theme: localStorage.getItem('kalimati-theme'),
    migrated: localStorage.getItem('kalimati-theme-migrated'),
    history: localStorage.getItem('kalimati-themeHistory'),
  }));
  expect(boot.firstVisible).toBe('doux');
  expect(boot.events[0]).toBe('doux');
  expect(boot.events).not.toContain('scolaire');
  expect(boot.theme).toBe('doux');
  expect(boot.migrated).toBe('i1');
  expect(boot.history).toBeNull();
});

test('Lot 9 — un thème valide déjà enregistré est conservé sans historique', async ({ page }) => {
  await observeTheme(page, { savedTheme: 'simple' });
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'simple');
  const boot = await page.evaluate(() => ({
    firstVisible: window.__firstVisibleTheme,
    events: window.__themeEvents,
    theme: localStorage.getItem('kalimati-theme'),
    history: localStorage.getItem('kalimati-themeHistory'),
  }));
  expect(boot.firstVisible).toBe('simple');
  expect(boot.events).not.toContain('doux');
  expect(boot.theme).toBe('simple');
  expect(boot.history).toBeNull();
});

test('Lot 9 — les clés physiques essai-kalimati-* sont reconnues', async ({ page }) => {
  await observeTheme(page, { installed: true, keyPrefix: 'essai-' });
  await page.goto('/essai/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'doux');
  const boot = await page.evaluate(() => ({
    firstVisible: window.__firstVisibleTheme,
    events: window.__themeEvents,
    theme: localStorage.getItem('essai-kalimati-theme'),
    migrated: localStorage.getItem('essai-kalimati-theme-migrated'),
    mainTheme: localStorage.getItem('kalimati-theme'),
    history: localStorage.getItem('essai-kalimati-themeHistory'),
  }));
  expect(boot.firstVisible).toBe('doux');
  expect(boot.events).not.toContain('scolaire');
  expect(boot.theme).toBe('doux');
  expect(boot.migrated).toBe('i1');
  expect(boot.mainTheme).toBeNull();
  expect(boot.history).toBeNull();
});

test('Lot 9 — une détection indisponible n’empêche pas le thème Doux et rend l’écran visible', async ({ page }) => {
  // Depuis la v10.79, le thème ne dépend plus de cette détection (theme-boot.js, needsDetection = false).
  // Ce test garde la promesse : si quelqu'un la rebranche et qu'elle échoue, l'écran doit rester visible, en Doux.
  await observeTheme(page);
  await page.addInitScript(disableOfflineCache); // sinon db.js vient de la copie de l'appareil, et le fichier de l'essai n'est jamais lu
  await page.route('**/db.js', async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    const failing = source.replace('export async function hasStoredData() {', 'export async function hasStoredData() { throw new Error("detection-test");');
    expect(failing).not.toBe(source);
    await route.fulfill({ response, body: failing, headers: { ...response.headers(), 'content-type': 'application/javascript' } });
  });
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'doux');
  await expect(page.locator('html')).not.toHaveClass(/theme-pending/);
  const boot = await page.evaluate(() => ({
    firstVisible: window.__firstVisibleTheme,
    theme: localStorage.getItem('kalimati-theme'),
    changed: localStorage.getItem('kalimati-themeHistory'),
  }));
  expect(boot.firstVisible).toBe('doux');
  expect(boot.theme).toBe('doux');
  expect(boot.changed).toBeNull();
});

test('Lot 9 — l’invitation parent propose Doux sans créer d’historique avec « Plus tard »', async ({ page }) => {
  // Lot I : après la migration, un parent qui rechoisit « scolaire » le garde ; l'invitation
  // peut donc encore lui être proposée.
  await observeTheme(page, { savedTheme: 'scolaire', migrated: true });
  await seedInstalledCards(page);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  const settings = await openDisplaySettings(page);
  const notice = settings.locator('#doux-notice');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('Nouveau : thème Doux, plus calme pour les yeux. Essayer ?');
  await notice.getByRole('button', { name: 'Plus tard', exact: true }).click();
  await expect(notice).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kalimati-themeHistory') || '[]'))).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('kalimati-theme-doux-notice'))).toBe('later');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'scolaire');
});

test('Lot 9 — « Essayer » applique Doux, enregistre le vrai choix, préserve les médias et masque définitivement l’invitation', async ({ page }) => {
  await observeTheme(page, { savedTheme: 'scolaire', migrated: true });
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await seedMediaCard(page);
  const before = await protectedCardSnapshot(page);
  expectNeutralMedia(before);
  const settings = await openDisplaySettings(page);
  const notice = settings.locator('#doux-notice');
  await expect(notice).toBeVisible();
  await notice.getByRole('button', { name: 'Essayer', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'doux');
  await expect(notice).toBeHidden();
  await expect(settings.locator('input[name="ui-theme"][value="doux"]')).toBeChecked();
  expect(await protectedCardSnapshot(page)).toEqual(before);
  const state = await page.evaluate(() => ({
    history: JSON.parse(localStorage.getItem('kalimati-themeHistory') || '[]'),
    notice: localStorage.getItem('kalimati-theme-doux-notice'),
    theme: localStorage.getItem('kalimati-theme'),
  }));
  expect(state.notice).toBe('tried');
  expect(state.theme).toBe('doux'); // vérifié avant le rechargement : observeTheme réécrit « scolaire » à chaque ouverture
  expect(state.history).toHaveLength(1);
  expect(state.history[0]).toMatchObject({ kind: 'theme', value: 'doux' });
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  expect(await protectedCardSnapshot(page)).toEqual(before);
  const reopened = await openDisplaySettings(page);
  await expect(reopened.locator('#doux-notice')).toBeHidden();
});

test('Lot 9 — chaque filtre de lecture reste à 12 %, laisse toucher les cartes et ne change aucune donnée', async ({ page }) => {
  await observeTheme(page, { savedTheme: 'doux' });
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await seedMediaCard(page);
  const before = await protectedCardSnapshot(page);
  expectNeutralMedia(before);
  const settings = await openDisplaySettings(page);
  for (const filter of ['blue', 'green', 'grey', 'beige']) {
    await settings.locator(`#reading-filter-choice-${filter}`).check();
    await expect(page.locator('html')).toHaveAttribute('data-reading-filter', filter);
    const overlay = await page.locator('#reading-filter').evaluate((element) => {
      const style = getComputedStyle(element);
      return { opacity: style.opacity, pointerEvents: style.pointerEvents, ariaHidden: element.getAttribute('aria-hidden'), hidden: element.hidden };
    });
    expect(overlay).toEqual({ opacity: '0.12', pointerEvents: 'none', ariaHidden: 'true', hidden: false });
    await openTalk(page);
    await page.locator('.talk-cat[data-cat="manger"]').click();
    const card = page.locator('main .grid button.card[data-card-id="test-doux-filter"]');
    await expect(card).toBeVisible();
    await card.click();
    await expect(page.locator('#editor')).toBeVisible();
    await page.getByRole('button', { name: 'Annuler les modifications', exact: true }).click();
    await expect(page.locator('#editor')).toBeHidden();
    await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
    await settings.locator('summary').click();
  }
  await settings.locator('#reading-filter-choice-none').check();
  await expect(page.locator('#reading-filter')).toBeHidden();
  expect(await protectedCardSnapshot(page)).toEqual(before);
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem('kalimati-themeHistory') || '[]'));
  expect(history.map((entry) => [entry.kind, entry.value])).toEqual([
    ['filter', 'blue'], ['filter', 'green'], ['filter', 'grey'], ['filter', 'beige'], ['filter', 'none'],
  ]);
});

test('Lot J bis — en Doux sombre, la zone image d’une carte de Parler garde un fond clair', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await observeTheme(page, { savedTheme: 'doux' });
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'doux');
  await openTalk(page);
  // La carte « C'est quoi ? » utilise un pictogramme dessiné au trait noir :
  // c'est le cas qui disparaissait sur le fond sombre.
  const zone = page.locator('main .grid button.card').filter({ hasText: "C'est quoi ?" }).locator('.visual').first();
  await expect(zone).toBeVisible();
  const background = await zone.evaluate((element) => {
    const color = getComputedStyle(element).backgroundColor;
    const [red, green, blue] = (color.match(/[\d.]+/g) || []).map(Number);
    const channel = (value) => {
      const part = value / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    };
    return { color, luminance: 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue) };
  });
  expect(background.color).not.toBe('rgba(0, 0, 0, 0)');
  expect(background.luminance).toBeGreaterThan(0.7);
  // L'image du pictogramme porte elle aussi un fond opaque : contrôlée à part,
  // sinon elle recouvre la zone claire et le trait noir redevient invisible.
  const picto = zone.locator('img.visual-picto').first();
  await expect(picto).toBeVisible();
  const pictoBackground = await picto.evaluate((element) => {
    const color = getComputedStyle(element).backgroundColor;
    const [red, green, blue] = (color.match(/[\d.]+/g) || []).map(Number);
    const channel = (value) => {
      const part = value / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    };
    return { color, luminance: 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue) };
  });
  expect(pictoBackground.color).not.toBe('rgba(0, 0, 0, 0)');
  expect(pictoBackground.luminance).toBeGreaterThan(0.7);
});

test('Lot 9 — le filtre est masqué à l’impression et l’historique apparaît sous le graphique Mots dits', async ({ page }) => {
  await observeTheme(page, { savedTheme: 'doux' });
  await seedInstalledCards(page);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  const settings = await openDisplaySettings(page);
  await settings.locator('#reading-filter-choice-beige').check();
  const storedHistory = await page.evaluate(() => JSON.parse(localStorage.getItem('kalimati-themeHistory') || '[]'));
  expect(storedHistory.map((entry) => [entry.kind, entry.value])).toEqual([['filter', 'beige']]);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#reading-filter')).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await expect(page.locator('#reading-filter')).toBeVisible();
  await page.getByRole('button', { name: 'Ouvrir Mots dits', exact: true }).click();
  const journal = page.locator('.utterance-journal');
  await expect(journal).toBeVisible();
  await expect(journal).toHaveAttribute('aria-busy', 'false');
  await expect(journal.locator('p[role="status"]').first()).toHaveText('');
  await journal.locator('.utterance-history summary').click();
  await expect(journal.locator('.utterance-history-list')).toContainText('Filtre : Beige');
});

test('Lot 9 — seuls les repères actifs sont colorés et les couleurs Doux restent cohérentes', async ({ page }) => {
  await observeTheme(page, { savedTheme: 'doux' });
  await seedInstalledCards(page);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await unlockParent(page);
  await openTalk(page);
  await page.locator('.talk-cat[data-cat="manger"]').click();
  const tabColors = await page.locator('.talk-cat').evaluateAll((tabs) => tabs.map((tab) => {
    const style = getComputedStyle(tab);
    return { active: tab.classList.contains('active'), background: style.backgroundColor, border: style.borderTopColor, color: style.color };
  }));
  const inactive = tabColors.filter((entry) => !entry.active);
  expect(inactive.length).toBeGreaterThan(0);
  for (const tab of inactive) {
    expect(tab.background).toBe('rgb(250, 248, 243)');
    expect(tab.border).toBe('rgb(216, 209, 197)');
    expect(tab.color).toBe('rgb(47, 42, 37)');
  }
  const active = tabColors.find((entry) => entry.active);
  // Lot I (maquette E02) : l'onglet actif est une pastille encre, texte blanc.
  expect(active.background).toBe('rgb(46, 44, 40)');
  expect(active.border).toBe('rgb(46, 44, 40)');
  expect(active.color).toBe('rgb(255, 255, 255)');
  const card = page.locator('main .grid button.card[data-card-id="test-v1045-0"]');
  const cardColors = await card.evaluate((element) => {
    const style = getComputedStyle(element);
    const band = getComputedStyle(element, '::before');
    return { background: style.backgroundColor, border: style.borderTopColor, band: band.backgroundColor };
  });
  expect(cardColors.background).toBe('rgb(250, 248, 243)');
  expect(cardColors.border).toBe('rgb(216, 209, 197)'); // Lot I : toutes les cartes de Parler ont le même bord calme
  expect(cardColors.band).toBe('rgb(199, 153, 108)');
  const palette = await page.evaluate(async () => {
    const { CATEGORIES, GRAMMAR } = await import('/data.js');
    return [...CATEGORIES.map((entry) => entry.colorSoft), ...Object.values(GRAMMAR).map((entry) => entry.colorSoft)];
  });
  expect(palette.length).toBeGreaterThan(0);
  for (const color of palette) {
    expect.soft(color).toMatch(/^#[0-9A-Fa-f]{6}$/);
    const hsl = await page.evaluate((hex) => {
      const values = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
      const max = Math.max(...values); const min = Math.min(...values);
      const delta = max - min;
      const lightness = (max + min) / 2;
      const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
      return { saturation, lightness };
    }, color);
    expect.soft(hsl.saturation).toBeLessThanOrEqual(0.45);
    expect.soft(hsl.lightness).toBeLessThanOrEqual(0.8);
  }
});

test('Lot 9 — les six espaces respectent contraste AA, absence de rouge, surfaces mates et ombres discrètes en clair et sombre', async ({ page }) => {
  await observeTheme(page, { savedTheme: 'doux' });
  await seedInstalledCards(page);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await unlockParent(page);
  const names = ['Accueil', 'Parler', 'Jeux', 'Ma journée', 'Émotions', 'Progrès'];
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    for (const [index, name] of names.entries()) {
      await page.locator('#spaces .space-btn').nth(index).click();
      await expect(page.locator('#spaces .space-btn').nth(index)).toHaveAttribute('aria-current', 'page');
      if (name === 'Parler') await expect(visibleCards(page).first()).toBeVisible();
      await waitForLoadedView(page);
      const label = `${name} (${colorScheme})`;
      const audit = await auditDouxScreen(page, name === 'Parler');
      expect.soft(audit.red, `${label} — rouge`).toEqual([]);
      expect.soft(audit.gradients, `${label} — dégradés`).toEqual([]);
      expect.soft(audit.animations, `${label} — animations`).toEqual([]);
      expect.soft(audit.saturated, `${label} — saturation`).toEqual([]);
      expect.soft(audit.white, `${label} — blanc`).toEqual([]);
      expect.soft(audit.shadows, `${label} — ombres`).toEqual([]);
      expect.soft(audit.contrast, `${label} — contraste`).toEqual([]);
      if (name === 'Parler') expect.soft(audit.hues.length, `${label} — teintes non neutres`).toBeLessThanOrEqual(6);
    }
  }
});

test('Lot K — Progrès complètement chargé : même audit Doux en clair et en sombre (K5)', async ({ page }) => {
  // L'audit du test précédent part avant la fin du chargement asynchrone de Progrès
  // (il passait au PC et échouait sur GitHub). Ici on attend le dernier bloc affiché.
  await observeTheme(page, { savedTheme: 'doux' });
  await seedInstalledCards(page);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await unlockParent(page);
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
    await expect(page.locator('#pg-overview')).toBeAttached();
    // Dernier bloc du tableau de bord : « À propos et crédits ».
    await expect(page.locator('.progress-screen details.about')).toBeAttached();
    await expect(page.locator('.progress-screen .pg-skel')).toHaveCount(0);
    const label = `Progrès chargé (${colorScheme})`;
    const audit = await auditDouxScreen(page);
    expect.soft(audit.red, `${label} — rouge`).toEqual([]);
    expect.soft(audit.gradients, `${label} — dégradés`).toEqual([]);
    expect.soft(audit.animations, `${label} — animations`).toEqual([]);
    expect.soft(audit.saturated, `${label} — saturation`).toEqual([]);
    expect.soft(audit.white, `${label} — blanc`).toEqual([]);
    expect.soft(audit.shadows, `${label} — ombres`).toEqual([]);
    expect.soft(audit.contrast, `${label} — contraste`).toEqual([]);
  }
});

test('Lot K bis — coin calme, feuille « Mode adulte » : contraste, rouge et ombres en Doux clair et sombre (KB1)', async ({ page }) => {
  // Défaut prouvé avant correction : en Doux sombre, le panneau calme restait clair
  // (patron vert pâle) sous un texte devenu clair. Titre à 1,03:1 et « Je respire » à 1,06:1.
  await observeTheme(page, { savedTheme: 'doux' });
  await seedInstalledCards(page, { calm: true });
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'doux');
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });

    // 1. Le coin calme tel qu'il s'ouvre (titre, blocs, textes de chaque activité).
    await page.locator('#calm').click();
    await expect(page.locator('.calm-overlay')).toBeVisible();
    await expect(page.locator('.calm-panel .calm-head h2')).toBeVisible();
    const openLabel = `Coin calme ouvert (${colorScheme})`;
    const opened = await auditDouxScreen(page);
    expect.soft(opened.red, `${openLabel} — rouge`).toEqual([]);
    expect.soft(opened.shadows, `${openLabel} — ombres`).toEqual([]);
    expect.soft(opened.contrast, `${openLabel} — contraste`).toEqual([]);

    // 2. Après « Commencer » : le texte de respiration passe dans le cercle (écran plein).
    await page.getByRole('button', { name: /Commencer/ }).click();
    await expect(page.locator('.calm-overlay')).toHaveClass(/calm-focus/);
    await expect(page.locator('.calm-focus .calm-circle .calm-text')).toBeVisible();
    const focusLabel = `Coin calme, respiration (${colorScheme})`;
    const focus = await auditDouxScreen(page);
    expect.soft(focus.red, `${focusLabel} — rouge`).toEqual([]);
    expect.soft(focus.shadows, `${focusLabel} — ombres`).toEqual([]);
    expect.soft(focus.contrast, `${focusLabel} — contraste`).toEqual([]);
    await page.locator('.calm-close').click();
    await expect(page.locator('.calm-overlay')).toHaveCount(0);

    // 3. La feuille « Mode adulte » pendant l'appui long sur le cadenas.
    await page.locator('#lock').focus();
    await page.keyboard.down('Space');
    await expect(page.locator('#hold-sheet')).toHaveClass(/\bon\b/);
    await expect(page.locator('#hold-sheet .hold-sheet-card')).toBeVisible();
    const sheetLabel = `Feuille « Mode adulte » (${colorScheme})`;
    const sheet = await auditDouxScreen(page);
    expect.soft(sheet.red, `${sheetLabel} — rouge`).toEqual([]);
    expect.soft(sheet.shadows, `${sheetLabel} — ombres`).toEqual([]);
    expect.soft(sheet.contrast, `${sheetLabel} — contraste`).toEqual([]);
    await page.keyboard.up('Space');
    await expect(page.locator('#hold-sheet')).not.toHaveClass(/\bon\b/);
  }
});

test('Lot 9 — les impressions CAA et porte-clés utilisent les couleurs Doux sans texte peu contrasté', async ({ page }) => {
  await observeTheme(page, { savedTheme: 'doux' });
  await seedInstalledCards(page);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await unlockParent(page);
  await openTalk(page);
  await page.evaluate(() => { window.__printCalls = 0; window.print = () => { window.__printCalls += 1; }; });
  await page.getByRole('button', { name: /Imprimer \/ PDF le tableau CAA/ }).click();
  await expect(page.locator('.print-area .aac-print-cat').first()).toBeAttached();
  await expect.poll(() => page.evaluate(() => window.__printCalls)).toBe(1);
  await page.emulateMedia({ media: 'print' });
  const aac = await page.evaluate(async () => {
    const { CATEGORIES } = await import('/data.js');
    const rgb = (value) => {
      const color = document.createElement('span');
      color.style.color = value.trim();
      document.body.append(color);
      const computed = getComputedStyle(color).color;
      color.remove();
      return computed;
    };
    const categories = [...document.querySelectorAll('.aac-print-cat')].map((group) => {
      const heading = group.querySelector('h3');
      const style = getComputedStyle(heading);
      const expected = rgb(style.getPropertyValue('--cat-soft'));
      return {
        title: heading.textContent.trim(),
        color: style.color,
        border: style.borderBottomColor,
        expected,
        matches: CATEGORIES.some((category) => heading.textContent.trim() === `${category.emoji || ''} ${category.fr}`.trim()),
      };
    });
    const cards = [...document.querySelectorAll('.aac-print-card')].map((card) => {
      const style = getComputedStyle(card);
      return {
        background: style.backgroundColor,
        border: style.borderTopColor,
        expected: rgb(style.getPropertyValue('--gram-soft')),
      };
    });
    return { categories, cards };
  });
  expect(aac.categories.length).toBeGreaterThan(0);
  expect(aac.cards.length).toBeGreaterThan(0);
  for (const category of aac.categories) {
    expect.soft(category.matches).toBe(true);
    expect.soft(category.color).toBe('rgb(47, 42, 37)');
    expect.soft(category.border).toBe(category.expected);
  }
  for (const card of aac.cards) {
    expect.soft(card.background).toBe('rgb(250, 248, 243)');
    expect.soft(card.border).toBe(card.expected);
  }
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('.print-area:not(#print-area)')).toHaveCount(0);
  await page.emulateMedia({ media: 'screen' });

  await page.locator('.keyring-box summary').click();
  await page.getByLabel('Cartes du porte-clés').selectOption('cat:manger');
  await page.locator('.keyring-box').getByRole('button', { name: '🖨️ Imprimer', exact: true }).click();
  await expect(page.locator('.print-area .keyring-card').first()).toBeAttached();
  await expect.poll(() => page.evaluate(() => window.__printCalls)).toBe(2);
  await page.emulateMedia({ media: 'print' });
  const keyrings = await page.locator('.print-area .keyring-card').evaluateAll((cards) => cards.map((card) => {
    const style = getComputedStyle(card);
    const band = getComputedStyle(card, '::before');
    const rgb = (value) => {
      const color = document.createElement('span');
      color.style.color = value.trim();
      document.body.append(color);
      const computed = getComputedStyle(color).color;
      color.remove();
      return computed;
    };
    const grammar = style.getPropertyValue('--gram-soft').trim();
    return { content: band.content, background: band.backgroundColor, expected: rgb(style.getPropertyValue('--cat-soft')), border: style.borderTopColor, expectedBorder: rgb(grammar), grammar };
  }));
  expect(keyrings.length).toBeGreaterThan(0);
  for (const card of keyrings) {
    expect.soft(card.content).not.toBe('none');
    expect.soft(card.background).toBe(card.expected);
    expect.soft(card.grammar).toMatch(/^#[0-9a-f]{6}$/i);
    expect.soft(card.border).toBe(card.expectedBorder);
  }
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('.print-area:not(#print-area)')).toHaveCount(0);
});

test('Lot 9 — les points de catégorie du Lexique reprennent exactement les couleurs Doux', async ({ page }) => {
  await observeTheme(page, { savedTheme: 'doux' });
  await seedInstalledCards(page);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await unlockParent(page);
  await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
  // Lot 16 (L16-06) : le Lexique affiche aussi les catégories du lexique étendu.
  // Le nombre attendu est donc celui de toutes les catégories, base et lexique réunis.
  const expectedDots = await page.evaluate(async () => (await import('/modules/lexique-rules.js')).allCategories.length);
  await expect(page.locator('.lexique-cat-dot')).toHaveCount(expectedDots);
  const dots = await page.locator('.lexique-cat-dot').evaluateAll(async (elements) => {
    const { allCategories } = await import('/modules/lexique-rules.js');
    const rgb = (value) => {
      const color = document.createElement('span');
      color.style.color = value;
      document.body.append(color);
      const computed = getComputedStyle(color).color;
      color.remove();
      return computed;
    };
    return elements.map((element) => {
      const key = element.closest('.lexique-stat').querySelector('strong').dataset.stat;
      const category = allCategories.find((entry) => `category-${entry.id}` === key);
      return { key, background: getComputedStyle(element).backgroundColor, expected: rgb(category.colorSoft) };
    });
  });
  expect(dots).toHaveLength(expectedDots);
  for (const dot of dots) expect.soft(dot.background, dot.key).toBe(dot.expected);
});

test('Lot 9 — les six espaces tiennent dans 390 px sans défilement horizontal sur tous les profils', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await observeTheme(page, { savedTheme: 'doux' });
  await seedInstalledCards(page);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await unlockParent(page);
  for (const [index, name] of ['Accueil', 'Parler', 'Jeux', 'Ma journée', 'Émotions', 'Progrès'].entries()) {
    await page.locator('#spaces .space-btn').nth(index).click();
    await expect(page.locator('#spaces .space-btn').nth(index)).toHaveAttribute('aria-current', 'page');
    if (name === 'Parler') await expect(visibleCards(page).first()).toBeVisible();
    await waitForLoadedView(page);
    await assertNoHorizontalOverflow(page, name);
  }
});

test('Lot 9 — le mode Doux neutralise les confettis et les animations, même quand « mouvement réduit » est coupé', async ({ page }) => {
  await observeTheme(page, { savedTheme: 'doux' });
  await seedInstalledCards(page);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  const result = await page.evaluate(async () => {
    const widgets = await import('/modules/widgets.js');
    widgets.setReducedMotionForTest(false);
    const autoNext = widgets.autoNext(() => {});
    const confetti = autoNext.querySelector('.auto-next-confetti');
    const animation = document.createElement('div');
    animation.className = 'auto-next-confetti';
    animation.style.animation = 'spin 1s linear infinite';
    document.body.append(autoNext, animation);
    const style = getComputedStyle(confetti);
    const animatedStyle = getComputedStyle(animation);
    const snapshot = { display: style.display, animation: animatedStyle.animationName, duration: animatedStyle.animationDuration };
    autoNext.remove(); animation.remove();
    return snapshot;
  });
  expect(result.display).toBe('none');
  expect(result.animation).toBe('none');
  expect(result.duration).toBe('0s');
});
