// fichier-donne.js — Lot 1 (v11.18) : la vérité après un fichier « téléchargé ».
// Rôle : le navigateur ne dit jamais à Kalimati si le téléphone a vraiment rangé le fichier, ni où. Avant, l'écran disait « Sauvegarde téléchargée »,
//   « Fichier rangé dans Téléchargements », et datait la sauvegarde. Ici : le nom du fichier, où le chercher, et c'est l'adulte qui dit « Je l'ai trouvé ».
// Dépendances : util.js, deux-touchers.js, messages-adultes.js.
// API exportée : nomDuFichier, lignesDonne, boutonsTrouve.
// État partagé : aucun. Journal erreurs : aucun.
// Tests : tools/test-lot-1-reparations.mjs.
import { sansDoubleToucher } from './deux-touchers.js';
import { h } from './util.js';
import { msg } from './messages-adultes.js';

// Le nom reste tel quel, de gauche à droite, même au milieu d'une phrase arabe.
export const nomDuFichier = (nom) => h('bdi', { class: 'fichier-nom', dir: 'ltr', translate: 'no' }, nom);

// Pour un écran : le nom, où le chercher, puis la suite (« envoyez-le »).
export const lignesDonne = (nom, suite = '') => [h('span', {}, msg('donne'), ' ', nomDuFichier(nom)), msg('donne_chercher'), suite ? msg(suite) : ''];

// « Je l'ai trouvé » : seul ce toucher vaut une sauvegarde faite. « Je ne le trouve pas » : le même fichier repart.
export function boutonsTrouve({ onTrouve, onEncore }) {
  const boutons = [
    h('button', { type: 'button', class: 'btn primary fichier-trouve', onclick: () => onTrouve() }, msg('donne_trouve')),
    h('button', { type: 'button', class: 'btn ghost fichier-encore', onclick: () => onEncore() }, msg('donne_encore')),
  ];
  return sansDoubleToucher(h('div', { class: 'backup-actions' }, boutons)); // T2 : un double toucher sur « Enregistrer le fichier » disait « trouvé »
}
