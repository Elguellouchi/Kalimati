// images-mots.js — Lot AN : chaque mot du lexique montre son propre dessin, jamais celui de sa catégorie.
// Avant, 936 mots portaient l'emoji de leur catégorie, et 771 cartes montraient la même image que beaucoup d'autres :
// « Lumière » montrait une baignoire. La liste assets/images-mots.json donne un dessin à chaque mot ; elle est fabriquée
// par tools/images-lexique.mjs à partir de lexique/images-lexique.csv, relu mot par mot.
// Aucune carte rangée dans le téléphone n'est changée : seul le dessin affiché change. Une carte où la famille a choisi
// une photo ou un autre emoji garde son image (réponse 61 d'Aziz).
// Dépendances : aucune.
// API exportée : EMOJI_CATEGORIE, cleDuLexique, dessinDuMot.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-an.mjs.

// L'emoji de catégorie que le lexique pose sur ses mots : il veut dire « pas d'image choisie ».
export const EMOJI_CATEGORIE = Object.freeze({
  base: '🙋', manger: '🍽️', boire: '🥤', jouer: '🧸', actions: '🏃', personnes: '👨‍👩‍👧', besoins: '🛁', emotions: '😊', decrire: '📏', lieux: '🏠',
  animaux: '🐾', corps: '🖐️', vetements: '👕', maison: '🏡', ecole: '🎒', temps: '⏰', nature: '🌳', transport: '🚌', metiers: '🧑‍🔧', hygiene: '🧼',
  nombres: '🔢', outils: '🔨',
});
// Ce que les écrans mettent quand une carte n'a pas d'emoji.
const VIDES = new Set(['', '❔', '📷']);
const nu = (emoji) => String(emoji || '').replace(/\uFE0F/g, '');

// Numéro du mot dans le lexique, sans « w- » ni « c- ». `slug` : le mot écrit sur la carte (slugKey de visuals.js).
// Rend '' pour une carte créée par la famille, et pour une carte du lexique où la famille a écrit un autre mot
// (« Chien » devenu « Lapin » ne doit pas montrer un chien).
export function cleDuLexique(item, slug) {
  const id = String(item?.lexicon?.wordId || item?.wordId || item?.id || '');
  const mot = /^[wc]-([a-z]+)-(.+)$/.exec(id);
  if (!mot) return '';
  const intacte = item.lexicon?.owned === true && item.lexicon.customized !== true;
  return intacte || slug === mot[2] ? id.slice(2) : '';
}

// Le dessin d'un mot : { fichier, emoji }, ou null (mot inconnu, ou emoji choisi par la famille).
// `liste` : assets/images-mots.json. `emoji` est vide quand aucun emoji ne dit juste ce mot.
export function dessinDuMot(liste, mot, emojiDeLaCarte) {
  if (!mot || !liste || !Object.hasOwn(liste, mot)) return null;
  const [fichier, emoji = ''] = String(liste[mot]).split('|');
  const pose = nu(emojiDeLaCarte);
  const duLexique = VIDES.has(pose) || pose === nu(EMOJI_CATEGORIE[mot.slice(0, mot.indexOf('-'))]) || (emoji && pose === nu(emoji));
  return duLexique && fichier ? { fichier, emoji } : null;
}
