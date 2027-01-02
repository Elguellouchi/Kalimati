// etat-sauvegarde.js — Lot 1 (v11.18, point 1.h) : ce que Kalimati dit de la dernière sauvegarde, partout pareil.
// Rôle : la date était la même avec ou sans les photos. Le lendemain, six écrans rassuraient donc une famille dont les photos et les voix n'étaient
//   dans aucun fichier. Ici : une seule écriture (date ET contenu, ensemble) et une seule lecture. La règle est dans backup-reminder.js.
//   Aucune phrase ne dit « tout est sauvegardé » : la voix de l'enfant, le cahier de vie et les voix amazighes ne vont jamais dans le fichier.
// Dépendances : db.js, backup-reminder.js, donnees-famille.js, idb-crypto.js, scenes.js, messages-adultes.js, intl-format.js, section-i18n.js, error-log.js.
// 01/01/2027 (« copie claire ») : une sauvegarde commencée et pas finie se garde aussi (« backupPending »), avec le geste qui reste. Avant, fermer
//   la feuille de partage ou partir avant « Je l'ai trouvé » laissait l'ancienne date, sans un mot. La date notée est celle où le fichier a été
//   FABRIQUÉ : ce que la famille ajoute ensuite n'est pas dedans.
// 02/01/2027 : « Stockage » effaçait une vidéo sans savoir si elle était dans un fichier. Chaque fichier gardé note maintenant ce qu'il contient :
//   l'empreinte de chaque vidéo de carte, et le numéro de chaque essai (« lastBackupInside »). Aucun mot, aucune image, aucun son n'y est écrit.
// API exportée : contenuDuFichier, empreinteVideo, ceQuiEstGarde, lireEtat, noterSauvegarde, noterCommencee, oublierCommencee, mediasDeLaFamille, aRefaire, remettreAPlusTard, rappelDuMoment, quand, phraseManque, phraseAccueil, phraseBarre, phrasePastille, phraseProgres, phraseDuree, phraseRappel.
// État partagé : les réglages « lastBackupAt », « lastBackupContent », « lastBackupInside », « backupMediaLaterAt » et « backupPending » du téléphone (jamais dans une sauvegarde).
//   Les événements « kalimati-sauvegarde-faite » et « kalimati-sauvegarde-commencee » préviennent les écrans déjà ouverts.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (backup_own_media_read_failed).
// Tests : tools/test-lot-1-sauvegarde.mjs, tools/test-copie-claire.mjs.
import * as db from '../db.js';
import { encoreEnAttente, etatSauvegarde, joursDuCalendrier, rappelNecessaire } from './backup-reminder.js';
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

