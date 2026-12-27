// safari-reel.spec.mjs — Lot K (K0) : les quatre défauts vus sur le vrai iPhone d'Aziz.
// Le profil « iphone-13-safari-reel » simule 390 × 664 (barres de Safari visibles).
// Ces tests mesurent le vrai cadre, pas une capture d'écran : ils doivent d'abord échouer,
// puis rester verts après les corrections (K1 à K4).
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, unlockParent } from './support.mjs';

const REEL = 'iphone-13-safari-reel';

// Mesure les rangées entièrement visibles dans la zone de défilement de la grille.
// Lot AL (T03) : la zone qui défile est « .board-scroll » (Lot K), et elle s'arrête au-dessus de la barre du bas. Avant, on comparait
// chaque rangée au cadre de la grille elle-même, qui descend plus bas que l'écran : une rangée cachée était comptée comme visible.
function rowsInGrid() {
  const grid = document.querySelector('main .grid');
  if (!grid) return { error: 'grille absente' };
  const zone = grid.closest('.board-scroll')?.getBoundingClientRect();
  if (!zone) return { error: 'zone de défilement absente' };
  const box = { top: Math.max(0, zone.top), bottom: Math.min(window.innerHeight, zone.bottom) };
  const cols = Number.parseInt(getComputedStyle(grid).getPropertyValue('--cols'), 10) || 3;
  const cards = [...grid.querySelectorAll('button.card[data-card-id]')].filter((el) => {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return style.visibility !== 'hidden' && style.display !== 'none' && rect.width > 0 && rect.height > 0;
  });
  const rows = new Map();
  for (const el of cards) {
    const rect = el.getBoundingClientRect();
    // La ligne de la grille, pas la hauteur mesurée : une carte qu'on vient de toucher s'enfonce de 2 px et semblait être une autre rangée.
    const key = getComputedStyle(el).gridRowStart;
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push({
      top: rect.top,
      bottom: rect.bottom,
      inside: rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1,
      card: el,
    });
  }
  const full = [...rows.values()].filter((list) => list.length >= cols && list.every((item) => item.inside));
  return {
    cols,
    zoneTop: Math.round(box.top),
    zoneBottom: Math.round(box.bottom),
    viewport: window.innerHeight,
    fullRows: full.length,
    rows: [...rows.values()].map((list) => ({ count: list.length, inside: list.every((item) => item.inside), top: Math.round(list[0].top) })),
  };
}

// Chaque carte visible dans la grille : image décodée (ou pictogramme non vide) + libellé dans sa boîte.
function cardsLookWhole() {
  const grid = document.querySelector('main .grid');
  const box = grid.closest('.board-scroll').getBoundingClientRect(); // la zone qui défile : une carte n'est jamais plus haute que sa propre grille
  const faults = [];
  for (const el of grid.querySelectorAll('button.card[data-card-id]')) {
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const label = (el.querySelector('.label')?.textContent || '').trim();
    const img = el.querySelector('img');
    const picto = el.querySelector('.visual');
    const pictoText = (picto?.textContent || '').replace(/\s+/g, '');
    const pictoBg = picto ? getComputedStyle(picto).backgroundImage : 'none';
    const emojiText = (el.querySelector('.emoji')?.textContent || '').trim();
    const imageOk = (img && img.complete && img.naturalWidth > 0)
      || pictoText.length > 0
      || (pictoBg && pictoBg !== 'none')
      || emojiText.length > 0
      || Boolean(picto?.querySelector('svg'));
    const clippedTop = rect.top < box.top - 1;
    if (!label) faults.push({ id: el.dataset.cardId, why: 'libellé vide' });
    else if (!imageOk) faults.push({ id: el.dataset.cardId, why: 'image vide' });
    else if (clippedTop) faults.push({ id: el.dataset.cardId, why: `coupée en haut (${Math.round(rect.top)} < ${Math.round(box.top)})` });
  }
  return faults;
}

