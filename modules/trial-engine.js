// trial-engine.js — Moteur pur des essais, cibles, positions, aides et célébrations (Lot R, v10.88).
// Sans DOM, sans base, sans réseau, sans horloge : le jour est toujours passé par l'appelant.
// Exigences : L R-03, R-04, R-05, R-06, R-07, R-09, R-10, R-11, R-12, R-15, R-16, R-17, R-18, R-19, R-20, R-29, R-30, R-32.
// API exportée : defaultTrialState, normalizeTrialState, balancedPosition, notePosition,
//   helpDelayFor, applyTrial, levelGate, stageGate, stepDown, replayTarget,
//   errorlessOpacity, adjustErrorless, trialTargetId, countDistinctTargets, MAX_TARGETS.
// Lot AL : planNextTrial est le seul choix de cible (nextTarget, reviewDue, probeDue et isNewTarget, que
//   l'application n'appelait jamais, sont retirés) ; replayTarget refait la mémoire d'une image après une correction.
// Lot S (v10.89) : contrat figé — planNextTrial, scheduleTransfer, celebrationFor.
//   planNextTrial(state, pool, { rand, day, settings }) -> { targetId, kind, state }
//     kind : 'target' | 'transfer' | 'warmup' | 'review' | 'probe-maintien' | 'probe-generalisation'
//     settings : { reviews, probes, errorBlock, fadeHelp, soloPraise, gates } (booléens)
//   scheduleTransfer(state, targetId, { rand }) -> state ; pendingTransfer = { targetId, dueIn } distinct
//     de pendingGeneralisation (l'ancien nom avec champ form reste relu comme généralisation).
//   celebrationFor(result, stage, { kind, hadError, equalPraise, nthAlone }) -> celebration
// Lot S (paquet A) : ajout de stageReviewSuggestion(state) pour lire la suggestion « Revoir l'étape X ? ».
// État partagé : aucun. Journal erreurs : aucun.

import { compteAuBut } from './essais-comptes.js';
import { groupeActif, tirerDansGroupe } from './groupe-actif.js';

// Lot AL (A10-19) : le catalogue compte 304 mots ; avec 200 places, des images déjà apprises étaient oubliées.
export const MAX_TARGETS = 400;
const RECENT_KEEP = 12;
const OUTCOMES_KEEP = 60;

const EMPTY_TARGET = () => ({
  presentations: 0,
  aloneStreak: 0,
  aloneTotal: 0,
  errorStreak: 0,
  consecutiveErrors: 0,
  acquired: false,
  acquiredDay: null,
  forms: [],
  lastSeenDay: null,
  reviewStage: 0,
  nextReviewDay: null,
  lastProbeDay: null,
  probeDueDay: null,
  generalisationDone: false,
  errorless: 0,
});

export function defaultTrialState() {
  return {
    version: 1,
    targets: {},
    targetOrder: [],
    recentTargets: [],
    actives: [],
    recentPositions: [],
    pendingGeneralisation: null,
    pendingTransfer: null,
    recentOutcomes: [],
    session: { day: null, n: 0, warmup: 0, probeDay: null, planned: 0, lastReviewPlanned: null },
    trialCount: 0,
    stagePassDays: [],
    stagePassedDay: null,
    celebrationCount: 0,
    stage: 1,
    probeFailStreak: 0,
    stageReviewSuggestion: null,
  };
}

const clone = (value) => JSON.parse(JSON.stringify(value));

function dayNumber(day) {
  if (!day || typeof day !== 'string') return 0;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!m) return 0;
  return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000);
}

