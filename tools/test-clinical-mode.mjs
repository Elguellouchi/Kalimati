#!/usr/bin/env node
/**
 * Garde-fous v10.12 : Socle Clinique strict, sablier silencieux, aide à 5 s sans relance vocale.
 * 1. Mode clinique par défaut et verrou réseau (Supabase, cohorte, ARASAAC/Wikipédia, voix Google).
 * 2. Sablier silencieux par défaut (remplissage) et compte à rebours chiffré en option.
 * 3. Aide avant l'erreur par défaut à 5 s, options 3 / 5 / 8 / pas d'aide, aucune relance vocale automatique.
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readSource } from './app-source.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readSource(rel); // v10.42 : « app.js » = app.js + ses modules découpés
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

// util.js protège les prototypes DOM au chargement : on fournit les bases minimales sous Node.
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
  };
}

async function main() {
  const policy = await load('modules/network-policy.js');
  const timer = await load('modules/timer.js');

  assert.equal(policy.isTeamMode(), false, 'Le mode Socle Clinique (hors ligne strict) doit être le défaut');
  assert.throws(() => policy.requireTeamMode('la synchronisation'), /Mode Socle Clinique/,
    'La synchro doit être refusée tant que le Mode équipe est éteint');
  await policy.setTeamMode(true);
  assert.equal(policy.isTeamMode(), true, 'Le Mode équipe doit pouvoir être activé explicitement');
  assert.equal(policy.requireTeamMode('la synchronisation'), true);
  await policy.setTeamMode(false);
  assert.throws(() => policy.requireTeamMode('la synchronisation'), /Mode Socle Clinique/,
    'Revenir au mode strict doit refermer le réseau');

  // Les verrous eux-mêmes, avec un faux internet qui compte les départs (le texte du code est relu plus bas).
  const speechApi = await load('speech.js');
  const arasaac = await load('modules/arasaac.js');
  const bank = await load('modules/online-bank.js');
  const departs = [];
  const vraiFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { departs.push(String(url?.url || url)); throw new TypeError('réseau coupé par le test'); };
  Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, value: true });
  const mot = (id) => ({ id: `test-mode-${id}`, fr: 'chat', wiki: 'Chat', emoji: '🐱' });
  try {
    speechApi.setCloudSpeechAllowed(true);
    assert.equal(speechApi.isCloudSpeechAllowed(), false, 'Mode Socle : la voix Google refuse de s’allumer');
    await bank.setOnlineLookupAllowed(true).catch(() => {}); // pas de base sous Node : le choix reste en mémoire
    assert.equal(bank.isOnlineLookupAllowed(), false, 'Mode Socle : les images en ligne refusent de s’allumer');
    await bank.fetchOnlineVisuals(mot('ferme'));
    await assert.rejects(async () => arasaac.searchPictograms('chat'), /Mode Socle Clinique/);
    await assert.rejects(async () => arasaac.downloadPictogram('1'), /Mode Socle Clinique/);
    assert.deepEqual(departs, [], 'Mode Socle : aucun départ sur internet');
    // Témoin : en Mode équipe, avec l'accord du parent, les mêmes appels partent bien. Puis le mode refermé coupe tout.
    await policy.setTeamMode(true);
    await bank.setOnlineLookupAllowed(true).catch(() => {});
    await bank.fetchOnlineVisuals(mot('ouvert'));
    assert.ok(departs.some((url) => url.includes('arasaac.org')) && departs.some((url) => url.includes('wikipedia.org')), 'témoin : le faux internet voit les départs');
    await policy.setTeamMode(false);
    departs.length = 0;
    await bank.fetchOnlineVisuals(mot('referme'));
    assert.deepEqual(departs, [], 'Mode équipe refermé : plus aucun départ, même si les images étaient permises');
  } finally {
    globalThis.fetch = vraiFetch;
  }

  const cloudSync = read('modules/cloud-sync.js');
  assert.match(cloudSync, /export async function syncNowWithTeam[\s\S]{0,200}requireTeamMode\('la synchronisation avec l’équipe'\)/,
    'syncNowWithTeam doit exiger le Mode équipe');
  assert.match(cloudSync, /if \(isTeamMode\(\) && cfg\.autoSyncWifi/, 'La synchro automatique doit exiger le Mode équipe');
  const cloudCohort = read('modules/cloud-cohort.js');
  assert.match(cloudCohort, /async function rpcDelete[\s\S]{0,120}requireTeamMode\('la suppression de données sur le serveur'\)/,
    'Les suppressions serveur doivent exiger le Mode équipe');

  const speech = read('speech.js');
  assert.match(speech, /setCloudSpeechAllowed\(value\) \{ cloudSpeechAllowed = value === true && isTeamMode\(\); \}/,
    'La voix Google ne peut s’allumer qu’en Mode équipe');
  assert.match(speech, /!cloudSpeechAllowed \|\| !isTeamMode\(\)/, 'recognizeSpeech doit vérifier le Mode équipe');

  const teamMode = read('modules/team-mode.js');
  assert.match(teamMode, /fonctions cloud[\s\S]{0,160}indisponibles[\s\S]{0,80}essai/i,
    'Le Mode équipe doit expliquer que les fonctions cloud restent indisponibles en essai');

  assert.match(read('modules/online-bank.js'), /!lookupAllowed \|\| !isTeamMode\(\) \|\| !isOnline\(\)/,
    'Les images automatiques ARASAAC/Wikipédia doivent exiger le Mode équipe');
  assert.match(read('modules/arasaac.js'), /requireTeamMode\('la recherche de pictogrammes ARASAAC'\)/,
    'La recherche ARASAAC manuelle doit exiger le Mode équipe');
  assert.match(read('modules/arasaac.js'), /requireTeamMode\('le téléchargement de pictogrammes ARASAAC'\)/,
    'Le téléchargement ARASAAC manuel doit exiger le Mode équipe');

  const app = read('app.js');
  assert.match(app, /await loadNetworkMode\(\)\.catch\(noter\('network_mode_load_failed'\)\);\s+setCloudSpeechAllowed\(\(await db\.getSetting\(SPEECH_SETTING_KEY\)\) === true\);/,
    'Le mode réseau doit être chargé avant la voix Google');

  assert.match(read('modules/timer.js'), /let timerShowNumbers = false;/, 'Le sablier doit être silencieux par défaut');
  assert.match(read('modules/timer.js'), /clock\.hidden = !view\.showClock;/, 'Le sablier silencieux ne doit pas afficher de chiffres');
  assert.match(read('modules/timer.js'), /timer-silent/, 'Le sablier silencieux doit être identifiable dans l’interface');
  const schedule = read('modules/ex-schedule.js');
  assert.match(schedule, /getTimerShowNumbers\(\)/, 'Le sablier des routines doit suivre l’option parentale');
  assert.match(schedule, /clock\.hidden = !view\.showClock;/, 'Le sablier des routines doit masquer les chiffres par défaut');
  assert.doesNotMatch(schedule, /ALERTS|playBeep\(\)/, 'Plus d’alertes sonores ou vocales automatiques dans les routines');

  const silentAtStart = timer.timerVisualState(600, 600, false);
  const silentAtHalf = timer.timerVisualState(300, 600, false);
  const silentAtEnd = timer.timerVisualState(0, 600, false);
  assert.equal(silentAtStart.fraction, 0, 'Silencieux : le disque démarre vide');
  assert.equal(silentAtHalf.fraction, 0.5, 'Silencieux : le disque se remplit à mi-parcours');
  assert.equal(silentAtEnd.fraction, 1, 'Silencieux : le disque est plein à la fin');
  assert.equal(silentAtHalf.showClock, false, 'Silencieux : aucun chiffre');
  const numbered = timer.timerVisualState(300, 600, true);
  assert.equal(numbered.fraction, 0.5, 'Option chiffrée : le disque suit le temps restant');
  assert.equal(numbered.showClock, true, 'Option chiffrée : les chiffres sont visibles');
  // À mi-temps, « rempli » et « restant » valent tous les deux 0,5 : le début et la fin font la différence.
  assert.equal(timer.timerVisualState(600, 600, true).fraction, 1, 'Option chiffrée : plein au départ');
  assert.equal(timer.timerVisualState(0, 600, true).fraction, 0, 'Option chiffrée : vide à la fin');
  assert.equal(timer.getTimerShowNumbers(), false, 'sans réglage du parent, aucun chiffre');
  assert.equal(timer.timerVisualState(300, 600).showClock, false, 'le défaut suit ce réglage');

  const widgets = read('modules/widgets.js');
  assert.match(widgets, /export const DEFAULT_HINT_DELAY_SEC = 5;/, 'L’aide avant l’erreur doit être de 5 s par défaut');
  assert.match(widgets, /export const HINT_DELAY_OPTIONS = \[3, 5, 8, 0\];/, 'Les options d’aide restent 3 / 5 / 8 s / pas d’aide');
  const showHelp = /const showHelp = \(\) => \{([\s\S]*?)\n  \};/.exec(widgets);
  assert.ok(showHelp && !/speak\(/.test(showHelp[1]), 'L’aide visuelle ne doit déclencher aucune relance vocale');
  const scheduleHelp = /const scheduleHelp = \(\) => \{([\s\S]*?)\n  \};/.exec(widgets);
  assert.ok(scheduleHelp && !/speak\(/.test(scheduleHelp[1]), 'La programmation de l’aide ne doit déclencher aucune voix');
  assert.match(read('modules/dashboard.js'), /profile\.hintDelaySec \?\? 5/, 'Le réglage parent doit proposer 5 s par défaut');

  console.log('✅ v10.12 : Socle Clinique strict, sablier silencieux et aide à 5 s sans relance vocale vérifiés.');
}

main().catch((err) => {
  console.error(`❌ ${err.message}`);
  process.exit(1);
});
