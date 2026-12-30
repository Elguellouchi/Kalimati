// Lot AA (v10.95) : les six manques réparés, sur la vraie application.
// Cabinet : import alors que des dossiers existent, AVS, bilan collectif, nouvelle fiche reçue.
// Plan préparé pour la famille (fiche ou brouillon local), rôle Psychologue, porte Ateliers guidés,
// mini-graphiques du résumé 60 secondes et onglet Résumé 60 s en premier dans Progrès.
// Aucun compte, aucune requête Supabase, rien dans le mode enfant.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { openTalkGrid, SANS_CACHES, disableOfflineCache, HOME_TILE_TALK, unlockParent, texteColle } from './support.mjs';

const WORD_TO_REMOVE = 'pat' + 'ient';

test.beforeEach(async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

async function gotoHomeAdult(page) {
  await openTalkGrid(page);
  await unlockParent(page);
  await page.locator('#spaces [data-space="home"]').click();
  await expect(page.locator('.period-home-card')).toBeVisible();
}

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

function previousDay(day) {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(y, m - 1, d - 1);
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

function weekOf(day) {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const wd = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - wd);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((dt - yearStart) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function makeFollowup(code, day, { withBrief = true, focusGoal = 'D.1', tip = 'montrer' } = {}) {
  const card = {
    kind: 'kalimati-followup',
    v: 1,
    code,
    day,
    totals: { trials: 3, scored: 3, plus: 2, prompt: 1, minus: 0, activeDays: 1, lastDay: day },
    autonomy: 67,
    goals: [
      { id: 'D.1', status: 'progress', pct: 67, count: 3 },
      { id: 'B.1', status: 'progress', pct: 50, count: 2 },
    ],
    days: [],
    intervenants: [],
    environments: [],
    prompts: { verbal: 1 },
    routines: { logs: 0, autonomous: 0, reminded: 0, days: 0 },
    abc: { total: 0, last30: 0 },
    ortho: { total: 0, last30: 0, mlu: null },
    atec: null,
  };
  if (withBrief) {
    card.brief = {
      v: 1,
      weeks: [{
        week: weekOf(day), activeDays: 5, trials: 10, plus: 7, prompt: 2, minus: 1, difficult: 1,
        prompts: { verbal: 4, gestuel: 2, partiel: 1, physique: 0 },
      }],
      marks: [{ day, kind: 'repere_ecole' }],
      tags28: { sommeil_dur: 1 },
      milestones: [],
      watch: [],
      focus: [{ goalId: focusGoal, freq: '1_jour', place: 'maison', since: day }],
      pinned: [tip],
    };
  }
  return card;
}

async function importFiche(page, card) {
  await page.locator('textarea[aria-label="Texte de la fiche reçue"]').fill(JSON.stringify(card));
  await page.getByRole('button', { name: 'Importer le texte collé' }).click();
  await expect(page.locator('.cab-tabs')).toBeVisible();
}

async function backToHub(page) {
  await page.locator('[aria-label="Retour au cabinet"]').click();
  await expect(page.locator('.cab-tools-row')).toBeVisible();
}

async function saveQuickTag(page, tag) {
  await page.locator('.period-home-card .carnet-quick-btn').click();
  await expect(page.locator('.carnet-overlay .carnet-chooser')).toBeVisible();
  await page.locator(`.carnet-tag[data-tag="${tag}"]`).click();
  await expect(page.locator('.carnet-saved-line')).toBeVisible();
  await page.locator('.carnet-skip').click();
  await expect(page.locator('.carnet-overlay')).toHaveCount(0);
}

async function seedTwoTrials(page) {
  await page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    const { dayKey } = await import(new URL('modules/util.js', location.href).href);
    const ts = Date.now();
    const day = dayKey();
    await db.addTrial({ id: 'lot-aa-e2e-plus', goalId: 'D.1', result: 'plus', prompt: null, item: 'M', ts, day, meta: { score: 1 } });
    await db.addTrial({ id: 'lot-aa-e2e-prompt', goalId: 'D.1', result: 'prompt', prompt: 'verbal', item: 'M', ts: ts + 1, day, meta: { score: 1 } });
  });
}

async function expectCharts(page, root, expected = 3, { visible = true } = {}) {
  const charts = root.locator('.brief-mini-chart svg');
  await expect(charts).toHaveCount(expected);
  for (let i = 0; i < expected; i += 1) {
    const chart = charts.nth(i);
    if (visible) await expect(chart).toBeVisible();
    else await expect(chart).toBeAttached();
    const info = await chart.evaluate((svg) => {
      const box = svg.getBoundingClientRect();
      const bars = [...svg.querySelectorAll('rect')].filter((r) => Number(r.getAttribute('width')) > 0 && Number(r.getAttribute('height')) > 0);
      return {
        ns: svg.namespaceURI,
        width: box.width,
        height: box.height,
        viewBox: svg.getAttribute('viewBox') || '',
        bars: bars.length,
        lines: svg.querySelectorAll('line').length,
        texts: svg.querySelectorAll('text').length,
      };
    });
    expect(info.ns).toBe('http://www.w3.org/2000/svg');
    expect(info.viewBox).toMatch(/^0 0 \d+ \d+$/);
    if (visible) {
      expect(info.width).toBeGreaterThan(0);
      expect(info.height).toBeGreaterThan(0);
    }
    expect(info.bars).toBeGreaterThan(0);
    expect(info.lines).toBeGreaterThan(0);
    expect(info.texts).toBe(0);
  }
}

test('L AA-e2e a — mode enfant : aucun élément du Lot AA sur l’accueil', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await expect(page.locator('[data-lotaa]:visible')).toHaveCount(0);
  await expect(page.locator('.brief-mini-chart')).toHaveCount(0);
  await expect(page.locator('.cab-plan-panel')).toHaveCount(0);
  // Accueil adulte : le mot retiré n’apparaît nulle part, le bouton du cabinet est en mots simples.
  await gotoHomeAdult(page);
  await expect(page.locator('.home-therapist')).toContainText('Espace thérapeute · cabinet de plusieurs enfants');
  const adultHome = await page.locator('.screen.home').innerText();
  expect(adultHome).not.toMatch(new RegExp(`\\b${WORD_TO_REMOVE}s?\\b`, 'i'));
});

