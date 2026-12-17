// choice-trial.js — Branchement du moteur pur (trial-engine.js) sur les plateaux de choix et les essais.
// Lot R (v10.88) : positions équilibrées (L R-04), aides par cible (L R-05, R-06), latence et méta (L R-01),
// filtre anti-tremblement (L R-29), célébrations (L R-09, R-11), mot cible après la réponse (L R-12).
// Dépendances : db.js, util.js, error-log.js, trial-engine.js.
// État partagé : cache des états par objectif (miroir du réglage trialState:<objectif>, borné à 200 cibles).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (lecture/écriture du réglage seulement).
// Tests : tools/test-lot-r.mjs (partie pure) et e2e Lot R.

// ---------- Commentaires utiles conservés depuis modules/widgets.js (R-bis défaut 5) ----------
// widgets.js doit rester sous 800 lignes ; ces repères de comportement vivent ici, dans le module
// qui branche les plateaux, les aides, les positions et les célébrations.
// ---------- Pépite 3 : Mode calme ----------
// Lot L (L5.2) : la classe calm-screen porte le voile doux, l'arrêt des animations
// et le masquage des suggestions. calm-mode reste pour les règles existantes.
// ---------- Pépite 1 : Délai d'aide avant l'erreur & estompage progressif ----------
// Calcule le délai d'aide en millisecondes (0 si « pas d'aide »).
// Estompage progressif : chaque paire de réussites autonomes récentes ajoute +1 s (jusqu'à +4 s).
// ---------- Pépite 2 : Cartes jouables non masquées ----------
// ---------- Pépite 27 : Adaptation 2..8 choix sur les 8 derniers essais, guidée par le niveau (Lot P) ----------
// Branche le fournisseur de contexte niveau (appelé avec l'id du jeu en texte). Sans fournisseur, rien ne change.
// Contexte niveau d'un jeu : { level, choices } borné 2..8, ou null si le jeu ne suit pas le niveau.
// Enveloppe locale : sans « fixedChoices » fourni, on lit le réglage courant du parent.
// Crée ou met à jour la stat du jeu. Au changement de niveau, le nombre de choix repart du niveau
// et la fenêtre des 8 essais repart à zéro ; l'historique des scores et la série d'aide sont gardés.
// Cas limite obligatoire : si toutes les cartes sont masquées, repli sur la bonne carte ou une carte de secours (jamais d'écran vide).
// ---------- Pépite 28 : Démonstration muette de 2,5 s au 1er lancement + prefers-reduced-motion ----------
// Grande carte : vraie photo si le parent en a mis une, sinon illustration, sinon emoji.
// Choix avec apprentissage sans erreur : position mélangée, et si erreur les distracteurs s'estompent
// (pièges à 35 %, 65 %, puis 100 % ; R-bis défaut 2). onAnswer(firstTry, choice, outcome) est appelé
// une fois la bonne réponse touchée.
// v10.9 (lot A) : aide douce AVANT l'erreur (3/5/8 s), démo muette 2,5 s au 1er lancement d'un jeu,
// cartes masquées exclues, nombre de choix adapté (2 à 8) sur les 8 derniers essais.
// Lot P (v10.86) : le nombre d'images suit le niveau (L P-02), borné à ±1 par la règle des 8 essais.
// assessment : true pour les cotations d'adulte (atelier ortho) : ni aide automatique, ni démo, ni adaptation.
// Point de départ = le nombre d'images du niveau quand le jeu le suit, sinon le nombre proposé (2 à 8).
// Lot Q (L Q-21) : un jeu peut imposer son nombre exact de choix (T.1 : 2, 2, 3, 4, 5, 5 distracteurs).
// v10.74 (lot design D) : sur un téléphone étroit, jamais plus de deux choix par ligne.
// Les réponses tiennent ainsi en colonnes de deux avec des cibles de 96 px.
// Lot L (L2-d) : l'image touchée reçoit un rond vert coché, les autres s'estompent.
// v9.9 : une étoile seulement pour la réussite du premier coup, SANS aide (v10.9).
// v10.70 (lot design A) : jamais de secousse ni de son négatif.
// Seul un halo fixe indique la bonne réponse ; le choix faux s'estompe.
// Lot Q (L Q-03) : main plus tardive aux étapes 4 et 5, jamais automatique à l'étape 6.
// Un délai de base nul (« Pas d'aide ») reste nul.
// Bouton « ? » (visible en mode parent seulement) pour rejouer la démo muette.
// Lot N2 : plateau de choix = portée du défilement pour contacteurs.
// Lot Q (L Q-02) : un modèle revu avec « 👀 Revoir » compte comme une aide.
// Étape 6 (maîtrise) : aucune main automatique, même à la première ouverture du jeu.
// Séquence d'étapes (analyse de tâche) cochées une à une par l'enfant. fade : masque les images (estompage).
// Une étape peut porter un 3e élément { vkey } : sa photo personnalisée (ex. « toilet:essuyer »).
// Économie de jetons : l'adulte donne une étoile à chaque effort.
// Tri vers des boîtes (glisser ou toucher l'image puis la boîte). onPlace(correct, item, bin).
// Compteur simple (passes de ballon, initiations…).
// Vidéo modèle filmée par le parent (gestes, verbes), avec ralenti 0,5x. Sinon l'emoji.
// Onglets simples : modes = [[libellé, () => élément], ...]
// v10.43 : après une bonne réponse, l'essai suivant arrive tout seul (plus de bouton « Essai suivant »).
// Un court temps pour la félicitation, puis on continue. Rien ne se passe si l'écran a changé entre-temps.
// v10.44 : bravo plus festif. Grand bandeau coloré, applaudissement qui rebondit une fois,
// confettis doux qui tombent une seule fois (pas de clignotement, pas de rouge),
// petite barre qui se remplit jusqu'à la question suivante. Mode calme / mouvement réduit : bravo fixe.