// ---------- Ce que le dernier fichier gardé contient ----------
// Une vidéo est reconnue par son contenu ET par sa carte : remplacée, reçue d'un autre téléphone, ou posée sur une autre carte, elle n'y est pas.
// Changer le mot, l'image ou la place de la carte ne change rien. null : le téléphone n'a pas pu la lire, donc on ne dira jamais qu'elle est gardée.
export async function empreinteVideo(video) {
  try { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await video.arrayBuffer()))].map((octet) => octet.toString(16).padStart(2, '0')).join(''); } catch { return null; }
}
// Des milliers d'essais : un nombre chacun (FNV-1a), pas son identifiant entier.
const numeroEssai = (id) => { let n = 2166136261; for (const lettre of String(id)) n = Math.imul(n ^ lettre.codePointAt(0), 16777619); return n >>> 0; };
// `options` : ce que collectBackup vient de lire, donc exactement ce qui part dans le fichier.
export async function contenuDuFichier({ cards = [], trials = [], includeMedia = false }) {
  const videos = {};
  for (const card of includeMedia ? cards : []) { const signe = isBlobLike(card.video) && card.video.size ? await empreinteVideo(card.video) : null; if (signe) videos[card.id] = signe; }
  return { videos: includeMedia ? videos : null, essais: Uint32Array.from(trials, (trial) => numeroEssai(trial.id)) };
}
// Pour « Stockage », juste avant d'effacer. `sait` : ce qui n'est pas dans la liste n'est vraiment pas dans le dernier fichier. Faux si un fichier plus
// récent vient d'une version qui ne notait rien : là, on ne sait pas. Une sauvegarde faite sans les photos ne fait pas oublier celle qui les a.
export async function ceQuiEstGarde(now = Date.now()) {
  const [at, contenu, dedans] = await db.getSettings(['lastBackupAt', 'lastBackupContent', 'lastBackupInside']);
  const videos = dedans?.videos || null;
  const essais = dedans?.essais || null;
  const numeros = new Set(essais?.liste || []);
  const jamaisAvecPhotos = !videos && contenu?.at === at && contenu?.medias === false && !contenu?.mediasAt;
  return {
    jamais: !at,
    videos: { a: (id, signe) => Boolean(signe) && videos?.liste?.[id] === signe,
      sait: jamaisAvecPhotos || Boolean(videos && videos.at >= (Number(contenu?.mediasAt) || 0)), jours: joursDuCalendrier(videos?.at, now), motDePasse: Boolean(videos?.motDePasse) },
    essais: { a: (id) => numeros.has(numeroEssai(id)), sait: Boolean(essais && essais.at >= (Number(at) || 0)), jours: joursDuCalendrier(essais?.at, now), motDePasse: Boolean(essais?.motDePasse) },
  };
}

// ---------- Lire et écrire ----------
export async function lireEtat(now = Date.now()) {
  const [at, contenu, plusTardAt, commencee] = await db.getSettings(['lastBackupAt', 'lastBackupContent', 'backupMediaLaterAt', 'backupPending']);
  const etat = etatSauvegarde({ at, contenu, now });
  const enAttente = encoreEnAttente(commencee, now);
  if (etat.etat !== 'sans') return { ...etat, plusTardAt, enAttente };
  // Lecture ratée : on dit ce que le fichier n'a pas. Jamais « tout va bien ».
  const manque = await ceQuiManque().catch(() => { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'backup_own_media_read_failed', { module: 'modules/etat-sauvegarde.js', sev: 'warn' }); return 'medias'; });
  return { ...etatSauvegarde({ at, contenu, manque, now }), plusTardAt, enAttente };
}
// Ce que cette famille a mis à elle : 'medias', 'fiche' ou 'rien'. Une lecture ratée répond 'medias' : on pose la question, on ne choisit pas pour elle.
export const mediasDeLaFamille = () => ceQuiManque().catch(() => 'medias');
// Écrit plus fort : en retard, sans les photos, ou pas finie.
export const aRefaire = (etat) => Boolean(!etat || etat.late || etat.etat === 'sans' || etat.enAttente);

