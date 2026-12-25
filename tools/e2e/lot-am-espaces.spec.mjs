// Lot AM (v11.09) : de la famille au psychologue et à l'orthophoniste, puis le plan qui revient. La vraie application, un enfant inventé.
// Aucun compte, aucune requête vers un serveur : la fiche et le plan passent par des fichiers, comme dans la vie.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { semerEspaces } from './graine-espaces.mjs';
import { HOME_TILE_TALK, openTalkGrid, SANS_CACHES, disableOfflineCache, unlockParent, estRouge } from './support.mjs';

const MOT_FAMILLE = 'Doudoublanc'; // le mot ajouté par la famille inventée : il ne doit sortir nulle part

test.beforeEach(async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

// Fermer et rouvrir : on attend l'accueil avant de garder le doigt sur le cadenas, sinon le bouton est redessiné sous le doigt.
const rouvrir = async (page) => { await page.reload(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible(); };

const accueilAdulte = async (page) => {
  await page.locator('#spaces [data-space="home"]').click();
  await expect(page.locator('.period-home-card')).toBeVisible();
};

// La vraie boîte « Partage avec le thérapeute », avec ses vrais boutons, posée seule dans la page : on n'essaie ici que le partage.
async function ouvrirPartage(page) {
  await page.evaluate(async () => {
    const { followupShareBox } = await import(new URL('modules/followup.js', location.href).href);
    document.querySelector('main').replaceChildren(followupShareBox());
  });
  await expect(page.locator('.fiche-pour')).toBeVisible();
}

async function fichePour(page, pour) {
  await page.locator(`.fiche-pour-btn[data-pour="${pour}"]`).click();
  await expect(page.locator(`.fiche-pour-btn[data-pour="${pour}"]`)).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Préparer la fiche/ }).click();
  await expect(page.getByText(/Fiche prête/)).toBeVisible();
  const attente = page.waitForEvent('download');
  await page.getByRole('button', { name: /Enregistrer le fichier/ }).click();
  return JSON.parse(readFileSync(await (await attente).path(), 'utf8'));
}

async function ouvrirCabinet(page, profil) {
  await page.evaluate(async (role) => {
    const { writeUsageProfile } = await import(new URL('modules/profile-data.js', location.href).href);
    writeUsageProfile(role);
  }, profil);
  await accueilAdulte(page);
  await page.locator('.home-therapist').click();
  await expect(page.locator('.screen.cabinet')).toBeVisible();
}

async function importer(page, fiche) {
  const vide = page.getByRole('button', { name: 'Importer une fiche Kalimati', exact: true });
  const hub = page.locator('[data-lotaa="hub-import"]');
  await (await hub.count() ? hub : vide).click();
  await page.locator('textarea[aria-label="Contenu JSON de la fiche"]').fill(JSON.stringify(fiche));
  await page.getByRole('button', { name: 'Importer le contenu collé' }).click();
  await expect(page.locator('.cab-tabs')).toBeVisible();
}

const onglet = (page, nom) => page.locator('.cab-tab').filter({ hasText: nom });

async function aucunRouge(page, racine) {
  const couleurs = await page.locator(racine).evaluate((box) => [...box.querySelectorAll('*')].filter((el) => el.getClientRects().length).flatMap((el) => { const s = getComputedStyle(el); return [s.color, s.backgroundColor, ...(el.tagName === 'rect' ? [s.fill] : [])]; }).filter((c, i, l) => /^rgb/.test(c) && l.indexOf(c) === i));
  for (const couleur of couleurs) expect(estRouge(couleur), couleur).toBe(false);
}

