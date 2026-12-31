// Écrans de la 11.19 pour un guide. Rien n'est vérifié ici : on fait les vrais gestes et on photographie. Enfants inventés (« Renard », « Étoile »).
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { semerEspaces } from '../e2e/graine-espaces.mjs';
import { HOME_TILE_TALK, openTalkGrid, unlockParent, visibleCards } from '../e2e/support.mjs';

const DOSSIER = process.env.DOSSIER || 'ecrans';
const micro = () => {
  const wav = () => { const n = 9000; const v = new DataView(new ArrayBuffer(44 + n * 2)); const e = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); e(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); e(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); e(36, 'data'); v.setUint32(40, n * 2, true); for (let i = 0; i < n; i += 1) v.setInt16(44 + i * 2, Math.sin(i / 4) * 9000, true); return new Blob([v.buffer], { type: 'audio/wav' }); };
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }), enumerateDevices: async () => [], addEventListener() {}, removeEventListener() {} } });
  window.MediaRecorder = class { constructor() { this.state = 'inactive'; this.mimeType = 'audio/wav'; } static isTypeSupported() { return true; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; this.ondataavailable?.({ data: wav() }); this.onstop?.(); } addEventListener() {} };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speaking: false, pending: false, getVoices: () => [], resume() {}, addEventListener() {}, removeEventListener() {}, cancel() {}, speak(u) { setTimeout(() => u.onend?.(), 60); } } });
};

// ---------- Aides ----------
const espace = (page, nom) => page.locator('#spaces .space-btn').filter({ hasText: nom });
const aller = async (page, nom) => { await espace(page, nom).click(); await page.waitForTimeout(700); };
const cadenas = async (page) => { await unlockParent(page); await page.waitForTimeout(500); };
// Un téléphone prêt : premier réglage passé, enfant inventé, sauvegarde faite aujourd'hui (pas de rappel par-dessus l'écran).
const pret = async (page, { profil = null, nom = 'Renard', adulte = true, reglages = {}, enfant = {}, graine = false } = {}) => {
  await openTalkGrid(page);
  if (graine) await page.evaluate(semerEspaces, {});
  await page.evaluate(async ([p, n, r, e]) => {
    const at = (x) => import(new URL(x, location.href).href); const [db, aba, pro, kids] = await Promise.all([at('db.js'), at('modules/aba.js'), at('modules/profile-data.js'), at('modules/child-profiles.js')]);
    for (const [k, v] of Object.entries({ onboardingDone: true, lang: 'fr', twinLang: null, lastBackupAt: Date.now(), lastBackupContent: { at: Date.now(), medias: true, mediasAt: Date.now() }, ...r })) await db.setSetting(k, v);
    await aba.saveProfile({ name: n, ...e }); kids.renameChild('main', n, '🦊'); if (p) pro.writeUsageProfile(p);
  }, [profil, nom, reglages, enfant]);
  await page.reload(); await page.locator(HOME_TILE_TALK).waitFor(); await page.waitForTimeout(600);
  if (adulte) await cadenas(page);
};
// Amener un élément à `dy` points du haut de l'écran, dans la bonne boîte qui défile.
const amener = async (page, l, dy = 220) => {
  await l.first().evaluate((el, d) => {
    el.scrollIntoView({ block: 'start' });
    const ecart = d - el.getBoundingClientRect().top; if (ecart <= 0) return;
    let s = el.parentElement; while (s && !(s.scrollHeight > s.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
    (s || document.scrollingElement).scrollBy(0, -ecart);
  }, dy);
  await page.waitForTimeout(350);
};
const positions = {};
const cap = async (page, info, nom, cibles = {}) => {
  const ou = `${DOSSIER}/${info.project.name}`; mkdirSync(ou, { recursive: true });
  await page.waitForTimeout(250); await page.screenshot({ path: `${ou}/${nom}.png` });
  const boites = {}; for (const [k, l] of Object.entries(cibles)) { const x = l.first(); boites[k] = (await x.count()) ? await x.boundingBox() : null; }
  // Tout endroit où un code de dossier est écrit : il sera caché sur l'image.
  const codes = await page.evaluate(() => {
    const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { for (const m of n.textContent.matchAll(/KALI-[0-9A-Z]{4}/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); for (const b of r.getClientRects()) out.push({ x: b.x, y: b.y, width: b.width, height: b.height }); } }
    for (const el of document.querySelectorAll('.cab-avatar')) { const b = el.getBoundingClientRect(); if (b.width) out.push({ x: b.x, y: b.y, width: b.width, height: b.height, avatar: true }); }
    for (const el of document.querySelectorAll('input,textarea')) { if (/KALI-[0-9A-Z]{4}/.test(el.value)) { const b = el.getBoundingClientRect(); out.push({ x: b.x, y: b.y, width: b.width, height: b.height, champ: true }); } }
    return out.filter((b) => b.width > 0 && b.y < innerHeight && b.y + b.height > 0);
  });
  const boutons = await page.evaluate(() => [...document.querySelectorAll('button,summary,select,textarea,label,h2,h3,h4')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.y < innerHeight && b.y + b.height > 0; }).map((e) => `${e.tagName.toLowerCase()}: ${(e.tagName === 'SELECT' ? [...e.selectedOptions].map((o) => o.textContent).join() : e.innerText || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 140)}`));
  writeFileSync(`${ou}/${nom}.json`, JSON.stringify({ boites, codes, boutons }, null, 1));
};
const ouvrirSection = async (page, texte) => { const d = page.locator('details.card-box, section.card-box').filter({ has: page.locator('summary', { hasText: texte }) }).first(); await d.waitFor(); if (await d.getAttribute('open') === null) await d.locator('summary').first().click(); await page.waitForTimeout(300); return d; };
const reglagesParent = async (page) => { const b = page.locator('#pb-toggle'); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); await page.locator('#parent-bar .hub-section').first().waitFor(); await page.waitForTimeout(400); };
const choix = (d, texte) => d.locator('label.field').filter({ hasText: texte }).locator('select');

