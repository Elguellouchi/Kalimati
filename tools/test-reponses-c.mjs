#!/usr/bin/env node
/**
 * 11.07 : les réponses d'Aziz du groupe C (cahier de vie, cabinet, fichiers, clés, impression), une partie par réponse.
 * Les écrans sont vraiment ouverts et touchés dans une petite page (tools/fausse-page.mjs), sans navigateur et sans dépendance.
 * Une réponse qui échoue n'arrête pas les autres. `node tools/test-reponses-c.mjs 51 67` : seulement ces réponses.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Faux, attendre, bases, bouton, boutons, envois, feuilles, jourSuivant, jusque, photo, poser, questions, reponses, telecharges, texteDe } from './fausse-page.mjs';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = (p) => import(pathToFileURL(path.join(RACINE, p)).href);
const choisies = process.argv.slice(2);
const erreurs = []; let controles = 0; let enCours = '';
const vrai = (ok, message) => { controles += 1; if (!ok) erreurs.push(`${enCours} : ${message}`); };
const egal = (a, b, message) => vrai(a === b, `${message} : « ${a} » au lieu de « ${b} »`);
async function reponse(numero, essai) {
  if (choisies.length && !choisies.includes(String(numero))) return;
  enCours = `réponse ${numero}`; const avant = erreurs.length;
  try { await essai(); } catch (error) { erreurs.push(`${enCours} : arrêt — ${error?.message || error}`); }
  console.log(`${erreurs.length === avant ? '✅' : '❌'} réponse ${numero}`);
}

// ---------- L'application ----------
document.body.className = 'parent';
await mod('modules/storage.js');
const db = await mod('db.js'); const util = await mod('modules/util.js');
const { setActiveLang } = await mod('modules/section-i18n.js'); setActiveLang('fr');
const enfants = await mod('modules/child-profiles.js'); const { profile } = await mod('modules/aba.js');
const suivi = await mod('modules/followup-schema.js');
const PRENOM = 'Zouzoutest'; const SURNOM = 'Petit Renardeau'; // inventés
const vue = new Faux('main'); document.body.append(vue);
const montrer = (noeud) => { vue.replaceChildren(noeud); return noeud; };
const reglages = (v) => globalThis.KalimatiStorage.setItem('kalimati-children', JSON.stringify(v));
const tables = (nom) => bases.get(nom)?.stores; const lignesCahier = (nom = enfants.activeDbName()) => tables(nom).get('life_book').rows;
const lireTexte = async (blob) => (blob ? new Response(blob).text() : '');

// ---------- 51. Le cahier de vie : une page par jour ----------
await reponse(51, async () => {
  const { clinicHome, closeClinic } = await mod('modules/clinique.js');
  let r = null; const moments = () => r.querySelectorAll('section.clinic-life');
  const ouvrir = async (parent = true) => { closeClinic(); r = montrer(clinicHome({ lang: 'fr', cards: [], parent })); r.querySelectorAll('.clinic-tile')[4].click(); await jusque(() => moments().length); await attendre(10); };
  const choisir = async (n, contenu) => { photo.suivante = contenu; const champ = moments()[n].querySelector('input'); champ.files = [new Blob(['x'])]; champ.onchange(); await attendre(40); };
  const ecrire = async (n, t) => { const z = moments()[n].querySelector('textarea'); z.value = t; z.onchange(); await attendre(20); };
  const images = () => r.querySelectorAll('.clinic-life-media img').length;

  // Les pages d'avant : trois lignes sans jour, écrites comme le faisait la 11.06.
  const vieille = { slot: 'repas', day: '2026-11-02', updatedAt: 5, photoBlob: new Blob(['vieille photo']), audioBlob: new Blob(['vieille voix'], { type: 'audio/webm' }), text: 'le couscous' };
  await db.putLifeBook(vieille);
  const hier = util.dayKey();
  await ouvrir(); await choisir(0, 'photo de hier'); await ecrire(0, 'des pâtes');
  jourSuivant(1); const jour = util.dayKey(); vrai(jour > hier, 'le calendrier de l’essai avance');
  await ouvrir(); egal(images(), 0, 'le nouveau jour commence par une page vide'); egal(moments()[0].querySelector('textarea')?.value, '', 'sans le texte d’hier');
  await choisir(0, 'photo du jour');
  const toutes = await db.getAllLifeBook(); const contenus = await Promise.all(toutes.map((x) => lireTexte(x.photoBlob)));
  for (const p of ['vieille photo', 'photo de hier', 'photo du jour']) vrai(contenus.includes(p), `« ${p} » est gardée`);
  egal(toutes.find((x) => x.text === 'des pâtes')?.day, hier, 'le texte d’hier reste sur la page d’hier');
  // Chiffré au repos : la base ne contient aucune photo lisible, dans les nouvelles lignes non plus.
  for (const ligne of lignesCahier().values()) vrai(!(ligne.photoBlob instanceof Blob), `la photo de « ${ligne.slot} » est écrite en clair dans la base`);
  egal(lignesCahier().size, 3, 'trois lignes : ancienne page, hier, aujourd’hui');

  // L'adulte retrouve les jours passés, puis l'ancienne page avec sa photo, sa voix et son texte.
  const liste = r.querySelector('select'); vrai(liste?.querySelectorAll('option').length >= 3, 'une liste des jours pour l’adulte');
  // On attend la page demandée, pas un nombre fixe de millisecondes : sur une machine chargée, 30 ms ne suffisaient pas (11.10).
  const pageLue = (texte) => jusque(() => moments()[0]?.querySelector('textarea')?.value === texte && images() === 1);
  liste.value = hier; liste.onchange(); await pageLue('des pâtes');
  egal(moments()[0].querySelector('textarea').value, 'des pâtes', 'la page d’hier s’ouvre avec son texte'); egal(images(), 1, 'et sa photo');
  bouton(r, /Page d’avant/).click(); await pageLue('le couscous');
  vrai(texteDe(r).includes('Ancienne page'), 'l’ancienne page se retrouve'); egal(moments()[0].querySelector('textarea').value, 'le couscous', 'ancienne page : le texte');
  egal(images(), 1, 'ancienne page : la photo'); vrai(bouton(moments()[0], /Écouter/), 'ancienne page : la voix');
  const gardee = await db.getLifeBook('repas'); egal(await lireTexte(gardee.photoBlob), 'vieille photo', 'ancienne page : la même photo'); egal(await lireTexte(gardee.audioBlob), 'vieille voix', 'ancienne page : la même voix');
  egal(gardee.updatedAt, 5, 'l’ancienne page n’est pas réécrite en silence');

  // Remplacer un souvenir demande ; dire non garde la photo.
  questions.length = 0; reponses.push(false); await choisir(0, 'autre photo');
  egal(questions.length, 1, 'une photo d’un autre jour n’est pas remplacée sans demander'); egal(await lireTexte((await db.getLifeBook('repas')).photoBlob), 'vieille photo', '« non » garde la photo');

  // Effacer : un seul moment, après une question ; les autres jours restent.
  await ouvrir(); await choisir(1, 'photo de sortie'); egal(lignesCahier().size, 4, 'la sortie du jour a sa ligne');
  reponses.push(false); bouton(moments()[1], /Effacer/).click(); await attendre(20); egal(lignesCahier().size, 4, '« non » n’efface rien');
  reponses.push(true); bouton(moments()[1], /Effacer/).click(); await attendre(20);
  egal([...lignesCahier().keys()].sort().join(), ['repas', `repas:${hier}`, `repas:${jour}`].sort().join(), 'effacer ne touche qu’un moment');

  // Le cahier est resté ouvert toute la nuit : la photo du matin va sur la page du matin.
  jourSuivant(1); await choisir(0, 'photo du matin');
  egal(await lireTexte((await db.getLifeBook(`repas:${jour}`)).photoBlob), 'photo du jour', 'minuit passé : la photo de la veille est remplacée');
  egal(await lireTexte((await db.getLifeBook(`repas:${util.dayKey()}`))?.photoBlob), 'photo du matin', 'minuit passé : la photo du matin a sa page');

  // L'enfant : il voit ses pages, sans bouton d'adulte.
  await ouvrir(false); vrai(!r.querySelector('textarea') && !boutons(r, /Effacer|Photo|Ma voix/).length, 'mode enfant : aucun bouton d’adulte'); egal(images(), 1, 'mode enfant : il arrive sur la dernière page qui a une photo');
  closeClinic(); vue.replaceChildren();
  // Place : la taille se compte sans ouvrir les photos.
  const tailles = await db.getLifeBookSizes(); egal(tailles.photo.length, 4, 'quatre photos comptées'); egal(tailles.voice.length, 1, 'une voix comptée');
  const place = tailles.photo.reduce((a, b) => a + b, 0); vrai(place >= 53 && place <= 61, `la place prise par les photos, à 2 octets près chacune : ${place}`);

  // Rien du cahier dans la sauvegarde ni dans le paquet de la famille ; un téléphone en 11.06 n'y voit donc aucune différence.
  const { collectBackup } = await mod('modules/backup-ui.js'); const { buildBackupFile } = await mod('backup.js'); const { buildLocalSyncPayload } = await mod('modules/cloud-sync.js');
  const fichier = await (await buildBackupFile(await collectBackup({ includeMedia: true }))).text(); const paquet = JSON.stringify(await buildLocalSyncPayload({ includeMedia: true }));
  for (const [quoi, t] of [['la sauvegarde', fichier], ['la synchronisation', paquet]]) vrai(!/couscous|des pâtes|life_book|repas:\d/.test(t), `le cahier est entré dans ${quoi}`);
  // Un autre enfant du même téléphone a son propre cahier : sa base est à part.
  vrai(enfants.dbNameFor('c1234') !== enfants.dbNameFor('main'), 'chaque enfant a sa base');
});

// ---------- 65. Ouvrir le lien du praticien ne remplace jamais la clé de la famille sans la réponse de l'adulte ----------
const FAMILLE = 'KALI-SYNC-ABCD-EFGH-JK23'; const PRATICIEN = 'KALI-PRO-MNPQ-RSTU-VW45';
await reponse(65, async () => {
  const sync = await mod('modules/cloud-sync.js');
  const cle = async () => (await sync.getCloudSyncConfig({ creer: false })).familyKey;
  await sync.saveCloudSyncConfig({ familyKey: FAMILLE });
  poser('history', { replaceState: (_, __, u) => { location.hash = /#.*/.exec(u)?.[0] || ''; } }); location.pathname = '/'; location.search = '';
  const adulte = (oui) => { document.body.className = oui ? 'parent' : ''; document.dispatchEvent(Object.assign(new Event('kalimati-parent'), { detail: { parent: oui } })); };
  const question = () => document.getElementById('sync-lien-question');
  document.body.className = ''; location.hash = `#key=${PRATICIEN}`;
  await sync.initCloudSyncFromUrlAndAuto(); await attendre(20);
  egal(await cle(), FAMILLE, 'ouvrir le lien change la clé'); vrai(!question(), 'mode enfant : aucune question'); egal(location.hash, '', 'la clé du lien reste dans l’adresse');
  adulte(true); await jusque(question); vrai(/Espace Pro d’un praticien/.test(question()?.textContent || ''), 'l’adulte lit d’où vient le lien');
  egal(await cle(), FAMILLE, 'avant la réponse, la clé a changé'); const premiers = boutons(question(), /./);
  egal(premiers[0].textContent, 'Garder ma clé', 'le premier choix garde la clé'); premiers[0].click(); await attendre(20);
  egal(await cle(), FAMILLE, '« Garder ma clé »'); vrai(!question(), 'la question se ferme'); egal(envois.length, 0, 'rien n’est parti sur le réseau');
});

