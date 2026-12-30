// Lot X (v10.93) : outils pour les professionnels, sur la vraie application.
// Carnet du jour à 2 touches, objectifs de période et fiches conseils, cotation détaillée,
// résumé 60 secondes imprimable, envoi d'un plan et plan reçu côté famille.
// Aucun compte, aucun réseau, rien dans le mode enfant.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import {
  openTalkGrid, SANS_CACHES, disableOfflineCache, HOME_TILE_TALK, waitCachedApp, unlockParent, estRouge, texteColle,
} from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

// Accueil en mode adulte : la grille Parler est ouverte (comme les autres parcours adultes),
// le cadenas est tenu, puis on revient sur l'accueil.
async function gotoHomeAdult(page) {
  await openTalkGrid(page);
  await unlockParent(page);
  await page.locator('#spaces [data-space="home"]').click();
  await expect(page.locator('.period-home-card')).toBeVisible();
}

// Démarrage professionnel en trois étapes, depuis un appareil vierge.
async function startPro(page, profile = 'ortho') {
  await page.goto('/');
  await page.locator(`.profile-pro-btn[data-profile="${profile}"]`).click();
  const screen = page.locator('.screen.profile-journey');
  await expect(screen).toHaveAttribute('data-step', '1');
  await page.locator('[data-profile-lang="fr"]').click();
  await expect(screen).toHaveAttribute('data-step', '2');
  await page.locator('#profile-next').click();
  await page.locator('#profile-finish').click({ delay: 3200 }); // Lot AL (A07-03) : garder 3 secondes
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
  await expect(page.locator('.screen.cabinet')).toBeVisible();
}
const startOrtho = (page) => startPro(page, 'ortho');

const todayOf = (page) => page.evaluate(async () => {
  const util = await import(new URL('modules/util.js', location.href).href);
  return util.dayKey();
});

// Semaine ISO AAAA-Wss d'un jour AAAA-MM-JJ (même règle que le résumé).
function weekOf(day) {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const wd = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - wd);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((dt - yearStart) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

async function openQuick(page) {
  await page.locator('.period-home-card .carnet-quick-btn').click();
  await expect(page.locator('.carnet-overlay .carnet-chooser')).toBeVisible();
}

async function saveQuickTag(page, tag, { note = null } = {}) {
  await openQuick(page);
  await page.locator(`.carnet-tag[data-tag="${tag}"]`).click();
  await expect(page.locator('.carnet-saved-line')).toBeVisible();
  if (note) {
    await page.locator('.carnet-note-input').fill(note);
    await page.locator('.carnet-save-note').click();
    await expect(page.locator('.carnet-overlay')).toHaveCount(0);
  } else {
    await page.locator('.carnet-skip').click();
    await expect(page.locator('.carnet-overlay')).toHaveCount(0);
  }
}

async function saveQuickMark(page, mark) {
  await openQuick(page);
  await page.locator(`.carnet-mark[data-tag="${mark}"]`).click();
  await expect(page.locator('.carnet-date')).toBeVisible();
  await page.locator('.carnet-confirm').click();
  await expect(page.locator('.carnet-saved-line')).toBeVisible();
  await page.locator('.carnet-skip').click();
  await expect(page.locator('.carnet-overlay')).toHaveCount(0);
}


// Ajoute l'objectif D.1 pour la période depuis Progrès, puis revient sur l'accueil.
async function addFocusD1ViaProgress(page) {
  await page.locator('#spaces [data-space="progress"]').click();
  await expect(page.locator('.screen.progress-screen')).toBeVisible();
  await expect(page.locator('.period-goals-box .period-open')).toBeVisible({ timeout: 10_000 });
  await page.locator('.period-goals-box .period-open').click();
  await expect(page.locator('.period-panel')).toBeVisible();
  await page.locator('.period-goal-select').selectOption('D.1');
  await page.locator('.period-freq-select').selectOption('1_jour');
  await page.locator('.period-place-select').selectOption('maison');
  await page.locator('.period-add').click();
  await expect(page.locator('.period-row[data-goal="D.1"]')).toBeVisible();
  await page.locator('.period-panel .lotx-close').click();
  await expect(page.locator('.period-panel')).toHaveCount(0);
  await page.locator('#spaces [data-space="home"]').click();
  await expect(page.locator('.period-home-line[data-goal="D.1"]')).toBeVisible();
}

test('L X-e2e a — mode enfant : aucun élément du Lot X sur l’accueil', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await expect(page.locator('.period-home-card')).toHaveCount(0);
  await expect(page.locator('.carnet-overlay')).toHaveCount(0);
  await expect(page.locator('[data-lotx]:visible')).toHaveCount(0);
});

