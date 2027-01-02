// etapes-copie.js — « Copie claire » (01/01/2027) : les étapes d'une sauvegarde, dessinées au même endroit pour la simple et la chiffrée.
// Rôle : l'écran disait « ✅ Sauvegarde prête » alors que rien n'était encore gardé. Un parent s'arrêtait là, et la vieille date restait, sans un mot.
//   Chaque étape dit trois choses : est-ce fini, quel bouton reste à toucher, les photos sont-elles dedans. Le bouton vient juste après la phrase,
//   avant le détail : il ne passe plus sous l'écran. Le ✅ vient seulement à la dernière étape.
// `copie` : { nom, fichier, medias, manque, illisibles, motDePasse, chiffree, application, jours, repere }, la sauvegarde ouverte ou la fiche « commencée »
//   (etat-sauvegarde.js). Ce qui met en garde (des photos manquent, un mot de passe à garder) se lit à CHAQUE étape, la dernière comprise.
// Dépendances : util.js, fichier-donne.js, messages-adultes.js, child-profiles.js, backup.js (ce que fait ce téléphone), etat-sauvegarde.js (le jour).
// API exportée : etapePhotos, etapeGarder, etapeTrouver, etapeReprise, etapeFinie, etapeDateRatee, etapeDite, noteIllisibles, NOTE_JAMAIS, NOTE_MOT_DE_PASSE.
// État partagé : aucun. Chaque fonction rend une liste de morceaux à poser dans une zone.
// Journal erreurs : aucun.
// Tests : tools/test-copie-claire.mjs, tools/e2e/copie-claire.spec.mjs.
import { moyenDeGarder, partageProuve } from '../backup.js';
import { listChildren } from './child-profiles.js';
import { quand } from './etat-sauvegarde.js';
import { boutonsTrouve, nomDuFichier } from './fichier-donne.js';
import { msg } from './messages-adultes.js';
import { h } from './util.js';

// Des phrases entières, chacune dans son morceau : l'écran les traduit une par une (Lot AL, A02-41).
export const NOTE_JAMAIS = 'Jamais dans le fichier : les enregistrements de la voix de l’enfant, le cahier de vie, les séances de mesure, les vidéos modèles, la vidéo du mot de la semaine et les voix amazighes. Ils restent dans ce téléphone.';
export const NOTE_MOT_DE_PASSE = '⚠️ Fichier chiffré : gardez le mot de passe séparément, sinon il est illisible.';
export const noteIllisibles = (nombre) => `⚠️ Photos ou voix illisibles sur ce téléphone, absentes du fichier : ${nombre}.`;

const titre = (texte) => h('span', { class: 'backup-msg' }, texte);
const ligne = (...morceaux) => h('p', { class: 'note' }, ...morceaux);
const bouton = (cle, faire, genre = 'ghost', id = null) => h('button', { type: 'button', class: `btn ${genre}`, ...(id ? { id } : {}), onclick: faire }, msg(cle));
const gestes = (...boutons) => h('div', { class: 'backup-actions' }, boutons);

// Les photos sont-elles dedans ? Avec elles, la prudence aussi : c'est le moment où l'adulte choisit où va le fichier. Sans elles, la phrase dépend de
// `manque`, ce que cette famille a et que ce fichier n'a pas : 'rien' ne dit rien (« Sans les photos » inquiétait une famille qui n'en a aucune).
const EN_ROUTE = { medias: 'sauv_progres_sans', fiche: 'sauv_progres_sans_fiche', rien: null };
const A_LA_FIN = { medias: 'sauv_sans', fiche: 'sauv_sans_fiche', rien: null };
const contenu = (copie, sans = EN_ROUTE[copie.manque || 'medias']) => [copie.medias || sans ? ligne(msg(copie.medias ? 'sauv_note_avec' : sans)) : null,
  copie.medias && copie.illisibles ? ligne(noteIllisibles(copie.illisibles)) : null,
  copie.motDePasse || copie.chiffree ? ligne(NOTE_MOT_DE_PASSE) : null,
  plusieursEnfants() ? ligne(msg('copie_un_enfant')) : null];
const plusieursEnfants = () => { try { return listChildren().length > 1; } catch { return false; } };
// Le détail se déplie : avant, trois notes passaient devant le bouton et le poussaient sous l'écran. Ce qui est déjà dit n'y est pas redit.
function detail(notes = []) {
  const lignes = notes.filter((note) => note && note !== msg('sauv_note_avec') && !/^⚠/.test(note));
  return lignes.length ? h('details', { class: 'copie-detail' }, h('summary', {}, msg('copie_detail')), ...lignes.map((note) => ligne(note))) : null;
}

