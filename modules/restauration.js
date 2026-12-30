// restauration.js — Ajoute une sauvegarde au téléphone : le seul chemin, pour le fichier simple (backup-ui.js) et chiffré (admin-files.js).
// Lot AL (A02-09 à A02-13, A02-18, A02-36, A09-03, A06-05) : on lit et on calcule tout d'abord ; ensuite tout est écrit dans une seule
// transaction, ou rien n'est changé. Une donnée du téléphone n'est jamais effacée. À la fin, la page se recharge : aucun ancien état gardé
// en mémoire ne peut réécrire ce qui vient de revenir (A02-12, A09-04).
// Lot 1 (11.18) : dit si les photos et les voix sont dedans, explique un mauvais fichier, et demande « fille ou garçon ? » au retour.
// Dépendances : fichier-recu.js, genre-enfant.js, messages-adultes.js, db.js, backup.js, donnees-famille.js, grid-layout.js, aba.js, aac-plus.js, stories.js, rewards-kids.js, db-fallback.js, child-profiles.js, nom-fichier.js.
// API exportée : lireSauvegarde, preparer, ecrire, telephoneNeuf, avecMedias, proposerRestauration, dire.
// État partagé : aucun. Journal erreurs : LOG_TYPES.JS_RUNTIME (backup_restore_failed, backup_rewards_failed).
// Tests : tools/test-lot-al-a02.mjs, tools/test-lexique.mjs (règles de fusion des cartes), tools/test-reponses-c.mjs.
import * as db from '../db.js';
import { mergeBackupCards, mergeUtteranceLogs, openBackup, parseBackup, separateCards } from '../backup.js';
import { profile } from './aba.js';
import { activeChildId, listChildren } from './child-profiles.js';
import { nomAffiche } from './nom-fichier.js';
import { isFallbackMode } from './db-fallback.js';
import { contientFichier, fusionnerFiches, fusionnerReglage, fusionnerRoutines, isExportedKey, preferencesRecues } from './donnees-famille.js';
import { arabicText } from './ecran-arabe.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { expliquer } from './fichier-recu.js'; // Lot 1 (1.b)
import { demanderAuRetour } from './genre-enfant.js'; // Lot 1 (1.f)
import { msg } from './messages-adultes.js';
import { assignPositions, layoutFingerprint } from './grid-layout.js';
import { flushUtteranceLogs } from './utterance-log.js';

// ---------- Lecture ----------
// Ancien dossier chiffré (.kalimati.enc, avant la v11.07) : mêmes données, autres noms.
const ancienDossier = (data) => ({
  format: 'kalimati-backup-v4',
  cards: Array.isArray(data.cards) ? data.cards : [],
  trials: data.trials,
  abcLogs: data.abcLogs,
  orthoLogs: data.orthoLogs,
  visuals: (Array.isArray(data.visuals) ? data.visuals : []).filter(Boolean).map((v) => ({ key: v.key, meta: v.meta, ts: v.ts, data: v.blob })),
  settings: Object.fromEntries(['profile', 'clinic', 'lang', 'cols', 'levels', 'customSchedules', 'scheduleTempOverrides', 'atecHistory']
    .map((key) => [key, data[key]])),
  includesMedia: true,
});

// Lève une erreur avec `needsPassphrase` si le fichier est chiffré et que le mot de passe manque ou est faux.
export async function lireSauvegarde(file, passphrase = '') {
  const parsed = await openBackup(file, passphrase);
  if (!parsed?.kalimatiEncrypted) return parseBackup(parsed);
  if (!String(passphrase).trim()) throw Object.assign(new Error('Ce dossier est chiffré. Saisissez la clé choisie au moment de la sauvegarde.'), { needsPassphrase: true });
  const { decryptPayload } = await import('./admin-beta.js');
  let data;
  try { data = await decryptPayload(JSON.stringify(parsed), passphrase); } catch (err) { throw Object.assign(err, { needsPassphrase: true }); }
  return parseBackup(ancienDossier(data));
}