test('L X-e2e b — carnet à 2 touches : tags, mot facultatif, ABC proposé, qui change en un toucher', async ({ page }) => {
  await gotoHomeAdult(page);
  const homeCard = page.locator('.period-home-card');
  await expect(homeCard.locator('.carnet-quick-btn')).toContainText('＋ Noter');
  await expect(homeCard.locator('.period-home-open')).toHaveCount(0);
  await expect(homeCard.locator('.period-home-tips')).toHaveCount(0);

  await openQuick(page);
  await expect(page.locator('.carnet-tag')).toHaveCount(8);
  await expect(page.locator('.carnet-mark')).toHaveCount(5);
  expect(await page.locator('.carnet-tag').allTextContents()).toEqual([
    'Bien dormi', 'Nuit difficile', 'Moment difficile', 'Nouveau mot', 'Bel échange', 'École', 'Repas', 'Santé',
  ]);
  expect(await page.locator('.carnet-mark').allTextContents()).toEqual([
    'Changement santé (médicament, rythme)',
    'Changement école (rentrée, nouvelle AVS)',
    'Changement maison (déménagement, naissance, voyage)',
    'Vacances',
    'Autre changement',
  ]);

  // Changement de « qui » en un toucher, puis tag et mot facultatif.
  await page.locator('.carnet-who-btn[data-who="teacher"]').click();
  await expect(page.locator('.carnet-who-btn[data-who="teacher"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.carnet-tag[data-tag="sommeil_dur"]').click();
  await expect(page.locator('.carnet-saved-line')).toContainText('Noté.');
  await expect(page.locator('.carnet-saved-line')).toContainText('Nuit difficile');
  await expect(page.locator('.carnet-saved')).toContainText('Ajouter un mot ?');
  await expect(page.locator('.carnet-note-input')).toHaveAttribute('maxlength', '140');
  await page.locator('.carnet-note-input').fill('Bien dormi après le bain');
  await page.locator('.carnet-save-note').click();
  await expect(page.locator('.carnet-overlay')).toHaveCount(0);

  await expect.poll(() => page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    const list = await db.getSetting('carnetJour');
    return Array.isArray(list) ? list : [];
  })).toHaveLength(1);
  const saved = await page.evaluate(async () => (await (await import(new URL('db.js', location.href).href)).getSetting('carnetJour')));
  expect(saved[0]).toMatchObject({ tag: 'sommeil_dur', who: 'teacher', note: 'Bien dormi après le bain' });

  // « Moment difficile » propose l'ABC complet, jamais obligatoire.
  await openQuick(page);
  await page.locator('.carnet-tag[data-tag="moment_difficile"]').click();
  await expect(page.locator('.carnet-saved-line')).toContainText('Moment difficile');
  await expect(page.locator('.carnet-abc-link')).toContainText('Remplir l’ABC complet');
  await page.locator('.carnet-skip').click();
  await expect(page.locator('.carnet-overlay')).toHaveCount(0);
});

test('L X-e2e c — repère daté, écran carnet 14 jours, filtre, modification, suppression douce et CSV', async ({ page }) => {
  await gotoHomeAdult(page);
  const today = await todayOf(page);

  await openQuick(page);
  await page.locator('.carnet-mark[data-tag="repere_ecole"]').click();
  await expect(page.locator('.carnet-date')).toHaveValue(today);
  await expect(page.locator('.carnet-date')).toHaveAttribute('max', today);
  await page.locator('.carnet-confirm').click();
  await expect(page.locator('.carnet-saved-line')).toContainText('Changement école (rentrée, nouvelle AVS)');
  await page.locator('.carnet-skip').click();
  await expect(page.locator('.carnet-overlay')).toHaveCount(0);

  await saveQuickTag(page, 'repas');

  // Le hub parent ouvre le carnet du jour.
  await page.locator('#pb-toggle').click();
  await expect(page.locator('#parent-bar')).toHaveClass(/open/);
  await page.locator('.hub-carnet-open').click();
  await expect(page.locator('.carnet-screen')).toBeVisible();
  await expect(page.locator('.carnet-entry')).toHaveCount(2);
  await expect(page.locator('.carnet-day')).toHaveCount(1);
  await expect(page.locator('.carnet-day')).toHaveAttribute('data-day', today);

  // Filtre par tag.
  await page.locator('.carnet-filter').selectOption('repere_ecole');
  await expect(page.locator('.carnet-entry')).toHaveCount(1);
  await expect(page.locator('.carnet-entry[data-tag="repere_ecole"]')).toContainText('Changement école (rentrée, nouvelle AVS)');
  await page.locator('.carnet-filter').selectOption('all');
  await expect(page.locator('.carnet-entry')).toHaveCount(2);

  // Modifier le mot du repas.
  await page.locator('.carnet-entry[data-tag="repas"] .carnet-edit').click();
  await page.locator('.carnet-edit-input').fill('gâteau au chocolat');
  await page.locator('.carnet-save-edit').click();
  await expect(page.locator('.carnet-entry[data-tag="repas"] .carnet-entry-note')).toContainText('gâteau au chocolat');

  // Export CSV par défaut : sans les notes ; la case décochée est le réglage de départ.
  await expect(page.locator('.carnet-include-notes')).not.toBeChecked();
  const firstPending = page.waitForEvent('download');
  await page.locator('.carnet-export').click();
  const first = await firstPending;
  expect(first.suggestedFilename()).toMatch(/^kalimati-carnet-\d{4}-\d{2}-\d{2}\.csv$/);
  const withoutNotes = readFileSync(await first.path(), 'utf8');
  expect(withoutNotes).toContain('Repas');
  expect(withoutNotes).not.toContain('gâteau au chocolat');
  expect(withoutNotes.split('\n')[0].split(';')).toHaveLength(4);

  // Avec la case « Inclure les notes », le mot libre est exporté.
  await page.locator('.carnet-include-notes').check();
  const secondPending = page.waitForEvent('download');
  await page.locator('.carnet-export').click();
  const second = await secondPending;
  const withNotes = readFileSync(await second.path(), 'utf8');
  expect(withNotes).toContain('gâteau au chocolat');
  expect(withNotes.split('\n')[0].split(';')).toHaveLength(5);

  // Suppression douce : l'élément quitte l'écran, la base garde une trace supprimée.
  await page.locator('.carnet-entry[data-tag="repas"] .carnet-delete').click();
  await expect(page.locator('.carnet-entry[data-tag="repas"]')).toHaveCount(0);
  await expect(page.locator('.carnet-entry')).toHaveCount(1);
  await expect.poll(() => page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    const list = await db.getSetting('carnetJour');
    return (Array.isArray(list) ? list : []).some((item) => item.deleted === true);
  })).toBe(true);

  await page.locator('.carnet-screen .carnet-close').click();
  await expect(page.locator('.carnet-overlay')).toHaveCount(0);
});

