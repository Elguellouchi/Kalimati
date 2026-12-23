// Lot L (v10.82) — « clair et calme » : un test par exigence L1-a … L7-c.
// Ces tests ont d'abord été rouges (voir pilotage/journaux-L/avant-e2e.log).
// Ils tournent sur les 4 profils ; iphone-13-safari-reel (390 × 664) reste la référence.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache, estRouge, unlockParent } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

const KEY_REWARDS = 'kalimati-rewards-v1';

async function start(page, path = '/') {
  await page.goto(path);
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
}

async function setSetting(page, key, value) {
  await page.evaluate(async ([k, v]) => {
    const db = await import(new URL('db.js', location.href).href);
    await db.setSetting(k, v);
  }, [key, value]);
}

async function setLang(page, lang) {
  await setSetting(page, 'lang', lang);
  await page.reload();
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
}

async function openSpace(page, id) {
  await page.locator(`#spaces .space-btn[data-space="${id}"]`).click();
}

async function utteranceCount(page) {
  return page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    return (await db.getAllUtteranceLogs()).length;
  });
}

async function seedUtteranceDays(page, days) {
  await page.evaluate(async (nbDays) => {
    const db = await import(new URL('db.js', location.href).href);
    const pad = (n) => String(n).padStart(2, '0');
    const entries = [];
    const today = new Date();
    for (let i = 0; i < nbDays; i += 1) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const ts = d.getTime() + 10 * 3600 * 1000;
      const entry = {
        id: `u-${ts}-a1b2c3d4`,
        ts,
        day,
        wordIds: [`c-base-manger-${i}`],
        source: 'enfant',
        mode: 'carte',
        lang: 'fr',
        page: 'base:test',
        session: null,
      };
      entries.push(entry);
    }
    await db.putUtteranceLogs(entries);
  }, days);
}

function contrast(rgbText, rgbBg) {
  const parse = (value) => value.match(/\d+(?:\.\d+)?/g).slice(0, 3).map(Number);
  const lum = ([r, g, b]) => {
    const chan = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
  };
  const a = lum(parse(rgbText));
  const b = lum(parse(rgbBg));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// ---------- L1 ----------
test('L1-a — trois raccourcis et le cadenas, une ligne sans chevauchement (FR et AR)', async ({ page }) => {
  await start(page);
  for (const lang of ['fr', 'ar']) {
    if (lang === 'ar') await setLang(page, 'ar');
    const rail = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll('.util-rail .kid-shortcut')].filter((b) => b.offsetParent !== null);
      return buttons.map((b) => {
        const r = b.getBoundingClientRect();
        return { id: b.id, left: r.left, right: r.right, top: r.top, bottom: r.bottom, h: r.height, clipped: b.scrollWidth > b.clientWidth + 1 };
      });
    });
    expect(rail.length, `${lang} : 3 raccourcis`).toBe(3);
    for (const b of rail) {
      expect(b.h).toBeGreaterThanOrEqual(56);
      expect(b.clipped, `${lang} : ${b.id} texte coupé`).toBe(false);
    }
    const sorted = [...rail].sort((a, b) => a.left - b.left);
    for (let i = 1; i < sorted.length; i += 1) expect(sorted[i].left).toBeGreaterThanOrEqual(sorted[i - 1].right - 1);
    await expect(page.locator('#lock')).toBeVisible();
  }
});

test('L1-b — le compteur 0/4 est caché pour l’enfant, visible pour le parent', async ({ page }) => {
  await start(page);
  await expect(page.locator('#toilet-count')).toBeHidden();
  await unlockParent(page);
  await expect(page.locator('#toilet-count')).toBeVisible();
});

test('L1-c — le choix des raccourcis est réglable et gardé après rechargement', async ({ page }) => {
  await start(page);
  await setSetting(page, 'kidShortcuts', ['aide', 'calme', 'boire']);
  await page.reload();
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  const labels = await page.$$eval('.util-rail .kid-shortcut .util-label', (els) => els.map((e) => e.textContent.trim()));
  expect(labels.length).toBe(3);
  expect(labels.sort()).toEqual(['Aide', 'Boire', 'Calme']); // les trois choisis, pas seulement « Aide »
  await unlockParent(page);
  await openSpace(page, 'progress');
  await expect(page.locator('.kid-shortcut-select')).toHaveCount(3);
});

