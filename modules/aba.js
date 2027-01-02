// aba.js — Collecte de données ABA : intervenant, lieu, renforçateur actif, cotation rapide de chaque essai.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, rewards-kids.js, util.js, profil.js, section-i18n.js, widgets.js, error-log.js.
// API exportée : loadContext, onTrial, recordTrial, todayTrials, clinicBar, ratingPanel, INTERVENANTS, ENVIRONMENTS, PROMPTS, clinic…
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-n1.mjs, tools/test-lot-al-a10.mjs, tools/test-lot-al-a16.mjs, tools/test-partie-2-b2.mjs (cadenas fermé, note qui remplace) et e2e généraux.
// Collecte de données ABA : intervenant, lieu, renforçateur actif, cotation rapide de chaque essai.
// Machine à états de la cotation : idle → (👉) choix de la guidance → idle. Chaque essai est daté et rangé par jour.
import * as db from '../db.js';
import { addStar } from './rewards-kids.js';
import { h, btn, uid, dayKey, weekKey, percent } from './util.js';
import { PROFIL, NEUTRAL } from './profil.js';
import { tx } from './section-i18n.js';
import { pickContent } from './contenu-arabe.js'; // Lot AE
// v10.9 (lot A) : mode calme, délai d'aide et nombre de choix rangés dans le profil ; réussite « avec aide » notée.
import { loadLotASettings, syncLotAFromProfile, consumeLastChoiceOutcome } from './widgets.js';
import { LOG_TYPES, logDiagnostic, setDiagnosticForbiddenNames } from './error-log.js';
import { faitGagner } from './essais-comptes.js';
import { adulteLa } from './ecrans-adulte.js';
import { marqueDuCadenas } from './anciennes-notes.js';
import { consumeBoardMeta, observeRecordedTrial, sessionMeta, cleanTargetId, refreshTrialSwitches, syncSessionLength, rebuildTarget } from './choice-trial.js';
// Lot X (L X-05) : cotation détaillée par défaut pour les profils professionnels de l'appareil.
import { readUsageProfile } from './profile-data.js';
import { setNomsProfil } from './morceaux-darija.js'; // Lot AF : un prénom écrit en arabe est dit à part

export const INTERVENANTS = [
  { id: 'psy', get label() { return profile.psy ? `👩‍⚕️ ${profile.psy} (Psychologue)` : '👩‍⚕️ Psychologue / Thérapeute'; } },
  { id: 'parents', label: '👨‍👧 Papa / Maman' },
  { id: 'teacher', label: '👩‍🏫 Enseignant(e)' },
  { id: 'ortho', label: '🗣️ Orthophoniste' }, // Lot AL (A06-50) : son lien l'enregistrait comme « Psychologue »
];
export const ENVIRONMENTS = [
  { id: 'clinic', label: '🧩 Cabinet' },
  { id: 'home', label: '🏠 Maison' },
  { id: 'school', label: '🏫 École' },
];
export const PROMPTS = [
  { id: 'gestuel', label: 'Gestuel' }, { id: 'verbal', label: 'Verbal' },
  { id: 'partiel', label: 'Partiel' }, { id: 'physique', label: 'Physique' },
];

// Contexte clinique courant (gardé dans le téléphone).
export const clinic = { intervenant: 'parents', environment: 'home', reinforcer: null };

// Lot R (L R-31) : interrupteur « journée difficile » (valable pour le jour en cours seulement).
let hardDayDay = null;
export const isHardDay = () => hardDayDay === dayKey();
export function setHardDay(on) {
  hardDayDay = on ? dayKey() : null;
  return db.setSetting('hardDayDay', hardDayDay).then(() => hardDayDay); // Lot AL (A16-21) : un refus remonte à l'écran, qui le dit
}
// La lecture se fait dans loadContext(), avant tout essai.

