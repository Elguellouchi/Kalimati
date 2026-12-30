import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, SANS_CACHES, disableOfflineCache, unlockParent, visibleCards } from './support.mjs';

// Lot 10 — accessibilité autisme (L10-02 à L10-06). TAcc-01 à TAcc-18.
// Chaque test ouvre la vraie application ; aucune requête ne sort de la machine.

const CALM_TRIGGER = '#calm';
const STRIP_CARD = '#strip-cards button.card';

async function startSeeded(page, { rows = 2, theme = null, shortcuts = null } = {}) {
  if (theme) {
    await page.addInitScript((value) => {
      try { localStorage.setItem('kalimati-theme', value); } catch { /* stockage indisponible */ }
    }, theme);
  }
  const handler = async (route) => {
    await page.evaluate(async ({ count, chosen }) => {
      const db = await import('/db.js');
      const cards = Array.from({ length: count }, (_, index) => {
        const row = Math.floor(index / 4) + 1;
        const col = (index % 4) + 1;
        return {
          id: `test-tacc-${index}`, wordId: `test-tacc-${index}`, cat: 'manger', gram: 'noun',
          fr: `Carte neutre ${index + 1}`, dr: '', ar: '', emoji: '🙂', hidden: false, order: index,
          positions: { 4: { row, col } }, gridRow: row, gridCol: col,
        };
      });
      const quick = ['oui', 'non', 'aide-moi', 'attends', 'encore', 'fini'].map((name, index) => ({
        id: `c-base-${name}`, wordId: `c-base-${name}`, cat: 'base', gram: 'noun',
        fr: `Mot rapide ${index + 1}`, dr: '', ar: '', emoji: '🙂', hidden: false, order: index,
        positions: { 4: { row: Math.floor(index / 4) + 1, col: (index % 4) + 1 } },
        gridRow: Math.floor(index / 4) + 1, gridCol: (index % 4) + 1,
      }));
      await db.putCards([...cards, ...quick]);
      await db.setSetting('seeded', true);
      await db.setSetting('lang', 'fr');
      await db.setSetting('cols', 4);
      // Lot L (L1.1) : Coin calme n'est plus dans la rangée par défaut. Les tests du coin
      // calme le remettent parmi les trois raccourcis, comme un parent peut le faire.
      if (chosen) await db.setSetting('kidShortcuts', chosen);
    }, { count: rows * 4, chosen: shortcuts });
    await route.continue();
  };
  await page.route('**/modules/demarrage.js', handler);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.unroute('**/modules/demarrage.js', handler);
}

