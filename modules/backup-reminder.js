// backup-reminder.js — Lot 1 / Tâche 2 (L1-03) : rappel de sauvegarde, uniquement en mode parent.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : util.js.
// API exportée : joursDuCalendrier, backupAgeDays, backupReminderNeeded, backupReminderElement, BACKUP_REMIND_DAYS, etatSauvegarde, encoreEnAttente, rappelNecessaire, PLUS_TARD_JOURS.
// Lot 1 (1.h) : la seule règle qui dit si une sauvegarde rassure. etat-sauvegarde.js lit le téléphone et écrit les phrases.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-backup-remind.mjs, tools/test-lot-1-sauvegarde.mjs.
// Lot 1 / Tâche 2 (L1-03) : rappel de sauvegarde, uniquement en mode parent.
// Logique pure et sans dépendance lourde : testable sous Node avec un faux DOM.
import { h, btn } from './util.js';

export const BACKUP_REMIND_DAYS = 14;

// Nombre de jours depuis la dernière sauvegarde ; null = jamais sauvegardé sur ce téléphone.
export function backupAgeDays(lastBackupAt, now = Date.now()) {
  return lastBackupAt ? Math.floor((now - lastBackupAt) / 86400000) : null;
}

// Le jour suit le calendrier. Compté par tranches de 24 heures, « aujourd'hui » voulait encore dire hier soir : la famille croyait ses photos du
// matin dans le fichier. Le rappel compte pareil : « il y a 14 jours » et le rappel des 14 jours arrivent ensemble.
const jourDuCalendrier = (ms) => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
export const joursDuCalendrier = (at, now = Date.now()) => (at ? Math.max(0, Math.round((jourDuCalendrier(now) - jourDuCalendrier(at)) / 86400000)) : null);

// Le rappel est nécessaire si l'on n'a jamais sauvegardé ou si la dernière sauvegarde a 14 jours ou plus.
export function backupReminderNeeded(days) {
  return days === null || days >= BACKUP_REMIND_DAYS;
}

// Lot 1 (1.h) : quatre états, et rien d'autre ne décide.
//   jamais    aucune sauvegarde ;
//   complete  les photos et les voix sont dans le dernier fichier, ou dans un autre de moins de 14 jours (`mediasDays`), ou la famille n'en a pas ;
//   sans      le dernier fichier ne les a pas, et cette famille en a (`manque` : 'medias', ou 'fiche' pour la seule fiche « Sur moi ») ;
//   inconnue  la date vient d'une version qui n'écrivait pas le contenu : on dit la date, et rien sur les photos.
// `contenu` : { at, medias, mediasAt }, écrit en même temps que la date `at`. S'il ne va pas avec la date, il ne compte pas.
export function etatSauvegarde({ at, contenu, manque = 'medias', now = Date.now() } = {}) {
  const days = backupAgeDays(at, now);
  const rendu = { etat: 'jamais', days, jours: joursDuCalendrier(at, now), late: backupReminderNeeded(joursDuCalendrier(at, now)), mediasDays: null, mediasJours: null, manque: null };
  if (days === null) return rendu;
  if (!contenu || contenu.at !== at || typeof contenu.medias !== 'boolean') return { ...rendu, etat: 'inconnue' };
  const mediasDays = backupAgeDays(contenu.mediasAt, now);
  const mediasJours = joursDuCalendrier(contenu.mediasAt, now);
  if (contenu.medias || manque === 'rien') return { ...rendu, etat: 'complete' };
  if (mediasJours !== null && !backupReminderNeeded(mediasJours)) return { ...rendu, etat: 'complete', mediasDays, mediasJours };
  return { ...rendu, etat: 'sans', mediasDays, mediasJours, manque };
}

// 01/01/2027 : une sauvegarde commencée, pas finie. Après 14 jours elle ne compte plus : le rappel des 14 jours demande une sauvegarde neuve.
export function encoreEnAttente(fiche, now = Date.now()) {
  const at = Number(fiche?.at) || 0;
  const jours = joursDuCalendrier(at, now);
  return !at || !['prete', 'donnee'].includes(fiche.etape) || backupReminderNeeded(jours) ? null : { ...fiche, jours };
}

// « Plus tard » cache seulement le rappel des photos, une semaine. Le rappel des 14 jours passe toujours, et passe devant.
export const PLUS_TARD_JOURS = 7;
export function rappelNecessaire(etat, { parent, plusTardAt = 0, now = Date.now() } = {}) {
  if (!parent) return null;
  if (etat.late) return 'date';
  if (etat.etat !== 'sans') return null;
  const depuis = now - (Number(plusTardAt) || 0); // négatif si l'heure du téléphone a reculé : le rappel revient
  return depuis >= 0 && depuis < PLUS_TARD_JOURS * 86400000 ? null : 'medias';
}

// Bandeau de rappel, mode parent seulement. Renvoie null quand rien ne doit s'afficher.
// onBackup = action du bouton (équivalent à un clic sur #export). phrase = la date déjà écrite dans la langue ouverte (etat-sauvegarde.js).
export function backupReminderElement({ days, parent, onBackup, phrase } = {}) {
  if (!parent || !backupReminderNeeded(days)) return null;
  const message = phrase ? `${phrase} ` : days === null
    ? '⚠️ Aucune sauvegarde sur ce téléphone. '
    : `⚠️ Dernière sauvegarde il y a ${days} jour${days > 1 ? 's' : ''}. `;
  return h('p', { class: 'backup-reminder note', id: 'backup-reminder', role: 'alert' },
    message,
    btn('Faire une sauvegarde maintenant', () => { if (typeof onBackup === 'function') onBackup(); }, 'primary'));
}
