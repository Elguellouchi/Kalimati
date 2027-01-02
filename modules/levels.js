// levels.js — Progression à 1 000 niveaux, un parcours par objectif du PEI.
// v10.86 (Lot P) : la logique pure vit dans level-engine.js (paliers, montée rapide, filet de sécurité).
// Dépendances : db.js, util.js, aba.js, speech.js, media.js, level-engine.js, trial-engine.js, choice-trial.js, essais-comptes.js,
//   section-i18n.js, ex-i18n.js, ecran-arabe.js, error-log.js.
// API exportée : loadLevels, jeuPret, levelOf, onLevelChange, setLevel, seeded, nextTrialRandom, rShuffle,
//   rPick, rSample, rInt, levelHeader, isFastClimbEnabled,
//   MAX_LEVEL, TRIALS_PER_LEVEL, STAGES, STAGE_STARTS, clampLevel, stageOf, levelParams,
//   previousStageStart, nextStageStart, LEVEL_FOLLOW_ONLINE_IDS, LEVEL_FOLLOW_NEXT_IDS, LEVEL_FOLLOW_ALWAYS_IDS, followsLevel,
//   defaultLevelState, normalizeLevelState, applyLevelTrial, jumpLevelState.
// État partagé : niveaux de tous les jeux (réglage « levels »), derniers essais par jeu, numéro d'essai du tirage.
// Champs ajoutés par le Lot AL dans l'état d'un jeu :
//   depuisChangement : essais comptés depuis le dernier changement de niveau (délai de 10 essais, L R-17) ;
//   debutJour { day, at, state, regle } : le niveau avant le premier essai du jour, pour refaire le calcul après une correction ; regle dit avec quelle
//     règle il a été posé (REGLE : les notes de « Nomme » et « En vrai » sont à part, 01/01/2027).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (réglages ou essais illisibles, niveau non enregistré).
// Tests : tools/test-lot-p, q, r, s (moteur pur), tools/test-lot-al-a10.mjs, tools/test-note-de-l-adulte.mjs (n° 61) et e2e.
import * as db from '../db.js';
import { h, btn, dayKey } from './util.js';
import { onTrial, onTrialCorrection, onTrialRemoved, profile } from './aba.js';
import { speak } from '../speech.js';
import { ditEnArabe } from './ecran-arabe.js';
import { getActiveLang, tx } from './section-i18n.js';
import { exPraise } from './ex-i18n.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { playClap } from '../media.js';
import {
  MAX_LEVEL, TRIALS_PER_LEVEL, STAGES, STAGE_STARTS, levelParams,
  previousStageStart, nextStageStart, followsLevel, LEVEL_STEPS_IDS, normalizeLevelState, applyLevelTrial, jumpLevelState, stageOf,
} from './level-engine.js';
import { compteAuBut, faitMonter, peutFaireRetomber, toucheLeJeu } from './essais-comptes.js';
import { levelGate, stageGate, stepDown, countDistinctTargets, stageReviewSuggestion } from './trial-engine.js';
import { getTrialState, trialSwitchesFor, loadTrialState, rebuildTarget, clearStageReviewSuggestion, estDuJeu } from './choice-trial.js';

export {
  MAX_LEVEL, TRIALS_PER_LEVEL, STAGES, STAGE_STARTS, clampLevel, stageOf, levelParams,
  previousStageStart, nextStageStart, LEVEL_FOLLOW_ONLINE_IDS, LEVEL_FOLLOW_NEXT_IDS, LEVEL_FOLLOW_ALWAYS_IDS, followsLevel,
  defaultLevelState, normalizeLevelState, applyLevelTrial, jumpLevelState,
} from './level-engine.js';

