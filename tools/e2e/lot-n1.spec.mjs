// Lot N1 — cotation automatique des essais, sur la vraie application.
// Scénario : un jeu Q.1 (lettres) est ouvert, l'enfant touche la bonne lettre, et l'essai
// doit être écrit tout seul dans IndexedDB avec le bon résultat. Puis erreur avant réussite :
// une seule ligne, « non réussi ». Enfin, la note de l'adulte reste possible et prioritaire.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache, unlockParent as deverrouillerParent } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

// Sans aide automatique et sans démonstration muette, une réussite est vraiment autonome :
// sinon l'aide affichée avant la réponse ferait basculer l'essai en « avec aide ».
async function preparerEssaiSansAide(page) {
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    await db.setSetting('hintDelaySec', 0);
    await db.setSetting('lotADemosSeen', { 'Q.1': true });
  });
  await page.reload();
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
}

// Le mode parent affiche l'identifiant du but sur chaque ligne : la ligne Q.1 est alors sûre.
async function ouvrirQ1(page) {
  await page.locator('#spaces .space-btn[data-space="session"]').click();
  await page.locator('.kid-groups .kid-tile', { hasText: 'Lettres et nombres' }).click();
  const ligne = page.locator('.goal-row.kid-goal').filter({ has: page.getByText('Q.1', { exact: true }) });
  await expect(ligne).toHaveCount(1);
  await ligne.click();
  await expect(page.locator('.ask')).toBeVisible();
  // Lot R (L R-29) : un toucher dans les 400 ms qui suivent l'affichage du plateau est ignoré
  // (anti-tremblement). On laisse passer ce délai comme le ferait un enfant qui regarde l'écran.
  await page.waitForTimeout(450);
}

// D.1 « J'imite » n'a pas de version connectée : son panneau de notation est toujours
// le même, sans jeu à choix. C'est le cas stable pour tester la correction manuelle.
async function ouvrirD1(page) {
  await page.locator('#spaces .space-btn[data-space="session"]').click();
  await page.locator('.kid-groups .kid-tile', { hasText: 'imite' }).click();
  const ligne = page.locator('.goal-row.kid-goal').filter({ has: page.getByText('D.1', { exact: true }) });
  await expect(ligne).toHaveCount(1);
  await ligne.click();
  await expect(page.locator('.rating')).toBeVisible();
}

// La consigne est « Montre le M » : la lettre attendue est lue à l'écran, pas devinée.
async function lettreDemandee(page) {
  const consigne = await page.locator('.ask').first().innerText();
  const found = /Montre le ([A-Z])\b/u.exec(consigne);
  expect(found, `consigne lisible (reçu : ${consigne})`).toBeTruthy();
  return found[1];
}

const bonChoix = (page, lettre) => page.locator(`.choices button.choice:has(.visual[data-emoji="${lettre}"])`).first();
const mauvaisChoix = (page, lettre) => page.locator(`.choices button.choice:not(:has(.visual[data-emoji="${lettre}"]))`).first();

// Les essais réellement écrits dans la base de l'enfant, sans passer par l'interface.
async function essaisQ1(page, goalId = 'Q.1') {
  return page.evaluate(async (goal) => {
    const db = await import(new URL('db.js', location.href).href);
    const trials = await db.getTrialsOf(goal);
    return trials.sort((a, b) => (a.ts || 0) - (b.ts || 0)).map((t) => ({
      id: t.id, result: t.result, prompt: t.prompt, item: t.item, meta: t.meta || {},
    }));
  }, goalId);
}

test("une réussite seule s'écrit toute seule en « plus »", async ({ page }) => {
  await preparerEssaiSansAide(page);
  await deverrouillerParent(page);
  await ouvrirQ1(page);

  const lettre = await lettreDemandee(page);
  await bonChoix(page, lettre).click();

  await expect.poll(async () => (await essaisQ1(page)).length).toBe(1);
  const [essai] = await essaisQ1(page);
  expect(essai.result).toBe('plus');
  expect(essai.prompt).toBeNull();
  expect(essai.item).toBe(lettre);
  expect(essai.meta.auto).toBe(true);
  expect(essai.meta.score).toBe(1);
  expect(essai.meta.erred).toBeUndefined();
});

