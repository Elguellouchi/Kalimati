// Lot AC — 5 captures par langue (français, arabe) et par appareil, pour les fiches des stores.
// Données d'exemple seulement : aucun prénom réel, aucune photo d'enfant.
import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'store-shots');
const TALK = '.home-grid .tile-talk';
const cards = (page) => page.locator('main .grid button.card').filter({ visible: true });

async function setSetting(page, key, value) {
  await page.evaluate(async ([k, v]) => {
    const db = await import(new URL('db.js', location.href).href);
    await db.setSetting(k, v);
  }, [key, value]);
}

async function start(page, lang) {
  // Heure fixe 10 h (Casablanca) : « Matin » partout, pas de bandeau « Bonne nuit ».
  // 11.18 : jour fixe, le vendredi 25 décembre 2026, comme les images publiques de la 11.12. Sinon « Cette semaine » change selon le jour des images.
  await page.clock.setSystemTime(new Date(Date.UTC(2026, 11, 25, 10, 0, 0)));
  await page.goto('/');
  await expect(page.locator(TALK)).toBeVisible();
  await setSetting(page, 'lang', lang);
  // 11.07 : depuis le Lot AL (A20-04), l'accueil de premier lancement revient tant qu'il n'est pas fini.
  // Les captures montrent l'application en usage : on le marque fini, comme un parent qui l'a terminé.
  await setSetting(page, 'onboardingDone', true);
  await setSetting(page, 'onboardingPending', false);
  await page.reload();
  await expect(page.locator(TALK)).toBeVisible();
}

async function openSpace(page, id) {
  await page.locator(`#spaces .space-btn[data-space="${id}"]`).click();
}

async function unlockParent(page) {
  await page.locator('#lock').focus();
  await page.keyboard.down('Space');
  await page.waitForTimeout(3100);
  await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
}

async function seedDays(page, days) {
  await page.evaluate(async (nb) => {
    const db = await import(new URL('db.js', location.href).href);
    const pad = (n) => String(n).padStart(2, '0');
    const words = ['je-veux', 'encore', 'aide-moi', 'fini', 'oui', 'non', 'bonjour', 'viens-jouer'];
    const entries = [];
    const today = new Date();
    for (let i = 0; i < nb; i += 1) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const count = (i < 7 ? 6 : 3) + ((i * 7) % 3); // un peu plus cette semaine que la précédente
      for (let k = 0; k < count; k += 1) {
        const ts = d.getTime() + (9 + k) * 3600 * 1000;
        entries.push({ id: `u-${ts}-${i}${k}a1b2c3`, ts, day, wordIds: [`c-base-${words[(i + k) % words.length]}`], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:exemple', session: null });
      }
    }
    await db.putUtteranceLogs(entries);
  }, days);
}

async function shot(page, testInfo, lang, name) {
  // Google Play : le numéro de version (« Kalimati v11.12 · … », views-home.js:178) se voit sur l'accueil des tablettes.
  // On le cache sans déplacer le reste de l'écran, pour ne pas montrer une version qui sera vite dépassée.
  await page.addStyleTag({ content: '.app-version { visibility: hidden !important; }' });
  const dir = path.join(OUT, testInfo.project.name, lang);
  mkdirSync(dir, { recursive: true });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(dir, `${name}.png`), animations: 'disabled' });
}

for (const lang of ['fr', 'ar']) {
  test(`${lang} — 01 accueil`, async ({ page }, testInfo) => {
    await start(page, lang);
    await shot(page, testInfo, lang, '01-accueil');
  });

  test(`${lang} — 02 parler`, async ({ page }, testInfo) => {
    await start(page, lang);
    await page.locator(TALK).dispatchEvent('click');
    await expect(cards(page).first()).toBeVisible();
    // 11.07 : une vraie phrase, « Je veux » puis le premier mot de l'onglet Jouer (4e onglet, FR et AR). Pas Manger : la 3e ligne montre « Mcdo », une marque.
    await cards(page).first().click();
    await page.waitForTimeout(500);
    await page.locator('.tab[data-cat]').filter({ visible: true }).nth(3).click();
    await page.waitForTimeout(700);
    await cards(page).first().click();
    await page.waitForTimeout(500);
    await shot(page, testInfo, lang, '02-parler');
  });

  test(`${lang} — 03 ma journee`, async ({ page }, testInfo) => {
    await start(page, lang);
    await openSpace(page, 'routines');
    await shot(page, testInfo, lang, '03-ma-journee');
  });

  test(`${lang} — 04 emotions`, async ({ page }, testInfo) => {
    await start(page, lang);
    await openSpace(page, 'emotions');
    await shot(page, testInfo, lang, '04-emotions');
  });

  test(`${lang} — 05 progres`, async ({ page }, testInfo) => {
    await start(page, lang);
    await seedDays(page, 14);
    await unlockParent(page);
    await openSpace(page, 'progress');
    await page.waitForTimeout(800);
    // Carte « Cette semaine » : le graphique plutôt que la feuille vide du rendez-vous.
    await page.locator('.week-card').first().evaluate((node) => node.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(1200);
    await shot(page, testInfo, lang, '05-progres');
  });
}
