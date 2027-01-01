// etapes-copie.js — « Copie claire » (01/01/2027) : les étapes d'une sauvegarde, dessinées au même endroit pour la simple et la chiffrée.
// Rôle : l'écran disait « ✅ Sauvegarde prête » alors que rien n'était encore gardé. Un parent s'arrêtait là, et la vieille date restait, sans un mot.
//   Chaque étape dit trois choses : est-ce fini, quel bouton reste à toucher, les photos sont-elles dedans. Le bouton vient juste après la phrase,
//   avant le détail : il ne passe plus sous l'écran. Le ✅ vient seulement à la dernière étape.
// Dépendances : util.js, fichier-donne.js, messages-adultes.js, backup.js (ce que fait ce téléphone), etat-sauvegarde.js (le jour).
// API exportée : etapePhotos, etapeGarder, etapeTrouver, etapeReprise, etapeFinie, etapeDateRatee, etapeDite.
// État partagé : aucun. Chaque fonction rend une liste de morceaux à poser dans une zone.
// Journal erreurs : aucun.
// Tests : tools/test-copie-claire.mjs, tools/e2e/copie-claire.spec.mjs.
import { moyenDeGarder, partageProuve } from '../backup.js';
import { listChildren } from './child-profiles.js';
import { quand } from './etat-sauvegarde.js';
import { boutonsTrouve, nomDuFichier } from './fichier-donne.js';
import { msg } from './messages-adultes.js';
import { h } from './util.js';

const titre = (texte) => h('span', { class: 'backup-msg' }, texte);
const ligne = (...morceaux) => h('p', { class: 'note' }, ...morceaux);
const bouton = (cle, faire, genre = 'ghost', id = null) => h('button', { type: 'button', class: `btn ${genre}`, ...(id ? { id } : {}), onclick: faire }, msg(cle));
const gestes = (...boutons) => h('div', { class: 'backup-actions' }, boutons);
// Avant la fin, un fichier avec les photos demande aussi de la prudence : c'est le moment où l'adulte choisit où il va. Dit une seule fois.
const dedans = (medias, fini = false) => ligne(msg(medias ? (fini ? 'medias_oui' : 'sauv_note_avec') : 'medias_non'));

// Une mise en garde (« ⚠️ … ») se lit tout de suite ; le reste se déplie.
function suite(notes = []) {
  const lignes = notes.filter((note) => note && note !== msg('sauv_note_avec')); // déjà dit, juste au-dessus
  const alertes = lignes.filter((note) => /^⚠/.test(note));
  const detail = lignes.filter((note) => !/^⚠/.test(note));
  return [...alertes.map((note) => ligne(note)),
    detail.length ? h('details', { class: 'copie-detail' }, h('summary', {}, msg('copie_detail')), ...detail.map((note) => ligne(note))) : null];
}
const plusieursEnfants = () => { try { return listChildren().length > 1; } catch { return false; } };

// Avant de fabriquer le fichier : la famille a des photos ou des voix, et la case est vide. Deux réponses de même poids, aucune choisie d'avance.
export const etapePhotos = ({ onAvec, onSans }) => [titre(msg('copie_question')), gestes(bouton('copie_avec', onAvec), bouton('copie_sans', onSans))];

// Le fichier est fabriqué, rien n'est gardé. Le nom du bouton dit ce que ce téléphone va faire. `avis` : pourquoi on redemande.
export function etapeGarder({ fichier, medias, notes = [], avis = '', id = null, onGarder, onAnnuler }) {
  const partage = moyenDeGarder(fichier) === 'partage';
  return [titre(msg(partage && partageProuve() ? 'copie_un_geste' : 'copie_deux_gestes')),
    avis ? ligne(avis) : null,
    ligne(msg(partage ? 'copie_choisir' : 'copie_telecharger')),
    gestes(bouton(partage ? 'copie_b_choisir' : 'copie_b_telecharger', onGarder, 'primary', id), bouton('copie_annuler', onAnnuler)),
    dedans(medias), plusieursEnfants() ? ligne(msg('copie_un_enfant')) : null, ...suite(notes)];
}

// Le fichier est parti. Téléchargé, ou donné à une application d'Android : Kalimati ne sait pas s'il est gardé. L'adulte regarde.
const ouChercher = (nom, application) => (application
  ? [ligne(msg('copie_appli'), ' ', nomDuFichier(nom)), ligne(msg('copie_appli_voir'))]
  : [ligne(msg('donne'), ' ', nomDuFichier(nom)), ligne(msg('donne_chercher'))]);
export const etapeTrouver = ({ nom, application = false, medias, notes = [], onTrouve, onEncore }) => [titre(msg('copie_un_geste')),
  ...ouChercher(nom, application), ligne(msg('copie_trouver')), boutonsTrouve({ onTrouve, onEncore }), dedans(medias), ...suite(notes)];

// En revenant : une sauvegarde commencée, pas finie. `fiche` vient de etat-sauvegarde.js (enAttente).
export function etapeReprise({ fiche, onTrouve, onRecommencer, onAnnuler }) {
  const jour = { quand: quand(fiche.jours) };
  if (fiche.etape !== 'donnee') return [titre(msg('copie_commencee')), ligne(msg('copie_perdue', jour)), gestes(bouton('copie_recommencer', onRecommencer, 'primary'), bouton('copie_annuler', onAnnuler))];
  return [titre(msg('copie_un_geste')), ligne(msg('copie_reprise', jour), ' ', nomDuFichier(fiche.nom)), ligne(msg(fiche.application ? 'copie_appli_voir' : 'donne_chercher')), ligne(msg('copie_trouver')),
    boutonsTrouve({ onTrouve, onEncore: onRecommencer }), dedans(fiche.medias), gestes(bouton('copie_annuler', onAnnuler))]; // sinon « pas finie » reste deux semaines
}

// Fini. `phrase` : ce qui s'est vraiment passé (trouvé dans le téléphone, ou rangé par la feuille de partage).
export const etapeFinie = ({ phrase, medias, notes = [] }) => [titre(phrase), dedans(medias, true), ligne(msg('copie_refaire')), ...suite(notes)];
// Le fichier est là, mais la date n'a pas pu s'écrire : sans ces mots, la vieille date restait sous un ✅.
export const etapeDateRatee = ({ medias }) => [titre(msg('copie_date_ratee')), dedans(medias, true)];
// Une seule phrase (annulée, mode secours, erreur).
export const etapeDite = (phrase) => [titre(phrase)];
