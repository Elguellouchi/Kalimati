// Sauvegarde (cartes, photos, vidéos, voix du parent, essais notés, journaux, routines, dossiers du cabinet, étoiles, réglages) et lecture.
// Les enregistrements de la voix de l'enfant ne sont jamais mis dans la sauvegarde : ils restent dans le téléphone.
// Le cahier de vie, les séances de mesure, les vidéos modèles et les voix amazighes n'y sont pas non plus : l'écran le dit (backup-ui.js).
// Lot AL (A02-07, A02-08, A07-04, A20-02) : format v5. Les fichiers v1 à v4 restent lisibles. La fusion et l'écriture dans le téléphone
// sont dans modules/restauration.js ; la liste des réglages et les règles de fusion, dans modules/donnees-famille.js.
import { blobToDataUrl, dataUrlToBlob } from './media.js';
import { isNativeApp, nativePlatform, nativeSaveFile } from './modules/native-bridge.js'; // Lot V : sauvegarde dans l'appli iOS / Android
import { defaultCards, foldLegacyAudio } from './data.js';
import { isLexicallyCustomized, mergeLexicalCard, sanitizeLexiconMetadata } from './modules/lexique-core.js';
import { retentionCutoff, validateUtteranceLogEntry } from './modules/utterance-log.js';
import { estFichier, estSon, fichierDuSon, fusionnerReglage, phrasesPropres, rangerSons, reglagesValides } from './modules/donnees-famille.js';
import { GRID_SIZES } from './modules/grid-layout.js';
import { dayKey } from './modules/util.js';
import { dateHeure } from './modules/nom-fichier.js';
import { GROS_FICHIER, commeUnFichier, estListe, lireParMorceaux, octetsDuTexte, ouvrirJson } from './modules/lecture-par-morceaux.js'; // 02/01/2027 : une sauvegarde plus longue que le plus long texte possible

// v10.21 (Lot 1) : les voix se gardent par langue dans card.audios[code] ; photo et vidéo gardent leur champ.
const BLOB_FIELDS = ['photo', 'video'];
const FORMATS = ['kalimati-backup-v1', 'kalimati-backup-v2', 'kalimati-backup-v3', 'kalimati-backup-v4', 'kalimati-backup-v5'];
const FORMAT = 'kalimati-backup-v5';
const GRAMS = ['person', 'verb', 'noun', 'adj', 'social'];
// Lot N5 : un fichier de sauvegarde ne transporte jamais la configuration de relais, ni une clé (familiale, locale, praticien).
// Elles se recopient à la main, de téléphone à téléphone.
const NEVER_SAVED = ['cloudSyncConfig', 'cloudSyncLastState', 'familyAesKey', 'supabaseConfig', 'installCount', 'utteranceJournalEnabled',
  'familyEncryptionKey', 'idbFamilyKey', 'idbOldFamilyKeys', 'idbEncryptionMigrated', 'proAuthSession', 'proChildLinkKeys',
  // Lot AL (A04-05, A04-09) : jetons qui effacent une copie du serveur, et mémoire de la dernière synchro.
  'relayPendingErase', 'cloudSyncTried', 'cloudSyncBase', 'syncDeleted', 'clinicalCohortToken', 'clinicalCohortRandomId', 'clinicalCohortToRemove'];
const withoutSecrets = (settings) => Object.fromEntries(Object.entries(settings).filter(([key]) => !NEVER_SAVED.includes(key)));

// v10.11 : sauvegarde facultativement chiffrée par un mot de passe du parent.
// Le fichier reste un simple .json : sur un autre téléphone, Kalimati demande le mot de passe.
const ENCRYPTED_FORMAT = 'kalimati-backup-encrypted-v1';
const BACKUP_KDF = 'PBKDF2-SHA256-310K';
const BACKUP_ITERATIONS = 310000;
export const BACKUP_PASSWORD_MIN = 10;