let levels = {};
let levelsRead = false; // vrai seulement quand le réglage « levels » a vraiment été lu
let lecture = null;
const enAttente = []; // essais faits avant la lecture des niveaux
const poses = {}; // niveaux choisis par l'adulte avant la lecture des niveaux
const attempts = new Map(); // numéro du prochain tirage par jeu (voir nextTrialRandom)
const listeners = new Set();
const recentByGoal = new Map(); // 60 derniers essais comptés par jeu (L R-15, R-16, R-20)
const essaisVus = new Map(); // compteur d'essais par jeu : un essai arrivé pendant un recalcul le relance
const aPart = new Map(); // notes de « Nomme » et « En vrai » par jeu : hors du jeu, mais elles font avancer le tirage (voir nextTrialRandom)
const noterAPart = (trial) => { if (trial?.goalId && !toucheLeJeu(trial)) aPart.set(trial.goalId, (aPart.get(trial.goalId) || 0) + 1); };
const noter = (code) => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/levels.js', sev: 'warn' });
// Lot S (L S-08) : échauffement, transfert, révision et sonde ne comptent jamais pour les étoiles,
// les portes de niveau/palier ni la descente. Ils restent enregistrés dans la base.
// 11.07 (réponse 50) : la même règle que les objectifs et les courbes (essais-comptes.js).
// 31/12/2026 : les jeux du repas, les toilettes et F.3 n'ont pas de niveau (faitMonter). Le niveau déjà atteint reste rangé, il ne bouge plus.
// 01/01/2027 (n° 61) : ni « Ma journée », ni les notes de « Nomme » et « En vrai » (estDuJeu, choice-trial.js). 02/01/2027 : ni un vrai passage aux toilettes (X.2).
const countsForLevel = (trial) => compteAuBut(trial) && faitMonter(trial?.goalId) && estDuJeu(trial);
const gatesEnabledFor = (goalId) => {
  try { return trialSwitchesFor(goalId).gates !== false; } catch (e) {
    noter('caught_portes_reussite_illisibles');
    return true;
  }
};
const REGLE = 62; // debutJour.regle ; 61 : « Nomme » et « En vrai » (C.3) à part ; 62 (partie 2) : « En vrai » des toilettes (X.2) aussi
// Suggestion adulte « À essayer en vrai… » après un passage d'étape réussi (jamais en mode enfant).
const realWorldByGoal = new Map();

const estNote = (trial) => trial.result === 'plus' || trial.result === 'prompt' || trial.result === 'minus';
const parHeure = (a, b) => (a.ts || 0) - (b.ts || 0);

// Lit les niveaux et les derniers essais. Si la lecture des niveaux échoue, l'erreur remonte (app.js passe en mode
// secours) et les niveaux restent « pas lus » : rien n'est écrit par-dessus ceux du téléphone (Lot AL, A10-03).
export async function loadLevels() {
  const saved = await db.getSetting('levels');
  levels = { ...(saved && typeof saved === 'object' ? saved : {}), ...poses };
  Object.keys(poses).forEach((goalId) => { delete poses[goalId]; });
  try {
    const last = new Map();
    const tous = (await db.getAllTrials()) || [];
    aPart.clear();
    tous.forEach(noterAPart);
    tous.filter((t) => t && t.goalId && estNote(t) && countsForLevel(t)).sort(parHeure).forEach((t) => {
      if (!last.has(t.goalId)) last.set(t.goalId, []);
      last.get(t.goalId).push(t);
    });
    last.forEach((list, goalId) => recentByGoal.set(goalId, list.slice(-60)));
  } catch (e) { noter('caught_essais_recents_illisibles'); }
  levelsRead = true;
  enAttente.splice(0).forEach((trial) => applyOne(trial.goalId, trial));
}

function relireNiveaux() {
  if (!lecture) lecture = loadLevels().catch(() => noter('caught_niveaux_illisibles')).finally(() => { lecture = null; });
  return lecture;
}

// Lot AL (A10-01) : avant de montrer un jeu, le niveau et la mémoire des images sont lus. Jamais plus de `ms`
// d'attente : si la mémoire du téléphone dort, le jeu s'ouvre quand même (rien ne sera écrit avant la lecture).
export function jeuPret(goalId, ms = 1500) {
  let minuteur = 0;
  const limite = new Promise((resolve) => { minuteur = setTimeout(resolve, ms); });
  const lus = Promise.all([levelsRead ? null : relireNiveaux(), loadTrialState(goalId)]);
  return Promise.race([lus, limite]).then(() => clearTimeout(minuteur));
}