test('L AA-e2e b — cabinet : import avec dossiers existants, AVS, bilan collectif, aucun mot à retirer', async ({ page }) => {
  await startOrtho(page);
  const today = await todayOf(page);
  const before = previousDay(today);
  await expect(page.locator('.screen.cabinet')).toContainText('Aucun dossier pour l’instant');
  await page.getByRole('button', { name: 'Importer une fiche Kalimati', exact: true }).click();
  await importFiche(page, makeFollowup('KALI-7Q4M', before));
  await backToHub(page);
  await expect(page.locator('.cab-patient')).toHaveCount(1);
  await expect(page.locator('[data-lotaa="hub-actions"]')).toBeVisible();

  // Importer deux autres fiches alors que des dossiers existent déjà.
  await page.locator('[data-lotaa="hub-import"]').click();
  await importFiche(page, makeFollowup('KALI-4B7H', today, { withBrief: false }));
  await backToHub(page);
  await expect(page.locator('.cab-patient')).toHaveCount(2);
  await page.locator('[data-lotaa="hub-import"]').click();
  await importFiche(page, makeFollowup('KALI-5C6D', today, { withBrief: false }));
  await backToHub(page);
  await expect(page.locator('.cab-patient')).toHaveCount(3);

  // Les trois actions sont là et lisibles.
  await expect(page.locator('[data-lotaa="hub-import"]')).toContainText('Importer');
  await expect(page.locator('[data-lotaa="hub-avs"]')).toBeVisible();
  await expect(page.locator('[data-lotaa="hub-bilan"]')).toBeVisible();
  const hubText = await page.locator('.screen.cabinet').innerText();
  expect(hubText).not.toMatch(new RegExp(`\\b${WORD_TO_REMOVE}s?\\b`, 'i'));

  // Écran AVS.
  await page.locator('[data-lotaa="hub-avs"]').click();
  await expect(page.locator('.screen.cabinet')).toContainText('🤝 Accompagnement AVS');
  await expect(page.locator('.cab-table tbody tr')).toHaveCount(3);
  const avsText = await page.locator('.screen.cabinet').innerText();
  expect(avsText).not.toMatch(new RegExp(`\\b${WORD_TO_REMOVE}s?\\b`, 'i'));
  await page.getByRole('button', { name: '← Cabinet', exact: true }).click();
  await expect(page.locator('.cab-tools-row')).toBeVisible();

  // Bilan collectif imprimé depuis l'accueil.
  await page.evaluate(() => {
    window.__printed = 0;
    window.print = () => { window.__printed += 1; };
  });
  await page.locator('[data-lotaa="hub-bilan"]').click();
  const printed = page.locator('.print-area.cabinet-print');
  await expect(printed).toHaveCount(1);
  await expect(printed).toContainText('Bilan collectif du cabinet');
  await expect(printed.locator('tbody tr')).toHaveCount(3);
  await expect.poll(() => page.evaluate(() => window.__printed)).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(printed).toHaveCount(0);
});

