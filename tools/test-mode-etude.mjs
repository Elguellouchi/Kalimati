#!/usr/bin/env node
/**
 * Lot 8 — Mode étude (L8-01 à L8-05).
 * 1. Réglage parent, désactivé par défaut, activé à l'installation par ?etude=1.
 * 2. Espaces visibles = Parler, Ma journée, Émotions ; jeux, jardin, habits, étoiles, masque, ballon cachés.
 * 3. Parler ne donne jamais d'étoile, de confetti ni de « bravo », dans tous les modes.
 * 4. Les 4 options en ligne sont forcées à l'arrêt et grisées en mode étude.
 * 5. Rien n'est supprimé : tout revient en désactivant le mode.
 */

import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readSource } from './app-source.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFile(path.join(ROOT, rel), 'utf8');
// Lecture T08 : \b ne connaît pas les lettres accentuées, donc « validé » n'était jamais trouvé. On regarde les vraies lettres autour du mot.
const FORBIDDEN = /(?<!\p{L})(validé|validée|validés|soigne|soigner|diagnostic|thérapie)(?!\p{L})/iu;
assert.match('outil validé par', FORBIDDEN, 'le filtre des mots interdits doit voir « validé »');

if (typeof globalThis.Element === 'undefined') {
  globalThis.Element = class {};
  globalThis.DocumentFragment = class {};
  globalThis.Document = class {};
}
if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return true; },
  };
}

const study = await import(pathToFileURL(path.join(ROOT, 'modules/study-mode.js')).href);
const policy = await import(pathToFileURL(path.join(ROOT, 'modules/network-policy.js')).href);

let checks = 0;
const check = (name, fn) => { fn(); checks += 1; console.log(`OK ${checks} — ${name}`); };
const asyncCheck = async (name, fn) => { await fn(); checks += 1; console.log(`OK ${checks} — ${name}`); };

const views = (await read('modules/views.js')) + '\n' + (await read('modules/views-home.js'));
const spaces = await read('modules/spaces.js');
const talkTools = await read('modules/talk-tools.js');
const stripController = await read('modules/strip-controller.js');
const voicePacks = await read('modules/voice-packs.js');
const rewardsKids = await import(pathToFileURL(path.join(ROOT, 'modules/rewards-kids.js')).href);
const moduleNames = (await readdir(path.join(ROOT, 'modules'))).filter((name) => name.endsWith('.js'));
const about = await read('modules/about.js');
// Tout le code qui compose le paquet de synchro (cloud-sync.js est découpé depuis le Lot AL).
const syncNames = [...moduleNames.filter((name) => /^sync-/.test(name)), 'cloud-sync.js', 'donnees-famille.js'];
const syncSources = await Promise.all(syncNames.map(async (name) => [name, await read(`modules/${name}`)]));
const cloudCohort = await read('modules/cloud-cohort.js');
const dashboard = await read('modules/dashboard.js');
const dashboardVoix = await read('modules/dashboard-voix.js');
const appAll = readSource('app.js');
const sw = await read('sw.js');

// ---------- L8-01 : réglage parent ----------
check('L8-01 : le mode étude est éteint par défaut', () => {
  assert.equal(study.STUDY_MODE_KEY, 'studyMode');
  assert.equal(study.isStudyMode(), false);
});

check('L8-01 : ?etude=1 active le mode à l’installation seulement', () => {
  assert.equal(study.studyRequestedByUrl('?etude=1'), true);
  assert.equal(study.studyRequestedByUrl('?a=1&etude=1'), true);
  assert.equal(study.studyRequestedByUrl('?etude=0'), false);
  assert.equal(study.studyRequestedByUrl('?autre=1'), false);
  assert.equal(study.studyRequestedByUrl(''), false);
  assert.equal(study.resolveInitialStudyMode(undefined, '?etude=1'), true, 'installation : ?etude=1 active');
  assert.equal(study.resolveInitialStudyMode(undefined, ''), false, 'installation sans drapeau : éteint');
  assert.equal(study.resolveInitialStudyMode(false, '?etude=1'), false, 'un choix parent déjà enregistré gagne');
  assert.equal(study.resolveInitialStudyMode(true, ''), true, 'le mode reste actif après redémarrage');
});

check('L8-01 : le réglage est local, hors sauvegarde et hors synchro', () => {
  const exported = appAll.match(/const EXPORTED_SETTINGS = \[([\s\S]*?)\];/);
  assert.ok(exported, 'EXPORTED_SETTINGS introuvable dans app.js');
  assert.equal(exported[1].includes(study.STUDY_MODE_KEY), false, 'le mode étude ne doit pas être sauvegardé');
  assert.ok(syncSources.length >= 5, 'les fichiers de la synchro doivent être trouvés');
  for (const [name, code] of syncSources) assert.doesNotMatch(code, /studyMode|STUDY_MODE_KEY/, `${name} : le mode étude ne part pas dans la synchro`);
  const source = readSource('modules/study-mode.js');
  assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest|supabase/i, 'aucune requête réseau');
  assert.doesNotMatch(source, FORBIDDEN, 'aucun mot interdit (G-05)');
});