async function openParentBar(page) {
  const toggle = page.locator('#pb-toggle');
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

async function openTalk(page) {
  if (await page.locator('#spaces').isVisible()) {
    const parler = page.locator('#spaces .space-btn').filter({ hasText: 'Parler' });
    if (await parler.isVisible()) await parler.click();
  } else {
    await page.locator(HOME_TILE_TALK).click();
  }
  await expect(page.locator('.talk')).toBeVisible();
  const cat = page.locator('.talk-cat[data-cat="manger"]');
  await cat.click();
  await expect(cat).toHaveAttribute('aria-current', 'true');
  await expect(visibleCards(page).first()).toBeVisible();
}

async function openMotsDits(page) {
  await unlockParent(page);
  await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
  await expect(page.locator('.utterance-summary h3')).toHaveText('Mots dits');
  await page.getByRole('button', { name: 'Ouvrir Mots dits', exact: true }).click();
  await expect(page.locator('.utterance-journal')).toBeVisible();
  await expect(page.locator('.utterance-journal')).toHaveAttribute('aria-busy', 'false');
}

function mmToPx(mm) {
  return (mm * 96) / 25.4;
}

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

test('TAcc-01 — le coin calme reste visible et nommé dans les cinq espaces de l’enfant', async ({ page }) => {
  await startSeeded(page, { shortcuts: ['toilets', 'pause', 'calme'] });
  const calm = page.locator(CALM_TRIGGER);
  await expect(calm).toHaveAttribute('aria-label', 'Coin calme');
  // Lot L (L1.3) : Progrès n'est plus un espace de l'enfant (il ne s'ouvre qu'en mode
  // parent). Le contrôle des six espaces devient cinq espaces enfant ; le test L1-g
  // vérifie les cinq entrées enfant et la sixième en mode parent.
  for (const name of ['Accueil', 'Parler', 'Jeux', 'Ma journée', 'Émotions']) {
    const button = page.locator('#spaces .space-btn').filter({ hasText: name });
    await button.click();
    await expect(button).toHaveAttribute('aria-current', 'page');
    await expect(calm).toBeVisible();
    const onTop = await page.evaluate(() => {
      const element = document.querySelector('#calm');
      const rect = element.getBoundingClientRect();
      const x = Math.min(window.innerWidth - 1, rect.x + rect.width / 2);
      const y = Math.min(window.innerHeight - 1, rect.y + rect.height / 2);
      return Boolean(document.elementFromPoint(x, y)?.closest('#calm'));
    });
    expect(onTop, `coin calme recouvert dans ${name}`).toBe(true);
  }
});

test('TAcc-02 — le coin calme ne disparaît pas quand la grille défile (390×320 et 1000×400)', async ({ page }) => {
  await startSeeded(page, { rows: 6, shortcuts: ['toilets', 'pause', 'calme'] });
  await openTalk(page);
  for (const size of [{ width: 390, height: 320 }, { width: 1000, height: 400 }]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(80);
    // Lot K (K1) : sur téléphone, c'est la zone `.board-scroll` qui défile (la grille,
    // les suggestions et les options), pas la vue entière. Même contrôle : le contenu
    // défile et le bouton Coin calme reste dans l'écran.
    const scrolled = await page.evaluate(() => {
      const view = document.querySelector('#view');
      const board = document.querySelector('.talk .board-scroll');
      const boardScrolls = board && getComputedStyle(board).overflowY === 'auto'
        && board.scrollHeight - board.clientHeight > 0;
      const scroller = boardScrolls ? board : view;
      scroller.scrollTop = scroller.scrollHeight;
      return { top: scroller.scrollTop, max: scroller.scrollHeight - scroller.clientHeight, where: boardScrolls ? 'grille' : 'vue' };
    });
    expect(scrolled.max, `${size.width}×${size.height} doit défiler`).toBeGreaterThan(0);
    expect(scrolled.top).toBeGreaterThan(0);
    const box = await page.locator(CALM_TRIGGER).boundingBox();
    expect(box).not.toBeNull();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(size.height + 1);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width + 1);
  }
});