export function addDays(day, n) {
  const base = dayNumber(day);
  if (!base) return day;
  const d = new Date((base + n) * 86400000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function daysBetween(fromDay, toDay) {
  return dayNumber(toDay) - dayNumber(fromDay);
}

// Lot AL (A10-19) : quand la mémoire est pleine, on oublie d'abord une image pas encore apprise, vue il y a le plus
// longtemps ; une image apprise n'est oubliée que s'il n'y a plus que cela. `garder` : l'image de l'essai en cours.
function oublierUneCible(state, garder = null) {
  let choix = null;
  state.targetOrder.forEach((id) => {
    if (id === garder) return;
    const t = state.targets[id] || {};
    const rang = [t.acquired === true ? 1 : 0, dayNumber(t.lastSeenDay)];
    if (!choix || rang[0] < choix.rang[0] || (rang[0] === choix.rang[0] && rang[1] < choix.rang[1])) choix = { id, rang };
  });
  if (!choix) return false;
  state.targetOrder = state.targetOrder.filter((id) => id !== choix.id);
  delete state.targets[choix.id];
  return true;
}

// Normalise un état relu du téléphone (ancien ou abîmé) sans jamais perdre les champs connus.
export function normalizeTrialState(raw) {
  const base = defaultTrialState();
  if (!raw || typeof raw !== 'object') return base;
  const out = { ...base, ...clone(raw) };
  out.version = 1;
  out.targets = raw.targets && typeof raw.targets === 'object' ? clone(raw.targets) : {};
  out.targetOrder = Array.isArray(raw.targetOrder) ? raw.targetOrder.map(String) : Object.keys(out.targets);
  out.targetOrder = [...new Set([...out.targetOrder, ...Object.keys(out.targets)])].filter((id) => out.targets[id]);
  // Mémoire bornée à MAX_TARGETS cibles.
  while (out.targetOrder.length > MAX_TARGETS && oublierUneCible(out));
  Object.keys(out.targets).forEach((id) => {
    const t = { ...EMPTY_TARGET(), ...out.targets[id] };
    t.presentations = Math.max(0, Math.round(Number(t.presentations) || 0));
    t.aloneStreak = Math.max(0, Math.round(Number(t.aloneStreak) || 0));
    t.aloneTotal = Math.max(0, Math.round(Number(t.aloneTotal) || 0));
    t.errorStreak = Math.max(0, Math.round(Number(t.errorStreak) || 0));
    t.consecutiveErrors = Math.max(0, Math.round(Number(t.consecutiveErrors) || 0));
    t.reviewStage = Math.max(0, Math.round(Number(t.reviewStage) || 0));
    t.errorless = Math.max(0, Math.min(2, Math.round(Number(t.errorless) || 0)));
    t.forms = Array.isArray(t.forms) ? t.forms.slice(-8) : [];
    t.acquired = t.acquired === true;
    t.generalisationDone = t.generalisationDone === true;
    out.targets[id] = t;
  });
  out.actives = Array.isArray(raw.actives) ? [...new Set(raw.actives.map(String).filter(Boolean))] : [];
  out.recentTargets = Array.isArray(raw.recentTargets) ? raw.recentTargets.map(String).slice(-RECENT_KEEP) : [];
  out.recentPositions = Array.isArray(raw.recentPositions)
    ? raw.recentPositions.filter((p) => p && typeof p === 'object').map((p) => ({ n: Math.round(Number(p.n) || 0), pos: Math.round(Number(p.pos) || 0) })).slice(-RECENT_KEEP)
    : [];
  // R-bis défaut 5 : le champ s'appelle pendingGeneralisation (généralisation acquise).
  // Lot S (L S-02) : pendingTransfer devient le transfert après erreur, distinct de la généralisation.
  // Un ancien pendingTransfer (v10.88 ou avant) porte toujours un champ form : il est relu comme
  // pendingGeneralisation, sans perte. Un nouvel objet sans form reste pendingTransfer.
  const rawPT = raw.pendingTransfer && typeof raw.pendingTransfer === 'object' ? raw.pendingTransfer : null;
  const legacyPT = rawPT && Object.prototype.hasOwnProperty.call(rawPT, 'form') ? rawPT : null;
  const pendingGen = raw.pendingGeneralisation && typeof raw.pendingGeneralisation === 'object'
    ? raw.pendingGeneralisation
    : legacyPT;
  out.pendingGeneralisation = pendingGen
    ? { targetId: String(pendingGen.targetId || ''), dueIn: Math.max(0, Math.round(Number(pendingGen.dueIn) || 0)), form: pendingGen.form || null }
    : null;
  const newPT = rawPT && rawPT !== legacyPT ? rawPT : null;
  if (newPT && String(newPT.targetId || '').trim()) {
    out.pendingTransfer = { targetId: String(newPT.targetId), dueIn: Math.max(0, Math.min(3, Math.round(Number(newPT.dueIn) || 0))) };
  } else if (legacyPT) {
    // Compatibilité R-bis : un ancien pendingTransfer converti ne laisse pas de champ vide.
    delete out.pendingTransfer;
  } else {
    out.pendingTransfer = null;
  }
  out.recentOutcomes = Array.isArray(raw.recentOutcomes) ? raw.recentOutcomes.slice(-OUTCOMES_KEEP) : [];
  const rawSession = raw.session && typeof raw.session === 'object' ? raw.session : {};
  out.session = {
    ...clone(rawSession),
    day: rawSession.day || null,
    n: Math.max(0, Math.round(Number(rawSession.n) || 0)),
    warmup: Math.max(0, Math.min(2, Math.round(Number(rawSession.warmup) || 0))),
    probeDay: rawSession.probeDay || null,
    planned: Math.max(0, Math.round(Number(rawSession.planned) || 0)),
    lastReviewPlanned: rawSession.lastReviewPlanned === null || rawSession.lastReviewPlanned === undefined || !Number.isFinite(Number(rawSession.lastReviewPlanned))
      ? null
      : Math.max(0, Math.round(Number(rawSession.lastReviewPlanned))),
  };
  out.trialCount = Math.max(0, Math.round(Number(raw.trialCount) || 0));
  out.stagePassDays = Array.isArray(raw.stagePassDays) ? [...new Set(raw.stagePassDays.map(String))].slice(-14) : [];
  out.celebrationCount = Math.max(0, Math.round(Number(raw.celebrationCount) || 0));
  out.stage = Math.max(1, Math.min(6, Math.round(Number(raw.stage) || 1)));
  out.probeFailStreak = Math.max(0, Math.round(Number(raw.probeFailStreak) || 0));
  const suggestion = raw.stageReviewSuggestion && typeof raw.stageReviewSuggestion === 'object' ? raw.stageReviewSuggestion : null;
  out.stageReviewSuggestion = suggestion && suggestion.stage
    ? { stage: Math.max(1, Math.min(6, Math.round(Number(suggestion.stage) || 1))), day: suggestion.day || null }
    : null;
  return out;
}

// Suggestion pour la barre adulte (L S-08) : deux échecs consécutifs de sonde de maintien
// hors jour difficile. Ne change jamais le niveau automatiquement.
export function stageReviewSuggestion(state) {
  const s = normalizeTrialState(state);
  return s.stageReviewSuggestion ? { ...s.stageReviewSuggestion } : null;
}

const ensureTarget = (state, id) => {
  if (!state.targets[id]) {
    state.targets[id] = EMPTY_TARGET();
    state.targetOrder.push(id);
    if (state.targetOrder.length > MAX_TARGETS) oublierUneCible(state, id);
  }
  return state.targets[id];
};

const targetKey = (value) => {
  let raw;
  if (value && typeof value === 'object') raw = value.id ?? value.targetId ?? value.vkey ?? value.label ?? value.fr ?? value.emoji ?? '';
  else raw = value ?? '';
  const s = String(raw).trim();
  return !s || s === '_' ? '' : s;
};

// Position équilibrée de la bonne réponse dans un plateau de n images (LR-04).
// Jamais 3 fois de suite la même position, écart de fréquence ≤ 2 sur les 12 derniers plateaux.
export function balancedPosition(state, nChoices, { rand = Math.random } = {}) {
  const n = Math.max(1, Math.round(Number(nChoices) || 1));
  if (n === 1) return 0;
  const s = normalizeTrialState(state);
  const recent = s.recentPositions.filter((p) => p.n === n).slice(-RECENT_KEEP);
  const lastTwo = recent.slice(-2).map((p) => p.pos);
  let allowed = Array.from({ length: n }, (_, i) => i);
  if (lastTwo.length === 2 && lastTwo[0] === lastTwo[1]) {
    const filtered = allowed.filter((i) => i !== lastTwo[0]);
    if (filtered.length) allowed = filtered;
  }
  const counts = allowed.map((pos) => recent.filter((p) => p.pos === pos).length);
  const minCount = Math.min(...counts);
  const best = allowed.filter((_, i) => counts[i] === minCount);
  const pick = best[Math.min(best.length - 1, Math.floor(Math.max(0, Math.min(0.999999, Number(rand()) || 0)) * best.length))];
  return pick;
}

// Mémorise la position choisie pour l'équilibre des plateaux suivants.
export function notePosition(state, nChoices, pos) {
  const s = normalizeTrialState(state);
  s.recentPositions.push({ n: Math.round(Number(nChoices) || 0), pos: Math.round(Number(pos) || 0) });
  if (s.recentPositions.length > RECENT_KEEP) s.recentPositions = s.recentPositions.slice(-RECENT_KEEP);
  return s;
}

// Délai d'aide d'une cible (LR-05, Lot S L S-02, S-07, S-08, Lot AD). `null` = pas d'aide automatique.
// Lot AD (retour d'Aziz sur iPhone) : jamais d'aide à 0 s, l'enfant a toujours FIRST_LOOK_MS (3 s) pour essayer seul.
// - sonde (maintien ou généralisation) : jamais d'aide automatique ;
// - cible nouvelle (2 premières présentations) : 3 s, à toutes les étapes ;
// - étape 6 : ensuite, plus aucune main automatique ;
// - transfert après erreur : 2 s ;
// - « Aide qui s'efface » éteint : toujours 3 s, l'aide ne s'espace pas (Lot AL, A10-13 : avant 0 s, l'enfant ne
//   pouvait plus jamais réussir seul) ;
// - sinon 3 s à la 3e présentation, 4 s à la 4e, puis le délai réglé par l'adulte (`baseSec`).
// Le temps d'accès (contacteurs, regard) est ajouté par choice-trial.js (boardHelpDelay).
export const FIRST_LOOK_MS = 3000;
export function helpDelayFor(state, targetId, { baseSec = null, stage = 1, kind = 'target', fadeHelp = true } = {}) {
  const k = String(kind || 'target');
  if (k === 'probe-maintien' || k === 'probe-generalisation') return null;
  const s = state && state.targets ? state.targets : {};
  const t = s[targetId];
  const presentations = t ? (t.presentations || 0) : 0;
  if (presentations < 2) return FIRST_LOOK_MS;
  if (Number(stage) >= 6) return null;
  if (k === 'transfer') return 2000;
  if (fadeHelp === false) return FIRST_LOOK_MS;
  if (presentations === 2) return FIRST_LOOK_MS;
  if (presentations === 3) return 4000;
  const base = Number(baseSec);
  if (!Number.isFinite(base) || base <= 0) return null;
  return Math.round(base * 1000);
}

// Opacité des distracteurs en apprentissage sans erreur (LR-06) : 35 %, 65 %, 100 %.
export function errorlessOpacity(level) {
  const l = Math.max(0, Math.min(2, Math.round(Number(level) || 0)));
  return [0.35, 0.65, 1][l];
}

export function adjustErrorless(state, targetId, delta) {
  const s = normalizeTrialState(state);
  const key = targetKey(targetId);
  if (!key) return s;
  const t = ensureTarget(s, key);
  t.errorless = Math.max(0, Math.min(2, (t.errorless || 0) + (delta < 0 ? -1 : 1)));
  return s;
}

// Célébration (LR-09, LR-11 ; Lot S L S-04, S-05) : plein = confettis + étoile ; demie = moitié des confettis + étoile
// (étapes 5–6) ; sobre = petite validation sans confetti ni étoile (avec aide, après erreur, révision, sonde) ; aucune = non réussi.
// Contrat figé Lot S : exportée avec kind, hadError, equalPraise, nthAlone.
// Lot S (L S-02, S-04, S-05, S-08) :
// - réussite seule d'un transfert = grand bravo complet (full) avec star true ;
// - étapes 5–6 : une réussite seule sur deux a la demi-fête (half), l'autre garde sa phrase
//   de bravo côté widgets sans fête (type 'none', banner false, confetti 0, star true) ;
// - aide ou après erreur sans equalPraise = sobre ; avec equalPraise = même calcul festif que
//   seule mais star false ; révision et sonde = sobre sans étoile ; échauffement = bravo normal
//   mais jamais d'étoile.
export function celebrationFor(result, stage, { kind = 'target', hadError = false, equalPraise = false, nthAlone = 0 } = {}) {
  // L S-05 : après une erreur suivie de la bonne image, le bravo égal s'affiche comme pour un essai seul (sans étoile).
  const afterErrorEqual = result === 'minus' && hadError === true && equalPraise === true;
  if (result !== 'plus' && result !== 'prompt' && !afterErrorEqual) return { type: 'none', star: false, banner: false, confetti: 0 };
  if (kind === 'review' || kind === 'probe-maintien' || kind === 'probe-generalisation') {
    return { type: 'soft', star: false, banner: false, confetti: 0 };
  }
  const helpedOrErred = result === 'prompt' || hadError === true;
  if (helpedOrErred && !equalPraise) return { type: 'soft', star: false, banner: false, confetti: 0 };
  const soloStar = !helpedOrErred && kind !== 'warmup';
  if (kind === 'transfer' && !helpedOrErred) return { type: 'full', star: true, banner: true, confetti: 18 };
  const s = Number(stage) || 1;
  const nth = Math.max(1, Math.round(Number(nthAlone) || 0));
  if (s >= 5) {
    if (nth % 2 === 0) return { type: 'none', star: soloStar, banner: false, confetti: 0 };
    return { type: 'half', star: soloStar, banner: true, confetti: 9 };
  }
  return { type: 'full', star: soloStar, banner: true, confetti: 18 };
}

const clampRand = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(0.999999, n)) : 0;
};

