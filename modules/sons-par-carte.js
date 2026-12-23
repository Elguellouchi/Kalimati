// sons-par-carte.js — 11.07 (Aziz, 23/12, mots 1 et 5) : deux cartes écrites pareil en darija, un son pour chacune.
// « جدي » se dit « jeddi » pour Papi et « jdi » pour le chevreau ; « شعر » se dit « ch3er » pour les cheveux et « chi3r » pour la poésie.
// Le texte seul (phrase, consigne) garde le son du mot courant : Papi, cheveux. Le son du chevreau et celui de la poésie ne sortent que pour
// leur carte, ou pour leur mot français dans un jeu. Tant qu'ils ne sont pas livrés (voix/index.json), rien ne change : la carte parle comme avant.
// Dépendances : word-key.js.
// API exportée : SONS_PAR_CARTE, sonReserve, aSonPropre, carteDuMot.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-reponses-w.mjs, tools/test-sons-valides.mjs (liste fermée).
import { normWord } from './word-key.js';

// [identifiant du son et de la carte] : [mot français, mot darija]. Liste fermée : tout autre mot a un seul son, partout.
export const SONS_PAR_CARTE = {
  'w-animaux-chevreau': ['Chevreau', 'جدي'],
  'w-ecole-poesie': ['Poésie', 'شعر'],
};
export const sonReserve = (id) => Object.hasOwn(SONS_PAR_CARTE, id);
// Cette carte a-t-elle son propre son, livré, pour le mot qu'elle porte ? `sons` : les sons darija livrés ({ identifiant: texte }).
export const aSonPropre = (card, sons) => [card?.lexicon?.wordId, card?.wordId, card?.id].some((id) => id && sonReserve(id) && sons[id] === (card.sayAr || card.ar));
// Dans un jeu, le mot vient sans carte : « Chevreau » est dit comme sa carte. Rend null pour tous les autres mots.
export function carteDuMot(mot) {
  const cle = normWord(mot);
  const [id, [fr, ar] = []] = Object.entries(SONS_PAR_CARTE).find(([, [nom]]) => normWord(nom) === cle) || [];
  return id ? { id, fr, ar, audios: {} } : null;
}
