// carte-d-usine.js — 11.07 (réponses 61 et 62) : la famille a-t-elle touché cette carte ?
// Une carte jamais touchée reçoit le mot et l'image du lexique à chaque application. Une carte touchée garde tout ce qu'elle a.
// Dépendances : data.js, idb-crypto.js, mots-corriges.js.
// API exportée : CHAMPS_POSES, valeursPosees, lireValeursPosees, datesDeLot, motDeLaFamille, aSonMediaOuMasquee, toucheeParLaFamille.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-reponses-p.mjs, tools/test-lexique.mjs, tools/test-lot-al-a06.mjs.
import { foldLegacyAudio, visualKeyOf } from '../data.js';
import { ILLISIBLE } from './idb-crypto.js';
import { MOTS_CORRIGES } from './mots-corriges.js';

// Ce que le lexique écrit sur une carte : le mot dans les trois écritures, l'image et la couleur.
export const CHAMPS_POSES = ['fr', 'dr', 'ar', 'emoji', 'gram'];
const CHAMPS_LIBRES = ['sub', 'sayFr', 'sayAr'];
const CHAMP_DU_MOT = { fr: 'fr', dr: 'drLat', ar: 'drAr', emoji: 'emoji', gram: 'role' };
// Le lexique de la 11.06 écrivait déjà un autre mot que la carte de départ (« Hzin ») : elle prenait ensuite cette carte pour celle de la famille.
const ECRITS_PAR_LE_LEXIQUE = { 'c-emotions-triste': { dr: 'Hazine' } };

const pareil = (a, b) => (a ?? '') === (b ?? '');
// Tout geste de l'adulte sur une carte écrit une date en chiffres ; l'ancienne version du lexique écrivait une date en texte.
// Une synchro ou une restauration date aussi des centaines de cartes, toutes à la même seconde : ces dates-là ne sont pas un geste.
// Le plus grand geste de l'adulte (un palier) change 21 cartes.
const GRAND_LOT = 25;
export function datesDeLot(cards) {
  const nombre = new Map();
  for (const { updatedAt } of cards) if (Number(updatedAt) > 0) nombre.set(updatedAt, (nombre.get(updatedAt) || 0) + 1);
  return new Set([...nombre].filter(([, n]) => n > GRAND_LOT).map(([date]) => date));
}
const dateDeLAdulte = (card, lots) => Number(card.updatedAt) > 0 && !lots?.has(card.updatedAt);

// Les dernières valeurs posées par le lexique, rangées sur la carte de départ (card.lexicon.applied).
export const valeursPosees = (word) => Object.fromEntries(CHAMPS_POSES.map((champ) => [champ, word[CHAMP_DU_MOT[champ]] || '']));
export function lireValeursPosees(brut, texte) {
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return null;
  const posees = Object.fromEntries(CHAMPS_POSES.filter((champ) => typeof brut[champ] === 'string').map((champ) => [champ, texte(brut[champ], champ === 'emoji' ? 32 : 80)]));
  return posees.fr && Object.keys(posees).length === CHAMPS_POSES.length ? posees : null;
}

// Ce qu'un champ a pu recevoir sans la famille. `depart` : le mot de la carte de départ compte aussi.
function vientDeLUsine(card, champ, { usine, word, depart }) {
  if (CHAMPS_LIBRES.includes(champ)) return pareil(card[champ], usine[champ]);
  const connues = [card.lexicon.applied?.[champ], word?.[CHAMP_DU_MOT[champ]], ECRITS_PAR_LE_LEXIQUE[card.id]?.[champ]];
  if (depart || champ === 'emoji' || champ === 'gram') connues.push(usine[champ]);
  if (champ === 'dr' || champ === 'ar') for (const mot of MOTS_CORRIGES) if (mot.id === card.id) connues.push(mot.vers[champ === 'dr' ? 0 : 1]);
  return connues.some((valeur) => valeur !== undefined && pareil(valeur, card[champ]));
}

// Le mot, l'image choisie, la couleur ou le sous-titre viennent de la famille. `usine` : la carte de départ, si elle existe.
// L'éditeur marque la carte (lexicon.customized). La 11.06 posait aussi cette marque, à tort, sur une carte de départ que le lexique venait
// de corriger. La marque ne vaut rien si la carte porte encore ce que le lexique a écrit, et si aucun adulte ne l'a datée.
// Une carte ajoutée par le lexique garde toujours sa marque : c'est elle qui la montre à l'enfant.
export function motDeLaFamille(card, { usine = null, word = null, lots = null } = {}) {
  const lexicon = card?.lexicon;
  if (!usine) return lexicon?.customized === true;
  if (!lexicon?.owned) return lexicon?.customized === true || [...CHAMPS_POSES, 'cat', ...CHAMPS_LIBRES].some((champ) => !pareil(card[champ], usine[champ]));
  const intacte = (depart) => [...CHAMPS_POSES, ...CHAMPS_LIBRES].every((champ) => vientDeLUsine(card, champ, { usine, word, depart }));
  // « Moi » avec le prénom : daté, mais jamais marqué par la 11.06. Après une restauration, sa date est celle de toutes les cartes : la phrase
  // « Je m'appelle… », que le lexique n'écrit jamais, dit encore que la carte est à la famille. Sinon l'enfant perdait son prénom.
  if (lexicon.customized !== true) return CHAMPS_LIBRES.some((champ) => !pareil(card[champ], usine[champ])) || (dateDeLAdulte(card, lots) && !intacte(true));
  if (!intacte(false)) return true;
  return dateDeLAdulte(card, lots) && !(lexicon.applied && CHAMPS_POSES.every((champ) => pareil(card[champ], lexicon.applied[champ])));
}

// Déplacée par l'adulte : datée, et dans une autre case que celle prévue pour ce mot.
const deplacee = (card, word, lots) => dateDeLAdulte(card, lots) && Object.entries(card.positions || {}).some(([taille, place]) => place
  && (word.positions?.[taille]?.row !== place.row || word.positions?.[taille]?.col !== place.col));

// Photo, vidéo ou voix de la famille (même illisible aujourd'hui), ou carte masquée.
export const aSonMediaOuMasquee = (card) => card.hidden === true || Boolean(card[ILLISIBLE] || card.photo || card.video)
  || Object.values(foldLegacyAudio(card).audios).some(Boolean);

// Tout ce qu'une famille peut faire à une carte. `photos` : clés des images partagées. `voix` : cartes avec une voix amazighe de la famille.
// `lots` : voir datesDeLot. Une carte rangée dans un autre dossier est déjà écartée par le plan.
export const toucheeParLaFamille = (card, word, { usine = null, photos = null, voix = null, lots = null } = {}) => motDeLaFamille(card, { usine, word, lots })
  || aSonMediaOuMasquee(card) || Boolean(photos?.has(visualKeyOf(card)) || voix?.has(card.id)) || deplacee(card, word, lots);