// Lot AL (A10-03) : seul le niveau de CE jeu est écrit, dans la même transaction que la lecture. Une lecture ratée au
// démarrage ne peut plus effacer les niveaux des autres jeux.
function enregistrer(goalId) {
  const etat = JSON.parse(JSON.stringify(levels[goalId]));
  return db.updateSetting('levels', (tous) => ({ ...(tous && typeof tous === 'object' ? tous : {}), [goalId]: etat }))
    .catch(() => noter('caught_niveau_non_enregistre'));
}

export function levelOf(goalId) {
  return normalizeLevelState(levels[goalId]);
}

export function onLevelChange(listener) { listeners.add(listener); return () => listeners.delete(listener); }
const notify = (goalId, reason) => listeners.forEach((fn) => fn(goalId, levelOf(goalId), reason));

// Copie d'un état de niveau sans son point de départ du jour (pour ne pas l'emboîter dans lui-même).
const sansDepart = (state) => { const copie = JSON.parse(JSON.stringify(state)); delete copie.debutJour; return copie; };

// Saut de l'adulte : le jour repart de ce niveau (une correction ne rejoue que les essais faits après).
export function setLevel(goalId, level) {
  const state = { ...sansDepart(jumpLevelState(levelOf(goalId), level)), depuisChangement: 0 };
  levels = { ...levels, [goalId]: { ...state, debutJour: { day: dayKey(), at: Date.now(), state, regle: REGLE } } };
  if (!levelsRead) poses[goalId] = levels[goalId];
  realWorldByGoal.delete(goalId);
  attempts.delete(goalId);
  enregistrer(goalId);
  notify(goalId, 'jump');
}

// Réglage « Montée rapide » : actif par défaut. Le dashboard enregistre ensuite le profil.
export function isFastClimbEnabled() {
  return profile.fastClimb !== false;
}

// Douce célébration, sans flash ni bruit fort.
// Lot AL (A10-26) : le texte et la voix étaient en français dans toutes les langues. En français, darija et arabe, rien
// ne change (ecran-arabe.js traduit la bulle, la phrase est enregistrée). Ailleurs : « Niveau N » et « Bravo ! » déjà traduits.
function celebrate(fromLevel, nextLevel) {
  const lang = getActiveLang();
  const arabe = ditEnArabe(lang);
  const texte = lang === 'fr' || arabe ? `🌟 Niveau ${fromLevel} terminé ! Passage au niveau ${nextLevel}`
    : `🌟 ${tx('levelBadge', lang, { n: fromLevel })} ✅ ➜ ${tx('levelBadge', lang, { n: nextLevel })}`;
  const toast = h('div', { class: 'level-toast', role: 'status' }, texte);
  document.body.append(toast);
  playClap();
  // Lot AF : en darija et en arabe, phrase sans numéro, donc enregistrée une fois pour les mille niveaux.
  if (arabe) speak('أحسنت! انتهى المستوى.');
  else if (lang === 'fr') speak(`Bravo ! Niveau ${fromLevel} terminé.`);
  else speak(exPraise('Bravo !', lang), { lang });
  setTimeout(() => toast.classList.add('out'), 2600);
  setTimeout(() => toast.remove(), 3400);
}

// Chaque essai (autonome, avec aide ou non réussi) passe par le moteur pur.
// Lot R : porte de niveau (80 % sur 10 essais), porte de palier (90 % sur 2 jours), retour en arrière doux (LR-20).
function remember(goalId, trial) {
  const list = [...(recentByGoal.get(goalId) || []).filter((t) => t.id !== trial.id), trial].sort(parHeure).slice(-60);
  recentByGoal.set(goalId, list);
  return list;
}