// Avant de fabriquer le fichier : la famille a des photos ou des voix, et la case est vide. Deux réponses de même poids, aucune choisie d'avance.
// `onFinir` : une autre attendait déjà son dernier geste ; touché par erreur, « Sauvegarder » la cachait sans retour.
export const etapePhotos = ({ onAvec, onSans, onFinir = null }) => [titre(msg('copie_question')), gestes(bouton('copie_avec', onAvec), bouton('copie_sans', onSans)),
  ...(onFinir ? [ligne(msg('copie_commencee')), gestes(bouton('copie_finir', onFinir))] : [])];

// Le fichier est fabriqué, rien n'est gardé. Le nom du bouton dit ce que ce téléphone va faire. `avis` : pourquoi on redemande.
export function etapeGarder({ copie, notes = [], avis = '', id = null, onGarder, onAnnuler }) {
  const partage = moyenDeGarder(copie.fichier) === 'partage';
  return [titre(msg(partage && partageProuve() ? 'copie_un_geste' : 'copie_deux_gestes')),
    avis ? ligne(avis) : null,
    ligne(msg(partage ? 'copie_choisir' : 'copie_telecharger')),
    gestes(bouton(partage ? 'copie_b_choisir' : 'copie_b_telecharger', onGarder, 'primary', id), bouton('copie_annuler', onAnnuler)),
    ...contenu(copie), detail(notes)];
}

// Le fichier est parti. Téléchargé, ou donné à une application d'Android : Kalimati ne sait pas s'il est gardé. L'adulte regarde.
// `repere` : plusieurs enfants, le nom du fichier porte un numéro ; c'est en le cherchant qu'il faut savoir lequel (11.07, réponse 71).
// Quelque chose a été écrit depuis ce fichier (`depasse`, backup-ui.js) : finir l'ancien ferait croire que tout y est. Dit au bouton, et à la fin.
const depuis = ({ depasse }) => (depasse?.() ? ligne(msg('copie_ajouts')) : null);
const numero = ({ repere }) => (repere ? ligne(repere) : null);
export const etapeTrouver = ({ copie, onTrouve, onEncore, onAnnuler }) => [titre(msg('copie_un_geste')),
  ligne(msg(copie.application ? 'copie_appli' : 'donne'), ' ', nomDuFichier(copie.nom)), ligne(msg(copie.application ? 'copie_appli_voir' : 'donne_chercher')),
  boutonsTrouve({ onTrouve, onEncore }), ligne(msg('copie_trouver')), depuis(copie), numero(copie), ...contenu(copie), gestes(bouton('copie_annuler', onAnnuler))]; // dans Progrès, à 320 points, une phrase de plus avant le bouton le coupait

// En revenant : une sauvegarde commencée, pas finie. Trouvée un autre jour, la date écrite est celle du fichier, et c'est dit avant.
export function etapeReprise({ fiche, onTrouve, onRecommencer, onAnnuler }) {
  const jour = { quand: quand(fiche.jours) };
  if (fiche.etape !== 'donnee') return [titre(msg('copie_commencee')), ligne(msg('copie_perdue', jour)), gestes(bouton('copie_recommencer', onRecommencer, 'primary'), bouton('copie_annuler', onAnnuler))];
  return [titre(msg('copie_un_geste')), ligne(msg('copie_reprise', jour), ' ', nomDuFichier(fiche.nom)), ligne(msg(fiche.application ? 'copie_appli_voir' : 'donne_chercher')),
    ligne(fiche.jours ? msg('copie_trouver_date', jour) : msg('copie_trouver')),
    boutonsTrouve({ onTrouve, onEncore: onRecommencer }), depuis(fiche), numero(fiche), ...contenu(fiche), gestes(bouton('copie_annuler', onAnnuler))]; // sinon « pas finie » reste deux semaines
}

// Fini. `manque` : ce que cette famille a et que ce fichier n'a pas ('medias', 'fiche' pour la seule fiche « Sur moi », ou 'rien').
export const etapeFinie = ({ copie, manque = 'rien' }) => [titre(msg('donne_fait')), ...contenu(copie, A_LA_FIN[manque]),
  depuis(copie), !copie.medias && manque === 'medias' ? ligne(msg('copie_garder_aussi')) : copie.depasse?.() ? null : ligne(msg('copie_refaire')), ligne(NOTE_JAMAIS)];
// Le fichier est là, mais la date n'a pas pu s'écrire : sans ces mots, la vieille date restait sous un ✅.
export const etapeDateRatee = ({ copie }) => [titre(msg('copie_date_ratee')), ...contenu(copie)];
// Une seule phrase (annulée, en préparation, mode secours, erreur).
export const etapeDite = (phrase) => [titre(phrase)];