async function openTalk(page) {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.locator(HOME_TILE_TALK).dispatchEvent('click');
  await expect(page.locator('main .grid button.card').filter({ visible: true }).first()).toBeVisible({ timeout: 5000 });
}

// Lot K bis (KB3) : la langue est enregistrée dans IndexedDB, donc on recharge la page.
async function openTalkLang(page, lang) {
  await page.goto('/');
  await page.evaluate(async (value) => {
    const db = await import('/db.js');
    await db.setSetting('lang', value);
  }, lang);
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.locator(HOME_TILE_TALK).dispatchEvent('click');
  await expect(page.locator('main .grid button.card').filter({ visible: true }).first()).toBeVisible({ timeout: 5000 });
}

// Lot K bis (KB3) : une fois la zone Parler défilée tout en bas, tout ce qui suit la grille
// doit tenir dans l'écran, sans marge collée au bord ni titre rogné.
function bottomOfBoard() {
  const width = window.innerWidth;
  const board = document.querySelector('.talk > .board-scroll');
  if (!board) return { error: 'zone de défilement absente' };
  board.scrollTop = board.scrollHeight;
  const box = (el) => {
    const rect = el.getBoundingClientRect();
    return { left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width) };
  };
  const visible = (el) => {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
  };
  const row = board.querySelector('.suggest-row:not([hidden])');
  const adult = board.querySelector('.talk-adult');
  const rowStyle = row ? getComputedStyle(row) : null;
  const titleStyle = row ? getComputedStyle(row, '::before') : null;
  const summary = adult ? adult.querySelector('summary') : null;
  // Le cadre du résumé fait toute la largeur : ce qui compte, c'est où commence son texte.
  let summaryText = null;
  if (summary && summary.firstChild && summary.firstChild.nodeType === Node.TEXT_NODE) {
    const range = document.createRange();
    range.selectNodeContents(summary.firstChild);
    const rect = range.getBoundingClientRect();
    summaryText = { left: Math.round(rect.left), right: Math.round(rect.right) };
  }
  return {
    width,
    dir: document.documentElement.dir,
    boardScrollWidth: board.scrollWidth,
    boardClientWidth: board.clientWidth,
    title: titleStyle ? { content: titleStyle.content, text: titleStyle.content.replace(/^"|"$/g, '') } : null,
    // Le titre est un pseudo-élément : il n'a pas de rectangle propre. S'il est rogné,
    // c'est la rangée qui le rogne. On vérifie donc qu'elle ne découpe rien et ne défile pas.
    rowOverflowX: rowStyle ? rowStyle.overflowX : null,
    rowScrollWidth: row ? row.scrollWidth : null,
    rowClientWidth: row ? row.clientWidth : null,
    row: row ? box(row) : null,
    adult: adult && visible(adult) ? box(adult) : null,
    summaryText,
    pills: row ? [...row.querySelectorAll('button.card.small')].filter(visible).map((el) => ({ text: el.textContent.trim(), ...box(el) })) : [],
  };
}

async function tapNCards(page, n) {
  const cards = page.locator('main .grid button.card[data-card-id]').filter({ visible: true });
  const labels = [];
  for (let i = 0; i < n; i += 1) {
    const card = cards.nth(i);
    labels.push(((await card.locator('.label').textContent()) || '').trim());
    await card.click();
    await page.waitForTimeout(120);
  }
  return labels;
}

async function openCalmBubbles(page) {
  await page.locator('#calm').click();
  await expect(page.locator('.calm-overlay')).toBeVisible();
  // Le jeu démarre seul 400 ms après l'ouverture du coin calme.
  await expect.poll(() => page.locator('.calm-bubble').count(), { timeout: 8000 }).toBeGreaterThanOrEqual(3);
  // « Encore des bulles » redémarre le jeu si le compteur stagne.
  const encore = page.getByRole('button', { name: /Encore des bulles/ });
  if (await encore.count()) await encore.click();
  await expect.poll(() => page.locator('.calm-bubble').count(), { timeout: 8000 }).toBeGreaterThanOrEqual(3);
}

