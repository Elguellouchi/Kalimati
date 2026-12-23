// onboarding-draft.js — Lot design B : reprise du premier réglage après un abandon.
// Le parent peut fermer l'application au milieu des trois étapes : ses choix sont gardés
// dans le téléphone (IndexedDB, réglage « onboardingDraft ») et repris à la prochaine ouverture (onboarding.js, load).
// Dépendances : aucune (fonction pure, testable sous Node).
// API exportée : ONBOARDING_DRAFT_KEY, ONBOARDING_DRAFT_DAYS, sanitizeOnboardingDraft.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-design-b.mjs.
export const ONBOARDING_DRAFT_KEY = 'onboardingDraft';
// Lot AL (A20-04) : plus long que la pause « Plus tard » (7 jours). Avec 7 jours aussi, le brouillon finissait juste avant le retour de l'encart.
export const ONBOARDING_DRAFT_DAYS = 14;

// Relit un brouillon enregistré sans jamais faire confiance à son contenu :
// langue parmi les trois proposées, mots parmi les six autorisés (3 au maximum), étape 1 à 3.
// Un brouillon de plus de 14 jours est ignoré : le parent repart d'un écran propre.
export function sanitizeOnboardingDraft(draft, wordIds, now = Date.now()) {
  if (!draft || typeof draft !== 'object') return null;
  const at = Number(draft.at) || 0;
  if (!at || at > now + 60000) return null;
  if (now - at > ONBOARDING_DRAFT_DAYS * 86400000) return null;
  const allowed = new Set(Array.isArray(wordIds) ? wordIds : []);
  const lang = ['fr', 'dr', 'ar'].includes(draft.lang) ? draft.lang : 'fr';
  const selection = Array.isArray(draft.selection)
    ? [...new Set(draft.selection.filter((id) => allowed.has(id)))].slice(0, 3)
    : [];
  let step = [1, 2, 3].includes(draft.step) ? draft.step : 1;
  // L'étape 3 n'a de sens qu'avec au moins un mot ; l'étape 2 sans mot reste valable
  // (le parent a choisi sa langue puis fermé l'application).
  if (step === 3 && !selection.length) step = 2;
  return { lang, selection, step };
}
