// lexique-forms-data.js — formes darija (pluriel, passé) du lexique : colonnes CSV, extraction et contrôles.
// v10.66 (Lot 16, L16-02) : module créé pour garder lexique-core.js sous 800 lignes.
// Dépendances : aucune.
// API exportée : FORM_COLUMNS, wordForms, hasForms, sanitizeForms, formProblems.
// État partagé : aucun.
// Journal erreurs : aucun (les problèmes sont renvoyés à l'appelant).
// Tests : tools/test-lexique.mjs (groupes 4, 6 et 26).

export const FORM_COLUMNS = ['dr_lat_pluriel', 'dr_lat_passe', 'dr_ar_pluriel', 'dr_ar_passe'];

// Formes facultatives d'un mot : pluriel et passé, en lettres latines et arabes.
export function wordForms(word) {
  return {
    pluralLat: word.drLatPluriel || '',
    pastLat: word.drLatPasse || '',
    pluralAr: word.drArPluriel || '',
    pastAr: word.drArPasse || '',
  };
}

export function hasForms(forms) {
  return Boolean(forms && (forms.pluralLat || forms.pastLat || forms.pluralAr || forms.pastAr));
}

// Nettoie les formes relues depuis une sauvegarde ; `clean` est le nettoyeur de texte du cœur.
export function sanitizeForms(raw, clean) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
  return {
    pluralLat: clean(source?.pluralLat, 40),
    pastLat: clean(source?.pastLat, 40),
    pluralAr: clean(source?.pluralAr, 40),
    pastAr: clean(source?.pastAr, 40),
  };
}

// Contrôle chaque forme comme les autres textes (taille maximale, noms interdits).
// `textProblem(value, names)` vient du cœur pour éviter une dépendance circulaire.
export function formProblems(values, textProblem, names) {
  const problems = [];
  for (const field of FORM_COLUMNS) {
    const value = values[field] || '';
    if (Array.from(value).length > 40) problems.push({ field, reason: 'texte_trop_long' });
    const problem = textProblem(value, names);
    if (problem) problems.push({ field, reason: problem });
  }
  return problems;
}
