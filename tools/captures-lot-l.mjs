// captures-lot-l.mjs — captures d'écran du lot L, à 390 × 664, pour les planches « avant / après ».
// Ancien outil, fait pour le lot L (fini) : gardé pour refaire l'image de la page « Découvrir », rien d'autre ne l'appelle.
// Outil de travail, jamais servi au navigateur : il n'entre pas dans le cache du service worker.
// Usage :
//   node tools/captures-lot-l.mjs --root <dossier de l'application> --out <dossier de sortie> --tag avant|apres
// Le serveur de test tools/serve.mjs est lancé et arrêté par ce script (port 4180).
import { chromium, webkit } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.CAPTURE_PORT || 4180);
const BASE = `http://127.0.0.1:${PORT}`;

function option(name) {
  const index = process.argv.indexOf(`--${name}`);
  const value = process.argv[index + 1];
  if (index < 0 || !value || value.startsWith('--')) throw new Error(`--${name} manquant`);
  return value;
}

const ROOT = path.resolve(option('root'));
const OUT = path.resolve(option('out'));
const TAG = option('tag');
fs.mkdirSync(OUT, { recursive: true });

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function serve() {
  // Lot AL (A23-35) : un serveur oublié sur ce port montrerait une ancienne application ; on refuse, comme capture-lot-i.mjs.
  if (await fetch(`${BASE}/index.html`).then((r) => r.ok).catch(() => false)) throw new Error(`port ${PORT} déjà occupé : capture refusée`);
  const child = spawn(process.execPath, [path.join(ROOT, 'tools', 'serve.mjs')], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', () => {});
  child.stderr.on('data', (data) => process.stderr.write(data));
  for (let i = 0; i < 100; i += 1) {
    try {
      const response = await fetch(`${BASE}/index.html`);
      if (response.ok) return child;
    } catch {}
    await wait(100);
  }
  child.kill();
  throw new Error('serveur de test indisponible');
}

const safeName = (value) => value.replace(/[^a-z0-9-]+/gi, '-').toLowerCase();

async function shot(page, name) {
  await wait(350); // laisse le rendu se stabiliser (polices locales, mise en page)
  const file = path.join(OUT, `${safeName(name)}.png`);
  await page.screenshot({ path: file, fullPage: false });
  console.log(`capture ${TAG} : ${path.basename(file)}`);
  return file;
}

async function newPage(browser, { dark = false, lang = 'fr', clock = null, firstRun = false } = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 664 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: dark ? 'dark' : 'light',
    locale: 'fr-FR',
    timezoneId: 'Africa/Casablanca',
  });
  const page = await context.newPage();
  if (clock) await page.clock.setFixedTime(new Date(clock));
  await page.goto(`${BASE}/`);
  await page.locator('body').waitFor({ timeout: 30_000 });
  // Par défaut on capture l'application déjà installée : l'écran de premier lancement ne doit pas
  // couvrir l'accueil. Les captures « premier lancement » se font avec firstRun: true.
  if (!firstRun) await setSetting(page, 'onboardingDone', true);
  if (lang !== 'fr') await setSetting(page, 'lang', lang);
  if (!firstRun || lang !== 'fr') {
    if (clock) await page.clock.setFixedTime(new Date(clock));
    await page.reload();
  }
  await page.locator(firstRun ? '.onboarding-callout' : '.home-grid .tile-talk').waitFor({ timeout: 30_000 });
  return { context, page };
}

async function setSetting(page, key, value) {
  await page.evaluate(async ([k, v]) => {
    const db = await import(new URL('db.js', location.href).href);
    await db.setSetting(k, v);
  }, [key, value]);
}

async function unlockParent(page) {
  await page.locator('#lock').focus();
  await page.keyboard.down('Space');
  await wait(3100);
  await page.keyboard.up('Space');
  await page.locator('body.parent').waitFor({ timeout: 5000 });
}

async function openSpace(page, id) {
  await page.locator(`#spaces .space-btn[data-space="${id}"]`).click();
}

async function seedUtteranceDays(page, days) {
  await page.evaluate(async (nbDays) => {
    const db = await import(new URL('db.js', location.href).href);
    const pad = (n) => String(n).padStart(2, '0');
    const entries = [];
    // Dates calculées en UTC sur une base fixe : la capture reste la même quel que soit le jour réel.
    const base = Date.UTC(2026, 11, 8);
    for (let i = 0; i < nbDays; i += 1) {
      const d = new Date(base - i * 86400000);
      const day = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
      const ts = d.getTime() + 10 * 3600 * 1000;
      entries.push({
        id: `u-${ts}-${(i + 1).toString(16).padStart(8, '0')}`,
        ts, day, wordIds: ['manger'],
        source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:accueil', session: null,
      });
    }
    await db.putUtteranceLogs(entries);
  }, days);
}

