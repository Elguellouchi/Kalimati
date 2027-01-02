// Fichier : modules/cloud-sync.js
// Rôle : synchro Zero-Knowledge AES-256-GCM entre adultes (Supabase) — configuration, paquet, lecture et envoi.
// Version : v10.62 (Lot 17) — cohorte clinique et écran de synchro déplacés dans cloud-cohort.js.
// Lot AL (A04) : le chiffrement vit dans sync-chiffre.js, les règles de fusion dans sync-fusion.js, la question d'un lien dans sync-lien.js, ce
// qu'on garde quand la clé change dans sync-oubli.js. Ici : lire, écrire, envoyer.
// Règle : rien de local n'est perdu ; en cas de doute, les deux versions restent.
// Dépendances : db.js, data.js, aba.js, media.js, network-policy.js, net-fetch.js, lexique-core.js, donnees-famille.js, sync-chiffre.js, sync-fusion.js, sync-lien.js, sync-oubli.js, error-log.js.
// API exportée : DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_PUBLISHABLE_KEY, TRIAL_CLOUD_MESSAGE, isTrial, cloudAllowed, cloudRefusal, LAST_SYNC_KEY, LAST_FAILURE_KEY, COHORT_OPTIN_KEY, supabaseFetch, phraseServeur, getUnifiedAtecList, captureMagicKeyFromUrl, initCloudSyncFromUrlAndAuto, buildLocalSyncPayload, mergeRemoteSyncPayload, mergeSyncedSetting, getCloudSyncConfig, saveCloudSyncConfig, salonExiste, syncNowWithTeam, arreterSynchro ; et, venus de sync-chiffre.js : sha256Hex, PBKDF2_ITERATIONS, SYNC_KEY_MIN_LENGTH, encryptSyncBundle, decryptSyncBundle, generateSyncPassphrase, familyKeyProblem, cleFacile.
// État partagé : la synchro en cours (une seule à la fois) et la clé d'un lien en attente ; réglages IndexedDB (cloudSyncConfig, cloudSyncLastState,
//   cloudSyncLastFailure, cloudSyncBase : ce que ce téléphone a envoyé la dernière fois, syncDeleted : les suppressions).
// Journal : LOG_TYPES.JS_RUNTIME (refus essai, échecs réseau). Tests : tools/test-sync-zero-knowledge.mjs, tools/test-trial-cloud.mjs, tools/test-lot-al-a04.mjs.
// ☁️ Synchronisation Cloud Zero-Knowledge (AES-256-GCM) entre les parents, l'AVS et l'orthophoniste / la psychologue
// + 📊 Cohorte Clinique Longitudinale Pseudonymisée (T0, T+90, T+180 — ATEC, LME/MLU, autonomie ABA & réduction des crises ABC).
//
// Version v10.2 Finale (pré-configurée avec le projet Supabase public de Kalimati) :
// 1. URL Supabase et clé publique `sb_publishable_...` pré-remplies par défaut : aucun réglage technique à taper sur les téléphones
//    de chaque membre de l'équipe (seule la clé secrète familiale AES-256 `KALI-SYNC-...` ou le lien `#key=` est nécessaire).
// 2. Support natif des nouvelles clés Supabase `sb_publishable_...` (en-tête `apikey` sans erreur JWT) et des clés JWT `eyJ...`.
// 3. Synchronisation automatique en arrière-plan (Wi-Fi / réseau) + fusion CRDT sans perte.
// 4. Collecte longitudinale automatisée T0 / T+90 / T+180 vers `kalimati_clinical_cohort` (avec opt-in Loi 09-08 CNDP).
import * as db from '../db.js';
import { defaultCards } from '../data.js';
import { clinic } from './aba.js';
import { blobToDataUrl } from '../media.js';
import { isTeamMode, requireTeamMode } from './network-policy.js';
import { fetchWithTimeout as lireAvecDelai } from './net-fetch.js';
import { sanitizeLexiconMetadata } from './lexique-core.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import './storage.js';
import { fusionnerRoutines, pareil, reglagesValides, sansFichiers } from './donnees-famille.js';
import { sha256Hex, PBKDF2_ITERATIONS, SYNC_KEY_MIN_LENGTH, encryptSyncBundle, decryptSyncBundle, generateSyncPassphrase, familyKeyProblem, cleFacile, nouvelleCleProblem, normaliserCle, salonDe } from './sync-chiffre.js';
import { alleger, cleAtec, corrigerDates, daterReglages, empreinteHistoire, enSons, enTextes, fichiersDe, fusionnerAtec, fusionnerCartes, fusionnerJournal, garnirCarte, histoiresPropres, histoiresRecues, horloge, mediasARetransmettre, mediasDuPaquet, nettoyerTraces, PAQUET_MAX, photoDejaPartie, photosParties, porteUneVoix, poserVoix, quand, reglageRecu, reunirTraces, suppressionsDepuis, tailleDuPaquet, voixDes } from './sync-fusion.js';
import { lireCleDuLien, recevoirLien } from './sync-lien.js';
import { accordEtude, avantOubli, noterEnvoi } from './sync-oubli.js';

export { sha256Hex, PBKDF2_ITERATIONS, SYNC_KEY_MIN_LENGTH, encryptSyncBundle, decryptSyncBundle, generateSyncPassphrase, familyKeyProblem, cleFacile };

export const DEFAULT_SUPABASE_URL = 'https://ytemnsbigymgvogarzzp.supabase.co';
export const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_8jLXfni_FP6x_NAqGKiRMQ_E3aOkKSV';

const noter = (code, sev = 'warn') => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/cloud-sync.js', sev });
export const TRIAL_CLOUD_MESSAGE = 'Version d’essai : synchronisation et cohorte désactivées. Les données restent sur cet appareil.';
export const isTrial = () => globalThis.KalimatiStorage.isTrial();
export const cloudAllowed = () => isTeamMode() && !isTrial();

export function cloudRefusal() {
  noter('cloud_blocked_trial', 'info');
  return new Error(TRIAL_CLOUD_MESSAGE);
}