test('L X-e2e d — objectifs de période, fiches conseils épinglées au maximum de 3, retrait et annulation', async ({ page }) => {
  await gotoHomeAdult(page);
  await page.locator('#spaces [data-space="progress"]').click();
  await expect(page.locator('.screen.progress-screen')).toBeVisible();
  await expect(page.locator('.period-goals-box .period-open')).toBeVisible({ timeout: 10_000 });
  await page.locator('.period-goals-box .period-open').click();
  await expect(page.locator('.period-panel')).toBeVisible();

  await page.locator('.period-goal-select').selectOption('D.1');
  await page.locator('.period-freq-select').selectOption('1_jour');
  await page.locator('.period-place-select').selectOption('maison');
  await page.locator('.period-add').click();
  await expect(page.locator('.period-row[data-goal="D.1"]')).toBeVisible();
  await expect(page.locator('.period-row[data-goal="D.1"] .period-marker')).toContainText('Cette période');
  await page.locator('.period-panel .lotx-close').click();
  await expect(page.locator('.period-panel')).toHaveCount(0);

  // Accueil adulte : la carte « Pour cette période » montre l'objectif et les fiches.
  await page.locator('#spaces [data-space="home"]').click();
  await expect(page.locator('.period-home-line[data-goal="D.1"]')).toBeVisible();
  await expect(page.locator('.period-home-open')).toBeVisible();
  await expect(page.locator('.period-home-tips')).toBeVisible();
  await page.locator('.period-home-tips').click();
  await expect(page.locator('.tips-panel')).toBeVisible();
  await expect(page.locator('.tips-panel .tip-card')).toHaveCount(8);

  for (const tip of ['montrer', 'attendre', 'feliciter']) {
    await page.locator(`.tips-panel .tip-pin[data-pin="${tip}"]`).click();
    await expect(page.locator(`.tips-panel .tip-pin[data-pin="${tip}"]`)).toHaveAttribute('aria-pressed', 'true');
  }
  await page.locator('.tips-panel .tip-pin[data-pin="prevenir"]').click();
  await expect(page.locator('.tips-panel [role="status"]')).toContainText('3 fiches épinglées au plus.');
  await expect(page.locator('.tips-panel .tip-pin[data-pin="prevenir"]')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('.tips-panel .lotx-close').click();
  await expect(page.locator('.tips-panel')).toHaveCount(0);

  await expect(page.locator('.period-home-tip')).toHaveCount(3);
  await page.locator('.period-home-tip').first().click();
  await expect(page.locator('.tip-panel .tip-card')).toBeVisible();
  await expect(page.locator('.tip-panel .tip-points li').first()).toBeVisible();
  await page.locator('.tip-panel .lotx-close').click();
  await expect(page.locator('.tip-panel')).toHaveCount(0);

  // Retrait d'un objectif avec annulation possible pendant 5 secondes.
  await page.locator('.period-home-open').click();
  await expect(page.locator('.period-row[data-goal="D.1"]')).toBeVisible();
  await page.locator('.period-row[data-goal="D.1"] .period-remove').click();
  await expect(page.locator('.period-row[data-goal="D.1"]')).toHaveCount(0);
  await expect(page.locator('.period-undo-btn')).toBeVisible();
  await page.locator('.period-undo-btn').click();
  await expect(page.locator('.period-row[data-goal="D.1"]')).toBeVisible();
  await page.locator('.period-row[data-goal="D.1"] .period-remove').click();
  await expect(page.locator('.period-row[data-goal="D.1"]')).toHaveCount(0);
  await expect(page.locator('.period-empty')).toBeVisible();
  await expect(page.locator('.period-undo-btn')).toBeVisible();
  await expect(page.locator('.period-undo-btn')).toHaveCount(0, { timeout: 8000 });
  await page.locator('.period-panel .lotx-close').click();
  await expect(page.locator('.period-panel')).toHaveCount(0);
});

test('L X-e2e e — graphiques : repère du carnet et barres d’aide hebdomadaires, sans rouge', async ({ page }) => {
  await gotoHomeAdult(page);
  const today = await todayOf(page);

  // Trois essais du jour : sans eux, aucune barre n'est dessinée et « sans rouge » ne se vérifie pas.
  await page.evaluate(async () => {
    const aba = await import(new URL('modules/aba.js', location.href).href);
    await aba.recordTrial('D.1', 'plus', { skipOutcome: true });
    await aba.recordTrial('D.1', 'prompt', { prompt: 'verbal', skipOutcome: true });
    await aba.recordTrial('D.1', 'prompt', { prompt: 'physique', skipOutcome: true });
  });

  // Objectif de période et repère daté, ajoutés par l'interface.
  await addFocusD1ViaProgress(page);
  await saveQuickMark(page, 'repere_ecole');

  await page.locator('#spaces [data-space="progress"]').click();
  await expect(page.locator('.screen.progress-screen')).toBeVisible();
  await expect(page.locator('.period-goal-row[data-goal="D.1"]')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator(`.goal-carnet-mark[data-mark-day="${today}"]`)).toHaveCount(1, { timeout: 10_000 });
  const mark = page.locator(`.goal-carnet-mark[data-mark-day="${today}"]`).first();
  await expect(mark.locator('title')).toContainText('Changement école (rentrée, nouvelle AVS)');
  await expect(page.locator('.goal-help-weekly .goal-help-bars')).toHaveCount(1);
  await expect(page.locator('.goal-help-weekly .goal-help-bars rect')).toHaveCount(3);
  await expect(page.locator('.goal-help-legend .goal-help-key')).toHaveCount(6);
  // Aucune barre, pastille ni repère rouge, sur la couleur vraiment affichée.
  const couleurs = await page.locator('.goal-help-bars rect, .goal-help-swatch, .goal-carnet-mark rect, .goal-carnet-mark line').evaluateAll((els) => els.map((el) => {
    const style = getComputedStyle(el);
    if (el.classList.contains('goal-help-swatch')) return style.backgroundColor;
    return el.tagName === 'line' ? style.stroke : style.fill;
  }));
  expect(couleurs.length).toBeGreaterThanOrEqual(11); // 3 barres, 6 pastilles, 1 repère (carré et trait)
  expect(couleurs.filter(estRouge)).toEqual([]);
  await expect(page.locator('.goal-help-encourage')).toContainText('progrès');
  // Attendre le dessin après lecture des réglages.
  await expect(page.locator('.goal-report, .screen.progress-screen')).toContainText('Cette période');
});

test('L X-e2e f — résumé 60 secondes : 3 mini-graphiques, repères, prénom masqué par défaut, impression et repli', async ({ page }) => {
  const external = [];
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1') && !/^(data|blob|about):/.test(url)) external.push(url);
  });
  await startOrtho(page);
  await page.evaluate(async () => {
    const { saveProfile } = await import(new URL('modules/aba.js', location.href).href);
    await saveProfile({ name: 'Nour' });
  });

  await gotoHomeAdult(page);
  await expect(page.locator('.profile-home[data-profile="ortho"]')).toBeVisible();
  await expect(page.locator('.profile-home-door[data-dest="resume"]')).toBeEnabled();

  await saveQuickTag(page, 'sommeil_dur');
  await saveQuickMark(page, 'repere_ecole');
  await addFocusD1ViaProgress(page);

  await page.locator('.profile-home-door[data-dest="resume"]').click();
  await expect(page.locator('.brief-view[data-lotx="brief-view"]')).toBeVisible();
  const sheet = page.locator('.brief-view .brief-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('.brief-mini')).toHaveCount(3);
  await expect(sheet.locator('.brief-mark').first()).toBeAttached();
  await expect(sheet.locator('.brief-mark').first().locator('title')).toContainText('Changement école (rentrée, nouvelle AVS)');
  await expect(sheet.locator('.brief-tags [data-tag="sommeil_dur"]')).toContainText('1');
  await expect(sheet.locator('.brief-focus [data-goal="D.1"]')).toBeVisible();
  await expect(sheet.locator('.brief-footer')).toHaveText('Résumé fait sur l’appareil avec Kalimati. Rien n’a été envoyé sur internet.');

  // Sans la case, le prénom n'apparaît pas : seul le code KALI est écrit.
  const nameBox = page.locator('.brief-show-name-check');
  await expect(nameBox).not.toBeChecked();
  await expect(sheet.locator('.brief-sheet-head')).toContainText('KALI-');
  await expect(sheet.locator('.brief-sheet-head')).not.toContainText('Nour');
  await nameBox.check();
  await expect(page.locator('.brief-view .brief-sheet .brief-sheet-head')).toContainText('Nour');

  // Impression : appelle window.print, remplit la zone d'impression, puis nettoie après afterprint.
  await page.evaluate(() => {
    window.__printed = 0;
    window.print = () => { window.__printed += 1; };
  });
  await page.locator('.brief-print').click();
  await expect.poll(() => page.evaluate(() => window.__printed)).toBe(1);
  await expect(page.locator('#print-area .brief-print-sheet')).toHaveCount(1);
  await expect(page.locator('#print-area .brief-print-sheet .brief-footer')).toContainText('Résumé fait sur l’appareil');
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('#print-area .brief-print-sheet')).toHaveCount(0);

  // Si l'impression échoue, un message clair renvoie vers la fiche de suivi.
  await page.evaluate(() => {
    window.print = () => { throw new Error('impression indisponible'); };
  });
  await page.locator('.brief-print').click();
  await expect(page.locator('.brief-status')).toHaveText('L’impression n’est pas disponible ici. Utilisez la fiche de suivi.');
  expect(external).toEqual([]); // sans exception : Supabase, ARASAAC et Wikipédia étaient écartés de ce contrôle
});