test("une erreur d'abord donne « non réussi », une seule ligne pour l'essai", async ({ page }) => {
  await preparerEssaiSansAide(page);
  await deverrouillerParent(page);
  await ouvrirQ1(page);

  const lettre = await lettreDemandee(page);
  await mauvaisChoix(page, lettre).click();
  // L'erreur seule ne s'écrit pas : c'est la fin de l'essai qui compte.
  // Lot AL (T01) : on laisse à une écriture fautive le temps d'arriver ; « zéro » lu tout de suite était toujours vrai.
  await page.waitForTimeout(400);
  expect(await essaisQ1(page)).toHaveLength(0);
  await bonChoix(page, lettre).click();

  await expect.poll(async () => (await essaisQ1(page)).length).toBe(1);
  const [essai] = await essaisQ1(page);
  expect(essai.result).toBe('minus');
  expect(essai.meta.erred).toBe(true);
  expect(essai.meta.auto).toBe(true);
  expect(essai.prompt).toBeNull();
  await page.waitForTimeout(400);
  expect(await essaisQ1(page)).toHaveLength(1); // toujours une seule ligne
});

test('la note de l’adulte reste possible à côté de la cotation automatique', async ({ page }) => {
  await preparerEssaiSansAide(page);
  await deverrouillerParent(page);

  // L’ancien test visait l’onglet « Nomme » de Q.1, qui manquait en ligne jusqu’au 01/01/2027
  // (test-jeux-deux-versions.mjs). Même contrôle testé : la note manuelle.
  await ouvrirD1(page);

  const panneau = page.locator('.rating');
  await expect(panneau).toBeVisible();
  // Adaptation citée : le bouton de réussite de D.1 s'appelle « Séquence complète ✅ »,
  // pas « Autonome ». Même contrôle (l'adulte note une réussite), on vise donc la classe
  // stable .rate-plus du panneau au lieu d'un libellé propre à un autre objectif.
  await panneau.locator('.rate-plus').click();

  await expect.poll(async () => (await essaisQ1(page, 'D.1')).length).toBe(1);
  const [essai] = await essaisQ1(page, 'D.1');
  expect(essai.result).toBe('plus');
  expect(essai.meta.auto).toBeUndefined();
});

// Lot O (réponse Aziz N1) : trois petits boutons, un seul toucher, sans faire tourner
// le résultat. La correction remplace la note du jour, jamais n'ajoute une ligne.
test('trois petits boutons corrigent le dernier essai, un seul toucher', async ({ page }) => {
  await preparerEssaiSansAide(page);
  await deverrouillerParent(page);
  await ouvrirD1(page);

  await page.locator('.rating .rate-plus').click();
  await expect.poll(async () => (await essaisQ1(page, 'D.1')).length).toBe(1);

  // Les trois choix sont visibles ensemble : aucun clic « encore ? ».
  const correcteur = page.locator('.rating .n1-fix');
  await expect(correcteur).toHaveAttribute('aria-label', 'Corriger le dernier essai');
  await expect(correcteur.getByRole('button', { name: 'Seul', exact: true })).toBeVisible();
  await expect(correcteur.getByRole('button', { name: 'Avec aide', exact: true })).toBeVisible();
  await expect(correcteur.getByRole('button', { name: 'Non réussi', exact: true })).toBeVisible();

  await correcteur.getByRole('button', { name: 'Avec aide', exact: true }).click();

  // Une seule ligne, modifiée sur place : résultat « avec aide », marquée corrigée.
  await expect.poll(async () => (await essaisQ1(page, 'D.1')).length).toBe(1);
  await expect.poll(async () => (await essaisQ1(page, 'D.1'))[0].result).toBe('prompt');
  const [essai] = await essaisQ1(page, 'D.1');
  expect(essai.meta.corrige).toBe(true);
  expect(typeof essai.meta.corrigeLe).toBe('number');
  expect(essai.prompt).toBeTruthy();
  await expect(page.locator('.rating .note[role="status"]')).toHaveText('Dernier essai corrigé : avec aide.');
});

// Lot O (réponse Aziz N1) : un repère « auto » discret dit qu'un essai vient d'un atelier,
// sans cotation de l'adulte. Il ne change ni le statut, ni les couleurs.
test('Progrès montre un repère « auto » discret pour un essai d’atelier', async ({ page }) => {
  await preparerEssaiSansAide(page);
  await page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    const { dayKey } = await import(new URL('modules/util.js', location.href).href);
    const ts = Date.now();
    await db.addTrial({
      id: 'n1-auto-e2e', goalId: 'Q.1', result: 'plus', prompt: null, item: 'M',
      ts, day: dayKey(), meta: { auto: true, score: 1 },
    });
  });
  await deverrouillerParent(page);

  await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
  const section = page.locator('details.dash-section').filter({ has: page.getByText('Q. Lecture') });
  await expect(section).toBeVisible();
  if (await section.getAttribute('open') === null) await section.locator('summary').click();
  const ligne = section.locator('.dash-row').filter({ hasText: 'Q.1' });
  await expect(ligne).toHaveCount(1);
  await expect(ligne.locator('.auto-mark')).toHaveText('auto 1');
  // Aucune couleur rouge introduite : le repère reste du texte discret.
  await expect(ligne.locator('.auto-mark')).toHaveCSS('opacity', '0.8');
});