// Calcul d'UN essai : `current` est le niveau avant l'essai, `list` les essais comptés jusqu'à lui (compris).
// Ne touche ni à la mémoire du module, ni à la base : sert aux essais faits en direct et au recalcul après correction.
function avancer(goalId, current, trial, list) {
  const gatesOn = gatesEnabledFor(goalId);
  const gate = levelGate(list);
  const { result, meta } = trial;
  // 01/01/2027 (n° 61) : « pas encore » noté hors de l'écran (soins, « Bonjour »…). La suite de réussites s'arrête, comme avant, et les portes (80 % sur dix
  // essais, 90 % pour changer d'étape) le comptent, comme avant ; mais il n'entre ni dans le filet de sécurité, ni dans le retour en arrière : le jeu de l'écran ne redescend pas à cause de lui.
  if (result !== 'plus' && !peutFaireRetomber(trial)) return { state: { ...current, cleanRun: 0 }, event: 'trial', from: undefined, next: undefined };
  const outcome = applyLevelTrial(current, result, { fastClimb: isFastClimbEnabled(), canFinishLevel: gatesOn ? gate.canFinishLevel : true, hardDay: Boolean(meta && meta.hardDay === true) });
  let { state, event, next } = outcome;
  const beforeStage = stageOf(current.currentLevel).index;
  // Porte de palier (LR-16) : on ne monte pas d'étape sans 90 % seul sur 2 jours différents.
  if (gatesOn && event === 'levelup') {
    const afterStage = stageOf(state.currentLevel).index;
    if (afterStage > beforeStage) {
      const byDay = {};
      list.forEach((t) => { if (t && t.day) (byDay[t.day] = byDay[t.day] || []).push(t); });
      // R-bis défaut 3 : cibles réelles vues sur 30 jours (meta.target), au moins 1.
      const targetsInGame = countDistinctTargets(list, { days: 30, day: trial.day || null });
      if (!stageGate(byDay, { targetsInGame }).canChangeStage) {
        const bout = stageOf(current.currentLevel).upTo;
        if (current.currentLevel < bout) {
          // 11.07 (réponse 36) : il manque un jour pour l'étape suivante : l'enfant avance jusqu'au dernier niveau de SON étape.
          // C'est une vraie montée : étoiles remises à zéro, et si c'est trop dur, le filet le ramène au niveau d'avant.
          state = { ...state, currentLevel: bout, maxUnlocked: Math.max(current.maxUnlocked, bout), fastStreak: 0 };
          next = bout;
        } else {
          // Déjà au bout de son étape : il y reste. Rien n'est « terminé » et rien n'est débloqué tant qu'il n'a pas monté.
          state = { ...current, starsInLevel: TRIALS_PER_LEVEL, cleanRun: 0, fastStreak: 0, safety: null, returnedTo: null };
          event = 'hold-stage';
        }
      }
    }
  }
  // Retour en arrière doux (LR-20), jamais un jour difficile. Lot S : coupé quand les portes sont désactivées.
  // Lot AL (A10-04) : vérifié après CHAQUE essai (avant, seulement après une réussite : 40 échecs de suite ne
  // changeaient rien), et le compteur des 10 essais est gardé avec le niveau (il repartait à zéro à chaque ouverture).
  let depuis = Math.max(0, Math.round(Number(current.depuisChangement) || 0));
  if (gatesOn && (event === 'trial' || event === 'star' || event === 'hold' || event === 'levelup')) {
    if (!(meta && meta.hardDay === true) && !(state.safety && state.safety.active)) {
      depuis += 1;
      const down = stepDown(list.filter((t) => t.result === 'plus' || peutFaireRetomber(t)), {
        currentLevel: state.currentLevel,
        stageStart: stageOf(state.currentLevel).start,
        trialsSinceChange: depuis,
        afterImageWithdrawal: imageRetiree(list),
      });
      if (down.down) {
        state = { ...state, currentLevel: down.to, starsInLevel: 0, cleanRun: 0, fastStreak: 0, safety: null, returnedTo: down.to };
        event = 'stepdown';
      }
    }
  }
  if (event === 'levelup' || event === 'stepdown' || event === 'return') depuis = 0;
  return { state: { ...state, depuisChangement: depuis }, event, from: outcome.from, next };
}

