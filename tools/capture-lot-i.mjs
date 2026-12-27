// Capture des écrans du lot I, à comparer aux images validées (dossier de référence, lecture seule).
// Sortie : <KALIMATI_CAPTURE_OUT, sinon le dossier temporaire de l'ordinateur>/<ID>-reel.png ; une capture ratée se termine par
// « -ECHEC.png » et l'outil finit en erreur (Lot AL, A23-34).
// 390 × 844, WebKit iPhone 13, thème doux, français, sauf mention contraire (X09 arabe, X10 Doux sombre).
import { webkit, devices } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.KALIMATI_CAPTURE_OUT || path.join(tmpdir(), 'kalimati-captures-lot-I');
const PORT = Number(process.env.KALIMATI_CAPTURE_PORT || 5215);
// Lot J bis : la même capture peut tourner en clair ou en sombre, avec un suffixe lisible.
const SCHEME = process.env.KALIMATI_CAPTURE_SCHEME === 'dark' ? 'dark' : 'light';
const LABEL = process.env.KALIMATI_CAPTURE_LABEL || 'reel';
const BASE = `http://127.0.0.1:${PORT}`;
const only = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });

// Un serveur oublié sur ce port servirait un ancien arbre : on refuse de démarrer dans ce cas.
try {
  const probe = await fetch(`http://127.0.0.1:${PORT}/index.html`);
  if (probe.ok) throw new Error(`port ${PORT} déjà occupé : capture refusée`);
} catch (error) {
  if (String(error?.message || '').includes('déjà occupé')) throw error;
}
const server = spawn(process.execPath, ['tools/serve.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stdout.on('data', (chunk) => process.stdout.write(`[serveur] ${chunk}`));
server.stderr.on('data', (chunk) => process.stdout.write(`[serveur] ${chunk}`));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitServer() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`${BASE}/index.html`);
      if (res.ok) return;
    } catch { /* pas encore */ }
    await sleep(250);
  }
  throw new Error('serveur de capture indisponible');
}

process.on('exit', () => server.kill()); // le serveur s'arrête même si le navigateur ne démarre pas ou si une étape casse tout
const browser = await webkit.launch();
const context = await browser.newContext({
  ...devices['iPhone 13'],
  viewport: { width: 390, height: 844 },
  locale: 'fr-FR',
});
await context.addInitScript(() => {
  try {
    localStorage.setItem('kalimati-theme', 'doux');
    localStorage.setItem('kalimati-theme-migrated', 'i1');
  } catch { /* stockage indisponible */ }
});
const page = await context.newPage();
page.setDefaultTimeout(12000);
if (SCHEME === 'dark') await page.emulateMedia({ colorScheme: 'dark' });

// 11.07 (réponse 69) : l'encart « Mot de la semaine » est caché sans fiche relue ; ces deux captures simulent une relecture.
const ficheRelue = () => page.route('**/contenu/mot-semaine.json', async (route) => {
  const reponse = await route.fetch();
  await route.fulfill({ response: reponse, json: (await reponse.json()).map((fiche) => ({ ...fiche, relecteur: 'Relecteur' })) });
});

async function reset(extra = {}) {
  await page.goto(`${BASE}/`, { waitUntil: 'load' });
  // Laisser le premier démarrage finir avant d’écrire les réglages : sinon l’initialisation
  // du lexique réécrit « onlyReviewed » après nous (constaté sur les captures E02/E03/E04).
  // L’ouverture « premier lancement » (P20) garde son ordre d’écriture : elle veut zéro carte.
  if (extra.onboardingDone !== false) {
    await page.locator('#spaces').waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(400);
  }
  await page.evaluate(async (values) => {
    const db = await import('/db.js');
    await db.setSetting('profile', { name: 'Sami', age: 5, father: 'Papa', mother: 'Maman', sister: 'Lina', city: 'Casablanca', psy: '' });
    await db.setSetting('onboardingDone', true);
    await db.setSetting('lang', 'fr');
    await db.setSetting('cols', 3);
    // Chaque capture repart d'un enfant sans mode étude ; E16 le rallume exprès.
    await db.setSetting('studyMode', false);
    // Une famille installée depuis longtemps a coché « tous les mots » : sans ce réglage,
    // la première ouverture d'un téléphone neuf n'affiche que les mots relus et la grille
    // des captures ne ressemble plus aux maquettes (E02, E03, E04).
    await db.setSetting('onlyReviewed', false);
    // Chaque capture repart avec le panneau parent refermé : une étape qui ouvre le hub
    // ne doit pas laisser la barre ouverte dans les captures suivantes.
    localStorage.setItem('kalimati-pb-open', '0');
    for (const [key, value] of Object.entries(values)) await db.setSetting(key, value);
  }, extra);
  await page.reload({ waitUntil: 'load' });
  await page.locator('#spaces').waitFor({ state: 'visible' });
  // setupLock() arrive en fin d'initialisation : le cadenas n'a ses écouteurs
  // qu'une fois ses deux pastilles posées. On attend ce repère avant d'appuyer.
  // À la première ouverture, la coquille d'accueil n'a pas encore le cadenas.
  if (extra.onboardingDone !== false) await page.locator('#lock .lock-off').waitFor({ state: 'attached' });
  await page.waitForTimeout(300);
}

