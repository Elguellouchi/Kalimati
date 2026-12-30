// retour-1119.spec.mjs — CONTRÔLE, branche à part, jamais fusionnée. La version de secours 11.20 (contenu de la 11.15) prend la place d'une 11.19 :
// aucune voix ni aucun mot de la famille ne doit se perdre. Puis une version plus récente revient, et la voix s'entend de nouveau dans le jeu.
// Tout se passe sur un petit site local, avec un enfant inventé. Rien n'est jamais demandé au vrai site.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, openGoal, unlockParent, visibleCards } from './support.mjs';
import { ancienneVersion, ouvrirSite, publier, versionSuivante } from './site-compteur.mjs';

test.describe.configure({ mode: 'serial' });
test.setTimeout(420_000);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'retour-')); const NOTE_S = 0.37;
let v1119; let v1120; let v1121; let v1118;
test.beforeAll(async ({}, info) => {
  info.setTimeout(300_000);
  v1119 = publier('r1119'); v1121 = versionSuivante(v1119, 'r1121', '11.21');
  v1120 = publier('r1120', { source: ancienneVersion('2658fb01', path.join(TMP, 'v1120')) });
  v1118 = publier('r1118', { source: ancienneVersion('51bfe802', path.join(TMP, 'v1118')) });
});

// Le micro est simulé (une note de 0,37 s). Ce que l'enfant entend est reconnu à sa durée : la note de la famille, ou un son de Kalimati.
function fauxMicro(duree) {
  const wav = () => { const n = Math.round(8000 * duree); const v = new DataView(new ArrayBuffer(44 + n * 2)); const ecrire = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    ecrire(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); ecrire(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); ecrire(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i += 1) v.setInt16(44 + i * 2, Math.sin(i / 4) * 9000, true); return new Blob([v.buffer], { type: 'audio/wav' }); };
  const md = { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }), enumerateDevices: async () => [], addEventListener() {}, removeEventListener() {} };
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: md });
  window.MediaRecorder = class { constructor() { this.state = 'inactive'; this.mimeType = 'audio/wav'; } static isTypeSupported() { return true; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; this.ondataavailable?.({ data: wav() }); this.onstop?.(); } };
  window.__dit = []; const noter = (s) => window.__dit.push(Math.abs(s - duree) < 0.04 ? 'famille' : 'kalimati');
  const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function jouer(...a) { if (this.buffer && this.buffer.length > 2) noter(this.buffer.duration); return start.apply(this, a); };
  const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function jouer(...a) { this.addEventListener('playing', () => noter(this.duration), { once: true }); return play.apply(this, a); };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speaking: false, pending: false, getVoices: () => [], resume() {}, addEventListener() {}, cancel() {}, speak(u) { if (u.volume !== 0) window.__dit.push(`téléphone:${u.text}`); setTimeout(() => u.onend?.(), 80); } } });
}

let site; let contexte; let memoire = ''; let erreurs = [];
test.beforeEach(async ({ playwright, browserName, contextOptions }) => {
  site = await ouvrirSite(v1119); memoire = fs.mkdtempSync(path.join(os.tmpdir(), 'kalimati-memoire-')); erreurs = [];
  contexte = await playwright[browserName].launchPersistentContext(memoire, { ...contextOptions, reducedMotion: 'reduce', baseURL: site.url });
  await contexte.addInitScript(fauxMicro, NOTE_S);
});
test.afterEach(async () => { await contexte?.close(); await site?.fermer(); fs.rmSync(memoire, { recursive: true, force: true }); });