test('L X-e2e g — cabinet : importer une fiche avec résumé et envoyer un plan à la famille', async ({ page }) => {
  await startOrtho(page);
  const today = await todayOf(page);
  await expect(page.locator('.screen.cabinet')).toContainText('Aucun dossier pour l’instant');
  await page.getByRole('button', { name: 'Importer une fiche Kalimati', exact: true }).click();
  await expect(page.locator('textarea[aria-label="Texte de la fiche reçue"]')).toBeVisible();

  const followup = {
    kind: 'kalimati-followup',
    v: 1,
    code: 'KALI-7Q4M',
    day: today,
    totals: { trials: 3, scored: 3, plus: 1, prompt: 1, minus: 1, activeDays: 1, lastDay: today },
    autonomy: 33,
    goals: [{ id: 'D.1', status: 'progress', pct: 50, count: 3 }],
    days: [],
    intervenants: [],
    environments: [],
    prompts: { verbal: 1 },
    routines: { logs: 0, autonomous: 0, reminded: 0, days: 0 },
    abc: { total: 0, last30: 0 },
    ortho: { total: 0, last30: 0, mlu: null },
    atec: null,
    brief: {
      v: 1,
      weeks: [{
        week: weekOf(today), activeDays: 5, trials: 10, plus: 7, prompt: 2, minus: 1, difficult: 1,
        prompts: { verbal: 4, gestuel: 2, partiel: 1, physique: 0 },
      }],
      marks: [{ day: today, kind: 'repere_ecole' }],
      tags28: { sommeil_dur: 1 },
      milestones: [],
      watch: [],
      focus: [{ goalId: 'D.1', freq: '1_jour', place: 'maison', since: today }],
      pinned: ['montrer'],
    },
  };
  await page.locator('textarea[aria-label="Texte de la fiche reçue"]').fill(JSON.stringify(followup));
  await page.getByRole('button', { name: 'Importer le texte collé' }).click();
  await expect(page.locator('.cab-tabs')).toBeVisible();
  const card = page.locator('.cab-brief[data-lotx="cab-brief"]');
  await expect(card).toBeVisible();
  await expect(card.locator('.brief-sheet')).toBeVisible();
  await expect(card.locator('.brief-footer')).toContainText('Fiche du'); // Lot AL (A17-34) : jour où la fiche a été faite
  await expect(card.locator('.brief-mark').first()).toBeAttached();
  await expect(card.locator('.brief-tags [data-tag="sommeil_dur"]')).toContainText('1');
  await expect(card.locator('.brief-focus [data-goal="D.1"]')).toBeVisible();
  await expect(card.locator('.brief-sheet-head')).toContainText('KALI-7Q4M');

  const pending = page.waitForEvent('download');
  await page.locator('.cab-plan-send').click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/^plan-KALI-7Q4M-\d{4}-\d{2}-\d{2}-(psy|ortho)\.json$/);
  const plan = JSON.parse(readFileSync(await download.path(), 'utf8'));
  expect(plan.kind).toBe('kalimati-plan');
  expect(plan.focus).toEqual([{ goalId: 'D.1', freq: '1_jour', place: 'maison', since: today }]);
  expect(plan.pinned).toEqual(['montrer']);
  // Lot 1 (1.f) : téléchargé, le plan a un nom à chercher, puis à envoyer. « Plan préparé » reste pour un vrai partage.
  await expect(page.locator('.cab-plan-box .plan-status')).toContainText('plan-KALI-7Q4M-');
  await expect(page.locator('.cab-plan-box .plan-status')).toContainText('Puis envoyez-le.');
});

