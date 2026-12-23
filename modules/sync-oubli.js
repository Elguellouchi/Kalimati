// sync-oubli.js — Ce que ce téléphone doit retenir quand sa clé familiale change ou est oubliée (Lot AL, A04).
// Le serveur n'efface une copie que si on lui rend le jeton du premier envoi. Avant, changer ou oublier la clé perdait ce jeton : la copie du
// dossier (A04-05) et les scores de l'étude (A04-09) ne pouvaient plus jamais être retirés, et l'appli disait « Rien à effacer ».
// La clé elle-même n'est jamais gardée ici : seulement le numéro du salon et son jeton, qui servent à effacer, pas à lire.
// Dépendances : ../db.js, ./sync-chiffre.js.
// API exportée : SALONS_KEY, ESSAI_ENVOI_KEY, JETON_ETUDE_KEY, noterEnvoi, dejaEnvoye, garderAncienSalon, salonsEnAttente, oublierSalon, copieRetiree,
//   jetonFamilial, jetonEtude, avantOubli, ACCORD_ETUDE_KEY, ACCORD_ETUDE, accordEtude.
// État partagé : réglages relayPendingErase (liste), cloudSyncTried, clinicalCohortToken. Aucun n'est mis dans une sauvegarde ni dans la synchro.
// Journal erreurs : aucun (l'appelant décide).
// Tests : tools/test-lot-al-a04.mjs.
import * as db from '../db.js';
import { jetonDe, salonDe, sha256Hex } from './sync-chiffre.js';

export const SALONS_KEY = 'relayPendingErase';
export const ESSAI_ENVOI_KEY = 'cloudSyncTried';
export const JETON_ETUDE_KEY = 'clinicalCohortToken';
const DERNIER_ENVOI_KEY = 'cloudSyncLastState';
const ANCIENNE_LIGNE_KEY = 'clinicalCohortOldIdCleaned'; // posé seulement après un vrai envoi à l'étude
// Lot AL (A04-31) : la phrase d'accord ne disait pas tout ce qui part. Elle est complétée ; un accord donné à l'ancienne phrase ne suffit plus.
export const ACCORD_ETUDE_KEY = 'clinicalCohortConsent';
export const ACCORD_ETUDE = 2;
const COHORTE_KEY = 'clinicalCohortOptIn';
export async function accordEtude() {
  const [oui, version] = await Promise.all([db.getSetting(COHORTE_KEY), db.getSetting(ACCORD_ETUDE_KEY)]);
  return { oui: oui === true && version === ACCORD_ETUDE, aRedemander: oui === true && version !== ACCORD_ETUDE };
}
const court = (salon) => String(salon || '').slice(0, 12);

// Juste avant un envoi : même si la réponse se perd, on sait qu'une copie est peut-être au serveur.
export const noterEnvoi = (salon) => db.setSetting(ESSAI_ENVOI_KEY, { at: Date.now(), salon: court(salon) });

// Un envoi a-t-il déjà eu lieu ? Une clé gardée ne le prouve pas : chaque téléphone en avait une dès le premier démarrage (A04-32).
export async function dejaEnvoye(cle = null) {
  const [essai, dernier] = await Promise.all([db.getSetting(ESSAI_ENVOI_KEY), db.getSetting(DERNIER_ENVOI_KEY)]);
  const envoi = dernier?.copieEffacee ? null : dernier; // copie retirée du serveur par ce téléphone (cloud-cohort.js)
  const salons = [essai?.salon, envoi?.roomHash].filter(Boolean).map(court);
  if (cle === null) return salons.length > 0 || Boolean(envoi?.lastSyncAt);
  return Boolean(cle) && salons.includes(court(await salonDe(cle)));
}

export async function salonsEnAttente() {
  const liste = await db.getSetting(SALONS_KEY);
  return Array.isArray(liste) ? liste.filter((salon) => salon && salon.roomHash && salon.writeToken && salon.url) : [];
}
export async function garderAncienSalon({ supabaseUrl: url, supabaseAnonKey: anonKey, familyKey } = {}) {
  if (!familyKey || !url || !(await dejaEnvoye(familyKey))) return false;
  const salon = { url, anonKey, roomHash: await salonDe(familyKey), writeToken: await jetonDe(familyKey), at: Date.now() };
  await db.updateSetting(SALONS_KEY, (liste) => [...(Array.isArray(liste) ? liste : []).filter((ancien) => ancien?.roomHash !== salon.roomHash), salon].slice(-20));
  return true;
}
export const oublierSalon = (roomHash) => db.updateSetting(SALONS_KEY, (liste) => (Array.isArray(liste) ? liste : []).filter((salon) => salon?.roomHash !== roomHash));

// Notre copie n'est plus au serveur. La date du dernier envoi reste : elle est vraie.
export async function copieRetiree() {
  await db.setSetting(ESSAI_ENVOI_KEY, null);
  await db.updateSetting(DERNIER_ENVOI_KEY, (dernier) => (dernier ? { ...dernier, copieEffacee: true } : undefined));
}

// Jeton des scores de l'étude. Les premiers envois (avant le Lot AL) étaient signés avec la clé familiale : cette valeur est alors gardée telle
// quelle, pour toujours. Sinon le jeton est tiré au hasard et ne dépend plus de la clé.
export const jetonFamilial = (familyKey) => sha256Hex(`kalimati-cohort-write-v1:${String(familyKey || '').trim()}`);
export async function jetonEtude(familyKey) {
  const garde = await db.getSetting(JETON_ETUDE_KEY);
  if (typeof garde === 'string' && garde) return garde;
  const jeton = familyKey && (await db.getSetting(ANCIENNE_LIGNE_KEY)) === true ? await jetonFamilial(familyKey)
    : Array.from(crypto.getRandomValues(new Uint8Array(32)), (octet) => octet.toString(16).padStart(2, '0')).join('');
  await db.setSetting(JETON_ETUDE_KEY, jeton);
  return jeton;
}

// À appeler avant de changer ou d'oublier la clé. Si l'écriture rate, l'erreur remonte et la clé n'est pas touchée.
export async function avantOubli(cfg) {
  if (!cfg?.familyKey) return;
  if ((await db.getSetting(ANCIENNE_LIGNE_KEY)) === true) await jetonEtude(cfg.familyKey);
  await garderAncienSalon(cfg);
}
