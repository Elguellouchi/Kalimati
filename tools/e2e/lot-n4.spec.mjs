// Lot N4 — démonstration muette au premier lancement des trois ateliers, et consignes lues (français + darija).
// Scénarios : au premier lancement, chaque atelier montre la démonstration (anneau et doigt visibles)
// sans écrire aucun essai et sans ouvrir la caméra ; une deuxième ouverture ne la rejoue pas ;
// le bouton « ↻ Revoir la démonstration » la relance ; le bouton « 🔊 Écouter la consigne » est présent
// sur les trois ateliers, avec la consigne en darija affichée de droite à gauche.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
  // Compteur de caméra : la démonstration ne doit jamais appeler getUserMedia.
  await page.addInitScript(() => {
    window.__n4CameraCalls = 0;
    const md = navigator.mediaDevices;
    if (md && typeof md.getUserMedia === 'function') {
      const original = md.getUserMedia.bind(md);
      md.getUserMedia = (...args) => {
        window.__n4CameraCalls += 1;
        return original(...args);
      };
    }
  });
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

const RACINE = { miroir: '.mirror-atelier', syllabes: '.syllable-atelier', ecriture: '.writing-atelier' };
const OBJECTIF = { miroir: 'D.1', syllabes: 'Q.3', ecriture: 'S.1' };

async function revenirAuxAteliers(page) {
  await page.locator('.screen-ateliers .atelier-top button', { hasText: 'Ateliers' }).click();
  await expect(page.locator('.screen-ateliers .atelier-tile')).toHaveCount(3);
}

// Les essais réellement écrits dans la base de l'enfant, sans passer par l'interface.
async function essais(page, goalId) {
  return page.evaluate(async (id) => {
    const db = await import(new URL('db.js', location.href).href);
    return db.getTrialsOf(id);
  }, goalId);
}

test('au premier lancement, les trois ateliers montrent la démonstration muette sans écrire d’essai', async ({ page }) => {
  await ouvrirAteliers(page);

  for (const id of ['miroir', 'syllabes', 'ecriture']) {
    await tuile(page, id).click();
    const atelier = page.locator(RACINE[id]);
    await expect(atelier).toBeVisible();

    // La démonstration est jouée une fois : marque durable, anneau et doigt visibles.
    await expect(atelier).toHaveAttribute('data-n4-demo', 'played');
    await expect(atelier.locator('.n4-demo-target')).toHaveCount(1);
    await expect(atelier.locator('.n4-demo-hand')).toBeVisible();

    // Lot AL (T01) : on regarde à la fin de la démonstration (2,5 s), pas à son début : le doigt s'en va tout seul, l'anneau aussi.
    await expect(atelier.locator('.n4-demo-hand')).toHaveCount(0);
    await expect(atelier.locator('.n4-demo-target')).toHaveCount(0);

    // Aucun essai n'est écrit par la démonstration : elle ne cote rien.
    expect(await essais(page, OBJECTIF[id])).toHaveLength(0);

    // La démonstration n'ouvre jamais la caméra, même pour le miroir.
    expect(await page.evaluate(() => window.__n4CameraCalls)).toBe(0);

    await revenirAuxAteliers(page);
  }
});

test('la deuxième ouverture ne rejoue pas la démonstration, le bouton « Revoir » la relance', async ({ page }) => {
  await ouvrirAteliers(page);
  await tuile(page, 'miroir').click();

  const atelier = page.locator('.mirror-atelier');
  await expect(atelier).toHaveAttribute('data-n4-demo', 'played');
  await expect(atelier.locator('.n4-demo-hand')).toBeVisible();

  await revenirAuxAteliers(page);

  // Deuxième ouverture : la démonstration est déjà vue, rien ne s'affiche, rien n'est bloqué.
  await tuile(page, 'miroir').click();
  const atelier2 = page.locator('.mirror-atelier');
  await expect(atelier2).toHaveAttribute('data-n4-demo', 'seen');
  await expect(atelier2.locator('.n4-demo-hand')).toHaveCount(0);
  await expect(atelier2.locator('.n4-demo-target')).toHaveCount(0);

  // L'adulte peut la revoir autant de fois qu'il veut, au doigt comme au clavier.
  const revoir = atelier2.getByRole('button', { name: /Revoir la démonstration/u }).first();
  await expect(revoir).toBeVisible();
  await revoir.focus();
  await page.keyboard.press('Enter');
  await expect(atelier2.locator('.n4-demo-hand')).toBeVisible();

  // La relecture ne marque rien de nouveau et n'écrit aucun essai, jusqu'à sa fin.
  await expect(atelier2.locator('.n4-demo-hand')).toHaveCount(0);
  expect(await essais(page, 'D.1')).toHaveLength(0);
});

test('le bouton « Écouter la consigne » est présent sur les trois ateliers, français et darija', async ({ page }) => {
  await ouvrirAteliers(page);

  for (const id of ['miroir', 'syllabes', 'ecriture']) {
    await tuile(page, id).click();
    const atelier = page.locator(RACINE[id]);
    await expect(atelier).toBeVisible();

    const ecoute = atelier.getByRole('button', { name: 'Écouter la consigne' }).first();
    await expect(ecoute).toBeVisible();
    await expect(ecoute).toHaveAttribute('aria-label', 'Écouter la consigne');
    await expect(ecoute).toHaveAttribute('type', 'button');

    // La consigne existe en français et en darija (lettres arabes, de droite à gauche).
    await expect(atelier.locator('.n4-consigne-fr').first()).toContainText(/[A-Za-zÀ-ÿ]/);
    const darija = atelier.locator('.n4-consigne-dr').first();
    await expect(darija).toHaveAttribute('dir', 'rtl');
    await expect(darija).toContainText(/[\u0600-\u06FF]/);

    // Un appui sur le bouton ne bloque rien, même quand la voix du téléphone manque.
    await ecoute.click();
    await expect(atelier).toBeVisible();
    await expect(atelier.locator('.n4-demo-replay').first()).toBeVisible();

    await revenirAuxAteliers(page);
  }

  // La note honnête du miroir est couverte elle aussi par un bouton d'écoute.
  await tuile(page, 'miroir').click();
  const miroir = page.locator('.mirror-atelier');
  await miroir.locator('summary', { hasText: 'Pour l’adulte' }).click();
  await expect(miroir).toContainText('ne reconnaît pas le visage');
  // Le compte se fait sur la valeur résolue : sans await, on comparait une promesse.
  expect(await miroir.getByRole('button', { name: 'Écouter la consigne' }).count()).toBeGreaterThan(1);
});

test('après la démonstration, un essai terminé reste jugé sur le vrai geste, jamais sur la démo', async ({ page }) => {
  await ouvrirAteliers(page);
  await tuile(page, 'miroir').click();

  const atelier = page.locator('.mirror-atelier');
  await expect(atelier).toHaveAttribute('data-n4-demo', 'played');

  // L'enfant appuie lui-même, sans le bouton « Avec aide » : la réussite reste autonome.
  await atelier.getByRole('button', { name: /J’ai fait le visage/u }).click();
  await expect.poll(async () => (await essais(page, 'D.1')).length).toBe(1);
  const [essai] = await essais(page, 'D.1');
  expect(essai.result).toBe('plus');
  expect(essai.prompt).toBeNull();
  expect(essai.meta.auto).toBe(true);
  expect(essai.meta.atelier).toBe('miroir');
  expect(essai.meta.aide).toBe('aucune');
});