// ---------- 66. Une nouvelle clé de famille facile à deviner est refusée ; l'ancienne marche toujours ----------
await reponse(66, async () => {
  const sync = await mod('modules/cloud-sync.js'); const { salonDe } = await mod('modules/sync-chiffre.js');
  const choisir = (familyKey, extra = {}) => sync.saveCloudSyncConfig({ familyKey, ...extra }, { enforceKey: true }).then(() => 'gardée', (e) => e.message);
  const cle = async () => (await sync.getCloudSyncConfig({ creer: false })).familyKey;
  const VIEILLE = 'maison2024'; await db.setSetting('cloudSyncSettings', undefined); await sync.saveCloudSyncConfig({ familyKey: VIEILLE });
  egal(await cle(), VIEILLE, 'une famille a déjà une clé courte');
  egal(await choisir(VIEILLE, { autoSyncWifi: true }), 'gardée', 'elle change un autre réglage sans être bloquée'); egal(await cle(), VIEILLE, 'sa clé reste la même');
  for (const facile of ['court', 'notre maison bleue 2026', 'casablanca20262026', 'abcdabcdabcdabcd', 'KALI-SYNC-AAAA-AAAA-AAAA']) { const m = await choisir(facile); vrai(m !== 'gardée', `clé facile acceptée : ${facile}`); egal(await cle(), VIEILLE, `« ${facile} » a remplacé la clé`); }
  for (let i = 0; i < 300; i += 1) { const neuve = sync.generateSyncPassphrase(); if (i % 60 === 0) egal(await choisir(neuve), 'gardée', `clé de Kalimati refusée (${neuve})`); else vrai(!(await mod('modules/sync-chiffre.js')).cleFacile(neuve), `clé de Kalimati jugée facile (${neuve})`); }
  egal(await choisir('girafe tambour nuage citron escalier velours'), 'gardée', 'six mots différents');
  // L'adresse du salon ne change pas : même empreinte qu'avant, écrite ici en dur.
  egal(await salonDe(VIEILLE), await sync.sha256Hex(`kalimati-room-v1:${VIEILLE}`), 'le salon d’une clé courte a changé d’adresse');
  egal(await salonDe('KALI-SYNC-ABCD-EFGH-JK23'), '6e37243130954d28d6f631fa09b892fd47d34c1455ebc03d75bea59f5f39561e', 'l’adresse du salon a changé');
  // L'écran : un conseil calme pour une clé facile, et la clé créée par Kalimati proposée.
  await sync.saveCloudSyncConfig({ familyKey: VIEILLE });
  const boite = montrer((await mod('modules/cloud-cohort.js')).cloudSyncAndCohortBox()); await jusque(() => bouton(boite, /Créer une clé sûre/));
  vrai(bouton(boite, /Créer une clé sûre/), 'le bouton « Créer une clé sûre »'); vrai(/Votre clé familiale marche toujours : rien n’est perdu/.test(boite.textContent), 'le conseil calme'); egal(await cle(), VIEILLE, 'ouvrir l’écran ne change pas la clé');
});