// ---------- Calcul (rien n'est écrit) ----------
const TAPS_BEFORE_USED = 30;
// Un téléphone neuf : aucun essai noté et presque aucun mot touché. L'enfant n'y a pas encore appris de place.
export function telephoneNeuf({ trials = [], aacHistory = null } = {}) {
  const taps = Object.values((aacHistory && aacHistory.uni) || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
  return !trials.length && taps < TAPS_BEFORE_USED;
}

const same = (a, b) => a === b || (Boolean(a) && Boolean(b) && typeof a === 'object' && typeof b === 'object'
  && !(a instanceof Blob) && !(b instanceof Blob)
  && Object.keys({ ...a, ...b }).every((key) => same(a[key] ?? null, b[key] ?? null)));
const absent = (incoming, local) => { const ids = new Set(local.map((item) => item.id)); return incoming.filter((item) => !ids.has(item.id)); };
const correctedAt = (item) => Number(item.meta?.corrigeLe) || 0;
// Un essai corrigé sur le téléphone garde sa correction ; seule une correction plus récente du fichier passe (A02-18).
function trialsToWrite(incoming, local) {
  const mine = new Map(local.map((trial) => [trial.id, trial]));
  return incoming.filter((trial) => !mine.has(trial.id) || correctedAt(trial) > correctedAt(mine.get(trial.id)));
}

const sansPlace = (card) => ({ ...card, positions: null, gridRow: null, gridCol: null, updatedAt: null });
// `changed` : seulement les cartes qui changent vraiment. Une carte garde sa vraie date ; sans date, elle prend celle du fichier, pour
// qu'une synchro ne la remplace pas ensuite par un paquet plus ancien. Une carte seulement rangée n'est pas datée. `cartes` : combien ont
// gagné quelque chose (mot, photo, voix), pour le dire à l'adulte.
function cardsToWrite(backup, localCards, { neuf, cols }) {
  const merged = separateCards(mergeBackupCards(localCards, backup.cards, { neuf, exportedAt: backup.exportedAt }), localCards, backup.cards, { neuf });
  const all = assignPositions(merged, cols);
  const before = new Map(localCards.map((card) => [card.id, card]));
  const isNew = (card) => !before.has(card.id) || !same(sansPlace(before.get(card.id)), sansPlace(card));
  const enriched = new Set(all.filter(isNew).map((card) => card.id));
  const changed = all.filter((card) => !same(before.get(card.id), card))
    .map((card) => (Number(card.updatedAt) || !enriched.has(card.id) ? card : { ...card, updatedAt: backup.exportedAt || Date.now() }));
  return { all, changed, cartes: enriched.size };
}

// Rend { lots, merges, neuf, cartes } pour db.restoreAll. `origine` : les histoires d'usine (stories.js).
export async function preparer(backup, { origine = [] } = {}) {
  const [cards, trials, abcLogs, orthoLogs, scheduleLogs, visuals, utteranceLogs, [aacHistory, savedCols]] = await Promise.all([
    db.getAllCards(), db.getAllTrials(), db.getAllAbcLogs(), db.getAllOrthoLogs(), db.getAllScheduleLogs(), db.getAllVisualOverrides(),
    db.getAllUtteranceLogs(), db.getSettings(['aacHistory', 'cols']),
  ]);
  const neuf = telephoneNeuf({ trials, aacHistory });
  const cols = Number(fusionnerReglage('cols', savedCols, backup.settings.cols, { neuf })) || 4;
  const { all, changed, cartes } = cardsToWrite(backup, cards, { neuf, cols });
  const photos = new Set(visuals.map((v) => v.key));
  const known = new Set(utteranceLogs.map((entry) => entry.id));
  const lots = {
    cards: changed,
    trials: trialsToWrite(backup.trials, trials),
    abc_logs: absent(backup.abcLogs, abcLogs),
    ortho_logs: absent(backup.orthoLogs, orthoLogs),
    schedule_logs: absent(backup.scheduleLogs, scheduleLogs),
    visual_overrides: backup.visuals.filter((v) => !photos.has(v.key)), // une photo déjà choisie sur ce téléphone n'est pas remplacée
    utterance_log: backup.utteranceLogs.length ? mergeUtteranceLogs(utteranceLogs, backup.utteranceLogs).filter((entry) => !known.has(entry.id)) : [],
  };
  const settings = Object.fromEntries(Object.entries(backup.settings).filter(([key]) => isExportedKey(key) || key === 'aboutMe'));
  // Deux noms pour les mêmes bilans : l'écran lit « atec_history », d'anciens fichiers n'ont que l'autre.
  if (settings.atecHistory) settings.atec_history = fusionnerReglage('atec_history', settings.atec_history, settings.atecHistory);
  for (const { id, blob } of backup.sceneImages) settings[`sceneImage:${id}`] = blob;
  settings.onboardingDone = true; // Lot AL (A20-11) : la famille a retrouvé ses cartes, l'accueil guidé ne lui est plus proposé
  if (changed.length) settings.layoutFingerprint = await layoutFingerprint(all); // Lot 2 (L2-10) : restauration = action adulte → nouvelle empreinte
  const merges = { settings, schedule_config: backup.scheduleConfigs, followups: backup.followups };
  return { lots, merges, neuf, origine, cartes };
}

// ---------- Écriture ----------
// Appelée dans la transaction, avec la valeur gardée à cet instant. undefined = ne rien écrire.
function regle(store, id, kept, incoming, { neuf, origine }) {
  if (store === 'followups') return fusionnerFiches(kept, incoming) || undefined;
  if (store === 'schedule_config') {
    if (id === 'routines') return fusionnerRoutines(kept, incoming, { gagne: neuf ? 'recu' : 'recent' }) || undefined;
    // Lot AL (demande de A13) : le choix du moment fait sur un autre téléphone ne vaut pas ici.
    if (id === 'prefs') return neuf || !kept ? { ...(kept || {}), ...preferencesRecues(incoming), id } : undefined;
    if (!kept) return incoming;
    if (kept.day || incoming.day) return String(incoming.day || '') > String(kept.day || '') ? incoming : undefined; // surprise ou changement d'un jour
    return neuf ? { ...kept, ...incoming } : undefined;
  }
  if (id === 'layoutFingerprint') return incoming;
  if (id.startsWith('sceneImage:')) return kept ? undefined : incoming;
  const next = fusionnerReglage(id, kept, incoming, { neuf, origine });
  return next === kept || next === null ? undefined : next;
}

export async function ecrire(plan) {
  await db.restoreAll(plan.lots, plan.merges, (store, id, kept, incoming) => regle(store, id, kept, incoming, plan));
}

// ---------- Écran ----------
// Plusieurs phrases dans une fenêtre du téléphone : chacune est traduite à part.
export const dire = (lines) => lines.filter(Boolean).map((line) => arabicText(line)).join('\n\n');
const jour = (ts) => (ts ? new Date(ts).toLocaleDateString('fr-FR') : '');
const nom = (value) => String(value || '').trim();
const compte = (n, un, plusieurs) => (n ? `${n} ${n > 1 ? plusieurs : un}` : '');

// Une ligne par sorte de contenu : chacune se traduit seule, sans se mélanger à la voisine.
function resume(backup) {
  const parts = [compte(backup.trials.length, 'essai noté', 'essais notés'),
    compte(backup.abcLogs.length, 'note du journal des comportements', 'notes du journal des comportements'),
    compte(backup.orthoLogs.length, 'note d’orthophonie', 'notes d’orthophonie'),
    compte(backup.utteranceLogs.length, 'entrée du journal des mots', 'entrées du journal des mots'),
    compte(backup.followups.length, 'dossier du cabinet', 'dossiers du cabinet')].filter(Boolean);
  const n = backup.cards.length;
  return [`Ajouter ${n} carte${n > 1 ? 's' : ''} de la sauvegarde ?`,
    parts.length ? ['Elle contient aussi :', ...parts].map((part) => arabicText(part)).join('\n• ') : ''];
}

// Lot 1 (1.f) : ce que le fichier porte vraiment. Les anciens fichiers ne le disent pas toujours : on regarde les cartes et les images.
export const avecMedias = (backup) => Boolean(backup.visuals.length || backup.sceneImages.length
  || backup.cards.some((card) => card.photo || card.video || Object.keys(card.audios || {}).length) || contientFichier(backup.settings.phrasesJeux));

// Lot AL (A02-13) : la sauvegarde d'un enfant ne se mélange pas à celle d'un autre sans que l'adulte le sache.
function bonEnfant(backup) {
  let [fichier, ici] = [nom(backup.settings.profile?.name), nom(profile.name)];
  // 11.07 (réponse 71) : le nom du fichier ne porte plus le prénom, et un profil peut être sans prénom. Sur un téléphone à plusieurs enfants,
  // le fichier dit alors pour quel enfant de cette liste il a été fait.
  if (!fichier || !ici) {
    const autre = backup.childId && backup.childId !== activeChildId() && listChildren().length > 1 && listChildren().some((child) => child.id === backup.childId);
    if (!autre) return true;
    [fichier, ici] = [nomAffiche(backup.childId, fichier), nomAffiche(undefined, ici)];
  } else if (fichier.toLocaleLowerCase() === ici.toLocaleLowerCase()) return true;
  return window.confirm(dire([`Attention : cette sauvegarde est celle de « ${fichier} ». L’enfant ouvert est « ${ici} ».`,
    'Les cartes et les bilans des deux enfants seraient mélangés.', 'Continuer quand même ?']));
}
const accord = (backup) => window.confirm(dire([
  nom(backup.settings.profile?.name) ? `Sauvegarde de « ${nom(backup.settings.profile.name)} ».` : 'Cette sauvegarde ne dit pas le prénom de l’enfant.',
  listChildren().length > 1 ? `Elle sera ajoutée à l’enfant ouvert : « ${nomAffiche(undefined, nom(profile.name))} ».` : '',
  backup.exportedAt ? `Faite le ${jour(backup.exportedAt)}.` : '',
  ...resume(backup),
  msg(avecMedias(backup) ? 'medias_oui' : 'medias_non'),
  'Rien n’est effacé : les cartes, bilans, histoires et notes plus récents du téléphone sont gardés.',
]));

async function lireAvecMotDePasse(file, demander) {
  let passphrase = '';
  for (;;) {
    try { return { backup: await lireSauvegarde(file, passphrase), passphrase }; } catch (err) {
      if (!err?.needsPassphrase) throw err;
      // Lot AL (A02-42) : un mot de passe faux se retape, sans avoir à rechoisir le fichier.
      const next = await demander(passphrase ? err.message : '');
      if (!next) return null;
      passphrase = next;
    }
  }
}

// `demander(message)` ouvre la saisie du mot de passe et rend le texte, ou null si l'adulte annule. `avantFin(passphrase)` : écriture
// de plus, une fois la sauvegarde revenue. Rend true si le téléphone va se rouvrir.
let enCours = false;
// Pendant le calcul et l'écriture, l'écran ne prend plus les touchers : rien ne peut être changé entre la lecture et la fin.
const geler = (oui) => { if (typeof document !== 'undefined' && document.body) document.body.inert = oui; };
export async function proposerRestauration(file, { demander, avantFin = null } = {}) {
  if (enCours) return false;
  if (isFallbackMode()) { window.alert('Mode secours : la mémoire du téléphone n’a pas répondu. Rouvrez Kalimati, puis restaurez la sauvegarde.'); return false; }
  enCours = true;
  try {
    const read = await lireAvecMotDePasse(file, demander).catch(async (erreur) => { throw Object.assign(erreur, { lignes: await expliquer({ fichier: file, lieu: 'sauvegarde', erreur }) }); });
    if (!read || !bonEnfant(read.backup) || !accord(read.backup)) return false;
    geler(true); // levé en cas d'échec ; après une réussite, la page se recharge
    await flushUtteranceLogs();
    const { DEFAULT_STORIES } = await import('./stories.js');
    const plan = await preparer(read.backup, { origine: DEFAULT_STORIES() });
    await ecrire(plan);
    await terminer(read, plan, avantFin);
    return true;
  } catch (err) {
    geler(false);
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'backup_restore_failed', { module: 'modules/restauration.js', sev: 'error' });
    // Lot 1 (1.b) : un fichier illisible est expliqué : ce qui a été reçu, et quoi faire.
    window.alert(dire([...(err?.lignes || [`⚠️ La sauvegarde n’a pas pu être ajoutée. (${err?.message || 'erreur inconnue'})`]), 'Rien n’a été changé sur ce téléphone.']));
    return false;
  } finally { enCours = false; }
}