test('L AM-e2e a — la famille choisit pour qui est la fiche ; chacun ne reçoit que ce qui sert à son métier', async ({ page }) => {
  await openTalkGrid(page);
  await page.evaluate(semerEspaces, { motDeLaFamille: MOT_FAMILLE });
  await unlockParent(page);
  await ouvrirPartage(page);

  // Sans choix, rien n'est préparé.
  await page.getByRole('button', { name: /Préparer la fiche/ }).click();
  await expect(page.getByText('Choisissez d’abord pour qui est la fiche.')).toBeVisible();

  const psy = await fichePour(page, 'psy');
  expect(psy.abc.detail.maintenant.n).toBeGreaterThan(5);
  expect(psy.ortho.detail).toBeUndefined();
  await expect(page.locator('.fiche-mots-choix')).toBeHidden();

  const ortho = await fichePour(page, 'ortho');
  expect(ortho.abc.detail).toBeUndefined();
  expect(ortho.ortho.detail.maintenant.enfant).toBeGreaterThan(50);
  expect(ortho.ortho.detail.mots.famille).toBe(1);
  expect(ortho.code).toBe(psy.code);
  await page.locator('.fiche-mots-vus summary').click();
  await expect(page.locator('.fiche-mots-vus')).toContainText('Eau');
  await expect(page.locator('.fiche-mots-vus')).toContainText('Mots ajoutés par votre famille : 1');

  // Rien de privé : ni mot de la famille, ni note écrite, ni heure exacte.
  for (const fiche of [psy, ortho]) {
    const texte = JSON.stringify(fiche);
    expect(texte).not.toContain(MOT_FAMILLE);
    expect(texte).not.toContain('jamais envoyer');
    expect(texte).not.toMatch(/\b1[6-9]\d{11}\b/); // une heure exacte en millisecondes
  }
  // La famille retire la liste des mots : elle ne part plus.
  await page.locator('.fiche-mots').uncheck();
  const sansMots = await fichePour(page, 'ortho');
  expect(sansMots.ortho.detail.mots.top).toEqual([]);
});

