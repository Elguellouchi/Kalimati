// etat-sauvegarde.js — Lot 1 (v11.18, point 1.h) : ce que Kalimati dit de la dernière sauvegarde, partout pareil.
// Rôle : la date était la même avec ou sans les photos. Le lendemain, six écrans rassuraient donc une famille dont les photos et les voix n'étaient
//   dans aucun fichier. Ici : une seule écriture (date ET contenu, ensemble) et une seule lecture. La règle est dans backup-reminder.js.
//   Aucune phrase ne dit « tout est sauvegardé » : la voix de l'enfant, le cahier de vie et les voix amazighes ne vont jamais dans le fichier.
// Dépendances : db.js, backup-reminder.js, donnees-famille.js, idb-crypto.js, scenes.js, messages-adultes.js, intl-format.js, section-i18n.js, error-log.js.
// API exportée : lireEtat, noterSauvegarde, remettreAPlusTard, rappelDuMoment, phraseManque, phraseAccueil, phraseBarre, phrasePastille, phraseProgres, phraseDuree, phraseRappel.
// État partagé : les réglages « lastBackupAt », « lastBackupContent » et « backupMediaLaterAt » du téléphone (jamais dans une sauvegarde).
//   L'événement « kalimati-sauvegarde-faite » prévient les écrans déjà ouverts.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (backup_own_media_read_failed).
// Tests : tools/test-lot-1-sauvegarde.mjs.
import * as db from '../db.js';
import { etatSauvegarde, rappelNecessaire } from './backup-reminder.js';
import { EXPORTED_SETTINGS, contientFichier } from './donnees-famille.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { isBlobLike, isEnvelope, sensitiveValues } from './idb-crypto.js';
import { formatNumber } from './intl-format.js';
import { msg } from './messages-adultes.js';
import { cleanScenes, sceneImageKey } from './scenes.js';
import { getActiveLang } from './section-i18n.js';

// ---------- Ce qui serait perdu ----------
// Une photo, une vidéo ou une voix mise par la famille. Les images et les voix livrées avec Kalimati n'en sont pas, ni les pictogrammes ARASAAC
// téléchargés d'un coup : ils reviennent quand on veut. Rien n'est déchiffré, et on s'arrête au premier fichier trouvé.
const plein = (value) => isBlobLike(value) || isEnvelope(value);
const carteAElle = (card) => [...sensitiveValues('cards', card), card?.audioFr, card?.audioDr].some(plein);
const photoAElle = (photo) => plein(photo?.blob) && photo.meta?.source !== 'arasaac';

// 'medias' : des photos ou des voix. 'fiche' : seulement la fiche « Sur moi », qui voyage avec elles. 'rien' : rien ne manque à cette famille.
async function chercher() {
  if (await db.auMoinsUne('cards', carteAElle) || await db.auMoinsUne('visual_overrides', photoAElle) || await db.auMoinsUne('schedule_config', contientFichier)) return 'medias';
  const reglages = await db.getSettings([...EXPORTED_SETTINGS, 'aboutMe']);
  if (reglages.some(contientFichier)) return 'medias';
  const scenes = cleanScenes(reglages[EXPORTED_SETTINGS.indexOf('visualScenes')]).map((scene) => sceneImageKey(scene.id));
  if (scenes.length && (await db.getSettings(scenes)).some(plein)) return 'medias';
  return Object.values(reglages.at(-1) || {}).some((value) => typeof value === 'string' && value.trim()) ? 'fiche' : 'rien';
}
let enCours = null; // l'accueil, la barre et le rappel demandent en même temps : une seule lecture
const ceQuiManque = () => {
  enCours = enCours || chercher().finally(() => { enCours = null; });
  return enCours;
};

// ---------- Lire et écrire ----------
export async function lireEtat(now = Date.now()) {
  const [at, contenu, plusTardAt] = await db.getSettings(['lastBackupAt', 'lastBackupContent', 'backupMediaLaterAt']);
  const etat = etatSauvegarde({ at, contenu, now });
  if (etat.etat !== 'sans') return { ...etat, plusTardAt };
  // Lecture ratée : on dit ce que le fichier n'a pas. Jamais « tout va bien ».
  const manque = await ceQuiManque().catch(() => { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'backup_own_media_read_failed', { module: 'modules/etat-sauvegarde.js', sev: 'warn' }); return 'medias'; });
  return { ...etatSauvegarde({ at, contenu, manque, now }), plusTardAt };
}