// L'appui long est écouté en pointerdown/pointerup (modules/parent-lock.js).
// Le clavier WebKit ne déclenche pas toujours le minuteur dans ce contexte :
// on envoie donc l'appui tactile synthétique, comme un vrai doigt posé 3 s.
async function unlock() {
  await page.bringToFront();
  const lock = page.locator('#lock');
  await lock.dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0 });
  await page.waitForTimeout(3300);
  await lock.dispatchEvent('pointerup', { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0 });
  await page.locator('body.parent').waitFor({ timeout: 6000 });
}

async function space(id) {
  await page.locator(`#spaces .space-btn[data-space="${id}"]`).click();
  await page.waitForTimeout(500);
}

async function openHub() {
  const toggle = page.locator('#pb-toggle');
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await page.locator('.hub-section').first().waitFor();
}

async function hubSection(id) {
  await openHub();
  const section = page.locator(`details[data-hub="${id}"]`);
  if (!(await section.evaluate((el) => el.open))) await section.locator('summary').click();
  await page.waitForTimeout(350);
}

// Le bloc « Voix amazighes » est un repliant de l'écran Progrès (dashboard), pas un écran séparé.
async function openAmazighVoices() {
  await space('progress');
  await page.waitForTimeout(800);
  const box = page.locator('details.card-box').filter({ hasText: 'Voix amazighes' }).first();
  await box.scrollIntoViewIfNeeded();
  if (!(await box.evaluate((el) => el.open))) await box.locator('summary').first().click();
  await page.waitForTimeout(1000);
  return box;
}

async function shot(id, scrollSelector = null) {
  if (scrollSelector) {
    await page.locator(scrollSelector).first().scrollIntoViewIfNeeded().catch(() => {});
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, `${id}-${LABEL}.png`) });
  console.log(`OK ${id}`);
}

// ---------- Lot I8/I9 : écrans professionnels et états spéciaux ----------
// Cinq dossiers vides, comme la maquette T02 (aucune fiche reçue : la liste reste honnête).
async function seedCabinet() {
  await page.evaluate(async () => {
    const db = await import('/db.js');
    const old = await db.getAllFollowups();
    for (const record of old) await db.deleteFollowup(record.code);
    const people = [['K-248', '6 ans'], ['K-251', '4 ans'], ['K-257', '8 ans'], ['K-262', '5 ans'], ['K-270', '7 ans']];
    for (const [code, age] of people) {
      await db.putFollowup({
        code,
        label: `${code} · ${age}`,
        emoji: '🦊',
        createdDay: '2026-12-01',
        updatedDay: null,
        snapshots: [],
      });
    }
  });
}
async function openCabinet() {
  await page.locator('.home-therapist').first().dispatchEvent('click');
  await page.locator('.screen.cabinet').waitFor({ state: 'visible', timeout: 8000 });
  await page.waitForTimeout(700);
}
async function openDetails(text) {
  const box = page.locator('details.card-box').filter({ hasText: text }).first();
  await box.scrollIntoViewIfNeeded();
  if (!(await box.evaluate((el) => el.open))) await box.locator('summary').first().click();
  await page.waitForTimeout(500);
  return box;
}