test('TAcc-03 — le coin calme est une fenêtre nommée, Échap ferme et le focus revient', async ({ page }) => {
  await startSeeded(page, { shortcuts: ['toilets', 'pause', 'calme'] });
  await page.locator(CALM_TRIGGER).click();
  const overlay = page.locator('.calm-overlay');
  await expect(overlay).toBeVisible();
  await expect(overlay).toHaveAttribute('role', 'dialog');
  await expect(overlay).toHaveAttribute('aria-modal', 'true');
  await expect(overlay).toHaveAttribute('aria-label', 'Mon coin calme');
  await page.keyboard.press('Shift+Tab');
  expect(await overlay.evaluate((root) => root.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Tab');
  expect(await overlay.evaluate((root) => root.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(overlay).toHaveCount(0);
  await expect(page.locator(CALM_TRIGGER)).toBeFocused();
});

test('TAcc-04 — un appui à côté du panneau ferme le coin calme', async ({ page }) => {
  await startSeeded(page, { shortcuts: ['toilets', 'pause', 'calme'] });
  await page.locator(CALM_TRIGGER).click();
  await expect(page.locator('.calm-overlay')).toBeVisible();
  await page.locator('.calm-overlay').click({ position: { x: 3, y: 3 } });
  await expect(page.locator('.calm-overlay')).toHaveCount(0);
  await expect(page.locator(CALM_TRIGGER)).toBeFocused();
});

test('TAcc-05 — « 😌 Je suis calme » ferme le coin calme après un court merci', async ({ page }) => {
  await startSeeded(page, { shortcuts: ['toilets', 'pause', 'calme'] });
  await page.locator(CALM_TRIGGER).click();
  const bubbles = page.locator('.calm-block').filter({ hasText: 'Bulles à éclater' });
  await expect(bubbles).toBeVisible();
  // Lot AL (T01) : le merci ne reste qu'une seconde. Un témoin le note au passage ; avant, il n'était pas vérifié.
  await bubbles.locator('.calm-text').evaluate((ligne) => {
    window.__merci = [];
    new MutationObserver(() => window.__merci.push(ligne.textContent)).observe(ligne, { childList: true, characterData: true, subtree: true });
  });
  await bubbles.getByRole('button', { name: '😌 Je suis calme' }).click();
  await expect(page.locator('.calm-overlay')).toHaveCount(0, { timeout: 4000 });
  expect(await page.evaluate(() => window.__merci)).toContain('Bravo, je suis calme 🌈');
  await expect(page.locator(CALM_TRIGGER)).toBeFocused();
});

// Lot AL (T01) : TAcc-06 et TAcc-07 parcouraient ces groupes sans vérifier qu'il y avait quelque chose à mesurer.
// « départs » et « calme » n'étaient jamais affichés à ce moment-là : zéro cible mesurée, test vert quand même.
// Lot 1 (1.m) : les six grands départs sont dans la barre des mots rapides, là aussi quand la phrase est vide.
const PHRASE_VIDE = { aides: '.rail-help .rail-chip', 'mots rapides': '.rail-cards .quick-card', grille: 'main .grid button.card' };
const RANGEES = {
  phrase: '#strip .strip-btn',
  'cartes phrase': '#strip-cards button.card',
  catégories: '.talk-cats .talk-cat',
  aides: '.rail-help .rail-chip',
  'mots rapides': '.rail-cards .quick-card',
  grille: 'main .grid button.card',
  espaces: '#spaces .space-btn',
};
const PHRASE_COMMENCEE = { ...RANGEES, toilettes: '#toilet', parent: '#lock', calme: '#calm' };
// Sur téléphone (600 px au plus), ces deux groupes sont cachés exprès : les mêmes mots sont dans la grille, et « Oups » a sa ligne (TAcc-06 bis).
const GRAND_ECRAN = ['aides', 'mots rapides'];
const groupesVides = (page, vus) => Object.keys(vus)
  .filter((label) => !vus[label] && (page.viewportSize().width > 600 || !GRAND_ECRAN.includes(label)));

test('TAcc-06 — les cibles de l’enfant font au moins 44 × 44 pixels', async ({ page }) => {
  await startSeeded(page, { shortcuts: ['toilets', 'pause', 'calme'] });
  await openTalk(page);
  const mesurer = (cibles) => page.evaluate((groups) => {
    const small = [];
    const vus = {};
    for (const [label, selector] of Object.entries(groups)) {
      vus[label] = 0;
      for (const element of document.querySelectorAll(selector)) {
        const style = getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
        const rect = element.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        vus[label] += 1;
        if (rect.width < 43.5 || rect.height < 43.5) {
          small.push(`${label} ${element.id || element.className}: ${rect.width}×${rect.height}`);
        }
      }
    }
    return { small, vus };
  }, cibles);
  const avant = await mesurer(PHRASE_VIDE);
  await visibleCards(page).nth(0).click();
  await visibleCards(page).nth(1).click();
  await expect(page.locator(STRIP_CARD)).toHaveCount(2);
  const apres = await mesurer(PHRASE_COMMENCEE);
  for (const { small, vus } of [avant, apres]) {
    expect(groupesVides(page, vus), 'groupes où rien n’a été mesuré').toEqual([]);
    expect(small).toEqual([]);
  }
});

// 11.07 (réponse 60) : sur téléphone, « Oups » revient seul, sous la grille ; ailleurs, la barre complète suffit.
test('TAcc-06 bis — « Oups, je me suis trompé » est sur le téléphone, sans déplacer une carte', async ({ page }) => {
  await startSeeded(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await openTalk(page);
  const oups = page.locator('.oups-ligne .rail-chip');
  await expect(oups).toHaveCount(1);
  await expect(oups).toBeVisible();
  await expect(oups).toContainText('Oups, je me suis trompé');
  await expect(page.locator('.talk-rail')).toBeHidden();
  const bouton = await oups.boundingBox();
  expect(bouton.height).toBeGreaterThanOrEqual(43.5);
  const places = () => page.$$eval('main .grid button.card', (els) => els.map((el) => `${el.dataset.cardId} ${el.style.gridRow}:${el.style.gridColumn} ${Math.round(el.offsetTop)}`));
  const avec = await places();
  await page.evaluate(() => document.querySelector('.oups-ligne').remove());
  expect(await places()).toEqual(avec);
  await page.setViewportSize({ width: 1000, height: 800 });
  await openTalk(page);
  await expect(page.locator('.oups-ligne')).toBeHidden();
  await expect(page.locator('.talk-rail .rail-help .rail-chip')).toHaveCount(3);
});

test('TAcc-07 — les cibles gardent au moins 8 pixels entre elles et ne se chevauchent pas', async ({ page }) => {
  await startSeeded(page);
  await openTalk(page);
  const mesurer = (cibles, auRepos) => page.evaluate(([groups, repos]) => {
    const problems = [];
    const vus = {};
    for (const [label, selector] of Object.entries(groups)) {
      const rects = [...document.querySelectorAll(selector)].map((element) => element.getBoundingClientRect())
        .filter((rect) => rect.width > 0 && rect.height > 0);
      vus[label] = rects.length;
      for (let i = 0; i < rects.length; i += 1) {
        for (let j = i + 1; j < rects.length; j += 1) {
          const a = rects[i]; const b = rects[j];
          const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (overlapX > 0.5 && overlapY > 0.5) problems.push(`${label}: chevauchement`);
          // Lot AL (T01) : l'écart se mesure aussi de haut en bas. Avant le premier toucher : une carte touchée s'enfonce de 2 px.
          else if (repos && overlapX > 0.5 && -overlapY < 7.5) problems.push(`${label}: écart vertical ${(-overlapY).toFixed(1)}px`);
        }
      }
      const rows = new Map();
      for (const rect of rects) {
        const key = Math.round((rect.top + rect.height / 2) / 2) * 2;
        if (!rows.has(key)) rows.set(key, []);
        rows.get(key).push(rect);
      }
      for (const row of rows.values()) {
        row.sort((a, b) => a.left - b.left);
        for (let i = 1; i < row.length; i += 1) {
          const gap = row[i].left - row[i - 1].right;
          if (gap < 7.5) problems.push(`${label}: écart ${gap.toFixed(1)}px`);
        }
      }
    }
    return { problems, vus };
  }, [cibles, auRepos]);
  const avant = await mesurer(PHRASE_VIDE, true);
  await visibleCards(page).nth(0).click();
  await visibleCards(page).nth(1).click();
  await expect(page.locator(STRIP_CARD)).toHaveCount(2);
  const apres = await mesurer(RANGEES, false);
  for (const { problems, vus } of [avant, apres]) {
    expect(groupesVides(page, vus), 'groupes où rien n’a été mesuré').toEqual([]);
    expect(problems).toEqual([]);
  }
});

test('TAcc-08 — Tab atteint une carte et les flèches déplacent le focus avec un anneau visible', async ({ page }) => {
  await startSeeded(page);
  await openTalk(page);
  await page.locator('.talk-cats .talk-cat').last().focus();
  await page.keyboard.press('Tab');
  const focusedId = () => page.evaluate(() => document.activeElement?.getAttribute('data-card-id'));
  expect(await focusedId()).toBe('test-tacc-0');
  const ring = await page.evaluate(() => {
    const style = getComputedStyle(document.activeElement);
    return { style: style.outlineStyle, width: parseFloat(style.outlineWidth), offset: parseFloat(style.outlineOffset) };
  });
  expect(ring.style).not.toBe('none');
  expect(ring.width).toBeGreaterThanOrEqual(3);
  expect(ring.offset).toBeGreaterThanOrEqual(2);
  await page.keyboard.press('ArrowRight');
  expect(await focusedId()).toBe('test-tacc-1');
  await page.keyboard.press('ArrowDown');
  expect(await focusedId()).toBe('test-tacc-5');
  await page.keyboard.press('ArrowLeft');
  expect(await focusedId()).toBe('test-tacc-4');
  await page.keyboard.press('ArrowUp');
  expect(await focusedId()).toBe('test-tacc-0');
});

test('TAcc-09 — au clavier, Entrée ouvre le coin calme et Échap le ferme', async ({ page }) => {
  await startSeeded(page, { shortcuts: ['toilets', 'pause', 'calme'] });
  await page.locator(CALM_TRIGGER).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.calm-overlay')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.calm-overlay')).toHaveCount(0);
  await expect(page.locator(CALM_TRIGGER)).toBeFocused();
});

test('TAcc-10 — le bouton Pause est caché à l’enfant et visible au parent', async ({ page }) => {
  await startSeeded(page);
  const pause = page.locator('#pause');
  await expect(pause).toBeHidden();
  await unlockParent(page);
  await expect(pause).toBeHidden();
  await openParentBar(page);
  await expect(pause).toBeVisible();
  await expect(pause).toHaveText('⏸ Pause');
  await expect(pause).toHaveAttribute('aria-pressed', 'false');
});

test('TAcc-11 — en pause, la grille est gelée, la voix coupée et la barre d’aides cachée', async ({ page }) => {
  await startSeeded(page);
  // Sur téléphone, la barre d’aides est remplacée par la ligne de mots de base :
  // on élargit l’écran pour vérifier aussi son masquage pendant la pause.
  await page.setViewportSize({ width: 1000, height: 800 });
  await openTalk(page);
  const rail = page.locator('.talk-rail');
  await expect(rail).toBeVisible();
  const card = visibleCards(page).first();
  await card.scrollIntoViewIfNeeded();
  const box = await card.boundingBox();
  expect(box).not.toBeNull();
  await page.evaluate(() => {
    window.__audioPaused = 0;
    const audio = document.createElement('audio');
    audio.pause = () => { window.__audioPaused += 1; };
    document.body.append(audio);
  });
  await page.evaluate(async () => {
    const pause = await import('/modules/pause.js');
    pause.setPause(true);
  });
  await expect(page.locator('body')).toHaveClass(/\bpaused\b/);
  await expect(page.locator('.pause-banner')).toBeVisible();
  await expect(page.locator('.pause-banner')).toHaveText('⏸ Pause');
  expect(await page.evaluate(() => document.querySelector('#view').inert)).toBe(true);
  expect(await page.evaluate(() => document.querySelector('#strip').inert)).toBe(true);
  expect(await page.evaluate(() => document.querySelector('#spaces').inert)).toBe(true);
  await expect(rail).toBeHidden();
  expect(await page.evaluate(() => window.__audioPaused)).toBeGreaterThanOrEqual(1);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator(STRIP_CARD)).toHaveCount(0);
  await page.evaluate(async () => {
    const pause = await import('/modules/pause.js');
    pause.setPause(false);
  });
  await expect(page.locator('body')).not.toHaveClass(/\bpaused\b/);
  await expect(rail).toBeVisible();
  await card.click();
  await expect(page.locator(STRIP_CARD)).toHaveCount(1);
});

test('TAcc-12 — le parent met en pause et reprend avec le même bouton', async ({ page }) => {
  await startSeeded(page);
  await unlockParent(page);
  await openTalk(page);
  await openParentBar(page);
  const pause = page.locator('#pause');
  const card = visibleCards(page).first();
  await card.scrollIntoViewIfNeeded();
  const box = await card.boundingBox();
  expect(box).not.toBeNull();
  await pause.click();
  await expect(pause).toHaveText('▶ Reprendre');
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.pause-banner')).toBeVisible();
  // Lot AL (T01) : les réglages ouverts peuvent couvrir la carte ; le doigt ne prouve alors rien. On regarde aussi l'écran gelé.
  expect(await page.evaluate(() => document.querySelector('#view').inert)).toBe(true);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator(STRIP_CARD)).toHaveCount(0);
  await pause.click();
  await expect(pause).toHaveText('⏸ Pause');
  await expect(pause).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.pause-banner')).toBeHidden();
  expect(await page.evaluate(() => document.querySelector('#view').inert)).toBe(false);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#view')).pointerEvents)).toBe('auto');
});

test('TAcc-13 — « Mots dits » est lisible, sans mot interdit et sans envoi', async ({ page }) => {
  await startSeeded(page);
  await openMotsDits(page);
  const journal = page.locator('.utterance-journal');
  await expect(journal).toContainText('Gardé seulement dans ce téléphone.');
  const text = await journal.innerText();
  expect(text).not.toMatch(/(validé|soigne|thérapie|traitement|diagnostic|dépistage|biomarqueur)/iu);
  expect(await journal.getByRole('button', { name: /envoyer|partager|cloud|internet/i }).count()).toBe(0);
  await expect(journal.getByRole('button', { name: 'Exporter en CSV' })).toBeVisible();
  await expect(journal.getByRole('button', { name: 'Imprimer ou enregistrer en PDF' })).toBeVisible();
});

test('TAcc-14 — l’export CSV reste local et porte un nom neutre', async ({ page }) => {
  const external = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) && !['data:', 'blob:'].includes(url.protocol)) {
      external.push(request.url());
    }
  });
  await startSeeded(page);
  await openMotsDits(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exporter en CSV' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^kalimati-mots-\d{4}-\d{2}-\d{2}\.csv$/);
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk));
  const content = Buffer.concat(chunks).toString('utf8');
  expect(content.startsWith('\uFEFF')).toBe(true);
  expect(content.slice(1).split('\r\n')[0]).toBe('id;ts;day;wordIds;source;mode;lang;page;session;mots_fr;mots_dr;phrase_fr;phrase_dr');
  expect(content).not.toMatch(/https?:\/\//i);
  expect(external).toEqual([]);
});