test('L1-d — toucher Pause ouvre une carte plein écran et note la demande', async ({ page }) => {
  await start(page);
  const before = await utteranceCount(page);
  await page.locator('.util-rail .kid-shortcut[data-kind="pause"]').click();
  const card = page.locator('.kid-request');
  await expect(card).toBeVisible();
  const box = await card.boundingBox();
  const viewport = page.viewportSize();
  expect(box.width).toBeGreaterThanOrEqual(viewport.width * 0.95);
  expect(box.height).toBeGreaterThanOrEqual(viewport.height * 0.95);
  await expect(card.locator('.kid-request-word')).toContainText(/pause/i);
  await expect.poll(() => utteranceCount(page)).toBeGreaterThan(before);
});

test('L1-e — Fermer ramène à l’écran d’avant sans perdre la phrase', async ({ page }) => {
  await start(page);
  await page.locator('.home-grid .tile-talk').click();
  await expect(page.locator('main .grid button.card').first()).toBeVisible();
  await page.locator('main .grid button.card').first().click();
  await expect(page.locator('#strip-cards button.card')).toHaveCount(1);
  await page.locator('.util-rail .kid-shortcut[data-kind="pause"]').click();
  await page.locator('.kid-request .kid-request-close').click();
  await expect(page.locator('.kid-request')).toHaveCount(0);
  await expect(page.locator('#strip-cards button.card')).toHaveCount(1);
});

test('L1-f — carte Pause en arabe (RTL) et en Doux sombre, contraste ≥ 4,5:1', async ({ page }) => {
  await start(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await setLang(page, 'ar');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'doux');
  await page.locator('.util-rail .kid-shortcut[data-kind="pause"]').click(); // le titre dit « Pause » ; l'essai ouvrait « Aide »
  const card = page.locator('.kid-request');
  await expect(card).toHaveAttribute('dir', 'rtl');
  const colors = await card.evaluate((el) => {
    const word = el.querySelector('.kid-request-word');
    return { text: getComputedStyle(word).color, bg: getComputedStyle(el).backgroundColor };
  });
  expect(contrast(colors.text, colors.bg)).toBeGreaterThanOrEqual(4.5);
});

test('L1-g — 5 espaces pour l’enfant, 6 avec Progrès pour le parent', async ({ page }) => {
  await start(page);
  const child = await page.$$eval('#spaces .space-btn', (els) => els.map((e) => ({ id: e.dataset.space, h: e.getBoundingClientRect().height })));
  expect(child.length).toBe(5);
  expect(child.some((x) => x.id === 'progress')).toBe(false);
  for (const item of child) expect(item.h).toBeGreaterThanOrEqual(48);
  await unlockParent(page);
  const adult = await page.$$eval('#spaces .space-btn', (els) => els.map((e) => e.dataset.space));
  expect(adult.length).toBe(6);
  expect(adult).toContain('progress');
});

// ---------- L2 ----------
test('L2-a — la zone image a la même surface sur toutes les cartes (moins de 25 % d’écart)', async ({ page }) => {
  await start(page);
  await page.locator('.home-grid .tile-talk').click();
  await expect(page.locator('main .grid button.card').first()).toBeVisible();
  const boxes = await page.$$eval('main .grid button.card', (cards) => cards.filter((c) => c.offsetParent !== null).slice(0, 18).map((c) => {
    const visual = c.querySelector('.visual');
    const rect = visual.getBoundingClientRect();
    return { w: rect.width, h: rect.height, area: rect.width * rect.height };
  }));
  const areas = boxes.map((b) => b.area);
  const min = Math.min(...areas);
  const max = Math.max(...areas);
  expect(max / min).toBeLessThan(1.25);
});