// Chaque étape est indépendante : un échec est noté, jamais fatal.
const steps = {
  async E01() { await reset(); await shot('E01'); },
  async E02() { await reset(); await space('talk'); await shot('E02'); },
  async E03() {
    await reset(); await space('talk');
    // Maquette E03 : trois cartes dans la phrase. Les cartes de départ n'ont pas de « Plus »
    // (et changer les données est interdit) : on construit une vraie demande avec trois cartes livrées.
    const pick = async (category, word) => {
      await page.locator(`.talk-cat[data-cat="${category}"]`).first().dispatchEvent('click');
      await page.waitForTimeout(300);
      await page.locator('main .grid button.card').filter({ hasText: word }).first().dispatchEvent('click');
      await page.waitForTimeout(400);
    };
    await pick('base', "S'il te plaît");
    await pick('actions', 'Manger');
    await pick('manger', 'Chips');
    // La rangée de suggestions vit au bas de la zone qui défile. On la remonte pour
    // montrer, dans la même image, la phrase de la barre et les trois mots proposés.
    await page.evaluate(() => {
      const board = document.querySelector('.talk > .board-scroll');
      if (board) board.scrollTop = board.scrollHeight;
    });
    await page.waitForTimeout(500);
    await shot('E03');
  },
  async E04() { await reset(); await unlock(); await space('talk'); await shot('E04'); },
  async E05() { await reset(); await space('session'); await shot('E05'); },
  async E06() { await reset(); await space('session'); await page.locator('.kid-tile').first().click(); await page.waitForTimeout(700); await shot('E06'); },
  async E07() {
    await reset(); await space('session');
    await page.locator('.kid-tile').first().dispatchEvent('click'); await page.waitForTimeout(900);
    await page.locator('.goal-row').first().dispatchEvent('click'); await page.waitForTimeout(1100);
    await shot('E07');
  },
  async E08() {
    await reset(); await space('session');
    await page.locator('.kid-tile').first().dispatchEvent('click'); await page.waitForTimeout(900);
    await page.locator('.goal-row').first().dispatchEvent('click'); await page.waitForTimeout(1100);
    const choices = page.locator('.choice');
    const count = await choices.count();
    for (let i = 0; i < Math.min(count, 4); i += 1) {
      await choices.nth(i).dispatchEvent('click').catch(() => {});
      await page.waitForTimeout(900);
      if (await page.locator('.feedback').count()) break;
    }
    await shot('E08');
  },
  async E09() { await reset(); await space('routines'); await shot('E09'); },
  async E10() { await reset(); await space('emotions'); await shot('E10'); },
  async E11() {
    // La tuile « Studio des émotions » n'apparaît qu'en mode adulte.
    await reset(); await unlock(); await space('emotions');
    await page.locator('.screen .section-tile').filter({ hasText: /studio/i }).first().dispatchEvent('click');
    // Le studio s'ouvre directement sur « Les visages » (E11).
    await page.waitForTimeout(1200);
    await shot('E11');
  },
  async E12() {
    await reset(); await page.locator('#calm').click(); await page.waitForTimeout(700);
    await page.locator('.calm-overlay button').filter({ hasText: /commencer/i }).first().dispatchEvent('click');
    await page.waitForTimeout(1200);
    await shot('E12');
  },
  async E13() {
    // Le bouton de pause a rejoint la section « Grille et cartes » du hub (I6).
    await reset(); await unlock(); await openHub(); await hubSection('grille');
    await page.locator('#pause').dispatchEvent('click');
    await page.waitForTimeout(900);
    await shot('E13');
  },
  async E14() {
    await reset();
    const lock = page.locator('#lock');
    const box = await lock.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(1400);
    await shot('E14');
    await page.mouse.up();
  },
  async E15() {
    // E15 : fiche du mot de la semaine. L'aperçu non relu s'ouvre sur choix explicite de l'adulte.
    await ficheRelue(); await reset(); await unlock();
    const box = page.locator('#word-of-week');
    await box.scrollIntoViewIfNeeded();
    const check = box.locator('.wow-unreviewed input[type="checkbox"]').first();
    if (await check.count()) await check.check().catch(() => {});
    await page.waitForTimeout(900);
    await shot('E15', '#word-of-week');
  },
  async E16() { await reset({ studyMode: true }); await shot('E16'); },
  async E17() {
    // E17 : fiche des voix amazighes, en mode enfant, sans réseau.
    await reset({ lang: 'shi' });
    await page.waitForTimeout(12000);
    await page.locator('#amz-open').first().dispatchEvent('click').catch(() => {});
    await page.waitForTimeout(1800);
    await shot('E17');
  },
  async P01() { await reset(); await unlock(); await shot('P01'); },
  async P02() { await reset(); await unlock(); await openHub(); await shot('P02'); },
  async P03() {
    await reset(); await unlock(); await space('talk');
    await page.locator('main .grid button.card').nth(2).dispatchEvent('click');
    await page.waitForTimeout(900);
    await shot('P03');
  },
  async P04() { await reset(); await unlock(); await hubSection('profil'); await shot('P04', 'details[data-hub="profil"]'); },
  async P05() { await reset(); await unlock(); await hubSection('profil'); await shot('P05', 'details[data-hub="profil"]'); },
  async P06() { await reset(); await unlock(); await hubSection('sauvegarde'); await shot('P06', 'details[data-hub="sauvegarde"]'); },
  async P07() { await reset(); await unlock(); await hubSection('sauvegarde'); await shot('P07', 'details[data-hub="sauvegarde"]'); },
  async P08() { await reset(); await unlock(); await space('progress'); await page.waitForTimeout(900); await shot('P08'); },
  async P09() { await reset(); await unlock(); await space('progress'); await page.waitForTimeout(900); await page.locator('.pg-tab').filter({ hasText: 'Objectifs' }).click(); await page.waitForTimeout(700); await shot('P09'); },
  async P10() {
    await reset(); await unlock(); await space('progress');
    await page.getByRole('button', { name: 'Ouvrir Mots dits', exact: true }).click().catch(() => {});
    await page.waitForTimeout(900);
    await shot('P10');
  },
  async P11() { await reset(); await unlock(); await space('progress'); await page.waitForTimeout(900); await page.locator('.pg-tab').filter({ hasText: 'Lexique' }).click(); await page.waitForTimeout(1200); await shot('P11'); },
  async P12() {
    // P12 : « Vos questions » s'ouvre depuis la fiche du mot de la semaine.
    await ficheRelue(); await reset(); await unlock();
    const box = page.locator('#word-of-week');
    await box.scrollIntoViewIfNeeded();
    const check = box.locator('.wow-unreviewed input[type="checkbox"]').first();
    if (await check.count()) await check.check().catch(() => {});
    const open = box.getByRole('button', { name: /Vos questions/ }).first();
    await open.scrollIntoViewIfNeeded().catch(() => {});
    await open.dispatchEvent('click');
    await page.waitForTimeout(900);
    await shot('P12');
  },
  async P13() {
    // P13 : réglage adulte des voix amazighes, ouvert depuis Progrès.
    await reset(); await unlock(); await space('progress');
    await page.waitForTimeout(1000);
    const open = page.getByRole('button', { name: 'Ouvrir la fiche voix amazighes' }).first();
    await open.scrollIntoViewIfNeeded().catch(() => {});
    await open.dispatchEvent('click').catch(() => {});
    await page.waitForTimeout(1200);
    await shot('P13');
  },
  async P14() {
    // Fiche de réglage A4 : le bouton ouvre la feuille imprimable.
    await reset(); await unlock(); await hubSection('partage');
    await page.locator('#setting-sheet-btn').dispatchEvent('click').catch(() => {});
    await page.waitForTimeout(900); await shot('P14');
  },
  async P15() {
    await reset(); await unlock(); await hubSection('partage');
    await page.locator('#share-grid-btn').dispatchEvent('click').catch(() => {});
    await page.waitForTimeout(900); await shot('P15', '#share-link-box');
  },
  async P16() {
    await reset(); await unlock(); await hubSection('partage');
    await page.locator('#qr-send-btn').dispatchEvent('click').catch(() => {});
    await page.waitForTimeout(1200); await shot('P16');
  },
  async P17() {
    await reset(); await unlock(); await hubSection('partage');
    await page.locator('#qr-receive-btn').dispatchEvent('click').catch(() => {});
    await page.waitForTimeout(1200); await shot('P17');
  },
  async P18() { await reset(); await unlock(); await hubSection('apparence'); await shot('P18', 'details[data-hub="apparence"]'); },
  async P19() { await reset(); await page.locator('#btn-lang').click(); await page.waitForTimeout(600); await shot('P19'); },
  // Premier lancement : l'encart « Bienvenue » ne s'affiche que si aucune grille n'existe.
  // reset doit donc oublier la migration v3, la mise en veille et un éventuel brouillon.
  'P20-1': async () => {
    await reset({ onboardingDone: false, seeded: false, v3migrated: false, onboardingLaterAt: 0, onboardingDraft: null });
    await page.locator('.onboarding-callout').waitFor({ state: 'visible', timeout: 8000 });
    await shot('P20-1');
  },
  'P20-2': async () => {
    await reset({ onboardingDone: false, seeded: false, v3migrated: false, onboardingLaterAt: 0, onboardingDraft: null });
    await page.locator('.onboarding-start').click();
    await page.locator('.onboarding-lang').first().waitFor({ state: 'visible' });
    await page.waitForTimeout(500);
    await shot('P20-2');
  },
  'P20-3': async () => {
    await reset({ onboardingDone: false, seeded: false, v3migrated: false, onboardingLaterAt: 0, onboardingDraft: null });
    await page.locator('.onboarding-start').click();
    await page.locator('.onboarding-lang').first().waitFor({ state: 'visible' });
    // Étape 1 : choisir le français fait passer directement aux mots.
    await page.locator('.onboarding-lang[data-onb-lang="fr"]').click();
    await page.locator('.onboarding-word').first().waitFor({ state: 'visible' });
    for (const word of ['manger', 'toilettes', 'fini']) {
      await page.locator('.onboarding-word').filter({ hasText: new RegExp(word, 'i') }).first().click().catch(() => {});
    }
    await page.waitForTimeout(500);
    await shot('P20-3');
  },
  'P20-4': async () => {
    await reset({ onboardingDone: false, seeded: false, v3migrated: false, onboardingLaterAt: 0, onboardingDraft: null });
    await page.locator('.onboarding-start').click();
    await page.locator('.onboarding-lang').first().waitFor({ state: 'visible' });
    await page.locator('.onboarding-lang[data-onb-lang="fr"]').click();
    await page.locator('.onboarding-word').first().waitFor({ state: 'visible' });
    for (const word of ['manger', 'toilettes', 'fini']) {
      await page.locator('.onboarding-word').filter({ hasText: new RegExp(word, 'i') }).first().click().catch(() => {});
    }
    await page.locator('.onboarding-next').first().click();
    await page.locator('.onboarding-finish').waitFor({ state: 'visible' });
    await page.waitForTimeout(500);
    await shot('P20-4');
  },
  // ---------- Lot I8/I9 : écrans professionnels et états spéciaux ----------

  async T01() { await reset(); await unlock(); await openCabinet(); await shot('T01'); },
  // T02 : la maquette montre l'en-tête « Cabinet » ; on ne fait pas défiler la liste.
  async T02() { await reset(); await unlock(); await seedCabinet(); await openCabinet(); await shot('T02'); },
  async T03() {
    await reset(); await unlock(); await seedCabinet(); await openCabinet();
    await page.locator('.cab-patient').first().dispatchEvent('click');
    await page.waitForTimeout(800);
    await shot('T03');
  },
  async T04() {
    await reset();
    await page.locator('.tile-clinic').first().dispatchEvent('click');
    await page.locator('.clinic-hub').waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForTimeout(600);
    await shot('T04');
  },
  async T05() {
    await reset();
    await page.locator('.tile-clinic').first().dispatchEvent('click');
    await page.locator('.clinic-hub').waitFor({ state: 'visible', timeout: 8000 });
    await page.locator('.clinic-tile').filter({ hasText: /stop/i }).first().dispatchEvent('click');
    await page.waitForTimeout(900);
    await shot('T05');
  },
  async T06() {
    // T06 : parcours orthophonique en chronologie, ouvert depuis Progrès.
    await reset(); await unlock(); await space('progress');
    await page.waitForTimeout(1200);
    const open = page.getByRole('button', { name: 'Voir le parcours' }).first();
    await open.scrollIntoViewIfNeeded().catch(() => {});
    await open.dispatchEvent('click').catch(() => {});
    await page.waitForTimeout(1200);
    await shot('T06');
  },
  async T07() {
    // T07 : écran Réseau — mode équipe, ouvert depuis le repliant Réseau.
    await reset(); await unlock(); await space('progress'); await page.waitForTimeout(1400);
    // On vise le vrai bouton (le repliant peut contenir plusieurs blocs qui parlent du réseau).
    const button = page.locator('#network-open').first();
    await button.scrollIntoViewIfNeeded().catch(() => {});
    const details = button.locator('xpath=ancestor::details[1]');
    if (await details.count() && !(await details.evaluate((el) => el.open))) {
      await details.locator('summary').first().click();
      await page.waitForTimeout(400);
    }
    await button.dispatchEvent('click');
    await page.waitForTimeout(1500);
    await shot('T07');
  },
  async T08() {
    // T08 : écran Synchronisation — état et file, ouvert depuis Progrès.
    await reset(); await unlock(); await space('progress'); await page.waitForTimeout(1400);
    const open = page.getByRole('button', { name: 'Ouvrir l’écran Synchronisation' }).first();
    await open.scrollIntoViewIfNeeded().catch(() => {});
    await open.dispatchEvent('click').catch(() => {});
    await page.waitForTimeout(1200);
    await shot('T08');
  },
  // T09/T10 : l'entrée « Console » n'est plus dans le hub. On monte le vrai écran, sans données inventées.
  async T09() {
    await reset(); await unlock();
    await page.evaluate(async () => {
      const db = await import('/db.js');
      const { sha256Hex } = await import('/modules/cloud-sync.js');
      await db.setSetting('superAdminKeyHash', await sha256Hex('kalimati-console-test'));
      const admin = await import('/modules/admin-beta.js');
      document.getElementById('view').replaceChildren(admin.superAdminScreen({ openScreen: () => {} }));
    });
    await page.waitForTimeout(900);
    await shot('T09');
  },
  async T10() {
    await reset(); await unlock();
    await page.evaluate(async () => {
      const db = await import('/db.js');
      const { sha256Hex } = await import('/modules/cloud-sync.js');
      await db.setSetting('superAdminKeyHash', await sha256Hex('kalimati-console-test'));
      const admin = await import('/modules/admin-beta.js');
      document.getElementById('view').replaceChildren(admin.superAdminScreen({ openScreen: () => {} }));
    });
    await page.waitForTimeout(700);
    await page.locator('input[type="password"]').first().fill('kalimati-console-test');
    await page.getByRole('button', { name: /Déverrouiller la Console/ }).click().catch(() => {});
    await page.waitForTimeout(1200);
    await shot('T10');
  },
  async X01() {
    await reset();
    // Laisse le service worker terminer son précache, puis coupe le réseau.
    await page.waitForTimeout(4000);
    await context.setOffline(true);
    await page.reload({ waitUntil: 'load' }).catch(() => {});
    await page.waitForTimeout(1200);
    await shot('X01');
    await context.setOffline(false);
  },
  // X02 : le squelette du tableau de bord ne vit que le temps du chargement local.
  // On attend le squelette du Progrès lui-même (.pg-skel), pas celui du module en cours d'import,
  // puis on capture tout de suite.
  async X02() {
    await reset(); await unlock();
    // Le squelette disparaît en quelques millisecondes sur un petit jeu d'essais.
    // On retarde seulement la fin des transactions IndexedDB de cet écran (jamais les données),
    // pour photographier le vrai squelette que voit une famille sur un téléphone lent.
    await page.evaluate(() => {
      const proto = IDBDatabase.prototype;
      const original = proto.transaction;
      if (typeof original === 'function' && !original.__slowTx) {
        const slow = function (...args) {
          const tx = original.apply(this, args);
          if (!window.__slowTx) return tx;
          return new Proxy(tx, {
            get(target, prop) {
              if (prop === 'oncomplete' || prop === 'onerror' || prop === 'onabort') return target[prop];
              const value = target[prop];
              return typeof value === 'function' ? value.bind(target) : value;
            },
            set(target, prop, value) {
              if (prop === 'oncomplete') {
                target.oncomplete = () => setTimeout(value, 5000);
                return true;
              }
              target[prop] = value;
              return true;
            },
          });
        };
        slow.__slowTx = true;
        proto.transaction = slow;
      }
      window.__slowTx = true;
    });
    await page.locator('#spaces .space-btn[data-space="progress"]').click();
    await page.locator('.pg-skel[aria-busy="true"]').waitFor({ timeout: 5000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, `X02-${LABEL}.png`) });
    console.log('OK X02');
    await page.evaluate(() => { window.__slowTx = false; });
  },
  // X03 : base du téléphone bloquée. Un contexte neuf casse indexedDB.open avant l'ouverture.
  async X03() {
    const blocked = await browser.newContext({
      ...devices['iPhone 13'],
      viewport: { width: 390, height: 844 },
      locale: 'fr-FR',
    });
    await blocked.addInitScript(() => {
      try { localStorage.setItem('kalimati-theme', 'doux'); localStorage.setItem('kalimati-theme-migrated', 'i1'); } catch { /* rien */ }
      try {
        Object.defineProperty(IDBFactory.prototype, 'open', {
          configurable: true,
          value() { throw new Error('base bloquée pour la capture'); },
        });
      } catch { /* rien */ }
    });
    const p = await blocked.newPage();
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    await p.locator('#spaces').waitFor({ state: 'visible', timeout: 15000 });
    await p.waitForTimeout(1200);
    // Maquette X03 : le bandeau doux se voit chez l'enfant comme chez l'adulte.
    // On reste en mode enfant, comme l'image (barre du bas sans « Réglages parent »).
    await p.locator('#spaces .space-btn[data-space="talk"]').click();
    await p.waitForTimeout(800);
    await p.screenshot({ path: path.join(OUT, `X03-${LABEL}.png`) });
    console.log('OK X03');
    await blocked.close();
  },
  // X04 : une catégorie vidée sur un téléphone neuf, pour voir l'état vide prévu par views.js.
  async X04() {
    const fresh = await browser.newContext({
      ...devices['iPhone 13'],
      viewport: { width: 390, height: 844 },
      locale: 'fr-FR',
    });
    await fresh.addInitScript(() => {
      try { localStorage.setItem('kalimati-theme', 'doux'); localStorage.setItem('kalimati-theme-migrated', 'i1'); } catch { /* rien */ }
    });
    const p = await fresh.newPage();
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    // Laisse le premier démarrage finir : sinon l'ensemencement en cours réécrit les cartes
    // juste après la suppression.
    await p.waitForTimeout(2500);
    await p.evaluate(async () => {
      const db = await import('/db.js');
      await db.setSetting('profile', { name: 'Sami', age: 5, father: 'Papa', mother: 'Maman', sister: 'Lina', city: 'Casablanca', psy: '' });
      await db.setSetting('onboardingDone', true);
      await db.setSetting('seeded', true);
      await db.setSetting('lang', 'fr');
      const cards = await db.getAllCards();
      // En mode adulte, les onglets de grammaire montrent toutes les catégories ensemble :
      // il faut donc vider tout le téléphone pour atteindre l'état « aucune carte » de la maquette.
      for (const card of cards) await db.deleteCard(card.id).catch(() => {});
      await db.setSetting('seeded', true);
    });
    await p.reload({ waitUntil: 'load' });
    await p.locator('#spaces').waitFor({ state: 'visible' });
    // L'écoute du cadenas n'est posée qu'à la fin du démarrage : sans cette attente,
    // l'appui long de 3 s tombe dans le vide sur un contexte neuf.
    await p.waitForTimeout(2500);
    // Maquette X04 : la capture montre la porte parent ouverte (boutons d'ajout visibles).
    const lock = p.locator('#lock');
    await lock.dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0 });
    await p.waitForTimeout(3300);
    await lock.dispatchEvent('pointerup', { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0 });
    await p.locator('body.parent').waitFor({ timeout: 6000 });
    await p.locator('#spaces .space-btn[data-space="talk"]').click();
    await p.waitForTimeout(900);
    await p.screenshot({ path: path.join(OUT, `X04-${LABEL}.png`) });
    console.log('OK X04');
    await fresh.close();
  },
  // X05 : une carte porte une photo abîmée : l'image ne charge pas, la carte reste utilisable
  // et le panneau ambre « Cette image n'est pas dans le téléphone » apparaît.
  async X05() {
    await reset(); await unlock(); await space('talk');
    await page.evaluate(async () => {
      const db = await import('/db.js');
      const { visualKeyOf } = await import('/data.js');
      const cards = await db.getAllCards();
      const card = cards.find((c) => (c.cat || 'base') === 'base');
      if (!card) return;
      const key = visualKeyOf(card);
      // La clé survit au rechargement : sans elle, la photo abîmée resterait pour X09/X10.
      sessionStorage.setItem('__x05VisualKey', key);
      // Une vraie photo de remplacement illisible : c'est le chemin que prend l'image d'une carte.
      const broken = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
      await db.putVisualOverride(key, broken, { source: 'capture', label: card.fr });
    });
    await page.reload({ waitUntil: 'load' });
    await page.locator('#spaces').waitFor({ state: 'visible' });
    await space('talk');
    await page.waitForTimeout(1400);
    await shot('X05');
    // La photo abîmée ne doit pas rester pour les captures suivantes.
    await page.evaluate(async () => {
      const db = await import('/db.js');
      const key = sessionStorage.getItem('__x05VisualKey');
      if (key) await db.deleteVisualOverride(key).catch(() => {});
      sessionStorage.removeItem('__x05VisualKey');
    });
  },
  // X06 : stockage presque plein, estimé par le navigateur (92 %), sans toucher aux vraies données.
  // L'alerte de Progrès ouvre le vrai écran « Stockage ».
  async X06() {
    await reset(); await unlock();
    await page.evaluate(() => {
      const fake = async () => ({ usage: 920 * 1024 * 1024, quota: 1000 * 1024 * 1024 });
      try { Object.defineProperty(navigator.storage, 'estimate', { configurable: true, value: fake }); } catch { /* rien */ }
      try { Object.defineProperty(StorageManager.prototype, 'estimate', { configurable: true, value: fake }); } catch { /* rien */ }
    });
    await space('progress');
    await page.waitForTimeout(1600);
    await page.locator('#storage-warning .storage-open').first().dispatchEvent('click');
    await page.waitForTimeout(1000);
    await shot('X06');
  },
  async X07() {
    await reset();
    await page.evaluate(() => {
      const banner = document.getElementById('update-banner');
      if (banner) banner.hidden = false;
    });
    await page.waitForTimeout(400);
    await shot('X07');
  },
  // X08 : le bloc « Réseau » ouvre la vraie page de contrôle du Socle clinique.
  async X08() {
    await reset(); await unlock(); await space('progress'); await page.waitForTimeout(1400);
    const box = page.locator('details.card-box')
      .filter({ has: page.locator('summary', { hasText: 'Socle Clinique' }) }).first();
    await box.scrollIntoViewIfNeeded();
    if (!(await box.evaluate((el) => el.open))) await box.locator('summary').first().click();
    await page.waitForTimeout(500);
    await box.locator('#socle-open').dispatchEvent('click');
    await page.waitForTimeout(1000);
    await shot('X08');
  },
  // X11 : la grille imprimable réelle, rendue en média « print » (l'écran normal la cache).
  async X11() {
    await reset(); await unlock(); await space('talk');
    await page.evaluate(() => { window.print = () => {}; });
    await page.locator('#print-grid-btn').dispatchEvent('click');
    await page.waitForTimeout(900);
    await page.emulateMedia({ media: 'print' });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, `X11-${LABEL}.png`), fullPage: true });
    await page.emulateMedia({ media: 'screen' });
    console.log('OK X11');
  },
  async X09() { await reset({ lang: 'ar' }); await space('talk'); await shot('X09'); },
  // X10 : le thème Doux en mode sombre (mêmes teintes, texte clair, ambre au lieu du rouge).
  async X10() {
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'no-preference' });
    await reset();
    await page.locator('.screen.home .home-tile').first().waitFor().catch(() => {});
    await page.waitForTimeout(800);
    await shot('X10');
    await page.emulateMedia({ colorScheme: 'light' });
  },
};

const unknown = only.filter((id) => !(id in steps));
const wanted = only.length ? Object.keys(steps).filter((id) => only.includes(id)) : Object.keys(steps);
const failed = [];
try {
  if (unknown.length) throw new Error(`écran(s) inconnu(s) : ${unknown.join(', ')}`);
  await waitServer();
  for (const id of wanted) {
    try {
      await steps[id]();
    } catch (error) {
      failed.push(id);
      console.log(`ECHEC ${id} : ${String(error?.message || error).split('\n')[0]}`);
      await page.screenshot({ path: path.join(OUT, `${id}-${LABEL}-ECHEC.png`) }).catch(() => {});
    }
  }
  console.log(`fin : ${wanted.length - failed.length}/${wanted.length} captures dans ${OUT}`);
  if (failed.length) console.log(`échecs : ${failed.join(', ')}`);
} catch (error) {
  failed.push('lancement');
  console.error(`capture arrêtée : ${error.message}`);
} finally {
  await browser.close();
  server.kill();
}
process.exit(failed.length || !wanted.length ? 1 : 0);