// Choisit une cible en rotation équitable : jamais 3 fois de suite la même quand une autre
// cible est possible, la moins récemment servie d'abord (sur les RECENT_KEEP dernières), avec le hasard injecté.
function chooseRotation(s, candidates, rand) {
  const recent = s.recentTargets.slice(-RECENT_KEEP);
  let allowed = candidates;
  if (recent.length >= 2 && recent[recent.length - 1] === recent[recent.length - 2]) {
    const last = recent[recent.length - 1];
    const filtered = candidates.filter((id) => id !== last);
    if (filtered.length) allowed = filtered;
  }
  const lastUsed = (id) => {
    for (let i = recent.length - 1; i >= 0; i -= 1) if (recent[i] === id) return i;
    return -1;
  };
  const scores = allowed.map((id) => lastUsed(id));
  const minScore = Math.min(...scores);
  const best = allowed.filter((_, i) => scores[i] === minScore);
  const r = clampRand(rand());
  return best[Math.min(best.length - 1, Math.floor(r * best.length))];
}

// Contrat Lot S (L S-01, Lot S-bis défaut 1) : plan de l'essai suivant.
// Ordre strict : sonde d'entretien due > transfert dû > 2 essais d'échauffement > sonde de
// généralisation due > révision due (1 sur 5 max) > rotation. La cible sondée le jour est exclue
// de l'échauffement ; s'il ne reste aucune autre cible réussie, l'échauffement est sauté.
// settings : { reviews, probes, errorBlock, fadeHelp, soloPraise, gates, stage } ; seuls reviews,
// probes et errorBlock changent le plan. L'étape vient de settings.stage puis de state.stage (défaut 1).
export function planNextTrial(state, pool, { rand = Math.random, day = null, settings = {} } = {}) {
  const s = normalizeTrialState(state);
  const rnd = typeof rand === 'function' ? rand : Math.random;
  const cfg = settings && typeof settings === 'object' ? settings : {};
  const choices = [...new Set((Array.isArray(pool) ? pool : []).map(targetKey).filter(Boolean))];
  if (!choices.length) return { targetId: null, kind: 'target', state: s };
  const choiceSet = new Set(choices);
  const today = day || s.session.day || null;
  const todayNum = dayNumber(today);
  if (today && s.session.day !== today) {
    s.session = { day: today, n: 0, warmup: 0, probeDay: null, probeTarget: null, planned: 0, lastReviewPlanned: null };
  }
  const stage = Math.max(1, Math.min(6, Math.round(Number(cfg.stage) || Number(s.stage) || 1)));
  const reviewsOn = cfg.reviews !== false;
  const probesOn = cfg.probes !== false;
  const errorBlockOn = cfg.errorBlock !== false;
  s.session.planned = Math.max(0, Math.round(Number(s.session.planned) || 0)) + 1;
  const remember = (targetId) => {
    if (!targetId) return;
    ensureTarget(s, targetId);
    s.recentTargets.push(targetId);
    if (s.recentTargets.length > RECENT_KEEP) s.recentTargets = s.recentTargets.slice(-RECENT_KEEP);
  };

  // 1. Sonde d'entretien due (Lot S-bis défaut 1) : tout premier essai du jour, avant transfert et échauffement.
  if (probesOn && todayNum > 0 && s.session.probeDay !== today) {
    let maintId = null;
    for (const id of s.targetOrder) {
      if (!choiceSet.has(id)) continue;
      const t = s.targets[id];
      if (!t || !t.acquired) continue;
      if (t.probeDueDay && dayNumber(t.probeDueDay) && dayNumber(t.probeDueDay) <= todayNum) {
        maintId = id;
        break;
      }
    }
    if (maintId) {
      s.session.probeDay = today;
      s.session.probeTarget = maintId;
      remember(maintId);
      return { targetId: maintId, kind: 'probe-maintien', state: s };
    }
  }

  // 2. Transfert dû (L S-02) : la même cible, une seule fois, jamais en chaîne.
  // dueIn = nombre d'essais avant le transfert : 1 = dès le prochain essai, 3 = au troisième.
  if (errorBlockOn && s.pendingTransfer) {
    if (s.pendingTransfer.dueIn > 0) {
      s.pendingTransfer.dueIn = Math.max(0, s.pendingTransfer.dueIn - 1);
    }
    if (s.pendingTransfer.dueIn <= 0) {
      const id = s.pendingTransfer.targetId;
      // Lot AL (A10-09) : l'image attendue n'existe plus dans ce jeu (autre langue, autre étape, hors ligne) :
      // on l'oublie, sinon aucune erreur suivante ne pouvait plus programmer de nouvel essai.
      s.pendingTransfer = null;
      if (choiceSet.has(id)) {
        remember(id);
        return { targetId: id, kind: 'transfer', state: s };
      }
    }
  }

  // Sonde de généralisation due (servie après l'échauffement) : sa cible est aussi exclue de l'échauffement.
  let genProbeId = null;
  if (probesOn && todayNum > 0 && s.session.probeDay !== today && stage >= 3) {
    for (const id of s.targetOrder) {
      if (!choiceSet.has(id)) continue;
      const t = s.targets[id];
      if (!t || !t.acquired || t.generalisationDone || !t.acquiredDay) continue;
      if (daysBetween(t.acquiredDay, today) >= 5) {
        genProbeId = id;
        break;
      }
    }
  }
  const probeExcluded = new Set();
  if (s.session.probeDay === today && s.session.probeTarget) probeExcluded.add(s.session.probeTarget);
  if (genProbeId) probeExcluded.add(genProbeId);

  // 3. Échauffement : les 2 premiers essais du jour portent sur des cibles déjà réussies seules,
  // sauf la cible sondée ce jour-là. Sans autre cible réussie, l'échauffement est sauté.
  if (s.session.warmup < 2) {
    const eligible = choices.filter((id) => {
      if (probeExcluded.has(id)) return false;
      const t = s.targets[id];
      return Boolean(t && (t.acquired === true || (Number(t.aloneTotal) || 0) > 0));
    });
    if (eligible.length) {
      const targetId = chooseRotation(s, eligible, rnd);
      s.session.warmup += 1;
      remember(targetId);
      return { targetId, kind: 'warmup', state: s };
    }
    // Aucune cible déjà réussie disponible : l'échauffement est sauté pour la journée, sans bloquer.
    s.session.warmup = 2;
  }

  // 4. Sonde de généralisation due : servie après l'échauffement, une seule par jour.
  if (genProbeId) {
    s.session.probeDay = today;
    s.session.probeTarget = genProbeId;
    remember(genProbeId);
    return { targetId: genProbeId, kind: 'probe-generalisation', state: s };
  }

  // 5. Révision due : au plus une révision sur cinq essais (aucune dans les 5 derniers essais).
  if (reviewsOn && todayNum > 0) {
    const recentFive = s.recentOutcomes.slice(-5);
    const reviewedRecently = recentFive.some((o) => o && (o.kind === 'review' || (o.meta && o.meta.kind === 'review')));
    const lastReview = s.session.lastReviewPlanned;
    const spaced = lastReview === null || lastReview === undefined || s.session.planned - Number(lastReview) >= 5;
    if (!reviewedRecently && spaced) {
      let dueId = null;
      for (const id of s.targetOrder) {
        if (!choiceSet.has(id)) continue;
        const t = s.targets[id];
        if (t && t.acquired && t.nextReviewDay && dayNumber(t.nextReviewDay) && dayNumber(t.nextReviewDay) <= todayNum) {
          dueId = id;
          break;
        }
      }
      if (dueId) {
        s.session.lastReviewPlanned = s.session.planned;
        remember(dueId);
        return { targetId: dueId, kind: 'review', state: s };
      }
    }
  }

  // Généralisation acquise (LR-17) : avant le tirage normal. Lot AL (A10-09) : absente du jeu, elle est oubliée.
  if (s.pendingGeneralisation && s.pendingGeneralisation.dueIn <= 0) {
    const targetId = s.pendingGeneralisation.targetId;
    s.pendingGeneralisation = null;
    if (choiceSet.has(targetId)) {
      remember(targetId);
      return { targetId, kind: 'generalisation', state: s };
    }
  }

  // 6. Rotation normale. 11.07 (réponse 37) : dans un grand catalogue (plus de 24 images), seulement parmi les 12 images actives.
  // Les genres d'avant (échauffement, révision, contrôles, nouvel essai) gardent leurs images, dans le groupe ou non.
  const groupe = groupeActif(s, choices, { rand: rnd });
  s.actives = groupe.actives;
  const targetId = groupe.entier ? chooseRotation(s, choices, rnd) : tirerDansGroupe(groupe.ids, s.recentTargets, rnd);
  remember(targetId);
  return { targetId, kind: 'target', state: s };
}

