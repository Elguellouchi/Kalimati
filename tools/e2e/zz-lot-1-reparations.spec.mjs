// Contrôle (jamais à fusionner) : l'essai permanent du lot 1, sur l'adresse de zz-adresse.mjs. Appareils vides, enfant inventé, aucun autre site demandé.
import { BASE } from './zz-adresse.mjs';
// Lot 1 (11.18), « Lance lot 1 » (Aziz, 30/12/2026) : les réparations 1.a à 1.h dans la vraie application, avec les vrais boutons.
// Ce que Node ne sait pas voir est vérifié ici : ce qui est sous les yeux, ce qui est caché derrière une barre, ce qui dépasse d'un petit téléphone.
// Tout est inventé : aucun enfant réel, aucun prénom. Chaque essai échoue sur la 11.15.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { semerEspaces } from './graine-espaces.mjs';
import { HOME_TILE_TALK, SANS_CACHES, disableOfflineCache, estRouge, openTalkGrid, unlockParent } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  const { host } = new URL(BASE); await page.context().route((u) => u.host !== host && /^https?:$/.test(u.protocol), (r) => r.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

const PETIT = { width: 320, height: 568 };
const AUJ = () => new Date().toISOString().slice(0, 10);
const PDF = { name: 'Bilan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%rien') };
const PLAN = () => ({ kind: 'kalimati-plan', v: 1, day: AUJ(), focus: [{ goalId: 'D.1', freq: '1_jour', place: 'maison', since: AUJ() }], pinned: ['montrer'] });
const fichier = (nom, contenu) => ({ name: nom, mimeType: 'application/json', buffer: Buffer.from(typeof contenu === 'string' ? contenu : JSON.stringify(contenu)) });

