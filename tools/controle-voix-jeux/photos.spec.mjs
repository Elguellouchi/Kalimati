// Les mêmes gestes sur la 11.18 (AVANT) et sur la 11.19 (APRES). Rien n'est vérifié ici : on photographie. Enfant inventé, aucun prénom.
// APRES : la liste des sons contient déjà les 55 nouveaux textes, comme si Aziz les avait acceptés. Les fichiers sons n'existent pas encore.
import { mkdirSync, appendFileSync, readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { semerEspaces } from '../e2e/graine-espaces.mjs';
import { HOME_TILE_TALK, openTalkGrid, unlockParent } from '../e2e/support.mjs';

const VERSION = process.env.VERSION_PHOTO || 'apres'; const DOSSIER = process.env.DOSSIER_PHOTOS || 'photos'; const APRES = VERSION === 'apres';
const SONS = JSON.parse(readFileSync(new URL('./sons-attendus.json', import.meta.url), 'utf8'));
const base = (page, faire, arg) => page.evaluate(faire, arg);

// Faux micro : une note courte. Fausse voix du téléphone, pour que rien n'attende.
const preparer = () => {
  const wav = () => { const n = 2960; const v = new DataView(new ArrayBuffer(44 + n * 2)); const e = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); e(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); e(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); e(36, 'data'); v.setUint32(40, n * 2, true); for (let i = 0; i < n; i += 1) v.setInt16(44 + i * 2, Math.sin(i / 4) * 9000, true); return new Blob([v.buffer], { type: 'audio/wav' }); };
  window.__refus = ''; Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { enumerateDevices: async () => [], getUserMedia: async () => { if (window.__refus) throw new DOMException('non', window.__refus); return { getTracks: () => [{ stop() {} }] }; } } });
  window.MediaRecorder = class { constructor() { this.state = 'inactive'; this.mimeType = 'audio/wav'; } static isTypeSupported() { return true; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; this.ondataavailable?.({ data: wav() }); this.onstop?.(); } addEventListener() {} };
};
const lancer = async (page, lang = 'fr', ecriture = 'arabe') => {
  await page.addInitScript(preparer);
  if (APRES) await page.route('**/voix/index.json*', async (route) => { const r = await route.fetch(); const j = await r.json(); Object.assign(j.dr, SONS); await route.fulfill({ response: r, json: j }); });
  await openTalkGrid(page);
  await base(page, async ([l, e]) => { const db = await import(new URL('db.js', location.href).href); await db.setSetting('lang', l); await db.setSetting('darijaScript', e); await db.setSetting('onboardingDone', true); }, [lang, ecriture]);
  await page.reload(); await page.locator(HOME_TILE_TALK).waitFor();
};
// Ouvre un jeu dans le vrai écran, jusqu'à tomber sur la question voulue.
const jeu = async (page, id, { lang = 'dr', parent = true, veut = '' } = {}) => {
  if (parent) await unlockParent(page);
  await base(page, async ([l, g, p, v]) => {
    const at = (x) => import(new URL(x, location.href).href); const [s, db, w, pause] = await Promise.all([at('modules/spaces.js'), at('db.js'), at('modules/widgets.js'), new Promise((r) => { setTimeout(r, 700); })]);
    w.markGameDemoSeen(g, { persist: false }); const vue = document.getElementById('view'); const cards = await db.getAllCards(); const re = v ? new RegExp(v) : null;
    const nav = s.createNavigator({ container: vue, state: { lang: l, parent: p, cards, onlyReviewed: false, space: 'session' }, goHome() {}, renderAll() {}, renderAllTalk() {} });
    for (let i = 0; i < 150; i += 1) {
      nav.openGoal(g); let ask = null; for (let k = 0; k < 40 && !ask; k += 1) { ask = vue.querySelector('.exercise-body .ask'); if (!ask) await new Promise((r) => { setTimeout(r, 25); }); }
      if (!re || re.test(vue.textContent)) break; nav.leave?.();
    }
    void pause;
  }, [lang, id, parent, veut]);
  await page.waitForTimeout(900);
};
const viser = async (page) => { const q = page.locator('.exercise-body .ask').first(); if (await q.count()) { await q.evaluate((el) => el.scrollIntoView({ block: 'center' })); await page.waitForTimeout(250); } };
const ouvrir = async (page) => { const m = page.locator('.exercise-body .voix-btn').first(); if (!await m.count()) return null; await m.click(); const f = page.locator('#voix-picker'); await f.waitFor(); await page.waitForTimeout(400); return f; };
const appuyer = async (page, f, i) => { await f.locator('button:visible').nth(i).click(); await page.waitForTimeout(500); };
const bouton = (f, re) => f.getByRole('button', { name: re }).first();
const ENREGISTRER = /Enregistrer ma voix|نسجل صوتي|تسجيل صوتي/; const ARRETER = /Arrêter|حبس|إيقاف/; const TERMINE = /Terminé|ساليت|انتهيت/;
const APPLAUDIT = 'يصفق'; // aussi dans « كيصفق »

