// conseil-photo.js — 01/01/2027 (partie 2, n° 703) : un conseil court, en gris, avant une photo du bain, de la douche, des toilettes ou de l'habillage.
// Rien n'est bloqué : aucun bouton ne change, aucune photo n'est enlevée, la famille reste libre. Là où Kalimati ne propose déjà pas de vraie photo
// (sans-vraie-photo.js), sa phrase reste seule : ce conseil n'y est pas.
// Dépendances : util.js, sans-vraie-photo.js (la règle des mots, la même que « Ma journée »).
// API exportée : CONSEIL_PHOTO (la phrase), conseilPhoto(...textes) → { ligne, suivre(...textes) }.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-partie-2-c.mjs, partie A.
// Utilisé par : editor.js (Parler), visuals.js (la fenêtre de la photo, pour les histoires : stories.js), talk-tools.js (les lieux), cahier-de-vie.js.
import { h } from './util.js';
import { parleDeToilette } from './sans-vraie-photo.js';

export const CONSEIL_PHOTO = 'Conseil : faites la photo sans l’enfant, ou avec l’enfant habillé.';

// Une ligne à poser sous l'image, au-dessus du bouton de la photo. Elle paraît et s'en va avec les mots ; `suivre` est rappelé pendant qu'on écrit.
export function conseilPhoto(...textes) {
  const ligne = h('p', { class: 'note' }, CONSEIL_PHOTO);
  const suivre = (...mots) => { ligne.hidden = !parleDeToilette(...mots); };
  suivre(...textes);
  return { ligne, suivre };
}
