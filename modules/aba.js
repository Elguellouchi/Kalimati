// aba.js — Collecte de données ABA : intervenant, lieu, renforçateur actif, cotation rapide de chaque essai.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, rewards-kids.js, util.js, profil.js, section-i18n.js, widgets.js, error-log.js.
// API exportée : loadContext, onTrial, recordTrial, todayTrials, clinicBar, ratingPanel, INTERVENANTS, ENVIRONMENTS, PROMPTS, clinic…
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : couvert par les e2e généraux.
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
import { consumeBoardMeta, observeRecordedTrial, sessionMeta, cleanTargetId, refreshTrialSwitches, syncSessionLength } from './choice-trial.js';
// Lot X (L X-05) : cotation détaillée par défaut pour les profils professionnels de l'appareil.
import { readUsageProfile } from './profile-data.js';
import { setNomsProfil } from './morceaux-darija.js'; // Lot AF : un prénom écrit en arabe est dit à part

export const INTERVENANTS = [
  { id: 'psy', get label() { return profile.psy ? `👩‍⚕️ ${profile.psy} (Psychologue)` : '👩‍⚕️ Psychologue / Thérapeute'; } },
  { id: 'parents', label: '👨‍👧 Papa / Maman' },
  { id: 'teacher', label: '👩‍🏫 Enseignant(e)' },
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
  return db.setSetting('hardDayDay', hardDayDay).then(() => hardDayDay).catch(() => hardDayDay);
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
export const ofName = () => (/^[aeiouyàâäéèêëîïôöùûü]/i.test(profile.name || '') ? `d'${profile.name}` : `de ${midName()}`);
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
  const [savedClinic, savedProfile, savedHardDay] = await db.getSettings(['clinic', 'profile', 'hardDayDay']);
  if (savedHardDay) hardDayDay = savedHardDay;
  Object.assign(clinic, savedClinic || {});
  // Lot AL (A21-12) : le carnet du jour rangeait ici « doctor » ou « other », inconnus des jeux : aucun bouton n'était coché.
  if (!INTERVENANTS.some((who) => who.id === clinic.intervenant)) clinic.intervenant = 'parents';
  // v10.10 : plus aucun profil par défaut dans le code (ni prénom, ni ville).
  // Un téléphone déjà installé garde son profil dans IndexedDB ; un téléphone neuf reste
  // neutre (NEUTRAL) jusqu'à l'assistant d'accueil ou « Progrès ➜ Profil ».
  Object.assign(profile, savedProfile || {});
  syncSessionLength(profile);
  try { await loadLotASettings(profile); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_reglages_lot_a_valeurs_par_defaut', { module: 'modules/aba.js', sev: 'warn' }); }
}
export const saveClinic = () => db.setSetting('clinic', { ...clinic });
export const saveProfile = (values) => { Object.assign(profile, values); syncSessionLength(profile); syncLotAFromProfile(profile); return db.setSetting('profile', { ...profile }); };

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
// Lot AL (A16-17) : corriger un essai noté par le téléphone (F.3) : même identifiant, donc toujours un seul essai, et niveau recalculé.
export async function corrigerEssai(trial, result, meta = {}) {
  const updated = { ...trial, result, prompt: null, meta: { ...(trial.meta || {}), ...meta, corrige: true, corrigeLe: Date.now() } };
  await db.addTrial(updated);
  correctionListeners.forEach((listener) => listener({ trial: updated, previous: trial }));
  return updated;
}

// result : 'plus' (autonome) | 'prompt' (guidé) | 'minus' (non réussi) | 'log' (simple pointage)
// Lot N1 : skipOutcome = true quand la cotation vient déjà d'un résultat de jeu mesuré
// (modules/auto-rating.js). L'aide en attente n'est alors pas relue, donc jamais deux fois la même aide.
export async function recordTrial(goalId, result, { item = null, prompt = null, meta = {}, skipOutcome = false } = {}) {
  // v10.9 : réussite après l'aide visuelle (avant toute erreur) = « avec aide » ('prompt'), jamais « premier coup ».
  const outcome = skipOutcome ? null : consumeLastChoiceOutcome(goalId);
  if (outcome && outcome.helped && !outcome.erred) {
    if (result === 'plus') result = 'prompt';
    prompt = prompt || 'aide-visuelle';
    meta = { ...meta, aide: 'avec_aide', score: 0.5 };
  }
  const now = new Date();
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
  };
  if (hd) mergedMeta.hardDay = true;
  const trial = {
    id: uid('t'), goalId, ts: now.getTime(), day, week: weekKey(now),
    result, prompt, item, meta: mergedMeta,
    intervenant: clinic.intervenant, environment: clinic.environment, reinforcer: clinic.reinforcer,
  };
  // État de la cible et célébration calculés tout de suite (avant l'attente de la base).
  observeRecordedTrial(trial);
  await db.addTrial(trial);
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
  return h('div', { class: 'clinic-bar', role: 'group', 'aria-label': 'Contexte de la séance (adulte)' },
    segmented(INTERVENANTS, clinic.intervenant, (id) => { clinic.intervenant = id; saveClinic(); }),
    segmented(ENVIRONMENTS, clinic.environment, (id) => { clinic.environment = id; saveClinic(); }));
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

// Panneau de cotation d'un essai. item : valeur ou fonction (ex. image affichée).
export function ratingPanel(goalId, { item = null, labels = {}, onRated, withPrompts = true, meta = null, autoHelp = null } = {}) {
  const names = { ...DEFAULT_LABELS, ...labels };
  const tally = h('p', { class: 'tally', role: 'status', 'aria-live': 'polite' }, '…');
  const promptRow = h('div', { class: 'row prompt-row', hidden: true });
  let lastTrial = null;
  let latestTrial = null;

  const refresh = async () => {
    const trials = (await todayTrials(goalId)).filter((t) => t.result !== 'log').sort((a, b) => (a.ts || 0) - (b.ts || 0));
    const plus = trials.filter((t) => t.result === 'plus').length;
    tally.textContent = trials.length
      ? `Aujourd'hui : ${trials.length} essai${trials.length > 1 ? 's' : ''} · ${plus} ✅ (${percent(plus, trials.length)} %)`
      : "Aujourd'hui : aucun essai noté";
    latestTrial = trials[trials.length - 1] || null;
    paintHelpFix();
  };
  const rate = async (result, prompt = null) => {
    promptRow.hidden = true;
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
    lastTrial = await recordTrial(goalId, finalResult, { item: currentItem, prompt: finalPrompt, meta: finalMeta });
    undo.disabled = false;
    await refresh();
    // v9.9 : réussite autonome = une étoile pour l'enfant.
    if (finalResult === 'plus') addStar();
    if (onRated) onRated(finalResult, lastTrial);
  };
  promptRow.append(...PROMPTS.map((p) => btn(p.label, () => rate('prompt', p.id), 'ghost')));
  const undo = btn('↩︎ Annuler la dernière note', async () => {
    const essai = lastTrial;
    if (!essai) return;
    lastTrial = null; undo.disabled = true; // tout de suite : un double toucher n'annule qu'une fois
    try { await removeTrial(essai); } catch { lastTrial = essai; undo.disabled = false; logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_note_non_annulee', { module: 'modules/aba.js', sev: 'error' }); }
    refresh();
  }, 'ghost tiny');
  undo.disabled = true;

  // Lot O (réponse Aziz) : corriger le dernier essai du jour avec trois petits boutons,
  // un seul toucher chacun, sans faire tourner le résultat (fini l'hésitation « encore ? »).
  // L'essai automatique garde son identifiant et meta.auto ; on ajoute meta.corrige = true.
  const RESULT_LABEL = { plus: 'seul', prompt: 'avec aide', minus: 'non réussi' };
  const correction = h('span', { class: 'note', role: 'status', 'aria-live': 'polite' }, '');
  const fixResult = async (result) => {
    const today = (await todayTrials(goalId)).filter((t) => t.result !== 'log').sort((a, b) => (a.ts || 0) - (b.ts || 0));
    const target = (lastTrial && today.find((t) => t.id === lastTrial.id)) || today[today.length - 1];
    if (!target) { correction.textContent = 'Aucun essai à corriger aujourd’hui.'; return; }
    const updated = {
      ...target,
      result,
      prompt: result === 'prompt' ? (target.prompt || 'aide-visuelle') : null,
      meta: { ...(target.meta || {}), corrige: true, corrigeLe: Date.now() },
    };
    await db.addTrial(updated);
    const correctionInfo = { trial: updated, previous: target };
    correctionListeners.forEach((listener) => listener(correctionInfo));
    lastTrial = updated;
    correction.textContent = `Dernier essai corrigé : ${RESULT_LABEL[result]}.`;
    refresh();
  };
  const fix = h('span', { class: 'row wrap n1-fix', role: 'group', 'aria-label': 'Corriger le dernier essai' },
    btn('Seul', () => fixResult('plus'), 'ghost tiny n1-fix-plus'),
    btn('Avec aide', () => fixResult('prompt'), 'ghost tiny n1-fix-prompt'),
    btn('Non réussi', () => fixResult('minus'), 'ghost tiny n1-fix-minus'));

  // Lot X (L X-05) : quand le dernier essai est « avec aide », préciser le type d'aide en un toucher.
  const helpFix = h('span', { class: 'row wrap last-help-fix', hidden: true, role: 'group', 'aria-label': 'Préciser le type d’aide du dernier essai' });
  const paintHelpFix = () => {
    const target = lastTrial || latestTrial;
    const show = Boolean(target && target.result === 'prompt' && !['verbal', 'gestuel', 'partiel', 'physique'].includes(String(target.prompt || '')));
    helpFix.hidden = !show;
    if (!show) { helpFix.replaceChildren(); return; }
    helpFix.replaceChildren(
      h('span', { class: 'note' }, 'Dernier essai avec aide : préciser'),
      ...PROMPTS.map((p) => btn(p.label, () => fixHelpType(p.id), 'ghost tiny last-help-type')));
  };
  const fixHelpType = async (promptId) => {
    const today = (await todayTrials(goalId)).filter((t) => t.result !== 'log').sort((a, b) => (a.ts || 0) - (b.ts || 0));
    const target = (lastTrial && today.find((t) => t.id === lastTrial.id)) || today[today.length - 1];
    if (!target || target.result !== 'prompt') return;
    const updated = {
      ...target,
      prompt: promptId,
      meta: { ...(target.meta || {}), corrige: true, corrigeLe: Date.now() },
    };
    await db.addTrial(updated);
    const correctionInfo = { trial: updated, previous: target };
    correctionListeners.forEach((listener) => listener(correctionInfo));
    lastTrial = updated;
    correction.textContent = `Dernier essai : ${DETAIL_HELP_LABELS[promptId]}.`;
    await refresh();
    paintHelpFix();
  };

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
  readRatingDetail().then((value) => { detailEnabled = value; applyDetail(); }).catch(() => {});

  refresh();
  // v10.74 (lot design D) : la cotation est repliée hors de la vue enfant.
  // Le CSS la masque tant que le mode parent n'est pas ouvert ; le mode parent la révèle
  // sans re-rendre l'exercice, donc aucune note n'est perdue.
  return h('div', { class: 'rating rating-adult', role: 'group', 'aria-label': 'Notation de l’adulte' },
    rowsBox,
    promptRow,
    helpFix,
    h('div', { class: 'row between' }, tally, detailToggle),
    h('div', { class: 'row wrap' }, correction, fix, undo));
}