test('L X-e2e h — famille : recevoir un plan, aperçu, « Non merci » puis « Appliquer »', async ({ page }) => {
  await gotoHomeAdult(page);
  const today = await todayOf(page);
  await page.locator('#pb-toggle').click();
  await expect(page.locator('#parent-bar')).toHaveClass(/open/);
  const box = page.locator('.hub-lotx .plan-import-box');
  await expect(box).toBeVisible();
  await expect(box.locator('.plan-receive-btn')).toContainText('J’ai reçu un plan');

  const plan = {
    kind: 'kalimati-plan',
    v: 1,
    day: today,
    focus: [{ goalId: 'D.1', freq: '1_jour', place: 'maison', since: today }],
    pinned: ['montrer'],
  };
  const buffer = Buffer.from(JSON.stringify(plan), 'utf8');
  await box.locator('.plan-file-input').setInputFiles({ name: `plan-KALI-7Q4M-${today}.json`, mimeType: 'application/json', buffer });
  await expect(box.locator('.plan-preview')).toBeVisible();
  await expect(box.locator('.plan-preview')).toContainText('Montrer avant de demander');
  await expect(box.locator('.plan-preview')).toContainText('Imiter une séquence de 2-3 gestes');

  // « Non merci » : rien n'est écrit.
  await box.locator('.plan-cancel').click();
  await expect(box.locator('.plan-apply')).toHaveCount(0);
  await expect(box.locator('.plan-status')).toHaveText('Plan ignoré. Rien n’a changé.');
  expect(await page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    return (await db.getSetting('focusGoals')) || null;
  })).toBeNull();

  // « Appliquer » : l'accueil adulte affiche l'objectif et la fiche épinglée.
  await box.locator('.plan-file-input').setInputFiles({ name: `plan-KALI-7Q4M-${today}.json`, mimeType: 'application/json', buffer });
  await box.locator('.plan-apply').click();
  await expect(box.locator('.plan-status')).toHaveText('Plan appliqué.');
  await expect.poll(() => page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    const focus = await db.getSetting('focusGoals');
    const pinned = await db.getSetting('pinnedTips');
    return {
      focus: (Array.isArray(focus) ? focus : []).filter((item) => !item.deleted).map((item) => item.goalId),
      pinned: (Array.isArray(pinned) ? pinned : []).filter((item) => !item.deleted).map((item) => item.tipId),
    };
  })).toEqual({ focus: ['D.1'], pinned: ['montrer'] });

  await page.locator('#pb-toggle').click();
  await page.locator('#spaces [data-space="home"]').click();
  await expect(page.locator('.period-home-line[data-goal="D.1"]')).toBeVisible();
  await expect(page.locator('.period-home-tip[data-tip="montrer"]')).toBeVisible();
});