test('L2-b — aucun libellé coupé au milieu d’un mot, ponctuation insécable (FR, DR, AR)', async ({ page }) => {
  await start(page);
  for (const lang of ['fr', 'dr', 'ar']) {
    if (lang !== 'fr') await setLang(page, lang);
    // Lot AL (T01) : en français, Parler n'était pas ouvert. Aucun libellé n'était lu et l'essai passait quand même.
    await page.locator('.home-grid .tile-talk').click();
    await expect(page.locator('main .grid button.card').first()).toBeVisible();
    const labels = await page.$$eval('main .grid button.card .label', (els) => els.map((el) => ({
      text: el.textContent,
      wordBreak: getComputedStyle(el).wordBreak,
      overflowWrap: getComputedStyle(el).overflowWrap,
    })));
    expect(labels.length, `${lang} : libellés lus`).toBeGreaterThan(5);
    for (const item of labels) {
      expect(item.wordBreak, `${lang} : coupure`).not.toBe('break-all');
      expect(item.overflowWrap, `${lang} : coupure`).not.toBe('anywhere');
      for (const m of item.text.matchAll(/([?!:])/g)) {
        expect(item.text[m.index - 1], `${lang} : espace insécable avant ${m[1]}`).toBe('\u00A0');
      }
    }
  }
});

test('L2-c — trois rangées complètes visibles à 390 × 664', async ({ page }) => {
  // Le profil « sans caches » joue le Chrome d'iPhone (appareil D2) mais démarre dans une
  // fenêtre de bureau (1280 × 720) : sur cette largeur, les cartes carrées sont bien plus
  // hautes et trois rangées ne peuvent pas tenir. Le titre du test dit 390 × 664 : on impose
  // donc la taille du téléphone sur tous les profils, sans changer le contrôle.
  await page.setViewportSize({ width: 390, height: 664 });
  await start(page);
  await page.locator('.home-grid .tile-talk').click();
  await expect(page.locator('main .grid button.card').first()).toBeVisible();
  const tops = await page.$$eval('main .grid button.card', (cards) => [...new Set(cards.filter((c) => c.offsetParent !== null).map((c) => Math.round(c.getBoundingClientRect().top)))].sort((a, b) => a - b));
  expect(tops.length).toBeGreaterThanOrEqual(3);
  // Lot AL (T01) : la limite est le bas de la zone qui défile. Avant, le bas de l'écran : une rangée cachée par la barre du bas comptait.
  const { bas, zone } = await page.evaluate((top) => {
    const card = [...document.querySelectorAll('main .grid button.card')].find((c) => Math.round(c.getBoundingClientRect().top) === top);
    return { bas: card.getBoundingClientRect().bottom, zone: Math.min(innerHeight, card.closest('.board-scroll').getBoundingClientRect().bottom) };
  }, tops[2]);
  expect(bas).toBeLessThanOrEqual(zone + 1);
});

test('L2-d — le choix touché reçoit un rond vert coché, les autres s’estompent', async ({ page }) => {
  await start(page);
  // Le jeu mélange les réponses et, sans bonne réponse indiquée, en désigne une au hasard.
  // On fixe donc la bonne réponse (Pomme) : quand l'enfant la touche, elle garde son
  // image nette et l'autre choix s'estompe, comme dans la vraie partie réussie.
  await page.evaluate(async () => {
    const { choiceBoard } = await import(new URL('modules/widgets.js', location.href).href);
    const host = document.createElement('div');
    host.id = 'lot-l-choice';
    document.getElementById('view').replaceChildren(host);
    host.append(choiceBoard({
      choices: [{ emoji: '🍎', label: 'Pomme', correct: true }, { emoji: '🚗', label: 'Voiture' }],
      cols: 2,
      gameId: 'lot-l-check',
      onAnswer: () => {},
    }));
  });
  const choices = page.locator('#lot-l-choice .choice');
  await expect(choices).toHaveCount(2);
  // Les boutons sont mélangés : on les retrouve par leur mot, jamais par leur place.
  const good = page.locator('#lot-l-choice .choice', { hasText: 'Pomme' });
  const other = page.locator('#lot-l-choice .choice', { hasText: 'Voiture' });
  // Lot R (L R-29) : attendre plus de 400 ms après l'affichage du plateau avant de toucher.
  await page.waitForTimeout(450);
  // 11.07 (réponse 39) : la mauvaise image touchée ne reçoit ni ✓, ni bord vert ; seule la bonne les porte.
  await other.click();
  await expect(other.locator('.check-dot')).toHaveCount(0);
  await expect(other).not.toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(400);
  await good.click();
  await expect(good.locator('.check-dot')).toBeVisible();
  await expect(good).toHaveAttribute('aria-pressed', 'true');
  await expect(other.locator('.check-dot')).toHaveCount(0);
  // Le CSS estompe avec une transition de 0,5 s (règle .choice existante). Une lecture
  // immédiate prenait la valeur avant la fin sur un Chromium rapide (1 au lieu de 0,45
  // constaté sur pixel le 10/12), alors que WebKit, plus lent, passait. On attend la
  // valeur stabilisée : le seuil reste exactement le même (≤ 0,65).
  await expect.poll(
    () => other.evaluate((el) => Number(getComputedStyle(el).opacity)),
  ).toBeLessThanOrEqual(0.65);
});