test('TAcc-15 — la grille imprimée tient sur A4 et garde des cases d’au moins 3 cm', async ({ page }) => {
  await startSeeded(page);
  const contract = await page.evaluate(async () => {
    const module = await import('/modules/print-grid.js');
    const db = await import('/db.js');
    const cards = (await db.getAllCards()).filter((card) => card.id.startsWith('test-tacc-'));
    // Lot AL (A18-33) : l'impression est faite par impression.js ; ici, seule la feuille est mesurée.
    document.body.append(module.buildPrintArea({
      cards,
      cols: 4,
      categoryLabel: 'Test',
      dateLabel: '2026-12-02',
      lang: 'fr',
      word: (card) => card.fr,
      renderVisual: () => null,
      grammarColor: () => '#8A8175',
    }));
    return { page: module.PRINT_PAGE, cols: module.PRINT_COLS };
  });
  expect(contract.page).toMatchObject({ widthMm: 186, heightMm: 250, minCellMm: 30 });
  expect(contract.cols).toContain(4);
  const area = page.locator('.print-grid-area');
  await expect(area).toHaveCount(1);
  await page.emulateMedia({ media: 'print' });
  await expect(area.locator('.print-grid-sheet').first()).toBeVisible();
  // Lot AL (T01) : « tient sur A4 » se mesure. Une feuille de 210 × 297 mm, et chaque case entière dedans.
  await expect(area.locator('.print-grid-sheet')).toHaveCount(1);
  const feuille = await area.locator('.print-grid-sheet').evaluate((sheet) => {
    const cadre = sheet.getBoundingClientRect();
    const cases = [...sheet.querySelectorAll('.print-cell:not(.print-cell-empty)')].map((c) => c.getBoundingClientRect());
    return {
      width: cadre.width,
      height: cadre.height,
      cases: cases.length,
      dehors: cases.filter((c) => c.left < cadre.left || c.right > cadre.right || c.top < cadre.top || c.bottom > cadre.bottom).length,
    };
  });
  expect(feuille.width).toBeLessThanOrEqual(mmToPx(210) + 2);
  expect(feuille.height).toBeLessThanOrEqual(mmToPx(297) + 2);
  expect(feuille).toMatchObject({ cases: 8, dehors: 0 });
  const cell = await page.locator('.print-cell:not(.print-cell-empty)').first().boundingBox();
  expect(cell).not.toBeNull();
  expect(cell.width).toBeGreaterThanOrEqual(mmToPx(30) - 2);
  expect(cell.height).toBeGreaterThanOrEqual(mmToPx(30) - 2);
  const pageRules = await page.evaluate(() => {
    const found = [];
    const walk = (rules) => {
      for (const rule of rules) {
        if (rule.cssText && rule.cssText.includes('@page')) found.push(rule.cssText);
        if (rule.cssRules) walk(rule.cssRules);
      }
    };
    for (const sheet of document.styleSheets) {
      try { walk(sheet.cssRules); } catch { /* feuille inaccessible */ }
    }
    return found.join(' ');
  });
  expect(pageRules).toMatch(/size:\s*A4/i);
});

