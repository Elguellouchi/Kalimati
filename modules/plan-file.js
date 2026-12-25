// Fichier : modules/plan-file.js
// Rôle : Lot X — petit fichier « plan » entre le cabinet et la famille (objectifs de période + fiches).
// Version : v10.93 (Lot X, L X-14) ; v11.09 (Lot AM) : version 2 du plan, seulement quand un professionnel ajoute un soutien ou un exercice.
// Dépendances : goals.js, focus-goals.js, tips-cards.js, plan-pro.js, fiche-detail.js, util.js (dates).
// API exportée : PLAN_KIND, PLAN_VERSION, PLAN_VERSION_PRO, buildPlan, readPlan, planFileName, roleDuNom, applyPlanLists.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-x.mjs, tools/test-lot-al-a18.mjs, tools/test-relecture-11.11.mjs.
// Aucun texte libre n'est accepté : uniquement des identifiants vérifiés (objectif, fréquence, lieu, fiche).

import { GOALS } from './goals.js';
import { FOCUS_FREQ, FOCUS_PLACE, MAX_FOCUS, MAX_PINNED, normalizeFocus, normalizePinned, activeFocus, activePinned } from './focus-goals.js';
import { TIP_IDS } from './tips-cards.js';
import { addDays, dayKey } from './util.js';
import { lirePlanPro, planProVide, dateAVenir } from './plan-pro.js';
import { ROLES_PRO } from './fiche-detail.js';

export const PLAN_KIND = 'kalimati-plan';
export const PLAN_VERSION = 1;
export const PLAN_VERSION_PRO = 2; // Lot AM : le même plan, avec « par » (psy ou ortho) et « pro » (ce que ce professionnel ajoute)
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const GOAL_IDS = new Set(GOALS.map((goal) => goal.id));
const TIPS = new Set(TIP_IDS);
// Lot AL (A18-43) : une date qui n'existe pas (31 février) est refusée sur tous les téléphones, pas seulement sur iPhone.
const validDay = (value) => typeof value === 'string' && DAY_RE.test(value) && addDays(value, 0) === value;

// Construit un plan propre : 3 objectifs actifs au plus, 3 fiches au plus, aucun champ libre.
// Lot AM : sans ajout du professionnel, le plan reste en version 1. Le téléphone d'une famille pas encore à jour le lit toujours.
export function buildPlan({ focus = [], pinned = [], day, par = null, pro = null } = {}) {
  if (!validDay(day)) throw new Error('Date du plan invalide.');
  const focusOut = activeFocus(focus)
    .filter((item) => GOAL_IDS.has(item.goalId) && FOCUS_FREQ.includes(item.freq) && FOCUS_PLACE.includes(item.place))
    .slice(0, MAX_FOCUS)
    .map((item) => ({ goalId: item.goalId, freq: item.freq, place: item.place, since: validDay(item.since) ? item.since : day }));
  // Accepte aussi une liste de simples identifiants (résumé 60 s) en plus des objets épinglés.
  const pinnedObjects = (Array.isArray(pinned) ? pinned : []).map((item) => (typeof item === 'string' ? { tipId: item, updatedAt: 0 } : item));
  const pinnedOut = activePinned(pinnedObjects)
    .map((item) => item.tipId)
    .filter((id) => TIPS.has(id))
    .slice(0, MAX_PINNED);
  // 11.11 : une date « Refaire le point » compte comme un ajout, dès qu'il y a un objectif ou un conseil avec elle.
  const ajout = ROLES_PRO.includes(par) ? lirePlanPro(par, dateAVenir(pro, day) ? pro : { ...pro, revoir: undefined }) : {};
  if (Object.keys(ajout).length && (!planProVide(par, ajout) || focusOut.length || pinnedOut.length)) return { kind: PLAN_KIND, v: PLAN_VERSION_PRO, day, par, focus: focusOut, pinned: pinnedOut, pro: ajout };
  return { kind: PLAN_KIND, v: PLAN_VERSION, day, focus: focusOut, pinned: pinnedOut };
}

const exactKeys = (obj, allowed) => Object.keys(obj).every((key) => allowed.includes(key));

