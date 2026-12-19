// Fichier : modules/plan-draft.js
// Rôle : Lot AA — brouillons de plan gardés sur le téléphone du professionnel (données pures).
// Version : v10.95 (Lot AA, L AA-03 à L AA-05).
// Dépendances : followup-schema.js (CODE_RE), focus-goals.js (normaliseurs bornés).
// API exportée : DRAFTS_KEY, MAX_DRAFTS, normalizeDrafts, draftFor, setDraft, removeDraft, listsForPlan.
// État partagé : aucun (réglage IndexedDB « cabinetPlanDrafts », lu et écrit par cabinet-plan-picker.js).
// Journal erreurs : aucun.
// Tests : tools/test-lot-aa.mjs.

export const DRAFTS_KEY = 'cabinetPlanDrafts';
export const MAX_DRAFTS = 300;

export function normalizeDrafts(raw) { return {}; }
export function draftFor(drafts, code) { return null; }
export function setDraft(drafts, code, lists, ts = 0) { return {}; }
export function removeDraft(drafts, code) { return {}; }
export function listsForPlan(draft, brief) { return { focus: [], pinned: [], source: 'none' }; }
