// Lot N3 — les trois ateliers, sur la vraie application, avec un vrai doigt (pointeur).
// Scénario : un enfant ouvre « Jeux », puis « Ateliers ». Il trouve trois tuiles. Le miroir s'ouvre sans caméra
// (message doux) et un appui sur le gros bouton écrit un essai D.1. Les aimants syllabes posent les syllabes
// et écrivent un essai Q.3. L'écriture trace un trait et écrit un essai S.1.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

// Chemin enfant : Jeux (barre des espaces), puis l'entrée « Ateliers » sous les six activités.
async function ouvrirAteliers(page) {
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await page.locator('#spaces .space-btn[data-space="session"]').click();
  const entree = page.locator('.screen-jeux .ateliers-entry');
  await expect(entree).toBeVisible();
  await entree.click();
  await expect(page.locator('.screen-ateliers .atelier-tiles')).toBeVisible();
}

const tuile = (page, id) => page.locator(`.screen-ateliers .atelier-${id}`);

// Les essais réellement écrits dans la base de l'enfant, sans passer par l'interface.
async function essais(page, goalId) {
  return page.evaluate(async (id) => {
    const db = await import(new URL('db.js', location.href).href);
    const trials = await db.getTrialsOf(id);
    return trials.sort((a, b) => (a.ts || 0) - (b.ts || 0)).map((t) => ({
      result: t.result, prompt: t.prompt, item: t.item, meta: t.meta || {},
    }));
  }, goalId);
}

test('trois tuiles d’atelier s’ouvrent et se referment sans quitter les ateliers', async ({ page }) => {
  await ouvrirAteliers(page);
  await expect(page.locator('.screen-ateliers .atelier-tile')).toHaveCount(3);

  for (const id of ['miroir', 'syllabes', 'ecriture']) {
    await tuile(page, id).click();
    await expect(page.locator('.screen-ateliers .atelier-name')).toBeVisible();
    await page.locator('.screen-ateliers .atelier-top button', { hasText: 'Ateliers' }).click();
    await expect(page.locator('.screen-ateliers .atelier-tile')).toHaveCount(3);
  }
});

test('le miroir s’ouvre sans caméra et l’enfant déclare lui-même son essai D.1', async ({ page }) => {
  await ouvrirAteliers(page);
  await tuile(page, 'miroir').click();

  const atelier = page.locator('.mirror-atelier');
  await expect(atelier).toBeVisible();
  await expect(atelier.locator('.atelier-model .visual').first()).toBeVisible();

  // Sans caméra (ou refusée), l'atelier reste utilisable : message doux, jamais d'écran bloqué.
  await atelier.getByRole('button', { name: /Ouvrir le miroir/u }).click();
  await expect(atelier.locator('.atelier-message')).toContainText(/caméra/i, { timeout: 10000 });

  // Aucun essai tant que l'enfant n'a pas appuyé : l'application ne devine rien.
  expect(await essais(page, 'D.1')).toHaveLength(0);

  await atelier.getByRole('button', { name: /J’ai fait le visage/u }).click();
  await expect.poll(async () => (await essais(page, 'D.1')).length).toBe(1);
  const [essai] = await essais(page, 'D.1');
  expect(essai.result).toBe('plus');
  expect(essai.prompt).toBeNull();
  expect(essai.item).toBe('content');
  expect(essai.meta.auto).toBe(true);
  expect(essai.meta.atelier).toBe('miroir');

  // La limite est écrite pour l'adulte, sans jargon.
  await atelier.locator('summary', { hasText: 'Pour l’adulte' }).click();
  await expect(atelier).toContainText('ne reconnaît pas le visage');
});