test('L AM-e2e b — deux espaces, un seul dossier : lecture du psychologue, sons, échelle, et tout reste après fermeture', async ({ page }) => {
  await openTalkGrid(page);
  await page.evaluate(semerEspaces, { motDeLaFamille: MOT_FAMILLE });
  await unlockParent(page);
  await ouvrirPartage(page);
  const psy = await fichePour(page, 'psy');
  const ortho = await fichePour(page, 'ortho');

  // Le profil « psychologue » ouvre l'Espace Psy.
  await ouvrirCabinet(page, 'psy');
  await expect(page.locator('.esp-bascule-btn[data-espace="psy"]')).toHaveAttribute('aria-pressed', 'true');
  await importer(page, psy);
  await expect(page.locator('.esp-bref[data-espace="psy"]')).toContainText('Moments détaillés dans le journal ABC');
  await onglet(page, 'Comportements').click();
  const refus = page.locator('[data-comportement="refusal"]');
  await expect(refus).toHaveAttribute('open', '');
  await expect(refus).toContainText('Juste avant');
  await expect(refus).toContainText('C’est une impression, pas une conclusion.');
  await expect(page.locator('.esp-graphe svg rect').first()).toBeAttached();
  await page.locator('.esp-nombres summary').first().click();
  await expect(page.locator('.esp-nombres table').first().locator('tbody tr')).toHaveCount(8);
  await refus.getByLabel('Il sert surtout à').selectOption('E');
  await expect(refus).toContainText('sur cet appareil');
  await aucunRouge(page, '.screen.cabinet');

  // L'autre espace n'a pas encore son détail : il le dit, sans zéro.
  await page.locator('.esp-bascule-btn[data-espace="ortho"]').click();
  await expect(page.locator('.screen.cabinet')).toContainText('La fiche reçue n’a pas ce détail');

  // La fiche « orthophoniste » du même jour complète le dossier, elle n'efface pas celle du psychologue.
  await page.locator('[aria-label="Retour au cabinet"]').click();
  await importer(page, ortho);
  await page.locator('[aria-label="Retour au cabinet"]').click();
  await expect(page.locator('.cab-patient')).toHaveCount(1);
  await page.locator('.cab-patient').click();
  await onglet(page, 'Communication').click();
  await expect(page.locator('.screen.cabinet')).toContainText('À quoi servent les mots');
  await expect(page.locator('.esp-pastilles').first()).toContainText('Encore');
  await expect(page.locator('.screen.cabinet')).not.toContainText(MOT_FAMILLE);
  await onglet(page, 'Sons').click();
  await expect(page.locator('.esp-sons tbody tr')).toHaveCount(2);
  await aucunRouge(page, '.screen.cabinet');
  // Rien ne dépasse de l'écran du téléphone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

  // Après fermeture : l'espace choisi et la lecture sont gardés.
  await rouvrir(page);
  await unlockParent(page);
  await accueilAdulte(page);
  await page.locator('.home-therapist').click();
  await expect(page.locator('.esp-bascule-btn[data-espace="ortho"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.cab-patient').click();
  await page.locator('.esp-bascule-btn[data-espace="psy"]').click();
  await onglet(page, 'Comportements').click();
  await expect(page.locator('[data-comportement="refusal"]').getByLabel('Il sert surtout à')).toHaveValue('E');
});

test('L AM-e2e c — le plan revient : le psychologue et l’orthophoniste ajoutent, la famille lit, répond, et rien ne s’efface', async ({ page }) => {
  await openTalkGrid(page);
  await page.evaluate(semerEspaces, { motDeLaFamille: MOT_FAMILLE });
  await unlockParent(page);
  await ouvrirPartage(page);
  const fiche = await fichePour(page, 'deux');
  await ouvrirCabinet(page, 'psy');
  await importer(page, fiche);

  const panneau = page.locator('.cab-plan-panel');
  await panneau.locator('[data-lotaa="plan-toggle"]').click();
  await panneau.getByLabel('Message à apprendre à la place').selectOption('break');
  await panneau.locator('.esp-case[data-id="petits_pas"]').click();
  await panneau.locator('.esp-case[data-id="choix"]').click();
  await expect(panneau.locator('.esp-case[data-id="bruit"]')).toBeDisabled(); // deux au plus
  await panneau.getByLabel('À noter dans le journal pendant 14 jours').selectOption('refusal');
  const envoyer = async () => { const attente = page.waitForEvent('download'); await panneau.locator('.cab-plan-send').click(); return JSON.parse(readFileSync(await (await attente).path(), 'utf8')); };
  // 11.11 : le professionnel sait que ce plan ne s'ouvre pas dans une ancienne version.
  await expect(panneau.locator('.cab-plan-version')).toContainText('Ce plan s’ouvre avec Kalimati 11.09 ou plus récent.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1); // rien ne dépasse du téléphone
  const planPsy = await envoyer();
  expect(planPsy).toMatchObject({ v: 2, par: 'psy', pro: { message: 'break', avant: ['petits_pas', 'choix'], observer: 'refusal' } });

  await page.locator('.esp-bascule-btn[data-espace="ortho"]').click();
  if (await panneau.locator('[data-lotaa="plan-toggle"]').getAttribute('aria-expanded') === 'false') await panneau.locator('[data-lotaa="plan-toggle"]').click();
  await panneau.getByLabel('Chercher un mot de Kalimati').fill('ouvrir');
  await panneau.locator('.esp-case[data-mot="c-actions-ouvrir"]').click();
  await expect(panneau.locator('.esp-mots-choisis .esp-case')).toHaveCount(1);
  await panneau.getByLabel('Son à travailler').selectOption('/m/');
  const planOrtho = await envoyer();
  expect(planOrtho).toMatchObject({ v: 2, par: 'ortho', pro: { mots: ['c-actions-ouvrir'], son: { son: '/m/', place: 'debut', fois: 3, min: 5 } } });

  // Chez la famille : l'aperçu dit tout avant d'appliquer, puis l'accueil adulte montre les deux plans.
  for (const plan of [planPsy, planOrtho]) {
    await page.evaluate(async () => {
      const { planImportBox } = await import(new URL('modules/cabinet-plan.js', location.href).href);
      document.querySelector('main').replaceChildren(planImportBox());
    });
    await page.locator('main input[type="file"]').setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
    await expect(page.locator('.plan-preview-pro')).toContainText(plan.par === 'psy' ? 'Pause' : 'Ouvrir');
    await page.locator('main .plan-apply').click();
    await expect(page.locator('main .plan-status')).not.toBeEmpty();
  }
  await accueilAdulte(page);
  await expect(page.locator('.plan-pro')).toHaveCount(2);
  await expect(page.locator('.plan-pro[data-role="psy"] .plan-pro-vignette')).toContainText('Pause');
  await expect(page.locator('.plan-pro[data-role="ortho"] .plan-pro-vignette')).toContainText('Ouvrir');
  await page.locator('.plan-pro[data-role="psy"] [data-reponse="oui"]').click();
  await expect(page.locator('.plan-pro[data-role="psy"] .plan-pro-etat')).toHaveText('C’est noté. Merci.');

  // La réponse revient au psychologue dans la fiche suivante.
  await ouvrirPartage(page);
  const suite = await fichePour(page, 'deux');
  expect(suite.abc.detail.plan).toMatchObject({ oui: 1, peu: 0, non: 0 });

  // Jamais dans l'écran de l'enfant.
  await page.reload();
  await expect(page.locator('.home-grid')).toBeVisible();
  await expect(page.locator('.plan-pro')).toHaveCount(0);
});

test('L AM-e2e d — en arabe : les deux espaces et le partage, sans un mot de français, de droite à gauche', async ({ page }) => {
  await openTalkGrid(page);
  await page.evaluate(semerEspaces, { motDeLaFamille: 'دبدوب' });
  await page.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); await db.setSetting('lang', 'ar'); });
  await rouvrir(page);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await unlockParent(page);
  await page.evaluate(async () => {
    const charger = (p) => import(new URL(p, location.href).href);
    const [db, { buildFollowupCard }, { normalizeFollowup }] = await Promise.all([charger('db.js'), charger('modules/followup.js'), charger('modules/followup-schema.js')]);
    const card = normalizeFollowup({ ...JSON.parse(JSON.stringify(await buildFollowupCard({ pour: 'deux' }))), code: 'KALI-7Q4M' });
    await db.putFollowup({ code: card.code, label: '', emoji: '🦊', createdDay: card.day, updatedDay: card.day, snapshots: [card] });
  });
  await accueilAdulte(page);
  await page.locator('.home-therapist').click();
  await page.locator('.cab-patient').click();
  const francais = (ou = '.screen.cabinet') => page.locator(ou).evaluate((box) => {
    const permis = /\b(?:KALI-?\w*|ABC|ATEC|ABLLS-R|CAA|PDF|JSON|QR|KALI|[A-Z]\.\d+)\b/g;
    return [...box.querySelectorAll('*')].flatMap((el) => [...el.childNodes].filter((n) => n.nodeType === 3 && el.getClientRects().length).map((n) => n.textContent.trim()))
      .filter((t) => /[A-Za-zÀ-ÿ]{3,}/.test(t.replace(permis, ' ')));
  });
  for (const role of ['psy', 'ortho']) {
    await page.locator(`.esp-bascule-btn[data-espace="${role}"]`).click();
    for (let i = 0; i < (role === 'psy' ? 3 : 4); i += 1) {
      await page.locator('.cab-tab').nth(i).click();
      const toggle = page.locator('[data-lotaa="plan-toggle"]');
      if (i === 0 && await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
      await expect.poll(() => francais(), { message: `${role}, onglet ${i + 1}` }).toEqual([]);
    }
  }
  expect(await page.locator('.screen.cabinet').evaluate((box) => getComputedStyle(box).direction)).toBe('rtl');
  // La page à imprimer de chaque espace : le code, les nombres, et pas de français non plus.
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => { window.__imprime = 0; window.print = () => { window.__imprime += 1; }; });
  for (const role of ['ortho', 'psy']) {
    await page.locator(`.esp-bascule-btn[data-espace="${role}"]`).dispatchEvent('click');
    await page.locator('.cab-tab').first().dispatchEvent('click');
    await page.locator('.esp-imprimer').dispatchEvent('click');
    await expect(page.locator('.print-area.esp-print')).toContainText('KALI-');
    await expect(page.locator('.print-area.esp-print table').first()).toBeAttached();
    await expect.poll(() => francais('.print-area.esp-print'), { message: `feuille ${role}` }).toEqual([]);
    await expect.poll(() => page.evaluate(() => window.__imprime)).toBe(role === 'ortho' ? 1 : 2);
    // Sur le papier, la page n'est pas plus haute que la feuille : sinon une feuille blanche sort à la fin.
    expect(await page.evaluate(() => Math.round(document.body.getBoundingClientRect().height - document.querySelector('.print-area.esp-print').getBoundingClientRect().height)), 'feuille blanche').toBeLessThanOrEqual(1);
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(page.locator('.print-area.esp-print')).toHaveCount(0);
  }
});