// Vrai si le dernier essai montrait moins d'images que le précédent : l'enfant vient déjà d'avoir plus facile.
function imageRetiree(list) {
  const [avant, dernier] = list.slice(-2).map((t) => Number(t && t.meta && t.meta.boardSize) || 0);
  return Boolean(dernier && avant && dernier < avant);
}

// Passage d'étape réussi : on garde une suggestion pour la barre adulte, sans rien changer d'autre.
function noterEtape(goalId, avant, apres) {
  const [a, b] = [stageOf(avant).index, stageOf(apres).index];
  if (b > a) realWorldByGoal.set(goalId, { at: Date.now(), stage: b + 1 });
  else if (b < a) realWorldByGoal.delete(goalId);
}

function applyOne(goalId, trial) {
  // Lot S (L S-08) : échauffement, transfert, révision et sonde restent hors étoiles, portes et descente.
  if (!countsForLevel(trial)) return;
  if (!estNote(trial)) return;
  essaisVus.set(goalId, (essaisVus.get(goalId) || 0) + 1);
  const current = levelOf(goalId);
  const day = trial.day || dayKey();
  const debutJour = current.debutJour && current.debutJour.day === day ? current.debutJour
    : { day, at: trial.ts || Date.now(), state: sansDepart(current), regle: REGLE };
  const { state, event, from, next } = avancer(goalId, current, trial, remember(goalId, trial));
  levels = { ...levels, [goalId]: { ...state, debutJour } };
  // Lot AL (A10-05) : à la porte d'une étape (« hold-stage »), le tirage continue ; avant, la même question revenait en boucle.
  if (event === 'levelup' || event === 'return' || event === 'stepdown') attempts.delete(goalId);
  enregistrer(goalId);
  if (event === 'levelup') { noterEtape(goalId, from, state.currentLevel); celebrate(from, next); }
  notify(goalId, event);
}

onTrial((trial) => {
  if (!trial || !trial.goalId) return;
  noterAPart(trial);
  if (!countsForLevel(trial)) { notify(trial.goalId, 'suggestion'); return; } // L S-08 : hors étoiles, portes et descente.
  if (!levelsRead) { enAttente.push(trial); relireNiveaux(); return; }
  applyOne(trial.goalId, trial);
});

// Lot AL (A10-12, A16-02, A16-17) : essai corrigé ou annulé. Le niveau est recalculé en rejouant les essais du jour
// depuis le niveau du début du jour, avec les mêmes portes : le même calcul qu'en direct, juste même après une
// réouverture de l'application ou si l'essai corrigé n'est pas le dernier. Sans point de départ (essai plus ancien,
// ou fait avant cette version), le niveau n'est pas touché.
async function rejouer(goalId) {
  let vus;
  let tous;
  let trials;
  do {
    vus = essaisVus.get(goalId) || 0;
    tous = await db.getTrialsOf(goalId);
    trials = tous.filter((t) => t && estNote(t) && countsForLevel(t)).sort(parHeure);
  } while (vus !== (essaisVus.get(goalId) || 0));
  recentByGoal.set(goalId, trials.slice(-60));
  const avant = levelOf(goalId);
  const { debutJour } = avant;
  if (!levelsRead || !debutJour || !debutJour.state) return null;
  // Le jour de la mise à jour : ce matin, l'ancienne version a fait monter l'enfant aussi avec des notes qui ne comptent plus. Refaire le calcul sans elles
  // le ferait tomber : le niveau n'est pas touché. Le lendemain, tout est recalculé comme d'habitude.
  if (debutJour.regle !== REGLE && tous.some((t) => t && (t.ts || 0) >= debutJour.at && !toucheLeJeu(t))) return null;
  let state = normalizeLevelState(debutJour.state);
  trials.forEach((t, i) => {
    if ((t.ts || 0) >= debutJour.at) state = avancer(goalId, state, t, trials.slice(Math.max(0, i - 59), i + 1)).state;
  });
  levels = { ...levels, [goalId]: { ...state, debutJour } };
  noterEtape(goalId, avant.currentLevel, state.currentLevel);
  if (state.currentLevel !== avant.currentLevel) attempts.delete(goalId);
  enregistrer(goalId);
  return { avant: avant.currentLevel, apres: state.currentLevel };
}