// ---------- Le cabinet, pour 67 et 68 ----------
const J = (n) => util.addDays(util.dayKey(), n);
const fiche = (code, day, trials, extra = {}) => suivi.normalizeFollowup({ kind: 'kalimati-followup', v: 1, code, day, ageBand: '4 à 6 ans', autonomy: 50, totals: { trials, scored: trials, plus: Math.floor(trials / 2), prompt: 1, minus: 1, activeDays: 5, lastDay: day },
  goals: [{ id: 'B.3', status: 'progress', pct: 50, count: 8 }], days: [{ day, trials: 5, autonomy: 50 }], intervenants: [], environments: [], prompts: {}, routines: {}, abc: {}, ortho: {}, atec: null, ...extra });
const dossier = (code, label, snapshots) => ({ code, label, emoji: '🦊', createdDay: '2026-09-01', updatedDay: null, snapshots });
const vider = async () => { for (const d of await db.getAllFollowups()) await db.deleteFollowup(d.code); };
let cab = null;
const cabinet = async () => { cab = montrer((await mod('modules/cabinet.js')).cabinetScreen({ parent: true, onClose() {} })); await jusque(() => cab.querySelector('.cab-patient, .cab-empty')); return cab; };
const importer = async (contenu, { accueil = false } = {}) => {
  await cabinet();
  if (accueil) cab.querySelector('[data-lotaa="hub-import"]').click();
  else { cab.querySelectorAll('.cab-patient').find((b) => b.textContent.includes('KALI-ABCD')).click(); bouton(cab, /Séances/).click(); cab.querySelector('[data-lotaa="fiche-import"]').click(); }
  cab.querySelector('textarea').value = JSON.stringify(contenu); bouton(cab, /Importer le texte collé/).click(); await attendre(40);
};
const demande = () => /Est-ce bien le même enfant/.test(cab.textContent);
await reponse(67, async () => {
  const depart = async (label = SURNOM) => { await vider(); await db.putFollowup(dossier('KALI-ABCD', label, [fiche('KALI-ABCD', J(-7), 60)])); };
  const fiches = async (code) => (await db.getFollowup(code))?.snapshots.map((s) => `${s.day}/${s.totals.trials}/${s.ageBand}`).join(' + ');
  const AVANT = `${J(-7)}/60/4 à 6 ans`;
  // La même famille, une semaine après : aucune question.
  await depart(); await importer(fiche('KALI-ABCD', J(0), 75, { days: [{ day: J(-7), trials: 5, autonomy: 50 }, { day: J(0), trials: 5, autonomy: 50 }] }));
  vrai(!demande(), 'fiche normale : question posée pour rien'); egal(await fiches('KALI-ABCD'), `${AVANT} + ${J(0)}/75/4 à 6 ans`, 'fiche normale rangée');
  // Quelques essais effacés par la famille (3 sur 60) : sous la limite, pas de question.
  await depart(); await importer(fiche('KALI-ABCD', J(0), 57)); vrai(!demande(), '3 essais de moins sur 60 : pas de question');
  for (const [quoi, extra, essais] of [['tranche d’âge', { ageBand: '10 à 12 ans' }, 75], ['essais plus bas', {}, 12]]) {
    await depart(); const autre = fiche('KALI-ABCD', J(0), essais, extra); await importer(autre);
    vrai(demande(), `${quoi} : aucune question`); egal(await fiches('KALI-ABCD'), AVANT, `${quoi} : rangée avant la réponse`);
    // « Non » : deux dossiers, rien de perdu, l'ancien intact.
    bouton(cab, /Non, un autre enfant/)?.click(); await jusque(async () => (await db.getAllFollowups()).length === 2);
    const tous = await db.getAllFollowups(); egal(tous.length, 2, `${quoi}, « Non » : deux dossiers`); egal(await fiches('KALI-ABCD'), AVANT, `${quoi}, « Non » : le premier dossier a changé`);
    const neuf = tous.find((d) => d.code !== 'KALI-ABCD'); vrai(suivi.CODE_RE.test(neuf?.code), 'le nouveau dossier a un vrai code'); egal(neuf?.snapshots[0]?.totals.trials, essais, `${quoi}, « Non » : la fiche reçue est gardée`);
    // La famille du deuxième enfant envoie encore avec l'ancien code : on demande à qui est la fiche.
    await importer(fiche('KALI-ABCD', J(0), essais + 5, extra), { accueil: true }); vrai(/À quel enfant est cette fiche/.test(cab.textContent), `${quoi} : code partagé par deux dossiers, aucune question`);
    await importer(fiche('KALI-ABCD', J(0), essais + 5, extra)); bouton(cab, /Non, un autre enfant/)?.click(); boutons(cab, new RegExp(neuf?.code))[0]?.click(); await jusque(async () => (await db.getFollowup(neuf?.code))?.snapshots[0].totals.trials === essais + 5);
    egal((await db.getAllFollowups()).length, 2, `${quoi} : un troisième dossier créé pour le deuxième enfant`); egal((await db.getFollowup(neuf?.code))?.snapshots[0].totals.trials, essais + 5, `${quoi} : sa nouvelle fiche va dans son dossier`); egal(await fiches('KALI-ABCD'), AVANT, `${quoi} : le premier dossier reste intact`);
    // « Oui » : un seul dossier, les deux fiches.
    await depart(); await importer(autre); bouton(cab, /Oui, le même enfant/)?.click(); await jusque(async () => (await db.getFollowup('KALI-ABCD')).snapshots.length === 2);
    egal((await db.getAllFollowups()).length, 1, `${quoi}, « Oui » : un seul dossier`); egal((await db.getFollowup('KALI-ABCD')).snapshots.length, 2, `${quoi}, « Oui » : les deux fiches`);
  }
  // Le même code sur le serveur (Espace Pro) et dans ce téléphone, deux enfants : rien n'est réuni ni envoyé avant la réponse.
  const vraiFetch = globalThis.fetch; const recues = []; const surServeur = fiche('KALI-ABCD', J(-1), 200, { ageBand: '10 à 12 ans' });
  poser('fetch', async (url, options = {}) => {
    if (!/^https?:/.test(String(url))) return vraiFetch(url, options);
    if (/grant_type=password/.test(String(url))) return new Response(JSON.stringify({ access_token: 'A', refresh_token: 'R', expires_in: 3600, user: { id: 'u', email: 'x@y.z' } }));
    const nom = String(url).split('/rpc/')[1]; if (nom === 'kalimati_pro_followup_put_many') recues.push(...JSON.parse(options.body).p_items);
    return new Response(JSON.stringify({ kalimati_pro_children_list: [{ id: 'e1', patient_code: 'KALI-ABCD', alias_label: '', status: 'active', created_at: '2026-12-01T10:00:00Z' }], kalimati_pro_followup_list: [{ child_id: 'e1', day: J(-1), snapshot: surServeur }] }[nom] ?? true));
  });
  const { setTeamMode } = await mod('modules/network-policy.js'); setTeamMode(true); const { proSignIn, proSignOut } = await mod('modules/pro-auth.js'); await proSignIn('x@y.z', 'motdepasse'); const { syncProCabinetFollowups } = await mod('modules/pro-backend.js');
  await depart(); let bilan = await syncProCabinetFollowups();
  egal(bilan.douteux?.map((d) => d.code).join(), 'KALI-ABCD', 'synchro : la question est rendue'); egal(await fiches('KALI-ABCD'), AVANT, 'synchro : réuni avant la réponse'); egal(recues.length, 0, 'synchro : envoyé avant la réponse');
  const { separerDossier } = await mod('modules/meme-enfant.js'); const separe = await separerDossier(db, 'KALI-ABCD'); egal(await db.getFollowup('KALI-ABCD'), undefined, 'synchro, « Non » : le code est libéré');
  egal(await fiches(separe.code), AVANT, 'synchro, « Non » : toutes les fiches gardées sous le nouveau code'); egal(separe.label, SURNOM, 'et le surnom');
  await syncProCabinetFollowups(); egal(await fiches('KALI-ABCD'), `${J(-1)}/200/10 à 12 ans`, 'le dossier du serveur arrive à part'); egal(recues.length, 0, 'rien du premier enfant n’est parti sous ce code');
  await depart(); await syncProCabinetFollowups({ acceptes: ['KALI-ABCD'] }); egal((await db.getFollowup('KALI-ABCD')).snapshots.length, 2, 'synchro, « Oui » : les fiches sont réunies');
  bilan = await syncProCabinetFollowups(); vrai(!bilan.douteux, 'déjà réunis : la question ne revient pas');
  await proSignOut(); poser('fetch', vraiFetch); setTeamMode(false);
  // Côté famille : ce que le code veut dire.
  const partage = montrer((await mod('modules/followup.js')).followupShareBox()); await attendre(20);
  vrai(texteDe(partage).includes('Code du dossier de votre enfant (donné par le thérapeute)'), 'le texte côté famille');
});
await reponse(68, async () => {
  await vider(); await db.putFollowup(dossier('KALI-ABCD', SURNOM, [fiche('KALI-ABCD', J(-7), 60), fiche('KALI-ABCD', J(0), 70)]));
  await cabinet(); const carte = cab.querySelector('.cab-patient'); egal(carte.querySelector('.cab-nick')?.textContent, SURNOM, 'le surnom sur la carte'); egal(carte.querySelector('.cab-nick')?.tagName, 'SMALL', 'en petit');
  feuilles.length = 0; telecharges.length = 0;
  bouton(cab, /Bilan/)?.click(); await jusque(() => feuilles.length >= 1);
  cab.querySelector('.cab-patient').click(); vrai(cab.querySelector('.cab-head--patient .cab-nick')?.textContent === SURNOM, 'le surnom en haut de la fiche');
  bouton(cab, /Exporter la fiche/)?.click(); await attendre(20); bouton(cab, /Séances/).click(); bouton(cab, /Fiche de suivi/).click(); await jusque(() => feuilles.length >= 2);
  egal(feuilles.length, 2, 'deux feuilles imprimées'); egal(telecharges.length, 1, 'un export');
  for (const f of feuilles) vrai(f.includes('KALI-ABCD') && !f.includes(SURNOM), 'le surnom est sur une feuille imprimée');
  for (const t of telecharges) vrai(!t.nom.includes('Renardeau') && !(await lireTexte(t.blob)).includes(SURNOM), 'le surnom est dans l’export');
  const { proChildCreatePayload } = await mod('modules/pro-backend.js'); vrai(!JSON.stringify(proChildCreatePayload({ aliasLabel: SURNOM, patientCode: 'KALI-ABCD' })).includes(SURNOM), 'le surnom part vers le serveur');
});