check('L8-01 : le réglage parent est branché dans Progrès', () => {
  assert.match(dashboard, /import \{[^}]*studyModeBox[^}]*\} from '\.\/study-mode\.js'/);
  assert.match(dashboard, /safePart\('Mode étude', \(\) => studyModeBox\(\)\)/);
});

// ---------- L8-02 : espaces ----------
await asyncCheck('L8-02 : en mode étude, seuls Parler, Ma journée et Émotions sont visibles', async () => {
  assert.deepEqual([...study.ESPACES_VISIBLES_ETUDE], ['talk', 'routines', 'emotions']);
  await study.setStudyMode(true);
  assert.equal(study.spaceVisibleInStudy('session'), false, 'Jeux caché');
  assert.equal(study.spaceVisibleInStudy('talk'), true);
  assert.equal(study.spaceVisibleInStudy('routines'), true);
  assert.equal(study.spaceVisibleInStudy('emotions'), true);
  assert.equal(study.spaceVisibleInStudy('home'), true, 'Accueil reste un passage');
  assert.equal(study.spaceVisibleInStudy('progress'), true, 'Progrès reste un passage adulte');
  assert.equal(study.tileVisibleInStudy('session'), false, 'la tuile Jeux de l’accueil est cachée');
  assert.equal(study.tileVisibleInStudy('talk'), true);
});

check('L8-02 : jeux, jardin, habits, étoiles, masque et ballon sont dans la liste cachée', () => {
  for (const zone of ['session', 'garden', 'wardrobe', 'stars', 'mask', 'balloons']) {
    assert.equal(study.ZONES_JEU_CACHEES_ETUDE.includes(zone), true, `${zone} doit être caché en mode étude`);
  }
  // Lecture T08 : cette liste ne pilote aucun écran. Ce qui cache vraiment : les espaces « Jeux » et « Ateliers » (masque, ballon), fermés ici.
  assert.equal(study.isStudyMode(), true, 'le mode étude est allumé pour ce contrôle');
  for (const espace of ['session', 'clinique']) assert.equal(study.spaceVisibleInStudy(espace), false, `espace « ${espace} » fermé en mode étude`);
  assert.match(views, /const id = state\.parent \|\| spaceVisibleInStudy\(asked\) \? asked : 'home';/, 'openSpace renvoie à l’accueil quand l’espace demandé est caché');
});