// Contrat Lot S (L S-02) : après une erreur, un seul transfert de la même cible dans 1 à 3 essais.
// Un transfert déjà en attente n'est jamais remplacé (pas de chaîne).
export function scheduleTransfer(state, targetId, { rand = Math.random } = {}) {
  const s = normalizeTrialState(state);
  const id = targetKey(targetId);
  if (!id || s.pendingTransfer) return s;
  const rnd = typeof rand === 'function' ? rand : Math.random;
  const dueIn = 1 + Math.floor(clampRand(rnd()) * 3);
  s.pendingTransfer = { targetId: id, dueIn };
  return s;
}

// Applique un essai à l'état (fonction pure). Retourne { state, celebration, generalisationDue, generalisationDueIn }.
// trial : { targetId, result: 'plus'|'prompt'|'minus', day, kind, hardDay, hadError, form }.
export function applyTrial(state, trial = {}) {
  const s = normalizeTrialState(state);
  const none = { type: 'none', star: false, banner: false, confetti: 0 };
  if (!trial || trial.ignored) return { state: s, celebration: none, generalisationDue: false };
  const result = trial.result;
  if (!['plus', 'prompt', 'minus'].includes(result)) {
    return { state: s, celebration: none, generalisationDue: false };
  }
  const day = trial.day || s.session.day || null;
  const kind = trial.kind || 'target';
  const isProbe = kind === 'probe-maintien' || kind === 'probe-generalisation';
  const isRevision = kind === 'review';
  const targetId = targetKey(trial.targetId);
  const t = targetId ? ensureTarget(s, targetId) : null;
  const hardDay = trial.hardDay === true;
  const equalPraise = Boolean(trial.equalPraise);
  const stageInput = Number(trial.stage);
  const stage = Number.isFinite(stageInput) && stageInput >= 1
    ? Math.max(1, Math.min(6, Math.round(stageInput)))
    : Math.max(1, Math.min(6, Math.round(Number(s.stage) || 1)));
  s.stage = stage;
  let newlyAcquired = false;
  const reviewDelays = [1, 3, 7, 14, 30];

  if (t) {
    if (isProbe) {
      // Sondes (LR-19) : maintien tous les 7 jours, généralisation une fois, 5 jours après l'acquisition.
      // Sonde (L S-08) : notée sans toucher à l'acquisition, à la révision ni aux portes.
      t.presentations += 1;
      t.lastSeenDay = day;
      if (trial.form && !t.forms.includes(trial.form)) t.forms.push(String(trial.form));
      if (kind === 'probe-maintien') {
        t.lastProbeDay = day;
        t.probeDueDay = addDays(day, 7);
        if (result === 'plus') {
          s.probeFailStreak = 0;
          s.stageReviewSuggestion = null;
        } else if (result === 'minus' && !hardDay) {
          // Deux échecs consécutifs de maintien hors jour difficile : simple suggestion pour l'adulte.
          s.probeFailStreak = Math.max(0, Math.round(Number(s.probeFailStreak) || 0)) + 1;
          if (s.probeFailStreak >= 2) s.stageReviewSuggestion = { stage, day };
        }
      } else {
        t.lastProbeDay = day;
        t.generalisationDone = true;
        if (result === 'plus') {
          s.probeFailStreak = 0;
          s.stageReviewSuggestion = null;
        }
      }
    } else if (isRevision) {
      // Révision (LR-18) : réussie → on espace (3, 7, 14 puis 30 jours) ; sinon on revoit demain.
      // L S-03 : même règle, sans effet sur l'étoile, le niveau ni les portes.
      t.presentations += 1;
      t.lastSeenDay = day;
      if (trial.form && !t.forms.includes(trial.form)) t.forms.push(String(trial.form));
      if (result === 'plus') {
        t.aloneStreak += 1;
        t.aloneTotal += 1;
        t.consecutiveErrors = 0;
        t.reviewStage = Math.min(t.reviewStage + 1, 4);
        t.nextReviewDay = addDays(day, reviewDelays[Math.min(t.reviewStage, reviewDelays.length - 1)]);
      } else {
        t.aloneStreak = 0;
        if (result === 'prompt') t.consecutiveErrors = 0;
        else t.errorStreak += 1;
        t.nextReviewDay = addDays(day, 1);
      }
    } else {
      t.presentations += 1;
      t.lastSeenDay = day;
      if (trial.form && !t.forms.includes(trial.form)) t.forms.push(String(trial.form));

      if (result === 'plus') {
        t.aloneStreak += 1;
        t.aloneTotal += 1;
        t.consecutiveErrors = 0;
        if (t.aloneStreak >= 3 && !t.acquired) {
          t.acquired = true;
          t.acquiredDay = day;
          t.reviewStage = 0;
          t.nextReviewDay = addDays(day, 1);
          t.probeDueDay = addDays(day, 7);
          newlyAcquired = true;
        }
      } else if (result === 'prompt') {
        t.aloneStreak = 0;
        t.consecutiveErrors = 0;
      } else {
        t.aloneStreak = 0;
        t.errorStreak += 1;
        t.consecutiveErrors += 1;
        // Deux erreurs consécutives : la cible repart comme neuve (aide immédiate, pas de pénalité).
        if (t.consecutiveErrors >= 2) {
          t.presentations = 0;
          t.acquired = false;
          t.nextReviewDay = null;
          t.forms = [];
          t.consecutiveErrors = 0;
        }
      }
    }
  }

  // Généralisation (LR-17) : après 3 réussites seules consécutives, on propose un autre exemplaire dans 1 à 3 essais.
  // Nommée generalisationDue pour ne pas être confondue avec le nouvel essai de la même cible après erreur (L R-07).
  let generalisationDue = false;
  let generalisationDueIn = null;
  if (newlyAcquired && t && kind === 'target' && !s.pendingGeneralisation) {
    generalisationDueIn = 1 + (s.trialCount % 3);
    s.pendingGeneralisation = { targetId, dueIn: generalisationDueIn, form: null };
    generalisationDue = true;
  } else if (s.pendingGeneralisation && kind !== 'review' && !isProbe) {
    s.pendingGeneralisation.dueIn = Math.max(0, s.pendingGeneralisation.dueIn - 1);
  }

  // Célébration : étape fournie par l'appelant (trial.stage) ou déduite du niveau si fournie.
  // L S-04 : compteur dans l'état (aucun hasard), une fête réduite sur deux aux étapes 5–6.
  const celebrationHadError = Boolean(trial.hadError) && (result === 'plus' || result === 'minus');
  const festive = !isRevision && !isProbe && (
    (result === 'plus' && !celebrationHadError)
    || (equalPraise && (result === 'prompt' || celebrationHadError))
  );
  if (festive) s.celebrationCount += 1;
  const nthAlone = festive ? s.celebrationCount : Math.max(0, s.celebrationCount);
  const celebration = celebrationFor(result, stage, {
    kind,
    hadError: celebrationHadError,
    equalPraise,
    nthAlone,
  });

  // File des essais récents (bornée) pour les portes de niveau et de palier.
  s.recentOutcomes.push({ day, result, kind, targetId: targetId || null, ts: trial.ts || null, hardDay, alone: result === 'plus' });
  if (s.recentOutcomes.length > OUTCOMES_KEEP) s.recentOutcomes = s.recentOutcomes.slice(-OUTCOMES_KEEP);

  // Séance : compteur du jour.
  if (s.session.day !== day) s.session = { day, n: 0, warmup: 0, probeDay: null, planned: 0, lastReviewPlanned: null };
  if (!isProbe) s.session.n += 1;
  if (isProbe) s.session.probeDay = day;
  s.trialCount += 1;

  return { state: s, celebration, generalisationDue, generalisationDueIn };
}