test('L AA-e2e c — plan préparé : reprise de la fiche, ajout d’un objectif et d’une fiche, garde locale, envoi', async ({ page }) => {
  await startOrtho(page);
  const today = await todayOf(page);
  const before = previousDay(today);
  await page.getByRole('button', { name: 'Importer une fiche Kalimati', exact: true }).click();
  await importFiche(page, makeFollowup('KALI-7Q4M', before));
  await expect(page.locator('.cab-brief[data-lotx="cab-brief"]')).toBeVisible();
  await expectCharts(page, page.locator('.cab-brief'));

  // Nouvelle fiche reçue depuis l'onglet Séances : même dossier, pas de doublon.
  await page.locator('.cab-tab').filter({ hasText: 'Séances' }).click();
  await page.locator('[data-lotaa="fiche-import"]').click();
  await expect(page.locator('.screen.cabinet')).toContainText('Importer une fiche');
  await importFiche(page, makeFollowup('KALI-7Q4M', today));
  await expect(page.locator('.cab-brief')).toBeVisible();
  await backToHub(page);
  await expect(page.locator('.cab-patient')).toHaveCount(1);
  await page.locator('.cab-patient').click();
  await expect(page.locator('.cab-tab').filter({ hasText: 'Aperçu' })).toHaveClass(/active/);

  const panel = page.locator('.cab-plan-panel[data-code="KALI-7Q4M"]');
  await expect(panel).toBeVisible();
  await panel.locator('[data-lotaa="plan-toggle"]').click();
  await expect(panel.locator('.cab-plan-source')).toContainText('Choix repris de la dernière fiche reçue');
  await expect(panel.locator('.cab-plan-goal[data-goal="D.1"]')).toBeVisible();
  await expect(panel.locator('.cab-plan-tip[data-tip="montrer"] .tip-pin')).toHaveClass(/active/);
  await expect(panel.locator('textarea, input[type="text"]')).toHaveCount(0);

  // Ajouter le deuxième objectif de la fiche avec sa fréquence et son lieu.
  const goalSelect = panel.locator('.cab-plan-picker .period-goal-select');
  await expect(goalSelect.locator('option[value="B.1"]')).toHaveCount(1);
  await goalSelect.selectOption('B.1');
  await panel.locator('.cab-plan-picker .period-freq-select').selectOption('3_jour');
  await panel.locator('.cab-plan-picker .period-place-select').selectOption('ecole');
  await panel.locator('.cab-plan-picker [data-lotaa="plan-goal-add"]').click();
  await expect(panel.locator('.cab-plan-goal')).toHaveCount(2);
  await expect(panel.locator('.cab-plan-goal[data-goal="B.1"]')).toBeVisible();

  // Ajouter une deuxième fiche conseil.
  await panel.locator('.cab-plan-tip[data-tip="attendre"] [data-lotaa="plan-tip-toggle"]').click();
  await expect(panel.locator('.cab-plan-tip[data-tip="attendre"] .tip-pin')).toHaveAttribute('aria-pressed', 'true');

  // Garder le plan sur ce téléphone, puis vérifier qu'il revient après réouverture.
  await panel.locator('[data-lotaa="plan-save"]').click();
  await expect(panel.locator('[data-lotaa="plan-status"]')).toContainText('Plan gardé sur ce téléphone');
  const saved = await page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    return db.getSetting('cabinetPlanDrafts');
  });
  expect(saved?.['KALI-7Q4M']?.focus?.map((item) => item.goalId)).toEqual(['D.1', 'B.1']);
  expect(saved?.['KALI-7Q4M']?.pinned?.map((item) => item.tipId)).toEqual(['montrer', 'attendre']);

  await backToHub(page);
  await page.locator('.cab-patient').click();
  const reopened = page.locator('.cab-plan-panel[data-code="KALI-7Q4M"]');
  // Lot AL (A07) : le panneau reste ouvert, avec ses choix, quand on revient dans le dossier.
  await expect(reopened.locator('[data-lotaa="plan-toggle"]')).toHaveAttribute('aria-expanded', 'true');
  await expect(reopened.locator('.cab-plan-source')).toContainText('Plan gardé le');
  await expect(reopened.locator('.cab-plan-goal[data-goal="B.1"]')).toBeVisible();
  await expect(reopened.locator('.cab-plan-tip[data-tip="attendre"] .tip-pin')).toHaveAttribute('aria-pressed', 'true');

  // Envoyer le plan choisi : le fichier contient les choix du panneau, pas seulement la fiche.
  const pending = page.waitForEvent('download');
  await reopened.locator('.cab-plan-send').click();
  const download = await pending;
  // Lot 1 (1.f) : téléchargé, le plan a un nom à chercher, puis à envoyer. « Plan préparé » reste pour un vrai partage.
  await expect(reopened.locator('.cab-plan-box .plan-status')).toContainText('plan-KALI-7Q4M-');
  await expect(reopened.locator('.cab-plan-box .plan-status')).toContainText('Puis envoyez-le.');
  const plan = JSON.parse(readFileSync(await download.path(), 'utf8'));
  expect(plan.kind).toBe('kalimati-plan');
  expect(plan.focus.map((item) => item.goalId)).toEqual(['D.1', 'B.1']);
  expect(plan.focus.find((item) => item.goalId === 'B.1')).toMatchObject({ freq: '3_jour', place: 'ecole' });
  expect(plan.pinned).toEqual(['montrer', 'attendre']);
});