const bytesToB64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const b64ToBytes = (value) => {
  const bin = atob(String(value || ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
};

async function deriveBackupKey(passphrase, salt, iterations) {
  const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(passphrase).trim()), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptBackupFile(file, passphrase) {
  const clean = String(passphrase || '').trim();
  if (clean.length < BACKUP_PASSWORD_MIN) {
    throw new Error(`Le mot de passe de la sauvegarde doit faire au moins ${BACKUP_PASSWORD_MIN} caractères.`);
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveBackupKey(clean, salt, BACKUP_ITERATIONS);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await file.arrayBuffer());
  const container = {
    format: ENCRYPTED_FORMAT,
    cipher: 'AES-256-GCM',
    kdf: BACKUP_KDF,
    iterations: BACKUP_ITERATIONS,
    exportedAt: new Date().toISOString(),
    originalName: file.name,
    salt: bytesToB64(salt),
    iv: bytesToB64(iv),
    ciphertext: '', // le dernier : il est ajouté dessous
  };
  // 02/01/2027 : le contenu est écrit en plusieurs textes, un multiple de 3 octets chacun. En un seul, il dépassait ce qu'un navigateur sait garder.
  const contenu = [];
  for (let de = 0; de < cipher.byteLength; de += 3145728) contenu.push(bytesToB64(cipher.slice(de, de + 3145728)));
  const name = file.name.replace(/\.json$/i, '') + '-chiffree.json';
  return new File([JSON.stringify(container).slice(0, -2), ...contenu, '"}'], name, { type: 'application/json' });
}

// v9.10 : la sauvegarde se fait en 2 temps, sans bloquer l'écran.
// 1) buildBackupFile prépare le fichier morceau par morceau (l'écran respire entre chaque carte et indique l'avancement).
// 2) deliverBackup le donne au parent : feuille de partage du téléphone (« Enregistrer dans Fichiers », Drive…)
//    ou, à défaut, téléchargement classique. Sur iPhone, le partage exige un nouveau toucher : d'où le 2e bouton.
const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

// ---------- Fichiers (photos, voix, vidéos) ----------
const MAIN_TYPES = { image: 'image/jpeg', audio: 'audio/mpeg', video: 'video/mp4' };
const SIGNATURES = [ // [famille, début du fichier, place du début, type]
  ['image', 'ffd8ff', 0, 'image/jpeg'], ['image', '89504e47', 0, 'image/png'], ['image', '47494638', 0, 'image/gif'],
  ['audio', '1a45dfa3', 0, 'audio/webm'], ['audio', '4f676753', 0, 'audio/ogg'], ['audio', '52494646', 0, 'audio/wav'], ['audio', '66747970', 4, 'audio/mp4'],
  ['video', '1a45dfa3', 0, 'video/webm'], ['video', '66747970', 4, 'video/mp4'],
];
const familyOf = (type) => String(type || '').split('/')[0].toLowerCase();
const isVague = (type) => !type || /^application\/octet-stream/i.test(type);
// Lot AL (A02-15) : un son sans type connu (vide, « octet-stream ») était refusé au retour. On reconnaît le début du fichier.
async function realType(blob, kind) {
  if (familyOf(blob.type) === 'video' && kind === 'audio') return blob.type.replace(/^video/i, 'audio');
  if (!isVague(blob.type)) return blob.type;
  const head = [...new Uint8Array(await blob.slice(0, 12).arrayBuffer())].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const known = SIGNATURES.find(([family, start, at]) => family === kind && head.startsWith(start, at * 2));
  return known ? known[3] : MAIN_TYPES[kind];
}
async function mediaToText(blob, kind) {
  if (!estFichier(blob) || !blob.size) return null;
  const type = await realType(blob, kind);
  return blobToDataUrl(type === blob.type ? blob : new Blob([blob], { type }));
}
const DATA_URL = /^data:([\w.+-]+\/[\w.+-]+)?(?:;[^<>]{0,200}?)?;base64,/i;
function isDataUrl(value, kinds = 'image|audio|video') {
  const match = typeof value === 'string' ? DATA_URL.exec(value.slice(0, 400)) : null;
  return Boolean(match) && (isVague(match[1]) || kinds.split('|').includes(familyOf(match[1])));
}
// Rend le fichier, ou null. `lost` compte les fichiers présents mais illisibles : l'écran le dit au parent.
async function textToMedia(value, kinds, lost) {
  if (!value || (typeof value === 'object' && !Object.keys(value).length)) return null; // {} : son perdu par une ancienne version (A02-07)
  try {
    if (isDataUrl(value, kinds)) {
      const blob = await dataUrlToBlob(value);
      const kind = kinds.split('|')[0];
      if (blob.size) return isVague(blob.type) ? new Blob([blob], { type: await realType(blob, kind) }) : blob;
    }
  } catch { /* fichier abîmé : compté juste après */ }
  lost.count += 1;
  return null;
}
// Remplace, dans une histoire ou une routine, chaque fichier par son texte (ou null si le parent n'inclut pas les photos et les voix).
async function mediaInside(value, includeMedia) {
  if (estSon(value)) return mediaInside(fichierDuSon(value), includeMedia); // 11.19 : une voix rangée en octets
  if (estFichier(value)) return includeMedia ? mediaToText(value, familyOf(value.type) === 'image' ? 'image' : 'audio') : null;
  if (Array.isArray(value)) { const out = []; for (const item of value) out.push(await mediaInside(item, includeMedia)); return out; }
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [key, item] of Object.entries(value)) out[key] = await mediaInside(item, includeMedia);
  return out;
}

async function cardForFile(card, includeMedia) {
  const copy = { ...card };
  if (copy.lexicon) {
    const lexicon = sanitizeLexiconMetadata(copy.lexicon);
    if (lexicon) copy.lexicon = lexicon;
    else delete copy.lexicon;
  }
  for (const field of BLOB_FIELDS) copy[field] = includeMedia ? await mediaToText(card[field], field === 'photo' ? 'image' : 'video') : null;
  // v10.21 (Lot 1) : voix par langue. Les anciens champs audioFr/audioDr restent lus pour les cartes non migrées.
  copy.audios = {};
  for (const [code, blob] of Object.entries(foldLegacyAudio(card).audios)) {
    const voice = includeMedia ? await mediaToText(blob, 'audio') : null;
    if (voice) copy.audios[code] = voice;
  }
  delete copy.audioFr;
  delete copy.audioDr;
  return copy;
}

// v10.5 : includeMedia = false par défaut : aucune photo, vidéo ni voix dans le fichier (elles restent dans le téléphone).
// Lot AL : `scheduleConfigs`, `scheduleLogs` (Ma journée), `followups` (dossiers du cabinet), `rewards` (étoiles et jardin),
// `sceneImages` ([{ id, blob }]) et `childId` (pour ne pas mélanger deux enfants) complètent le fichier.
export async function buildBackupFile({
  cards, trials = [], settings = {}, visuals = [], abcLogs = [], orthoLogs = [], utteranceLogs, includeMedia = false,
  scheduleConfigs = [], scheduleLogs = [], followups = [], rewards = null, sceneImages = [], childId = '', repere = '',
}, onProgress = () => {}) {
  const photos = includeMedia ? visuals.filter((v) => v && v.blob) : [];
  const scenes = includeMedia ? sceneImages.filter((scene) => scene && scene.blob) : [];
  const total = cards.length + photos.length + scenes.length || 1;
  let done = 0;
  const step = async () => { done += 1; onProgress(Math.min(99, Math.round((done / total) * 100))); await pause(); };
  const cleanSettings = await mediaInside(withoutSecrets(settings), includeMedia);
  // Lot L (L4.3) : la fiche « Sur moi » (textes privés, photo) ne part que si le parent
  // joint aussi les photos et les voix. Sinon elle reste dans le téléphone.
  if (!includeMedia) delete cleanSettings.aboutMe;
  const head = { format: FORMAT, exportedAt: new Date().toISOString(), includesMedia: Boolean(includeMedia), trials, settings: cleanSettings, abcLogs, orthoLogs };
  if (childId) head.childId = String(childId);
  if (scheduleConfigs.length) head.scheduleConfigs = await mediaInside(scheduleConfigs, includeMedia);
  if (scheduleLogs.length) head.scheduleLogs = scheduleLogs;
  if (followups.length) head.followups = followups;
  if (rewards) head.rewards = rewards;
  if (Array.isArray(utteranceLogs)) head.utteranceLogs = cleanUtteranceLogs(utteranceLogs);
  // 02/01/2027 : tous les 50 Mo de texte, ce qui est prêt devient un morceau de fichier, que le téléphone peut poser sur son disque. Garder le texte de
  // toutes les vidéos fermait la page. Un petit fichier est fabriqué comme avant ; le contenu, lui, ne change jamais.
  const parts = [];
  let poids = 0;
  const ajouter = (texte) => {
    parts.push(texte);
    poids += texte.length;
    if (poids > GROS_FICHIER) { parts.splice(0, parts.length, new Blob(parts)); poids = 0; }
  };
  ajouter(JSON.stringify(head).slice(0, -1) + ',"cards":[');
  for (let i = 0; i < cards.length; i += 1) {
    ajouter((i ? ',' : '') + JSON.stringify(await cardForFile(cards[i], includeMedia)));
    await step();
  }
  ajouter('],"visuals":[');
  for (let i = 0; i < photos.length; i += 1) {
    const v = photos[i];
    ajouter((i ? ',' : '') + JSON.stringify({ key: v.key, meta: v.meta || {}, ts: v.ts || 0, data: await mediaToText(v.blob, 'image') }));
    await step();
  }
  ajouter('],"sceneImages":[');
  for (let i = 0; i < scenes.length; i += 1) {
    ajouter((i ? ',' : '') + JSON.stringify({ id: scenes[i].id, data: await mediaToText(scenes[i].blob, 'image') }));
    await step();
  }
  ajouter(']}');
  onProgress(100);
  // Lot AL (A02-40) : le jour du téléphone, pas celui de l'heure universelle (la veille entre minuit et 1 h au Maroc).
  // 11.07 (réponse 71) : jamais le prénom. `repere` (« -enfant-2 ») n'est là qu'avec plusieurs enfants sur le téléphone (nom-fichier.js).
  // 02/01/2027 : l'heure aussi. Deux sauvegardes du même jour avaient le même nom : « Remplacer », dans Fichiers, effaçait la première, et avec elle des
  // vidéos que « Stockage » avait déjà retirées du téléphone.
  const maintenant = new Date();
  const name = `kalimati-sauvegarde-${dateHeure(maintenant)}m${String(maintenant.getSeconds()).padStart(2, '0')}${/^-enfant-\d+$/.test(repere) ? repere : ''}.json`;
  return new File(parts, name, { type: 'application/json' });
}

// Ce que ce téléphone va faire d'un fichier : 'partage' (une feuille demande où le garder) ou 'telechargement' (il va tout seul dans le
// téléphone). Le nom du bouton en dépend. Chrome sur Android télécharge : il ne partage pas un fichier .json.
export function moyenDeGarder(file) {
  if (isNativeApp()) return 'partage';
  try { return navigator.canShare && navigator.share && navigator.canShare({ files: [file] }) ? 'partage' : 'telechargement'; } catch { return 'telechargement'; }
}
// Un iPhone dit si la feuille de partage est allée au bout. Android répond « partagé » dès qu'une application s'est ouverte, même si l'adulte
// annule dedans : là, c'est l'adulte qui dit « Je l'ai trouvé ».
export const partageProuve = () => (isNativeApp() ? nativePlatform() !== 'android' : !/Android/i.test(navigator.userAgent || ''));

// Renvoie 'shared', 'downloaded' ou 'cancelled'. Doit être appelée juste après un toucher du parent.
// Lève une erreur si l'application installée n'a pas pu créer le fichier : jamais un faux « réussi » (Lot AL, A02-52).
// `onFeuille` : appelée quand le téléphone prend la main (feuille de partage, téléchargement). Avant, le fichier s'écrit encore.
export async function deliverBackup(file, { title = 'Sauvegarde Kalimati', onFeuille = () => {} } = {}) {
  // Lot V : dans l'application installée depuis un store, les téléchargements de page ne marchent pas.
  // Le fichier part par la feuille de partage du téléphone (Fichiers, Drive, e-mail…).
  if (isNativeApp()) {
    const outcome = await nativeSaveFile(file, { title, onFeuille });
    if (outcome === 'failed') throw new Error('Le téléphone n’a pas pu créer le fichier. Libérez de la place puis réessayez.');
    return outcome === 'shared' ? 'shared' : 'cancelled';
  }
  onFeuille();
  if (moyenDeGarder(file) === 'partage') {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (error) {
      if (error && error.name === 'AbortError') return 'cancelled';
      // Partage refusé par le navigateur : on passe au téléchargement classique.
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // On laisse le temps au téléphone de demander « Télécharger ? » avant de libérer le fichier.
  setTimeout(() => URL.revokeObjectURL(url), 120000);
  return 'downloaded';
}

function isValidCard(card) {
  return card && typeof card.id === 'string' && typeof card.fr === 'string' && typeof card.cat === 'string';
}

const cleanText = (value, max) => String(value ?? '').slice(0, max);
const cleanPos = (value) => (Number.isInteger(value) && value >= 1 && value <= 100 ? value : null);
// Un nom comme « person:constructor » désigne un morceau du navigateur, pas une image : refusé (A18-10).
const cleanKey = (value) => (typeof value === 'string' && /^[\w:.-]{1,80}$/.test(value) && !(value.split(':').pop() in {}) ? value : null);
// Lot 2 : places par taille de grille (2, 3, 4, 5 colonnes). Une sauvegarde v10 sans `positions`
// reste lisible : la migration v11 la complétera au chargement.
function cleanPositions(value) {
  const out = {};
  if (!value || typeof value !== 'object') return out;
  for (const size of [2, 3, 4, 5]) {
    const place = value[String(size)];
    if (!place || typeof place !== 'object') continue;
    const row = cleanPos(place.row);
    const col = cleanPos(place.col);
    if (row && col && col <= size) out[String(size)] = { row, col };
  }
  return out;
}

// ---------- Fusion des cartes ----------
const stampOf = (card) => Number(card.updatedAt) || 0; // le lexique écrit une date en texte : elle ne compte pas comme une modification de l'adulte
const LEXICAL_TEXT = ['fr', 'dr', 'ar', 'sub', 'emoji', 'gram', 'sayFr', 'sayAr'];

// Qui a raison, le téléphone ou le fichier ? La carte modifiée le plus récemment (A02-09). Une carte du fichier sans date prend la date du
// fichier ; mais si c'est la carte d'usine, jamais réglée, elle ne remplace pas celle que la famille a réglée ici.
function localIsNewer(local, incoming, baseline, exportedAt) {
  const untouched = !stampOf(incoming) && baseline && !isLexicallyCustomized(incoming, baseline);
  if (untouched) return stampOf(local) > 0 || isLexicallyCustomized(local, baseline);
  return stampOf(local) > (stampOf(incoming) || exportedAt || Infinity);
}
// Photo, vidéo, voix : le premier choix gagne, l'autre remplit les vides. Une voix n'est jamais retirée.
function mergeMedia(target, first, second) {
  for (const field of BLOB_FIELDS) target[field] = first[field] || second[field] || null;
  const audios = {};
  for (const source of [foldLegacyAudio(second).audios, foldLegacyAudio(first).audios]) {
    for (const [code, blob] of Object.entries(source)) if (blob) audios[code] = blob;
  }
  target.audios = audios;
  delete target.audioFr;
  delete target.audioDr;
  return target;
}
const lacksMedia = (local, incoming) => {
  const mine = foldLegacyAudio(local).audios;
  return BLOB_FIELDS.some((field) => incoming[field] && !local[field])
    || Object.entries(foldLegacyAudio(incoming).audios).some(([code, blob]) => blob && !mine[code]);
};
// Places : sur un téléphone où l'enfant parle déjà, une carte ne bouge pas ; le fichier ne remplit que les tailles sans place. Sur un
// téléphone neuf, les places de départ ne sont pas apprises : celles du fichier (le geste de l'enfant) reviennent (A02-11).
export const placesFromFile = (local, neuf) => neuf && !stampOf(local);
function mergePlaces(target, local, incoming, neuf) {
  const fromFile = placesFromFile(local, neuf) && Object.keys(incoming.positions || {}).length;
  const positions = fromFile ? { ...(local.positions || {}), ...incoming.positions } : { ...(incoming.positions || {}), ...(local.positions || {}) };
  target.positions = positions;
  for (const field of ['gridRow', 'gridCol']) {
    if (fromFile) target[field] = incoming[field] ?? null;
    else if (Object.hasOwn(local, field)) target[field] = local[field];
  }
}

function mergeLexical(local, incoming, neuf) {
  const merged = { ...((incoming.lexicon?.owned && mergeLexicalCard(local, incoming)) || local) };
  const fileIsNewer = stampOf(incoming) > stampOf(local);
  // Le mot réécrit par la famille est dans le fichier, et celui du téléphone est resté d'usine : il revient.
  if (incoming.lexicon?.customized === true && local.lexicon?.customized !== true && !stampOf(local)) {
    for (const field of LEXICAL_TEXT) if (incoming[field]) merged[field] = incoming[field];
  }
  if (fileIsNewer && incoming.hidden === true) merged.hidden = true;
  // Lot AL (A02-10) : la voix, la photo et la vidéo du fichier reviennent aussi sur les mots du lexique ; elles étaient jetées.
  if (lacksMedia(local, incoming) || (fileIsNewer && lacksMedia({}, incoming))) mergeMedia(merged, fileIsNewer ? incoming : local, fileIsNewer ? local : incoming);
  if (placesFromFile(local, neuf)) mergePlaces(merged, local, incoming, neuf);
  return merged;
}

// `neuf` : l'enfant n'a encore rien fait sur ce téléphone (calculé par modules/restauration.js). `exportedAt` : date du fichier.
export function mergeBackupCards(localCards, backupCards, { neuf = false, exportedAt = 0 } = {}) {
  const byId = new Map(localCards.map((card) => [card.id, card]));
  const baselines = new Map(defaultCards().map((card) => [card.id, card]));
  for (const incoming of backupCards) {
    const local = byId.get(incoming.id);
    if (!local) {
      byId.set(incoming.id, incoming);
      continue;
    }
    const family = local.id.startsWith('u-');
    const legacy = local.lexicon?.legacy === true || incoming.lexicon?.legacy === true;
    if (!family && !legacy && (local.lexicon?.owned === true || incoming.lexicon?.owned === true)) {
      byId.set(incoming.id, mergeLexical(local, incoming, neuf));
      continue;
    }
    const mineFirst = localIsNewer(local, incoming, baselines.get(local.id), exportedAt);
    const merged = mineFirst ? { ...incoming, ...local } : { ...local, ...incoming };
    merged.wordId = typeof local.wordId === 'string' && local.wordId ? local.wordId
      : (typeof incoming.wordId === 'string' && incoming.wordId ? incoming.wordId : merged.id);
    if (stampOf(local) || stampOf(incoming)) merged.updatedAt = Math.max(stampOf(local), stampOf(incoming));
    else if (Object.hasOwn(local, 'updatedAt')) merged.updatedAt = local.updatedAt;
    mergePlaces(merged, local, incoming, neuf);
    mergeMedia(merged, mineFirst ? local : incoming, mineFirst ? incoming : local);
    if (legacy) {
      const lexical = incoming.lexicon?.owned ? mergeLexicalCard(local, incoming) : null;
      const source = lexical || local;
      merged.fr = source.fr;
      merged.dr = source.dr;
      merged.ar = source.ar;
      // 11.07 (réponse 61) : un ancien fichier ne remet pas l'ancienne image sur une carte que personne n'a changée.
      if (source.lexicon?.customized !== true && !isLexicallyCustomized(incoming, baselines.get(local.id))) { merged.emoji = source.emoji; merged.gram = source.gram; }
      if (source.lexicon) merged.lexicon = source.lexicon;
      else delete merged.lexicon;
    }
    byId.set(incoming.id, merged);
  }
  return [...byId.values()];
}

// Lot AL (A02-11) : deux cartes sur la même case, l'une cache l'autre. Après une fusion, on retire sa place à la carte la moins
// importante ; assignPositions lui donne ensuite la première case libre. Une carte déjà placée sur un téléphone utilisé ne bouge jamais.
export function separateCards(merged, localCards, backupCards, { neuf = false } = {}) {
  const locals = new Map(localCards.map((card) => [card.id, card]));
  const files = new Map(backupCards.map((card) => [card.id, card]));
  const rank = (card, size) => {
    const local = locals.get(card.id);
    const file = files.get(card.id);
    if (local && stampOf(local) && local.positions?.[size]) return 3;
    const isLocal = local && local.positions?.[size] && !(placesFromFile(local, neuf) && file?.positions?.[size]);
    return Boolean(isLocal) === neuf ? 1 : 2;
  };
  const evicted = new Map();
  for (const size of GRID_SIZES.map(String)) {
    const taken = new Map();
    for (const card of merged) {
      const place = card.positions?.[size];
      if (!place) continue;
      const slot = `${card.cat}|${place.row}:${place.col}`;
      const other = taken.get(slot);
      if (!other) { taken.set(slot, card); continue; }
      const [mine, theirs] = [rank(card, size), rank(other, size)];
      const loser = mine > theirs ? other : card;
      if (mine > theirs) taken.set(slot, card);
      if (mine === theirs && (mine === 3 || (mine === 2 && !neuf))) continue; // déjà ainsi sur ce téléphone : on n'y touche pas
      if (!evicted.has(loser.id)) evicted.set(loser.id, new Set());
      evicted.get(loser.id).add(size);
    }
  }
  if (!evicted.size) return merged;
  return merged.map((card) => {
    if (!evicted.has(card.id)) return card;
    const positions = Object.fromEntries(Object.entries(card.positions).filter(([size]) => !evicted.get(card.id).has(size)));
    return { ...card, positions, gridRow: null, gridCol: null };
  });
}

// La règle de fusion d'un réglage vit dans donnees-famille.js ; l'ancien nom reste pour les appelants et les tests.
export const mergeBackupSetting = fusionnerReglage;

function cleanTrial(raw) {
  if (!raw || typeof raw.id !== 'string' || typeof raw.goalId !== 'string' || !Number.isFinite(raw.ts)) return null;
  if (!['plus', 'prompt', 'minus', 'log'].includes(raw.result)) return null;
  return {
    id: raw.id, goalId: cleanText(raw.goalId, 40), ts: raw.ts, day: cleanText(raw.day, 10), week: cleanText(raw.week, 8),
    result: raw.result, prompt: raw.prompt ? cleanText(raw.prompt, 40) : null,
    item: raw.item === null || raw.item === undefined ? null : cleanText(raw.item, 80),
    meta: raw.meta && typeof raw.meta === 'object' ? JSON.parse(JSON.stringify(raw.meta)) : {},
    intervenant: cleanText(raw.intervenant, 60), environment: cleanText(raw.environment, 60), // un nom long n'est plus coupé au retour
    reinforcer: raw.reinforcer ? cleanText(raw.reinforcer, 60) : null,
  };
}

// Une ligne de journal (ABC ou orthophonie) : un identifiant, une date, et seulement des données simples (pas de fichier).
function cleanLog(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || raw.id.length > 80 || !Number.isFinite(raw.ts)) return null;
  const copy = JSON.parse(JSON.stringify(raw));
  return typeof copy.day === 'string' ? copy : { ...copy, day: dayKey(new Date(copy.ts)) };
}
const cleanLogs = (list) => (Array.isArray(list) ? list.map(cleanLog).filter(Boolean) : []);

function cleanUtteranceLogs(list, date = new Date()) {
  const cutoff = retentionCutoff(date);
  return (Array.isArray(list) ? list : [])
    .map((entry) => validateUtteranceLogEntry(entry))
    // R4/R5 : l'identifiant de séance de mesure ne part jamais dans une sauvegarde. Le journal
    // restauré sur un autre téléphone garde ses mots, mais aucune séance (qui n'est pas sauvegardée).
    .map((entry) => (entry ? { ...entry, session: null } : null))
    .filter((entry) => entry && entry.day >= cutoff);
}

export function mergeUtteranceLogs(localLogs, backupLogs, date = new Date()) {
  const byId = new Map();
  for (const entry of Array.isArray(localLogs) ? localLogs : []) {
    const valid = validateUtteranceLogEntry(entry);
    if (valid) byId.set(valid.id, valid);
  }
  for (const entry of cleanUtteranceLogs(backupLogs, date)) {
    if (!byId.has(entry.id)) byId.set(entry.id, entry);
  }
  return [...byId.values()].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

// ---------- Lecture d'un fichier ----------
const PHOTO_SOURCES = ['arasaac', 'camera', 'gallery', 'editor', 'miroir'];
const isPlain = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const shortId = (value) => typeof value === 'string' && value.length > 0 && value.length <= 80;
const NOT_A_BACKUP = 'Ce fichier n\'est pas une sauvegarde Kalimati.';

async function openEncrypted(parsed, passphrase) {
  if (!String(passphrase || '').trim()) {
    const error = new Error('Cette sauvegarde est chiffrée par un mot de passe. Saisissez-le pour la restaurer.');
    error.needsPassphrase = true;
    throw error;
  }
  const declared = Number(parsed.iterations);
  const iterations = Number.isInteger(declared) && declared >= 100000 && declared <= 2000000 ? declared : BACKUP_ITERATIONS;
  try {
    const salt = b64ToBytes(parsed.salt);
    const iv = b64ToBytes(parsed.iv);
    const key = await deriveBackupKey(passphrase, salt, iterations);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, (await octetsDuTexte(parsed.ciphertext)) || b64ToBytes(parsed.ciphertext));
    return plain.byteLength > GROS_FICHIER ? await lireParMorceaux(commeUnFichier(plain)) : JSON.parse(new TextDecoder().decode(plain));
  } catch {
    const error = new Error('Mot de passe incorrect ou sauvegarde chiffrée abîmée. Vérifiez le mot de passe et le fichier.');
    // Lot 11 (L11-05, LSec-14) : l'appelant sait qu'il faut redemander le mot de passe.
    error.needsPassphrase = true;
    throw error;
  }
}

async function readCard(raw, lost) {
  const card = {
    id: raw.id, wordId: typeof raw.wordId === 'string' && raw.wordId ? raw.wordId.slice(0, 120) : raw.id,
    cat: raw.cat, fr: raw.fr.slice(0, 40), sub: cleanText(raw.sub, 30), dr: cleanText(raw.dr, 40), ar: cleanText(raw.ar, 40),
    emoji: cleanText(raw.emoji, 32), order: Number(raw.order) || 0,
    gram: GRAMS.includes(raw.gram) ? raw.gram : 'noun', hidden: raw.hidden === true,
    gridRow: cleanPos(raw.gridRow), gridCol: cleanPos(raw.gridCol), positions: cleanPositions(raw.positions),
    visualKey: cleanKey(raw.visualKey), sayFr: cleanText(raw.sayFr, 60), sayAr: cleanText(raw.sayAr, 60),
  };
  // Lot AL (A02-09) : la date de la carte revient, pour savoir si celle du téléphone est plus récente.
  if (Number(raw.updatedAt) > 0) card.updatedAt = Number(raw.updatedAt);
  // Lot AL (A18-25) : langue du mot d'une carte venue d'une grille anglaise, espagnole… Sans elle, le mot serait dit avec l'accent français.
  const motRecu = Object.entries(isPlain(raw.i18n) ? raw.i18n : {}).find(([code, mot]) => /^[a-z]{2,3}$/.test(code) && mot === card.fr);
  if (motRecu) card.i18n = { [motRecu[0]]: motRecu[1] };
  card.photo = await textToMedia(raw.photo, 'image|video', lost);
  card.video = await textToMedia(raw.video, 'video|image', lost);
  // v10.21 (Lot 1) : voix par langue ; on relit aussi les anciennes sauvegardes (audioFr/audioDr).
  const voices = { ...(isPlain(raw.audios) ? raw.audios : {}) };
  if (raw.audioFr && !voices.fr) voices.fr = raw.audioFr;
  if (raw.audioDr && !voices.dr) voices.dr = raw.audioDr;
  card.audios = {};
  for (const [code, data] of Object.entries(voices)) {
    const voice = /^[a-z-]{2,8}$/i.test(code) ? await textToMedia(data, 'audio', lost) : null;
    if (voice) card.audios[code] = voice;
  }
  const lexicon = sanitizeLexiconMetadata(raw.lexicon);
  if (lexicon) card.lexicon = lexicon;
  return card;
}

// Histoires : la voix redevient un vrai son. Un ancien fichier contient {} à sa place : la page revient sans voix, et l'histoire est
// lue par la voix du téléphone au lieu de rester muette (Lot AL, A02-07).
async function readStories(list, lost) {
  const out = [];
  for (const story of list) {
    if (!isPlain(story) || !shortId(story.id) || !Array.isArray(story.pages)) continue;
    const pages = [];
    for (const page of story.pages.filter(isPlain)) pages.push({ ...page, audio: await textToMedia(page.audio, 'audio', lost) });
    out.push({ ...story, pages });
  }
  return out;
}

async function readSounds(value, lost) {
  if (Array.isArray(value)) { const out = []; for (const item of value) out.push(await readSounds(item, lost)); return out; }
  if (typeof value === 'string') return /^data:/i.test(value) ? textToMedia(value, 'audio|image', lost) : value;
  if (!isPlain(value)) return value;
  const out = {};
  for (const [key, item] of Object.entries(value)) out[key] = await readSounds(item, lost);
  return out;
}
const isSchedule = (record) => isPlain(record) && shortId(record.id)
  && (record.id !== 'routines' || (Array.isArray(record.routines) && record.routines.every((r) => isPlain(r) && shortId(r.id) && Array.isArray(r.steps))));

// Chaque élément d'une liste, à son tour. Dans un très gros fichier, il est lu maintenant : abîmé, tout le fichier est refusé, comme pour un petit.
async function* chaque(liste) {
  if (Array.isArray(liste)) { yield* liste; return; }
  if (!estListe(liste)) return;
  try { yield* liste; } catch { throw new Error(NOT_A_BACKUP); }
}

async function readPhotos(list, idField, lost) {
  const out = [];
  for await (const raw of chaque(list)) {
    const id = cleanKey(raw && raw[idField]);
    const blob = id ? await textToMedia(raw.data, 'image', lost) : null;
    if (blob) out.push({ raw, id, blob });
  }
  return out;
}

// Rend le contenu contrôlé d'un fichier : { cards, trials, settings, visuals, abcLogs, orthoLogs, utteranceLogs, scheduleConfigs,
// scheduleLogs, followups, rewards, sceneImages, exportedAt, childId, includesMedia, mediasRefuses }. Accepte les formats v1 à v5.
export async function parseBackup(parsed) {
  const version = /^kalimati-backup-v(\d+)$/.exec(String(parsed?.format || ''));
  if (version && !FORMATS.includes(parsed.format)) throw new Error('Cette sauvegarde vient d’une version plus récente de Kalimati. Mettez l’application à jour, puis réessayez.');
  if (!version || !estListe(parsed.cards)) throw new Error(NOT_A_BACKUP);
  const lost = { count: 0 };
  const cards = [];
  for await (const raw of chaque(parsed.cards)) if (isValidCard(raw)) cards.push(await readCard(raw, lost));
  const settings = withoutSecrets(reglagesValides(parsed.settings));
  delete settings.installCount; // Lot T : le compteur d'installations reste propre à chaque téléphone
  if (settings.stories) settings.stories = await readStories(settings.stories, lost);
  if (settings.phrasesJeux) settings.phrasesJeux = phrasesPropres(await rangerSons(await readSounds(settings.phrasesJeux, lost))); // 11.19 : la voix de la famille dans les jeux
  const visuals = (await readPhotos(parsed.visuals, 'key', lost)).map(({ raw, id, blob }) => ({
    // Lot AL (A02-46) : l'origine d'une image revient (un pictogramme ARASAAC peut repartir dans un export de grille).
    // Lot AL (A11-23) : l'ancienne photo commune des mots arabes (clé « obj: ») garde le mot où elle a été posée, sinon elle ne serait plus montrée.
    key: id, blob, ts: Number(raw.ts) || Date.now(),
    meta: { ...(PHOTO_SOURCES.includes(raw.meta?.source) ? { source: raw.meta.source } : {}), ...(id === 'obj:' && raw.meta?.label ? { label: cleanText(raw.meta.label, 80) } : {}) },
  }));
  return {
    cards,
    trials: Array.isArray(parsed.trials) ? parsed.trials.map(cleanTrial).filter(Boolean) : [],
    settings,
    visuals,
    abcLogs: cleanLogs(parsed.abcLogs),
    orthoLogs: cleanLogs(parsed.orthoLogs),
    utteranceLogs: cleanUtteranceLogs(parsed.utteranceLogs),
    scheduleConfigs: await readSounds((Array.isArray(parsed.scheduleConfigs) ? parsed.scheduleConfigs : []).filter(isSchedule), lost),
    scheduleLogs: cleanLogs(parsed.scheduleLogs),
    followups: (Array.isArray(parsed.followups) ? parsed.followups : []).filter((record) => isPlain(record) && shortId(record.code)),
    rewards: isPlain(parsed.rewards) ? parsed.rewards : null,
    sceneImages: (await readPhotos(parsed.sceneImages, 'id', lost)).map(({ id, blob }) => ({ id, blob })),
    exportedAt: Date.parse(parsed.exportedAt) || 0,
    childId: shortId(parsed.childId) ? parsed.childId : '',
    includesMedia: parsed.includesMedia === true,
    mediasRefuses: lost.count,
  };
}

// Rend le fichier ouvert (déchiffré si besoin), sans le contrôler : parseBackup s'en charge.
export async function openBackup(file, passphrase = '') {
  let parsed;
  try { parsed = await ouvrirJson(file); } catch { throw new Error(NOT_A_BACKUP); }
  return parsed && parsed.format === ENCRYPTED_FORMAT ? openEncrypted(parsed, passphrase) : parsed;
}

export async function readBackup(file, passphrase = '') {
  return parseBackup(await openBackup(file, passphrase));
}