// Filtre les essais utilisables pour les portes : cotés, hors jour difficile, et sans les images déjà vues (essais-comptes.js).
function scored(trials) {
  return (Array.isArray(trials) ? trials : []).filter((t) => t && ['plus', 'prompt', 'minus'].includes(t.result)
    && compteAuBut(t)
    && !(t.meta && t.meta.hardDay === true) && !t.hardDay);
}

// Porte de niveau (LR-15) : 80 % d'essais autonomes sur les 10 derniers essais cotés (hors jours difficiles).
export function levelGate(recentTrials) {
  const list = scored(recentTrials).slice(-10);
  const total = list.length;
  const alone = list.filter((t) => t.result === 'plus').length;
  const accuracy = total ? alone / total : 0;
  return { canFinishLevel: total >= 10 && accuracy >= 0.8, accuracy, alone, total };
}

// Cible d'un essai enregistré : meta.target d'abord (R-bis défaut 1), puis item en secours ; jamais « _ ».
export function trialTargetId(trial) {
  if (!trial || typeof trial !== 'object') return '';
  const meta = trial.meta && typeof trial.meta === 'object' ? trial.meta : null;
  return targetKey(meta && meta.target !== undefined ? meta.target : null) || targetKey(trial.item);
}

// Nombre de cibles différentes vues dans les derniers jours (30 par défaut), au moins 1.
export function countDistinctTargets(trials, { days = 30, day = null } = {}) {
  const list = Array.isArray(trials) ? trials : [];
  let ref = day ? String(day) : null;
  if (!ref) {
    list.forEach((t) => {
      if (t && t.day && (!ref || String(t.day) > ref)) ref = String(t.day);
    });
  }
  const seen = new Set();
  list.forEach((t) => {
    if (!t) return;
    if (ref && t.day) {
      const diff = daysBetween(String(t.day), ref);
      if (!Number.isFinite(diff) || diff < 0 || diff > Number(days)) return;
    }
    const id = trialTargetId(t);
    if (id) seen.add(id);
  });
  return Math.max(1, seen.size);
}

