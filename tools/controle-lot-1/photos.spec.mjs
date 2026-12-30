// Les mêmes gestes sur la 11.15 (AVANT) et sur la 11.18 (APRES). Rien n'est vérifié ici : on photographie. Enfant inventé, aucun prénom.
import { mkdirSync, appendFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { semerEspaces } from '../e2e/graine-espaces.mjs';
import { HOME_TILE_TALK, openTalkGrid, unlockParent } from '../e2e/support.mjs';

const VERSION = process.env.VERSION_PHOTO || 'apres'; const DOSSIER = process.env.DOSSIER_PHOTOS || 'photos';
const jour = () => new Date().toISOString().slice(0, 10);
const PDF = { name: 'Bilan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%rien') };
const PLAN = () => ({ kind: 'kalimati-plan', v: 1, day: jour(), focus: [{ goalId: 'D.1', freq: '1_jour', place: 'maison', since: jour() }], pinned: ['montrer'] });
const json = (name, o) => ({ name, mimeType: 'application/json', buffer: Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)) });
const base = (page, faire, arg) => page.evaluate(faire, arg);
const poser = (page, reglages) => page.evaluate(async (r) => { const db = await import(new URL('db.js', location.href).href); for (const [k, v] of Object.entries(r)) await db.setSetting(k, v); }, reglages);
const reglages = async (page) => { const b = page.locator('#pb-toggle'); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); await expect(page.locator('#parent-bar')).toHaveClass(/open/); };
const progres = async (page) => { await page.locator('#spaces .space-btn').filter({ hasText: /Progrès|التقدم/ }).click(); await page.locator('.beta-parent-box h3').first().waitFor({ state: 'attached', timeout: 15_000 }); await page.waitForTimeout(600); };
const accueilAdulte = async (page) => { await page.locator('#spaces [data-space="home"]').click(); await page.locator('.period-home-card').waitFor(); };
const cabinet = async (page, role = 'psy') => { await base(page, async (r) => { const { writeUsageProfile } = await import(new URL('modules/profile-data.js', location.href).href); writeUsageProfile(r); }, role); await accueilAdulte(page); await page.locator('.home-therapist').click(); await page.locator('.screen.cabinet').waitFor(); await page.waitForTimeout(300); };
const fermer = async (page) => { await page.waitForTimeout(1700); await base(page, () => document.getElementById('lock').click()); await page.waitForTimeout(500); };
const voir = async (loc) => { await loc.first().evaluate((el) => el.scrollIntoView({ block: 'center' })); };
const adulte = async (page) => { await openTalkGrid(page); await unlockParent(page); };
// Un dossier inventé, avec sa fiche de huit semaines.
const dossier = (page, plus = {}) => base(page, async (p) => {
  const charger = (x) => import(new URL(x, location.href).href); const [db, { buildFollowupCard }, { normalizeFollowup }, { dayKey }] = await Promise.all([charger('db.js'), charger('modules/followup.js'), charger('modules/followup-schema.js'), charger('modules/util.js')]);
  const card = normalizeFollowup({ ...JSON.parse(JSON.stringify(await buildFollowupCard({ pour: 'deux' }))), code: 'KALI-7Q4M' });
  const pro = p.echelle ? { echelles: { [card.goals[0]?.id || 'D.1']: [{ day: dayKey(), niveau: 1 }] } } : {};
  await db.putFollowup({ code: card.code, label: 'Lune', emoji: '🦊', createdDay: card.day, updatedDay: card.day, updatedAt: Date.now(), snapshots: [card], pro });
}, plus);

const vues = [];
const vue = (n, nom, faire) => vues.push([String(n).padStart(2, '0'), nom, faire]);