// La sauvegarde est écrite. Un échec ici (étoiles) est dit, mais n'annule rien. Puis la page se recharge.
async function terminer({ backup, passphrase }, plan, avantFin) {
  let etoiles = true;
  try {
    const { loadAacPlus } = await import('./aac-plus.js');
    await loadAacPlus(); // une écriture déjà programmée des mots proposés part avec les mots revenus, pas avec les anciens
    if (backup.rewards) etoiles = (await import('./rewards-kids.js')).mergeRewards(backup.rewards);
    if (avantFin) await avantFin(passphrase);
  } catch { etoiles = false; }
  demanderAuRetour(); // Lot 1 (1.f) : l'accueil guidé ne se rouvre pas, et c'était le seul à demander « fille ou garçon ? »
  if (!etoiles) logDiagnostic(LOG_TYPES.JS_RUNTIME, 'backup_rewards_failed', { module: 'modules/restauration.js', sev: 'warn' });
  window.alert(dire([plan.cartes ? `✅ Sauvegarde ajoutée. Cartes ajoutées ou complétées : ${plan.cartes}.` : '✅ Sauvegarde ajoutée. Les cartes étaient déjà toutes sur ce téléphone.',
    msg(avecMedias(backup) ? 'medias_revenues' : 'medias_absentes'),
    backup.mediasRefuses ? `⚠️ Photos ou voix abîmées dans le fichier, non reprises : ${backup.mediasRefuses}.` : '',
    etoiles ? '' : '⚠️ Les étoiles et le jardin n’ont pas pu revenir.', 'Kalimati se rouvre.']));
  window.location.reload();
}
