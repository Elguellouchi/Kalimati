// choice-trial.js — Branchement du moteur pur (trial-engine.js) sur les plateaux de choix et les essais.
// Lot R (v10.88) : positions équilibrées (L R-04), aides par cible (L R-05, R-06), latence et méta (L R-01),
// filtre anti-tremblement (L R-29), célébrations (L R-09, R-11), mot cible après la réponse (L R-12).
// Dépendances : db.js, util.js, error-log.js, trial-engine.js, groupe-actif.js, temps-acces.js, essais-comptes.js.
// État partagé : état des essais par jeu (réglage trialState:<objectif>, borné à MAX_TARGETS cibles), plateaux affichés,
//   et copies des réglages « longueur de séance », « type d'aide », « interrupteurs » et « bravo égal ».
// Lot AL (A10-01) : un état n'est JAMAIS écrit avant d'avoir été lu. Ce qui se passe avant la fin de la lecture est
//   gardé (avantLecture) et rejoué sur l'état lu.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (lecture et écriture des réglages seulement).
// Tests : tools/test-lot-r.mjs, tools/test-lot-s.mjs, tools/test-lot-al-a10.mjs et e2e Lots R et S.

import * as db from '../db.js';
import { dayKey } from './util.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import {
  defaultTrialState, normalizeTrialState, balancedPosition, notePosition, helpDelayFor,
  applyTrial, errorlessOpacity, adjustErrorless, planNextTrial, scheduleTransfer, replayTarget, trialTargetId, MAX_TARGETS,
} from './trial-engine.js';
import { TAILLE_GROUPE, auHasard, groupeActif, tirerDansGroupe, revisionsDues } from './groupe-actif.js';
import { attenteAcces } from './temps-acces.js';
import { horsEcran, toucheLeJeu } from './essais-comptes.js';

const states = new Map();
const loaded = new Set(); // jeux dont l'état a vraiment été lu dans le téléphone (ou dont on sait qu'il n'existe pas)
const loading = new Map(); // lectures en cours : tous les appelants attendent la même
const avantLecture = new Map(); // changements faits avant la fin de la lecture, à rejouer sur l'état lu
const notesAvantLecture = new Map(); // l'heure de ces notes : déjà dans la base, elles seraient comptées une deuxième fois par completerMemoire
const boards = new Map();
const lastTap = new Map();
const pendingKinds = new Map();
const pendingRands = new Map();
// Lot S-bis : tirage graine du jeu conservé pour programmer le transfert de façon reproductible.
const trialRands = new Map();
const KEY = (goalId) => `trialState:${goalId}`;
const noter = (code) => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/choice-trial.js', sev: 'warn' });

// Longueur de séance (8, 12, 20 essais, 0 = sans limite). Lot AL (A10-27) : le profil de l'enfant fait foi, car lui
// seul est dans la sauvegarde ; le réglage séparé « sessionLength » ne sert plus que pour un profil qui n'en a pas.
const SESSION_DEFAULT = 12;
const longueurValide = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.round(Number(v))));
let longueurDuProfil = null;
let longueurDuReglage = null;
export const sessionLengthFor = () => longueurDuProfil ?? longueurDuReglage ?? SESSION_DEFAULT;
export function setSessionLengthFor(n) {
  const clean = longueurValide(n) ?? 0;
  longueurDuProfil = clean;
  longueurDuReglage = clean;
  return db.setSetting('sessionLength', clean).catch(() => { noter('caught_duree_seance_non_enregistree'); return clean; });
}
// Appelée par aba.js quand le profil vient d'être lu, enregistré ou restauré.
export function syncSessionLength(profile) {
  longueurDuProfil = longueurValide(profile && profile.sessionLength);
}