test('L AA-e2e d — plan sans fiche : choisir un objectif et une fiche, envoyer, retrait du dossier efface le brouillon', async ({ page }) => {
  await startOrtho(page);
  const today = await todayOf(page);
  await page.getByRole('button', { name: 'Importer une fiche Kalimati', exact: true }).click();
  await importFiche(page, makeFollowup('KALI-4B7H', today, { withBrief: false }));
  const panel = page.locator('.cab-plan-panel[data-code="KALI-4B7H"]');
  await panel.locator('[data-lotaa="plan-toggle"]').click();
  await expect(panel.locator('.cab-plan-empty')).toBeVisible();
  await expect(panel.locator('.cab-plan-source')).toHaveCount(0);

  // Tous les objectifs sont proposés quand la fiche n'en contient aucun.
  await panel.locator('[data-lotaa="plan-all-goals"]').click();
  await panel.locator('.cab-plan-picker .period-goal-select').selectOption('A.1');
  await panel.locator('.cab-plan-picker .period-freq-select').selectOption('1_jour');
  await panel.locator('.cab-plan-picker .period-place-select').selectOption('maison');
  await panel.locator('.cab-plan-picker [data-lotaa="plan-goal-add"]').click();
  await expect(panel.locator('.cab-plan-goal[data-goal="A.1"]')).toBeVisible();
  await panel.locator('.cab-plan-tip[data-tip="feliciter"] [data-lotaa="plan-tip-toggle"]').click();
  await expect(panel.locator('.cab-plan-tip[data-tip="feliciter"] .tip-pin')).toHaveAttribute('aria-pressed', 'true');

  const pending = page.waitForEvent('download');
  await panel.locator('.cab-plan-send').click();
  const download = await pending;
  const plan = JSON.parse(readFileSync(await download.path(), 'utf8'));
  expect(plan.focus.map((item) => item.goalId)).toEqual(['A.1']);
  expect(plan.pinned).toEqual(['feliciter']);

  await panel.locator('[data-lotaa="plan-save"]').click();
  await expect(panel.locator('[data-lotaa="plan-status"]')).toContainText('Plan gardé sur ce téléphone');
  const brouillons = () => page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    const drafts = await db.getSetting('cabinetPlanDrafts');
    return drafts && typeof drafts === 'object' ? Object.keys(drafts) : [];
  });
  expect(await brouillons()).toEqual(['KALI-4B7H']); // il y a bien un brouillon à effacer
  await page.locator('[aria-label="Réglages du dossier"]').click();
  const remove = page.getByRole('button', { name: '🗑️ Retirer du cabinet', exact: true });
  await remove.click();
  await page.waitForTimeout(700); // plus vite que 0,6 s, le 2e toucher est ignoré (double toucher involontaire)
  await page.getByRole('button', { name: 'Confirmer le retrait ?', exact: true }).click();
  await expect(page.locator('.screen.cabinet')).toContainText('Aucun dossier pour l’instant');
  await expect.poll(brouillons).toEqual([]);
});