// Appelé quand le fichier est vraiment gardé (« Je l'ai trouvé », ou envoyé). La date et le contenu partent dans la même écriture : l'un sans
// l'autre rassurerait à tort. Des photos illisibles, absentes du fichier : on ne dit rien du contenu. `fabriquee` : quand le fichier l'a été.
// `dedans` : ce que contenuDuFichier a noté en le fabriquant.
export async function noterSauvegarde({ medias, illisibles = 0, dedans = null, motDePasse = false, chiffree = false }, fabriquee = Date.now()) {
  const at = Math.min(fabriquee, Date.now()); // l'heure du téléphone a reculé depuis : une date future aurait fait taire le rappel pendant des mois
  const [dateAvant, avant, commencee, dedansAvant] = await db.getSettings(['lastBackupAt', 'lastBackupContent', 'backupPending', 'lastBackupInside']).catch(() => []);
  const complet = Boolean(medias) && !illisibles;
  const ecrire = { backupPending: Number(commencee?.at) > fabriquee ? commencee : null }; // une autre, commencée depuis, reste à finir
  const ancienne = Number(dateAvant) > at && Number(dateAvant) <= Date.now(); // trouvée après une plus récente : la date ne recule pas
  const mediasAt = Math.max(complet ? at : 0, Number(avant?.mediasAt) || 0) || null;
  if (ancienne) { if (avant && typeof avant === 'object') ecrire.lastBackupContent = { ...avant, mediasAt }; }
  else Object.assign(ecrire, { lastBackupAt: at, lastBackupContent: { at, medias: medias && illisibles ? null : Boolean(medias), mediasAt: complet ? at : Number(avant?.mediasAt) || null } });
  if (dedans) {
    // Chaque liste garde le fichier le plus récent qui l'a. Une plus ancienne trouvée tard ne la remplace pas ; une date future (horloge reculée), si.
    const garder = (quoi) => { const deja = dedansAvant?.[quoi] || null; return !dedans[quoi] || (Number(deja?.at) > at && Number(deja.at) <= Date.now()) ? deja : { at, liste: dedans[quoi], motDePasse: Boolean(motDePasse || chiffree) }; };
    ecrire.lastBackupInside = { videos: garder('videos'), essais: garder('essais') };
  }
  await db.setSettings(ecrire);
  document.dispatchEvent(new CustomEvent('kalimati-sauvegarde-faite', { detail: { at: fabriquee, medias: complet, illisibles: medias ? Number(illisibles) || 0 : 0 } }));
}
// Le fichier est fabriqué (« prete »), ou donné au téléphone (« donnee »), mais l'adulte n'a pas fini. Jamais un prénom ni un mot de passe ici.
const prevenir = (fiche) => document.dispatchEvent(new CustomEvent('kalimati-sauvegarde-commencee', { detail: { fiche } }));
export async function noterCommencee({ at, nom, etape, medias = false, illisibles = 0, motDePasse = false, journal = false, chiffree = false, application = false, dedans = null }) {
  const fiche = { at, nom, etape, medias: Boolean(medias), illisibles, motDePasse: Boolean(motDePasse), journal: Boolean(journal), chiffree: Boolean(chiffree), application: Boolean(application), dedans };
  // Une autre, commencée depuis (la chiffrée, dans Progrès), passe devant : il n'y a qu'une place, et c'est la plus récente qui a tout.
  const [deja] = await db.getSettings(['backupPending']).catch(() => []);
  const plusRecente = Number(deja?.at) > at && Number(deja.at) <= Date.now() ? deja : null;
  if (!plusRecente) await db.setSetting('backupPending', fiche);
  prevenir(plusRecente || fiche);
}
// `at` : celle qu'on annule. Une autre, commencée depuis ailleurs (la chiffrée, dans Progrès), reste à finir.
export async function oublierCommencee(at = null) {
  const [fiche] = await db.getSettings(['backupPending']);
  const autre = at && Number(fiche?.at) > at ? fiche : null;
  if (!autre) await db.setSetting('backupPending', null);
  prevenir(autre);
}
export const remettreAPlusTard = (now = Date.now()) => db.setSetting('backupMediaLaterAt', now);
export const rappelDuMoment = (etat, parent, now = Date.now()) => (parent && etat.enAttente ? 'attente' : rappelNecessaire(etat, { parent, plusTardAt: etat.plusTardAt, now }));

