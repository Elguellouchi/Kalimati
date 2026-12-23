import { test, expect } from '@playwright/test';
import { disableOfflineCache, HOME_TILE_TALK, SANS_CACHES } from './support.mjs';

// Lot 7 : encart « Mot de la semaine », compteur du journal (L7-05), mot éclairé (L7-04),
// réglage « Afficher les contenus non relus » (L7-02) et page « Vos questions » (L7-08).
// 11.07 (réponse 69) : l'encart est caché tant qu'aucune fiche n'a de relecteur. Ici, la fiche relue est simulée.
test.use({ serviceWorkers: 'block' });

async function unlockParent(page) {
  await page.locator('#lock').focus();
  await page.keyboard.down('Space');
  // La touche reste enfoncée jusqu'à l'ouverture (3 secondes), sans durée fixe.
  await expect(page.locator('body')).toHaveClass(/\bparent\b/, { timeout: 10_000 });
  await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
}

// Trois messages du journal pour aujourd'hui : 2 « montré », 1 « dit seul ».
async function seedJournal(page) {
  await page.evaluate(async () => {
    const db = await import('/db.js');
    const pad = (value) => String(value).padStart(2, '0');
    const now = new Date();
    const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const base = Date.now();
    const entries = [['modele', 0], ['modele', 1], ['enfant', 2]].map(([source, index]) => {
      const ts = base - index * 1000;
      return { id: `u-${ts}-abc0000${index}`, ts, day, wordIds: ['c-base-encore'], source, mode: 'carte', lang: 'fr', page: 'base:base', session: null };
    });
    await db.putUtteranceLogs(entries);
  });
}

const ouvrirEnParent = async (page) => {
  await seedJournal(page);
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await unlockParent(page);
};

for (const affiches of [false, true]) {
  test(`mot de la semaine — caché sans fiche relue (contenus non relus affichés : ${affiches ? 'oui' : 'non'})`, async ({ page }, testInfo) => {
    if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
    await page.route('**/contenu/mot-semaine.json', async (route) => {
      const reponse = await route.fetch();
      await route.fulfill({ response: reponse, json: (await reponse.json()).map((fiche) => ({ ...fiche, relecteur: '' })) });
    });
    await page.goto('/');
    await page.evaluate(async (valeur) => { const db = await import('/db.js'); await db.setSetting('showUnreviewedContent', valeur); }, affiches);
    const lue = page.waitForResponse('**/contenu/mot-semaine.json');
    await ouvrirEnParent(page);
    await lue;
    await expect(page.locator('#word-of-week')).toHaveCount(1);
    await expect(page.locator('#word-of-week')).toBeHidden();
  });
}

for (const mode of ['contenu relu', 'contenus non relus affichés']) {
  test(`mot de la semaine — ${mode}`, async ({ page }, testInfo) => {
    if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
    await page.route('**/contenu/mot-semaine.json', async (route) => {
      const reponse = await route.fetch();
      await route.fulfill({ response: reponse, json: (await reponse.json()).map((fiche) => ({ ...fiche, relecteur: 'Relecteur' })) });
    });
    await page.goto('/');
    if (mode === 'contenus non relus affichés') {
      await page.evaluate(async () => {
        const db = await import('/db.js');
        await db.setSetting('showUnreviewedContent', true);
      });
    }
    await ouvrirEnParent(page);

    const box = page.locator('#word-of-week');
    await expect(box).toBeVisible();
    await expect(box.locator('h3')).toHaveText('⭐ Mot de la semaine');

    await expect(box.locator('.wow-word')).toHaveText('Encore');
    await expect(box.locator('.wow-games li')).toHaveCount(3);
    await expect(box.locator('.wow-pending')).toHaveCount(0);
    // L7-06 : choix libre et « Mot suivant » seulement s'il y a plusieurs fiches (Lot AL, A19-31 : avec une seule, ces boutons ne faisaient rien).
    await expect(box.locator('#wow-word-choice')).toHaveCount(0);
    await expect(box.getByRole('button', { name: /Mot suivant/ })).toHaveCount(0);
    await expect(box.locator('.wow-why')).toContainText('Un mot court et très utile');
    // L7-09 : la vidéo de jeu est proposée et reste dans le téléphone.
    await expect(box.locator('details.wow-video summary')).toHaveText('🎥 Filmer 5 minutes de jeu');
    // L7-05 : compteur de la semaine tiré du journal.
    await expect(box.locator('.wow-counter')).toHaveText('Montré 2 fois, dit seul 1 fois.');

    // L7-04 : « Je montre ce mot » active le mode modeling et éclaire la case du mot.
    await box.getByRole('button', { name: /Je montre ce mot/ }).click();
    await expect(page.locator('.talk.modeling')).toBeVisible();
    const lit = page.locator('.card.wow-lit[data-card-id="c-base-encore"]');
    await expect(lit).toBeVisible();
    const outline = await lit.evaluate((el) => getComputedStyle(el).outlineWidth);
    expect(outline).toBe('3px');

    // Lot AL (A19-26) : ce bouton referme le cadenas, pour que toucher la carte dise le mot au lieu d'ouvrir l'éditeur.
    await expect(page.locator('body')).not.toHaveClass(/parent/);
    await unlockParent(page);

    // L7-08 : la page « Vos questions » montre 4 réponses et leurs sources.
    await page.locator('#spaces .space-btn').first().click();
    await expect(page.locator('#word-of-week')).toBeVisible();
    await page.locator('#word-of-week').getByRole('button', { name: /Vos questions/ }).click();
    // Les réponses, elles, attendent toujours leur relecture : l'adulte choisit de les voir (L7-02).
    if (mode === 'contenu relu') await page.locator('.wow-questions .wow-unreviewed input').check();
    const questions = page.locator('.wow-questions .wow-q');
    await expect(questions).toHaveCount(4);
    await expect(questions.first()).toContainText('Est-ce que l’appli empêche de parler ?');
    await expect(questions.first()).toContainText('Schlosser RW, Wendt O.');
    // LClin-15 : la source est cliquable vers PubMed.
    await expect(questions.first().locator('a')).toHaveAttribute('href', 'https://pubmed.ncbi.nlm.nih.gov/18663100/');
    await expect(questions.nth(1)).toContainText('Drysdale H, van der Meer L, Kagohara D.');
    await page.getByRole('button', { name: /Retour/ }).click();
    await expect(page.locator('#word-of-week')).toBeVisible();
  });
}
