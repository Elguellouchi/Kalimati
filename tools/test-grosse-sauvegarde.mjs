#!/usr/bin/env node
/**
 * 02/01/2027 : une très grosse sauvegarde (27 vidéos et plus) se rouvre. Elle était bonne, mais la lire en un seul texte dépassait ce qu'un
 * navigateur sait garder : la famille lisait « Ce fichier n'est pas une sauvegarde Kalimati » après « ✅ Sauvegarde faite ».
 * Tout est inventé : aucun enfant réel. Dans de vrais navigateurs : tools/e2e/grosse-sauvegarde.spec.mjs.
 *   node tools/test-grosse-sauvegarde.mjs vrai chiffree                 seulement ces parties
 *   KALIMATI_DOSSIER=/chemin/ancien node tools/test-grosse-sauvegarde.mjs   sur le code d'avant (a982202) : « vrai », « chiffree » et « application » y échouent
 */
import assert from 'node:assert/strict';
import { constants } from 'node:buffer';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { attendre, questions } from './fausse-page.mjs';

const RACINE = path.resolve(process.env.KALIMATI_DOSSIER || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const mod = (p) => import(pathToFileURL(path.join(RACINE, p)).href);
await mod('modules/storage.js');
const B = await mod('backup.js'); const db = await mod('db.js');
const L = await mod('modules/lecture-par-morceaux.js').catch(() => ({ GROS_FICHIER: 5e7 }));

globalThis.FileReader ??= class { readAsDataURL(blob) { blob.arrayBuffer().then((b) => { this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(b).toString('base64')}`; this.onload?.(); }, (e) => this.onerror?.(e)); } };

const choisis = process.argv.slice(2); let controles = 0; const erreurs = [];
const vrai = (ok, message) => { controles += 1; assert.ok(ok, message); };
const pareil = (a, b, message) => { controles += 1; assert.deepEqual(a, b, message); };
async function partie(nom, titre, faire) {
  if (choisis.length && !choisis.includes(nom)) return;
  const debut = Date.now();
  try { await faire(); console.log(`✅ ${nom} — ${titre} (${((Date.now() - debut) / 1000).toFixed(1)} s)`); } catch (error) { erreurs.push(nom); console.log(`❌ ${nom} — ${titre}\n   ${String(error?.message || error).split('\n').slice(0, 4).join('\n   ')}`); }
}

// ---------- De quoi comparer ----------
const LIMITE = constants.MAX_STRING_LENGTH; // le plus long texte que ce moteur sait garder : le même que Chrome
const PAS_UNE_SAUVEGARDE = 'Ce fichier n\'est pas une sauvegarde Kalimati.';
const alea = (taille) => { const octets = new Uint8Array(taille); for (let i = 0; i < taille; i += 65536) crypto.getRandomValues(octets.subarray(i, Math.min(taille, i + 65536))); return octets; };
const empreinte = async (blob) => `${blob.type} ${blob.size} ${Buffer.from(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())).toString('hex')}`;
// Tout ce qui est lu, les photos et les vidéos remplacées par leur empreinte : deux lectures se comparent en entier.
async function aPlat(valeur) {
  if (valeur instanceof Blob) return empreinte(valeur);
  if (Array.isArray(valeur)) return Promise.all(valeur.map(aPlat));
  if (valeur && typeof valeur === 'object') return Object.fromEntries(await Promise.all(Object.entries(valeur).map(async ([cle, v]) => [cle, await aPlat(v)])));
  return valeur;
}
// Une liste restée dans le fichier redevient une liste ordinaire.
async function toutLire(fichier, pas) {
  const lu = await L.lireParMorceaux(fichier, pas);
  if (lu && typeof lu === 'object') for (const [cle, v] of Object.entries(lu)) {
    if (L.octetsDuTexte(v)) lu[cle] = Buffer.from(await L.octetsDuTexte(v)).toString('base64');
    else if (L.estListe(v) && !Array.isArray(v)) { const liste = []; for await (const element of v) liste.push(element); lu[cle] = liste; }
  }
  return lu;
}
const essayer = async (faire) => { try { return { lu: await faire() }; } catch { return { refuse: true }; } };
// Le plus long morceau changé en texte pendant une lecture.
// `ensemble` : combien de vidéos sont en texte en même temps, avant d'être redevenues de vrais fichiers.
async function plusLongTexte(faire) {
  let long = 0; let attente = 0; let ensemble = 0; const [lire, texte, Vrai] = [TextDecoder.prototype.decode, Blob.prototype.text, Blob]; const voir = (n) => { long = Math.max(long, n); if (n > 1.5e7) { attente += 1; ensemble = Math.max(ensemble, attente); } };
  TextDecoder.prototype.decode = function decode(o, ...a) { voir(o?.byteLength || 0); return lire.call(this, o, ...a); }; Blob.prototype.text = function text() { voir(this.size); return texte.call(this); };
  globalThis.Blob = new Proxy(Vrai, { construct(_, a) { if (/^video/.test(a[1]?.type || '')) attente -= 1; return new Vrai(...a); } });
  try { return [await faire(), long, ensemble]; } finally { TextDecoder.prototype.decode = lire; Blob.prototype.text = texte; globalThis.Blob = Vrai; }
}
// Du vide devant rend un petit fichier plus gros que le seuil, sans rien y changer.
const BLANC = new Blob([new Uint8Array(L.GROS_FICHIER + 1).fill(0x20)]);
const grossir = (texte, nom = 'kalimati-sauvegarde-2027-01-02.json') => new File([BLANC, texte], nom, { type: 'application/json' });

const image = (n) => new Blob([alea(300 + n)], { type: 'image/jpeg' }); const voix = (n) => new Blob([alea(200 + n)], { type: 'audio/webm' });
const famille = async () => (await B.buildBackupFile({
  cards: [
    { id: 'c-1', cat: 'jouer', fr: 'Balançoire « ] } , : " \\ »', dr: 'الزعلولة 🛝', ar: 'أُرْجُوحَة', emoji: '👨‍👩‍👧', order: 1, photo: image(1), video: new Blob([alea(900)], { type: 'video/mp4' }), audios: { fr: voix(1), dr: voix(2) } },
    { id: 'c-2', cat: 'manger', fr: 'Pain', dr: 'خبز 🥖', ar: 'خُبْز', emoji: '🥖', order: 2, photo: null, audios: {} },
    { id: 'c-3', cat: 'boire', fr: 'Eau\\', dr: 'ما 💧', ar: 'مَاء', emoji: '💧', order: 3, photo: image(3), audios: { ar: voix(3) } },
  ],
  trials: [{ id: 't-1', goalId: 'B.1', ts: 1767000000000, day: '2025-12-29', result: 'plus' }, { id: 't-2', goalId: 'C.1', ts: 1767000001000, day: '2025-12-29', result: 'minus', meta: { suite: [1, [2]] } }],
  settings: { lang: 'dr', cols: 4, stories: [{ id: 'h-1', title: 'Chez le coiffeur ✂️', pages: [{ text: 'On s’assoit.', photo: image(4) }] }] },
  visuals: [{ key: 'obj:pomme', blob: image(5), ts: 1767000000000, meta: { source: 'camera' } }],
  sceneImages: [{ id: 's-1', blob: image(6) }],
  includeMedia: true,
})).text().then((t) => t.replace('"cards":[', '"cards":[null,12,{"id":"c-sans-mot"},')); // trois éléments qui ne sont pas des cartes

// ---------- Les parties ----------
await partie('pareil', 'lu par morceaux ou d’un coup, c’est la même chose, où que tombent les coupures', async () => {
  const sauvegarde = await famille(); const objet = JSON.parse(sauvegarde);
  const retourne = JSON.stringify(Object.fromEntries(Object.entries(objet).reverse()));
  const textes = { 'une sauvegarde': sauvegarde, 'les clés à l’envers': retourne, 'mise en page': JSON.stringify(objet, null, 2), 'avec des tabulations et des retours': JSON.stringify(objet, null, '\t').replace(/\n/g, '\r\n'), 'marque du début': `\uFEFF${sauvegarde}`,
    'listes vides': '{"format":"kalimati-backup-v5","cards":[],"visuals":[ ],"sceneImages":[\n]}', 'des éléments de toute sorte': '{"cards":[1,"a]}\\"",null,true,[1,[2,"]"]],{"cards":[{"cards":[]}]},-1.5e3 , {} ],"x":{"cards":[1,2]},"visuals":null,"sceneImages":{"a":[1]}}',
    'une clé écrite autrement': '{"\\u0063ards":[{"id":"é"}],"cards\\"":[1]}', 'deux fois la même clé': '{"cards":[1,2],"cards":[3],"visuals":[1],"visuals":"non"}', 'des barres avant le guillemet': '{"cards":["\\\\","\\\\\\"","\\\\\\\\"],"a\\\\":1}', 'pas un objet': '[["cards"],[1]]', 'un mot': '"cards"', 'un nombre': '12' };
  for (const [nom, texte] of Object.entries(textes)) for (const pas of [1, 2, 3, 5, 7, 64, 4096]) {
    if (texte.length > 4000 && pas < 3 && nom !== 'une sauvegarde') continue;
    pareil(await toutLire(new Blob([texte]), pas), JSON.parse(texte.replace(/^\uFEFF/, '')), `${nom}, morceaux de ${pas}`);
  }
});

await partie('abime', 'un fichier coupé ou abîmé est refusé par les deux lectures, ou lu pareil', async () => {
  const texte = JSON.stringify({ format: 'kalimati-backup-v5', exportedAt: '2027-01-02T10:00:00.000Z', cards: [{ id: 'c-1', fr: 'Pain « é »', dr: 'خبز 🥖', cat: 'manger', photo: { type: 'image/jpeg', data: 'QUJD' } }, { id: 'c-2', fr: 'a\\"b', cat: 'x' }], visuals: [{ key: 'obj:a', data: 'x' }], sceneImages: [], trials: [[1, { a: ']' }]] });
  const octets = new TextEncoder().encode(texte);
  const compare = async (morceau, quoi) => {
    const blob = new Blob([morceau]); const avant = await essayer(async () => JSON.parse(await blob.text()));
    for (const pas of [3, 4096]) pareil(await essayer(() => toutLire(blob, pas)), avant, `${quoi}, morceaux de ${pas}`);
  };
  for (let n = 0; n < octets.length; n += 1) await compare(octets.slice(0, n), `coupé après ${n} octets`);
  let graine = 20270102; const hasard = (n) => { graine = (graine * 1103515245 + 12345) % 2147483648; return Math.floor(graine / 65536) % n; };
  const SIGNES = [...'"\\[]{},: \n1a'].map((c) => c.charCodeAt(0)).concat(0xd8, 0xf0, 0x9f, 0xff, 0);
  await compare(new TextEncoder().encode(texte.replace('{"id":"c-1"', '\uFEFF{"id":"c-1"')), 'une marque du début au milieu');
  for (let n = 0; n < 4000; n += 1) {
    const faux = octets.slice(); const sorte = hasard(3); const ou = hasard(faux.length);
    if (sorte === 0) { faux[ou] = SIGNES[hasard(SIGNES.length)]; await compare(faux, `faute ${n} : un signe changé à ${ou}`); }
    else if (sorte === 1) await compare(new Blob([faux.slice(0, ou), faux.slice(ou + 1 + hasard(6))]), `faute ${n} : un trou à ${ou}`);
    else await compare(new Blob([faux.slice(0, ou), new Uint8Array([SIGNES[hasard(SIGNES.length)]]), faux.slice(ou)]), `faute ${n} : un signe en trop à ${ou}`);
  }
});

await partie('formats', 'les formats v1 à v5 reviennent pareil, petits ou gros ; les autres fichiers sont refusés avec la phrase d’aujourd’hui', async () => {
  const sauvegarde = await famille(); vrai(sauvegarde.includes('"kalimati-backup-v5"'), 'format d’aujourd’hui');
  for (const v of [1, 2, 3, 4, 5]) {
    const texte = sauvegarde.replace('kalimati-backup-v5', `kalimati-backup-v${v}`);
    const [petit, gros] = [await B.readBackup(new File([texte], 'a.json')), await B.readBackup(grossir(texte))];
    for (const lu of [petit, gros]) for (const photo of lu.visuals) delete photo.ts; // sans date dans le fichier, c'est l'heure de la lecture
    vrai(petit.cards.length === 3 && petit.trials.length === 2 && petit.visuals.length === 1 && petit.sceneImages.length === 1 && petit.settings.stories.length === 1, `v${v} : tout est lu`);
    pareil(await aPlat(gros), await aPlat(petit), `v${v} : pareil`);
  }
  const refus = async (texte) => { const dit = []; for (const f of [new File([texte], 'a.json'), grossir(texte)]) dit.push(await B.readBackup(f).then(() => 'accepté', (e) => e.message)); return dit; };
  const coupe = sauvegarde.slice(0, Math.floor(sauvegarde.length * 0.6));
  for (const [nom, texte] of Object.entries({ coupe, 'un guillemet perdu au milieu': sauvegarde.replace('"c-3"', '"c-3'), 'une carte abîmée au milieu': sauvegarde.replace('"c-3"', '"c-3"x'), 'une image abîmée': sauvegarde.replace('"key":', '"key"'), 'une image de scène coupée': sauvegarde.slice(0, -30), 'rien dedans': '', 'un autre JSON': '{"format":"autre","cards":[]}', 'une grille': '{"cards":[{"id":"a"}]}', 'une liste': '[1,2]', 'un texte': 'Bonjour', null: 'null', 'pas de cartes': '{"format":"kalimati-backup-v5","cards":{}}', 'deux fichiers collés': sauvegarde + sauvegarde })) pareil(await refus(texte), [PAS_UNE_SAUVEGARDE, PAS_UNE_SAUVEGARDE], nom);
  const neuf = await refus(sauvegarde.replace('kalimati-backup-v5', 'kalimati-backup-v9')); vrai(neuf[0] === neuf[1] && /version plus récente/.test(neuf[0]), 'une version plus récente : la même phrase');
});

await partie('ancien', 'un ancien dossier chiffré (avant la 11.07) s’ouvre comme avant, petit ou gros', async () => {
  const { lireSauvegarde } = await mod('modules/restauration.js'); const { encryptPayload } = await mod('modules/admin-beta.js'); const CLE = 'ABCD-EFGH-IJKL-MNOP-QRST';
  const dossier = await encryptPayload({ cards: [{ id: 'c-vieux', fr: 'Pain', cat: 'manger', video: `data:video/mp4;base64,${Buffer.from(alea(6e6)).toString('base64')}` }], trials: [], settings: {} }, CLE);
  for (const f of [new File([dossier], 'a.enc'), grossir(dossier, 'a.enc')]) { const lu = await lireSauvegarde(f, CLE); pareil([lu.cards[0]?.fr, lu.cards[0]?.video?.size], ['Pain', 6e6], `${f.size} octets`); }
});

await partie('petit', 'un petit fichier garde le chemin d’avant : lu une fois, d’un seul coup', async () => {
  const fichier = new File([await famille()], 'a.json'); let lus = 0; let tranches = 0;
  fichier.text = function text() { lus += 1; return File.prototype.text.call(this); }; fichier.slice = function slice(...a) { tranches += 1; return File.prototype.slice.apply(this, a); };
  await B.readBackup(fichier); pareil([lus, tranches], [1, 0], 'un texte, aucun morceau');
  const serre = new File([await famille()], 'a.json'); serre.text = async () => { throw new DOMException('mémoire', 'NotReadableError'); }; vrai((await B.readBackup(serre)).cards.length === 3, 'si la mémoire manque pour un seul texte, le fichier est lu par morceaux');
});

await partie('geste', 'par le vrai chemin de l’écran : un gros fichier abîmé n’écrit rien, un bon revient', async () => {
  const { proposerRestauration } = await mod('modules/restauration.js'); globalThis.location.reload = () => {};
  const sauvegarde = (await famille()).replace(/"c-(\d)"/g, '"c-gros-$1"'); const demander = async () => null;
  const ids = async () => (await db.getAllCards()).map((c) => c.id).sort(); const avant = await ids();
  for (const texte of [sauvegarde.slice(0, -40), sauvegarde.replace('"c-gros-3"', '"c-gros-3'), sauvegarde.replace('"c-gros-3"', '"c-gros-3"x')]) {
    questions.length = 0; pareil(await proposerRestauration(grossir(texte), { demander }), false, 'refusé'); await attendre(20);
    vrai(/Rien n’a été changé sur ce téléphone/.test(questions.at(-1)) && !questions.some((q) => /Ajouter \d+ carte/.test(q)), `l’écran le dit, et ne propose rien (${questions.at(-1)?.slice(0, 120)})`); pareil(await ids(), avant, 'rien n’est écrit');
  }
  questions.length = 0; pareil(await proposerRestauration(grossir(sauvegarde), { demander }), true, `le bon revient (${questions.at(-1)?.slice(0, 120)})`);
  const la = (await db.getAllCards()).find((c) => c.id === 'c-gros-1'); vrai(la?.video?.size === 900 && la.photo.size === 301 && la.dr === 'الزعلولة 🛝', 'avec sa vidéo, sa photo et ses mots');
});

await partie('fabrique', 'un gros fichier est fabriqué sans garder le texte de toutes les vidéos, et son contenu est le même', async () => {
  const video = new Blob([alea(15 * 1024 * 1024)], { type: 'video/mp4' }); const cards = Array.from({ length: 6 }, (_, i) => ({ id: `c-${i}`, cat: 'jouer', fr: 'é', dr: '😀', video, photo: image(i), audios: { fr: voix(i) } }));
  const autour = { visuals: [7, 8, 9].map((n) => ({ key: `obj:pomme-${n}`, blob: image(n), ts: 5 })), sceneImages: [1, 2, 3].map((n) => ({ id: `s-${n}`, blob: image(n) })), trials: [{ id: 't' }], includeMedia: true };
  const VraiFile = globalThis.File; let plusLourd = 0; globalThis.File = new Proxy(VraiFile, { construct(C, a) { plusLourd = Math.max(plusLourd, a[0].reduce((t, x) => t + (typeof x === 'string' ? x.length : 0), 0)); return new C(...a); } });
  let gros; try { gros = await B.buildBackupFile({ cards, ...autour }); } finally { globalThis.File = VraiFile; }
  vrai(gros.size > 1.2e8 && plusLourd < 7.5e7, `texte encore en mémoire à la fin : ${plusLourd} lettres pour ${gros.size} octets`);
  const lu = JSON.parse(await gros.text()); pareil(Object.keys(lu), ['format', 'exportedAt', 'includesMedia', 'trials', 'settings', 'abcLogs', 'orthoLogs', 'cards', 'visuals', 'sceneImages'], 'les mêmes noms, dans le même ordre');
  for (const [i, c] of cards.entries()) { const seul = JSON.parse(await (await B.buildBackupFile({ cards: [c], ...autour })).text()); pareil([lu.cards[i], lu.visuals, lu.sceneImages, lu.trials], [seul.cards[0], seul.visuals, seul.sceneImages, seul.trials], `carte ${i} : pareille dans un petit fichier`); }
});

await partie('chiffree', 'avec un mot de passe : lue par morceaux aussi, même plus longue que la limite', async () => {
  const MOT = 'balancoire-verte-2026'; const sauvegarde = await famille(); const petit = await aPlat((await B.readBackup(new File([sauvegarde], 'a.json'))).cards);
  const films = Array.from({ length: 4 }, (_, i) => ({ id: `c-film-${i}`, cat: 'jouer', fr: 'Mot é', dr: '😀', video: new Blob([alea(15 * 1024 * 1024)], { type: 'video/mp4' }), audios: {} })); const attendu = await aPlat(films.map((c) => c.video));
  const clairement = await B.buildBackupFile({ cards: films, includeMedia: true }); const chiffre = await B.encryptBackupFile(clairement, MOT); vrai(clairement.size > L.GROS_FICHIER, 'un gros fichier chiffré');
  for (const f of [clairement, chiffre]) { const [lu, plusLong, ensemble] = await plusLongTexte(() => B.readBackup(f, MOT)); pareil(await aPlat(lu.cards.map((c) => c.video)), attendu, 'les vidéos reviennent'); vrai(plusLong < 2.2e7, `jamais plus d’une vidéo dans un texte (${plusLong})`); pareil(ensemble, 1, 'une vidéo à la fois : la suivante attend que celle-ci soit redevenue un fichier'); }
  const faute = (p) => p.then(() => null, (e) => e);
  for (const mot of ['', 'mauvais-mot-2026']) vrai((await faute(B.readBackup(chiffre, mot)))?.needsPassphrase === true, `« ${mot} » : le mot de passe est redemandé`);
  const octets = await chiffre.slice(3e7, 3e7 + 8).text(); const abime = new File([chiffre.slice(0, 3e7), octets === 'AAAAAAAA' ? 'BBBBBBBB' : 'AAAAAAAA', chiffre.slice(3e7 + 8)], 'b.json');
  vrai(/Mot de passe incorrect ou sauvegarde chiffrée abîmée/.test((await faute(B.readBackup(abime, MOT)))?.message), 'abîmée : la phrase d’aujourd’hui'); vrai((await faute(B.readBackup(chiffre.slice(0, -9), MOT)))?.message === PAS_UNE_SAUVEGARDE, 'coupée : la phrase d’aujourd’hui');
  // Le contenu chiffré est plus long que la limite : il s'écrit et se relit en plusieurs textes.
  const clair = new File([sauvegarde, new Blob([new Uint8Array(41e7).fill(0x20)])], 'kalimati-sauvegarde.json'); const long = await B.encryptBackupFile(clair, MOT);
  vrai(long.size > LIMITE, `plus long que la limite : ${long.size}`); pareil(await aPlat((await B.readBackup(long, MOT)).cards), petit, 'les cartes reviennent');
  const court = JSON.parse(await (await B.encryptBackupFile(new File([sauvegarde], 'a.json'), MOT)).text()); const ancienne = await crypto.subtle.importKey('raw', new TextEncoder().encode(MOT), 'PBKDF2', false, ['deriveKey']); const gens = [court, JSON.parse(await chiffre.text())];
  for (const c of gens) { const o = (x) => Uint8Array.from(Buffer.from(atob(x), 'latin1')); const cle = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: o(c.salt), iterations: 310000, hash: 'SHA-256' }, ancienne, { name: 'AES-GCM', length: 256 }, false, ['decrypt']); const ouvert = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: o(c.iv) }, cle, o(c.ciphertext))); vrai(ouvert[0] === 0x7b && ouvert.at(-1) === 0x7d, 'un téléphone pas à jour, qui lit le contenu d’un seul coup, l’ouvre aussi'); }
  pareil(Object.keys(court), ['format', 'cipher', 'kdf', 'iterations', 'exportedAt', 'originalName', 'salt', 'iv', 'ciphertext'], 'un petit fichier chiffré est écrit comme avant');
});

await partie('application', 'dans l’application, un gros fichier est écrit en entier, et un fichier incomplet n’est jamais dit « gardé »', async () => {
  const { nativeSaveFile } = await mod('modules/native-bridge.js'); const ecrits = new Map(); const gestes = []; const donnes = []; let perdre = 0; let lent = 0; let plusLong = 0;
  // Le rangement du téléphone : les octets vraiment écrits (@capacitor/filesystem 9.0.0 : un ajout se met à la fin, le contenu est du base64).
  globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: () => true, nativePromise: async (plugin, methode, { path: ou, data, files: ou2 }) => {
    gestes.push(methode); plusLong = Math.max(plusLong, data?.length || 0); if (lent) await attendre(lent); if (plugin === 'Share') { donnes.push(ou2[0].slice(14)); return {}; }
    if (methode === 'deleteFile') { ecrits.delete(ou); return {}; } if (methode === 'stat') return { size: ecrits.get(ou).reduce((t, b) => t + b.length, 0) };
    const octets = Buffer.from(data, 'base64'); ecrits.set(ou, [...(methode === 'appendFile' ? ecrits.get(ou) : []), perdre > 0 && methode === 'appendFile' ? octets.subarray(perdre) : octets, ...(perdre < 0 ? [Buffer.from('x')] : [])]); return { uri: `file:///cache/${ou}` };
  } };
  // Ce que fait Chrome au-delà de sa limite (402 Mo, ici 45) : un texte vide, et aucune erreur.
  const lecteur = globalThis.FileReader; globalThis.FileReader = class extends lecteur { readAsDataURL(blob) { if (blob.size > 4.5e7) { this.result = ''; setTimeout(() => this.onload(), 1); } else super.readAsDataURL(blob); } };
  try {
    const petit = new File([alea(4e6)], 'petit.json'); pareil([await nativeSaveFile(petit), gestes.splice(0)], ['shared', ['writeFile', 'share']], 'un petit fichier : comme avant, en une fois'); const placeDuPetit = donnes.at(-1); pareil(await empreinte(new Blob(ecrits.get(placeDuPetit))), await empreinte(petit), 'le petit est entier');
    pareil([await nativeSaveFile(petit), gestes.splice(0), donnes.at(-1)], ['shared', ['stat', 'share'], placeDuPetit], 'le petit, redonné sans être réécrit'); await nativeSaveFile(new File([alea(3e6)], 'petit.json')); vrai(donnes.at(-1) !== placeDuPetit && /^envoi-\d+-\d+\/petit\.json$/.test(placeDuPetit), `un autre petit du même nom va ailleurs (${donnes.at(-1)})`); pareil(await empreinte(new Blob(ecrits.get(placeDuPetit))), await empreinte(petit), 'le premier n’a pas bougé'); gestes.length = 0;
    const gros = new File([alea(6.1e7)], 'gros.json'); // au-delà de la limite imitée
    gestes.length = 0; pareil(await nativeSaveFile(gros), 'shared', 'le gros est gardé'); const placeDuGros = donnes.at(-1); vrai(/^envoi-\d+-\d+\/gros\.json$/.test(placeDuGros), `le nom visible ne change pas (${placeDuGros})`); pareil(await empreinte(new Blob(ecrits.get(placeDuGros))), await empreinte(gros), 'le gros est entier, octet par octet');
    const moyen = new File([alea(2.2e7)], 'moyen.json'); plusLong = 0; await nativeSaveFile(moyen); vrai(plusLong < 1e7 && gestes.splice(0).includes('appendFile'), `dès 20 Mo, jamais un long texte : la mémoire de Java d’un téléphone modeste ne le tient pas (${plusLong})`);
    // Deux envois ensemble, du même fichier ou d'un autre du même nom : chacun son dossier, rien ne se mélange. Un fichier donné n'est plus jamais touché.
    lent = 2; donnes.length = 0; const autre = new File([alea(2.6e7)], 'gros.json'); const encore = new File([gros], 'gros.json'); pareil(await Promise.all([nativeSaveFile(encore), nativeSaveFile(encore), nativeSaveFile(autre)]), ['shared', 'shared', 'shared'], 'les trois réponses'); lent = 0;
    pareil(new Set(donnes).size, 3, 'trois dossiers'); pareil((await Promise.all(donnes.map(async (ou) => empreinte(new Blob(ecrits.get(ou)))))).sort(), (await Promise.all([gros, gros, autre].map(empreinte))).sort(), 'trois fichiers justes');
    gestes.length = 0; pareil(await nativeSaveFile(gros), 'shared', 'redonné'); pareil([gestes, donnes.at(-1)], [['stat', 'share'], placeDuGros], 'le même, sans le réécrire');
    gestes.length = 0; pareil([await nativeSaveFile(gros, { encore: () => !gestes.includes('stat') }), gestes, ecrits.has(placeDuGros)], ['cancelled', ['stat'], true], 'annulé pendant qu’il est retrouvé : pas de feuille, et le fichier déjà donné reste');
    gestes.length = 0; const avantAnnuler = ecrits.size; let restent = 3; pareil(await nativeSaveFile(new File([gros], 'gros.json'), { encore: () => (restent -= 1) > 0 }), 'cancelled', 'annulé pendant l’écriture'); pareil([gestes, ecrits.size], [['writeFile', 'appendFile', 'appendFile', 'deleteFile'], avantAnnuler], 'l’écriture s’arrête, la feuille ne s’ouvre pas, et la place est rendue');
    gestes.length = 0; pareil([await nativeSaveFile(new File(['{}'], 'petit.json'), { encore: () => false }), gestes, ecrits.size], ['cancelled', ['writeFile', 'deleteFile'], avantAnnuler], 'un petit aussi');
    gestes.length = 0; pareil([await nativeSaveFile(new File([gros], 'gros.json'), { encore: () => !gestes.includes('stat') }), gestes.at(-1), ecrits.size], ['cancelled', 'deleteFile', avantAnnuler], 'annulé pendant la dernière vérification : rien ne reste');
    perdre = -1; pareil(await nativeSaveFile(new File([gros], 'gros.json')), 'failed', 'un fichier plus long que prévu est refusé aussi');
    gestes.length = 0; perdre = 1; pareil(await nativeSaveFile(new File([gros], 'gros.json')), 'failed', 'un octet manque : l’écran ne dira pas que c’est fait'); vrai(!gestes.includes('share'), 'et le fichier incomplet n’est pas donné');
  } finally { globalThis.FileReader = lecteur; delete globalThis.Capacitor; }
});