// Type d'aide par jeu (LR-06) : main (défaut), moins-images, sans-erreur.
// Réglage adulte enregistré dans le réglage local « helpTypes » (aucune table, aucune donnée nominative).
const HELP_TYPE_VALUES = ['main', 'moins-images', 'sans-erreur'];
let helpTypesCache = {};
export function helpTypeFor(goalId) {
  const t = helpTypesCache[String(goalId || '')];
  return HELP_TYPE_VALUES.includes(t) ? t : 'main';
}
const objet = (raw) => (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {});
export function setHelpTypeFor(goalId, type, { persist = true, refuse = null } = {}) {
  const id = String(goalId || '');
  const clean = HELP_TYPE_VALUES.includes(type) ? type : 'main';
  if (!id) return clean;
  const avec = (tous) => {
    const next = { ...objet(tous) };
    if (clean === 'main') delete next[id]; else next[id] = clean;
    return next;
  };
  helpTypesCache = avec(helpTypesCache);
  reglagesChanges += 1;
  // Lot AL (A10-03) : seul ce jeu est changé dans la base, les aides des autres jeux ne sont jamais réécrites.
  if (persist) db.updateSetting('helpTypes', avec).catch(() => { noter('caught_aide_jeu_non_enregistree'); refuse?.(); });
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
// Lit les réglages des jeux au démarrage. Lot AL (A10-27) : relus aussi après une restauration (loadContext d'aba.js).
// Une lecture ratée garde les valeurs déjà connues ; un réglage changé pendant la lecture la fait recommencer.
let reglagesChanges = 0;
export async function refreshTrialSwitches() {
  try {
    const avant = reglagesChanges;
    const [aides, interrupteurs, bravoEgal, duree] = await db.getSettings(['helpTypes', 'lotSSwitches', 'equalPraise', 'sessionLength']);
    if (avant !== reglagesChanges) return refreshTrialSwitches();
    helpTypesCache = { ...objet(aides) };
    trialSwitchesCache = { ...objet(interrupteurs) };
    equalPraiseCache = bravoEgal === true;
    longueurDuReglage = longueurValide(duree);
  } catch (e) {
    noter('caught_reglages_lot_s_illisibles');
  }
  return { switches: trialSwitchesCache, equalPraise: equalPraiseCache };
}
refreshTrialSwitches();
export function trialSwitchesFor(goalId) {
  const row = trialSwitchesCache[String(goalId || '')] || {};
  const out = DEFAULT_SWITCHES();
  Object.keys(out).forEach((k) => { if (typeof row[k] === 'boolean') out[k] = row[k]; });
  return out;
}
export function equalPraiseFor() {
  return equalPraiseCache === true;
}
// Lot AL (A16-20) : un réglage refusé par le téléphone vaut jusqu'à la fermeture. Il est noté, puis l'erreur remonte : l'écran le dit.
async function garderReglageJeu(ecrire, code, nom, valeur) {
  try { await ecrire(); } catch (error) { noter(code); throw error; }
  try {
    const { recordSwitch } = await import('./goal-charts.js');
    await recordSwitch(db, nom, valeur, dayKey());
  } catch { noter('caught_journal_changements_non_enregistre'); }
}
export async function setEqualPraise(on, { persist = true } = {}) {
  const clean = on === true;
  equalPraiseCache = clean;
  reglagesChanges += 1;
  if (persist) await garderReglageJeu(() => db.setSetting('equalPraise', clean), 'caught_bravo_egal_non_enregistre', 'bravo-egal', clean);
  return clean;
}
export async function setTrialSwitchFor(goalId, key, value, { persist = true } = {}) {
  const id = String(goalId || '');
  if (!Object.prototype.hasOwnProperty.call(TRIAL_SWITCHES, key) || !id) return false;
  const clean = value === true;
  const avec = (tous) => ({ ...objet(tous), [id]: { ...objet(objet(tous)[id]), [key]: clean } });
  trialSwitchesCache = avec(trialSwitchesCache);
  reglagesChanges += 1;
  // Lot AL (A10-03) : les interrupteurs des autres jeux restent.
  if (persist) await garderReglageJeu(() => db.updateSetting('lotSSwitches', avec), 'caught_interrupteur_lot_s_non_enregistre', `${TRIAL_SWITCHES[key]}:${id}`, clean);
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

// 11.07 (réponse 37) : le groupe des 12 images part de ce que l'enfant a déjà fait. Une seule fois par jeu, la mémoire des images est
// complétée avec les essais enregistrés d'images qu'elle ne connaît pas (deuxième téléphone, essais d'avant cette mémoire). Une image déjà
// en mémoire n'est jamais recalculée, et aucun essai n'est changé.
async function completerMemoire(id, raw) {
  if (raw && Array.isArray(raw.actives)) return raw;
  try {
    const state = normalizeTrialState(raw);
    const parImage = new Map();
    (await db.getTrialsOf(id)).filter((t) => t && t.day && ['plus', 'prompt', 'minus'].includes(t.result) && resteEnMemoire(t) && !notesAvantLecture.get(id)?.has(t.ts))
      .sort((a, b) => (a.ts || 0) - (b.ts || 0)).forEach((t) => {
        const image = trialTargetId(t);
        if (!image || state.targets[image]) return;
        const siens = parImage.get(image) || [];
        parImage.delete(image); // la dernière vue finit en dernier
        parImage.set(image, [...siens, t]);
      });
    const place = MAX_TARGETS - state.targetOrder.length;
    if (!parImage.size || place <= 0) return raw;
    [...parImage].slice(-place).forEach(([image, siens]) => {
      state.targets[image] = siens.reduce((acc, t) => applyTrial(acc, {
        targetId: image, result: t.result, day: t.day, kind: t.meta?.kind || 'target', stage: t.meta?.stage, form: t.meta?.form || null, hardDay: t.meta?.hardDay === true,
      }).state, defaultTrialState()).targets[image];
      state.targetOrder.push(image);
    });
    return state;
  } catch { noter('caught_memoire_images_non_completee'); return raw; }
}

// Lit une fois l'état d'un jeu dans le téléphone. Une lecture ratée n'est pas prise pour « rien appris » : le jeu
// reste « pas lu », rien n'est écrit, et la lecture est retentée à l'essai suivant.
export function loadTrialState(goalId) {
  const id = String(goalId || 'default');
  if (loaded.has(id)) return Promise.resolve(states.get(id));
  if (loading.has(id)) return loading.get(id);
  const lecture = db.getSetting(KEY(id)).then((raw) => completerMemoire(id, raw)).then((raw) => {
    loading.delete(id);
    loaded.add(id);
    const aRejouer = avantLecture.get(id) || [];
    avantLecture.delete(id); notesAvantLecture.delete(id);
    if (raw) states.set(id, aRejouer.reduce((state, change) => change(state), normalizeTrialState(raw)));
    else if (!states.has(id)) states.set(id, defaultTrialState());
    if (aRejouer.length) persistState(id);
    return states.get(id);
  }).catch(() => {
    loading.delete(id);
    noter('caught_etat_essais_illisible');
    return states.get(id) || defaultTrialState();
  });
  loading.set(id, lecture);
  return lecture;
}

function persistState(id) {
  if (!loaded.has(id)) { loadTrialState(id); return; }
  db.setSetting(KEY(id), states.get(id)).catch(() => noter('caught_etat_essais_non_enregistre'));
}

// Change l'état en mémoire. `change(état)` rend le nouvel état ; avant la fin de la lecture, il sera rejoué sur l'état lu.
function changeState(id, change, rejouer = change) {
  const next = change(getTrialState(id));
  states.set(id, next);
  if (!loaded.has(id)) avantLecture.set(id, [...(avantLecture.get(id) || []), rejouer].slice(-200));
  return next;
}

// Remplace TOUT l'état d'un jeu (essais automatiques et contrôles). Dans l'application, passer par changeState.
export function setTrialState(goalId, state) {
  const id = String(goalId || 'default');
  const clean = normalizeTrialState(state);
  changeState(id, () => clean);
  persistState(id);
  return clean;
}

// Lot AL (A10-21) : l'adulte a suivi le conseil « Revoir l'étape » : il disparaît, et la suite des contrôles ratés repart de zéro.
export function clearStageReviewSuggestion(goalId) {
  const id = String(goalId || 'default');
  changeState(id, (state) => ({ ...state, probeFailStreak: 0, stageReviewSuggestion: null }));
  persistState(id);
}

// Lot AL (A10-12) : un essai a été corrigé, ou annulé (`removed`) : la mémoire de son image est refaite.
// `previous` : la note avant la correction. `listes` : ce que la mémoire de l'image pouvait contenir : sans les notes prises hors de l'écran, avec toutes,
// ou avec celles d'avant la mise à jour seulement (sa date n'est écrite nulle part : chaque date possible est essayée).
export async function rebuildTarget(goalId, trial, { removed = false, previous = null } = {}) {
  const id = String(goalId || 'default');
  try {
    const tous = await db.getTrialsOf(id);
    const trials = tous.filter(resteEnMemoire);
    await loadTrialState(id);
    if (!loaded.has(id)) return;
    // Une note qui n'est jamais entrée dans la mémoire (« Nomme », un mot pas encore dit) n'y change rien, annulée ou corrigée. Une ancienne y était
    // entrée (avant le 01/01/2027) : elle en sort.
    const note = removed ? trial : previous || trial;
    changeState(id, (state) => {
      const entree = resteEnMemoire(note) || state.recentOutcomes.some((o) => o && o.ts === note.ts);
      if (!entree && (removed || !resteEnMemoire(trial))) return state;
      const siens = tous.filter((t) => trialTargetId(t) === trialTargetId(trial));
      const dates = [...new Set(siens.filter((t) => !resteEnMemoire(t)).map((t) => t.ts || 0))].sort((a, b) => b - a);
      const listes = [0, ...dates].map((jusque) => siens.filter((t) => resteEnMemoire(t) || (t.ts || 0) <= jusque));
      const avantLeGeste = (liste) => [...liste.filter((t) => t.id !== trial.id), ...(entree ? [note] : [])];
      return replayTarget(state, trial, trials, { removed, listes: listes.map((liste) => [avantLeGeste(liste), liste]) });
    });
    persistState(id);
  } catch {
    noter('caught_correction_memoire_image');
  }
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
  if (cIdx >= 0 && list.length > 1) {
    if (assessment) {
      // Lot AL (A10-02, A11-02) : en évaluation (atelier Orthophonie), la bonne image était toujours la première.
      // Hasard simple, qui ne touche pas à la mémoire des places du jeu.
      pos = Math.floor(Math.random() * list.length);
    } else {
      pos = balancedPosition(getTrialState(id), list.length, { rand: pendingRands.get(id) || Math.random });
      pendingRands.delete(id);
      changeState(id, (state) => notePosition(state, list.length, pos));
    }
    ordered = list.filter((_, i) => i !== cIdx);
    ordered.splice(pos, 0, correct);
  }
  boards.set(id, {
    targetId: resolvedTargetId, pos, n: list.length, stage, kind: resolvedKind, assessment,
    helpMode: helpTypeFor(id), // l'aide choisie par l'adulte ; helpType : l'aide vraiment donnée à cet essai
    helpType: null, shownAt: now(), firstTapAt: null, answeredAt: null, wrongTaps: 0, helped: false, helpDelayMs: 0,
  });
  return ordered;
}

export function markBoardShown(goalId) {
  const b = boards.get(String(goalId || 'default'));
  if (!b) return;
  b.shownAt = now();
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
  if (b.firstTapAt === null) b.firstTapAt = now();
  b.wrongTaps += 1;
  if (b.helpMode !== 'sans-erreur') return null;
  const niveau = (state) => (b.targetId && state.targets[b.targetId] ? state.targets[b.targetId].errorless || 0 : 0);
  const prev = niveau(getTrialState(id));
  // Lot AL (A10-10) : un seul cran de moins par essai, même si l'enfant touche plusieurs pièges.
  if (b.targetId && b.wrongTaps === 1) changeState(id, (state) => adjustErrorless(state, b.targetId, -1));
  return { targetId: b.targetId, level: niveau(getTrialState(id)), protected: prev < 2 };
}

// Appelée quand la bonne image est touchée. Aide « sans-erreur » : une réussite fait monter l'affichage
// (35 % → 65 % → 100 %), une hésitation de plus de 6 s le fait redescendre doucement (LR-08).
// Lot AL (A10-10) : après une erreur, la baisse faite par boardWrongTap est gardée (avant, la bonne image
// touchée ensuite l'annulait). Rend le cran, ou null hors aide « sans erreur ».
const HESITATION_MS = 6000;
export function boardCorrect(goalId) {
  const id = String(goalId || 'default');
  const b = boards.get(id);
  if (!b) return null;
  if (b.firstTapAt === null) b.firstTapAt = now();
  b.answeredAt = now();
  if (b.helpMode !== 'sans-erreur') return null;
  if (!b.targetId) return 0;
  if (!b.wrongTaps) {
    const hesitated = b.firstTapAt - b.shownAt > HESITATION_MS + attenteAcces(b.n);
    changeState(id, (state) => adjustErrorless(state, b.targetId, hesitated ? -1 : +1));
  }
  persistState(id);
  const t = getTrialState(id).targets[b.targetId];
  return t ? t.errorless : 0;
}

export function boardErrorlessOpacity(goalId, targetId) {
  const key = cleanTargetId(targetId);
  if (!key) return errorlessOpacity(0);
  const t = getTrialState(goalId).targets[key];
  return errorlessOpacity(t ? t.errorless : 0);
}

// Délai d'aide du plateau, en millisecondes (null = pas d'aide) : voir helpDelayFor. baseMs vient des règles Lot A/Q.
// Lot AL (A10-06) : pour un enfant aux contacteurs ou au regard, l'aide attend en plus un tour complet de
// défilement (ou le temps de fixer une image) : sinon elle arrivait avant lui et ses réussites étaient « avec aide ».
export function boardHelpDelay(goalId, { baseMs = 0, stage = 1 } = {}) {
  const id = String(goalId || 'default');
  const b = boards.get(id);
  const targetId = b ? b.targetId : null;
  const baseSec = baseMs > 0 ? baseMs / 1000 : null;
  // Lot S : le genre d'essai (transfert, sonde, révision) et l'interrupteur « Aide qui s'efface »
  // sont transmis au moteur. Par défaut l'aide s'efface normalement.
  const kind = b ? b.kind : (pendingKinds.get(id) || 'target');
  const engineDelay = helpDelayFor(getTrialState(id), targetId, { baseSec, stage, kind, fadeHelp: trialSwitchesFor(id).fadeHelp !== false });
  const delay = engineDelay === null ? null : engineDelay + attenteAcces(b ? b.n : 0);
  if (b) b.helpDelayMs = delay === null ? -1 : delay;
  return delay;
}

// `how` : l'aide donnée ('main', 'moins-images', 'sans-erreur', 'demo'). « Sans erreur » concerne tout l'essai :
// une démonstration ou une main montrée ensuite ne la remplace pas (A11-09).
export function markBoardHelped(goalId, how = null) {
  const b = boards.get(String(goalId || 'default'));
  if (!b) return;
  b.helped = true;
  if (how && b.helpType !== 'sans-erreur') b.helpType = how;
}

// Mesures du plateau. Lot AL (A10-23) : le temps va jusqu'au PREMIER toucher compté, et le type d'aide est vide
// quand l'enfant a répondu sans aide (L R-01).
export function finishBoard(goalId, { choice = null } = {}) {
  const b = boards.get(String(goalId || 'default'));
  if (!b) return null;
  const latencyMs = Math.max(0, Math.round((b.firstTapAt ?? now()) - b.shownAt));
  return {
    targetId: choice ? targetKeyOf(choice, b.targetId) : b.targetId,
    pos: b.pos, n: b.n, latencyMs, wrongTaps: b.wrongTaps,
    helpType: b.helped ? (b.helpType || b.helpMode) : null, helpDelayMs: b.helpDelayMs, stage: b.stage, kind: b.kind,
    continued: latencyMs > 12000, // contacteurs / regard : latence non fiable
  };
}

// Mesures du plateau pour l'essai qui vient d'être enregistré. Lot AL (A16-04, A10-08) : seulement si l'enfant vient de
// répondre sur ce plateau, et une seule fois. Avant, une note de l'adulte (« Nomme », mot dit…) reprenait la cible, la
// place et le genre du dernier plateau d'images, même vu dix minutes plus tôt.
const PLATEAU_FRAIS_MS = 1500; // le jeu enregistre dans la même action que le toucher ; l'adulte, bien après
export function consumeBoardMeta(goalId) {
  const id = String(goalId || 'default');
  const b = boards.get(id);
  if (!b || b.answeredAt === null) return null;
  const out = now() - b.answeredAt <= PLATEAU_FRAIS_MS ? finishBoard(id) : null;
  boards.delete(id);
  return out;
}

// Genre du plateau en cours (target, transfer, warmup, review, sonde) pour widgets.js.
export function boardKind(goalId) {
  const b = boards.get(String(goalId || 'default'));
  return b && b.kind ? b.kind : 'target';
}

// Étoile cumulée du plateau (L S-02, L S-04, deadlock §5, Lot S-bis défaut 3) : une réussite
// seule (firstTry) de type 'target', 'transfer' ou 'generalisation' donne l'étoile cumulée. Le transfert reste
// exclu des portes de niveau et d'étape et de la descente ; l'échauffement, la révision et
// les sondes ne donnent jamais d'étoile. Lot AL (A10-25) : la généralisation montrait la fête sans donner l'étoile.
export function boardAwardsStar(goalId, firstTry) {
  if (!firstTry) return false;
  return ['target', 'transfer', 'generalisation'].includes(boardKind(goalId));
}

// Contrat Lot S (L S-06) : pont pour les générateurs. Choisit la cible du prochain essai
// dans un pool d'ids, lit et écrit trialState:<goalId>, appelle planNextTrial, puis transmet
// kind et le hasard graine au plateau (prepareBoardChoices).
export function pickTarget(goalId, pool, rand = Math.random) {
  const id = String(goalId || 'default');
  const settings = { ...trialSwitchesFor(id), equalPraise: equalPraiseFor() };
  let res = null;
  changeState(id, (state) => {
    res = planNextTrial(state, pool, { rand, day: dayKey(), settings });
    return res.state || state;
  }, (state) => (res && res.targetId ? { ...state, recentTargets: [...state.recentTargets, String(res.targetId)].slice(-12) } : state)); // déjà montrée : on ne retire pas une autre image
  persistState(id);
  const targetId = res && res.targetId !== undefined ? res.targetId : null;
  const kind = (res && res.kind) || 'target';
  if (targetId !== null) {
    pendingKinds.set(id, kind);
    if (typeof rand === 'function') {
      pendingRands.set(id, rand);
      trialRands.set(id, rand);
    }
  }
  return { targetId, kind };
}

// 11.07 (réponse 37) : les jeux notés par l'adulte sans l'ordre du moteur prennent eux aussi leurs images dans un petit groupe.
// viserDansGroupe : l'image suivante. tourDuGroupe : une série entière (les images du groupe, et quelques révisions dues en plus).
export function viserDansGroupe(goalId, pool, rand = Math.random, options = {}) {
  const id = String(goalId || 'default');
  let image = null;
  changeState(id, (state) => {
    const groupe = groupeActif(state, pool, { rand, ...options });
    image = tirerDansGroupe(groupe.ids, state.recentTargets, rand);
    return { ...state, actives: groupe.actives, recentTargets: [...state.recentTargets, image].slice(-12) };
  }, (state) => ({ ...state, recentTargets: [...state.recentTargets, image].slice(-12) }));
  persistState(id);
  return image;
}
export function tourDuGroupe(goalId, pool, { taille = TAILLE_GROUPE, rand = Math.random, revisions = 0 } = {}) {
  const id = String(goalId || 'default');
  let groupe = null;
  const etat = changeState(id, (state) => {
    groupe = groupeActif(state, pool, { taille, rand });
    return { ...state, actives: groupe.actives };
  }, (state) => state);
  persistState(id);
  const dues = trialSwitchesFor(id).reviews === false || groupe.entier ? [] : revisionsDues(etat, pool, dayKey(), revisions).filter((x) => !groupe.ids.includes(x));
  const images = groupe.entier ? auHasard(groupe.ids, taille, rand) : groupe.ids;
  return [...dues.map((image) => ({ id: image, kind: 'review' })), ...images.map((image) => ({ id: image, kind: 'target' }))];
}

// Lot AL (A10-09) : image ratée qui doit revenir à cet essai (ou null). Pour un jeu dont la liste d'images change à
// chaque question (B.10, C.2) : choisir une question où cette image existe, sinon elle ne revient jamais.
export function pendingTransferTarget(goalId) {
  const id = String(goalId || 'default');
  const attente = getTrialState(id).pendingTransfer;
  return attente && attente.dueIn <= 1 && trialSwitchesFor(id).errorBlock !== false ? attente.targetId : null;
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

// Séance du jour, rang de l'essai dans cette séance, et premier essai du jour pour cette cible (LR-01, LR-21).
// Lot AL (A10-23) : `session` était en fait le rang de l'essai (1, 2, 3…). La séance ne change qu'avec « Encore ».
export function sessionMeta(goalId, day, targetId = null) {
  const state = getTrialState(goalId);
  const jour = state.session && state.session.day === day ? state.session : { n: 0 };
  const key = cleanTargetId(targetId);
  const t = key ? state.targets[key] : null;
  return {
    session: Math.max(1, Math.round(Number(jour.num) || 1)),
    rank: jour.n + 1,
    firstOfDay: key ? !t || t.lastSeenDay !== day : jour.n === 0,
  };
}

// Lot AL (A13-18) : cocher « Ma journée », remplacer une étape ou bien attendre n'est pas jouer. Ces essais restent dans le suivi, mais ne
// montent aucun niveau (levels.js) et n'entrent ni dans la séance ni dans la mémoire des images du jeu qui porte le même objectif.
export const HORS_JEU = new Set(['planning', 'replace-step', 'waiting-board']);
// 01/01/2027 (n° 61) : pareil pour « Nomme » et « En vrai » (essais-comptes.js). Une seule question, posée partout où un essai entre dans le jeu.
export const estDuJeu = (trial) => !HORS_JEU.has(trial?.meta?.source) && toucheLeJeu(trial);
// La mémoire des images : en plus, un mot pas encore dit, ou un soin pas encore fait seul, ne fait oublier aucune image apprise à l'écran (H.2, H.3, soins).
const resteEnMemoire = (trial) => estDuJeu(trial) && !(horsEcran(trial) && trial.result !== 'plus');

// Enregistre l'essai dans l'état de la cible et calcule la célébration (LR-09, R-11).
export function observeRecordedTrial(trial) {
  if (!trial || !trial.goalId) return null;
  const meta = trial.meta && typeof trial.meta === 'object' ? trial.meta : {};
  if (!resteEnMemoire(trial)) return null;
  const id = String(trial.goalId);
  const targetId = cleanTargetId(meta.target) || cleanTargetId(trial.item);
  const day = trial.day || dayKey();
  const kind = meta.kind || 'target';
  const stage = Number(meta.stage) || 1;
  const hadError = meta.erred === true || meta.status === 'apres_erreur' || meta.afterError === true || meta.hadError === true;
  // L S-02 : erreur suivie de la bonne image dans un jeu → un seul transfert de la même cible
  // dans 1 à 3 essais, si l'interrupteur « après erreur » du jeu est actif et hors types exclus.
  const afterErrorInGame = trial.result === 'minus' && (meta.erred === true || meta.status === 'apres_erreur'
    || meta.afterError === true || meta.auto === true || meta.hadError === true);
  const transferExcluded = kind === 'transfer' || kind === 'review' || kind === 'probe-maintien' || kind === 'probe-generalisation';
  const transfert = afterErrorInGame && targetId && !transferExcluded && trialSwitchesFor(id).errorBlock !== false;
  const rand = trialRands.get(id);
  const equalPraise = equalPraiseFor() || trialSwitchesFor(id).soloPraise === false;
  let celebration = null;
  if (!loaded.has(id) && trial.ts) notesAvantLecture.set(id, (notesAvantLecture.get(id) || new Set()).add(trial.ts));
  changeState(id, (state) => {
    const res = applyTrial(state, {
      targetId, result: trial.result, day, kind, stage, hadError, equalPraise,
      hardDay: meta.hardDay === true, form: meta.form || null, ts: trial.ts || null,
    });
    celebration = res.celebration;
    return transfert ? scheduleTransfer(res.state, targetId, rand ? { rand } : undefined) : res.state;
  });
  persistState(id);
  return celebration;
}

// Bouton « Encore » : une nouvelle séance commence le même jour.
export function restartSession(goalId) {
  const id = String(goalId || 'default');
  const day = dayKey();
  const next = changeState(id, (state) => {
    const num = state.session && state.session.day === day ? Math.max(1, Math.round(Number(state.session.num) || 1)) : 0;
    return { ...state, session: { day, n: 0, warmup: 0, probeDay: null, planned: 0, lastReviewPlanned: null, num: num + 1 } };
  });
  persistState(id);
  return next;
}

export function currentSessionCount(goalId) {
  const st = getTrialState(goalId);
  return st.session && st.session.day === dayKey() ? st.session.n : 0;
}

export function resetChoiceTrialCache() {
  loading.clear(); avantLecture.clear(); notesAvantLecture.clear();
  states.clear(); loaded.clear(); boards.clear(); lastTap.clear(); pendingKinds.clear(); pendingRands.clear(); trialRands.clear();
}