// Le vrai chemin : Jeux, le groupe, le jeu. On rouvre jusqu'à tomber sur la question voulue, pour que les images se suivent.
const jeu = async (page, groupe, id, veut = null) => {
  await page.evaluate(async (g) => { const w = await import(new URL('modules/widgets.js', location.href).href); w.markGameDemoSeen(g, { persist: false }); }, id);
  await aller(page, 'Jeux'); await page.locator('.kid-tile').filter({ hasText: groupe }).click();
  const ligne = page.locator('.kid-goal').filter({ has: page.locator('strong', { hasText: new RegExp(`^${id.replace('.', '\\.')}$`) }) }).first(); await ligne.waitFor();
  for (let i = 0; i < 60; i += 1) {
    await ligne.click(); await page.locator('.exercise-body .ask, .exercise-body button').first().waitFor(); await page.waitForTimeout(250);
    if (!veut || new RegExp(veut).test(await page.locator('.exercise-body').innerText())) break;
    await page.locator('.back-btn, .kid-back').first().click(); await ligne.waitFor();
  }
  await page.waitForTimeout(500);
};
const question = (page) => page.locator('.exercise-body .ask').first();
const fenetre = (page) => page.locator('#voix-picker');
const ouvrirVoix = async (page) => { await question(page).locator('.voix-btn').click(); await fenetre(page).waitFor(); await page.waitForTimeout(400); return fenetre(page); };
const b = (ou, nom) => ou.getByRole('button', { name: nom });

const vues = []; const vue = (nom, faire) => vues.push([nom, faire]);