test('L X-e2e i — cotation détaillée : parent en rangée simple puis détaillée, dernier essai avec aide précisé', async ({ page }) => {
  await openTalkGrid(page);
  await unlockParent(page);
  await page.locator('#spaces [data-space="session"]').click();
  await expect(page.locator('.kid-groups')).toBeVisible();
  await page.locator('.kid-groups .kid-tile', { hasText: 'imite' }).click();
  const line = page.locator('.goal-row.kid-goal').filter({ has: page.getByText('D.1', { exact: true }) });
  await expect(line).toHaveCount(1);
  await line.click();
  await expect(page.locator('.rating')).toBeVisible();

  const trials = () => page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    const list = await db.getTrialsOf('D.1');
    return list.sort((a, b) => (a.ts || 0) - (b.ts || 0)).map((t) => ({ result: t.result, prompt: t.prompt }));
  });

  // Parent : rangée simple par défaut (3 boutons), détaillée désactivée.
  await expect(page.locator('.rating-simple-row')).toBeVisible();
  await expect(page.locator('.rating-detail-row')).toHaveCount(0);
  await expect(page.locator('.rating-detail-check')).not.toBeChecked();
  await expect(page.locator('.rating .rate-plus')).toHaveCount(1);
  await expect(page.locator('.rating-detail-toggle')).toContainText('Cotation détaillée');

  // Un essai simple, puis correction « Avec aide » : le type d'aide se précise en un toucher.
  await page.locator('.rating .rate-plus').click();
  await expect.poll(async () => (await trials()).length).toBe(1);
  expect((await trials())[0]).toEqual({ result: 'plus', prompt: null });
  await page.locator('.n1-fix-prompt').click();
  const helpFix = page.locator('.last-help-fix');
  await expect(helpFix).toBeVisible();
  await expect(helpFix.locator('.last-help-type')).toHaveCount(4);
  await helpFix.locator('.last-help-type', { hasText: 'Gestuel' }).click();
  await expect.poll(async () => (await trials())[0]).toEqual({ result: 'prompt', prompt: 'gestuel' });
  await expect(helpFix).toBeHidden();

  // Un toucher sur la rangée détaillée = un essai avec le bon résultat et le bon type d'aide.
  await page.locator('.rating-detail-check').check();
  await expect(page.locator('.rating-detail-row')).toBeVisible();
  await expect(page.locator('.rating-simple-row')).toHaveCount(0);
  await expect(page.locator('.rating .rate-plus')).toHaveCount(1);
  await expect(page.locator('.detail-seul')).toContainText('Seul');
  await expect(page.locator('.detail-help-verbal')).toContainText('Aide verbale');
  await expect(page.locator('.detail-help-gestuel')).toContainText('Aide gestuelle');
  await expect(page.locator('.detail-help-partiel')).toContainText('Aide partielle');
  await expect(page.locator('.detail-help-physique')).toContainText('Aide physique');
  await expect(page.locator('.detail-pas-encore')).toContainText('Pas encore');
  await page.waitForTimeout(400); // Lot AL (A16-22) : deux touchers en moins de 350 ms ne comptent que pour un
  await page.locator('.detail-help-partiel').click();
  await expect.poll(async () => (await trials()).length).toBe(2);
  expect((await trials())[1]).toEqual({ result: 'prompt', prompt: 'partiel' });
  // La correction Lot O reste disponible à côté.
  await expect(page.locator('.n1-fix .n1-fix-plus')).toBeVisible();
  await expect(page.locator('.n1-fix .n1-fix-prompt')).toBeVisible();
  await expect(page.locator('.n1-fix .n1-fix-minus')).toBeVisible();
});