// ---------- Les phrases ----------
// « يومان », « 3 أيام », « 15 يوما », « 100 يوم » : l'arabe change de mot avec le nombre. Une seule règle, pour toutes les phrases d'ici.
const forme = (jours) => { const reste = jours % 100; return reste >= 3 && reste <= 10 ? '_peu' : reste < 3 ? '_cent' : ''; };
const nombre = (jours) => ({ n: formatNumber(jours, getActiveLang()) });
export const quand = (jours) => (jours < 3 ? msg(`sauv_jour_${Math.max(0, jours)}`) : msg(`sauv_jours${forme(jours)}`, nombre(jours)));
const quandCompte = (jours) => (jours === 1 ? msg('sauv_jour_1_compte') : quand(jours)); // le français garde « il y a 1 jour »
const dit = (etat) => etat.jours ?? etat.days; // le jour du calendrier (backup-reminder.js)
const mediasDit = (etat) => etat.mediasJours ?? etat.mediasDays;
const court = (phrase) => phrase.replace(/ jours?$/, ' j'); // le français seul : la pastille est étroite
export const phraseDuree = (jours) => (jours < 3 ? msg(`sauv_duree_${Math.max(1, jours)}`) : msg(`sauv_durees${forme(jours)}`, nombre(jours)));
export const phraseManque = (etat) => {
  if (etat.manque === 'fiche') return msg('sauv_sans_fiche');
  return etat.mediasDays === null ? msg('sauv_sans') : msg('sauv_medias_vieux', { quand: quand(mediasDit(etat)) });
};

// L'accueil de l'adulte : une ligne.
export function phraseAccueil(etat) {
  if (etat.enAttente) return msg('copie_commencee');
  if (etat.etat === 'jamais') return 'Jamais sauvegardé · pensez à sauvegarder';
  if (etat.etat === 'sans' && !etat.late) return phraseManque(etat);
  return dit(etat) === 0 ? 'Sauvegardé aujourd’hui' : msg('sauv_accueil_date', { quand: quandCompte(dit(etat)) });
}

// Réglages parent : la place est là pour dire la date, puis ce qui manque. Son en-tête recopie la même phrase (parent-hub.js).
export function phraseBarre(etat) {
  // L'ancienne date, et pourquoi elle n'a pas changé.
  if (etat.enAttente) return `⚠️ ${etat.etat === 'jamais' ? '' : `${msg('sauv_barre_date', { quand: quandCompte(dit(etat)) })} `}${msg('copie_commencee')}`;
  if (etat.etat === 'jamais') return '⚠️ Jamais sauvegardé sur ce téléphone.';
  const signe = etat.late || etat.etat === 'sans' ? '⚠️' : '✅';
  if (etat.etat === 'sans' && etat.manque === 'fiche') return `${signe} ${msg('sauv_barre_sans_fiche', { quand: quand(dit(etat)) })}`;
  if (etat.etat === 'sans' && etat.mediasDays === null) return `${signe} ${msg('sauv_barre_sans', { quand: quand(dit(etat)) })}`;
  if (etat.mediasDays !== null && mediasDit(etat) > dit(etat)) return `${signe} ${msg('sauv_barre_medias', { quand: quand(dit(etat)), medias: quand(mediasDit(etat)) })}`;
  return dit(etat) === 0 ? '✅ Sauvegardé aujourd’hui.' : `${signe} ${msg('sauv_barre_date', { quand: quandCompte(dit(etat)) })}`;
}

// La pastille du haut : trois mots, elle passe à la ligne à 320 points.
export function phrasePastille(etat) {
  if (etat.enAttente) return msg('copie_pastille');
  if (etat.etat === 'jamais') return 'Sauvegarde · jamais';
  if (etat.etat === 'sans' && !etat.late) return msg('sauv_pastille');
  return dit(etat) === 0 ? 'Sauvegarde · aujourd’hui' : msg('sauv_pastille_date', { quand: court(quandCompte(dit(etat))) });
}

// Le rappel des 14 jours.
export const phraseRappel = (jours) => (jours === null ? 'Jamais sauvegardé sur ce téléphone.' : msg('sauv_rappel_date', { quand: quandCompte(jours) }));

// Progrès : la ligne sous le nombre de jours.
export function phraseProgres(etat) {
  if (etat.enAttente) return msg('copie_progres');
  if (etat.etat === 'jamais') return 'Sauvegarde à faire';
  if (etat.late) return 'À refaire bientôt';
  if (etat.etat !== 'sans') return 'Sauvegarde récente';
  if (etat.manque === 'fiche') return msg('sauv_progres_sans_fiche');
  return msg(etat.mediasDays === null ? 'sauv_progres_sans' : 'sauv_progres_medias');
}