vue('01-cadenas', async (page, info) => {
  await pret(page, { profil: 'ortho', adulte: false }); await cap(page, info, '01a-cadenas-ferme', { cadenas: page.locator('#lock') });
  await cadenas(page); await page.waitForTimeout(400); await cap(page, info, '01b-cadenas-ouvert', { cadenas: page.locator('#lock'), reglages: page.locator('#pb-toggle'), progres: espace(page, 'Progrès'), espaceOrtho: page.locator('.home-therapist') });
  await page.evaluate(() => scrollTo(0, 0)); await amener(page, page.locator('.home-therapist'), 300); await cap(page, info, '01c-accueil-ortho', { espaceOrtho: page.locator('.home-therapist') });
});
vue('01-profil', async (page, info) => {
  await pret(page); const l = page.locator('.profile-line'); await amener(page, l, 450); await cap(page, info, '01d-profil', { ligne: l }); await l.click(); await page.waitForTimeout(500); const o = page.locator('.profile-picker .profile-dest[data-profile="ortho"]'); await amener(page, page.locator('.profile-picker'), 200); await cap(page, info, '01e-choisir', { ortho: o }); await o.click(); await page.waitForTimeout(700); await cap(page, info, '01f-choisi');
});
vue('02-enfants', async (page, info) => {
  await pret(page); await page.evaluate(async () => { const k = await import(new URL('modules/child-profiles.js', location.href).href); k.addChild('Étoile', '⭐'); });
  await aller(page, 'Progrès'); await page.waitForTimeout(1200); const d = page.locator('.card-box').filter({ hasText: 'Enfants sur ce téléphone' }).last(); await d.waitFor(); if (await d.evaluate((e) => e.tagName === 'DETAILS' && !e.open)) await d.locator('summary').first().click();
  await amener(page, d, 170); await cap(page, info, '02-enfants', { ouvrir: b(d, 'Ouvrir'), ajouter: b(d, /Ajouter un enfant/), titre: d.locator('summary, h3') });
});
vue('03-version', async (page, info) => {
  await pret(page); await aller(page, 'Progrès'); await page.waitForTimeout(1200); await page.evaluate(() => scrollTo(0, document.scrollingElement.scrollHeight)); await page.waitForTimeout(400); await cap(page, info, '03a-bas-de-progres');
  const d = await ouvrirSection(page, 'À propos'); await amener(page, d, 170); await cap(page, info, '03b-a-propos', { titre: d.locator('summary') });
  appendFileSync(`${DOSSIER}/version-${info.project.name}.txt`, await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => !e.children.length && /11\.\d\d/.test(e.textContent)).map((e) => `${e.tagName}.${e.className}: ${e.textContent}`).join('\n')));
});
vue('04-voix', async (page, info) => {
  await pret(page); await aller(page, 'Jeux'); await cap(page, info, '04a-jeux', { regarde: page.locator('.kid-tile').filter({ hasText: 'Je regarde' }), parcours: page.locator('.voice-path') });
  await jeu(page, 'Je regarde', 'C.9'); await amener(page, question(page), 330); await cap(page, info, '04b-jeu-micro', { micro: question(page).locator('.voix-btn'), hautparleur: question(page).locator('button', { hasText: '🔊' }), indice: page.locator('.voix-indice'), question: question(page), photo: page.locator('.exercise-body .photo-btn') });
  const f = await ouvrirVoix(page); await cap(page, info, '04c-fenetre', { fenetre: f, enregistrer: b(f, /Enregistrer ma voix/), ecouter: b(f, /Écouter/), champ: f.locator('textarea'), autres: f.locator('.voix-autres'), termine: b(f, 'Terminé') });
  await b(f, /Enregistrer ma voix/).click(); await page.waitForTimeout(500); await cap(page, info, '04d-en-cours', { fenetre: f, arreter: b(f, /Arrêter/), etat: f.locator('.voix-etat') });
  await b(f, /Arrêter/).click(); await page.waitForTimeout(700); await cap(page, info, '04e-garde', { fenetre: f, ecouter: b(f, /Écouter/), refaire: b(f, /Refaire/), revenir: b(f, /Revenir/), etat: f.locator('.voix-etat'), termine: b(f, 'Terminé'), autres: f.locator('.voix-autres') });
  await b(f, /Revenir/).click(); await page.waitForTimeout(300); await cap(page, info, '04f-effacer', { fenetre: f, effacer: b(f, /Effacer ma voix/) });
  await page.waitForTimeout(700); await b(f, /Effacer ma voix|Revenir/).click(); await page.waitForTimeout(500); if (await b(f, /Effacer ma voix/).count()) await b(f, /Effacer ma voix/).click(); await page.waitForTimeout(500); await cap(page, info, '04g-revenue', { fenetre: f });
});
vue('05-mots', async (page, info) => {
  await pret(page); await jeu(page, 'Je regarde', 'C.9'); await amener(page, question(page), 330); let f = await ouvrirVoix(page);
  const avant = await f.locator('textarea').inputValue(); await f.locator('textarea').fill(avant.replace(/^Qui (.+?) ?\?$/, 'Montre-moi qui $1.')); appendFileSync(`${DOSSIER}/textes-${info.project.name}.txt`, `QUESTION ${avant}\n`); await page.waitForTimeout(1300); await f.locator('h2').click(); await page.waitForTimeout(400); await cap(page, info, '05a-mes-mots', { fenetre: f, champ: f.locator('textarea'), etat: f.locator('.voix-etat'), avant: f.locator('.voix-avant'), termine: b(f, 'Terminé') });
  await b(f, 'Terminé').click(); await page.waitForTimeout(600); await amener(page, question(page), 330); await cap(page, info, '05b-dans-le-jeu', { question: question(page) });
  f = await ouvrirVoix(page); await cap(page, info, '05c-liste', { fenetre: f, autres: f.locator('.voix-autres'), un: f.locator('.voix-choix').first() });
  await f.locator('.voix-choix').first().click(); await page.waitForTimeout(500); await cap(page, info, '05d-un-mot', { fenetre: f, champ: f.locator('textarea'), nom: f.locator('.voix-nom') });
  await b(f, 'Terminé').click(); await page.waitForTimeout(400); await page.waitForTimeout(1500); await page.locator('#lock').click(); await page.waitForTimeout(900); await cap(page, info, '05e-enfant-apres-cadenas');
});
vue('06-un-mot', async (page, info) => {
  await pret(page); await jeu(page, 'Je regarde', 'C.2'); await amener(page, question(page), 300); await cap(page, info, '06a-c2', { question: question(page) });
  const f = await ouvrirVoix(page); await cap(page, info, '06b-c2-fenetre', { fenetre: f, un: f.locator('.voix-choix').first() });
});
vue('07-photos', async (page, info) => {
  await pret(page); await reglagesParent(page); await cap(page, info, '07a-nos-photos', { bouton: page.locator('#photos') }); await page.locator('#photos').click(); await page.waitForTimeout(1500); await cap(page, info, '07b-galerie'); const t = page.locator('.gallery-tile'); await amener(page, t.first(), 300); await cap(page, info, '07c-galerie', { image: t.nth(1) });
  appendFileSync(`${DOSSIER}/textes-${info.project.name}.txt`, `GALERIE ${(await page.locator('.gallery-tile').allInnerTexts()).join(' | ')}\n`);
  await t.nth(1).click(); await page.waitForTimeout(500); const d = page.locator('#photo-picker'); await cap(page, info, '07d-photo', { fenetre: d, camera: d.locator('label.btn').nth(0), galerie: d.locator('label.btn').nth(2) });
});
vue('07-je-montre', async (page, info) => { await pret(page); await aller(page, 'Parler'); await page.waitForTimeout(400); const d = page.locator('.talk-adult'); await amener(page, d, 300); await cap(page, info, '07e-options-adultes', { montre: b(page, /Je montre/), imprimer: b(page, /Imprimer la grille/), ajouter: page.getByText('＋ Ajouter') }); });
vue('08-jeu-de-sons', async (page, info) => { await pret(page); await jeu(page, 'Lettres', 'Q.1'); await cap(page, info, '08-jeu-de-sons', { indice: page.locator('.voix-indice, .photo-hint') }); });
vue('09-parler', async (page, info) => {
  await pret(page); await aller(page, 'Parler'); await page.waitForTimeout(500); await cap(page, info, '09a-parler', { carte: visibleCards(page).first(), ajouter: page.getByText('＋ Ajouter'), montre: page.getByText(/Je montre/) });
  await page.locator('.talk-cat[data-cat="boire"]').click(); await page.waitForTimeout(500); await cap(page, info, '09a2-boire'); const eau = visibleCards(page).filter({ hasText: 'Eau' }); await (await eau.count() ? eau : visibleCards(page)).first().click(); const e = page.locator('#editor'); await e.waitFor(); await page.waitForTimeout(500); await cap(page, info, '09b-editeur', { camera: e.locator('label:has(#ed-camera)'), galerie: e.locator('label:has(#ed-gallery)'), picto: e.locator('#ed-arasaac-open') });
  await amener(page, e.locator('#ed-fr'), 150); await cap(page, info, '09c-mots', { fr: e.locator('#ed-fr'), sub: e.locator('#ed-sub'), ar: e.locator('#ed-ar'), dr: e.locator('#ed-dr') });
  await amener(page, e.locator('#ed-gram'), 200); await cap(page, info, '09d-couleur-masquer', { gram: e.locator('#ed-gram'), masquer: e.locator('label:has(#ed-hidden)'), ligne: e.locator('#ed-row'), col: e.locator('#ed-col') });
  const v = e.locator('[data-act="rec"]').first(); await amener(page, v, 300); await cap(page, info, '09e-voix', { rec: v }); await v.click(); await page.waitForTimeout(500); await cap(page, info, '09f-voix-en-cours', { rec: v }); await v.click(); await page.waitForTimeout(600); await cap(page, info, '09g-voix-gardee', { rec: v, enregistrer: e.locator('#ed-save') });
});
for (const [c, nom] of [[2, 'tres-grandes'], [3, 'grandes'], [4, 'moyennes'], [5, 'petites']]) vue(`10-taille-${c}`, async (page, info) => { await pret(page, { adulte: false, reglages: { cols: c } }); await page.locator(HOME_TILE_TALK).click(); await visibleCards(page).first().waitFor(); await page.waitForTimeout(700); await cap(page, info, `10-${c}-${nom}`); });
vue('11-grille', async (page, info) => {
  await pret(page); await aller(page, 'Parler'); await cap(page, info, '11z-bouton-reglages', { bouton: page.locator('#pb-toggle') }); await reglagesParent(page); await cap(page, info, '11a-reglages', { bouton: page.locator('#pb-toggle') });
  const s = page.locator('details.hub-grille'); await amener(page, s, 170); await cap(page, info, '11b-grille', { taille: page.locator('#cols'), imprimer: page.locator('#setting-sheet-btn'), ordre: page.locator('#relayout') });
  const attente = page.waitForEvent('download', { timeout: 15_000 }).catch(() => null); await page.locator('#setting-sheet-btn').click(); const d = await attente; if (d) await d.saveAs(`${DOSSIER}/${info.project.name}/reglages.pdf`); await page.waitForTimeout(600); await cap(page, info, '11c-imprime', { statut: page.locator('#setting-sheet-status'), imprimer: page.locator('#setting-sheet-btn') });
});
vue('12-palier', async (page, info) => { await pret(page); await jeu(page, 'Je regarde', 'C.9'); await amener(page, page.locator('.level-bar'), 200); appendFileSync(`${DOSSIER}/textes-${info.project.name}.txt`, `PALIERS ${(await page.locator('.level-bar select[aria-label="Paliers"] option').allInnerTexts()).join(' | ')}\n`); await cap(page, info, '12-palier', { barre: page.locator('.level-bar'), choix: page.locator('.level-bar select[aria-label="Paliers"]'), suivant: b(page, /Palier suivant/), precedent: b(page, /Palier précédent/) }); });
vue('13-aide-images', async (page, info) => {
  await pret(page); await aller(page, 'Progrès'); await page.waitForTimeout(1200); const d = await ouvrirSection(page, 'Profil de l’enfant'); await amener(page, choix(d, 'Aide avant l’erreur'), 330); await cap(page, info, '13a-aide', { aide: choix(d, 'Aide avant l’erreur'), nombre: choix(d, 'Nombre d’images'), enregistrer: b(d, 'Enregistrer le profil'), titre: d.locator('summary') });
  await choix(d, 'Nombre d’images').selectOption('2'); await b(d, 'Enregistrer le profil').click(); await page.waitForTimeout(600); await cap(page, info, '13b-aide-choisi', { nombre: choix(d, 'Nombre d’images'), enregistrer: b(d, 'Enregistrer le profil') });
  await amener(page, d, 170); await cap(page, info, '13c-profil', { titre: d.locator('summary') });
});
for (const n of [2, 4]) vue(`14-${n}-images`, async (page, info) => { await pret(page, { enfant: { fixedChoiceCount: n } }); await jeu(page, 'Je regarde', 'C.9'); await amener(page, question(page), 200); await cap(page, info, `14-${n}-images`, { question: question(page), corps: page.locator('.exercise-body') }); });
vue('15-seance', async (page, info) => {
  await pret(page); await aller(page, 'Progrès'); await page.waitForTimeout(1200); const d = await ouvrirSection(page, 'Exercices : séance'); await amener(page, d, 200); await cap(page, info, '15a-seance', { difficile: d.locator('label.row').first(), longueur: choix(d, 'Longueur d’une séance'), titre: d.locator('summary') });
  appendFileSync(`${DOSSIER}/textes-${info.project.name}.txt`, `SEANCE ${await choix(d, 'Longueur d’une séance').evaluate((s) => [...s.options].map((o) => o.textContent).join(' | '))}\n${await d.innerText()}\n\n`);
});
vue('16-atelier', async (page, info) => {
  await pret(page); await aller(page, 'Jeux'); await cap(page, info, '16a-jeux', { parcours: page.locator('.voice-path') }); await page.locator('.voice-path').click(); await page.waitForTimeout(800); await cap(page, info, '16b-atelier');
  const onglet = (n) => page.getByRole('button', { name: n }).or(page.getByRole('tab', { name: n })).first();
  await onglet(/Articulation/).click(); await page.waitForTimeout(500); await amener(page, page.locator('.dttc-pickers'), 230); await cap(page, info, '16c-articulation', { choix: page.locator('.dttc-pickers'), sons: page.locator('.dttc-pickers > .row').nth(0), longueur: page.locator('.dttc-pickers > .row').nth(1), aide: page.locator('.dttc-pickers > .row').nth(2) });
  await b(page.locator('.dttc-pickers'), 'Mot long').click().catch(() => {}); await b(page.locator('.dttc-pickers'), /Je répète après 3 s/).click(); await page.waitForTimeout(400); await amener(page, page.locator('.dttc-card'), 220); await cap(page, info, '16d-notes', { notes: page.locator('.rating-row'), modele: b(page, /Modèle/), autre: b(page, /Autre mot/), carte: page.locator('.dttc-card') }); await amener(page, page.locator('.rating-row'), 480); await cap(page, info, '16d2-notes', { notes: page.locator('.rating-row'), carte: page.locator('.dttc-card'), modele: b(page, /Modèle/) });
  await onglet(/Phrases/).click(); await page.waitForTimeout(500); await b(page, '③ Qui + fait + quoi').click(); await page.waitForTimeout(400); await amener(page, b(page, '① Un mot'), 260); await cap(page, info, '16e-phrases', { un: b(page, '① Un mot'), trois: b(page, '③ Qui + fait + quoi'), quatre: b(page, '④ Phrase longue') });
  await onglet(/Parcours/).click(); await page.waitForTimeout(500); await cap(page, info, '16f-parcours');
  await onglet(/Sons/).click(); await page.waitForTimeout(500); await cap(page, info, '16g-sons'); await onglet(/Situations/).click(); await page.waitForTimeout(500); await cap(page, info, '16h-situations');
});
vue('17-raccourcis', async (page, info) => {
  await pret(page); await aller(page, 'Progrès'); await page.waitForTimeout(1200); const d = page.locator('#kid-shortcuts-settings'); if (await d.getAttribute('open') === null) await d.locator('summary').click(); await d.locator('select').nth(2).selectOption('boire'); await b(d, 'Enregistrer les raccourcis').click(); await page.waitForTimeout(600); await amener(page, d, 260); await cap(page, info, '17a-raccourcis', { choix: d.locator('select').nth(2), tous: d.locator('.row.wrap').first(), enregistrer: b(d, 'Enregistrer les raccourcis'), titre: d.locator('summary') });
  await page.locator('#lock').click(); await page.waitForTimeout(900); await aller(page, 'Parler').catch(() => {}); await cap(page, info, '17b-enfant', { rail: page.locator('.util-rail') });
});
vue('18-journee', async (page, info) => {
  await pret(page); await aller(page, 'Ma journée'); await page.waitForTimeout(700); await page.locator('.sched-tab').filter({ hasText: 'Matin' }).first().click(); await page.waitForTimeout(500);
  const rangs = page.locator('.sched-row'); await amener(page, rangs.nth(1), 250); await cap(page, info, '18a-journee', { remplacer: rangs.nth(1).getByRole('button', { name: /Remplacer/ }), pas: rangs.nth(1).getByRole('button', { name: /Pas aujourd/ }), onglets: page.locator('.sched-tabs') });
  await page.locator('.sched-tab').last().click(); await page.waitForTimeout(500); await amener(page, rangs.nth(1), 250); await cap(page, info, '18b-weekend', { remplacer: rangs.nth(1).getByRole('button', { name: /Remplacer/ }), pas: rangs.nth(1).getByRole('button', { name: /Pas aujourd/ }) });
  await rangs.nth(1).getByRole('button', { name: /Remplacer/ }).click(); await page.waitForTimeout(600); const dlg = page.locator('dialog[open]').last(); await cap(page, info, '18c-remplacer', { aujourdhui: b(dlg, /Juste pour aujourd/), toujours: b(dlg, /Toujours dans cette routine/), un: dlg.locator('.choice').first() });
  await dlg.locator('.choice').first().click(); await page.waitForTimeout(700); await amener(page, rangs.nth(1), 250); await cap(page, info, '18d-remplace', { rang: rangs.nth(1) });
  await rangs.nth(2).getByRole('button', { name: /Pas aujourd/ }).click(); await page.waitForTimeout(600); await amener(page, rangs.nth(2), 250); await cap(page, info, '18e-pas-aujourdhui', { rang: rangs.nth(2) });
});
vue('19-routine', async (page, info) => {
  await pret(page); await aller(page, 'Ma journée'); await page.waitForTimeout(700); await page.locator('.sched-tab').filter({ hasText: 'Matin' }).first().click(); await page.waitForTimeout(400); const m = b(page, /Modifier toute la routine/); await amener(page, m, 300); await cap(page, info, '19a-choix-adulte', { modifier: m, surprise: b(page, /Changement/), imprimer: b(page, /Imprimer/) });
  await m.click(); await page.waitForTimeout(700); await cap(page, info, '19b-editeur'); const e = page.locator('.ed-step').first(); await amener(page, e, 200); await cap(page, info, '19c-etape', { haut: b(e, '↑'), bas: b(e, '↓'), visible: b(e, /Visible/), voix: b(e, /Voix FR/), voixDr: b(e, /Voix Darija/), photo: e.locator('.photo-btn'), remplacer: b(e, /Remplacer par/), etape: e });
  const a = b(page, /Ajouter une étape/); await amener(page, a, 500); await cap(page, info, '19d-ajouter', { ajouter: a });
});
vue('20-cabinet', async (page, info) => {
  await pret(page, { profil: 'ortho' }); await aller(page, 'Accueil'); await page.locator('.home-therapist').click(); await page.locator('.screen.cabinet').waitFor(); await page.waitForTimeout(600); await cap(page, info, '20a-cabinet', { creer: b(page, /Créer un dossier/) });
  await b(page, /Créer un dossier/).first().click(); await page.waitForTimeout(400); await page.getByLabel(/Surnom local/).fill('Renard'); await amener(page, page.locator('.cab-new'), 200); await cap(page, info, '20b-surnom', { surnom: page.getByLabel(/Surnom local/), creer: b(page, 'Créer le dossier'), code: page.getByLabel(/Code déjà utilisé/) });
  await b(page, 'Créer le dossier').click(); await page.waitForTimeout(800); await cap(page, info, '20c-code', { copier: b(page, /Copier le code/), recu: b(page, /J’ai reçu la fiche/) });
});
vue('21-plan', async (page, info) => {
  await pret(page, { profil: 'ortho', graine: true });
  await page.evaluate(async () => { const c = (p) => import(new URL(p, location.href).href); const [db, { buildFollowupCard }, { normalizeFollowup }] = await Promise.all([c('db.js'), c('modules/followup.js'), c('modules/followup-schema.js')]); const card = normalizeFollowup({ ...JSON.parse(JSON.stringify(await buildFollowupCard({ pour: 'ortho' }))), code: 'KALI-7Q4M' }); await db.putFollowup({ code: card.code, label: 'Renard', emoji: '🦊', createdDay: card.day, updatedDay: card.day, snapshots: [card] }); });
  await aller(page, 'Accueil'); await page.locator('.home-therapist').click(); await page.locator('.cab-patient').click(); await page.waitForTimeout(700); const o = page.locator('.esp-bascule-btn[data-espace="ortho"]'); if (await o.count()) await o.click(); await page.waitForTimeout(500); await cap(page, info, '21a-dossier', { onglets: page.locator('.cab-tabs') });
  for (const [t, n] of [['Communication', '21b-communication'], ['Sons', '21c-sons']]) { await page.locator('.cab-tab').filter({ hasText: t }).click(); await page.waitForTimeout(500); await cap(page, info, n); }
  await page.locator('.cab-tab').first().click(); await page.waitForTimeout(400); const p = page.locator('.cab-plan-panel'); const t = p.locator('[data-lotaa="plan-toggle"]'); await amener(page, t, 300); await cap(page, info, '21d-preparer', { preparer: t, envoyer: p.locator('.cab-plan-send') });
  if (await t.getAttribute('aria-expanded') === 'false') await t.click(); await page.waitForTimeout(700); const a = p.locator('.esp-ajout'); for (const m of ['c-base-encore', 'c-base-aide-moi']) await p.locator(`.esp-case[data-mot="${m}"]`).click();
  await p.getByLabel('Chercher un mot de Kalimati').fill('ouvrir'); await p.locator('.esp-case[data-mot="c-actions-ouvrir"]').click(); await p.getByLabel('Chercher un mot de Kalimati').fill(''); await page.waitForTimeout(400); await amener(page, a, 190); await cap(page, info, '21e-mots', { mots: p.locator('.esp-mots'), choisis: p.locator('.esp-mots-choisis'), chercher: p.getByLabel('Chercher un mot de Kalimati') });
  await p.getByLabel('Son à travailler').selectOption({ index: 1 }); await page.waitForTimeout(400); await p.getByLabel('Refaire le point').selectOption({ label: 'Dans 4 semaines' }).catch(() => {}); await page.waitForTimeout(300); await amener(page, p.getByLabel('Son à travailler'), 260); await cap(page, info, '21f-son', { son: p.getByLabel('Son à travailler'), grille: p.locator('.esp-choix-grille'), revoir: p.getByLabel('Refaire le point') });
  const g = p.locator('.cab-plan-save'); await amener(page, g, 450); await cap(page, info, '21g-garder', { garder: g }); await g.click(); await page.waitForTimeout(700); await amener(page, g, 450); await cap(page, info, '21h-garde', { garder: g, statut: p.locator('.cab-plan-status') });
  const envoyer = p.locator('.cab-plan-send'); await amener(page, envoyer, 400); await cap(page, info, '21i-envoyer', { envoyer, version: p.locator('.cab-plan-version') });
  const attente = page.waitForEvent('download', { timeout: 15_000 }).catch(() => null); await envoyer.click(); const d = await attente; let chemin = null; if (d) { chemin = `/tmp/plan-${info.project.name}/${d.suggestedFilename()}`; await d.saveAs(chemin); appendFileSync(`${DOSSIER}/textes-${info.project.name}.txt`, `PLAN nom du fichier : ${d.suggestedFilename()}\n`); } await page.waitForTimeout(500); await cap(page, info, '21j-envoye', { envoyer });
  if (!chemin) return;
  // Chez la famille : un autre téléphone, vide, avec un autre enfant inventé.
  const c = await page.context().browser().newContext({ ...info.project.use, baseURL: info.project.use.baseURL }); const f = await c.newPage(); f.setDefaultTimeout(8_000); await f.addInitScript(micro); await f.route((u) => !/^http:\/\/127\.0\.0\.1/.test(u.href) && !/^(blob|data):/.test(u.href), (r) => r.abort());
  await pret(f, { nom: 'Renard', reglages: { followupTherapistCode: 'KALI-7Q4M' } }); await reglagesParent(f); const s = f.locator('details.hub-profil'); await amener(f, s, 170); const r = s.locator('.plan-receive-btn'); await cap(f, info, '22a-famille-recu', { recu: r });
  await s.locator('input[type="file"]').setInputFiles(chemin); await f.locator('.plan-apply').waitFor(); await amener(f, s.locator('.plan-import-box'), 170); await cap(f, info, '22b-apercu', { appliquer: f.locator('.plan-apply'), non: f.locator('.plan-cancel') });
  await f.locator('.plan-apply').click(); await f.waitForTimeout(700); await cap(f, info, '22c-applique'); await f.locator('#pb-toggle').click().catch(() => {}); await aller(f, 'Accueil'); await f.locator('.plan-pro').first().waitFor(); await amener(f, f.locator('.plan-pro').first(), 200); await cap(f, info, '22d-accueil-plan', { plan: f.locator('.plan-pro').first(), oui: f.locator('.plan-pro [data-reponse="oui"]') }); await c.close();
});
vue('23-sauvegarde', async (page, info) => {
  await pret(page); await reglagesParent(page); const s = page.locator('details.hub-sauvegarde'); await page.locator('#backup-media').check(); await amener(page, s, 170); await cap(page, info, '23a-sauvegarde', { case: page.locator('label:has(#backup-media)'), sauvegarder: page.locator('#export') });
  await page.locator('#export').click(); await page.waitForTimeout(1500); await amener(page, page.locator('#backup-panel'), 170); await cap(page, info, '23b-pret', { fichier: b(page, /Enregistrer le fichier/) });
  const attente = page.waitForEvent('download', { timeout: 10_000 }).catch(() => null); await b(page.locator('#backup-panel'), /Enregistrer le fichier/).first().click(); await attente; await page.waitForTimeout(700); await cap(page, info, '23c-trouve', { trouve: b(page, /Je l’ai trouvé/) });
});
vue('24-sauvegarde-cabinet', async (page, info) => {
  await pret(page); await page.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); await db.putFollowup({ code: 'KALI-7Q4M', label: 'Étoile', emoji: '⭐', createdDay: '2026-12-01', updatedDay: '2026-12-01', snapshots: [] }); });
  await reglagesParent(page); await page.locator('#export').click(); await page.waitForTimeout(1500); await amener(page, page.locator('#backup-panel'), 170); await cap(page, info, '24-dossiers-dans-le-fichier'); appendFileSync(`${DOSSIER}/textes-${info.project.name}.txt`, `SAUVEGARDE CABINET ${await page.locator('#backup-panel').innerText()}\n\n`);
});
vue('25-langue', async (page, info) => {
  await pret(page); await aller(page, 'Parler'); await cap(page, info, '25a-langue', { langue: page.locator('#btn-lang') }); await page.locator('#btn-lang').click(); await page.waitForTimeout(500); await cap(page, info, '25b-langues', { darija: page.locator('.lang-dialog .lang-choice').filter({ hasText: /Darija|الدارجة/ }) });
});
vue('26-darija', async (page, info) => { await pret(page, { adulte: false, reglages: { lang: 'dr', darijaScript: 'arabe' } }); await page.locator(HOME_TILE_TALK).click(); await visibleCards(page).first().waitFor(); await page.waitForTimeout(700); await cap(page, info, '26-darija'); });
vue('27-famille-partage', async (page, info) => {
  await pret(page, { graine: true }); await aller(page, 'Progrès'); await page.waitForTimeout(1200); const o = page.locator('.fiche-pour-btn[data-pour="ortho"]'); await o.click(); await page.waitForTimeout(400); await amener(page, page.locator('.fiche-pour'), 260); await cap(page, info, '27-partage', { ortho: o, preparer: b(page, /Préparer la fiche/), code: page.getByLabel(/Code du dossier/) });
});
vue('28-ecran-enfant', async (page, info) => { await pret(page, { adulte: false }); await page.waitForTimeout(500); await cap(page, info, '28a-accueil-enfant'); await aller(page, 'Ma journée'); await page.waitForTimeout(600); await cap(page, info, '28b-journee-enfant'); });