// WebKit note comme erreur un son encore demandé quand la page se ferme ou perd internet : ce n'est pas une erreur du code.
const ouvrir = async () => { const page = await contexte.newPage(); page.on('pageerror', (e) => { if (!/Fetch API cannot load/.test(String(e))) erreurs.push(String(e).slice(0, 200)); }); await page.goto(site.url); await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 60_000 }); return page; };
const version = (page) => page.evaluate(() => document.querySelector('meta[name="kalimati-version"]').content);
const complet = (page) => expect.poll(() => page.evaluate(async () => Boolean(await (await caches.open('kalimati-medias')).match('./paquets/complet'))).catch(() => false), { timeout: 200_000, intervals: [500] }).toBe(true);
async function rouvrirJusquA(page, attendue) {
  await page.close(); page = await ouvrir(); let fois = 1;
  for (; fois < 5 && await version(page) !== attendue; fois += 1) {
    await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting)).catch(() => false), { timeout: 120_000, intervals: [500] }).toBe(true);
    await page.close(); page = await ouvrir();
  }
  expect(await version(page)).toBe(attendue); console.log(`${attendue} prend la place à l'ouverture ${fois}`); await complet(page); return page;
}
// Tout le dossier, octet par octet : cartes, photos, voix de Parler, mots dits, essais, et ce que la famille a mis dans les jeux.
const lire = (page) => page.evaluate(async () => {
  const db = await import(new URL('db.js', location.href).href); await db.writesDone();
  const empreinte = async (octets) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', octets))].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 24);
  const ecrire = async (v) => { if (v instanceof Blob) return `fichier ${v.type} ${v.size} ${await empreinte(await v.arrayBuffer())}`; if (v instanceof ArrayBuffer) return `octets ${v.byteLength} ${await empreinte(v)}`;
    if (Array.isArray(v)) return Promise.all(v.map(ecrire)); if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v).sort()) o[k] = await ecrire(v[k]); return o; } return v; };
  const cartes = (await db.getAllCards()).filter((c) => c.id.startsWith('e2e-')).sort((a, b) => (a.id < b.id ? -1 : 1));
  return { jeux: await ecrire(await db.getSetting('phrasesJeux') ?? null), cartes: await ecrire(cartes), essais: await db.getAllTrials(), mots: (await db.getAllUtteranceLogs()).sort((a, b) => (a.id < b.id ? -1 : 1)), teinte: await db.getSetting('emojiSkinTone') };
});
const remplir = (page) => page.evaluate(async () => {
  const db = await import(new URL('db.js', location.href).href); const [modele] = await db.getAllCards(); const octets = (n, d) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + d) % 256);
  await db.putCard({ ...modele, id: 'e2e-famille', fr: 'Carte de la famille', photo: new Blob([octets(4000, 7)], { type: 'image/jpeg' }), audios: { fr: new Blob([octets(3000, 3)], { type: 'audio/mpeg' }) }, hidden: false });
  await db.addTrial({ id: 'e2e-essai', goalId: 'B.1', result: 'plus', prompt: null, item: 'x', ts: 1766700000000, day: '2025-12-25', week: '2025-W52', meta: {} }); await db.setSetting('emojiSkinTone', '4');
  await (await import(new URL('modules/utterance-log.js', location.href).href)).setUtteranceJournalEnabled(true); await db.writesDone();
});
const dire2mots = async (page) => { await page.locator(HOME_TILE_TALK).dispatchEvent('click'); await expect(visibleCards(page).first()).toBeVisible({ timeout: 15_000 }); await visibleCards(page).nth(0).click(); await visibleCards(page).nth(1).click(); await page.waitForTimeout(800); await page.locator('#btn-play').click(); await page.waitForTimeout(2500);
  await page.evaluate(async () => { await (await import(new URL('modules/utterance-log.js', location.href).href)).flushUtteranceLogs(); }); };
// Remettre une sauvegarde date une carte qui n'avait pas de date (restauration.js, déjà dans la 11.15). Tout le reste est comparé.
const sansDate = (cartes) => cartes.map(({ updatedAt, ...reste }) => reste);
const question = (page) => page.locator('.exercise-body .ask').first();
const accueil = async (page) => { await page.reload(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 60_000 }); };
const jeu = async (page, id) => { await accueil(page); await unlockParent(page); await openGoal(page, id); await expect(question(page)).toBeVisible(); };
const entendre = async (page) => { await page.evaluate(() => { window.__dit.length = 0; }); await question(page).locator('button', { hasText: '🔊' }).click(); await expect.poll(() => page.evaluate(() => window.__dit.length), { timeout: 20_000 }).toBeGreaterThan(0); await page.waitForTimeout(600); return page.evaluate(() => [...window.__dit]); };
const fenetre = (page) => page.locator('#voix-picker');
const JEU = 'B.1'; const MOTS = 'Mots inventés de la famille';