// ---------- 70. Les bilans imprimés ont une ligne « Prénom » vide ----------
await reponse(70, async () => {
  Object.assign(profile, { name: PRENOM }); const jour = util.dayKey();
  await db.addOrthoLog({ id: 'o1', ts: Date.now(), day: jour, protocol: 'mlu', target: `${PRENOM} mange`, result: 'plus', mlu: 2 });
  const nav = { openScreen() {}, back() {} };
  const ecran = montrer((await mod('modules/ortho-report.js')).orthoReportScreen(nav)); await jusque(() => bouton(ecran, /Générer Bilan/));
  feuilles.length = 0; telecharges.length = 0; bouton(ecran, /Générer Bilan/).click(); await jusque(() => feuilles.length);
  bouton(ecran, /Exporter en CSV/).click(); await attendre(20);
  const tableau = montrer((await mod('modules/dashboard.js')).dashboardScreen(nav)); await jusque(() => bouton(tableau, /Imprimer le bilan PEI/), 8000); bouton(tableau, /Imprimer le bilan PEI/)?.click(); await jusque(() => feuilles.length >= 2);
  egal(feuilles.length, 2, 'les deux bilans imprimés');
  for (const f of feuilles) { vrai(!f.includes(PRENOM), `le prénom est imprimé : ${f.slice(0, 80)}`); vrai(/Prénom : _{10,}/.test(f), `pas de ligne vide à remplir : ${f.slice(0, 80)}`); }
  egal(telecharges.length, 1, 'le CSV'); const csv = await lireTexte(telecharges[0]?.blob); vrai(csv.includes('mange') && !csv.includes(PRENOM), 'le prénom écrit par l’application est dans le CSV'); vrai(!telecharges[0]?.nom.includes('ouzou'), 'nom du CSV');
  Object.assign(profile, { name: '' });
});