// Demandés pour les images à partager : la carte « Eau » avec la photo inventée d'un verre, et une promenade remplacée par un puzzle.
vue('30-verre', async (page, info) => {
  const verre = new URL('./verre.jpg', import.meta.url).pathname; await pret(page); await aller(page, 'Parler'); await page.locator('.talk-cat[data-cat="boire"]').click(); await page.waitForTimeout(600); const eau = () => visibleCards(page).filter({ hasText: 'Eau' }).first(); await cap(page, info, '30a-avant', { eau: eau() });
  await eau().click(); const e = page.locator('#editor'); await e.waitFor(); await page.waitForTimeout(400); await e.locator('#ed-gallery').setInputFiles(verre); await page.waitForTimeout(2500); await cap(page, info, '30b-editeur-photo', { camera: e.locator('label:has(#ed-camera)'), galerie: e.locator('label:has(#ed-gallery)') });
  await e.locator('#ed-save').click(); await page.waitForTimeout(1200); await cap(page, info, '30c-apres', { eau: eau() });
});
vue('31-promenade', async (page, info) => {
  await pret(page); await aller(page, 'Ma journée'); await page.waitForTimeout(700); await page.locator('.sched-tab').last().click(); await page.waitForTimeout(500);
  const rangs = page.locator('.sched-row'); const i = (await rangs.allInnerTexts()).findIndex((t) => /Promenade/.test(t)); const r = rangs.nth(i); const pas = r.getByRole('button', { name: /Pas aujourd/ });
  await amener(page, r, 250); await cap(page, info, '31a-promenade', { rang: r, remplacer: r.getByRole('button', { name: /Remplacer/ }), pas });
  await pas.click(); await page.waitForTimeout(600); await amener(page, r, 250); await cap(page, info, '31b-barree', { rang: r });
  await page.locator('#lock').click(); await page.waitForTimeout(900); await aller(page, 'Ma journée'); await page.waitForTimeout(600); const t = page.locator('.sched-tab').last(); if (await t.isVisible()) { await t.click(); await page.waitForTimeout(500); } await amener(page, r, 250); await cap(page, info, '31c-enfant-barree', { rang: r });
});
vue('32-puzzle', async (page, info) => {
  await pret(page); await aller(page, 'Ma journée'); await page.waitForTimeout(700); await page.locator('.sched-tab').last().click(); await page.waitForTimeout(500);
  const rangs = page.locator('.sched-row'); const i = (await rangs.allInnerTexts()).findIndex((t) => /Promenade/.test(t)); const r = rangs.nth(i);
  await r.getByRole('button', { name: /Remplacer/ }).click(); await page.waitForTimeout(600); const dlg = page.locator('dialog[open]').last(); const puzzle = dlg.locator('.choice').filter({ hasText: /Puzzle/ }).first(); await cap(page, info, '32a-choisir', { fenetre: dlg, aujourdhui: b(dlg, /Juste pour aujourd/), toujours: b(dlg, /Toujours dans cette routine/), puzzle });
  await puzzle.click(); await page.waitForTimeout(700); await amener(page, r, 250); await cap(page, info, '32b-remplacee', { rang: r });
});

