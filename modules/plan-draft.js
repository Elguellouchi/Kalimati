// Fichier : modules/plan-draft.js
// Rôle : Lot AA — brouillons de plan gardés sur le téléphone du professionnel (données pures).
// Version : v10.95 (Lot AA, L AA-03 à L AA-05).
// Dépendances : followup-schema.js (CODE_RE), focus-goals.js (normaliseurs bornés), plan-pro.js (Lot AM : ajouts du psychologue et de l'orthophoniste).
// API exportée : DRAFTS_KEY, MAX_DRAFTS, normalizeDrafts, draftFor, setDraft, removeDraft, listsForPlan.
// État partagé : aucun (réglage IndexedDB « cabinetPlanDrafts », lu et écrit par cabinet-plan-picker.js).
// Journal erreurs : aucun.
// Tests : tools/test-lot-aa.mjs, tools/test-relecture-11.11.mjs.

import { CODE_RE } from './followup-schema.js';
import { normalizeFocus, normalizePinned, MAX_FOCUS, MAX_PINNED } from './focus-goals.js';
import { lirePlanPro } from './plan-pro.js';
import { ROLES_PRO } from './fiche-detail.js';

export const DRAFTS_KEY = 'cabinetPlanDrafts';
export const MAX_DRAFTS = 300;

const stampOf = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
};
const cleanCode = (value) => (typeof value === 'string' && CODE_RE.test(value) ? value : null);
const activeFocusOf = (raw) => normalizeFocus(raw).filter((item) => !item.deleted).slice(0, MAX_FOCUS);
const activePinnedOf = (raw) => {
  const list = Array.isArray(raw) ? raw.map((item) => (typeof item === 'string' ? { tipId: item } : item)) : [];
  return normalizePinned(list).filter((item) => !item.deleted).slice(0, MAX_PINNED);
};

// Lot AM : ce que chaque professionnel ajoute au plan ({ psy: …, ortho: … }). Rien si rien n'est choisi : un ancien brouillon reste identique.
const proOf = (raw) => {
  // 11.11 : une date « Refaire le point » choisie seule est gardée aussi ; elle partira avec le premier objectif.
  const pro = Object.fromEntries(ROLES_PRO.map((role) => [role, lirePlanPro(role, raw?.[role])]).filter(([, choix]) => Object.keys(choix).length));
  return Object.keys(pro).length ? { pro } : {};
};

// Relit le réglage champ par champ : codes valides seulement, listes bornées, 300 dossiers au plus.
export function normalizeDrafts(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const entries = [];
  for (const [rawCode, value] of Object.entries(raw)) {
    const code = cleanCode(rawCode);
    if (!code || !value || typeof value !== 'object' || Array.isArray(value)) continue;
    entries.push({
      code,
      value: {
        focus: activeFocusOf(value.focus),
        pinned: activePinnedOf(value.pinned),
        updatedAt: stampOf(value.updatedAt),
        ...proOf(value.pro),
      },
    });
  }
  entries.sort((a, b) => a.value.updatedAt - b.value.updatedAt);
  const kept = entries.slice(-MAX_DRAFTS);
  const out = {};
  for (const entry of kept) out[entry.code] = entry.value;
  return out;
}

export function draftFor(drafts, code) {
  const clean = cleanCode(code);
  if (!clean) return null;
  const all = normalizeDrafts(drafts);
  if (!all[clean]) return null;
  const value = all[clean];
  return { focus: value.focus.map((item) => ({ ...item })), pinned: value.pinned.map((item) => ({ ...item })), updatedAt: value.updatedAt, ...proOf(value.pro) };
}

export function setDraft(drafts, code, lists, ts = 0) {
  const clean = cleanCode(code);
  const base = normalizeDrafts(drafts);
  if (!clean) return base;
  const focus = activeFocusOf(lists && lists.focus);
  const pinned = activePinnedOf(lists && lists.pinned);
  const stamp = stampOf(ts) || Date.now();
  const next = { ...base, [clean]: { focus, pinned, updatedAt: stamp, ...proOf(lists && lists.pro) } };
  return normalizeDrafts(next);
}

export function removeDraft(drafts, code) {
  const clean = cleanCode(code);
  const base = normalizeDrafts(drafts);
  if (!clean || !base[clean]) return base;
  const next = { ...base };
  delete next[clean];
  return normalizeDrafts(next);
}

// Le brouillon gardé passe avant la fiche reçue. Lot AL (A07-23) : même vide. Le praticien l'a vidé et gardé ; avant, les
// anciens objectifs revenaient et partaient à la famille. « Reprendre les choix de la fiche » les ramène s'il le veut.
export function listsForPlan(draft, brief) {
  if (draft) return { focus: activeFocusOf(draft.focus), pinned: activePinnedOf(draft.pinned), source: 'draft' };
  const briefFocus = activeFocusOf(brief && brief.focus);
  const briefPinned = activePinnedOf(brief && brief.pinned);
  if (briefFocus.length || briefPinned.length) {
    return { focus: briefFocus, pinned: briefPinned, source: 'fiche' };
  }
  return { focus: [], pinned: [], source: 'none' };
}