check('L8-02 : la barre d’espaces, l’accueil et les étoiles suivent le mode (rien n’est supprimé)', () => {
  assert.match(views, /SPACES\.filter\(\(\[id\]\) => spaceVisibleInStudy\(id\)\)/);
  assert.match(views, /HOME_TILES\.filter\(\(\[id\]\) => tileVisibleInStudy\(id\)\)/);
  assert.match(views, /!isStudyMode\(\) \? h\('button', \{\s*type: 'button', class: 'home-tile tile-clinic'/, 'la tuile clinique (ballon, masque) est cachée en mode étude');
  assert.match(spaces, /isStudyMode\(\) \? null : starBar\(/, 'la barre des étoiles est retirée en mode étude');
});

await asyncCheck('L8-02 : les étoiles, le jardin et les habits ne s’ouvrent pas en mode étude', async () => {
  // Lecture T08 : la vraie fonction addStar est appelée. Avant, seul son texte était cherché.
  assert.equal(study.isStudyMode(), true);
  const before = rewardsKids.rewardState().total;
  assert.equal(rewardsKids.addStar(), false, 'mode étude : aucune étoile');
  assert.equal(rewardsKids.rewardState().total, before, 'mode étude : le total ne bouge pas');
  await study.setStudyMode(false);
  assert.equal(rewardsKids.addStar(), true, 'hors mode étude : l’étoile est donnée');
  assert.equal(rewardsKids.rewardState().total, before + 1);
  await study.setStudyMode(true);
  // Le jardin et les habits s'ouvrent seulement depuis la barre des étoiles, retirée en mode étude (contrôle précédent).
  for (const name of moduleNames.filter((item) => item !== 'rewards-kids.js')) {
    assert.doesNotMatch(await read(`modules/${name}`), /\b(openGarden|openWardrobe|openStickerPicker)\s*\(/, `${name} n’ouvre ni le jardin, ni les habits, ni les autocollants`);
  }
});

// ---------- L8-03 : Parler sans récompense, dans tous les modes ----------
check('L8-03 : Parler ne donne ni étoile, ni confetti, ni « bravo »', () => {
  const rewardCall = /(?:^|[^.\w])(starBar|addStar|openGarden|openWardrobe|openStickerPicker|friendCalmRewardCard|playClap)\s*\(/;
  for (const [name, source] of [['views.js', views], ['talk-tools.js', talkTools], ['strip-controller.js', stripController]]) {
    assert.doesNotMatch(source, rewardCall, `${name} ne doit appeler aucune récompense`);
    assert.doesNotMatch(source, /\bconfetti\b/i, `${name} ne doit pas utiliser de confetti`);
    assert.doesNotMatch(source, /\bBravo\b/, `${name} ne doit pas dire « Bravo »`);
  }
});

check('L8-03 : la phrase touchée ne réveille plus de récompense dans Parler', () => {
  assert.doesNotMatch(stripController, /unlockFriendSticker/, 'aucun autocollant gagné en parlant');
  assert.match(stripController, /Lot 8 \(L8-03\) : Parler ne donne aucune récompense/);
});

// ---------- L8-04 : options en ligne ----------
await asyncCheck('L8-04 : en mode étude, le réseau est forcé à l’arrêt sans effacer le choix du parent', async () => {
  await study.setStudyMode(false);
  await policy.setTeamMode(false);
  assert.equal(await policy.setTeamMode(true), true, 'le parent peut allumer le mode équipe hors mode étude');
  assert.equal(policy.isTeamMode(), true);
  await study.setStudyMode(true);
  assert.equal(policy.isForcedOffline(), true, 'le verrou du mode étude est posé');
  assert.equal(policy.isTeamMode(), false, 'le mode étude éteint le mode équipe');
  assert.throws(() => policy.requireTeamMode('la synchronisation'), /Mode Socle Clinique/);
  assert.equal(await policy.setTeamMode(true), false, 'le mode équipe ne peut pas se rallumer pendant l’étude');
  assert.equal(policy.isTeamMode(), false);
  await study.setStudyMode(false);
  assert.equal(policy.isForcedOffline(), false, 'le verrou est levé à la sortie');
  assert.equal(policy.isTeamMode(), true, 'en sortant du mode étude, le choix du parent revient sans être effacé');
  await policy.setTeamMode(false);
});

check('L8-04 : les 4 options en ligne sont grisées', () => {
  // Lot AL (A20-21) : les deux cases sont grisées à chaque affichage et suivent le mode étude pendant que l'écran est ouvert (avant : une seule fois).
  assert.match(about, /export function speechCloudBox[\s\S]*?box\.disabled = !team[\s\S]*?suivreModeEtude\([\s\S]*?, show\)/, 'voix Google grisée');
  assert.match(about, /export function onlineImagesBox[\s\S]*?box\.disabled = !team[\s\S]*?suivreModeEtude\([\s\S]*?, show\)/, 'images ARASAAC/Wikipédia grisées');
  assert.match(cloudCohort, /autoWifiChk\.disabled = !cloudAllowed\(\)/, 'synchro grisée');
  assert.match(voicePacks, /if \(isStudyMode\(\)\) throw new Error\('Mode étude : le téléchargement des packs de voix/, 'packs de voix bloqués');
  assert.match(voicePacks, /export function autoInstallAmazighVoicePack[\s\S]{0,120}if \(isStudyMode\(\)\) return Promise\.resolve\(null\)/, 'aucun pack automatique');
  assert.match(dashboardVoix, /disabled: study, title: study \? 'Désactivé en mode étude'/, 'bouton de pack grisé'); // Lot AL (A16) : sorti de dashboard.js
});

// ---------- L8-05 / retour complet ----------
await asyncCheck('L8-05 : sortir du mode étude remet tout en place sans rien supprimer', async () => {
  await study.setStudyMode(false);
  assert.equal(study.isStudyMode(), false);
  assert.equal(study.spaceVisibleInStudy('session'), true, 'Jeux revient');
  assert.equal(study.tileVisibleInStudy('session'), true, 'la tuile Jeux revient');
  assert.equal(study.spaceVisibleInStudy('talk') && study.spaceVisibleInStudy('routines') && study.spaceVisibleInStudy('emotions'), true);
  assert.equal(await policy.setTeamMode(true), true, 'le parent retrouve la main sur le réseau');
  await policy.setTeamMode(false);
});

check('L8-05 : le nouveau fichier est servi hors ligne', () => {
  assert.match(sw, /\.\/modules\/study-mode\.js/, 'modules/study-mode.js absent de la liste précachée de sw.js');
});

console.log(`\n${checks} vérifications — test-mode-etude.mjs`);