// Porte de palier (LR-16) : ≥ 90 % de réussites sans aide sur le premier essai du jour par cible,
// sur 2 jours différents, avec au moins min(5, cibles du jeu) cibles vues.
export function stageGate(trialsByDay, { targetsInGame = 5 } = {}) {
  const byDay = {};
  if (Array.isArray(trialsByDay)) {
    trialsByDay.forEach((t) => {
      if (!t || !t.day) return;
      (byDay[t.day] = byDay[t.day] || []).push(t);
    });
  } else if (trialsByDay && typeof trialsByDay === 'object') {
    Object.entries(trialsByDay).forEach(([day, list]) => { byDay[day] = Array.isArray(list) ? list : []; });
  }
  const need = Math.max(1, Math.min(5, Number(targetsInGame) || 5));
  const daysOk = [];
  Object.keys(byDay).sort().forEach((day) => {
    const list = scored(byDay[day]).sort((a, b) => (a.ts || 0) - (b.ts || 0));
    const first = new Map();
    list.forEach((t) => {
      const id = trialTargetId(t) || String(t.goalId || '');
      if (!first.has(id)) first.set(id, t);
    });
    const total = first.size;
    if (total < need) return;
    const alone = [...first.values()].filter((t) => t.result === 'plus').length;
    if (alone / total >= 0.9) daysOk.push(day);
  });
  return { canChangeStage: daysOk.length >= 2, daysOk: daysOk.length, days: daysOk };
}

