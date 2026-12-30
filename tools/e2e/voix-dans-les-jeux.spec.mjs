// 11.19 (retour d'une orthophoniste, 30/12/2026) : la voix et les mots de la famille dans les jeux, dans la vraie application, avec les vrais boutons.
// Le micro est simulé (une petite note de 0,37 s) ; tout le reste est vrai : la fenêtre, la mémoire du téléphone, le lecteur de sons.
// Tout est inventé : aucun enfant réel, aucun prénom. Les règles, phrase par phrase, sont dans tools/test-voix-famille.mjs.
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, SANS_CACHES, disableOfflineCache, estRouge, openGoal, openTalkGrid, unlockParent } from './support.mjs';

const NOTE_S = 0.37;
function fauxMicro(duree) {
  const wav = () => {
    const n = Math.round(8000 * duree); const v = new DataView(new ArrayBuffer(44 + n * 2)); const ecrire = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    ecrire(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); ecrire(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); ecrire(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i += 1) v.setInt16(44 + i * 2, Math.sin(i / 4) * 9000, true);
    return new Blob([v.buffer], { type: 'audio/wav' });
  };
  window.__micro = { ouverts: 0, refus: '' };
  const md = { getUserMedia: async () => { if (window.__micro.refus) throw new DOMException('non', window.__micro.refus); window.__micro.ouverts += 1; return { getTracks: () => [{ stop() { window.__micro.ouverts -= 1; } }] }; }, enumerateDevices: async () => [], addEventListener() {}, removeEventListener() {} };
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: md });
  window.MediaRecorder = class { constructor() { this.state = 'inactive'; this.mimeType = 'audio/wav'; } static isTypeSupported() { return true; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; this.ondataavailable?.({ data: wav() }); this.onstop?.(); } };
  // Ce que l'enfant entend : la note de la famille, un autre son enregistré, ou la voix du téléphone.
  window.__dit = []; const noter = (s) => window.__dit.push(Math.abs(s - duree) < 0.04 ? 'famille' : 'kalimati');
  const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function jouer(...a) { if (this.buffer && this.buffer.length > 2) noter(this.buffer.duration); return start.apply(this, a); };
  const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function jouer(...a) { this.addEventListener('playing', () => noter(this.duration), { once: true }); return play.apply(this, a); };
  const voix = { speaking: false, pending: false, getVoices: () => [], resume() {}, addEventListener() {}, cancel() {}, speak(u) { if (u.volume !== 0) window.__dit.push(`téléphone:${u.text}`); setTimeout(() => u.onend?.(), 80); } };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: voix });
}