async function essaiChange(trial, { removed = false, previous = null } = {}) {
  if (!trial || !trial.goalId) return;
  const { goalId } = trial;
  await rebuildTarget(goalId, trial, { removed, previous });
  if (!countsForLevel(trial)) { notify(goalId, 'suggestion'); return; } // L S-08 : hors étoiles, portes et descente.
  try {
    const res = await rejouer(goalId);
    const monte = Boolean(res && res.apres > res.avant);
    if (monte) celebrate(res.avant, res.apres);
    notify(goalId, monte ? 'levelup' : 'correction');
  } catch {
    noter('caught_correction_niveau');
  }
}
// Préciser seulement le type d'aide ne change ni le résultat, ni le niveau.
onTrialCorrection(({ trial, previous }) => { if (!previous || !trial || previous.result !== trial.result) essaiChange(trial, { previous }); });
onTrialRemoved((trial) => essaiChange(trial, { removed: true }));

// ---------- Hasard déterministe : (objectif, niveau, essai) donne toujours la même combinaison ----------
function hash(text) {
  let x = 2166136261;
  for (let i = 0; i < text.length; i += 1) { x ^= text.charCodeAt(i); x = Math.imul(x, 16777619); }
  return x >>> 0;
}

export function seeded(seedText) {
  let a = hash(seedText);
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Générateur de l'essai suivant : varie à chaque essai, sans répétition à l'intérieur d'un niveau.
// Lot AL (A10-20) : à l'ouverture de l'application et à chaque nouveau niveau, on repart du nombre d'essais déjà faits
// (gardé dans le téléphone) ; avant, chaque ouverture reposait les mêmes questions dans le même ordre.
// 01/01/2027 (n° 61) : les notes de « Nomme » n'entrent plus dans ce nombre ; elles s'y ajoutent ici, sinon les mêmes lettres reviendraient chaque jour.
export function nextTrialRandom(goalId) {
  const level = levelOf(goalId).currentLevel;
  const n = attempts.has(goalId) ? attempts.get(goalId) : (getTrialState(goalId).trialCount || 0) + (aPart.get(goalId) || 0);
  attempts.set(goalId, n + 1);
  return seeded(`${goalId}|${level}|${n}`);
}

export const rPick = (rand, items) => items[Math.floor(rand() * items.length)];
export function rShuffle(rand, items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
  return copy;
}
export const rSample = (rand, items, n) => rShuffle(rand, items).slice(0, n);
export const rInt = (rand, min, max) => min + Math.floor(rand() * (max - min + 1));

// ---------- Bandeau « 🌟 Niveau X / 1000 » en haut de chaque exercice ----------
export function levelHeader(goalId, onChange, options = {}) {
  const box = h('div', { class: 'level-bar' });
  let hydrated = false;
  let closed = false;
  const draw = () => {
    // L S-08 : relit l'état d'essais enregistré (suggestion de révision) une fois au premier rendu.
    if (!hydrated) {
      hydrated = true;
      loadTrialState(goalId).then(() => { if (!closed) draw(); });
    }
    const s = levelOf(goalId);
    const p = levelParams(s.currentLevel);
    const online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    const follows = followsLevel(goalId, online) || LEVEL_STEPS_IDS.includes(goalId);
    const jump = (n) => { setLevel(goalId, n); if (onChange) onChange(); };
    const children = [];
    children.push(h('div', { class: 'level-main' },
      h('strong', { class: 'level-badge' }, `🌟 Niveau ${s.currentLevel} / ${MAX_LEVEL}`),
      h('span', { class: `net ${online ? 'on' : 'off'}` }, online ? '🌐 Mode connecté enrichi' : '📴 Mode hors ligne'),
      h('span', { class: 'level-stars', role: 'status', 'aria-live': 'polite', 'aria-label': `${s.starsInLevel} réussites sur ${TRIALS_PER_LEVEL}` },
        Array.from({ length: TRIALS_PER_LEVEL }, (_, i) => (i < s.starsInLevel ? '⭐' : '☆')).join(' ')),
      h('small', { class: 'note' }, p.stageName)));
    if (follows) {
      const input = h('input', { type: 'number', min: 1, max: MAX_LEVEL, value: s.currentLevel, 'aria-label': 'Aller au niveau' });
      // Lot AL (A10-17) : une case vidée (pour taper un autre nombre) ne renvoie plus l'enfant au niveau 1.
      input.onchange = () => { if (Number(input.value) >= 1) jump(input.value); else input.value = levelOf(goalId).currentLevel; };
      const select = h('select', { 'aria-label': 'Paliers', onchange: (e) => { if (e.target.value) jump(e.target.value); } },
        h('option', { value: '' }, '🎚️ Palier'),
        STAGE_STARTS.map((n, i) => h('option', { value: n }, `${n} · ${STAGES[i].name}`)));
      const suivant = btn('Palier suivant ▶', () => jump(nextStageStart(s.currentLevel)), 'ghost tiny');
      suivant.disabled = stageOf(s.currentLevel).index === STAGES.length - 1; // Lot AL (A10-16) : il n'y a pas d'étape après la dernière
      children.push(h('div', { class: 'level-tools' },
        btn('◀ Palier précédent', () => jump(previousStageStart(s.currentLevel)), 'ghost tiny'),
        select,
        suivant,
        input));
    } else {
      // P-05 : ce jeu ne dépend pas du niveau, on le dit clairement à l'adulte.
      children.push(h('div', { class: 'level-tools' },
        h('small', { class: 'note level-not-following' }, 'Ce jeu ne change pas encore avec le niveau.')));
    }
    // L S-08 : suggestions adultes, dans la barre de niveau (jamais rendue en mode enfant).
    let review = null;
    try { review = stageReviewSuggestion(getTrialState(goalId)); } catch (e) {
      noter('caught_suggestion_revision_illisible');
    }
    if (review && review.stage) {
      const st = Math.max(1, Math.min(STAGES.length, Number(review.stage) || 1));
      // Lot AL (A10-21) : le bouton dit ce qu'il fait (il s'appelait comme « ◀ Palier précédent »), et le conseil suivi disparaît.
      children.push(h('div', { class: 'level-tools level-review-suggestion' },
        btn(`Revoir l’étape ${st} ?`, () => { clearStageReviewSuggestion(goalId); jump(STAGE_STARTS[st - 1]); }, 'ghost tiny')));
    }
    if (realWorldByGoal.has(goalId)) {
      children.push(h('small', { class: 'note level-real-world' }, 'À essayer en vrai : montrer le vrai objet pendant un jeu ensemble.'));
    }
    const fixed = Number(options && options.fixedChoices);
    if ([2, 3, 4].includes(fixed)) {
      children.push(h('small', { class: 'note level-fixed-note' }, `Nombre d'images fixé à ${fixed} dans les réglages.`));
    }
    if (s.returnedTo !== null && s.returnedTo !== undefined) {
      children.push(h('small', { class: 'note level-return-note' }, `Retour au niveau ${s.returnedTo} pour consolider.`));
    }
    box.replaceChildren(...children);
  };
  draw();
  const off = onLevelChange((id) => { if (id === goalId) draw(); });
  const net = () => draw();
  window.addEventListener('online', net);
  window.addEventListener('offline', net);
  box.cleanup = () => { closed = true; off(); window.removeEventListener('online', net); window.removeEventListener('offline', net); };
  return box;
}
