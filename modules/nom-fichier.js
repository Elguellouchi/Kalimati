// nom-fichier.js — 11.07 (réponse 71) : jamais le prénom de l'enfant dans le nom d'un fichier.
// Le contenu d'une sauvegarde peut être chiffré ; son nom, lui, se lit partout (Drive, messagerie, téléchargements).
// Avec plusieurs enfants sur le téléphone, un numéro d'ordre remplace le prénom : « -enfant-2 », deuxième de la liste « Enfants sur ce
// téléphone ». L'écran dit à l'adulte de qui il s'agit ; au retour, c'est le contenu du fichier qui dit le prénom (restauration.js).
// Dépendances : util.js, child-profiles.js.
// API exportée : numeroEnfant, repereEnfant, dateHeure, nomAffiche, noteRepere.
// État partagé : aucun. Journal erreurs : aucun.
// Tests : tools/test-reponses-c.mjs.
import { dayKey } from './util.js';
import { MAIN_ID, activeChildId, listChildren } from './child-profiles.js';

// Place de l'enfant dans la liste, à partir de 1. 0 = un seul enfant sur ce téléphone : aucun repère à donner.
export function numeroEnfant(id = activeChildId()) {
  const liste = listChildren();
  return liste.length > 1 ? liste.findIndex((child) => child.id === id) + 1 : 0;
}
export const repereEnfant = () => { const n = numeroEnfant(); return n ? `-enfant-${n}` : ''; };

const deux = (n) => String(n).padStart(2, '0');
// « 2026-12-23-14h05 » : deux fichiers du même jour se distinguent.
export const dateHeure = (date = new Date()) => `${dayKey(date)}-${deux(date.getHours())}h${deux(date.getMinutes())}`;

// Le nom montré à l'adulte, dans la page seulement. `prenom` : celui du profil de l'enfant ouvert.
export function nomAffiche(id = activeChildId(), prenom = '') {
  const child = listChildren().find((one) => one.id === id);
  return String(prenom || child?.name || '').trim() || (id === MAIN_ID ? 'Premier enfant' : `Enfant ${numeroEnfant(id) || ''}`.trim());
}
export function noteRepere(prenom = '') {
  const n = numeroEnfant();
  return n ? `Dans le nom du fichier, le numéro ${n} veut dire « ${nomAffiche(undefined, prenom)} ». Le prénom n’y est pas écrit.` : '';
}