test('L X-e2e j — cotation détaillée activée par défaut pour l’orthophoniste', async ({ page }) => {
  await startOrtho(page);
  await page.locator('#spaces [data-space="session"]').click();
  await expect(page.locator('.kid-groups')).toBeVisible();
  await page.locator('.kid-groups .kid-tile', { hasText: 'imite' }).click();
  const line = page.locator('.goal-row.kid-goal').filter({ has: page.getByText('D.1', { exact: true }) });
  await expect(line).toHaveCount(1);
  await line.click();
  await expect(page.locator('.rating')).toBeVisible();
  await expect(page.locator('.rating-detail-row')).toBeVisible();
  await expect(page.locator('.rating-simple-row')).toHaveCount(0);
  await expect(page.locator('.rating-detail-check')).toBeChecked();
  await page.locator('.detail-help-partiel').click();
  await expect.poll(() => page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    const list = await db.getTrialsOf('D.1');
    const last = list.sort((a, b) => (a.ts || 0) - (b.ts || 0))[list.length - 1];
    return last ? { result: last.result, prompt: last.prompt } : null;
  })).toEqual({ result: 'prompt', prompt: 'partiel' });
});


test('L X-e2e k — profil psy : porte « Résumé pour le rendez-vous » et fiche sans résumé inchangée', async ({ page }) => {
  await startPro(page, 'psy');
  await page.locator('#spaces [data-space="home"]').click();
  const door = page.locator('.profile-home-door[data-dest="resume"]');
  await expect(door).toBeVisible();
  await expect(door).toBeEnabled();
  await door.click();
  const view = page.locator('.brief-view[data-lotx="brief-view"]');
  await expect(view).toBeVisible();
  await expect(view.locator('.brief-sheet-title')).toHaveText('Résumé pour le rendez-vous');
  await page.locator('.brief-overlay .lotx-close').click(); // Lot AL (A17-35) : un seul bouton Fermer
  await expect(view).toHaveCount(0);

  await page.locator('.profile-home-door[data-dest="cabinet"]').click();
  await expect(page.locator('.screen.cabinet')).toBeVisible();
  await page.getByRole('button', { name: 'Importer une fiche Kalimati', exact: true }).click();
  const day = await todayOf(page);
  const oldFollowup = {
    kind: 'kalimati-followup',
    v: 1,
    code: 'KALI-4B7C',
    day,
    totals: { trials: 3, scored: 3, plus: 2, prompt: 1, minus: 0, activeDays: 1, lastDay: day },
    autonomy: 67,
    goals: [{ id: 'D.1', status: 'progress', pct: 67, count: 3 }],
    days: [],
    intervenants: [],
    environments: [],
    prompts: { verbal: 1 },
    routines: { logs: 0, autonomous: 0, reminded: 0, days: 0 },
    abc: { total: 0, last30: 0 },
    ortho: { total: 0, last30: 0, mlu: null },
    atec: null,
  };
  await page.locator('textarea[aria-label="Texte de la fiche reçue"]').fill(JSON.stringify(oldFollowup));
  await page.getByRole('button', { name: 'Importer le texte collé' }).click();
  await expect(page.locator('.cab-tabs')).toBeVisible();
  await expect(page.locator('.cab-brief')).toHaveCount(0);
  await expect(page.locator('.pro-card.cab-summary')).toBeVisible();
});