// ---------- 71. Jamais le prénom dans le nom d'un fichier ----------
await reponse(71, async () => {
  const { openBackup } = await mod('backup.js'); const { collectBackup } = await mod('modules/backup-ui.js'); const { buildBackupFile } = await mod('backup.js');
  const fichiers = await mod('modules/admin-files.js'); const { proposerRestauration } = await mod('modules/restauration.js');
  Object.assign(profile, { name: PRENOM }); await db.setSettings({ profile: { name: PRENOM }, childGender: 'boy' });
  const sansPrenom = (nom) => vrai(!/zouzou/i.test(nom), `le prénom est dans « ${nom} »`);
  // Un enfant : le nom de la sauvegarde ne change pas.
  reglages([{ id: 'main', name: PRENOM, emoji: '🙂' }]);
  const seule = await buildBackupFile(await collectBackup()); egal(seule.name.replace(/-\d\dh\d\dm\d\d/, '-HEURE'), `kalimati-sauvegarde-${util.dayKey()}-HEURE.json`, 'un enfant : nom de la sauvegarde');
  // Deux enfants : un numéro, et l'écran dit de qui il s'agit.
  reglages([{ id: 'main', name: PRENOM, emoji: '🙂' }, { id: 'c1234', name: 'Autretest', emoji: '🙂' }]);
  const simple = await buildBackupFile(await collectBackup()); sansPrenom(simple.name); egal(simple.name.replace(/-\d\dh\d\dm\d\d/, '-HEURE'), `kalimati-sauvegarde-${util.dayKey()}-HEURE-enfant-1.json`, 'deux enfants : le numéro dans le nom');
  const zone = util.h('div', {}); telecharges.length = 0; questions.length = 0; await fichiers.exportEncryptedBackup({ zone }); await jusque(() => telecharges.length); const chiffree = telecharges[0];
  sansPrenom(chiffree?.nom || ''); vrai(/^kalimati-dossier-\d{4}-\d\d-\d\d-\d\dh\d\d-enfant-1\.kalimati\.enc$/.test(chiffree?.nom), `date, heure et numéro : ${chiffree?.nom}`); vrai(!(await lireTexte(chiffree.blob)).includes(PRENOM), 'le contenu est chiffré');
  vrai(texteDe(zone).includes('numéro 1') && texteDe(zone).includes(PRENOM) && texteDe(zone).includes(chiffree.nom), 'l’écran dit quel enfant est le numéro 1, et le nom du fichier'); // lot 1 : dit sous le bouton, plus dans une alerte
  // Une ancienne sauvegarde, avec le prénom dans son nom, s'ouvre toujours.
  const ancien = new File([await seule.text()], `kalimati-dossier-${PRENOM.toLowerCase()}-2026-10-01.json`); egal((await openBackup(ancien)).settings.profile.name, PRENOM, 'une ancienne sauvegarde s’ouvre');
  const cleAncienne = await db.getSetting('familyEncryptionKey'); const vieuxChiffre = new File([chiffree.blob], `kalimati-dossier-${PRENOM.toLowerCase()}.kalimati.enc`);
  egal((await openBackup(vieuxChiffre, cleAncienne)).settings.profile.name, PRENOM, 'une ancienne sauvegarde chiffrée s’ouvre');
  // Avant d'écrire quoi que ce soit, la restauration dit de quel enfant il s'agit.
  globalThis.location.reload = () => {};
  questions.length = 0; reponses.push(false); egal(await proposerRestauration(ancien, { demander: async () => null }), false, '« Annuler » arrête'); vrai(questions[0]?.includes(`« ${PRENOM} »`), `la question nomme l’enfant : ${questions[0]?.slice(0, 80)}`);
  const autre = JSON.parse(await seule.text()); autre.settings.profile = { name: 'Autretest' }; autre.childId = 'c1234';
  questions.length = 0; reponses.push(false); await proposerRestauration(new File([JSON.stringify(autre)], 'kalimati-sauvegarde-2026-12-01-enfant-2.json'), { demander: async () => null });
  vrai(/celle de « Autretest »/.test(questions[0] || '') && questions[0].includes(PRENOM), 'la sauvegarde d’un autre enfant : prévenu avant');
  delete autre.settings.profile.name; questions.length = 0; reponses.push(false); await proposerRestauration(new File([JSON.stringify(autre)], 'x.json'), { demander: async () => null });
  vrai(/Autretest/.test(questions[0] || ''), 'sans prénom dans le fichier : l’enfant est retrouvé par son numéro interne');
  // La clé de secours.
  telecharges.length = 0; document.body.querySelectorAll('dialog').forEach((d) => d.remove()); await fichiers.openSetupWizard({});
  const assistant = document.body.querySelector('.wizard-dialog'); assistant.querySelector('[type="checkbox"]').checked = true;
  const secours = () => bouton(assistant, /Télécharger ma clé de secours/);
  for (let i = 0; i < 6 && !secours(); i += 1) { const nom = assistant.querySelectorAll('input').find((x) => /^Prénom de l’enfant$/.test(x.getAttribute('placeholder') || '')); if (nom) nom.value = PRENOM; bouton(assistant, /Continuer/)?.click(); await attendre(20); }
  secours()?.click(); await jusque(() => telecharges.length);
  egal(telecharges.length, 1, 'la clé de secours est enregistrée'); for (const t of telecharges) { sansPrenom(t.nom); vrai(!(await lireTexte(t.blob)).includes(PRENOM), 'le prénom est écrit dans la clé de secours'); }
  document.body.querySelectorAll('dialog').forEach((d) => d.remove());
  // Lot 1 (11.18) : le message WhatsApp de l'équipe n'existe plus. Aucun texte de cet écran ne nomme donc l'enfant hors du téléphone.
  const boiteParent = fichiers.parentBetaSettingsBox({}); await jusque(() => boiteParent.querySelector('h3')); vrai(!boiteParent.querySelectorAll('a').length, 'aucun lien WhatsApp dans la boîte de sauvegarde');
  Object.assign(profile, { name: '' }); reglages([{ id: 'main', name: '', emoji: '🙂' }]);
});