test('L AA-e2e e — porte Ateliers guidés : note corrigée en français, darija (2 écritures) et arabe', async ({ page }) => {
  await page.goto('/');
  await page.locator('.profile-pro-btn[data-profile="ortho"]').click();
  const journey = page.locator('.screen.profile-journey');
  await expect(journey).toHaveAttribute('data-step', '1');
  await page.locator('[data-profile-lang="fr"]').click();
  await expect(journey).toHaveAttribute('data-step', '2');
  await expect(page.locator('.profile-dest[data-dest="ateliers"] small'))
    .toHaveText('Séance du jour, verbes, attendre, cahier de vie, cartes d’urgence.');
  await page.locator('#profile-next').click();
  await page.locator('#profile-finish').click({ delay: 3200 }); // Lot AL (A07-03) : garder 3 secondes
  await expect(page.locator('.screen.cabinet')).toBeVisible();

  const rows = [
    { lang: 'fr', script: 'arabe', rtl: false, text: 'Le miroir, les aimants syllabes et l’écriture sont dans Jeux › Ateliers.' },
    { lang: 'dr', script: 'latin', rtl: false, text: 'L-mraya, l-maghnatis dyal l-ma9ati3 w l-ktaba kaynin f L3ab › L-warachat.' },
    { lang: 'dr', script: 'arabe', rtl: true, text: 'المراية، مغناطيس المقاطع و الكتابة كاينين ف لعب › الورشات.' },
    { lang: 'ar', script: 'arabe', rtl: true, text: 'المرآة ومغناطيس المقاطع والكتابة موجودة في ألعاب › ورشات.' },
  ];
  for (const row of rows) {
    await page.evaluate(async ({ lang, script }) => {
      const db = await import(new URL('db.js', location.href).href);
      await db.setSetting('lang', lang);
      await db.setSetting('darijaScript', script);
    }, { lang: row.lang, script: row.script });
    await page.reload();
    await gotoHomeAdult(page);
    await expect(page.locator('html')).toHaveAttribute('dir', row.rtl ? 'rtl' : 'ltr');
    await page.locator('.home-tile.tile-clinic').click();
    const hub = page.locator('.screen.clinic');
    await expect(hub).toBeVisible();
    await expect(hub.locator('.clinic-more-games')).toHaveText(texteColle(row.text));
  }
});