function bubblesInField() {
  const field = document.querySelector('.calm-field');
  if (!field) return { error: 'cadre des bulles absent', bubbles: [] };
  const box = field.getBoundingClientRect();
  const bubbles = [...field.querySelectorAll('.calm-bubble')].map((el) => {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      opacity: Number(style.opacity),
      inside: rect.left >= box.left - 1 && rect.right <= box.right + 1 && rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1,
      animation: style.animationName,
      transform: style.transform,
      top: Math.round(rect.top),
      bottom: Math.round(rect.bottom),
    };
  });
  return { field: { top: Math.round(box.top), bottom: Math.round(box.bottom) }, bubbles };
}

async function openLexique(page) {
  await unlockParent(page);
  await page.locator('.space-btn').filter({ hasText: 'Progrès' }).click();
  await expect(page.locator('#lexique')).toBeVisible({ timeout: 10_000 });
  // Le Lexique vit en bas de Progrès : on emmène l'écran dessus comme le fait l'onglet
  // « Lexique », puis on annule le défilement doux pour mesurer tout de suite.
  await page.locator('.pg-tab').filter({ hasText: 'Lexique' }).click();
  await page.waitForTimeout(700);
  await page.evaluate(() => document.getElementById('lexique')?.scrollIntoView({ block: 'start', behavior: 'auto' }));
}