test('L AM-e2e e — une famille qui commence : pas de dessin vide, pas de comparaison, et rien ne casse', async ({ page }) => {
  await openTalkGrid(page);
  await unlockParent(page);
  await ouvrirPartage(page);
  const fiche = await fichePour(page, 'deux');
  await ouvrirCabinet(page, 'psy');
  // Cabinet vide : la même phrase dans les deux espaces, sans demander au psychologue s'il est orthophoniste.
  for (const role of ['ortho', 'psy']) {
    await page.locator(`.esp-bascule-btn[data-espace="${role}"]`).click();
    await expect(page.locator('.pro-banner--soft')).toHaveText('Vous suivez un enfant à plusieurs ? Le mode équipe s’active dans Réseau, jamais par défaut.');
  }
  await importer(page, fiche);
  await expect(page.locator('.esp-bref')).toContainText('pas de comparaison possible'); // 11.11 : rien à comparer avant 56 jours de notes
  await expect(page.locator('.esp-bref')).not.toContainText('que les 28 jours d’avant');
  await onglet(page, 'Comportements').click();
  await expect(page.locator('.esp-graphe')).toContainText('Rien de noté depuis le');
  await expect(page.locator('.screen.cabinet')).toContainText('Cela ne veut pas dire qu’il n’y en a pas eu.');
  await page.locator('.esp-bascule-btn[data-espace="ortho"]').click();
  await onglet(page, 'Communication').click();
  await expect(page.locator('.esp-graphe')).toContainText('Rien de noté depuis le');
  await expect(page.locator('.esp-graphe svg')).toHaveCount(0);
  await expect(page.locator('.screen.cabinet')).not.toContainText('Par jour utilisé');
  await onglet(page, 'Sons').click();
  await expect(page.locator('.screen.cabinet')).toContainText('Aucun essai noté');
});