// Retour en arrière doux (LR-20) : < 50 % d'autonomes sur 10 essais et au moins 4 échecs,
// hors jours difficiles, jamais juste après un retrait d'image, jamais sous le début d'étape,
// avec un délai de 10 essais entre deux changements. R-bis défaut 4 : on descend d'un seul niveau.
export function stepDown(recentTrials, ctx = {}) {
  const list = scored(recentTrials).slice(-10);
  const total = list.length;
  const plus = list.filter((t) => t.result === 'plus').length;
  const minus = list.filter((t) => t.result === 'minus').length;
  const conditions = total >= 10 && plus / total < 0.5 && minus >= 4;
  const cooldownOk = ctx.trialsSinceChange === undefined || ctx.trialsSinceChange >= 10;
  const notJustWithdrawn = !ctx.afterImageWithdrawal;
  const currentLevel = Number(ctx.currentLevel) || 1;
  const stageStart = Math.max(1, Number(ctx.stageStart) || 1);
  const candidate = Math.max(stageStart, currentLevel - 1);
  const downTo = candidate < currentLevel ? candidate : null;
  const down = Boolean(conditions && cooldownOk && notJustWithdrawn && downTo !== null);
  return { down, to: downTo, plus, minus, total };
}

// Lot AL (A10-12) : après la correction ou l'annulation d'un essai, la mémoire de SON image est refaite à partir des
// essais enregistrés du jeu (`trials`, déjà corrigés ou sans l'essai annulé). Fonction pure.
// 02/01/2027 : la mémoire d'une image vient, selon le jour où elle a commencé, de tous ses essais (depuis la 11.07, choice-trial.js, completerMemoire) ou
// seulement de ceux du moteur R1, avec ou sans les anciennes notes de l'adulte. Prendre la mauvaise liste faisait oublier une image apprise, ou en donnait
// une pour apprise, rien qu'en annulant une note. `listes` : chaque liste possible, [avant le geste, après]. La bonne est celle qui, avant, redonne la
// mémoire d'aujourd'hui. Si aucune ne la redonne (de vieux essais effacés, ou restés sur un autre téléphone), « apprise » ne change dans aucun sens.
// L'affichage « sans erreur » (errorless) ne vient pas des essais : il est gardé tel quel.
const R1 = (t) => Boolean(t && t.meta && t.meta.engine === 'R1');
const MEME_MEMOIRE = ['presentations', 'aloneStreak', 'aloneTotal', 'errorStreak', 'consecutiveErrors', 'acquired', 'acquiredDay'];
const memeMemoire = (a, b) => Boolean(a && b) && MEME_MEMOIRE.every((k) => a[k] === b[k]);
export function replayTarget(state, trial, trials, { removed = false, listes = null } = {}) {
  const s = normalizeTrialState(state);
  if (!trial || typeof trial !== 'object') return s;
  const genre = (t) => (t.meta && t.meta.kind) || 'target';
  const difficile = (t) => Boolean(t.meta && t.meta.hardDay === true);
  const ranger = (liste) => (Array.isArray(liste) ? liste : []).filter((t) => t && ['plus', 'prompt', 'minus'].includes(t.result) && (t.day || R1(t)))
    .sort((a, b) => (a.ts || 0) - (b.ts || 0));
  const notes = ranger(trials);
  const id = trialTargetId(trial);
  if (id) {
    const refaire = (liste) => liste.reduce((acc, t) => applyTrial(acc, {
      targetId: id, result: t.result, day: t.day, kind: genre(t), stage: t.meta?.stage, form: t.meta?.form || null, hardDay: difficile(t),
    }).state, defaultTrialState()).targets[id];
    const avant = s.targets[id];
    const deLImage = (liste) => ranger(liste).filter((t) => trialTargetId(t) === id);
    const possibles = (listes || []).map((paire) => paire.map(deLImage)).flatMap((paire) => [paire, paire.map((liste) => liste.filter(R1))]);
    const bonne = avant && possibles.find(([dAvant]) => memeMemoire(refaire(dAvant), avant));
    const siens = bonne ? bonne[1] : deLImage(trials);
    const errorless = s.targets[id] ? s.targets[id].errorless : 0;
    const refait = refaire(siens);
    const neuf = listes && avant && !bonne && avant.acquired !== Boolean(refait?.acquired) ? avant : refait;
    if (neuf || errorless) {
      ensureTarget(s, id);
      s.targets[id] = { ...EMPTY_TARGET(), ...neuf, errorless };
    } else {
      delete s.targets[id];
      s.targetOrder = s.targetOrder.filter((x) => x !== id);
    }
    if (s.pendingGeneralisation && s.pendingGeneralisation.targetId === id && !(neuf && neuf.acquired)) s.pendingGeneralisation = null;
    const dernier = siens[siens.length - 1];
    if (s.pendingTransfer && s.pendingTransfer.targetId === id && (!dernier || dernier.result !== 'minus')) s.pendingTransfer = null;
  }
  // Deux contrôles ratés de suite proposent de revoir l'étape : la suite est recomptée si l'essai était un contrôle.
  if (genre(trial) === 'probe-maintien') {
    const controles = notes.filter((t) => genre(t) === 'probe-maintien' && t.result !== 'prompt' && !difficile(t));
    const suite = [];
    controles.forEach((t) => { if (t.result === 'plus') suite.length = 0; else suite.push(t); });
    const fin = suite[suite.length - 1];
    s.probeFailStreak = suite.length;
    s.stageReviewSuggestion = suite.length >= 2 ? { stage: Math.max(1, Math.min(6, Number(fin.meta.stage) || s.stage)), day: fin.day || null } : null;
  }
  if (trial.ts) {
    s.recentOutcomes = s.recentOutcomes
      .filter((o) => !(removed && o && o.ts === trial.ts))
      .map((o) => (o && o.ts === trial.ts ? { ...o, result: trial.result, alone: trial.result === 'plus' } : o));
  }
  if (removed) {
    s.trialCount = Math.max(0, s.trialCount - 1);
    if (trial.day && trial.day === s.session.day && !genre(trial).startsWith('probe')) s.session.n = Math.max(0, s.session.n - 1);
  }
  return s;
}