// ---------- 72. L'application, la page de confidentialité et les stores disent la même chose ----------
await reponse(72, async () => {
  const lire = (p) => fs.readFileSync(path.join(RACINE, p), 'utf8').replace(/\s+/g, ' ');
  const { aboutBox } = await mod('modules/about.js'); const { creditsBox } = await mod('modules/credits.js');
  const ecrans = `${texteDe(aboutBox())} ${texteDe(creditsBox())}`;
  const dit = /sauvegarde (?:du téléphone, |du téléphone \()?iCloud|sauvegarde iCloud/;
  vrai(dit.test(ecrans), 'l’écran « À propos » cite la sauvegarde iCloud'); vrai(!/jamais (?:du téléphone|vers un service en ligne)|uniquement dans votre téléphone/.test(ecrans), 'un écran promet que rien ne quitte jamais le téléphone');
  for (const p of ['docs/stores/confidentialite.md', 'docs/stores/app-store-fiche.md', 'docs/stores/fiches-stores.md', 'docs/SECURITE-VIE-PRIVEE.md', 'decouvrir/index.html']) { const t = lire(p); vrai(dit.test(t) && /allumée/.test(t), `${p} ne dit pas « sauvegarde iCloud, si elle est allumée »`); vrai(!/selon le choix d'Aziz/.test(t), `${p} : note de travail encore là`); }
  vrai(/iCloud/.test(lire('decouvrir/ar/index.html')), 'la page arabe le dit aussi');
  // Et le téléphone fait bien cela : Android exclu, rien d'exclu sur iPhone.
  vrai(/allowBackup="false"/.test(lire('mobile/android/app/src/main/AndroidManifest.xml')), 'Android : exclu de la sauvegarde Google'); vrai(!/isExcludedFromBackup/.test(lire('mobile/ios/App/App/AppDelegate.swift')), 'iPhone : la sauvegarde iCloud marche');
});

// ---------- 73. La vraie liste des prénoms vit hors du code public ----------
await reponse(73, async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kalimati-prenoms-')); const depot = path.join(base, 'depot'); fs.mkdirSync(path.join(depot, 'modules'), { recursive: true });
  const SECRET = 'Zyxwtest'; const ARABE = 'زكسوتست'; const liste = path.join(base, 'liste.txt'); fs.writeFileSync(liste, `# privé\n${SECRET}\n${ARABE}\n`);
  fs.writeFileSync(path.join(depot, 'modules/propre.js'), "export const a = 'pomme';\n");
  const { controlerDepot, compteRendu } = await mod('tools/prenoms-prives.mjs');
  const essai = (env, options) => compteRendu(controlerDepot({ env, racine: depot }), options);
  const absente = essai({}, { public: true }); vrai(absente.ok && absente.lignes.join().includes('liste privée absente'), 'liste absente : dit clairement, sans bloquer');
  for (const env of [{ KALIMATI_PRENOMS_FICHIER: liste }, { KALIMATI_PRENOMS: `${SECRET}, ${ARABE}` }]) {
    fs.rmSync(path.join(depot, 'modules/sale.js'), { force: true }); vrai(essai(env, { public: false }).ok, 'dépôt propre');
    fs.writeFileSync(path.join(depot, 'modules/sale.js'), `const x = 1;\nconst t = 'Bonjour ${SECRET.toUpperCase()} !';\nconst u = '${ARABE}';\n`);
    const ici = essai(env, { public: false }); vrai(!ici.ok && ici.lignes.join().includes('modules/sale.js:2') && ici.lignes.join().includes('modules/sale.js:3'), 'sur l’ordinateur : fichier et ligne');
    const enLigne = essai(env, { public: true }); vrai(!enLigne.ok && !/sale\.js/.test(enLigne.lignes.join()), 'journal public : l’endroit n’est pas dit');
    for (const r of [ici, enLigne]) vrai(!new RegExp(`${SECRET}|${ARABE}`, 'i').test(r.lignes.join()), 'le journal montre un prénom');
  }
  fs.writeFileSync(path.join(depot, 'liste.txt'), `${SECRET}\n`); vrai(!essai({ KALIMATI_PRENOMS_FICHIER: path.join(depot, 'liste.txt') }).ok, 'une liste rangée dans le dépôt est refusée');
  vrai(!essai({ KALIMATI_PRENOMS_FICHIER: path.join(base, 'absent.txt') }).ok, 'un fichier annoncé mais absent bloque'); vrai(!essai({ KALIMATI_PRENOMS: '# rien' }).ok, 'une liste vide bloque');
  // Le vrai contrôle du dépôt s'en sert, sans montrer le mot cherché.
  const motPresent = 'kalimati'; const lance = (env) => spawnSync(process.execPath, [path.join(RACINE, 'tools/test-lot-al-donnees.mjs')], { encoding: 'utf8', env: { ...process.env, KALIMATI_PRENOMS: '', KALIMATI_PRENOMS_FICHIER: '', GITHUB_ACTIONS: 'true', ...env } });
  const sans = lance({}); egal(sans.status, 0, 'sans liste, le contrôle passe'); vrai(/liste privée absente/.test(sans.stdout), 'et le dit');
  const avec = lance({ KALIMATI_PRENOMS: motPresent }); vrai(avec.status !== 0 && /prénom interdit : \d+ endroit/.test(avec.stderr), 'avec une liste, un mot trouvé fait échouer le contrôle');
  vrai(/KALIMATI_PRENOMS: \$\{\{ secrets\.KALIMATI_PRENOMS \}\}/.test(fs.readFileSync(path.join(RACINE, '.github/workflows/tests.yml'), 'utf8')), 'GitHub passe la variable secrète au contrôle');
  fs.rmSync(base, { recursive: true, force: true });
});

if (erreurs.length) { console.error(`❌ ${erreurs.length} défaut(s) sur ${controles} contrôles :`); for (const e of erreurs.slice(0, 60)) console.error(`   ${e}`); process.exit(1); }
console.log(`✅ Réponses du groupe C : ${controles} contrôles.`);
process.exit(0);