// ---------- L3 ----------
test('L3-a — chaque étape de Ma journée a une case « Fini » ≥ 56 px', async ({ page }) => {
  await start(page);
  await openSpace(page, 'routines');
  const checks = page.locator('.sched-check:not(.locked)');
  await expect(checks.first()).toBeVisible();
  const sizes = await checks.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }));
  expect(sizes.length).toBeGreaterThan(0);
  for (const size of sizes) expect(size).toBeGreaterThanOrEqual(56);
});

test('L3-b — cocher l’étape 1 met l’étape 2 en « Maintenant » et met à jour l’Accueil', async ({ page }) => {
  await start(page);
  await openSpace(page, 'routines');
  const rows = page.locator('.sched-row');
  await expect(rows.first()).toBeVisible();
  const secondLabel = (await rows.nth(1).locator('.sched-step .sched-label').textContent()).trim();
  expect(secondLabel).not.toBe('');
  await rows.first().locator('.sched-check').click();
  await expect(rows.first()).toHaveClass(/done/);
  await expect(rows.nth(1).locator('.now-pill')).toHaveText(/MAINTENANT/i);
  await openSpace(page, 'home');
  await expect(page.locator('.home-now')).toBeVisible();
  // Lot AL (T01) : sans nom trouvé, l'accueil n'était pas vérifié. Le nom entier est maintenant exigé, après « Maintenant ».
  await expect(page.locator('.home-now strong')).toHaveText(new RegExp(`^Maintenant.*${secondLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
});

test('L3-c — la coche survit au rechargement le même jour et disparaît le lendemain', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-08T09:00:00'));
  await start(page);
  await openSpace(page, 'routines');
  const first = page.locator('.sched-row').first();
  await first.locator('.sched-check').click();
  await expect(first).toHaveClass(/done/);
  await page.reload();
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await openSpace(page, 'routines');
  await expect(page.locator('.sched-row').first()).toHaveClass(/done/);
  await page.clock.setFixedTime(new Date('2026-12-09T09:00:00'));
  await page.reload();
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await openSpace(page, 'routines');
  await expect(page.locator('.sched-row').first()).not.toHaveClass(/done/);
});

test('L3-d — le ciel suit l’heure du téléphone (matin, soir, nuit)', async ({ page }) => {
  // L'heure est posée dans le fuseau du navigateur (le serveur de test peut être dans un autre fuseau).
  await page.goto('/');
  const offset = await page.evaluate(() => new Date(2026, 11, 8, 12, 0, 0).getTimezoneOffset());
  for (const [time, expected] of [['08:30', 'matin'], ['20:30', 'soir'], ['23:00', 'nuit']]) {
    const [hour, minute] = time.split(':').map(Number);
    await page.clock.setFixedTime(new Date(Date.UTC(2026, 11, 8, hour, minute) + offset * 60000));
    await page.reload();
    await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
    const sky = page.locator('.sky-banner');
    await expect(sky).toBeVisible();
    await expect(sky).toHaveAttribute('data-moment', expected);
  }
});

test('L3-e — le jardin grandit une fois par jour, jamais ne recule', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-08T09:00:00'));
  await start(page);
  await openSpace(page, 'routines');
  await expect(page.locator('.sched-check:not(.locked)').first()).toBeVisible();
  const tickAll = async () => {
    const total = await page.locator('.sched-row').count();
    let done = await page.locator('.sched-row.done').count();
    // Une coche à la fois : chaque clic écrit dans la base et redessine la liste.
    while (done < total) {
      const next = page.locator('.sched-row:not(.done) .sched-check:not(.locked)').first();
      if ((await next.count()) === 0) break;
      await next.click();
      await expect(page.locator('.sched-row.done')).toHaveCount(done + 1);
      done += 1;
    }
    await expect(page.locator('.sched-row.done')).toHaveCount(total);
  };
  await tickAll();
  const stageOf = () => page.evaluate(async (key) => {
    const { perChildKey } = await import(new URL('modules/child-profiles.js', location.href).href);
    const raw = globalThis.KalimatiStorage.getItem(perChildKey(key));
    if (!raw) return -1;
    return Number(JSON.parse(raw).garden?.stage ?? 0);
  }, KEY_REWARDS);
  const first = await stageOf();
  expect(first).toBeGreaterThanOrEqual(1);
  // Une deuxième journée complète le même jour ne change rien.
  let remaining = await page.locator('.sched-row.done').count();
  while (remaining > 0) {
    await page.locator('.sched-row.done .sched-check').first().click();
    await expect(page.locator('.sched-row.done')).toHaveCount(remaining - 1);
    remaining -= 1;
  }
  expect(await stageOf(), 'décocher ne fait pas reculer le jardin').toBe(first);
  await tickAll();
  expect(await stageOf(), 'même jour : rien de plus').toBe(first);
  // Lot AL (T01) : le lendemain, une nouvelle journée finie le fait grandir. Sans cette étape, un jardin bloqué à 1 passait.
  await page.clock.setFixedTime(new Date('2026-12-09T09:00:00'));
  await page.reload();
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await openSpace(page, 'routines');
  await expect(page.locator('.sched-check:not(.locked)').first()).toBeVisible();
  await tickAll();
  expect(await stageOf(), 'le lendemain : une étape de plus').toBe(first + 1);
});

// ---------- L4 ----------
test('L4-a — cinq grands ronds « Je me sens » ≥ 120 px, sans chevauchement', async ({ page }) => {
  await start(page);
  await openSpace(page, 'emotions');
  const circles = page.locator('.feel-circle');
  await expect(circles).toHaveCount(5);
  const boxes = await circles.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }));
  for (const b of boxes) { expect(b.w).toBeGreaterThanOrEqual(120); expect(b.h).toBeGreaterThanOrEqual(120); }
  for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) {
    const a = boxes[i]; const b = boxes[j];
    const overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    expect(overlap).toBe(false);
  }
});

test('L4-b — aucun rond rouge et contraste du mot ≥ 4,5:1 (clair et sombre)', async ({ page }) => {
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/');
    await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
    await openSpace(page, 'emotions');
    await expect(page.locator('.feel-circle')).toHaveCount(5); // sans ronds à l'écran, la boucle ne vérifiait rien
    const data = await page.$$eval('.feel-circle', (els) => els.map((el) => ({
      bg: getComputedStyle(el).backgroundColor,
      color: getComputedStyle(el.querySelector('.feel-label')).color,
    })));
    for (const item of data) {
      expect(estRouge(item.bg), `rond rouge ${item.bg} (${scheme})`).toBe(false);
      expect(contrast(item.color, item.bg)).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test('L4-c — toucher « Triste » dit la phrase et note l’émotion dans le journal', async ({ page }) => {
  await start(page);
  const before = await utteranceCount(page);
  await openSpace(page, 'emotions');
  await page.locator('.feel-circle[data-feeling="triste"]').click();
  await expect(page.locator('.feel-circle[data-feeling="triste"] .check-dot')).toBeVisible();
  await expect(page.locator('.feel-said')).toHaveText('Je suis triste');
  await expect.poll(() => utteranceCount(page)).toBeGreaterThan(before);
});

test('L4-d — « Beaucoup » dit la phrase avec « très »', async ({ page }) => {
  await start(page);
  await openSpace(page, 'emotions');
  await page.locator('.feel-circle[data-feeling="triste"]').click();
  await page.locator('.feel-intensity[data-intensity="beaucoup"]').click();
  await expect(page.locator('.feel-said')).toContainText(/très/i);
});

test('L4-e — la fiche « Sur moi » se remplit en mode parent et s’affiche pour l’enfant', async ({ page }) => {
  await start(page);
  await unlockParent(page);
  await openSpace(page, 'progress');
  await page.getByRole('button', { name: /Sur moi/ }).first().click();
  await page.locator('[data-about="aime"]').fill('les bulles');
  await page.locator('[data-about="calme"]').fill('un câlin');
  await page.locator('[data-about="appeler"]').fill('Maman');
  await page.locator('.about-me-editor').getByRole('button', { name: 'Enregistrer', exact: true }).click();
  // La fiche se ferme seulement quand l'écriture locale est finie : on l'attend avant de recharger.
  await expect(page.locator('.about-me-editor')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await openSpace(page, 'emotions');
  await page.locator('.about-me-open').click();
  await expect(page.locator('.about-me-sheet')).toContainText('les bulles');
  await expect(page.locator('.about-me-sheet')).toContainText('un câlin');
});

// ---------- L5 ----------
test('L5-a — « Pluie » démarre un vrai son local, fermer l’arrête', async ({ page }) => {
  await start(page);
  // Lot L (L1.1) : dans la rangée de l'enfant, #calm n'apparaît que s'il fait partie des trois
  // raccourcis choisis. Sinon on ouvre le Coin calme par la grande carte Pause, comme l'enfant.
  if (await page.locator('#calm').isVisible()) {
    await page.locator('#calm').click();
  } else {
    await page.locator('#kid-pause').click();
    await expect(page.locator('.kid-request')).toBeVisible();
    await page.locator('.kid-request-calm').click();
    await expect(page.locator('.kid-request')).toHaveCount(0);
  }
  await expect(page.locator('.calm-close')).toBeVisible();
  // Le WebKit de Playwright n'expose pas Web Audio (contrairement au vrai Safari iPhone) :
  // on vérifie alors le repli voulu par le cahier — la rangée disparaît, le coin calme reste
  // utilisable. Sur un navigateur qui sait jouer du son, on vérifie le vrai départ et le vrai arrêt.
  const supported = await page.evaluate(() => Boolean(window.AudioContext || window.webkitAudioContext));
  if (!supported) {
    await expect(page.locator('.calm-sounds')).toHaveCount(0);
    await expect(page.locator('.calm-close')).toBeVisible();
    return;
  }
  await page.getByRole('button', { name: /Pluie/ }).click();
  await expect.poll(() => page.evaluate(async () => (await import(new URL('modules/calm-sounds.js', location.href).href)).calmSoundState())).toBe('running');
  await page.locator('.calm-close').click();
  await expect.poll(() => page.evaluate(async () => (await import(new URL('modules/calm-sounds.js', location.href).href)).calmSoundState())).not.toBe('running');
});

test('L5-b — mode « moins de choses » : aucune animation, suggestions masquées', async ({ page }) => {
  await start(page);
  await page.evaluate(async () => {
    const { saveProfile } = await import(new URL('modules/aba.js', location.href).href);
    await saveProfile({ calmMode: true });
  });
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/calm-screen/);
  await page.locator('.home-grid .tile-talk').click();
  await expect(page.locator('main .grid button.card').first()).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await expect(page.locator('#suggest-row')).toBeHidden();
});

// ---------- L6 ----------
test('L6-a/b — un chiffre juste, une comparaison neutre et une courbe qui s’arrête aujourd’hui', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await seedUtteranceDays(page, 14);
  await unlockParent(page);
  await openSpace(page, 'progress');
  await expect(page.locator('.week-card')).toBeVisible();
  const expected = await page.evaluate(() => {
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    monday.setDate(monday.getDate() + ((monday.getDay() === 0 ? -6 : 1 - monday.getDay())));
    let n = 0;
    for (let d = new Date(monday); d <= now; d.setDate(d.getDate() + 1)) n += 1;
    return n;
  });
  await expect(page.locator('.week-number')).toHaveText(String(expected));
  await expect(page.locator('.week-compare')).toContainText(/(de plus|de moins|Comme la semaine)/);
  const points = await page.locator('.week-spark polyline').getAttribute('points');
  // Lot AL (A16-35) : un point par jour déjà arrivé (avant : 7 points, la courbe tombait à zéro pour les jours à venir).
  expect(points.trim().split(/\s+/).length).toBe(Math.max(2, expected));
});

test('L6-c — état vide honnête : 3 jours → message, aucune courbe vide', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await seedUtteranceDays(page, 3);
  await unlockParent(page);
  await openSpace(page, 'progress');
  await expect(page.locator('.week-empty')).toContainText('7 jours');
  await expect(page.locator('.week-empty')).toContainText('3 jours');
  await expect(page.locator('.week-spark')).toHaveCount(0);
});

test('L6-d — les 3 filtres d’objectifs affichent des nombres cohérents', async ({ page }) => {
  await start(page);
  await unlockParent(page);
  await openSpace(page, 'progress');
  await expect(page.locator('.goal-filter')).toHaveCount(3);
  const counts = await page.evaluate(() => {
    const filters = [...document.querySelectorAll('.goal-filter')];
    return {
      all: Number(filters.find((f) => f.dataset.filter === 'all')?.dataset.count),
      ongoing: Number(filters.find((f) => f.dataset.filter === 'progress')?.dataset.count),
      done: Number(filters.find((f) => f.dataset.filter === 'done')?.dataset.count),
      other: Number(document.querySelector('.goal-filters')?.dataset.other),
    };
  });
  // Lot AL (T01) : un nombre absent devenait « NaN », et NaN = NaN passait.
  for (const [nom, n] of Object.entries(counts)) expect(Number.isInteger(n), `${nom} : ${n}`).toBe(true);
  expect(counts.all).toBeGreaterThan(0);
  expect(counts.all).toBe(counts.ongoing + counts.done + counts.other);
});

test('L6-e — premier lancement : un seul bouton principal, visible, promesse exacte', async ({ page }) => {
  await page.goto('/');
  const callout = page.locator('.onboarding-callout');
  await expect(callout).toBeVisible();
  await expect(callout.locator('.btn.primary')).toHaveCount(1);
  const start = callout.locator('.onboarding-start');
  await expect(start).toContainText('Commencer maintenant');
  const box = await start.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(56);
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize().height + 1);
  await expect(callout.locator('.onboarding-privacy')).toContainText('Les photos et la voix de votre enfant restent dans ce téléphone. Sans compte.');
});

// ---------- L7 ----------
test('L7-a — la page Découvrir tient sans défilement horizontal à 390 et 1280', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/decouvrir/');
  await expect(page.locator('.d-hero')).toBeVisible();
  let overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 390, height: 664 });
  await page.reload();
  await expect(page.locator('.d-hero')).toBeVisible();
  overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('L7-b — aucune requête vers un autre domaine sur la page Découvrir', async ({ page, baseURL }) => {
  const external = [];
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith(`${new URL(baseURL).origin}/`) && !url.startsWith('data:') && !url.startsWith('blob:')) external.push(url);
  });
  await page.goto('/decouvrir/');
  await expect(page.locator('.d-hero')).toBeVisible();
  expect(external).toEqual([]);
});

test('L7-c — la page arabe est en RTL et garde les 9 sections', async ({ page }) => {
  await page.goto('/decouvrir/ar/');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('.d-section')).toHaveCount(9);
});