test.describe('Lot K — vrai Safari 390 × 664', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== REEL, 'mesure sur le profil iphone-13-safari-reel uniquement');
  });

  test('a — Parler au repos : au moins 3 rangées complètes', async ({ page }) => {
    await openTalk(page);
    const measure = await page.evaluate(rowsInGrid);
    console.log('K0 a — Parler au repos :', JSON.stringify(measure));
    expect(measure.fullRows, `rangées complètes : ${JSON.stringify(measure.rows)}`).toBeGreaterThanOrEqual(3);
  });

  test('b — Parler après 1 puis 3 cartes : 3 rangées et phrase lisible', async ({ page }) => {
    await openTalk(page);
    const one = await tapNCards(page, 1);
    let measure = await page.evaluate(rowsInGrid);
    console.log('K0 b — après 1 carte :', JSON.stringify(measure));
    expect(measure.fullRows, `1 carte : ${JSON.stringify(measure.rows)}`).toBeGreaterThanOrEqual(3);
    const stripOne = await page.locator('#strip-cards .label').allTextContents();
    expect(stripOne.join(' ')).toContain(one[0]);

    const three = await tapNCards(page, 3);
    measure = await page.evaluate(rowsInGrid);
    console.log('K0 b — après 3 cartes :', JSON.stringify(measure));
    expect(measure.fullRows, `3 cartes : ${JSON.stringify(measure.rows)}`).toBeGreaterThanOrEqual(3);
    const strip = await page.locator('#strip-cards .label').allTextContents();
    // 11.07 (réponse 52) : la bande écrit la phrase comme elle se dit, le deuxième mot en minuscule.
    for (const word of three) expect(strip.join(' ').toLowerCase()).toContain(word.toLowerCase());
  });

  test('c — chaque carte visible a son image et son libellé, aucune coupée en haut', async ({ page }) => {
    await openTalk(page);
    // Les images se chargent après l'affichage de la première carte : on attend (8 s au plus)
    // au lieu de lire une seule fois. Les règles de cardsLookWhole() ne changent pas.
    let faults = [];
    await expect.poll(async () => {
      faults = await page.evaluate(cardsLookWhole);
      return faults;
    }, { timeout: 8000, intervals: [250, 500, 1000] }).toEqual([]);
    console.log('K0 c — cartes incomplètes :', JSON.stringify(faults));
  });

  test('d — Bulles : 3 bulles visibles dans le cadre (clair, sombre, mouvement réduit)', async ({ page }) => {
    // Lot L (L1.1) : Coin calme n'est plus dans la rangée par défaut. Ce test mesure les
    // bulles : on remet Coin calme parmi les trois raccourcis, comme un parent peut le faire.
    await page.route('**/modules/demarrage.js', async (route) => {
      await page.evaluate(async () => {
        const db = await import('/db.js');
        await db.setSetting('kidShortcuts', ['toilets', 'pause', 'calme']);
      });
      await route.continue();
    });
    for (const variant of ['clair', 'sombre', 'reduit']) {
      if (variant === 'sombre') await page.emulateMedia({ colorScheme: 'dark' });
      if (variant === 'reduit') { await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' }); }
      await page.goto('/');
      await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
      await openCalmBubbles(page);
      const result = await page.evaluate(bubblesInField);
      console.log(`K0 d — bulles (${variant}) :`, JSON.stringify(result));
      const visible = result.bubbles.filter((bubble) => bubble.width > 0 && bubble.height > 0 && bubble.opacity > 0.5 && bubble.inside);
      expect(visible.length, `${variant} : ${JSON.stringify(result.bubbles)}`).toBeGreaterThanOrEqual(3);
      await page.locator('.calm-close').click();
    }
  });

  test('e — Lexique : ni liste de mots ni défilement au chargement', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
    await openLexique(page);
    const words = page.locator('#lexique .lexique-word');
    expect(await words.count(), 'aucune ligne de mot dans le DOM visible').toBe(0);
    const visibleWords = page.locator('#lexique .lexique-word').filter({ visible: true });
    expect(await visibleWords.count()).toBe(0);
    // Lot AL (A06-15) : la case « mots relus », sans effet, est retirée ; « Chercher un mot » est la première décision de l'écran.
    await expect(page.locator('#lexique .lexique-review-card')).toHaveCount(0);
    await expect(page.locator('[data-stat="status-relu-clinique"]')).toHaveCount(1);
    await expect(page.locator('[data-stat="status-relu-langue"]')).toHaveCount(1);
    await expect(page.locator('[data-stat="status-brouillon"]')).toHaveCount(1);
    const search = page.getByRole('button', { name: /Chercher un mot/ }).first();
    await expect(search).toBeVisible();
    // Lot AL (T03) : la limite est le haut de la barre du bas, pas le bas de l'écran : derrière la barre, le bouton ne se voit pas.
    const { bottom, limite } = await search.evaluate((el) => ({
      bottom: el.getBoundingClientRect().bottom, limite: document.getElementById('view').getBoundingClientRect().bottom,
    }));
    console.log('K0 e — bas du bouton Chercher :', bottom, 'sur', limite);
    expect(bottom, '« Chercher un mot » se voit sans défiler, au-dessus de la barre du bas').toBeLessThanOrEqual(limite);
  });

  test('f — Chercher un mot : rien avant une lettre, 50 résultats puis « Voir plus »', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
    await openLexique(page);
    await page.getByRole('button', { name: /Chercher un mot/ }).first().click();
    const input = page.locator('#lexique-search-input');
    await expect(input).toBeVisible();
    await expect(page.locator('#lexique .lexique-word')).toHaveCount(0);
    await expect(page.locator('.lexique-search-count')).toContainText('Tape une lettre ou choisis une catégorie');

    await input.fill('a');
    await expect.poll(() => page.locator('#lexique .lexique-word').count()).toBeGreaterThan(0);
    expect(await page.locator('#lexique .lexique-word').count()).toBeLessThanOrEqual(50);
    const more = page.locator('#lexique-search-more');
    await expect(more).toBeVisible();
    await more.click();
    expect(await page.locator('#lexique .lexique-word').count()).toBeGreaterThan(50);

    const overflow = await page.evaluate(() => [...document.querySelectorAll('#lexique .lexique-word')]
      .filter((row) => {
        const rect = row.getBoundingClientRect();
        return rect.left < -1 || rect.right > window.innerWidth + 1;
      }).map((row) => row.textContent.trim()));
    expect(overflow, 'aucune ligne de mot coupée à 390 px').toEqual([]);

    await page.locator('#lexique-search-input').fill('');
    await expect(page.locator('#lexique .lexique-word')).toHaveCount(0);
    await page.locator('#lexique-search-cat').selectOption({ index: 1 });
    await expect.poll(() => page.locator('#lexique .lexique-word').count()).toBeGreaterThan(0);
  });

  test('g — barre du haut en mode parent : aucune pilule ni texte coupé à 390 px', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
    await unlockParent(page);
    await page.locator('.space-btn').filter({ hasText: 'Progrès' }).click();
    const report = await page.evaluate(() => {
      const width = window.innerWidth;
      const pills = [...document.querySelectorAll('.util-rail > *:not([hidden])')]
        .filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0)
        .map((el) => {
          const rect = el.getBoundingClientRect();
          return {
            text: el.textContent.trim().replace(/\s+/g, ' '),
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            outside: rect.left < -1 || rect.right > width + 1,
          };
        });
      const cutLabels = [...document.querySelectorAll('.util-rail .util-label, .util-rail .pb-title')]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.textContent.trim());
      return { width, pageWidth: document.documentElement.scrollWidth, pills, cutLabels };
    });
    console.log('K0 g — barre parent :', JSON.stringify(report));
    expect(report.pageWidth).toBeLessThanOrEqual(report.width);
    expect(report.pills.filter((pill) => pill.outside)).toEqual([]);
    expect(report.cutLabels).toEqual([]);
  });

  test('h — en bas de Parler : SUGGESTIONS et « Options adultes » entiers (FR et AR)', async ({ page }) => {
    const attendu = { fr: 'SUGGESTIONS', ar: 'اقتراحات' };
    for (const lang of ['fr', 'ar']) {
      await openTalkLang(page, lang);
      const report = await page.evaluate(bottomOfBoard);
      console.log(`KB3 — bas de Parler (${lang}) :`, JSON.stringify(report));

      expect(report.boardScrollWidth, `${lang} : aucun débordement horizontal de la zone`)
        .toBeLessThanOrEqual(report.boardClientWidth + 1);
      expect(report.title?.text, `${lang} : titre « Suggestions » présent`).toBe(attendu[lang]);
      // Cause du « S » coupé : une rangée qui rogne son contenu (overflow-x auto/hidden).
      expect(report.rowOverflowX, `${lang} : la rangée des suggestions ne rogne pas son titre`).toBe('visible');

      const dansLEcran = (item) => item && item.left >= 0 && item.right <= report.width;
      const avecMarge = (item) => item && item.left >= 8 && item.right <= report.width - 8;

      expect(dansLEcran(report.row), `${lang} : rangée Suggestions dans l’écran`).toBe(true);
      expect(avecMarge(report.row), `${lang} : rangée Suggestions avec une marge de 8 px`).toBe(true);
      expect(report.pills.length, `${lang} : au moins une suggestion`).toBeGreaterThan(0);
      expect(report.pills.filter((pill) => !dansLEcran(pill)), `${lang} : toutes les suggestions entières`).toEqual([]);
      expect(report.pills.filter((pill) => !avecMarge(pill)), `${lang} : suggestions avec 8 px de marge`).toEqual([]);

      expect(report.adult, `${lang} : cadre « Options adultes » présent`).not.toBeNull();
      expect(dansLEcran(report.adult), `${lang} : cadre « Options adultes » dans l’écran`).toBe(true);
      expect(avecMarge(report.adult), `${lang} : cadre « Options adultes » avec une marge de 8 px`).toBe(true);
      expect(report.summaryText?.left, `${lang} : texte « Options adultes » à l’intérieur du cadre`)
        .toBeGreaterThanOrEqual(report.adult.left + 4);
      expect(report.summaryText?.right, `${lang} : texte « Options adultes » à l’intérieur du cadre`)
        .toBeLessThanOrEqual(report.adult.right - 4);
      if (lang === 'ar') expect(report.dir, 'arabe : lecture de droite à gauche').toBe('rtl');
    }
  });
});