test('TAcc-16 — le thème Doux garde un contraste lisible et aucun rouge, clair et sombre', async ({ page }) => {
  await startSeeded(page, { theme: 'doux' });
  await page.locator(HOME_TILE_TALK).click();
  await expect(visibleCards(page).first()).toBeVisible();
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    const audit = await page.evaluate(() => {
      const parse = (value) => {
        const match = value.match(/rgba?\(([^)]+)\)/);
        if (!match) return null;
        const parts = match[1].split(/[\s,/]+/).filter(Boolean).map(Number);
        return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
      };
      const blend = (front, back) => ({
        r: front.r * front.a + back.r * (1 - front.a),
        g: front.g * front.a + back.g * (1 - front.a),
        b: front.b * front.a + back.b * (1 - front.a),
        a: 1,
      });
      const background = (element) => {
        const stack = [];
        for (let node = element; node; node = node.parentElement) {
          const style = getComputedStyle(node);
          if (style.backgroundImage !== 'none') return null;
          const color = parse(style.backgroundColor);
          if (color && color.a > 0) stack.push(color);
        }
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
      const isRed = (color) => {
        const values = [color.r / 255, color.g / 255, color.b / 255];
        const max = Math.max(...values); const min = Math.min(...values);
        const delta = max - min; const lightness = (max + min) / 2;
        const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
        let hue = 0;
        if (delta) {
          if (max === values[0]) hue = 60 * (((values[1] - values[2]) / delta) % 6);
          else if (max === values[1]) hue = 60 * ((values[2] - values[0]) / delta + 2);
          else hue = 60 * ((values[0] - values[1]) / delta + 4);
        }
        hue = (hue + 360) % 360;
        return saturation >= 0.35 && (hue <= 12 || hue >= 350);
      };
      const visible = (element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return rect.width > 0 && rect.height > 0 && style.display !== 'none'
          && style.visibility !== 'hidden' && Number(style.opacity) > 0;
      };
      const reds = []; const contrast = []; let mesures = 0;
      const elements = [document.body, ...document.querySelectorAll('body *')].filter(visible);
      for (const element of elements) {
        const style = getComputedStyle(element);
        for (const property of ['color', 'backgroundColor', 'borderTopColor', 'borderBottomColor', 'outlineColor']) {
          const color = parse(style[property]);
          if (color && color.a > 0 && isRed(color)) reds.push(`${element.tagName}.${element.className} ${property}`);
        }
        for (const node of element.childNodes) {
          if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
          const foreground = parse(style.color);
          const behind = background(element);
          if (!foreground || foreground.a === 0 || !behind) continue;
          const front = blend(foreground, behind);
          const first = luminance(front); const second = luminance(behind);
          const ratio = (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
          mesures += 1;
          if (ratio < 4.5) contrast.push(`${element.tagName}.${element.className}: ${ratio.toFixed(2)}`);
        }
      }
      return { reds, contrast, mesures, theme: document.documentElement.getAttribute('data-theme') };
    });
    expect(audit.theme).toBe('doux');
    expect(audit.reds, `${colorScheme} — rouge`).toEqual([]);
    expect(audit.contrast, `${colorScheme} — contraste`).toEqual([]);
    // Un texte posé sur une image ou un dégradé n'est pas mesurable : il faut qu'il en reste assez pour que le test dise quelque chose.
    expect(audit.mesures, `${colorScheme} — textes mesurés`).toBeGreaterThan(20);
  }
});

