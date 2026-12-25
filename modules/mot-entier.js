// mot-entier.js — 11.11 : le mot d'une petite image (barre de Parler, « Je montre ») est écrit en entier, sur deux lignes au plus.
// Rôle : choisir où passer à la ligne quand il y a trois mots ou plus (« jouer au » puis « trampoline »). La feuille de style donne ensuite à la
//   carte la largeur de sa plus longue ligne (css/lot-i-coque.css). Avant, toutes les cartes avaient la même largeur, et le mot était coupé.
//   Sur un téléphone de moins de 800 points de haut, le cadre « Ta phrase » est caché : la barre est le seul endroit où l'enfant voit sa phrase.
// Dépendances : util.js (h).
// API exportée : deuxLignes, ecrireEnEntier.
// État partagé : aucun. Journal erreurs : aucun.
// Tests : tools/test-mot-entier.mjs, tools/e2e/mot-entier.spec.mjs.
import { h } from './util.js';

const COURT = 8; // jusqu'à huit lettres, une seule ligne suffit dans la plus petite carte

// Les deux lignes, coupées après un espace ou un trait d'union, la plus longue étant la plus courte possible. null : rien à répartir.
// `minimum` : à partir de combien de mots.
export function deuxLignes(texte, minimum = 3) {
  const entier = String(texte || '').trim();
  const morceaux = entier.match(/[^ -]*-+|[^ -]+ */g) || []; // l'espace insécable (« c'est ? ») ne coupe jamais
  if (entier.length <= COURT || morceaux.length < minimum) return null;
  let meilleure = null;
  for (let i = 1; i < morceaux.length; i += 1) {
    const lignes = [morceaux.slice(0, i).join('').trim(), morceaux.slice(i).join('').trim()];
    const longueur = Math.max(lignes[0].length, lignes[1].length);
    if (!meilleure || longueur < meilleure.longueur) meilleure = { lignes, longueur };
  }
  return meilleure.lignes;
}

// Répartit le mot déjà écrit. Le texte reste le même, espace compris : la voix, le journal et les lecteurs d'écran n'y voient aucune différence.
export function ecrireEnEntier(label) {
  if (!label || label.children.length) return; // amazigh en deux écritures : déjà deux lignes
  const lignes = deuxLignes(label.textContent, label.classList.contains('amz') ? 2 : 3); // en amazigh, le navigateur ne passe pas seul à la ligne (style.css)
  if (!lignes) return;
  const espace = label.textContent.trim() === lignes.join('') ? '' : ' ';
  label.classList.add('entier');
  label.replaceChildren(h('span', { class: 'ligne' }, lignes[0]), espace, h('span', { class: 'ligne' }, lignes[1]));
}