// Profil de l'enfant : pré-rempli depuis profil.js, modifiable dans Progrès ➜ Profil.
export const profile = { name: PROFIL.name, age: PROFIL.age, father: PROFIL.father, mother: PROFIL.mother, sister: PROFIL.sister, city: PROFIL.city, psy: PROFIL.psy };
export const childName = () => (profile.name || pickContent(NEUTRAL.name, 'طفلي')).toUpperCase();
// v10.24 : sans prénom renseigné par le parent, l'écran enfant doit rester dans sa langue —
// « Mon enfant » en français sinon se lisait sur chaque titre en darija comme en arabe.
// Lot AL (A17-01) : tous les prénoms du profil sont masqués dans le journal d'erreurs, même changés après le démarrage.
setDiagnosticForbiddenNames(() => [profile.name, profile.sister, profile.psy, profile.father, profile.mother]);
setNomsProfil(() => [profile.name, profile.sister, profile.psy, profile.father, profile.mother].filter(Boolean).flatMap((x) => String(x).split(/\s+/)));
export const firstName = (lang = 'fr') => profile.name || (lang === 'fr' ? NEUTRAL.name : tx('childPlaceholder', lang));
// Lot AE : le prénom dans une phrase. Sans prénom : « avec mon enfant », « de mon enfant » (avant : « d'Mon enfant »).
export const midName = (lang = 'fr') => (profile.name || lang !== 'fr' ? firstName(lang) : 'mon enfant');
// Lot AL (A16-25) : « de Youssef », « de Yasmine » (y suivi d'une voyelle), mais « d'Yves ». Même règle : dePersonne (articles-fr.js).
export const ofName = () => (/^(?:[aeiouàâäéèêëîïôöùûüœ]|y(?![aeiouàâäéèêëîïôöùûü]))/i.test(profile.name || '') ? `d'${profile.name}` : `de ${midName()}`);
// poss : « mon frère ou ma sœur » (l'enfant parle) ; false : « son frère ou sa sœur » (on parle au parent).
export const midSister = (mine = true) => profile.sister || pickContent(mine ? 'mon frère ou ma sœur' : 'son frère ou sa sœur', 'أخي أو أختي');
export const sisterName = () => profile.sister || pickContent(NEUTRAL.sister, 'أخي أو أختي');
export const psyName = () => profile.psy || NEUTRAL.psy;

// Les vraies personnes de la vie de l'enfant (partenaires des jeux sociaux, salutations, repas).
export const people = () => [
  { id: 'sibling', name: sisterName(), vkey: 'person:sibling' },
  { id: 'papa', name: 'Papa', vkey: 'person:papa' },
  { id: 'maman', name: 'Maman', vkey: 'person:maman' },
  { id: 'therapist', name: psyName(), vkey: 'person:therapist' },
  { id: 'maitresse', name: 'La maîtresse', vkey: 'person:maitresse' },
  { id: 'camarade', name: 'Un camarade', vkey: 'person:camarade' },
];