vue(1, '1a-assistant', async (page) => { await adulte(page); await reglages(page); await page.locator('#wizard-btn').click(); await page.locator('.wizard-dialog, dialog[open]').first().waitFor(); });
vue(2, '1a-assistant-site', async (page) => { await openTalkGrid(page); await base(page, async () => { const { openSetupWizard } = await import(new URL('modules/admin-files.js', location.href).href); await openSetupWizard({}); }); await page.locator('.wizard-dialog').waitFor(); });
vue(3, '1a-progres-bouton-inviter', async (page) => { await adulte(page); await poser(page, { activeInviteCode: 'KALI-7Q4M' }); await progres(page); await voir(page.locator('.beta-parent-box')); });
vue(4, '1a-partage-therapeute', async (page) => { await adulte(page); await poser(page, { activeInviteCode: 'KALI-7Q4M' }); await progres(page); await voir(page.getByLabel(/Code du dossier donné par le thérapeute/)); await page.waitForTimeout(400); });
vue(5, '1a-ancien-lien-orthophoniste', async (page) => { await page.goto('/?team=KALI-7Q4M-ORT-X9B4'); await page.locator('.wizard-dialog').waitFor(); });
vue(6, '1a-ancien-lien-ecole', async (page) => { await page.goto('/?team=KALI-7Q4M-AVS-X9B4'); await page.locator('.wizard-dialog').waitFor(); });
vue(7, '1a-ancien-lien-darija', async (page) => { await openTalkGrid(page); await poser(page, { lang: 'dr' }); await page.goto('/?team=KALI-7Q4M-ORT-X9B4'); await page.locator('.wizard-dialog').waitFor(); await page.waitForTimeout(700); });
const importer = async (page) => { await page.locator('[data-lotaa="hub-import"]').or(page.getByRole('button', { name: 'Importer une fiche Kalimati', exact: true })).first().click(); await page.locator('.screen.cabinet textarea').waitFor(); };
vue(8, '1b-cabinet-mauvais-fichier', async (page) => { await adulte(page); await cabinet(page); await importer(page); await page.locator('.screen.cabinet input[type="file"]').setInputFiles(PDF); await page.waitForTimeout(600); });
vue(9, '1b-cabinet-ancien-lien-colle', async (page) => { await adulte(page); await cabinet(page); await importer(page); await page.locator('.screen.cabinet textarea').fill('https://exemple.test/?team=KALI-7Q4M-ORT-X9B4'); await page.getByRole('button', { name: /Importer le (texte|contenu) collé/ }).click(); await page.waitForTimeout(600); });
vue(10, '1b-plan-mauvais-fichier', async (page) => { await adulte(page); await reglages(page); await page.locator('.plan-file-input').setInputFiles(PDF); await page.waitForTimeout(600); await voir(page.locator('.plan-status')); });
vue(11, '1b-grille-mauvais-fichier', async (page) => { await adulte(page); await reglages(page); await page.locator('#obf-import').setInputFiles(json('kalimati-sauvegarde-2026-12-29.json', '{"format":"kalimati-backup-v2","cards":[]}')); await page.waitForTimeout(600); await voir(page.locator('#obf-status')); });
vue(12, '1b-restauration-alerte-recopiee', async (page) => { let dit = ''; page.on('dialog', async (d) => { dit = d.message(); await d.accept(); }); await adulte(page); await reglages(page); await page.locator('#import').setInputFiles(PDF); await page.waitForTimeout(900); await base(page, (t) => { const b = document.createElement('div'); b.style.cssText = 'position:fixed;inset:20% 8% auto;z-index:99999;background:#fff;color:#111;border-radius:14px;padding:18px;font:16px/1.45 sans-serif;white-space:pre-line;box-shadow:0 0 0 999px rgba(0,0,0,.45)'; b.textContent = `[Alerte du téléphone, recopiée]\n\n${t}`; document.body.append(b); }, dit); });
vue(13, '1c-grille-et-cartes', async (page) => { await adulte(page); await reglages(page); await voir(page.locator('.hub-grille')); });
vue(14, '1c-partage', async (page) => { await adulte(page); await reglages(page); await voir(page.locator('.hub-partage .hub-head')); });
vue(15, '1d-nos-vraies-photos', async (page) => { await adulte(page); await reglages(page); await page.locator('#photos').click(); await page.waitForTimeout(700); });
vue(16, '1d-plan-applique', async (page) => { await adulte(page); await reglages(page); const box = page.locator('.hub-lotx .plan-import-box'); await box.locator('.plan-file-input').setInputFiles(json(`plan-KALI-7Q4M-${jour()}.json`, PLAN())); const b = box.locator('.plan-apply'); await b.click(); if (await b.count()) await b.click(); await page.waitForTimeout(700); });
vue(17, '1e-cadenas-depuis-progres', async (page) => { await adulte(page); await progres(page); await fermer(page); });
vue(18, '1e-cadenas-depuis-cabinet', async (page) => { await adulte(page); await cabinet(page); await fermer(page); });
vue(19, '1e-cadenas-fenetre-ouverte', async (page) => { await adulte(page); await accueilAdulte(page); await page.locator('.period-home-open').first().click(); await page.locator('.lotx-panel').first().waitFor(); await fermer(page); });
vue(20, '1f-sauvegarde-enregistree', async (page) => { await adulte(page); await reglages(page); await page.locator('#export').click(); const a = page.waitForEvent('download'); await page.locator('#backup-save').click(); await a; await page.waitForTimeout(600); await voir(page.locator('#backup-panel')); });
vue(21, '1f-je-l-ai-trouve', async (page) => { await adulte(page); await reglages(page); await page.locator('#export').click(); const a = page.waitForEvent('download'); await page.locator('#backup-save').click(); await a; await page.waitForTimeout(400); const b = page.getByRole('button', { name: 'Je l’ai trouvé' }); if (await b.count()) await b.click(); await page.waitForTimeout(400); await voir(page.locator('#backup-panel')); });
vue(22, '1f-apres-une-restauration', async (page) => { page.on('dialog', (d) => d.accept()); await adulte(page); await reglages(page); const relue = page.waitForEvent('load'); await page.locator('#import').setInputFiles(json('kalimati-sauvegarde-2026-12-20.json', { format: 'kalimati-backup-v2', exportedAt: '2026-12-20T10:00:00.000Z', cards: [], settings: { onboardingDone: true } })); await relue; await page.locator(HOME_TILE_TALK).waitFor(); await page.waitForTimeout(1200); });
vue(23, '1f-sauvegarde-chiffree', async (page) => { page.on('dialog', (d) => d.accept('')); await adulte(page); await progres(page); const b = page.getByRole('button', { name: /Exporter (la )?sauvegarde chiffrée/ }); await voir(b); const a = page.waitForEvent('download', { timeout: 15_000 }); await b.click(); await a.catch(() => {}); await page.waitForTimeout(700); await voir(b); });
const plan = async (page, role) => { await base(page, semerEspaces); await dossier(page); await cabinet(page, role); await page.locator('.cab-patient').click(); const t = page.locator('[data-lotaa="plan-toggle"]'); await voir(t); await t.click(); await page.waitForTimeout(500); return page.locator('.cab-plan-panel'); };
vue(24, '1g-n10-choix-commence', async (page) => { await adulte(page); const p = await plan(page, 'ortho'); await p.locator('.period-goal-select').selectOption({ index: 3 }); await p.getByLabel('Chercher un mot de Kalimati').fill('eau'); await p.locator('[data-mot="c-boire-eau"]').click(); await page.waitForTimeout(500); await voir(p.locator('input[type="search"]')); });
vue(25, '1g-n10-objectif-garde', async (page) => { await adulte(page); const p = await plan(page, 'ortho'); await p.locator('.period-goal-select').selectOption({ index: 3 }); await p.getByLabel('Chercher un mot de Kalimati').fill('eau'); await p.locator('[data-mot="c-boire-eau"]').click(); await page.waitForTimeout(500); await voir(p.locator('.period-goal-select')); });
vue(26, '1g-n11-chercher-en-arabe', async (page) => { await openTalkGrid(page); await poser(page, { lang: 'ar' }); await page.reload(); await page.locator(HOME_TILE_TALK).waitFor(); await unlockParent(page); const p = await plan(page, 'ortho'); await p.locator('input[type="search"]').fill('المزيد'); await page.waitForTimeout(500); await voir(p.locator('input[type="search"]')); });
const famille = async (page, reponses = {}) => { await openTalkGrid(page); await base(page, semerEspaces); await poser(page, { focusGoals: [{ goalId: 'D.1', freq: '1_jour', place: 'maison', since: jour(), updatedAt: 1 }], proPlans: { psy: { day: jour(), recu: jour(), focus: ['D.1'], pinned: [], pro: { message: 'break' } } }, proPlanAnswers: reponses }); await unlockParent(page); await accueilAdulte(page); };
vue(27, '1g-n15-retirer-ce-plan', async (page) => { await famille(page); const b = page.locator('.plan-pro-retirer'); await b.click(); await page.waitForTimeout(500); await voir(page.locator('.plan-pro')); });
vue(28, '1g-n16-reponse-du-matin', async (page) => { await famille(page, { psy: { [jour()]: 'oui' } }); await base(page, async () => { const { garderPlanPro } = await import(new URL('modules/plan-famille.js', location.href).href); const { dayKey } = await import(new URL('modules/util.js', location.href).href); await garderPlanPro({ day: dayKey(), par: 'psy', focus: [], pinned: [], pro: { message: 'help' } }, { par: 'psy', avant: { focus: [], pinned: [] } }); }); await page.locator('#spaces [data-space="talk"]').click(); await accueilAdulte(page); await page.waitForTimeout(500); await voir(page.locator('.plan-pro-question')); });
vue(29, '1g-n18-nouveau-dossier', async (page) => { await adulte(page); await dossier(page); await cabinet(page); await page.getByRole('button', { name: 'Créer un dossier', exact: true }).click(); await page.getByLabel('Surnom local de l’enfant').fill('Étoile'); await page.getByLabel('Code déjà utilisé par la famille').fill('KALI-9S6P'); await page.locator('.esp-bascule-btn[aria-pressed="false"]').click(); await page.waitForTimeout(400); });
vue(30, '1g-n19-plan-prepare', async (page) => { await adulte(page); const p = await plan(page, 'psy'); await p.getByLabel('Message à apprendre à la place').selectOption('break'); const a = page.waitForEvent('download'); await p.locator('.cab-plan-send').click(); await a; await page.waitForTimeout(300); await page.locator('.esp-bascule-btn[aria-pressed="false"]').click(); await page.waitForTimeout(500); await voir(p.locator('.cab-plan-send')); });
vue(31, '1g-n20-marche-touchee', async (page) => { await adulte(page); await base(page, semerEspaces); await poser(page, { focusGoals: [{ goalId: 'D.1', freq: '1_jour', place: 'maison', since: jour(), updatedAt: 1 }] }); await dossier(page); await cabinet(page); await page.locator('.cab-patient').click(); await page.locator('.cab-tab').filter({ hasText: 'Objectifs' }).click(); const m = page.locator('.esp-marche[data-niveau="1"]').first(); await voir(m); await m.click(); await page.waitForTimeout(500); await voir(m); });
vue(32, '1g-n21-code-interdit', async (page) => { await adulte(page); await dossier(page); await cabinet(page); await page.getByRole('button', { name: 'Créer un dossier', exact: true }).click(); await page.getByLabel('Code déjà utilisé par la famille').fill('KALI-7O41'); await page.getByRole('button', { name: 'Créer le dossier' }).click(); await page.waitForTimeout(400); });
vue(33, '1g-n22-ligne-en-arabe', async (page) => { await openTalkGrid(page); await base(page, semerEspaces); await dossier(page); await poser(page, { lang: 'ar' }); await page.reload(); await page.locator(HOME_TILE_TALK).waitFor(); await unlockParent(page); await cabinet(page); await page.waitForTimeout(600); });

for (const [n, nom, faire] of vues) {
  test(`${n} ${nom}`, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const dossierImages = `${DOSSIER}/${info.project.name}/${VERSION}`; mkdirSync(dossierImages, { recursive: true }); let etat = 'ok';
    try { await faire(page); } catch (error) { etat = `GESTE RATÉ : ${String(error.message).split('\n')[0]}`; }
    await page.screenshot({ path: `${dossierImages}/${n}-${nom}.png` });
    const depasse = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth).catch(() => '?');
    appendFileSync(`${DOSSIER}/journal-photos.txt`, `${info.project.name} ${VERSION} ${n} ${nom} | ${etat} | dépasse de ${depasse}\n`);
  });
}