// Lit un plan reçu. Refuse tout texte libre, toute clé inconnue et tout identifiant inconnu.
export function readPlan(input) {
  let raw = input;
  if (typeof input === 'string') {
    try { raw = JSON.parse(input); } catch { throw new Error('Le fichier n’est pas un JSON valide.'); }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Plan illisible.');
  if (raw.kind !== PLAN_KIND) throw new Error('Ce fichier n’est pas un plan Kalimati.');
  // Lot AM : la version d'abord. Un plan plus récent, avec des champs nouveaux, doit dire « mettez à jour », pas « fichier invalide ».
  const avecPro = Number(raw.v) === PLAN_VERSION_PRO;
  if (Number(raw.v) !== PLAN_VERSION && !avecPro) throw new Error('Version de plan non prise en charge.');
  if (!exactKeys(raw, ['kind', 'v', 'day', 'focus', 'pinned', ...(avecPro ? ['par', 'pro'] : [])])) throw new Error('Champ inconnu dans le plan.');
  if (avecPro && !ROLES_PRO.includes(raw.par)) throw new Error('Plan sans professionnel connu.');
  if (!validDay(raw.day)) throw new Error('Date du plan invalide.');
  if (!Array.isArray(raw.focus) || !Array.isArray(raw.pinned)) throw new Error('Plan incomplet.');
  if (raw.focus.length > MAX_FOCUS || raw.pinned.length > MAX_PINNED) throw new Error('Trop d’éléments dans le plan.');
  const seenGoal = new Set();
  const focus = raw.focus.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Objectif du plan invalide.');
    if (!exactKeys(item, ['goalId', 'freq', 'place', 'since'])) throw new Error('Champ libre refusé dans un objectif.');
    if (typeof item.goalId !== 'string' || !GOAL_IDS.has(item.goalId)) throw new Error('Objectif inconnu dans le plan.');
    if (!FOCUS_FREQ.includes(item.freq) || !FOCUS_PLACE.includes(item.place)) throw new Error('Réglage d’objectif invalide.');
    if (item.since !== undefined && item.since !== null && !validDay(item.since)) throw new Error('Date d’objectif invalide.');
    if (seenGoal.has(item.goalId)) throw new Error('Objectif en double dans le plan.');
    seenGoal.add(item.goalId);
    return { goalId: item.goalId, freq: item.freq, place: item.place, since: validDay(item.since) ? item.since : raw.day };
  });
  const seenTip = new Set();
  const pinned = raw.pinned.map((value) => {
    if (typeof value !== 'string' || !TIPS.has(value)) throw new Error('Fiche inconnue dans le plan.');
    if (seenTip.has(value)) throw new Error('Fiche en double dans le plan.');
    seenTip.add(value);
    return value;
  });
  if (avecPro) return { kind: PLAN_KIND, v: PLAN_VERSION_PRO, day: raw.day, par: raw.par, focus, pinned, pro: lirePlanPro(raw.par, raw.pro, { strict: true }) };
  return { kind: PLAN_KIND, v: PLAN_VERSION, day: raw.day, focus, pinned };
}

// 11.11 : le nom dit aussi quel professionnel envoie le plan. Un plan d'objectifs seuls reste en version 1, que tous les téléphones lisent :
// il ne peut rien porter de plus à l'intérieur. Sans ce nom, il enlevait les objectifs de l'autre professionnel.
export function planFileName(code, day, par = null) {
  const cleanCode = /^KALI-[A-HJ-NP-Z2-9]{4}$/.test(String(code || '')) ? String(code) : 'KALI-XXXX';
  const cleanDay = validDay(day) ? day : dayKey(); // Lot AL (A11-36) : le jour du téléphone, pas celui de Londres
  return `plan-${cleanCode}-${cleanDay}${ROLES_PRO.includes(par) ? `-${par}` : ''}.json`;
}
// Les téléphones renomment un fichier reçu deux fois : « …-ortho (1).json », « …-ortho-1.json ».
export const roleDuNom = (name) => /^plan-KALI-[A-Z0-9]{4}-\d{4}-\d{2}-\d{2}-(psy|ortho)(?![a-z])/i.exec(String(name || ''))?.[1].toLowerCase() || null;

// Applique un plan aux réglages locaux : il remplace les actifs, avec suppressions douces pour la synchro.
// Lot AL (A18-18) : une liste vide dans le plan ne touche à rien. Une fiche conseil envoyée seule n'enlève plus les objectifs en cours.
// Lot AM : `garder` = objectifs et fiches de l'autre professionnel ({ focus: [], pinned: [] }) ou « tout » : ils ne sont pas retirés. S'il y en a trop,
// normalizeFocus et normalizePinned gardent les trois plus récents, et l'aperçu dit à la famille ce qui part.
export function applyPlanLists(localFocus, localPinned, plan, { ts = 0, garder = null } = {}) {
  const cleanPlan = readPlan(plan);
  const stamp = Number.isFinite(Number(ts)) && Number(ts) >= 0 ? Math.round(Number(ts)) : 0;
  const currentFocus = normalizeFocus(localFocus);
  const currentPinned = normalizePinned(localPinned);
  const wantedGoals = new Set(cleanPlan.focus.map((item) => item.goalId));
  const wantedTips = new Set(cleanPlan.pinned);
  const reste = (cle, id) => garder === 'tout' || Boolean(garder?.[cle]?.includes(id));
  // Une entrée du plan doit toujours être plus récente que l'entrée locale qu'elle remplace ou supprime.
  const newerThan = (previous) => Math.max(stamp, (Number(previous?.updatedAt) || 0) + 1);
  const focusByGoal = new Map(currentFocus.map((item) => [item.goalId, item]));
  const pinnedByTip = new Map(currentPinned.map((item) => [item.tipId, item]));
  const removedFocus = !cleanPlan.focus.length ? [] : currentFocus
    .filter((item) => !item.deleted && !wantedGoals.has(item.goalId) && !reste('focus', item.goalId))
    .map((item) => ({ goalId: item.goalId, deleted: true, updatedAt: newerThan(item) }));
  const removedPinned = !cleanPlan.pinned.length ? [] : currentPinned
    .filter((item) => !item.deleted && !wantedTips.has(item.tipId) && !reste('pinned', item.tipId))
    .map((item) => ({ tipId: item.tipId, deleted: true, updatedAt: newerThan(item) }));
  const nextFocus = [...removedFocus, ...cleanPlan.focus.map((item) => ({
    goalId: item.goalId, freq: item.freq, place: item.place, since: item.since,
    updatedAt: newerThan(focusByGoal.get(item.goalId)),
  }))];
  const nextPinned = [...removedPinned, ...cleanPlan.pinned.map((tipId) => ({
    tipId, since: null, updatedAt: newerThan(pinnedByTip.get(tipId)),
  }))];
  return {
    focus: normalizeFocus([...currentFocus, ...nextFocus]),
    pinned: normalizePinned([...currentPinned, ...nextPinned]),
  };
}