vue('33-grand-eau', async (page, info) => { await pret(page); await aller(page, 'Parler'); await page.locator('.talk-cat[data-cat="boire"]').click(); await page.waitForTimeout(600); await cap(page, info, '33-eau', { eau: visibleCards(page).filter({ hasText: 'Eau' }).first() }); });
vue('34-grand-promenade', async (page, info) => {
  await pret(page); await aller(page, 'Ma journée'); await page.waitForTimeout(700); await page.locator('.sched-tab').last().click(); await page.waitForTimeout(500);
  const rangs = page.locator('.sched-row'); const i = (await rangs.allInnerTexts()).findIndex((t) => /Promenade/.test(t)); const r = rangs.nth(i); await r.getByRole('button', { name: /Pas aujourd/ }).click(); await page.waitForTimeout(600);
  await page.locator('#lock').click(); await page.waitForTimeout(900); await aller(page, 'Ma journée'); await page.waitForTimeout(600); const t = page.locator('.sched-tab').last(); if (await t.isVisible()) { await t.click(); await page.waitForTimeout(500); } await amener(page, r, 250); await cap(page, info, '34-promenade-barree', { rang: r });
});

for (const [nom, faire] of vues) {
  test(nom, async ({ page }, info) => {
    page.setDefaultTimeout(8_000); mkdirSync(DOSSIER, { recursive: true }); await page.addInitScript(micro); await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route((u) => !/^http:\/\/127\.0\.0\.1/.test(u.href) && !/^(blob|data):/.test(u.href), (r) => r.abort());
    let etat = 'ok'; try { await faire(page, info); } catch (error) { etat = `GESTE RATÉ : ${String(error.message).replace(/\u001b\[[0-9;]*m/g, '').split('\n').slice(0, 4).join(' / ')} @ ${String(error.stack).match(/ecrans\.spec\.mjs:\d+:\d+/)?.[0]}`; mkdirSync(`${DOSSIER}/${info.project.name}`, { recursive: true }); await page.screenshot({ path: `${DOSSIER}/${info.project.name}/ECHEC-${nom}.png` }).catch(() => {}); }
    appendFileSync(`${DOSSIER}/etat.txt`, `${info.project.name} ${nom} | ${etat}\n`);
  });
}
void positions;