// Appelé quand le fichier est vraiment gardé (« Je l'ai trouvé », ou envoyé). La date et le contenu partent dans la même écriture : l'un sans
// l'autre rassurerait à tort. Des photos illisibles, absentes du fichier : on ne dit rien du contenu.
export async function noterSauvegarde({ medias, illisibles = 0 }, now = Date.now()) {
  const avant = await db.getSetting('lastBackupContent').catch(() => null);
  const complet = Boolean(medias) && !illisibles;
  await db.setSettings({ lastBackupAt: now, lastBackupContent: { at: now, medias: medias && illisibles ? null : Boolean(medias), mediasAt: complet ? now : Number(avant?.mediasAt) || null } });
  document.dispatchEvent(new CustomEvent('kalimati-sauvegarde-faite'));
}
export const remettreAPlusTard = (now = Date.now()) => db.setSetting('backupMediaLaterAt', now);
export const rappelDuMoment = (etat, parent, now = Date.now()) => rappelNecessaire(etat, { parent, plusTardAt: etat.plusTardAt, now });

// ---------- Les phrases ----------
// « يومان », « 3 أيام », « 15 يوما », « 100 يوم » : l'arabe change de mot avec le nombre. Une seule règle, pour toutes les phrases d'ici.
const forme = (jours) => { const reste = jours % 100; return reste >= 3 && reste <= 10 ? '_peu' : reste < 3 ? '_cent' : ''; };
const nombre = (jours) => ({ n: formatNumber(jours, getActiveLang()) });
const quand = (jours) => (jours < 3 ? msg(`sauv_jour_${Math.max(0, jours)}`) : msg(`sauv_jours${forme(jours)}`, nombre(jours)));
const quandCompte = (jours) => (jours === 1 ? msg('sauv_jour_1_compte') : quand(jours)); // le français garde « il y a 1 jour »
const court = (phrase) => phrase.replace(/ jours?$/, ' j'); // le français seul : la pastille est étroite
export const phraseDuree = (jours) => (jours < 3 ? msg(`sauv_duree_${Math.max(1, jours)}`) : msg(`sauv_durees${forme(jours)}`, nombre(jours)));
export const phraseManque = (etat) => {
  if (etat.manque === 'fiche') return msg('sauv_sans_fiche');
  return etat.mediasDays === null ? msg('sauv_sans') : msg('sauv_medias_vieux', { quand: quand(etat.mediasDays) });
};

// L'accueil de l'adulte : une ligne.
export function phraseAccueil(etat) {
  if (etat.etat === 'jamais') return 'Jamais sauvegardé · pensez à sauvegarder';
  if (etat.etat === 'sans' && !etat.late) return phraseManque(etat);
  return etat.days === 0 ? 'Sauvegardé aujourd’hui' : msg('sauv_accueil_date', { quand: quandCompte(etat.days) });
}

// Réglages parent : la place est là pour dire la date, puis ce qui manque. Son en-tête recopie la même phrase (parent-hub.js).
export function phraseBarre(etat) {
  if (etat.etat === 'jamais') return '⚠️ Jamais sauvegardé sur ce téléphone.';
  const signe = etat.late || etat.etat === 'sans' ? '⚠️' : '✅';
  if (etat.etat === 'sans' && etat.manque === 'fiche') return `${signe} ${msg('sauv_barre_sans_fiche', { quand: quand(etat.days) })}`;
  if (etat.etat === 'sans' && etat.mediasDays === null) return `${signe} ${msg('sauv_barre_sans', { quand: quand(etat.days) })}`;
  if (etat.mediasDays !== null && etat.mediasDays > etat.days) return `${signe} ${msg('sauv_barre_medias', { quand: quand(etat.days), medias: quand(etat.mediasDays) })}`;
  return etat.days === 0 ? '✅ Sauvegardé aujourd’hui.' : `${signe} ${msg('sauv_barre_date', { quand: quandCompte(etat.days) })}`;
}

// La pastille du haut : trois mots, elle passe à la ligne à 320 points.
export function phrasePastille(etat) {
  if (etat.etat === 'jamais') return 'Sauvegarde · jamais';
  if (etat.etat === 'sans' && !etat.late) return msg('sauv_pastille');
  return etat.days === 0 ? 'Sauvegarde · aujourd’hui' : msg('sauv_pastille_date', { quand: court(quandCompte(etat.days)) });
}

// Le rappel des 14 jours.
export const phraseRappel = (jours) => (jours === null ? 'Jamais sauvegardé sur ce téléphone.' : msg('sauv_rappel_date', { quand: quandCompte(jours) }));

// Progrès : la ligne sous le nombre de jours.
export function phraseProgres(etat) {
  if (etat.etat === 'jamais') return 'Sauvegarde à faire';
  if (etat.late) return 'À refaire bientôt';
  if (etat.etat !== 'sans') return 'Sauvegarde récente';
  if (etat.manque === 'fiche') return msg('sauv_progres_sans_fiche');
  return msg(etat.mediasDays === null ? 'sauv_progres_sans' : 'sauv_progres_medias');
}