test('L AA-e2e f — Espace Pro : rôle Psychologue proposé, numéro avec ADELI, aucun appel Supabase', async ({ page }) => {
  const supabaseHits = [];
  page.on('request', (req) => {
    if (req.url().includes('supabase')) supabaseHits.push(req.url());
  });
  // Lot AL (T01) : si le blocage de l'application cassait un jour, ce test créerait un compte sur le vrai serveur. On coupe le chemin.
  await page.context().route(/supabase\.co/, (route) => route.abort());
  await startOrtho(page);
  const today = await todayOf(page);
  await page.getByRole('button', { name: 'Importer une fiche Kalimati', exact: true }).click();
  await importFiche(page, makeFollowup('KALI-7Q4M', today));
  await backToHub(page);

  const cloud = page.locator('.pro-cloud');
  await expect(cloud).toBeVisible();
  await cloud.locator('summary').filter({ hasText: 'Créer un compte praticien' }).click();
  const role = cloud.getByLabel('Rôle professionnel');
  await expect(role.locator('option')).toHaveCount(3);
  await expect(role.locator('option[value="psychologue"]')).toHaveText('Psychologue');
  await role.selectOption('psychologue');
  const license = cloud.getByLabel('Numéro RPPS, ADELI, numéro d’ordre ou INPE');
  await expect(license).toHaveAttribute('placeholder', /ADELI/);
  await cloud.getByLabel('Email professionnel').fill('psy@example.test');
  await cloud.getByLabel('Nouveau mot de passe').fill('secret123');
  await license.fill('12345678901');
  await cloud.getByRole('button', { name: 'Créer mon compte praticien' }).click();
  await expect(cloud.locator('[role="status"]')).toContainText('Mode Socle Clinique');
  expect(supabaseHits).toEqual([]);
});

test('L AA-e2e g — Progrès : onglet Résumé 60 s en premier, 3 graphiques dessinés, onglets cliquables', async ({ page }) => {
  await gotoHomeAdult(page);
  await seedTwoTrials(page);
  await saveQuickTag(page, 'moment_difficile');
  await page.locator('#spaces [data-space="progress"]').click();
  await expect(page.locator('.screen.progress-screen')).toBeVisible({ timeout: 20000 });
  const tabs = page.locator('.pg-tabs .pg-tab');
  await expect(tabs).toHaveCount(5);
  await expect(tabs.first()).toHaveText('Résumé 60 s');
  await expect(tabs.first()).toHaveClass(/\bon\b/);
  await expect(tabs.first()).toHaveAttribute('aria-pressed', 'true');
  const order = await page.evaluate(() => {
    const resume = document.getElementById('pg-resume');
    const kpis = document.querySelector('.pg-kpis');
    if (!resume || !kpis) return null;
    return Boolean(resume.compareDocumentPosition(kpis) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(order).toBe(true);
  const resume = page.locator('#pg-resume');
  await expect(resume.locator('.brief-sheet')).toBeVisible({ timeout: 10_000 });
  await expectCharts(page, resume);

  await tabs.filter({ hasText: 'Vue d’ensemble' }).click();
  await expect(tabs.filter({ hasText: 'Vue d’ensemble' })).toHaveClass(/\bon\b/);
  await expect(page.locator('#pg-overview')).toBeVisible();
  await tabs.first().click();
  await expect(tabs.first()).toHaveClass(/\bon\b/);
});

test('L AA-e2e h — profil psy : 3 graphiques dans le résumé et dans l’impression', async ({ page }) => {
  await startPro(page, 'psy');
  await page.locator('#spaces [data-space="home"]').click();
  await expect(page.locator('.period-home-card')).toBeVisible();
  await seedTwoTrials(page);
  await saveQuickTag(page, 'moment_difficile');
  await page.locator('.profile-home-door[data-dest="resume"]').click();
  const view = page.locator('.brief-view[data-lotx="brief-view"]');
  await expect(view).toBeVisible();
  const sheet = view.locator('.brief-sheet');
  await expect(sheet).toBeVisible();
  await expectCharts(page, sheet);

  await page.evaluate(() => {
    window.__printed = 0;
    window.print = () => { window.__printed += 1; };
  });
  await view.locator('.brief-print').click();
  await expect.poll(() => page.evaluate(() => window.__printed)).toBe(1);
  const printArea = page.locator('#print-area .brief-print-sheet');
  await expect(printArea).toHaveCount(1);
  await expectCharts(page, printArea, 3, { visible: false });
  const printedMarkup = await page.locator('#print-area .brief-mini-chart svg').first().evaluate((svg) => svg.outerHTML);
  expect(printedMarkup).toMatch(/^<svg[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(printArea).toHaveCount(0);
});