test('les aimants syllabes posent les syllabes dans l’ordre et notent Q.3', async ({ page }) => {
  await ouvrirAteliers(page);
  await tuile(page, 'syllabes').click();

  const atelier = page.locator('.syllable-atelier');
  await expect(atelier).toBeVisible();
  const mot = (await atelier.locator('.syllable-word').innerText()).trim();
  expect(mot.length).toBeGreaterThan(1);

  // L'ordre attendu vient du catalogue déjà relu, pas d'une supposition du test.
  const syllabes = await page.evaluate(async (texte) => {
    const mod = await import(new URL('modules/content.js', location.href).href);
    const found = mod.ECHO_WORDS.find((w) => w.fr === texte);
    return found ? found.syllables : null;
  }, mot);
  expect(syllabes, `mot trouvé dans le catalogue : ${mot}`).toBeTruthy();
  expect(syllabes.length).toBeGreaterThanOrEqual(2);

  const aimants = atelier.locator('.syllable-magnet:not(.used)');
  const poser = async (syllabe, auClavier) => {
    const total = await aimants.count();
    for (let i = 0; i < total; i += 1) {
      if ((await aimants.nth(i).innerText()).trim() !== syllabe) continue;
      if (auClavier) {
        await aimants.nth(i).focus();
        await page.keyboard.press('Enter');
      } else {
        await aimants.nth(i).click();
      }
      return;
    }
    throw new Error(`aimant introuvable : ${syllabe}`);
  };

  // Premier aimant au doigt, le dernier au clavier : les deux gestes passent par le même code.
  await poser(syllabes[0], false);
  await expect(atelier.locator('.syllable-slot.on')).toHaveCount(1);
  for (const syllabe of syllabes.slice(1, -1)) await poser(syllabe, false);
  await poser(syllabes[syllabes.length - 1], true);

  await expect(atelier.locator('.syllable-slot.on')).toHaveCount(syllabes.length);
  await expect(atelier.locator('.atelier-message')).toContainText('Bravo');

  await expect.poll(async () => (await essais(page, 'Q.3')).length).toBe(1);
  const [essai] = await essais(page, 'Q.3');
  expect(essai.result).toBe('plus');
  expect(essai.item).toBe(mot);
  expect(essai.meta.atelier).toBe('aimants-syllabes');
  expect(essai.meta.syllabes).toBe(syllabes.length);
});

test('l’écriture tolérante note un trait réussi, avec l’aide affichée', async ({ page }) => {
  await ouvrirAteliers(page);
  await tuile(page, 'ecriture').click();

  const atelier = page.locator('.writing-atelier');
  await expect(atelier).toBeVisible();
  const canvas = atelier.locator('canvas.write-pad');
  await expect(canvas).toBeVisible();
  // Le pad se dimensionne dans sa première image : on attend sa vraie hauteur avant de tracer.
  await expect.poll(async () => (await canvas.boundingBox())?.height ?? 0).toBeGreaterThan(240);
  // Adaptation citée : sur iPhone 13, la zone défile dans #view et le milieu du pad tombait
  // sous la barre des espaces (le trait partait dans le menu). On amène d'abord le pad dans
  // la zone visible ; le contrôle reste le même (un vrai tracé au pointeur, puis « J'ai fini »).
  await canvas.scrollIntoViewIfNeeded();

  const box = await canvas.boundingBox();
  const taille = Math.min(box.width - 20, 300);
  const gauche = (box.width - taille) / 2;
  const y = 10 + taille * 0.5;
  const depart = gauche + taille * 0.24;
  const arrivee = gauche + taille * 0.76;

  await page.mouse.move(box.x + depart, box.y + y);
  await page.mouse.down();
  await page.mouse.move(box.x + arrivee, box.y + y, { steps: 30 });
  await page.mouse.up();

  await atelier.locator('.btn.primary', { hasText: 'J’ai fini' }).click();

  await expect.poll(async () => (await essais(page, 'S.1')).length).toBe(1);
  const [essai] = await essais(page, 'S.1');
  // Trait réussi avec le rail encore affiché : réussi avec aide, jamais autonome par erreur.
  expect(essai.result).toBe('prompt');
  expect(essai.prompt).toBe('aide-visuelle');
  expect(essai.item).toBe('h');
  expect(essai.meta.atelier).toBe('ecriture-tolerante');
  expect(essai.meta.niveau).toBe(1);
  expect(essai.meta.precision).toBeGreaterThanOrEqual(70);
});