test('TAcc-17 — le voile de lecture ne reçoit pas les touchers et l’historique plafonne à 50', async ({ page }) => {
  await startSeeded(page, { theme: 'doux' });
  await unlockParent(page);
  await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
  const box = page.locator('.card-box').filter({ has: page.locator('summary', { hasText: '🎨 Thème et texte' }) });
  await expect(box).toBeVisible();
  await box.locator('summary').click();
  await page.locator('#reading-filter-choice-blue').check();
  await expect(page.locator('html')).toHaveAttribute('data-reading-filter', 'blue');
  const overlay = page.locator('#reading-filter');
  await expect(overlay).toBeVisible();
  const style = await overlay.evaluate((element) => {
    const computed = getComputedStyle(element);
    return { opacity: computed.opacity, pointerEvents: computed.pointerEvents, background: computed.backgroundColor };
  });
  expect(style.opacity).toBe('0.12');
  expect(style.pointerEvents).toBe('none');
  expect(style.background).toBe('rgb(225, 236, 243)');
  const last = await page.evaluate(async () => {
    const history = await import('/modules/theme-history.js');
    return history.readThemeHistory().at(-1);
  });
  expect(last).toMatchObject({ kind: 'filter', value: 'blue' });
  const trimmed = await page.evaluate(async () => {
    const history = await import('/modules/theme-history.js');
    for (let index = 0; index < 60; index += 1) {
      history.recordDisplayChange('filter', index % 2 ? 'blue' : 'green');
    }
    return history.readThemeHistory();
  });
  expect(trimmed).toHaveLength(50);
  expect(trimmed.at(-1)).toMatchObject({ kind: 'filter', value: 'blue' });
});

test('TAcc-18 — un changement d’écran ne déplace jamais les cartes sans l’adulte', async ({ page }) => {
  await startSeeded(page);
  const snapshot = () => page.evaluate(async () => {
    const db = await import('/db.js');
    return (await db.getAllCards())
      .filter((card) => card.id.startsWith('test-tacc-'))
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((card) => ({ id: card.id, gridRow: card.gridRow, gridCol: card.gridCol, positions: card.positions }));
  });
  const before = await snapshot();
  expect(before).toHaveLength(8); // deux rangées de quatre : une liste vide serait toujours « inchangée »
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  expect(await snapshot()).toEqual(before);
  await page.setViewportSize({ width: 390, height: 700 });
  await page.waitForTimeout(80);
  expect(await snapshot()).toEqual(before);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(80);
  expect(await snapshot()).toEqual(before);
});