import * as db from '../db.js';
import { dayKey } from './util.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import {
  defaultTrialState, normalizeTrialState, balancedPosition, notePosition, helpDelayFor,
  applyTrial, errorlessOpacity, adjustErrorless, planNextTrial, scheduleTransfer,
} from './trial-engine.js';

const states = new Map();
const loaded = new Set();
const boards = new Map();
const lastTap = new Map();
const pendingKinds = new Map();
const pendingRands = new Map();
// Lot S-bis : tirage graine du jeu conservé pour programmer le transfert de façon reproductible.
const trialRands = new Map();
const KEY = (goalId) => `trialState:${goalId}`;
let sessionLengthCache = 12;
try { db.getSetting('sessionLength').then((v) => { if (v !== undefined && v !== null) sessionLengthCache = Number(v) || 0; }).catch(() => { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_duree_seance_illisible', { module: 'modules/choice-trial.js', sev: 'warn' }); }); } catch (e) { sessionLengthCache = 12; }
export const sessionLengthFor = () => sessionLengthCache;
export const setSessionLengthFor = (n) => { sessionLengthCache = Math.max(0, Math.round(Number(n) || 0)); return db.setSetting('sessionLength', sessionLengthCache).catch(() => { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_duree_seance_non_enregistree', { module: 'modules/choice-trial.js', sev: 'warn' }); return sessionLengthCache; }); };

// Type d'aide par jeu (LR-06) : main (défaut), moins-images, sans-erreur.
// Réglage adulte enregistré dans le réglage local « helpTypes » (aucune table, aucune donnée nominative).
const HELP_TYPE_VALUES = ['main', 'moins-images', 'sans-erreur'];
let helpTypesCache = {};
try {
  db.getSetting('helpTypes').then((raw) => {
    if (raw && typeof raw === 'object') helpTypesCache = { ...raw };
  }).catch(() => { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_aide_jeux_illisible', { module: 'modules/choice-trial.js', sev: 'warn' }); });
} catch (e) { helpTypesCache = {}; }
export function helpTypeFor(goalId) {
  const t = helpTypesCache[String(goalId || '')];
  return HELP_TYPE_VALUES.includes(t) ? t : 'main';
}
export function setHelpTypeFor(goalId, type, { persist = true } = {}) {
  const id = String(goalId || '');
  const clean = HELP_TYPE_VALUES.includes(type) ? type : 'main';
  if (!id) return clean;
  if (clean === 'main') delete helpTypesCache[id];
  else helpTypesCache[id] = clean;
  if (persist) {
    db.setSetting('helpTypes', { ...helpTypesCache }).catch(() => {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_aide_jeu_non_enregistree', { module: 'modules/choice-trial.js', sev: 'warn' });
    });
  }
  return clean;
}

// ---------- Contrat Lot S (L S-03, S-05, S-07) : réglages partagés par jeu et par enfant ----------
// Six interrupteurs par jeu, tous actifs par défaut. Noms du journal des changements (goal-charts.js).
export const TRIAL_SWITCHES = Object.freeze({
  fadeHelp: 'aide-efface',
  errorBlock: 'apres-erreur',
  soloPraise: 'grand-bravo-seul',
  gates: 'portes-reussite',
  reviews: 'revisions',
  probes: 'sondes',
});
const DEFAULT_SWITCHES = () => ({ fadeHelp: true, errorBlock: true, soloPraise: true, gates: true, reviews: true, probes: true });
let trialSwitchesCache = {};
let equalPraiseCache = false;
async function readLotSSettings() {
  try {
    const raw = await db.getSetting('lotSSwitches');
    if (raw && typeof raw === 'object') trialSwitchesCache = { ...raw };
    const eq = await db.getSetting('equalPraise');
    equalPraiseCache = eq === true;
  } catch (e) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_reglages_lot_s_illisibles', { module: 'modules/choice-trial.js', sev: 'warn' });
  }
}
readLotSSettings();
export async function refreshTrialSwitches() {
  await readLotSSettings();
  return { switches: trialSwitchesCache, equalPraise: equalPraiseCache };
}
export function trialSwitchesFor(goalId) {
  const row = trialSwitchesCache[String(goalId || '')] || {};
  const out = DEFAULT_SWITCHES();
  Object.keys(out).forEach((k) => { if (typeof row[k] === 'boolean') out[k] = row[k]; });
  return out;
}
export function equalPraiseFor() {
  return equalPraiseCache === true;
}
export async function setEqualPraise(on, { persist = true } = {}) {
  const clean = on === true;
  equalPraiseCache = clean;
  if (persist) {
    try {
      await db.setSetting('equalPraise', clean);
      const gc = await import('./goal-charts.js').catch(() => null);
      if (gc && typeof gc.recordSwitch === 'function') await gc.recordSwitch(db, 'bravo-egal', clean, dayKey());
    } catch (e) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_bravo_egal_non_enregistre', { module: 'modules/choice-trial.js', sev: 'warn' });
    }
  }
  return clean;
}
export async function setTrialSwitchFor(goalId, key, value, { persist = true } = {}) {
  const id = String(goalId || '');
  if (!Object.prototype.hasOwnProperty.call(TRIAL_SWITCHES, key) || !id) return false;
  const clean = value === true;
  const row = { ...(trialSwitchesCache[id] || {}), [key]: clean };
  trialSwitchesCache = { ...trialSwitchesCache, [id]: row };
  if (persist) {
    try {
      await db.setSetting('lotSSwitches', { ...trialSwitchesCache });
      const gc = await import('./goal-charts.js').catch(() => null);
      if (gc && typeof gc.recordSwitch === 'function') await gc.recordSwitch(db, `${TRIAL_SWITCHES[key]}:${id}`, clean, dayKey());
    } catch (e) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_interrupteur_lot_s_non_enregistre', { module: 'modules/choice-trial.js', sev: 'warn' });
    }
  }
  return clean;
}

const now = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

export function getTrialState(goalId) {
  const id = String(goalId || 'default');
  if (!states.has(id)) {
    states.set(id, defaultTrialState());
    loadTrialState(id);
  }
  return states.get(id);
}

export async function loadTrialState(goalId) {
  const id = String(goalId || 'default');
  if (loaded.has(id)) return states.get(id);
  loaded.add(id);
  try {
    const raw = await db.getSetting(KEY(id));
    if (!states.has(id)) states.set(id, defaultTrialState());
    if (raw) {
      const cur = states.get(id);
      // Si un essai a déjà été joué avant la fin du chargement, on fusionne sans écraser.
      const base = cur && cur.trialCount > 0 ? cur : normalizeTrialState(raw);
      states.set(id, base);
    }
  } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_etat_essais_illisible', { module: 'modules/choice-trial.js', sev: 'warn' });
  }
  return states.get(id);
}

export function setTrialState(goalId, state) {
  const id = String(goalId || 'default');
  const clean = normalizeTrialState(state);
  states.set(id, clean);
  loaded.add(id);
  db.setSetting(KEY(id), clean).catch(() => {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_etat_essais_non_enregistre', { module: 'modules/choice-trial.js', sev: 'warn' });
  });
  return clean;
}

const correctOf = (choices, index) => {
  if (Number.isInteger(index) && index >= 0 && choices[index]) return choices[index];
  return choices.find((c) => c && c.correct) || null;
};

// Identifiant de cible propre : jamais la chaîne « _ » ni un texte vide.
export const cleanTargetId = (value) => {
  if (value === undefined || value === null) return null;
  const s = String(value).trim();
  return !s || s === '_' ? null : s;
};

// Clé de cible d'un choix : targetId, id, vkey, label, fr ou emoji ; sinon la cible passée par le plateau, sinon null.
export const targetKeyOf = (choice, fallbackTargetId = null) => {
  if (choice) {
    const raw = choice.targetId !== undefined && choice.targetId !== null ? choice.targetId
      : (choice.id !== undefined && choice.id !== null ? choice.id
        : (choice.vkey !== undefined && choice.vkey !== null ? choice.vkey
          : (choice.label || choice.fr || choice.emoji || '')));
    const key = cleanTargetId(raw);
    if (key) return key;
  }
  return cleanTargetId(fallbackTargetId);
};

// Réordonne un plateau pour équilibrer la position de la bonne réponse (LR-04).
// Retourne un nouveau tableau ; ne déplace jamais les cartes de la grille de communication.
export function prepareBoardChoices(goalId, choices, correctIndex, { assessment = false, stage = 1, kind = null, targetId = null } = {}) {
  const id = String(goalId || 'default');
  const list = Array.isArray(choices) ? choices.slice() : [];
  const correct = correctOf(list, correctIndex);
  if (!list.length) return list;
  const cIdx = list.indexOf(correct);
  const resolvedTargetId = targetKeyOf(correct, targetId);
  const resolvedKind = kind || pendingKinds.get(id) || 'target';
  pendingKinds.delete(id);
  let ordered = list;
  let pos = cIdx;
  if (!assessment && cIdx >= 0 && list.length > 1) {
    let state = getTrialState(id);
    const rand = pendingRands.get(id) || Math.random;
    pendingRands.delete(id);
    pos = balancedPosition(state, list.length, { rand });
    const others = list.filter((_, i) => i !== cIdx);
    const rest = others.slice();
    ordered = [];
    for (let i = 0; i < list.length; i += 1) {
      if (i === pos) ordered.push(correct);
      else ordered.push(rest.shift());
    }
    state = notePosition(state, list.length, pos);
    states.set(id, state);
  }
  boards.set(id, {
    targetId: resolvedTargetId, pos, n: list.length, stage, kind: resolvedKind, helpType: helpTypeFor(id),
    shownAt: now(), startedAt: now(), wrongTaps: 0, helped: false, helpDelayMs: 0, assessment,
  });
  return ordered;
}

export function markBoardShown(goalId) {
  const b = boards.get(String(goalId || 'default'));
  if (!b) return;
  b.shownAt = now();
  b.startedAt = b.shownAt;
  b.wrongTaps = 0;
}

// Filtre anti-tremblement (LR-29) : toucher < 400 ms après l'affichage ignoré ;
// second toucher sur la même image < 350 ms compté une seule fois. Ces touchers ne sont ni erreur ni réussite.
export function ignoreBoardTap(goalId, element) {
  const id = String(goalId || 'default');
  const b = boards.get(id);
  const t = now();
  // En vrai navigateur, l'élément est rattaché à la page : le filtre des 400 ms s'applique.
  if (b && element && element.isConnected && t - b.shownAt < 400) return true;
  const prev = lastTap.get(id);
  if (prev && prev.element === element && t - prev.at < 350) return true;
  lastTap.set(id, { element, at: t });
  return false;
}

export function boardWrongTap(goalId) {
  const id = String(goalId || 'default');
  const b = boards.get(id);
  if (!b) return null;
  b.wrongTaps += 1;
  if (b.helpType === 'sans-erreur') {
    const prev = b.targetId ? ((getTrialState(id).targets[b.targetId] || {}).errorless || 0) : 0;
    let level = prev;
    if (b.targetId) {
      const state = adjustErrorless(getTrialState(id), b.targetId, -1);
      states.set(id, state);
      level = state.targets[b.targetId] ? state.targets[b.targetId].errorless : 0;
    }
    return { targetId: b.targetId, level, protected: prev < 2 };
  }
  return null;
}

// Aide « sans-erreur » : une réussite fait monter l'affichage (35 % → 65 % → 100 %),
// une hésitation de plus de 6 s le fait redescendre doucement (LR-08).
export function boardCorrect(goalId) {
  const id = String(goalId || 'default');
  const b = boards.get(id);
  if (!b || b.helpType !== 'sans-erreur') return null;
  if (!b.targetId) return 0;
  const hesitated = b.shownAt && (now() - b.shownAt) > 6000;
  const state = adjustErrorless(getTrialState(id), b.targetId, hesitated ? -1 : +1);
  setTrialState(id, state);
  return state.targets[b.targetId] ? state.targets[b.targetId].errorless : 0;
}

export function boardErrorlessOpacity(goalId, targetId) {
  const key = cleanTargetId(targetId);
  if (!key) return errorlessOpacity(0);
  const t = getTrialState(goalId).targets[key];
  return errorlessOpacity(t ? t.errorless : 0);
}

// Délai d'aide du plateau : moteur (0, 2 s, 4 s, base ou aucun). baseMs vient des règles Lot A/Q.
export function boardHelpDelay(goalId, { baseMs = 0, stage = 1, scanning = false } = {}) {
  const id = String(goalId || 'default');
  const b = boards.get(id);
  const targetId = b ? b.targetId : null;
  const baseSec = baseMs > 0 ? baseMs / 1000 : null;
  // Lot S : le genre d'essai (transfert, sonde, révision) et l'interrupteur « Aide qui s'efface »
  // sont transmis au moteur. Par défaut l'aide s'efface normalement.
  const kind = b ? b.kind : (pendingKinds.get(id) || 'target');
  let fadeHelp = true;
  try { fadeHelp = trialSwitchesFor(id).fadeHelp !== false; } catch { fadeHelp = true; }
  const delay = helpDelayFor(getTrialState(id), targetId, { baseSec, stage, scanning, kind, fadeHelp });
  if (b) b.helpDelayMs = delay === null ? -1 : delay;
  return delay;
}

export function markBoardHelped(goalId, how = null) {
  const b = boards.get(String(goalId || 'default'));
  if (b) { b.helped = true; if (how) b.helpType = how; }
}

export function finishBoard(goalId, { choice = null } = {}) {
  const id = String(goalId || 'default');
  const b = boards.get(id);
  if (!b) return null;
  const t = now();
  const latencyMs = Math.max(0, Math.round(t - b.shownAt));
  const targetId = choice ? targetKeyOf(choice, b.targetId) : b.targetId;
  const out = {
    targetId, pos: b.pos, n: b.n, latencyMs, wrongTaps: b.wrongTaps,
    helpType: b.helpType, helpDelayMs: b.helpDelayMs, stage: b.stage, kind: b.kind,
    continued: t - b.shownAt > 12000, // contacteurs / regard : latence non fiable
  };
  return out;
}

export function consumeBoardMeta(goalId) {
  return finishBoard(goalId);
}

// Genre du plateau en cours (target, transfer, warmup, review, sonde) pour widgets.js.
export function boardKind(goalId) {
  const b = boards.get(String(goalId || 'default'));
  return b && b.kind ? b.kind : 'target';
}

// Étoile cumulée du plateau (L S-02, L S-04, deadlock §5, Lot S-bis défaut 3) : une réussite
// seule (firstTry) de type 'target' ou 'transfer' donne l'étoile cumulée. Le transfert reste
// exclu des portes de niveau et d'étape et de la descente ; l'échauffement, la révision et
// les sondes ne donnent jamais d'étoile.
export function boardAwardsStar(goalId, firstTry) {
  if (!firstTry) return false;
  const kind = boardKind(goalId);
  return kind === 'target' || kind === 'transfer';
}

// Suggestion « Revoir l'étape X ? » pour la barre adulte (L S-08), sans changer le niveau.
export function reviewSuggestionFor(goalId) {
  const st = getTrialState(goalId);
  return st && st.stageReviewSuggestion ? { ...st.stageReviewSuggestion } : null;
}

// Contrat Lot S (L S-06) : pont pour les générateurs. Choisit la cible du prochain essai
// dans un pool d'ids, lit et écrit trialState:<goalId>, appelle planNextTrial, puis transmet
// kind et le hasard graine au plateau (prepareBoardChoices).
export function pickTarget(goalId, pool, rand = Math.random) {
  const id = String(goalId || 'default');
  const state = getTrialState(id);
  const settings = { ...trialSwitchesFor(id), equalPraise: equalPraiseFor() };
  const res = planNextTrial(state, pool, { rand, day: dayKey(), settings });
  if (res && res.state) setTrialState(id, res.state);
  const kind = (res && res.kind) || 'target';
  if (res && res.targetId !== null && res.targetId !== undefined) {
    pendingKinds.set(id, kind);
    if (typeof rand === 'function') {
      pendingRands.set(id, rand);
      trialRands.set(id, rand);
    }
  }
  return { targetId: res && res.targetId !== undefined ? res.targetId : null, kind };
}

// Aperçu synchrone de la célébration pour le plateau (utilisé avant l'écriture en base).
// L S-05 : le bravo égal est lu dans les réglages de l'enfant et transmis au moteur.
export function previewCelebration(goalId, trial) {
  const base = trial && typeof trial === 'object' ? trial : {};
  const kind = base.kind || boardKind(goalId);
  const equalPraise = equalPraiseFor() || trialSwitchesFor(goalId).soloPraise === false;
  const res = applyTrial(getTrialState(goalId), { ...base, kind, equalPraise });
  return res.celebration;
}

// Numéro de séance du jour et premier essai du jour pour cette cible (LR-01, LR-21).
export function sessionMeta(goalId, day, targetId = null) {
  const state = getTrialState(goalId);
  const same = state.session && state.session.day === day;
  const session = same ? state.session.n + 1 : 1;
  const key = cleanTargetId(targetId);
  if (key) {
    const t = state.targets[key];
    return { session, firstOfDay: !t || t.lastSeenDay !== day };
  }
  return { session, firstOfDay: !same || state.session.n === 0 };
}

// Enregistre l'essai dans l'état de la cible et calcule la célébration (LR-09, R-11).
export function observeRecordedTrial(trial) {
  if (!trial || !trial.goalId) return null;
  const meta = trial.meta && typeof trial.meta === 'object' ? trial.meta : {};
  const id = String(trial.goalId);
  const targetId = cleanTargetId(meta.target) || cleanTargetId(trial.item);
  const day = trial.day || dayKey();
  const kind = meta.kind || 'target';
  const stage = Number(meta.stage) || 1;
  const hadError = meta.erred === true || meta.status === 'apres_erreur' || meta.afterError === true || meta.hadError === true;
  const res = applyTrial(getTrialState(id), {
    targetId, result: trial.result, day, kind, stage, hadError,
    hardDay: meta.hardDay === true,
    form: meta.form || null,
    equalPraise: equalPraiseFor() || trialSwitchesFor(id).soloPraise === false,
  });
  let nextState = res.state;
  // L S-02 : erreur suivie de la bonne image dans un jeu → un seul transfert de la même cible
  // dans 1 à 3 essais, si l'interrupteur « après erreur » du jeu est actif et hors types exclus.
  const afterErrorInGame = trial.result === 'minus' && (meta.erred === true || meta.status === 'apres_erreur'
    || meta.afterError === true || meta.auto === true || meta.hadError === true);
  const transferExcluded = kind === 'transfer' || kind === 'review' || kind === 'probe-maintien' || kind === 'probe-generalisation';
  if (afterErrorInGame && targetId && !transferExcluded && trialSwitchesFor(id).errorBlock !== false) {
    const rand = trialRands.get(id);
    nextState = scheduleTransfer(nextState, targetId, rand ? { rand } : undefined);
  }
  states.set(id, nextState);
  db.setSetting(KEY(id), nextState).catch(() => {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_etat_essais_non_enregistre', { module: 'modules/choice-trial.js', sev: 'warn' });
  });
  const celebration = res.celebration || { type: 'full', star: true, banner: true, confetti: 18 };
  if (typeof globalThis !== 'undefined') globalThis.__kaliCelebration = celebration;
  return celebration;
}

// Réinitialise le compteur de séance du jour (bouton « Encore »).
export function restartSession(goalId) {
  const id = String(goalId || 'default');
  const state = normalizeTrialState(getTrialState(id));
  state.session = { day: dayKey(), n: 0, warmup: 0, probeDay: null, planned: 0, lastReviewPlanned: null };
  setTrialState(id, state);
  return state;
}

export function currentSessionCount(goalId) {
  const st = getTrialState(goalId);
  return st.session && st.session.day === dayKey() ? st.session.n : 0;
}

export function resetChoiceTrialCache() {
  states.clear(); loaded.clear(); boards.clear(); lastTap.clear(); pendingKinds.clear(); pendingRands.clear(); trialRands.clear();
}
