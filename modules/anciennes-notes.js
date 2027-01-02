// anciennes-notes.js — 01/01/2027 (partie 2, n° 707) : avant cette mise à jour, l'enfant pouvait toucher les boutons de note de dix objectifs. Ses anciennes
// notes restent, rien n'est réécrit ; une phrase le dit à l'adulte, et au professionnel qui reçoit la fiche.
// Le moyen : pour ces dix objectifs, chaque essai neuf dit si le cadenas était ouvert (meta.cadenas). Un essai d'adulte qui ne le dit pas vient d'une version
// d'avant, même s'il revient plus tard d'une vieille sauvegarde ou d'un téléphone pas encore à jour. Aucun calcul ne lit cette marque.
// Dépendances : util.js, db.js, essais-comptes.js, error-log.js.
// API exportée : ANCIENNES_NOTES (la phrase), marqueDuCadenas (aba.js, recordTrial), estAncienneNote, objectifsAnciens, ligneAnciennesNotes.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (essais illisibles : la ligne ne paraît pas).
// Tests : tools/test-partie-2-c.mjs, partie D.
import * as db from '../db.js';
import { h } from './util.js';
import { noteParAdulte } from './essais-comptes.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

export const ANCIENNES_NOTES = 'Avant la mise à jour, l’enfant pouvait toucher ces boutons.';
const OBJECTIFS = new Set(['X.1', 'X.3', 'X.4', 'P.1', 'P.2', 'L.2', 'Y.2', 'A.1', 'A.4', 'E.3']);

// Ce que recordTrial ajoute à l'essai. Cadenas fermé, c'est l'enfant ou l'application qui écrit (le bouton 🚽, un sablier fini) : la marque dit « non ».
const cadenasOuvert = () => typeof document !== 'undefined' && Boolean(document.body?.classList.contains('parent'));
export const marqueDuCadenas = (goalId) => (OBJECTIFS.has(goalId) ? { cadenas: cadenasOuvert() } : {});

// Déjà avant, tout n'était pas une note d'adulte : l'enfant demande avec le bouton 🚽, il fait une étape de « Ma journée », ou le jeu note seul.
const PAR_L_ENFANT = ['bouton', 'planning'];
export const estAncienneNote = (trial) => OBJECTIFS.has(trial?.goalId) && typeof trial.meta?.cadenas !== 'boolean'
  && !PAR_L_ENFANT.includes(trial.meta?.source) && noteParAdulte(trial);
export const objectifsAnciens = (trials) => new Set((Array.isArray(trials) ? trials : []).filter(estAncienneNote).map((t) => t.goalId));

// La ligne de l'écran d'un jeu, pour l'adulte (rating-adult). Rien pour les autres objectifs, ni quand toutes les notes sont neuves.
export function ligneAnciennesNotes(goalId) {
  if (!OBJECTIFS.has(goalId)) return null;
  const ligne = h('p', { class: 'note rating-adult' }, ANCIENNES_NOTES);
  ligne.hidden = true;
  db.getTrialsOf(goalId).then((trials) => { ligne.hidden = !trials.some(estAncienneNote); })
    .catch((error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `anciennes_notes_illisibles:${error?.name || 'error'}`, { module: 'modules/anciennes-notes.js', sev: 'warn' }));
  return ligne;
}