let contexteLu = false;
export async function loadContext() {
  // Lot AL (A10-27) : après une restauration ou une synchro, les réglages des jeux sont relus aussi.
  if (contexteLu) await refreshTrialSwitches();
  contexteLu = true;
  const [savedClinic, savedProfile, savedHardDay, therapist] = await db.getSettings(['clinic', 'profile', 'hardDayDay', 'therapistName']);
  if (savedHardDay) hardDayDay = savedHardDay;
  Object.assign(clinic, savedClinic || {});
  // Lot AL (A21-12) : le carnet du jour rangeait ici « doctor » ou « other », inconnus des jeux : aucun bouton n'était coché.
  if (!INTERVENANTS.some((who) => who.id === clinic.intervenant)) clinic.intervenant = 'parents';
  // v10.10 : plus aucun profil par défaut dans le code (ni prénom, ni ville).
  // Un téléphone déjà installé garde son profil dans IndexedDB ; un téléphone neuf reste
  // neutre (NEUTRAL) jusqu'à l'assistant d'accueil ou « Progrès ➜ Profil ».
  Object.assign(profile, savedProfile || {});
  // Lot AL (A06-08) : le nom tapé dans l'ancien assistant n'était jamais relu. « Orthophoniste » y était écrit d'office : ignoré.
  if (!profile.psy && typeof therapist === 'string' && therapist.trim() !== 'Orthophoniste') profile.psy = therapist.trim();
  syncSessionLength(profile);
  try { await loadLotASettings(profile); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_reglages_lot_a_valeurs_par_defaut', { module: 'modules/aba.js', sev: 'warn' }); }
}
export const saveClinic = () => db.setSetting('clinic', { ...clinic });
export const saveProfile = async (values) => {
  Object.assign(profile, values); syncSessionLength(profile); syncLotAFromProfile(profile);
  await db.setSetting('profile', { ...profile });
  if (typeof values.psy === 'string') await db.setSetting('therapistName', values.psy); // un nom effacé par le parent ne revient pas (A06-08)
};

const listeners = new Set();
export function onTrial(listener) { listeners.add(listener); return () => listeners.delete(listener); }
// Lot R (L R-02) : la correction d'un essai est signalée pour recalculer le niveau une seule fois.
const correctionListeners = new Set();
export function onTrialCorrection(listener) { correctionListeners.add(listener); return () => correctionListeners.delete(listener); }
// Lot AL (A10-12, A16-17) : un essai annulé est signalé aussi : le niveau et la mémoire de l'image sont recalculés.
// L'étoile de l'enfant reste (règle : aucune erreur n'enlève d'étoile).
const removalListeners = new Set();
export function onTrialRemoved(listener) { removalListeners.add(listener); return () => removalListeners.delete(listener); }
// Efface un essai et prévient. `trial` : l'essai entier (rendu par recordTrial), pas seulement son identifiant.
export async function removeTrial(trial) {
  await db.deleteTrial(trial.id);
  removalListeners.forEach((listener) => listener(trial));
}
// Lot AL (A16-23) : un essai corrigé ne garde pas des détails qui disent le contraire (« après erreur, score 0 » pour une réussite).
// Ce que le jeu avait noté reste lisible dans meta.avant ; les mesures (temps, touchers) ne bougent pas. Un simple passage (« log ») n'a pas de score.
const SCORES = { plus: 1, prompt: 0.5, minus: 0 };
function metaCorrigee(meta, trial, result) {
  const { status, aide, helped, erred, errors, score, avant, ...mesures } = meta || {};
  const jeu = Object.fromEntries(Object.entries({ result: trial.result, prompt: trial.prompt, status, aide, helped, erred, errors, score })
    .filter(([, value]) => value !== undefined && value !== null));
  return {
    ...mesures, ...(result in SCORES ? { score: SCORES[result] } : {}), ...(result === 'prompt' ? { aide: 'avec_aide' } : {}),
    avant: avant || jeu, corrige: true, corrigeLe: Date.now(),
  };
}
// Lot AL (A16-17) : corriger un essai : même identifiant, donc toujours un seul essai, et niveau recalculé.
// updatedAt (A04-17) : la synchro garde la version corrigée, pas la plus ancienne.
export async function corrigerEssai(trial, result, meta = {}, { prompt = null } = {}) {
  const updated = { ...trial, result, prompt, meta: { ...metaCorrigee(trial.meta, trial, result), ...meta }, updatedAt: Math.max(Date.now(), (Number(trial.updatedAt) || 0) + 1) };
  await db.addTrial(updated);
  correctionListeners.forEach((listener) => listener({ trial: updated, previous: trial }));
  return updated;
}

// result : 'plus' (autonome) | 'prompt' (guidé) | 'minus' (non réussi) | 'log' (simple pointage)
// Lot N1 : skipOutcome = true quand la cotation vient déjà d'un résultat de jeu mesuré
// (modules/auto-rating.js). L'aide en attente n'est alors pas relue, donc jamais deux fois la même aide.
// quand (01/01/2027) : l'heure de ce qui est noté, si l'adulte le note après coup (le passage aux toilettes de 14 h 10, noté à 15 h 35).
// Partie 2 : remplace = le sablier fini (un simple passage) que cette note remplace. Même identifiant et même heure, donc un seul essai, en une seule
// écriture ; pour tout le reste, c'est une note neuve : elle fait avancer comme les autres. updatedAt : la synchro garde la note, pas le sablier.
export async function recordTrial(goalId, result, { item = null, prompt = null, meta = {}, skipOutcome = false, quand = null, remplace = null } = {}) {
  // v10.9 : réussite après l'aide visuelle (avant toute erreur) = « avec aide » ('prompt'), jamais « premier coup ».
  const outcome = skipOutcome ? null : consumeLastChoiceOutcome(goalId);
  if (outcome && outcome.helped && !outcome.erred) {
    if (result === 'plus') result = 'prompt';
    prompt = prompt || 'aide-visuelle';
    meta = { ...meta, aide: 'avec_aide', score: 0.5 };
  }
  const quandNote = remplace ? remplace.ts : quand;
  const now = quandNote ? new Date(quandNote) : new Date();
  const day = dayKey(now);
  // Lot R (L R-01) : méta complètes de l'essai (cible, position, latence, aide, séance, jour difficile).
  const bm = consumeBoardMeta(goalId) || {};
  const target = cleanTargetId(meta.target) || cleanTargetId(bm.targetId)
    || cleanTargetId(typeof item === 'string' || typeof item === 'number' ? item : null);
  const sm = sessionMeta(goalId, day, target);
  const hd = isHardDay();
  const mergedMeta = {
    ...meta,
    engine: 'R1',
    kind: meta.kind || bm.kind || 'target',
    target,
    pos: bm.pos !== undefined ? bm.pos : (meta.pos !== undefined ? meta.pos : null),
    boardSize: bm.n !== undefined ? bm.n : (meta.boardSize !== undefined ? meta.boardSize : null),
    latencyMs: bm.latencyMs !== undefined ? (bm.continued ? null : bm.latencyMs) : (meta.latencyMs !== undefined ? meta.latencyMs : null),
    wrongTaps: bm.wrongTaps !== undefined ? bm.wrongTaps : (meta.wrongTaps !== undefined ? meta.wrongTaps : 0),
    helpDelayMs: bm.helpDelayMs !== undefined ? (bm.helpDelayMs < 0 ? null : bm.helpDelayMs) : (meta.helpDelayMs !== undefined ? meta.helpDelayMs : null),
    helpType: bm.helpType || meta.helpType || null,
    stage: bm.stage || meta.stage || null,
    session: sm.session,
    rank: sm.rank,
    firstOfDay: sm.firstOfDay,
    ...marqueDuCadenas(goalId), // 01/01/2027 (n° 707) : dix objectifs disent si le cadenas était ouvert ; aucun calcul ne le lit
  };
  if (hd) mergedMeta.hardDay = true;
  if (remplace) mergedMeta.corrigeLe = Date.now(); // gardé par la sauvegarde, qui ne garde pas updatedAt
  const trial = {
    id: remplace ? remplace.id : uid('t'), goalId, ts: now.getTime(), day, week: weekKey(now),
    result, prompt, item, meta: mergedMeta,
    intervenant: clinic.intervenant, environment: clinic.environment, reinforcer: clinic.reinforcer,
    ...(remplace ? { updatedAt: Math.max(Date.now(), remplace.ts + 1) } : {}),
  };
  // État de la cible et célébration calculés tout de suite (avant l'attente de la base).
  observeRecordedTrial(trial);
  try { await db.addTrial(trial); } catch (error) {
    // Lot AL (A16-20) : l'essai n'est pas gardé, la mémoire de l'image ne doit pas le compter non plus.
    await rebuildTarget(goalId, trial, { removed: true });
    throw error;
  }
  listeners.forEach((listener) => listener(trial));
  return trial;
}

export async function todayTrials(goalId) {
  const today = dayKey();
  return (await db.getTrialsOf(goalId)).filter((t) => t.day === today);
}

function segmented(options, current, onPick) {
  const box = h('div', { class: 'seg small' });
  const draw = (active) => box.replaceChildren(...options.map((o) => h('button', {
    type: 'button', class: o.id === active ? 'active' : '', 'aria-pressed': String(o.id === active), onclick: () => { draw(o.id); onPick(o.id); },
  }, o.label)));
  draw(current);
  return box;
}

// Barre clinique discrète en haut des espaces Séance et Routines.
export function clinicBar() {
  const refus = h('p', { class: 'note', role: 'status', hidden: true }, 'Pas enregistré. Réessayez.');
  const garder = () => saveClinic().then(() => { refus.hidden = true; }, () => { // Lot AL (A16-20) : un refus se voit
    refus.hidden = false;
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_contexte_seance_non_enregistre', { module: 'modules/aba.js', sev: 'warn' });
  });
  return h('div', { class: 'clinic-bar', role: 'group', 'aria-label': 'Contexte de la séance (adulte)' },
    segmented(INTERVENANTS, clinic.intervenant, (id) => { clinic.intervenant = id; garder(); }),
    segmented(ENVIRONMENTS, clinic.environment, (id) => { clinic.environment = id; garder(); }), refus);
}

const DEFAULT_LABELS = { plus: '✅ Autonome', prompt: '👉 Guidé', minus: '🌱 Pas encore' };

// Lot X (L X-05) : réglage adulte « Cotation détaillée » (IndexedDB), jamais imposé au parent.
export const RATING_DETAIL_KEY = 'ratingDetail';
export const DETAIL_HELP_LABELS = {
  verbal: '🗣️ Aide verbale',
  gestuel: '👋 Aide gestuelle',
  partiel: '✋ Aide partielle',
  physique: '🤲 Aide physique',
};
// Lot X (L X-05, L X-18) : un toucher = un essai, avec le résultat et le type d'aide exacts.
export const DETAIL_RATING = [
  { id: 'seul', label: '✅ Seul', result: 'plus', prompt: null },
  { id: 'verbal', label: DETAIL_HELP_LABELS.verbal, result: 'prompt', prompt: 'verbal' },
  { id: 'gestuel', label: DETAIL_HELP_LABELS.gestuel, result: 'prompt', prompt: 'gestuel' },
  { id: 'partiel', label: DETAIL_HELP_LABELS.partiel, result: 'prompt', prompt: 'partiel' },
  { id: 'physique', label: DETAIL_HELP_LABELS.physique, result: 'prompt', prompt: 'physique' },
  { id: 'pas_encore', label: '🌱 Pas encore', result: 'minus', prompt: null },
];
export const defaultRatingDetail = () => readUsageProfile() !== 'parent';
export async function readRatingDetail() {
  try {
    const saved = await db.getSetting(RATING_DETAIL_KEY);
    if (typeof saved === 'boolean') return saved;
  } catch (error) { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_cotation_detaislee_lecture', { module: 'modules/aba.js', sev: 'warn' }); }
  return defaultRatingDetail();
}
export async function setRatingDetail(on) {
  const value = Boolean(on);
  await db.setSetting(RATING_DETAIL_KEY, value);
  return value;
}

// Lot AL (A16-22) : un double toucher ne crée (ou n'annule) qu'un essai. L'heure est commune à tous les panneaux : beaucoup de
// jeux posent la question suivante tout de suite, et le deuxième toucher tombait sur le nouveau panneau. Même délai que les images.
const DOUBLE_TOUCHER_MS = 350;
const dernierToucher = { noter: -Infinity, annuler: -Infinity };

// Panneau de cotation d'un essai. item : valeur ou fonction (ex. image affichée).
export function ratingPanel(goalId, { item = null, labels = {}, onRated, withPrompts = true, meta = null, autoHelp = null } = {}) {
  const names = { ...DEFAULT_LABELS, ...labels };
  const tally = h('p', { class: 'tally', role: 'status', 'aria-live': 'polite' }, '…');
  const promptRow = h('div', { class: 'row prompt-row', hidden: true });
  const correction = h('span', { class: 'note', role: 'status', 'aria-live': 'polite' }, '');
  const notes = []; // essais notés avec ce panneau, pour « Annuler la dernière note »
  let latestTrial = null; // dernier essai du jour, noté par l'adulte OU par le jeu
  let panneau = null;
  let occupe = false;
  const unSeulGeste = (geste, action) => async (...args) => {
    if (!adulteLa()) return; // partie 2 : le cadenas vient de se fermer. style.css cache déjà le panneau ; rien ne s'écrit non plus
    const heure = performance.now();
    if (occupe || heure - dernierToucher[geste] < DOUBLE_TOUCHER_MS) return;
    dernierToucher[geste] = heure;
    occupe = true;
    try { await action(...args); } finally { occupe = false; }
  };
  // Lot AL (A16-20) : si le téléphone refuse d'écrire, l'adulte le voit, et rien ne fait croire que c'est noté.
  const refuse = (message, code) => {
    correction.textContent = message;
    logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/aba.js', sev: 'error' });
  };
  const essaisDuJour = async () => (await todayTrials(goalId)).filter((t) => t.result !== 'log').sort((a, b) => (a.ts || 0) - (b.ts || 0));

  let lecture = 0;
  const refresh = async () => {
    const tour = lecture += 1;
    let trials;
    try { trials = await essaisDuJour(); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_compteur_essais_illisible', { module: 'modules/aba.js', sev: 'warn' }); return; }
    if (tour !== lecture) return; // une lecture plus récente est partie
    const plus = trials.filter((t) => t.result === 'plus').length;
    tally.textContent = trials.length
      ? `Aujourd'hui : ${trials.length} essai${trials.length > 1 ? 's' : ''} · ${plus} ✅ (${percent(plus, trials.length)} %)`
      : "Aujourd'hui : aucun essai noté";
    latestTrial = trials[trials.length - 1] || null;
    paintHelpFix();
  };
  const rate = unSeulGeste('noter', async (result, prompt = null) => {
    promptRow.hidden = true;
    correction.textContent = '';
    const currentItem = typeof item === 'function' ? item() : item;
    const extra = typeof meta === 'function' ? meta() : (meta || {});
    let finalResult = result;
    let finalPrompt = prompt;
    let finalMeta = extra;
    // Lot Q (L Q-02) : un modèle revu avec « 👀 Revoir » transforme « seul » en « avec aide »,
    // sans étoile de premier coup. L'adulte garde la main sur les autres boutons.
    if (result === 'plus' && typeof autoHelp === 'function' && autoHelp()) {
      finalResult = 'prompt';
      finalPrompt = prompt || 'aide-visuelle';
      finalMeta = { ...extra, aide: 'avec_aide', score: 0.5 };
    }
    let essai;
    try { essai = await recordTrial(goalId, finalResult, { item: currentItem, prompt: finalPrompt, meta: finalMeta }); } catch {
      refuse('L’essai n’a pas pu être noté. Réessayez.', 'caught_note_non_enregistree');
      return;
    }
    notes.push(essai);
    undo.disabled = false;
    await refresh();
    // v9.9 : réussite autonome = une étoile pour l'enfant. 31/12/2026 : sauf là où il n'y a rien à gagner, ni après un vrai passage aux toilettes (essais-comptes.js).
    if (finalResult === 'plus' && faitGagner(essai)) addStar();
    // Lot AL (A14-05) : le jeu a déjà quitté l'écran (montée de niveau, retour) : il ne pose pas une autre question.
    if (onRated && panneau.isConnected !== false) onRated(finalResult, essai);
  });
  promptRow.append(...PROMPTS.map((p) => btn(p.label, () => rate('prompt', p.id), 'ghost')));
  // Lot AL (A16-22) : plusieurs notes peuvent être annulées, une par toucher.
  const undo = btn('↩︎ Annuler la dernière note', unSeulGeste('annuler', async () => {
    const essai = notes.pop();
    if (!essai) return;
    undo.disabled = true;
    try { await removeTrial(essai); correction.textContent = ''; } catch {
      notes.push(essai);
      refuse('La note n’a pas pu être annulée. Réessayez.', 'caught_note_non_annulee');
    }
    undo.disabled = !notes.length;
    await refresh();
  }), 'ghost tiny');
  undo.disabled = true;

  // Lot O (réponse Aziz) : corriger le dernier essai du jour avec trois petits boutons,
  // un seul toucher chacun, sans faire tourner le résultat (fini l'hésitation « encore ? »).
  // L'essai automatique garde son identifiant et meta.auto ; on ajoute meta.corrige = true.
  const RESULT_LABEL = { plus: 'seul', prompt: 'avec aide', minus: 'non réussi' };
  // Lot AL (A16-02) : toujours le dernier essai du jour. Avant, un essai corrigé restait la cible : l'essai suivant,
  // noté par le jeu, gardait son erreur et l'ancien changeait encore.
  const corriger = async (choisir) => {
    if (!adulteLa()) return;
    try {
      const jour = await essaisDuJour();
      const target = jour[jour.length - 1];
      const updated = await choisir(target);
      if (!updated) return;
      const place = notes.findIndex((t) => t.id === updated.id);
      if (place >= 0) notes[place] = updated;
    } catch {
      refuse('La correction n’a pas pu être enregistrée. Réessayez.', 'caught_correction_non_enregistree');
      return;
    }
    await refresh();
  };
  const fixResult = (result) => corriger(async (target) => {
    if (!target) { correction.textContent = 'Aucun essai à corriger aujourd’hui.'; return null; }
    const updated = await corrigerEssai(target, result, {}, { prompt: result === 'prompt' ? (target.prompt || 'aide-visuelle') : null });
    correction.textContent = `Dernier essai corrigé : ${RESULT_LABEL[result]}.`;
    return updated;
  });
  const fix = h('span', { class: 'row wrap n1-fix', role: 'group', 'aria-label': 'Corriger le dernier essai' },
    btn('Seul', () => fixResult('plus'), 'ghost tiny n1-fix-plus'),
    btn('Avec aide', () => fixResult('prompt'), 'ghost tiny n1-fix-prompt'),
    btn('Non réussi', () => fixResult('minus'), 'ghost tiny n1-fix-minus'));

  // Lot X (L X-05) : quand le dernier essai est « avec aide », préciser le type d'aide en un toucher.
  const helpFix = h('span', { class: 'row wrap last-help-fix', hidden: true, role: 'group', 'aria-label': 'Préciser le type d’aide du dernier essai' });
  const paintHelpFix = () => {
    const target = latestTrial;
    const show = Boolean(target && target.result === 'prompt' && !['verbal', 'gestuel', 'partiel', 'physique'].includes(String(target.prompt || '')));
    helpFix.hidden = !show;
    if (!show) { helpFix.replaceChildren(); return; }
    helpFix.replaceChildren(
      h('span', { class: 'note' }, 'Dernier essai avec aide : préciser'),
      ...PROMPTS.map((p) => btn(p.label, () => fixHelpType(p.id), 'ghost tiny last-help-type')));
  };
  const fixHelpType = (promptId) => corriger(async (target) => {
    if (!target || target.result !== 'prompt') return null;
    const updated = await corrigerEssai(target, 'prompt', {}, { prompt: promptId });
    correction.textContent = `Dernier essai : ${DETAIL_HELP_LABELS[promptId]}.`;
    return updated;
  });

  // Lot X (L X-05) : rangée détaillée à un toucher (un essai par bouton), activée par défaut
  // pour ortho / psy / école, désactivée pour le parent qui garde ses trois boutons simples.
  const detailRow = h('div', { class: 'row wrap rating-row rating-detail-row', role: 'group', 'aria-label': 'Cotation détaillée' },
    ...DETAIL_RATING.map((action) => btn(action.label, () => rate(action.result, action.prompt),
      action.id === 'seul' ? 'rate-plus detail-seul' : action.id === 'pas_encore' ? 'rate-minus detail-pas-encore' : `detail-help detail-help-${action.id}`)));
  const simpleRow = h('div', { class: 'row rating-row rating-simple-row' },
    btn(names.plus, () => rate('plus'), 'rate-plus'),
    btn(names.prompt, () => (withPrompts ? (promptRow.hidden = !promptRow.hidden) : rate('prompt')), 'rate-prompt'),
    btn(names.minus, () => rate('minus'), 'rate-minus'));
  let detailEnabled = defaultRatingDetail();
  const rowsBox = h('div', { class: 'rating-rows' }, simpleRow);
  const detailToggleBox = h('input', { type: 'checkbox', class: 'rating-detail-check' });
  detailToggleBox.checked = detailEnabled;
  const applyDetail = () => {
    const wanted = detailEnabled ? detailRow : simpleRow;
    if (rowsBox.firstChild !== wanted) rowsBox.replaceChildren(wanted);
    if (detailEnabled) promptRow.hidden = true;
    detailToggleBox.checked = detailEnabled;
  };
  detailToggleBox.onchange = async () => {
    detailEnabled = detailToggleBox.checked;
    try { await setRatingDetail(detailEnabled); } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `caught_cotation_detaislee_non_enregistree:${error?.name || 'error'}`, { module: 'modules/aba.js', sev: 'warn' });
    }
    applyDetail();
  };
  const detailToggle = h('label', { class: 'row rating-detail-toggle' }, detailToggleBox, ' Cotation détaillée');
  applyDetail();
  readRatingDetail().then((value) => { detailEnabled = value; applyDetail(); })
    .catch(() => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_cotation_detaillee_affichage', { module: 'modules/aba.js', sev: 'warn' }));

  refresh();
  // v10.74 (lot design D) : la cotation est repliée hors de la vue enfant.
  // Le CSS la masque tant que le mode parent n'est pas ouvert ; le mode parent la révèle
  // sans re-rendre l'exercice, donc aucune note n'est perdue.
  panneau = h('div', { class: 'rating rating-adult', role: 'group', 'aria-label': 'Notation de l’adulte' },
    rowsBox,
    promptRow,
    helpFix,
    h('div', { class: 'row between' }, tally, detailToggle),
    h('div', { class: 'row wrap' }, correction, fix, undo));
  // Lot AL (A16-19) : un essai noté par le jeu met le compteur à jour tout de suite. Panneau parti de l'écran : il se débranche.
  const debrancher = onTrial((t) => {
    if (panneau.isConnected === false) { debrancher(); return; }
    if (t.goalId === goalId && !occupe) refresh();
  });
  return panneau;
}