const SYNC_SETTINGS_KEY = 'cloudSyncConfig';
export const LAST_SYNC_KEY = 'cloudSyncLastState';
export const LAST_FAILURE_KEY = 'cloudSyncLastFailure';
export const COHORT_OPTIN_KEY = 'clinicalCohortOptIn';
const BASE_KEY = 'cloudSyncBase';
const TRACES_KEY = 'syncDeleted';
// Lot AL (A04-10) : ni la taille de la grille (cols) ni le toucher adapté (touch) : ce sont des choix pour CET appareil. Un ancien paquet qui
// les porte est ignoré.
const SHARED_SETTING_KEYS = [
  'toiletReminder', 'levels', 'stories',
  'atec_history', 'atecHistory', 'aacHistory',
  'visualStyle', 'hideFriends', 'friendsAlbum', 'childGender',
  'onlyReviewed', 'emojiSkinTone',
  'carnetJour', 'focusGoals', 'pinnedTips', // Lot X
  'kidShortcuts', // Lot AL (A20-16) : un téléphone qui a déjà ses raccourcis les garde ; sinon ceux reçus apparaissent tout de suite
  'goalsReached', // 11.07 (réponse 48) : les dates « Atteint le… », réunies sans en perdre
  'toiletRappels', // 01/01/2027 : le compte des rappels des toilettes, réuni jour par jour
  'obfGrids', // Lot AL (A18-15) : le nom et le dessin des dossiers importés, sans eux leurs cartes arrivent dans un dossier inconnu
];
// La version 11.06 remplace ces réglages sans regarder : les niveaux et les mots gagnés sur son téléphone depuis sa dernière synchro étaient
// perdus. Ils voyagent dans `suite`, qu'elle ignore ; elle garde les siens, et ses envois sont toujours lus. Elle ne connaît pas « goalsReached »,
// et la 11.19 ne connaît pas « toiletRappels » : elle n'y touche pas, et chaque téléphone garde le sien.
const HORS_ANCIENNE_VERSION = ['levels', 'aacHistory', 'goalsReached', 'toiletRappels'];
// Lot X (L X-04, L X-14), Lot AL (A04-02) : la valeur à garder pour un réglage, sans rien perdre d'ici (règles dans sync-fusion.js).
export const mergeSyncedSetting = reglageRecu;