await partie('vrai', 'une vraie sauvegarde de 27 vidéos, plus grosse que la limite : relue en entier, carte par carte', async () => {
  const cartes = []; const attendues = [];
  for (let i = 0; i < 27; i += 1) {
    const carte = { id: `c-film-${i}`, cat: 'jouer', fr: `Mot ${i} é`, dr: `كلمة ${i} 😀`, ar: 'كَلِمَة', emoji: '🛝', order: i, photo: image(i), video: new Blob([alea(15 * 1024 * 1024)], { type: 'video/mp4' }), audios: { fr: voix(i) } };
    cartes.push(carte); attendues.push(await aPlat({ id: carte.id, fr: carte.fr, dr: carte.dr, ar: carte.ar, photo: carte.photo, video: carte.video, audios: carte.audios }));
  }
  const fichier = await B.buildBackupFile({ cards: cartes, includeMedia: true }); cartes.length = 0;
  vrai(fichier.size > LIMITE, `plus gros que le plus long texte possible : ${fichier.size} contre ${LIMITE}`); await assert.rejects(fichier.text(), 'en un seul texte, ce fichier ne se lit pas');
  const lu = await B.readBackup(fichier); pareil([lu.cards.length, lu.mediasRefuses], [27, 0], 'toutes les cartes, aucune photo ni vidéo perdue');
  for (const [i, { id, fr, dr, ar, photo, video, audios }] of lu.cards.entries()) pareil(await aPlat({ id, fr, dr, ar, photo, video, audios }), attendues[i], `carte ${i}`);
});

console.log(erreurs.length ? `❌ Très grosse sauvegarde : ${erreurs.length} partie(s) en échec (${erreurs.join(', ')}).` : `✅ Très grosse sauvegarde : ${controles} vérifications.`);
process.exit(erreurs.length ? 1 : 0);