const vues = []; const vue = (n, nom, faire) => vues.push([String(n).padStart(2, '0'), nom, faire]);
vue(1, 'qui-applaudit-adulte-darija', async (page) => { await lancer(page, 'dr'); await jeu(page, 'C.9', { veut: APPLAUDIT }); await viser(page); });
vue(2, 'qui-applaudit-enfant-darija', async (page) => { await lancer(page, 'dr'); await jeu(page, 'C.9', { veut: APPLAUDIT, parent: false }); await viser(page); });
vue(3, 'qui-applaudit-darija-lettres-latines', async (page) => { await lancer(page, 'dr', 'latin'); await jeu(page, 'C.9', { veut: 'seffe9|[Aa]pplaudit|يصفق', parent: false }); await viser(page); });
vue(4, 'jeu-adulte-francais', async (page) => { await lancer(page, 'fr'); await jeu(page, 'C.9', { lang: 'fr', veut: 'applaudit' }); await viser(page); });
vue(5, 'jeu-enfant-francais', async (page) => { await lancer(page, 'fr'); await jeu(page, 'C.9', { lang: 'fr', veut: 'applaudit', parent: false }); await viser(page); });
const fenetre = async (page, lang) => { await lancer(page, lang); await jeu(page, 'C.9', { lang, veut: lang === 'fr' ? 'applaudit' : APPLAUDIT }); await viser(page); return ouvrir(page); };
vue(6, 'fenetre-francais', async (page) => { await fenetre(page, 'fr'); });
vue(7, 'fenetre-darija', async (page) => { await fenetre(page, 'dr'); });
vue(8, 'enregistre-en-cours-francais', async (page) => { const f = await fenetre(page, 'fr'); if (f) { await bouton(f, ENREGISTRER).click(); await page.waitForTimeout(700); } });
vue(9, 'voix-gardee-francais', async (page) => { const f = await fenetre(page, 'fr'); if (f) { await bouton(f, ENREGISTRER).click(); await page.waitForTimeout(500); await bouton(f, ARRETER).click(); await page.waitForTimeout(700); } });
vue(10, 'voix-gardee-darija', async (page) => { const f = await fenetre(page, 'dr'); if (f) { await bouton(f, ENREGISTRER).click(); await page.waitForTimeout(500); await bouton(f, ARRETER).click(); await page.waitForTimeout(700); } });
vue(11, 'mots-a-soi-sans-voix-darija', async (page) => { const f = await fenetre(page, 'dr'); if (f) { await f.locator('textarea').fill('شكون كيدير برافو؟'); await page.waitForTimeout(1300); } });
vue(12, 'mots-a-soi-dans-le-jeu-darija', async (page) => { const f = await fenetre(page, 'dr'); if (f) { await f.locator('textarea').fill('شكون كيدير برافو؟'); await bouton(f, TERMINE).click(); await page.waitForTimeout(600); await viser(page); } });
vue(13, 'revenir-a-kalimati-francais', async (page) => { const f = await fenetre(page, 'fr'); if (f) { await f.locator('textarea').fill('Qui dit bravo ?'); await bouton(f, TERMINE).click(); await page.waitForTimeout(500); const g = await ouvrir(page); await bouton(g, /Revenir/).click(); await page.waitForTimeout(400); } });
vue(14, 'micro-refuse-francais', async (page) => { const f = await fenetre(page, 'fr'); if (f) { await base(page, () => { window.__refus = 'NotAllowedError'; }); await bouton(f, ENREGISTRER).click(); await page.waitForTimeout(600); } });
vue(15, 'jeu-de-sons-francais', async (page) => { await lancer(page, 'fr'); await jeu(page, 'Q.1', { lang: 'fr' }); await page.locator('.photo-hint').first().evaluate((el) => el.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300); });
vue(16, 'il-elle-ils-darija', async (page) => { await lancer(page, 'dr'); await jeu(page, 'C.10', { parent: false }); await viser(page); });
vue(17, 'comment-se-sent-darija', async (page) => { await lancer(page, 'dr'); await jeu(page, 'L.4', { parent: false }); await viser(page); });
vue(18, 'oui-non-darija', async (page) => { await lancer(page, 'dr'); await jeu(page, 'L.6', { parent: false }); await viser(page); });
vue(19, 'chansons-darija', async (page) => { await lancer(page, 'dr'); await jeu(page, 'D.3', { parent: false }); });
vue(20, 'forme-couleur-darija', async (page) => { await lancer(page, 'dr'); await jeu(page, 'B.15', { parent: false }); await viser(page); });
// La page de l'Espace orthophoniste, partagée depuis l'application Android, puis ouverte seule.
const espace = async (page, lang) => {
  await page.addInitScript(() => { window.appels = []; window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: (n) => ['Filesystem', 'Share'].includes(n), nativePromise: async (nom, action, o) => { window.appels.push({ action, ...o }); return action === 'writeFile' ? { uri: `file:///cache/${o.path}` } : {}; } }; });
  await lancer(page, lang); await base(page, semerEspaces, { motDeLaFamille: 'دبدوب' }); await unlockParent(page);
  await base(page, async () => { const c = (p) => import(new URL(p, location.href).href); const [db, { buildFollowupCard }, { normalizeFollowup }] = await Promise.all([c('db.js'), c('modules/followup.js'), c('modules/followup-schema.js')]); const card = normalizeFollowup({ ...JSON.parse(JSON.stringify(await buildFollowupCard({ pour: 'deux' }))), code: 'KALI-7Q4M' }); await db.putFollowup({ code: card.code, label: '', emoji: '🦊', createdDay: card.day, updatedDay: card.day, snapshots: [card] }); });
  await page.locator('#spaces [data-space="home"]').click(); await page.locator('.period-home-card').waitFor(); await page.locator('.home-therapist').click(); await page.locator('.cab-patient').click(); await page.locator('.esp-bascule-btn[data-espace="ortho"]').click(); await page.waitForTimeout(500);
};
const partagee = async (page, lang) => {
  await espace(page, lang); await base(page, () => window.appels.splice(0)); await page.locator('.esp-imprimer').click(); await expect.poll(() => base(page, () => window.appels.at(-1)?.action), { timeout: 15000 }).toBe('share');
  const data = await base(page, () => window.appels.at(-2).data); const seule = await page.context().newPage(); await seule.setContent(Buffer.from(data, 'base64').toString('utf8')); await seule.waitForTimeout(400); return seule;
};
vue(21, 'page-partagee-darija', async (page) => partagee(page, 'dr'));
vue(22, 'page-partagee-bas-darija', async (page) => { const s = await partagee(page, 'dr'); await s.evaluate(() => scrollTo(0, document.body.scrollHeight)); await s.waitForTimeout(200); return s; });
vue(23, 'page-partagee-arabe', async (page) => partagee(page, 'ar'));
vue(24, 'page-partagee-francais', async (page) => partagee(page, 'fr'));
vue(25, 'espace-orthophoniste-darija', async (page) => { await espace(page, 'dr'); const t = page.locator('.cab-brief'); if (await t.count()) await t.evaluate((el) => el.scrollIntoView({ block: 'start' })); await page.waitForTimeout(300); await page.evaluate(() => { const boite = document.querySelector('.cab-brief'); let p = boite?.parentElement; while (p && p.scrollHeight <= p.clientHeight + 4) p = p.parentElement; if (p) p.scrollTop -= 230; }); await page.waitForTimeout(200); });

for (const [n, nom, faire] of vues) {
  test(`${n} ${nom}`, async ({ page: premiere }, info) => { let page = premiere;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const ou = `${DOSSIER}/${info.project.name}/${VERSION}`; mkdirSync(ou, { recursive: true }); let etat = 'ok';
    try { page = await faire(page) || page; if (typeof page.screenshot !== 'function' || !page.context) page = premiere; } catch (error) { etat = `GESTE RATÉ : ${String(error.message).split('\n')[0]}`; }
    await page.screenshot({ path: `${ou}/${n}-${nom}.png` });
    const d = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth).catch(() => '?'); const q = await page.locator('.ask').first().textContent({ timeout: 500 }).catch(() => '');
    appendFileSync(`${DOSSIER}/journal-photos.txt`, `${info.project.name} ${VERSION} ${n} ${nom} | ${etat} | dépasse de ${d} | ${q}\n`);
  });
}