test('L X-e2e l — les quatre langues : carnet et résumé affichés, sens de lecture correct', async ({ page }) => {
  const rows = [
    { lang: 'fr', script: 'arabe', rtl: false, quick: '＋ Noter', title: 'Que voulez-vous noter ?', tag: 'Nuit difficile', summaryTitle: 'Résumé pour le rendez-vous', summarySub: 'Ce que montrent les 8 dernières semaines, en un coup d’œil.' },
    { lang: 'dr', script: 'latin', rtl: false, quick: '＋ Sajjlou', title: 'Chno bghitou tsajjlou?', tag: 'Lila s3iba', summaryTitle: 'Melkhas l-maw3id', summarySub: 'Chno kaybeyno akhir 8 asabi3, f nadra wa7da.' },
    { lang: 'dr', script: 'arabe', rtl: true, quick: '＋ سجلو', title: 'شنو بغيتو تسجلو؟', tag: 'ليلة صعيبة', summaryTitle: 'ملخص للموعد', summarySub: 'شنو كيبينو آخر 8 أسابيع، فنظرة واحدة.' },
    { lang: 'ar', script: 'arabe', rtl: true, quick: '＋ تسجيل', title: 'ماذا تريدون أن تسجّلوا؟', tag: 'ليلة صعبة', summaryTitle: 'ملخص للموعد', summarySub: 'ما تظهره الأسابيع الثمانية الأخيرة بنظرة واحدة.' },
  ];
  for (const row of rows) {
    await page.goto('/');
    await page.evaluate(async ({ lang, script }) => {
      const db = await import(new URL('db.js', location.href).href);
      await db.setSetting('lang', lang);
      await db.setSetting('darijaScript', script);
    }, { lang: row.lang, script: row.script });
    await page.reload();
    await gotoHomeAdult(page);

    const quick = page.locator('.period-home-card .carnet-quick-btn');
    await expect(quick).toContainText(row.quick);
    await expect(quick).toHaveAttribute('dir', row.rtl ? 'rtl' : 'ltr');
    await quick.click();
    const overlay = page.locator('.carnet-overlay');
    await expect(overlay).toHaveAttribute('dir', row.rtl ? 'rtl' : 'ltr');
    await expect(overlay.locator('.carnet-chooser h3')).toHaveText(row.title);
    await expect(overlay.locator('.carnet-tag[data-tag="sommeil_dur"]')).toHaveText(row.tag);
    await overlay.locator('.carnet-close').click();
    await expect(overlay).toHaveCount(0);

    await page.locator('#spaces [data-space="progress"]').click();
    await expect(page.locator('.screen.progress-screen')).toBeVisible();
    const card = page.locator('.brief-card[data-lotx="brief-progress"]');
    await expect(card.locator('.brief-sheet')).toBeVisible({ timeout: 10_000 });
    await expect(card.locator('.brief-sheet')).toHaveAttribute('dir', row.rtl ? 'rtl' : 'ltr');
    await expect(card.locator('.brief-sheet-title')).toHaveText(texteColle(row.summaryTitle));
    await expect(card.locator(':scope > p.note')).toHaveText(row.summarySub);
  }
});

test('L X-e2e m — hors ligne : carnet et résumé 60 secondes fonctionnent sans réseau', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'pixel-5-chromium',
    'scénario hors ligne : Chromium seulement (décision D-2)');
  await openTalkGrid(page);
  await waitCachedApp(page);
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 20_000 });
    await unlockParent(page);
    await page.locator('#spaces [data-space="home"]').click();
    await expect(page.locator('.period-home-card')).toBeVisible();
    await saveQuickTag(page, 'sommeil_dur');
    await page.locator('#spaces [data-space="progress"]').click();
    await expect(page.locator('.screen.progress-screen')).toBeVisible();
    const card = page.locator('.brief-card[data-lotx="brief-progress"]');
    await expect(card.locator('.brief-sheet')).toBeVisible({ timeout: 15_000 });
    await expect(card.locator('.brief-tags [data-tag="sommeil_dur"]')).toContainText('1');
  } finally {
    await context.setOffline(false);
  }
});