// Construit les en-têtes REST Supabase compatibles avec `sb_publishable_...` et les clés JWT `eyJ...`
function buildSupabaseHeaders(apiKey, extra = {}) {
  const cleanKey = String(apiKey || '').trim();
  const headers = {
    apikey: cleanKey,
    'Content-Type': 'application/json',
    ...extra,
  };
  if (cleanKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${cleanKey}`;
  }
  return headers;
}

// Requête fetch résiliente (teste d'abord sans Bearer pour sb_publishable_, puis avec Bearer en secours si 401)
// v10.3.1 : chaque appel Supabase s'arrête au bout de 10 s de silence (avant, un réseau lent pouvait bloquer sans fin).
// Lot AL (A04-16) : l'envoi d'un gros paquet a plus de temps (30 Ko par seconde, une 3G lente) ; la lecture, tant qu'elle avance, n'est pas coupée.
const SUPABASE_TIMEOUT_MS = 10000;
const OCTETS_PAR_MS = 30;
async function fetchWithTimeout(url, options) {
  if (isTrial()) throw cloudRefusal();
  try {
    return await lireAvecDelai(url, options, SUPABASE_TIMEOUT_MS + Math.ceil(String(options?.body || '').length / OCTETS_PAR_MS));
  } catch (err) {
    noter(`relay_unreachable_${err?.name || 'error'}`);
    if (err?.name === 'AbortError' || err?.message === 'fetch_timeout') throw new Error('Le serveur Supabase ne répond pas (délai dépassé). Réessayez plus tard.', { cause: err });
    throw new Error('Impossible de joindre le serveur. Vérifiez la connexion internet.', { cause: err }); // le navigateur dit « Failed to fetch » (A04-44)
  }
}

export async function supabaseFetch(url, apiKey, options = {}) {
  if (isTrial()) throw cloudRefusal();
  const headers1 = buildSupabaseHeaders(apiKey, options.headers || {});
  const res1 = await fetchWithTimeout(url, { ...options, headers: headers1 });
  if (res1.status === 401 && !headers1.Authorization) {
    const headers2 = { ...headers1, Authorization: `Bearer ${String(apiKey || '').trim()}` };
    return fetchWithTimeout(url, { ...options, headers: headers2 });
  }
  return res1;
}

// Lot AL (A04-44) : une phrase simple à la place du code du serveur. Le détail va au journal.
export async function phraseServeur(res, etape) {
  const texte = await res.text().catch(() => '');
  noter(`${etape}_${res.status}`);
  if (/Lien révoqué/.test(texte)) return 'Lien révoqué : créez une nouvelle clé familiale, puis partagez-la.'; // SQL du Lot AL (A05)
  if (/53100|serveur plein/.test(texte)) return 'Le serveur est plein. Vos données restent dans ce téléphone. Réessayez plus tard.'; // SQL du Lot AL (A22-05)
  if (res.status === 413 || /trop gros/.test(texte)) return 'Le dossier est trop gros pour le serveur. Décochez « Inclure les photos et voix », puis réessayez.';
  const refus = res.status === 401 || res.status === 403;
  if (refus && /_delete$/.test(etape)) return 'La copie existe encore sur le serveur : utilisez la clé d’origine.'; // jeton refusé (A22-23)
  if (refus) return 'Le serveur refuse cette clé. Vérifiez que la clé familiale est la même sur chaque téléphone.';
  if (res.status === 404) return 'Le serveur de synchro n’est pas prêt. Réessayez plus tard.';
  return 'Le serveur est occupé. Réessayez plus tard.';
}

// Les bilans ATEC. `atec_history` est la vraie liste (atec.js) ; `atecHistory`, son ancien nom, ne sert que si elle n'existe pas encore : sinon un
// bilan supprimé y restait et revenait (A04-07).
const listeAtec = (a, b) => {
  const map = new Map();
  for (const item of Array.isArray(a) ? a : Array.isArray(b) ? b : []) if (item) map.set(cleAtec(item), item);
  return Array.from(map.values()).sort((x, y) => (x.ts || 0) - (y.ts || 0));
};
export async function getUnifiedAtecList() {
  return listeAtec(...await Promise.all([db.getSetting('atec_history'), db.getSetting('atecHistory')]));
}

// ---------- Astuce cryptographique du fragment d'URL (#key=KALI-SYNC-...) ----------
// v10.5 : la clé du lien magique est retirée de l'adresse tout de suite, avant toute autre action (lecture synchrone).
// Elle n'est jamais envoyée au serveur web (le morceau après # reste dans le téléphone), et ne reste pas dans l'historique.
// Lot AL (A04-21) : toute forme de clé est lue et retirée ; les autres morceaux de l'adresse (#grille=…) restent intacts.
let pendingMagicKey = null;
export function captureMagicKeyFromUrl() {
  if (typeof window === 'undefined') return null;
  const { trouve, cle, reste } = lireCleDuLien(window.location.hash || '');
  if (trouve) {
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search + reste);
    } catch { noter('caught_tres_ancien_navigateur'); }
  }
  if (isTrial()) pendingMagicKey = null;
  else if (cle) pendingMagicKey = cle;
  return pendingMagicKey;
}

// Lot AL (A04-03, A05-05) : la clé du lien n'est enregistrée qu'après un vrai choix de l'adulte, et la synchro automatique reste éteinte.
function traiterLien() {
  const cle = captureMagicKeyFromUrl();
  if (!cle) return;
  recevoirLien({
    cle,
    actuelle: async () => (await getCloudSyncConfig({ creer: false })).familyKey,
    enregistrer: () => saveCloudSyncConfig({ familyKey: cle, autoSyncWifi: false }, { enforceKey: true, recue: true }),
    fini: () => { if (pendingMagicKey === cle) pendingMagicKey = null; },
  });
}

// Lot AL (A04-26) : en données mobiles, rien ne part tout seul (Android le dit ; l'iPhone ne donne pas l'information).
const forfaitMobile = () => { const reseau = globalThis.navigator?.connection; return reseau?.type === 'cellular' || reseau?.saveData === true; };

export async function initCloudSyncFromUrlAndAuto() {
  if (typeof window === 'undefined') return;
  if (isTrial()) {
    captureMagicKeyFromUrl();
    noter('cloud_init_blocked_trial', 'info');
    return null;
  }
  traiterLien();
  window.addEventListener?.('hashchange', () => { if (lireCleDuLien(window.location.hash).trouve) traiterLien(); }); // le lien s'ouvre dans l'onglet où Kalimati est déjà ouvert (A04-34)

  const cfg = await getCloudSyncConfig();
  if (isTeamMode() && cfg.autoSyncWifi && cfg.supabaseUrl && cfg.supabaseAnonKey && navigator.onLine && !forfaitMobile()) {
    syncNowWithTeam({ includeMedia: false }).then(montrerLesDonnees).catch(async (err) => {
      // Lot AL (A04-24) : l'échec se voit dans l'écran Synchronisation, et dans le journal.
      noter(`auto_sync_failed:${err?.name || 'error'}`);
      await db.setSetting(LAST_FAILURE_KEY, { at: Date.now() }).catch(() => noter('auto_sync_failure_not_saved'));
    });
  }
}

// Lot AL (A04-25) : après une synchro automatique, l'appli ouverte reprend les données reçues, sinon elle réécrit les anciennes par-dessus. app.js
// relit tout de suite, et attend un moment calme pour redessiner : jamais au milieu d'un jeu, d'un geste ou d'une saisie.
function montrerLesDonnees(res) {
  if (res?.changements) document.dispatchEvent(new CustomEvent('kalimati-data-updated'));
}

// ---------- Ce qui part ----------
const estObjet = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const nouveauNumero = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (octet) => octet.toString(16).padStart(2, '0')).join('');

export async function buildLocalSyncPayload({ includeMedia = false, contexte = {}, base = null } = {}) {
  const [cards, trials, abcLogs, orthoLogs, scheduleLogs, visuals, atecUnified, routines, traces] = await Promise.all([
    db.getAllCards(),
    db.getAllTrials(),
    db.getAllAbcLogs(),
    db.getAllOrthoLogs(),
    db.getAllScheduleLogs(),
    includeMedia || contexte.medias ? db.getAllVisualOverrides() : Promise.resolve([]),
    getUnifiedAtecList(),
    db.getScheduleConfig('routines'),
    db.getSetting(TRACES_KEY),
  ]);

  // Lot AL (A04-01) : aucun son ne reste dans un réglage. JSON écrit {} à sa place, et ce {} effaçait la voix de l'autre téléphone.
  const settings = {};
  let stories = null;
  for (const k of [...SHARED_SETTING_KEYS, 'profile']) {
    const val = await db.getSetting(k);
    if (val === undefined || val === null || (k === 'profile' && !val.name)) continue;
    if (k === 'stories') stories = val;
    settings[k] = sansFichiers(val);
  }
  settings.atec_history = atecUnified;
  settings.atecHistory = atecUnified;

  const serializedCards = [];
  for (const c of cards) {
    if (c.supprimeeAilleurs) continue; // gardée ici, masquée : elle ne repart pas (sync-fusion.js)
    const copy = { ...c };
    if (copy.lexicon) {
      const lexicon = sanitizeLexiconMetadata(copy.lexicon);
      if (lexicon) copy.lexicon = lexicon;
      else delete copy.lexicon;
    }
    if (includeMedia) {
      for (const f of ['photo', 'video']) copy[f] = c[f] instanceof Blob ? await blobToDataUrl(c[f]) : null;
      // v10.21 (Lot 1) : voix par langue ; les anciens champs audioFr/audioDr sont repris pour les cartes non migrées.
      const voiceSource = { ...{ fr: c.audioFr, dr: c.audioDr }, ...(c.audios || {}) };
      const audios = {};
      for (const [code, blob] of Object.entries(voiceSource)) audios[code] = blob instanceof Blob ? await blobToDataUrl(blob) : null;
      copy.audios = audios;
    } else {
      delete copy.photo;
      delete copy.video;
      delete copy.audios;
    }
    delete copy.audioFr;
    delete copy.audioDr;
    serializedCards.push(copy);
  }

  const serializedVisuals = [];
  if (includeMedia) {
    for (const v of visuals) {
      if (v && v.key && v.blob instanceof Blob) {
        serializedVisuals.push({
          key: v.key,
          meta: v.meta || {},
          ts: v.ts || Date.now(),
          data: await blobToDataUrl(v.blob),
        });
      }
    }
  }

  const deleted = nettoyerTraces(traces, { now: Date.now() });
  const suite = {
    v: 2,
    id: nouveauNumero(),
    ancetres: [...new Set([contexte.remoteId, ...(contexte.ancetres || []), base?.id, ...(base?.ancetres || [])].filter(Boolean))].slice(0, 60),
    deleted,
    dates: daterReglages(settings, { base: base?.reglages, dates: base?.dates, recus: contexte.recus, datesRecues: contexte.datesRecues, maintenant: contexte.maintenant }),
    // Une voix de la famille existe pour ces textes : l'ancienne version de l'appli l'effacerait en les recevant. Ils partent alors dans `suite`,
    // qu'elle ignore ; elle garde ses histoires et ses routines.
    voix: { stories: porteUneVoix(stories) || contexte.voix?.stories === true || base?.voix?.stories === true, routines: porteUneVoix(routines) || contexte.voix?.routines === true || base?.voix?.routines === true },
  };
  const routinesTexte = routines ? sansFichiers(routines) : null;
  if (suite.voix.stories) { suite.stories = settings.stories; delete settings.stories; }
  if (suite.voix.routines) suite.routines = routinesTexte;
  for (const cle of HORS_ANCIENNE_VERSION) if (settings[cle]) { (suite.reglages ||= {})[cle] = settings[cle]; delete settings[cle]; }
  if (contexte.etude) suite.etude = contexte.etude;
  if (includeMedia) {
    const voix = await enTextes(voixDes(stories, routines));
    suite.medias = { at: Date.now(), ...voix };
  } else if (contexte.medias) {
    const dates = new Map(visuals.map((v) => [v.key, Number(v.ts) || 0]));
    const medias = mediasARetransmettre(contexte.medias, { cartes: new Set(serializedCards.map((c) => c.id)), dateVisuel: (key) => Math.max(dates.get(key) || 0, deleted[`visual:${key}`] || 0) });
    if (medias) suite.medias = medias;
  }

  return {
    schema: 'kalimati-sync-v1',
    exportedAt: Date.now(),
    authorRole: clinic?.intervenant || 'Parent',
    includeMedia,
    cards: serializedCards,
    trials,
    abcLogs,
    orthoLogs,
    scheduleLogs,
    scheduleConfig: { routines: suite.voix.routines ? null : routinesTexte },
    settings,
    visuals: serializedVisuals,
    suite,
  };
}

// Date de chaque fiche envoyée qui en a une (les essais jamais corrigés n'en ont pas).
const datesEnvoyees = (payload) => Object.fromEntries([['cards', payload.cards], ['trials', payload.trials], ['abc', payload.abcLogs], ['ortho', payload.orthoLogs], ['schedule', payload.scheduleLogs]]
  .flatMap(([sorte, liste]) => liste.filter((item) => item && quand(item)).map((item) => [`${sorte}:${item.id}`, quand(item)])));

// Ce que ce téléphone vient d'envoyer, gardé pour la prochaine fusion : il dit qui a changé quoi depuis (réglage cloudSyncBase, jamais envoyé).
async function baseDuPaquet(payload, { salon, ancienne, contexte }) {
  const stories = payload.suite.stories || payload.settings.stories;
  const fichiers = {};
  for (const card of await db.getAllCards()) { const porte = fichiersDe(card); if (porte) fichiers[card.id] = porte; }
  return {
    salon,
    id: payload.suite.id,
    ancetres: payload.suite.ancetres,
    reglages: { ...payload.settings, ...payload.suite.reglages, atec_history: undefined, atecHistory: undefined, stories, routines: payload.suite.routines || payload.scheduleConfig.routines },
    dates: payload.suite.dates,
    atec: payload.settings.atec_history.map(cleAtec),
    voix: payload.suite.voix,
    traces: payload.suite.deleted,
    envoyees: datesEnvoyees(payload),
    vues: [...new Set([...(ancienne?.vues || []), ...(contexte.vues || []), ...(stories || []).map(empreinteHistoire)])].slice(-400),
    fichiers,
    photos: photosParties(ancienne?.photos, payload.visuals),
  };
}

// ---------- Ce qui arrive ----------
// v10.5 (S17) : ce qui arrive de la synchro est vérifié avant d'entrer dans le téléphone.
const SAFE_KEY = (k) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype';
const MEDIA_FIELDS = ['photo', 'video'];
const cleanMedia = (v) => (typeof v === 'string' && v.startsWith('data:') ? v : null);
function cleanRecord(raw, { maxStr = 2000, media = false } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || typeof raw.id !== 'string' || !raw.id || raw.id.length > 120) return null;
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!SAFE_KEY(k)) continue;
    // v10.21 (Lot 1) : la voix du parent est une carte par langue { code: dataURL }.
    if (media && k === 'audios' && v && typeof v === 'object' && !Array.isArray(v)) {
      const audios = {};
      for (const [code, data] of Object.entries(v)) if (SAFE_KEY(code) && code.length <= 12) audios[code] = cleanMedia(data);
      out.audios = audios;
      continue;
    }
    if (media && MEDIA_FIELDS.includes(k)) { out[k] = cleanMedia(v); continue; }
    if (k === 'lexicon') {
      const lexicon = sanitizeLexiconMetadata(v);
      if (lexicon) out.lexicon = lexicon;
      continue;
    }
    if (typeof v === 'string') out[k] = v.slice(0, maxStr);
    else if (typeof v === 'number' || typeof v === 'boolean' || v === null) out[k] = v;
    else if (typeof v === 'object') { try { out[k] = JSON.parse(JSON.stringify(v)); } catch { noter('caught_ignore'); } }
  }
  return out;
}
const cleanList = (list, opts) => (Array.isArray(list) ? list.slice(0, 50000).map((x) => cleanRecord(x, opts)).filter(Boolean) : []);
const cleanVisuals = (list) => (Array.isArray(list) ? list : []).filter((v) => v && typeof v.key === 'string' && v.key.length <= 120 && typeof v.data === 'string' && v.data.startsWith('data:image/'));

// Lot AL (A04-11) : une fiche changée, ajoutée ou supprimée par l'adulte pendant la fusion reste comme il l'a laissée.
const encoreLaMeme = (lues) => (gardee, nouvelle) => {
  const id = (nouvelle || gardee).id;
  return (gardee ? quand(gardee) : -1) === (lues.has(id) ? lues.get(id) : -1);
};
const datesLues = (liste) => new Map(liste.map((item) => [item.id, quand(item)]));

// Les histoires et les bilans supprimés ici depuis le dernier envoi reçoivent leur date de suppression (sync-fusion.js, suppressionsDepuis).
async function daterSuppressions(base) {
  const [histoires, atec] = await Promise.all([db.getSetting('stories'), db.getSetting('atec_history')]);
  const traces = suppressionsDepuis(base, { histoires, atec }, Date.now());
  if (Object.keys(traces).length) await db.updateSetting(TRACES_KEY, (avant) => reunirTraces(nettoyerTraces(avant, { now: Date.now() }), traces));
}

async function fusionner(remote, { serveur = 0, base = null, dernierEnvoi = 0 } = {}) {
  if (!remote || remote.schema !== 'kalimati-sync-v1') {
    throw new Error('Format de synchronisation incompatible.');
  }
  const now = Date.now();
  const fixer = horloge({ exportedAt: remote.exportedAt, serveur, now });
  const suite = estObjet(remote.suite) ? remote.suite : {};
  const ancetres = (Array.isArray(suite.ancetres) ? suite.ancetres : []).filter((id) => typeof id === 'string' && id.length <= 32).slice(0, 120);
  const photos = cleanVisuals(remote.visuals).filter((v) => remote.suite || !photoDejaPartie(base?.photos, v)); // sans `suite`, il vient d'une 11.06
  const medias = mediasDuPaquet({ ...remote, cards: remote.includeMedia ? cleanList(remote.cards, { maxStr: 400, media: true }) : [], visuals: photos, suite: { ...suite, medias: suite.medias && { ...suite.medias, cartes: cleanList(suite.medias.cartes, { media: true }), visuals: cleanVisuals(suite.medias.visuals) } } }, { now, fixer });
  const rapport = { cardsChanged: 0, trialsAdded: 0, abcAdded: 0, orthoAdded: 0, scheduleAdded: 0, changements: 0 };
  const contexte = { remoteId: typeof suite.id === 'string' ? suite.id.slice(0, 32) : '', ancetres, medias };
  // Le paquet du serveur est le nôtre : personne n'a écrit depuis. Il n'y a rien à reprendre, et surtout pas nos anciennes valeurs (A04-02).
  if (base && base.id && base.id === contexte.remoteId) return { rapport, contexte };

  const suivi = Boolean(base?.id) && ancetres.includes(base.id);
  const recus = reglagesValides(corrigerDates({ ...(estObjet(remote.settings) ? remote.settings : {}), ...(estObjet(suite.reglages) ? suite.reglages : {}) }, fixer));
  if (Array.isArray(suite.stories) || recus.stories) recus.stories = histoiresPropres(suite.stories || recus.stories);
  const datesRecues = Object.fromEntries(Object.entries(estObjet(suite.dates) ? suite.dates : {}).filter(([k]) => SAFE_KEY(k)).map(([k, v]) => [k, fixer(v)]));
  const oubliees = new Set();
  const [cards, trials, abc, ortho, sched, atec, gardees, histoires, cols, essaisDepuis, visuals] = await Promise.all([
    db.getAllCards(), db.getAllTrials(), db.getAllAbcLogs(), db.getAllOrthoLogs(), db.getAllScheduleLogs(),
    getUnifiedAtecList(), db.getSetting(TRACES_KEY), db.getSetting('stories'), db.getSetting('cols'), db.getSetting('syncTrialsFrom'),
    photos.length || medias?.visuals.length ? db.getAllVisualOverrides() : [],
  ]);
  const leurs = nettoyerTraces(suite.deleted, { now, fixer });
  const maintenant = Math.max(now, 1 + Math.max(0, ...Object.values(datesRecues), ...Object.values(leurs)));
  const miennes = nettoyerTraces(gardees, { now });
  const traces = { miennes, leurs, oubliees, suivi, envoyees: base?.envoyees, tracesEnvoyees: base?.traces };

  // Cartes : seules celles qui changent sont écrites.
  const recues = cleanList(remote.cards, { maxStr: 400, media: true }).map((card) => corrigerDates(card, fixer));
  const fichiersAvant = (id) => (base ? base.fichiers?.[id] || {} : null);
  const usine = new Map(defaultCards().map((card) => [card.id, card]));
  const lesCartes = await fusionnerCartes(cards, recues, { ...traces, cols: Number(cols) || 4, now, dernierEnvoi, usine: (id) => usine.get(id) || null, avant: fichiersAvant });
  const cartesEcrites = new Map(lesCartes.puts.map((card) => [card.id, card]));
  if (!remote.includeMedia && medias) { // photos et voix que l'autre téléphone fait suivre : elles remplissent les vides
    const parId = new Map(lesCartes.cartes.map((card) => [card.id, card]));
    for (const portee of medias.cartes) {
      const card = parId.get(portee.id);
      if (!card || card.supprimeeAilleurs) continue;
      const next = await garnirCarte(card, portee, { avant: fichiersAvant(card.id) });
      if (pareil(next, card)) continue;
      cartesEcrites.set(card.id, next);
      lesCartes.changees += 1;
    }
  }
  await db.syncWrite('cards', { puts: [...cartesEcrites.values()], removed: lesCartes.removed }, encoreLaMeme(datesLues(cards)));
  rapport.cardsChanged = lesCartes.changees;

  // Essais, notes et coches : la version corrigée en dernier gagne, une suppression reste une suppression.
  for (const [magasin, sorte, ici, liste, compte] of [
    ['trials', 'trials', trials, remote.trials, 'trialsAdded'], ['abc_logs', 'abc', abc, remote.abcLogs, 'abcAdded'],
    ['ortho_logs', 'ortho', ortho, remote.orthoLogs, 'orthoAdded'], ['schedule_logs', 'schedule', sched, remote.scheduleLogs, 'scheduleAdded'],
  ]) {
    const fusion = fusionnerJournal(sorte, ici, cleanList(liste).map((item) => corrigerDates(item, fixer)), { ...traces, now, dernierEnvoi, depuis: sorte === 'trials' ? Number(essaisDepuis) || 0 : 0 });
    await db.syncWrite(magasin, fusion, encoreLaMeme(datesLues(ici)));
    rapport[compte] = fusion.ajoutes;
    rapport.changements += fusion.ajoutes + fusion.corriges + fusion.removed.length;
  }

  // Réglages : chacun est relu au moment de l'écrire.
  const ecrireReglage = async (cle, calcul) => {
    const avant = await db.getSetting(cle);
    if (pareil(avant, calcul(avant))) return;
    await db.updateSetting(cle, calcul);
    rapport.changements += 1;
    if (cle === 'kidShortcuts') globalThis.document?.dispatchEvent?.(new CustomEvent('kalimati-kid-shortcuts')); // A20-16
  };
  const suivis = { suivi, dates: base?.dates, datesRecues, now, dernierEnvoi };
  for (const cle of [...SHARED_SETTING_KEYS, 'profile']) {
    if (['stories', 'atec_history', 'atecHistory'].includes(cle) || recus[cle] === undefined) continue;
    await ecrireReglage(cle, (local) => mergeSyncedSetting(cle, local, recus[cle], { ...suivis, base: base?.reglages }));
  }
  const recusAtec = listeAtec(recus.atec_history, recus.atecHistory);
  await ecrireReglage('atec_history', (local) => fusionnerAtec(Array.isArray(local) ? local : atec, recusAtec, traces));
  const bilans = await db.getSetting('atec_history');
  if (Array.isArray(bilans)) await ecrireReglage('atecHistory', () => bilans);

  const voix = medias ? { histoires: await enSons(medias.histoires), routines: await enSons(medias.routines) } : null;
  if (Array.isArray(recus.stories)) {
    const origine = await import('./stories.js').then((m) => m.DEFAULT_STORIES()).catch(() => { noter('factory_stories_unread'); return []; });
    await ecrireReglage('stories', (local) => poserVoix({ histoires: histoiresRecues(local, recus.stories, { ...suivis, ...traces, base: base?.reglages?.stories, vues: base?.vues, usine: origine }) }, voix).histoires);
  }
  rapport.changements += await fusionnerLesRoutines(corrigerDates(suite.routines || remote.scheduleConfig?.routines, fixer), { base: base?.reglages?.routines, suivi, voix });

  // Photos : la plus récente gagne, avec sa vraie date (A04-06). Une photo effacée ici ne revient pas.
  const lesPhotos = new Map(visuals.map((v) => [v.key, Number(v.ts) || 0]));
  const nouvelles = [];
  for (const v of [...photos, ...(remote.includeMedia ? [] : medias?.visuals || [])]) {
    const ts = fixer(v.ts);
    if (ts <= Math.max(lesPhotos.get(v.key) || 0, miennes[`visual:${v.key}`] || 0)) continue;
    const blob = await enSons(v.data);
    if (blob) { nouvelles.push({ key: v.key, blob, meta: estObjet(v.meta) ? v.meta : {}, ts }); lesPhotos.set(v.key, ts); }
  }
  const datesPhotos = new Map(visuals.map((v) => [v.key, Number(v.ts) || 0]));
  rapport.changements += await db.syncWrite('visual_overrides', { puts: nouvelles, removed: [] }, (gardee, nouvelle) => (Number(gardee?.ts) || 0) === (datesPhotos.get(nouvelle.key) || 0));

  const toutes = reunirTraces(miennes, leurs);
  await db.updateSetting(TRACES_KEY, (avant) => Object.fromEntries(Object.entries(reunirTraces(nettoyerTraces(avant, { now }), toutes)).filter(([cle]) => !oubliees.has(cle))));
  rapport.changements += rapport.cardsChanged;
  return { rapport, contexte: { ...contexte, recus, datesRecues, maintenant, etude: suite.etude,
    voix: { stories: suite.voix?.stories === true || porteUneVoix(remote.settings?.stories), routines: suite.voix?.routines === true || porteUneVoix(remote.scheduleConfig?.routines) },
    vues: [...(Array.isArray(recus.stories) ? recus.stories : []), ...(Array.isArray(histoires) ? histoires : [])].map(empreinteHistoire) } };
}

// Lot AL (A04-01, A04-02) : routine par routine, étape par étape. Les voix d'ici restent toujours.
async function fusionnerLesRoutines(recue, { base, suivi, voix }) {
  if (!Array.isArray(recue?.routines)) return 0;
  const texte = (fiche) => sansFichiers(fiche?.routines);
  const locale = await db.getScheduleConfig('routines');
  let fiche = locale && pareil(texte(recue), texte(base)) ? locale : fusionnerRoutines(locale, { ...recue, id: 'routines' }, { base: suivi ? base : null, doute: true });
  if (voix) fiche = poserVoix({ routines: fiche }, voix).routines;
  if (!fiche || pareil(fiche.routines, locale?.routines)) return 0;
  const [ici, la] = [Number(locale?.updatedAt) || 0, Number(recue.updatedAt) || 0];
  // Une fiche réunie est plus récente que les deux : l'autre téléphone la prendra.
  fiche = { ...fiche, updatedAt: pareil(texte(fiche), texte(recue)) ? la : pareil(texte(fiche), texte(locale)) ? ici : Math.max(ici, la) + 1 };
  return db.syncWrite('schedule_config', { puts: [fiche], removed: [] }, (gardee) => (Number(gardee?.updatedAt) || 0) === ici);
}

export async function mergeRemoteSyncPayload(remote, options = {}) {
  const { rapport } = await fusionner(remote, options);
  return { ...rapport, remoteAuthor: remote.authorRole || 'Équipe', remoteTs: remote.exportedAt || Date.now() };
}

// ---------- Configuration ----------
// Lot AL (A04-32) : la clé n'est créée que quand elle sert (Mode équipe, ou demandée par l'adulte), plus à chaque premier démarrage.
export async function getCloudSyncConfig({ creer = isTeamMode() } = {}) {
  if (isTrial()) {
    return { supabaseUrl: '', supabaseAnonKey: '', familyKey: '', autoSyncWifi: false, includeMedia: false };
  }
  const saved = await db.getSetting(SYNC_SETTINGS_KEY);
  const supa = await db.getSetting('supabaseConfig');
  let familyKey = saved?.familyKey || await db.getSetting('familyAesKey');
  if (!familyKey && creer) {
    familyKey = generateSyncPassphrase();
    await db.setSetting('familyAesKey', familyKey);
  }
  return {
    supabaseUrl: saved?.supabaseUrl || supa?.url || DEFAULT_SUPABASE_URL,
    supabaseAnonKey: saved?.supabaseAnonKey || supa?.anonKey || DEFAULT_SUPABASE_PUBLISHABLE_KEY,
    familyKey: familyKey || '',
    autoSyncWifi: Boolean(saved?.autoSyncWifi),
    includeMedia: false,
  };
}

const ADRESSE_SERVEUR = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/;
// 11.07 (réponse 66) : `enforceKey` refuse une nouvelle clé courte ou facile à deviner. Deux exceptions, car la clé n'est pas choisie mais déjà
// utilisée par la famille : `recue` (clé d'un lien, avec l'ancienne règle) et `dejaUtilisee(cle)`, qui rend vrai si l'adulte rejoint un salon existant.
export async function saveCloudSyncConfig(nextCfg, { enforceKey = false, recue = false, dejaUtilisee = null } = {}) {
  if (isTrial()) throw cloudRefusal();
  const current = await getCloudSyncConfig();
  const typedKey = String(nextCfg.familyKey ?? '').trim();
  const requestedKey = typedKey === current.familyKey.trim() ? typedKey : normaliserCle(typedKey); // la clé déjà gardée n'est jamais réécrite
  const newKey = Boolean(requestedKey) && requestedKey !== current.familyKey.trim();
  const url = String(nextCfg.supabaseUrl ?? '').trim();
  if (url && url !== current.supabaseUrl && !ADRESSE_SERVEUR.test(url)) throw new Error('L’adresse du serveur n’est pas valide. Remettez celle de Kalimati.'); // A04-50
  if (enforceKey && newKey) {
    const problem = recue ? familyKeyProblem(requestedKey) : nouvelleCleProblem(requestedKey);
    if (problem && !(!recue && dejaUtilisee && await dejaUtilisee(requestedKey))) throw Object.assign(new Error(problem), { cleRefusee: true });
  }
  if (newKey) await avantOubli(current); // l'ancien salon reste effaçable (A04-05, A04-09)
  const merged = { ...current, ...nextCfg, familyKey: requestedKey || current.familyKey };
  await db.setSetting(SYNC_SETTINGS_KEY, merged);
  if (merged.familyKey) await db.setSetting('familyAesKey', merged.familyKey);
  if (merged.supabaseUrl && merged.supabaseAnonKey) {
    await db.setSetting('supabaseConfig', { url: merged.supabaseUrl, anonKey: merged.supabaseAnonKey });
  }
  return merged;
}

// Ce salon contient-il déjà un paquet qui s'ouvre avec cette clé ? Même lecture que la synchro, faite seulement quand l'adulte la demande.
export async function salonExiste(cle, { supabaseUrl, supabaseAnonKey } = {}) {
  requireTeamMode('la synchronisation avec l’équipe');
  const res = await supabaseFetch(`${String(supabaseUrl).replace(/\/$/, '')}/rest/v1/rpc/kalimati_relay_get`, supabaseAnonKey, {
    method: 'POST',
    body: JSON.stringify({ p_room_hash: await salonDe(cle) }),
  });
  const rows = res.ok ? await res.json().catch(() => null) : null;
  if (!Array.isArray(rows)) { noter(`relay_get_${res.status}`); throw new Error('Le serveur n’a pas pu être lu. Rien n’a été envoyé : réessayez plus tard.'); }
  if (!rows[0]?.cipher_bundle) return false;
  try { await decryptSyncBundle(rows[0].cipher_bundle, cle); return true; } catch { return false; }
}

// ---------- Synchroniser ----------
let enCours = null; // { cle, includeMedia, promesse }
let arrets = 0;
export async function syncNowWithTeam({ includeMedia = false } = {}) {
  if (isTrial()) throw cloudRefusal();
  requireTeamMode('la synchronisation avec l’équipe');
  const cfg = await getCloudSyncConfig({ creer: true });
  // Lot AL (A04-48) : une seule synchro à la fois. Si celle en route n'envoie pas les photos demandées, on l'attend puis on recommence.
  const autre = enCours;
  if (autre) {
    if (autre.cle === cfg.familyKey && (autre.includeMedia || !includeMedia)) return autre.promesse;
    await autre.promesse.catch(() => {}); // son échec est déjà dit à celui qui l'a lancée
    return syncNowWithTeam({ includeMedia });
  }
  const tour = { cle: cfg.familyKey, includeMedia };
  enCours = tour;
  tour.promesse = synchroniser(cfg, includeMedia).finally(() => { if (enCours === tour) enCours = null; });
  return tour.promesse;
}

// Lot AL (A04-33) : avant d'effacer la copie du serveur, la synchro en route s'arrête, ou finit. Sinon elle redépose la copie juste après.
export async function arreterSynchro() {
  arrets += 1;
  await enCours?.promesse?.catch(() => {});
}

async function synchroniser(cfg, includeMedia) {
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    throw new Error('Configurez d’abord l’URL et la clé publique Supabase.');
  }
  if (!cfg.familyKey || cfg.familyKey.length < 8) {
    throw new Error('Clé familiale AES-256 manquante.');
  }
  const depart = arrets;
  const toujoursPermis = async (phrase = 'Synchronisation arrêtée : la clé ou le réseau a changé. Rien n’a été envoyé.') => {
    requireTeamMode('la synchronisation avec l’équipe');
    if (arrets !== depart || (await getCloudSyncConfig({ creer: false })).familyKey !== cfg.familyKey) throw new Error(phrase);
  };

  const roomHash = await sha256Hex(`kalimati-room-v1:${cfg.familyKey.trim()}`);
  const writeToken = await sha256Hex(`kalimati-relay-write-v1:${cfg.familyKey.trim()}`);
  const salon = roomHash.slice(0, 12);
  const baseUrl = cfg.supabaseUrl.replace(/\/$/, '');
  const [baseGardee, dernier] = await Promise.all([db.getSetting(BASE_KEY), db.getSetting(LAST_SYNC_KEY)]);
  const base = baseGardee?.salon === salon ? baseGardee : null;
  if (base) await daterSuppressions(base);

  // v10.3 : passage par les « portes » sécurisées (fonctions RPC). Lot AL (A04-50) : l'ancien accès direct à la table a disparu.
  const getRes = await supabaseFetch(`${baseUrl}/rest/v1/rpc/kalimati_relay_get`, cfg.supabaseAnonKey, {
    method: 'POST',
    body: JSON.stringify({ p_room_hash: roomHash }),
  });
  // Lot AL (A04-04) : sans avoir lu, on n'envoie pas. Notre paquet effacerait celui que les autres viennent de déposer.
  const rows = getRes.ok ? await getRes.json().catch(() => null) : null;
  if (!getRes.ok && getRes.status !== 404 && getRes.status < 500 && getRes.status !== 429) throw new Error(await phraseServeur(getRes, 'relay_get'));
  if (!Array.isArray(rows)) { noter(`relay_get_${getRes.status}`); throw new Error('Le serveur n’a pas pu être lu. Rien n’a été envoyé : réessayez plus tard.'); }

  let rapport = { cardsChanged: 0, trialsAdded: 0, abcAdded: 0, orthoAdded: 0, scheduleAdded: 0, changements: 0 };
  let contexte = {};
  if (rows[0]?.cipher_bundle) {
    const remotePlain = await decryptSyncBundle(rows[0].cipher_bundle, cfg.familyKey);
    await toujoursPermis();
    ({ rapport, contexte } = await fusionner(remotePlain, { serveur: Date.parse(rows[0].updated_at) || Number(rows[0].updated_at) || 0, base, dernierEnvoi: Number(dernier?.lastSyncAt) || 0 }));
  } else if (!base) rapport.premierEnvoi = true; // salon vide : peut-être une clé mal recopiée (A04-22)

  const cohorte = (await accordEtude()).oui ? await import('./cloud-cohort.js') : null; // import différé : évite le cycle au chargement
  contexte.etude = cohorte ? await cohorte.identiteEtude(cfg.familyKey, contexte.etude) : null;

  // Lot AL (A04-15) : le serveur refuse au-delà de 5 Mo. D'abord les photos, puis les plus anciens essais restent dans le téléphone, et on le dit.
  let payload = await buildLocalSyncPayload({ includeMedia, contexte, base });
  if (tailleDuPaquet(payload) > PAQUET_MAX && !includeMedia) delete payload.suite.medias;
  if (tailleDuPaquet(payload) > PAQUET_MAX && includeMedia) {
    payload = await buildLocalSyncPayload({ includeMedia: false, contexte: { ...contexte, medias: null }, base });
    rapport.photosRetirees = true;
  }
  const { payload: leger, retires, passe } = alleger(payload);
  if (!passe) { noter('relay_too_big'); throw new Error('Le dossier est trop gros pour le serveur. Il reste entier dans ce téléphone. Faites une sauvegarde dans Progrès.'); }
  if (retires) rapport.essaisRetires = retires;

  const encryptedBundle = await encryptSyncBundle(leger, cfg.familyKey);
  await toujoursPermis();
  await noterEnvoi(roomHash);
  const postRes = await supabaseFetch(`${baseUrl}/rest/v1/rpc/kalimati_relay_put`, cfg.supabaseAnonKey, {
    method: 'POST',
    body: JSON.stringify({
      p_room_hash: roomHash,
      p_bundle: encryptedBundle,
      p_write_token: writeToken,
      p_role: clinic?.intervenant || 'Parent',
    }),
  });
  if (!postRes.ok) throw new Error(await phraseServeur(postRes, 'relay_put'));

  await toujoursPermis('Synchronisation arrêtée : la clé ou le réseau a changé.');
  await db.setSetting(BASE_KEY, await baseDuPaquet(leger, { salon, ancienne: base, contexte }));
  if (cohorte) rapport.etude = await cohorte.syncClinicalCohort({ baseUrl, cfg });

  const syncMeta = {
    lastSyncAt: Date.now(),
    roomHash: salon,
    authorRole: clinic?.intervenant || 'Parent',
    ...rapport,
  };
  await db.setSetting(LAST_SYNC_KEY, syncMeta);
  await db.setSetting(LAST_FAILURE_KEY, null);
  return syncMeta;
}
