// profil.js — L'assistant de bienvenue ou « Progrès ➜ Profil » remplissent le profil, qui reste dans le téléphone.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : aucune.
// API exportée : PROFIL, NEUTRAL.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
// v10.10 : version neutre. Aucun prénom ni lieu n'est écrit dans le code.
// L'assistant de bienvenue ou « Progrès ➜ Profil » remplissent le profil, qui reste dans le téléphone.
export const PROFIL = {
  name: '', age: '', father: '', mother: 'Maman', sister: '', city: '', psy: '', period: '',
};

// Libellés neutres quand le profil est vide.
export const NEUTRAL = { name: 'Mon enfant', sister: 'Sœur / Frère', psy: 'Thérapeute' };