test('11.19 → 11.20 de secours → 11.21 : la voix et les mots mis dans les jeux ne se perdent pas', async () => {
  let page = await ouvrir(); expect(await version(page)).toBe('v11.19'); await complet(page); await remplir(page); await accueil(page); await dire2mots(page);
  // La vraie fenêtre des jeux : une voix enregistrée, et des mots écrits, sur la même phrase.
  await jeu(page, JEU); await question(page).locator('.voix-btn').click(); await fenetre(page).getByRole('button', { name: /Enregistrer ma voix/ }).click(); await expect(fenetre(page)).toContainText('Parlez, puis touchez'); await fenetre(page).getByRole('button', { name: /Arrêter/ }).click(); await expect(fenetre(page)).toContainText('L’enfant entend votre voix.'); await fenetre(page).locator('textarea').fill(MOTS); await fenetre(page).getByRole('button', { name: 'Terminé' }).click(); await expect(question(page)).toContainText(MOTS);
  expect(await entendre(page), '11.19 : la voix de la famille').toEqual(['famille']);
  const avant = await lire(page); expect(Object.keys(avant.jeux)).toHaveLength(1); expect(JSON.stringify(avant.jeux)).toMatch(/octets \d{4}/); expect(JSON.stringify(avant.jeux)).toContain(MOTS); expect(avant.mots.length).toBeGreaterThan(0); expect(JSON.stringify(avant.cartes)).toMatch(/fichier image\/jpeg 4000.*|fichier audio\/mpeg 3000/);
  console.log('gardé en 11.19 :', JSON.stringify(avant.jeux));
  // Une sauvegarde complète faite en 11.19, relue plus tard.
  const fichier = await page.evaluate(async () => { const at = (p) => import(new URL(p, location.href).href); const [b, ui] = await Promise.all([at('backup.js'), at('modules/backup-ui.js')]); const f = await b.buildBackupFile(await ui.collectBackup({ includeMedia: true, journal: true })); return (f.blob || f).text(); });
  expect(fichier).toContain('phrasesJeux');

  site.dossier = v1120; page = await rouvrirJusquA(page, 'v11.20');
  expect(await lire(page), 'le dossier en 11.20, octet par octet').toEqual(avant);
  await jeu(page, JEU); await expect(question(page)).not.toContainText(MOTS); const secours = await entendre(page); expect(secours, 'en 11.20, le jeu parle avec la voix de Kalimati').not.toContain('famille'); expect(await page.locator('.voix-btn').count()).toBe(0); console.log('entendu en 11.20 :', JSON.stringify(secours));
  await accueil(page); await dire2mots(page); // la famille continue de s'en servir
  const nouvelle = await page.evaluate(async () => { const at = (p) => import(new URL(p, location.href).href); const [b, ui] = await Promise.all([at('backup.js'), at('modules/backup-ui.js')]); const f = await b.buildBackupFile(await ui.collectBackup({ includeMedia: true, journal: true })); return (await (f.blob || f).text()).includes('phrasesJeux'); });
  console.log('une sauvegarde faite en 11.20 contient les voix des jeux :', nouvelle);
  // La famille remet sa sauvegarde de la 11.19 pendant qu'elle est en 11.20.
  const remis = await page.evaluate(async (texte) => { const r = await import(new URL('modules/restauration.js', location.href).href); const lue = await r.lireSauvegarde(new File([texte], 'sauvegarde.json', { type: 'application/json' })); const plan = await r.preparer(lue.backup || lue); await r.ecrire(plan); return Object.keys(plan); }, fichier);
  console.log('sauvegarde de la 11.19 remise en 11.20 :', JSON.stringify(remis));
  expect((await lire(page)).jeux, 'après cette restauration').toEqual(avant.jeux);
  await contexte.setOffline(true); await page.close(); page = await ouvrir(); expect(await version(page), 'sans internet').toBe('v11.20'); expect((await lire(page)).jeux).toEqual(avant.jeux); await contexte.setOffline(false);

  site.dossier = v1121; page = await rouvrirJusquA(page, 'v11.21');
  const fin = await lire(page); expect(fin.jeux, 'le dossier en 11.21').toEqual(avant.jeux); expect(sansDate(fin.cartes)).toEqual(sansDate(avant.cartes)); expect(fin.essais).toEqual(avant.essais); for (const mot of avant.mots) expect(fin.mots).toContainEqual(mot);
  await jeu(page, JEU); expect(await entendre(page), 'la voix de la famille est revenue').toEqual(['famille']); await expect(question(page)).toContainText(MOTS);
  expect(erreurs, 'aucune erreur dans la page').toEqual([]);
});

test('11.18 → 11.20 de secours : le dossier est entier', async () => {
  site.dossier = v1118; let page = await ouvrir(); expect(await version(page)).toBe('v11.18'); await complet(page); await remplir(page); await accueil(page); await dire2mots(page); const avant = await lire(page);
  site.dossier = v1120; page = await rouvrirJusquA(page, 'v11.20'); expect(await lire(page)).toEqual(avant); await contexte.setOffline(true); await page.close(); page = await ouvrir(); expect(await version(page)).toBe('v11.20'); expect(await lire(page)).toEqual(avant); expect(erreurs).toEqual([]);
});