async function openCalm(page) {
  const calm = page.locator('#calm');
  if (await calm.isVisible()) {
    await calm.click();
    return;
  }
  await page.locator('#kid-pause').click();
  await page.locator('.kid-request-calm').click();
}

async function captureWith(browser, options, name, action, ready) {
  const { context, page } = await newPage(browser, options);
  try {
    if (action) await action(page);
    if (ready) await page.locator(ready).first().waitFor({ timeout: 15_000 });
    return await shot(page, name);
  } finally {
    await context.close();
  }
}

async function run(tag, browser) {
  const files = [];
  const push = (file) => { if (file) files.push(file); };
  // « avant » = l'application telle qu'elle était avant le lot L. Les écrans créés par le lot
  // (carte Pause, coche du jeu, « Sur moi », deux coches, Découvrir) n'y existent pas : on ne les
  // capture que pour « après ».
  const after = tag === 'apres';
  const light = { dark: false };
  const dark = { dark: true };
  const morning = '2026-12-08T08:30:00';
  const evening = '2026-12-08T20:30:00';

  // Accueil, matin et soir.
  push(await captureWith(browser, { ...light, clock: morning }, 'accueil-matin-clair'));
  push(await captureWith(browser, { ...dark, clock: morning }, 'accueil-matin-sombre'));
  push(await captureWith(browser, { ...light, clock: evening }, 'accueil-soir-clair'));
  push(await captureWith(browser, { ...dark, clock: evening }, 'accueil-soir-sombre'));

  // Parler.
  push(await captureWith(browser, light, 'parler-clair', async (page) => {
    await page.locator('.home-grid .tile-talk').click();
  }, 'main .grid button.card'));
  push(await captureWith(browser, dark, 'parler-sombre', async (page) => {
    await page.locator('.home-grid .tile-talk').click();
  }, 'main .grid button.card'));
  push(await captureWith(browser, { ...light, lang: 'ar' }, 'parler-arabe', async (page) => {
    await page.locator('.home-grid .tile-talk').click();
  }, 'main .grid button.card'));

  // Carte Pause plein écran (nouveauté L1).
  if (after) {
    push(await captureWith(browser, light, 'pause-plein-ecran-clair', async (page) => {
      await page.locator('#kid-pause').click();
    }, '.kid-request'));
    push(await captureWith(browser, dark, 'pause-plein-ecran-sombre', async (page) => {
      await page.locator('#kid-pause').click();
    }, '.kid-request'));
  }

  // Jeu de choix avec la coche verte (le vrai composant choiceBoard).
  const choiceSetup = async (page) => {
    await page.evaluate(async () => {
      const { choiceBoard } = await import(new URL('modules/widgets.js', location.href).href);
      const host = document.createElement('div');
      host.id = 'lot-l-choice';
      document.getElementById('view').replaceChildren(host);
      host.append(choiceBoard({
        choices: [{ emoji: '🍎', label: 'Pomme' }, { emoji: '🚗', label: 'Voiture' }],
        cols: 2,
        gameId: 'lot-l-check',
        onAnswer: () => {},
      }));
    });
  };
  push(await captureWith(browser, light, 'jeu-choix-clair', choiceSetup, '#lot-l-choice .choice'));
  if (after) {
    push(await captureWith(browser, light, 'jeu-choix-coche-clair', async (page) => {
      await choiceSetup(page);
      await page.locator('#lot-l-choice .choice').first().click();
    }, '#lot-l-choice .check-dot'));
  }

  // Ma journée, avec deux étapes cochées après le lot.
  push(await captureWith(browser, light, 'ma-journee-clair', async (page) => {
    await openSpace(page, 'routines');
  }, '.sched-check'));
  push(await captureWith(browser, dark, 'ma-journee-sombre', async (page) => {
    await openSpace(page, 'routines');
  }, '.sched-check'));
  if (after) {
    push(await captureWith(browser, { ...light, clock: morning }, 'ma-journee-deux-coches-clair', async (page) => {
      await openSpace(page, 'routines');
      const checks = page.locator('.sched-check:not(.locked)');
      await checks.nth(0).click();
      await wait(250);
      const rest = page.locator('.sched-check:not(.locked)');
      if (await rest.count() > 1) await rest.nth(1).click();
    }, '.sched-check'));
  }

  // Émotions : « Je me sens », intensité, « Sur moi ».
  push(await captureWith(browser, light, 'je-me-sens-clair', async (page) => {
    await openSpace(page, 'emotions');
  }, after ? '.feel-circle' : null));
  push(await captureWith(browser, dark, 'je-me-sens-sombre', async (page) => {
    await openSpace(page, 'emotions');
  }, after ? '.feel-circle' : null));
  push(await captureWith(browser, { ...light, lang: 'ar' }, 'je-me-sens-arabe', async (page) => {
    await openSpace(page, 'emotions');
  }, after ? '.feel-circle' : null));
  if (after) {
    push(await captureWith(browser, light, 'un-peu-beaucoup-clair', async (page) => {
      await openSpace(page, 'emotions');
      await page.locator('.feel-circle[data-feeling="triste"]').click();
      // La rangée « un peu / beaucoup » est sous les cinq ronds : on la fait venir à l'écran.
      // Trois rangées existent (une par intention) : on vise celle qui est visible après le toucher.
      await page.locator('.feel-intensity').filter({ visible: true }).first().scrollIntoViewIfNeeded();
    }, '.feel-intensity'));
    push(await captureWith(browser, light, 'sur-moi-clair', async (page) => {
      await setSetting(page, 'aboutMe', {
        prenom: 'Sami', age: '7 ans', oui: 'oui (pouce en haut)', non: 'non (main à plat)',
        aime: 'les bulles', aimePas: 'le bruit du sèche-mains', calme: 'un câlin',
        besoins: 'boire souvent', appeler: 'Maman',
      });
      await page.reload();
      await page.locator('.home-grid .tile-talk').waitFor({ timeout: 30_000 });
      await openSpace(page, 'emotions');
      await page.locator('.about-me-open').click();
    }, '.about-me-sheet'));
  }

  // Coin calme. « Après », les sons doux passent par Web Audio (Chromium) ; « avant », la même
  // vue existe mais sans sons.
  push(await captureWith(browser, light, 'coin-calme-clair', openCalm, after ? '.calm-close' : '.calm-block'));
  if (after) {
    const soundBrowser = await chromium.launch();
    try {
      const { context, page } = await newPage(soundBrowser, light);
      try {
        await openCalm(page);
        await page.locator('.calm-close').waitFor({ timeout: 15_000 });
        const rain = page.getByRole('button', { name: /Pluie/ });
        if (await rain.count()) await rain.click();
        push(await shot(page, 'coin-calme-sons-clair'));
      } finally {
        await context.close();
      }
    } finally {
      await soundBrowser.close();
    }
  }
  push(await captureWith(browser, dark, 'coin-calme-sombre', openCalm, after ? '.calm-close' : '.calm-block'));

  // Progrès (mode parent) : un chiffre, une comparaison, une courbe.
  const progressSetup = async (page) => {
    await page.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
    await seedUtteranceDays(page, 14);
    await unlockParent(page);
    await openSpace(page, 'progress');
  };
  push(await captureWith(browser, { ...light, clock: morning }, 'progres-clair', progressSetup, after ? '.week-card' : null));
  push(await captureWith(browser, { ...dark, clock: morning }, 'progres-sombre', progressSetup, after ? '.week-card' : null));
  if (after) {
    // La courbe est plus bas : on fait défiler pour la montrer dans une capture à 390 × 664.
    push(await captureWith(browser, { ...light, clock: morning }, 'progres-courbe-clair', async (page) => {
      await progressSetup(page);
      await page.locator('.week-card').scrollIntoViewIfNeeded();
    }, '.week-card'));
  }

  // Premier lancement.
  push(await captureWith(browser, { ...light, firstRun: true }, 'premier-lancement-clair', async (page) => {}, '.onboarding-callout'));
  push(await captureWith(browser, { ...dark, firstRun: true }, 'premier-lancement-sombre', async (page) => {}, '.onboarding-callout'));

  fs.writeFileSync(path.join(OUT, `manifeste-${tag}.json`), JSON.stringify(files, null, 2));
  return files;
}

async function runDecouvrir(browser) {
  const files = [];
  for (const [name, url] of [['decouvrir-francais', '/decouvrir/'], ['decouvrir-arabe', '/decouvrir/ar/']]) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
      locale: 'fr-FR', colorScheme: 'light',
    });
    const page = await context.newPage();
    try {
      await page.goto(`${BASE}${url}`);
      await page.locator('.d-hero').waitFor({ timeout: 15_000 });
      files.push(await shot(page, name));
    } finally {
      await context.close();
    }
  }
  return files;
}

const server = await serve();
process.on('exit', () => server.kill()); // même si le navigateur ne démarre pas
const browser = await webkit.launch();
let exitCode = 0;
try {
  const files = await run(TAG, browser);
  if (TAG === 'apres') files.push(...await runDecouvrir(browser));
  console.log(`${files.length} captures écrites dans ${OUT}`);
} catch (error) {
  console.error('capture interrompue :', error);
  exitCode = 1;
} finally {
  await browser.close();
  server.kill();
}
process.exit(exitCode);