// Rien ne dépasse de l'écran, à gauche comme à droite.
const largeur = async (page, quoi) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${quoi} : rien ne dépasse`).toBeLessThanOrEqual(1);
// Vraiment sous les yeux : le milieu de la phrase est dans l'écran, et rien n'est posé dessus.
const sousLesYeux = (locator) => locator.evaluate((el) => {
  const r = el.getBoundingClientRect(); const [x, y] = [r.left + r.width / 2, r.top + Math.min(r.height / 2, 12)];
  const dessus = document.elementFromPoint(x, y);
  return r.height > 0 && r.top >= 0 && r.top < innerHeight && Boolean(dessus && (el.contains(dessus) || dessus.contains(el)));
});
const reglages = async (page) => { const b = page.locator('#pb-toggle'); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); await expect(page.locator('#parent-bar')).toHaveClass(/open/); };
const fermer = async (page) => { await page.waitForTimeout(1600); await page.locator('#lock').click(); await expect(page.locator('body')).not.toHaveClass(/\bparent\b/); };
const accueilAdulte = async (page) => { await page.locator('#spaces [data-space="home"]').click(); await expect(page.locator('.period-home-card')).toBeVisible(); };
const cabinet = async (page) => {
  await page.evaluate(async () => { const { writeUsageProfile } = await import(new URL('modules/profile-data.js', location.href).href); writeUsageProfile('psy'); });
  await accueilAdulte(page); await page.locator('.home-therapist').click(); await expect(page.locator('.screen.cabinet')).toBeVisible();
};
const pasDeRouge = async (page, racine) => { for (const c of await page.locator(racine).evaluateAll((l) => l.flatMap((b) => [b, ...b.querySelectorAll('*')]).filter((el) => el.getClientRects().length).map((el) => getComputedStyle(el).color))) expect(estRouge(c), c).toBe(false); };

test('Lot 1 a — un ancien lien d’équipe dit qu’il ne contient pas de progrès, et montre le bon chemin', async ({ page }) => {
  await page.setViewportSize(PETIT);
  await page.goto('/?team=KALI-7Q4M-ORT-X9B4');
  const lien = page.locator('dialog.lien-ancien, .lien-ancien'); await expect(lien.first()).toBeVisible();
  await expect(lien.first()).toContainText('Ce lien ne contient pas de progrès'); await expect(lien.first().locator('li')).toHaveCount(3);
  await largeur(page, 'le lien'); await pasDeRouge(page, '.lien-ancien');
  await page.getByRole('button', { name: 'J’ai compris' }).click(); await expect(lien).toHaveCount(0);
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible(); expect(new URL(page.url()).search, 'le lien ne revient pas au prochain départ').toBe('');
});

test('Lot 1 b — l’assistant ne demande plus de code, et Progrès n’a plus « Inviter l’Orthophoniste » ; un code déjà écrit est proposé au bon endroit', async ({ page }) => {
  await openTalkGrid(page);
  await page.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); await db.setSetting('activeInviteCode', 'KALI-7Q4M'); });
  await unlockParent(page);
  await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
  const boite = page.locator('.beta-parent-box'); await expect(boite).toContainText('Sauvegarde chiffrée'); await expect(boite).not.toContainText(/Inviter|Équipe|AES-256/);
  const partage = page.locator('.code-deja-la'); await expect(partage).toContainText('KALI-7Q4M est déjà écrit'); await partage.getByRole('button').click();
  await expect(page.getByLabel(/Code du dossier donné par le thérapeute/)).toHaveValue('KALI-7Q4M'); await expect(partage).toBeEmpty();
  await boite.getByRole('button', { name: /Assistant de configuration/ }).click();
  const assistant = page.locator('.wizard-dialog'); await expect(assistant).toContainText('Bienvenue dans Kalimati !'); await expect(assistant).not.toContainText(/Bêta|invitation/); await expect(assistant.locator('input:not([type="checkbox"])')).toHaveCount(0);
});

test('Lot 1 c — un mauvais fichier est expliqué là où il est reçu : cabinet, plan, restauration, grille', async ({ page }) => {
  await page.setViewportSize(PETIT);
  await openTalkGrid(page); await unlockParent(page); await cabinet(page);
  await page.locator('[data-lotaa="hub-import"]').or(page.getByRole('button', { name: 'Importer une fiche Kalimati', exact: true })).first().click();
  await page.locator('.screen.cabinet input[type="file"]').setInputFiles(PDF);
  const dit = page.locator('.screen.cabinet [role="status"]').filter({ hasText: 'C’est un document' }); await expect(dit).toContainText('Demandez la fiche à la famille'); await expect.poll(() => sousLesYeux(dit)).toBe(true); await largeur(page, 'l’import');
  await page.locator('textarea[aria-label="Texte de la fiche reçue"]').fill('https://exemple.test/?team=KALI-7Q4M-ORT-X9B4'); await page.getByRole('button', { name: 'Importer le texte collé' }).click();
  await expect(page.locator('.screen.cabinet [role="status"]').filter({ hasText: 'ancien lien' })).toContainText('Il ne contient pas de progrès'); await expect(page.locator('.screen.cabinet')).not.toContainText('JSON'); await pasDeRouge(page, '.screen.cabinet [role="status"]');
  // La famille : le plan, puis la grille.
  await reglages(page); await page.locator('.plan-file-input').setInputFiles(PDF);
  const plan = page.locator('.plan-status'); await expect(plan).toContainText('Demandez le plan au thérapeute'); await expect.poll(() => sousLesYeux(plan)).toBe(true);
  await page.locator('#obf-import').setInputFiles(fichier('kalimati-sauvegarde-2026-12-29.json', '{"format":"kalimati-backup-v2","cards":[]}'));
  await expect(page.locator('#obf-status')).toContainText('C’est une sauvegarde de Kalimati'); await expect(page.locator('#obf-status')).toContainText('Restaurer');
  // La restauration : une alerte, et rien ne change.
  const alerte = page.waitForEvent('dialog'); const choix = page.locator('#import').setInputFiles(PDF); const boite = await alerte; expect(boite.message()).toContain('C’est un document à lire'); expect(boite.message()).toContain('Rien n’a été changé sur ce téléphone.'); await boite.accept(); await choix;
  await largeur(page, 'les réglages');
});

test('Lot 1 d — « Imprimer mes réglages » est loin du partage ; « Nos vraies photos » et « Plan appliqué » se voient', async ({ page }) => {
  await page.setViewportSize(PETIT);
  await openTalkGrid(page); await unlockParent(page); await reglages(page);
  await expect(page.locator('.hub-grille #setting-sheet-btn')).toHaveText(/Imprimer mes réglages/); await expect(page.locator('.hub-partage #setting-sheet-btn')).toHaveCount(0);
  const attente = page.waitForEvent('download'); await page.locator('#setting-sheet-btn').click(); expect((await attente).suggestedFilename()).toMatch(/^kalimati-reglages-.*\.pdf$/); await expect(page.locator('.hub-grille #setting-sheet-status')).not.toBeEmpty();
  const box = page.locator('.hub-lotx .plan-import-box'); await box.locator('.plan-file-input').setInputFiles(fichier(`plan-KALI-7Q4M-${AUJ()}.json`, PLAN()));
  const appliquer = box.locator('.plan-apply'); await appliquer.click(); await page.waitForTimeout(500); if (await appliquer.count()) await appliquer.click(); // un plan pour un autre code demande deux touchers
  const statut = box.locator('.plan-status'); await expect(statut).toContainText('Plan appliqué'); await expect.poll(() => sousLesYeux(statut), 'le message est sous les yeux').toBe(true);
  await page.locator('#photos').click(); await expect(page.locator('#parent-bar')).not.toHaveClass(/open/);
  const titre = page.locator('#view').getByRole('heading', { name: /vraies photos/i }).first(); await expect(titre).toBeVisible(); await expect.poll(() => sousLesYeux(titre), 'la page des photos est sous les yeux').toBe(true);
});

test('Lot 1 e — le cadenas se referme : l’enfant revoit toujours son accueil', async ({ page }) => {
  await openTalkGrid(page);
  await page.evaluate(async (jour) => { const db = await import(new URL('db.js', location.href).href); await db.setSetting('onboardingDone', true); await db.setSetting('focusGoals', [{ goalId: 'D.1', freq: '1_jour', place: 'maison', since: jour, updatedAt: 1 }]); }, AUJ());
  await unlockParent(page);
  for (const ouvrir of [async () => { await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click(); await expect(page.locator('.dash, .dashboard, #view h2').first()).toBeVisible(); }, async () => cabinet(page)]) {
    await ouvrir(); await fermer(page); await expect(page.locator(HOME_TILE_TALK)).toBeVisible(); await expect(page.locator('#view')).not.toContainText(/réservés? aux adultes|Restez appuyé/); await unlockParent(page);
  }
  await accueilAdulte(page); await page.waitForTimeout(1600); // juste après l'ouverture, un toucher sur le cadenas ne compte pas
  for (const bouton of ['.period-home-open', '.period-home-tips']) { await page.locator(bouton).first().click(); await expect(page.locator('.lotx-overlay, [role="dialog"].lotx, .lotx-panel').first()).toBeVisible(); await page.evaluate(() => document.getElementById('lock').click()); await expect(page.locator('body')).not.toHaveClass(/\bparent\b/); await expect(page.locator('.lotx-panel')).toHaveCount(0); await expect(page.locator(HOME_TILE_TALK)).toBeVisible(); await unlockParent(page); await page.waitForTimeout(1600); }
  // Un jeu ou une routine en cours ne bouge pas.
  await page.locator('#spaces [data-space="talk"]').click(); await fermer(page); await expect(page.locator('main .grid')).toBeVisible();
});

test('Lot 1 f — la sauvegarde : le nom du fichier, « Je l’ai trouvé », et au retour « fille ou garçon »', async ({ page }) => {
  await page.setViewportSize(PETIT);
  await openTalkGrid(page); await unlockParent(page); await reglages(page);
  await page.locator('#export').click(); await expect(page.locator('#backup-save')).toBeVisible(); const attente = page.waitForEvent('download'); await page.locator('#backup-save').click(); const fait = await attente;
  const panneau = page.locator('#backup-panel'); await expect(panneau).toContainText(fait.suggestedFilename()); await expect(panneau).toContainText('Vérifiez qu’il est bien là'); await expect(panneau).toContainText('ne sont pas dedans'); await expect(panneau).not.toContainText('téléchargée'); await largeur(page, 'la sauvegarde');
  const date = () => page.evaluate(async () => (await (await import(new URL('db.js', location.href).href)).getSetting('lastBackupAt')) || 0); expect(await date(), 'pas datée avant que l’adulte ait trouvé le fichier').toBe(0);
  await panneau.getByRole('button', { name: 'Je l’ai trouvé' }).click(); await expect(panneau).toContainText('Gardez aussi une copie ailleurs'); await expect.poll(date, 'datée, une fois écrite dans le téléphone').toBeGreaterThan(0);
  const contenu = readFileSync(await fait.path()); const dialogues = []; page.on('dialog', async (d) => { dialogues.push(d.message()); await d.accept(); });
  const relue = page.waitForEvent('load'); await page.locator('#import').setInputFiles({ name: fait.suggestedFilename(), mimeType: 'application/json', buffer: contenu }); await relue;
  expect(dialogues.join('\n')).toContain('Les photos et les voix ne sont pas dedans.');
  const question = page.locator('.question-retour'); await expect(question).toBeVisible(); await expect(question).toContainText('Votre enfant est une fille ou un garçon ?'); await largeur(page, 'la question'); await expect(question.getByRole('button', { name: /fille/i }), 'aucune réponse n’est choisie d’avance').not.toBeFocused(); await question.getByRole('button', { name: /garçon/i }).click(); await question.getByRole('button', { name: 'Fermer' }).click(); await expect(question).toHaveCount(0);
  expect(await page.evaluate(async () => (await import(new URL('db.js', location.href).href)).getSetting('childGender'))).toBe('boy');
  await page.reload(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible(); await page.waitForTimeout(500); await expect(question, 'posée une seule fois').toHaveCount(0);
});

test('Lot 1 g — les petits défauts qui se voient : retirer un plan, la marche enlevée, la ligne d’un enfant en arabe', async ({ page }) => {
  await page.setViewportSize(PETIT);
  await openTalkGrid(page); await page.evaluate(semerEspaces);
  await page.evaluate(async () => {
    const charger = (p) => import(new URL(p, location.href).href); const [db, { dayKey }] = await Promise.all([charger('db.js'), charger('modules/util.js')]); const jour = dayKey();
    await db.setSetting('focusGoals', [{ goalId: 'D.1', freq: '1_jour', place: 'maison', since: jour, updatedAt: 1 }]); await db.setSetting('proPlans', { psy: { day: jour, recu: jour, focus: ['D.1'], pinned: [], pro: { message: 'break' } } });
  });
  await unlockParent(page); await accueilAdulte(page);
  const carte = page.locator('.plan-pro[data-role="psy"]'); await carte.locator('.plan-pro-retirer').click(); await expect(carte.locator('.plan-pro-choix')).toContainText('Ce plan a aussi ajouté'); await expect(carte.locator('.plan-pro-choix button')).toHaveCount(3); await largeur(page, 'le choix'); await pasDeRouge(page, '.plan-pro-choix');
  await carte.getByRole('button', { name: 'Retirer le plan et tout cela' }).click(); await expect(carte).toHaveCount(0); expect(await page.evaluate(async () => (await (await import(new URL('db.js', location.href).href)).getSetting('focusGoals')).filter((x) => !x.deleted).length)).toBe(0);
  // Le cabinet, en arabe.
  await page.evaluate(async () => {
    const charger = (p) => import(new URL(p, location.href).href); const [db, { buildFollowupCard }, { normalizeFollowup }] = await Promise.all([charger('db.js'), charger('modules/followup.js'), charger('modules/followup-schema.js')]);
    const card = normalizeFollowup({ ...JSON.parse(JSON.stringify(await buildFollowupCard({ pour: 'deux' }))), code: 'KALI-7Q4M' }); await db.putFollowup({ code: card.code, label: '', emoji: '🦊', createdDay: card.day, updatedDay: card.day, snapshots: [card] }); await db.setSetting('lang', 'ar');
  });
  await page.reload(); await expect(page.locator('html')).toHaveAttribute('dir', 'rtl'); await expect(page.locator(HOME_TILE_TALK)).toBeVisible(); await unlockParent(page); await cabinet(page);
  const ligne = page.locator('.cab-patient .pro-row-main'); await expect.poll(async () => (await ligne.innerText()).replace(/KALI-\w+/g, '')).not.toMatch(/[a-zà-ÿ]{3,}/i); await largeur(page, 'le cabinet en arabe');
});

test('Lot 1 h — sauvegardé hier sans les photos ni les voix : tous les écrans le disent, à 320 points et de droite à gauche ; un geste les ajoute', async ({ page }) => {
  await page.setViewportSize(PETIT); await openTalkGrid(page);
  const hier = (voix) => page.evaluate(async (avec) => {
    const db = await import(new URL('db.js', location.href).href); const eau = (await db.getAllCards()).find((c) => c.id === 'c-boire-eau'); const at = Date.now() - 86400000 - 60000;
    await db.putCard({ ...eau, audios: avec ? { fr: new Blob(['voix inventée'], { type: 'audio/webm' }) } : {} }); await db.setSetting('lastBackupAt', at); await db.setSetting('lastBackupContent', { at, medias: false, mediasAt: null }); document.dispatchEvent(new CustomEvent('kalimati-sauvegarde-faite'));
  }, voix);
  await hier(true); await unlockParent(page); await accueilAdulte(page);
  const note = page.locator('.adult-door-note'); const pastille = page.locator('#backup-pill-label'); const barre = page.locator('#backup-age'); const rappel = page.locator('#backup-reminder');
  await expect(note).toHaveText('Sauvegardé, sans les photos ni les voix'); await expect(pastille).toHaveText('Sauvegarde · partielle'); await largeur(page, 'l’accueil');
  const entiere = (locator) => locator.evaluate((el) => { const r = el.getBoundingClientRect(); return el.scrollWidth <= el.clientWidth + 1 && r.left >= 0 && r.right <= innerWidth + 1; }); expect(await entiere(page.locator('#backup-pill')), 'la pastille est entière').toBe(true);
  await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click(); await expect(page.locator('.pg-kpi.sauvegarde')).toContainText('Sans les photos ni les voix'); await expect(page.locator('.pg-kpi.sauvegarde')).toHaveClass(/due/);
  await reglages(page); await expect(barre).toHaveText('⚠️ Dernière sauvegarde : hier, sans les photos ni les voix.'); await expect(page.locator('.hub-sauvegarde .hub-note')).toContainText('sans les photos ni les voix'); await expect(rappel).toContainText('Sauvegardé, sans les photos ni les voix.'); await largeur(page, 'le rappel'); await pasDeRouge(page, '#backup-reminder');
  await expect(page.getByLabel('Ajouter aussi les photos et les voix')).not.toBeChecked();
  // Darija et arabe : les mêmes endroits, sans français, et rien ne dépasse.
  for (const lang of ['dr', 'ar']) {
    await page.evaluate(async (l) => (await import(new URL('db.js', location.href).href)).setSetting('lang', l), lang); await page.reload(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible(); await unlockParent(page); await accueilAdulte(page);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl'); await expect(note).toContainText(lang === 'dr' ? 'بلا تصاور وبلا أصوات' : 'من دون الصور والأصوات'); await expect(pastille).toContainText('ناقصة'); await largeur(page, `l’accueil (${lang})`); expect(await entiere(page.locator('#backup-pill')), `la pastille est entière (${lang})`).toBe(true);
    await reglages(page); for (const n of [note, pastille, barre, rappel, page.locator('label:has(#backup-media)')]) expect(await n.innerText(), lang).not.toMatch(/[a-zà-ÿ]{3,}/i); await largeur(page, `les réglages (${lang})`);
  }
  await page.evaluate(async () => (await import(new URL('db.js', location.href).href)).setSetting('lang', 'fr')); await page.reload(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible(); await expect(rappel, 'rien côté enfant').toHaveCount(0); await expect(page.locator('#backup-pill')).toBeHidden();
  // Un geste.
  await unlockParent(page); await reglages(page); await rappel.getByRole('button', { name: 'Ajouter et sauvegarder' }).click(); const panneau = page.locator('#backup-panel'); await expect(panneau).toContainText('AVEC photos et voix'); await expect(panneau).toContainText('ne l’envoyez qu’à une personne de confiance');
  await expect.poll(() => sousLesYeux(panneau), 'le fichier prêt est sous les yeux').toBe(true); await expect(page.locator('#backup-media')).not.toBeChecked();
  const attente = page.waitForEvent('download'); await page.locator('#backup-save').click(); await attente; await expect(rappel, 'rien n’est dit tant que le fichier n’est pas trouvé').toBeVisible(); await panneau.getByRole('button', { name: 'Je l’ai trouvé' }).click();
  await expect(rappel).toHaveCount(0); await expect(barre).toHaveText('✅ Sauvegardé aujourd’hui.'); await expect(pastille).toHaveText('Sauvegarde · aujourd’hui');
  // « Plus tard », puis une famille sans photo ni voix à elle.
  await hier(true); await rappel.getByRole('button', { name: 'Plus tard' }).click(); await expect(rappel).toHaveCount(0); await expect(barre).toContainText('sans les photos ni les voix'); await hier(false); await expect(barre).toHaveText('✅ Dernière sauvegarde : il y a 1 jour.'); await expect(rappel).toHaveCount(0);
});