test.beforeEach(async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(fauxMicro, NOTE_S);
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

const PETIT = { width: 320, height: 568 };
const fenetre = (page) => page.locator('#voix-picker');
const question = (page) => page.locator('.exercise-body .ask').first();
const micro = (page) => question(page).locator('.voix-btn');
const largeur = async (page, quoi) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${quoi} : rien ne dépasse`).toBeLessThanOrEqual(1);
const enLangue = async (page, lang, ecriture = 'arabe') => {
  await openTalkGrid(page);
  await page.evaluate(async ([l, e]) => { const db = await import(new URL('db.js', location.href).href); await db.setSetting('lang', l); await db.setSetting('darijaScript', e); }, [lang, ecriture]);
  await redemarrer(page);
};
// L'accueil est prêt : avant, le cadenas ne répond pas encore au doigt.
const redemarrer = async (page) => { await page.reload(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible(); };
// Le vrai écran d'un jeu, ouvert directement : cadenas fermé, « Progrès » est caché ; en darija, il porte un autre nom.
const ouvrirDirect = (page, id, { lang = 'fr', parent = false } = {}) => page.evaluate(async ([goal, l, adulte]) => {
  const at = (p) => import(new URL(p, location.href).href); const [s, db] = await Promise.all([at('modules/spaces.js'), at('db.js')]);
  s.createNavigator({ container: document.getElementById('view'), state: { lang: l, parent: adulte, cards: await db.getAllCards(), onlyReviewed: false, space: 'session' }, goHome() {}, renderAll() {}, renderAllTalk() {} }).openGoal(goal);
}, [id, lang, parent]);
const jeu = async (page, id) => { await unlockParent(page); await openGoal(page, id); };
const dit = async (page) => { await page.evaluate(() => { window.__dit.length = 0; }); await question(page).locator('button', { hasText: '🔊' }).click(); await expect.poll(() => page.evaluate(() => window.__dit.length)).toBeGreaterThan(0); await page.waitForTimeout(500); return page.evaluate(() => [...window.__dit]); };

test('Voix des jeux 1 — une phrase enregistrée : l’enfant l’entend, sans aucun bouton de plus, même après un redémarrage', async ({ page }) => {
  await page.setViewportSize(PETIT);
  await openTalkGrid(page); await jeu(page, 'B.1');
  await expect(micro(page)).toBeVisible(); await expect(micro(page)).toHaveCount(1); await largeur(page, 'le jeu');
  await micro(page).click(); await expect(fenetre(page)).toBeVisible(); await expect(fenetre(page)).toContainText('L’enfant entend la voix de Kalimati.');
  // Sur le plus petit téléphone, « Terminé » se voit sans faire glisser, et le clavier ne s'ouvre pas tout seul.
  await expect(fenetre(page).getByRole('button', { name: 'Terminé' })).toBeInViewport({ ratio: 0.99 }); expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BUTTON');
  const boite = await fenetre(page).boundingBox(); expect(boite.x).toBeGreaterThanOrEqual(0); expect(boite.x + boite.width).toBeLessThanOrEqual(PETIT.width);
  for (const b of await fenetre(page).locator('button:visible').all()) { const r = await b.boundingBox(); expect(r.height, await b.textContent()).toBeGreaterThanOrEqual(43.5); }
  await fenetre(page).getByRole('button', { name: /Enregistrer ma voix/ }).click(); await expect(fenetre(page)).toContainText('Parlez, puis touchez');
  await fenetre(page).getByRole('button', { name: /Arrêter/ }).click(); await expect(fenetre(page)).toContainText('L’enfant entend votre voix.');
  expect(await page.evaluate(() => window.__micro.ouverts), 'le micro est refermé').toBe(0);
  for (const c of await fenetre(page).evaluate((f) => [...f.querySelectorAll('*')].filter((el) => el.getClientRects().length).map((el) => getComputedStyle(el).color))) expect(estRouge(c), c).toBe(false);
  await fenetre(page).getByRole('button', { name: 'Terminé' }).click(); await expect(fenetre(page)).toHaveCount(0);
  expect(await dit(page)).toEqual(['famille']); await expect(micro(page)).toHaveClass(/a-voix/);
  await page.waitForTimeout(1600); await page.locator('#lock').click(); await expect(page.locator('body')).not.toHaveClass(/\bparent\b/);
  // Cadenas refermé dans un jeu ouvert depuis « Progrès » : l'application revient à l'accueil. L'enfant ouvre son jeu, sans bouton de plus.
  await ouvrirDirect(page, 'B.1'); await expect(question(page)).toBeVisible(); await expect(page.locator('.voix-btn')).toHaveCount(0); expect(await dit(page), 'cadenas fermé').toEqual(['famille']);
  await redemarrer(page); await jeu(page, 'B.1'); expect(await dit(page), 'après un redémarrage').toEqual(['famille']);
});

test('Voix des jeux 2 — ses mots remplacent ceux de Kalimati à l’écran, puis Kalimati revient', async ({ page }) => {
  await openTalkGrid(page); await jeu(page, 'B.1'); const avant = (await question(page).textContent()).replace(/🔊|🎙️/gu, '').trim();
  await micro(page).click(); await fenetre(page).locator('textarea').fill('Cherche le pareil'); await fenetre(page).getByRole('button', { name: 'Terminé' }).click();
  await expect(question(page)).toContainText('Cherche le pareil'); expect((await dit(page)).join(' ')).toContain('Cherche le pareil');
  await page.waitForTimeout(400); await expect(question(page), 'la traduction de l’écran ne remet pas l’ancienne phrase').toContainText('Cherche le pareil');
  await micro(page).click(); await expect(fenetre(page)).toContainText('Kalimati disait :'); await expect(fenetre(page)).toContainText('lus par le téléphone');
  await fenetre(page).getByRole('button', { name: /Revenir à Kalimati/ }).click(); await expect(fenetre(page)).toContainText('La voix de Kalimati est revenue'); await fenetre(page).getByRole('button', { name: 'Terminé' }).click();
  await expect(question(page)).toContainText(avant); await expect(question(page).locator('.mot-famille')).toHaveCount(0);
});

test('Voix des jeux 3 — micro refusé : l’adulte lit pourquoi ; cadenas refermé pendant l’enregistrement : tout se coupe', async ({ page }) => {
  await openTalkGrid(page); await jeu(page, 'B.1'); await micro(page).click();
  await page.evaluate(() => { window.__micro.refus = 'NotAllowedError'; }); await fenetre(page).getByRole('button', { name: /Enregistrer ma voix/ }).click(); await expect(fenetre(page)).toContainText('Le micro est refusé'); await expect(fenetre(page).getByRole('button', { name: /Enregistrer ma voix/ })).toBeEnabled();
  await page.evaluate(() => { window.__micro.refus = ''; }); await fenetre(page).getByRole('button', { name: /Enregistrer ma voix/ }).click(); await expect.poll(() => page.evaluate(() => window.__micro.ouverts)).toBe(1);
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('kalimati-parent', { detail: { parent: false } }))); await expect(fenetre(page)).toHaveCount(0); expect(await page.evaluate(() => window.__micro.ouverts)).toBe(0); await expect(micro(page)).toHaveCount(0);
});

test('Voix des jeux 4 — un jeu de sons garde la voix de Kalimati, et le dit à l’adulte', async ({ page }) => {
  await openTalkGrid(page); await jeu(page, 'Q.1'); await expect(page.locator('.photo-hint')).toContainText('le son fait partie de l’exercice'); await expect(page.locator('.voix-btn')).toHaveCount(0);
});

test('Voix des jeux 5 — en darija, la fenêtre se lit de droite à gauche, et la phrase changée reste sur un petit téléphone', async ({ page }) => {
  await page.setViewportSize(PETIT); await enLangue(page, 'dr'); await unlockParent(page);
  await ouvrirDirect(page, 'B.1', { lang: 'dr', parent: true });
  await expect(micro(page)).toBeVisible(); await micro(page).click(); await expect(fenetre(page)).toContainText('الطفل كيسمع صوت كلماتي'); expect(await fenetre(page).evaluate((f) => getComputedStyle(f).direction)).toBe('rtl');
  expect(await fenetre(page).textContent(), 'aucun mot français').not.toMatch(/[A-Za-zÀ-ÿ]{3,}/);
  await fenetre(page).locator('textarea').fill('قلب على خوه'); await fenetre(page).getByRole('button', { name: 'ساليت' }).click(); await expect(question(page)).toContainText('قلب على خوه'); await largeur(page, 'le jeu en darija');
});

test('Voix des jeux 6 — la voix part dans le fichier seulement avec « photos et voix », et revient entière', async ({ page }) => {
  await openTalkGrid(page); await jeu(page, 'B.1'); await micro(page).click(); await fenetre(page).getByRole('button', { name: /Enregistrer ma voix/ }).click(); await fenetre(page).getByRole('button', { name: /Arrêter/ }).click(); await expect(fenetre(page)).toContainText('L’enfant entend votre voix.');
  const r = await page.evaluate(async () => {
    const at = (p) => import(new URL(p, location.href).href); const [b, db] = await Promise.all([at('backup.js'), at('db.js')]); const phrasesJeux = await db.getSetting('phrasesJeux'); const taille = Object.values(phrasesJeux)[0].audio.octets.byteLength;
    const relire = async (includeMedia) => { const f = await b.buildBackupFile({ cards: [], settings: { phrasesJeux }, includeMedia }); return b.parseBackup(JSON.parse(typeof f === 'string' ? f : await (f.blob || f).text())); };
    const [avec, sans] = [await relire(true), await relire(false)]; return { taille, avec: Object.values(avec.settings.phrasesJeux).map((p) => p.audio?.octets.byteLength), sans: Object.keys(sans.settings.phrasesJeux || {}).length };
  });
  expect(r.taille).toBeGreaterThan(1000); expect(r.avec).toEqual([r.taille]); expect(r.sans).toBe(0);
});