// 11.10 : la même chose dans l'application iPhone. Le navigateur y est enfermé dans la coque : pas de téléchargement, pas de fenêtre
// d'impression. La fiche, le plan et la feuille doivent passer par le partage du téléphone, et rien ne doit partir sur le réseau.
test('L AM-e2e f — dans l’application iPhone : fiche, plan et feuille passent par le partage du téléphone', async ({ page }) => {
  await page.addInitScript(() => {
    window.appels = [];
    window.Capacitor = {
      isNativePlatform: () => true, getPlatform: () => 'ios', isPluginAvailable: (nom) => ['Filesystem', 'Share'].includes(nom),
      nativePromise: async (nom, action, options) => { window.appels.push({ nom, action, ...options }); return action === 'writeFile' ? { uri: `file:///cache/${options.path}` } : {}; },
    };
  });
  const dehors = [];
  page.on('request', (requete) => { if (!/^(https:\/\/kalimati-three\.vercel\.app\/|data:|blob:|about:)/.test(requete.url())) dehors.push(requete.url()); });
  // Le dernier fichier écrit, et la preuve qu'il a été donné à la feuille de partage.
  const partage = async (debut) => {
    await expect.poll(() => page.evaluate(() => window.appels.at(-1)?.action)).toBe('share');
    const [fichier, envoi] = await page.evaluate(() => window.appels.splice(0).slice(-2));
    expect(fichier).toMatchObject({ nom: 'Filesystem', action: 'writeFile', directory: 'CACHE' });
    expect(fichier.path).toMatch(debut);
    expect(envoi.files).toEqual([`file:///cache/${fichier.path}`]);
    return Buffer.from(fichier.data, 'base64').toString('utf8');
  };

  await openTalkGrid(page);
  await page.evaluate(semerEspaces, { motDeLaFamille: MOT_FAMILLE });
  await unlockParent(page);
  await ouvrirPartage(page);
  await page.locator('.fiche-pour-btn[data-pour="deux"]').click();
  await page.getByRole('button', { name: /Préparer la fiche/ }).click();
  await expect(page.getByText(/Fiche prête/)).toBeVisible();
  await page.getByRole('button', { name: /Enregistrer le fichier/ }).click();
  const fiche = JSON.parse(await partage(/^kalimati-fiche-.*\.json$/));
  expect(fiche.abc.detail.maintenant.n).toBeGreaterThan(5);
  expect(fiche.ortho.detail.maintenant.enfant).toBeGreaterThan(50);

  // Chez le professionnel : la fiche est choisie dans les fichiers du téléphone, puis la feuille et le plan sont partagés.
  await ouvrirCabinet(page, 'psy');
  await page.locator('[data-lotaa="hub-import"]').or(page.getByRole('button', { name: 'Importer une fiche Kalimati', exact: true })).first().click();
  await page.locator('.screen.cabinet input[type="file"]').setInputFiles({ name: 'kalimati-fiche.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fiche)) });
  await expect(page.locator('.esp-bref[data-espace="psy"]')).toContainText('Moments détaillés dans le journal ABC');
  await page.getByRole('button', { name: /Page à imprimer/ }).click();
  const feuille = await partage(/^kalimati-feuille-.*\.html$/);
  expect(feuille).toContain(fiche.code);
  expect(feuille).toContain('Blocage / refus complet');
  // Ouverte seule, sans l'application, la feuille reste lisible : un nombre n'est jamais collé au mot qui le suit.
  const seule = await page.context().newPage();
  await seule.setContent(feuille);
  expect(await seule.locator('.esp-ligne').first().locator('dd > *').evaluateAll((list) => { const [nombre, suite] = list.map((el) => el.getBoundingClientRect()); return suite.left - nombre.right; })).toBeGreaterThan(4);
  expect(await seule.locator('.esp-paire').first().evaluate((el) => getComputedStyle(el).display)).toBe('block');
  await seule.close();
  const panneau = page.locator('.cab-plan-panel');
  await panneau.locator('[data-lotaa="plan-toggle"]').click();
  await panneau.getByLabel('Message à apprendre à la place').selectOption('break');
  await panneau.locator('.cab-plan-send').click();
  const plan = JSON.parse(await partage(/^plan-KALI-.*\.json$/));
  expect(plan).toMatchObject({ v: 2, par: 'psy', pro: { message: 'break' } });

  // De retour chez la famille : le plan s'ouvre depuis les fichiers du téléphone.
  await page.evaluate(async () => {
    const { planImportBox } = await import(new URL('modules/cabinet-plan.js', location.href).href);
    document.querySelector('main').replaceChildren(planImportBox());
  });
  await page.locator('main input[type="file"]').setInputFiles({ name: 'kalimati-plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.locator('.plan-preview-pro')).toContainText('Pause');
  await page.locator('main .plan-apply').click();
  await expect(page.locator('main .plan-status')).not.toBeEmpty();
  await accueilAdulte(page);
  await expect(page.locator('.plan-pro[data-role="psy"] .plan-pro-vignette')).toContainText('Pause');
  expect(dehors).toEqual([]);
});
