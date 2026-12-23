// donnees-famille.js — Ce que la famille ne doit jamais perdre : liste des réglages sauvegardés et fusions sans perte.
// Lot AL (A02-07, A02-08, A02-16, A02-17, A06-05, A07-04, A09-03) : une seule liste et une seule règle de fusion pour la sauvegarde
// simple, la sauvegarde chiffrée (admin-files.js) et la synchro (cloud-sync.js). Module pur : ni écran, ni base, ni réseau.
//
// API exportée :
//   EXPORTED_SETTINGS          clés de réglage mises dans une sauvegarde. Jamais une clé secrète, un relais, un thème ni un brouillon.
//   EXPORTED_PREFIXES          familles de clés (« trialState:… ») ; exportedKeys(toutes) rend la liste réelle pour ce téléphone.
//   sansFichiers(valeur)       copie sans aucun fichier : chaque Blob devient null. À appeler AVANT JSON.stringify, qui écrit {} à
//                              la place d'un Blob ; ce {} effaçait ensuite la voix sur l'autre téléphone.
//   fusionnerHistoires(local, recu, { gagne = 'local', origine = [] })   par histoire (id) puis par page. gagne : 'local' ou 'recu',
//                              pour le texte ; si les deux histoires ont updatedAt, la plus récente gagne. origine : les histoires
//                              d'usine (stories.js DEFAULT_STORIES()) ; une histoire du téléphone restée d'usine laisse gagner l'autre.
//   fusionnerRoutines(local, recu, { gagne = 'recent' })   fiche { id: 'routines', routines, updatedAt }, par routine puis par étape.
//                              gagne : 'recent' (updatedAt), 'local' ou 'recu'.
//   fusionnerFiches(local, recu)   un dossier du cabinet { code, label, snapshots… } : une fiche par jour, celle du téléphone gagne.
//                              Rend null si les deux sont illisibles.
//   fusionnerReglage(cle, local, recu, { neuf = false, origine })   règle de fusion d'un réglage. neuf = téléphone sans vraies données.
//   reglagesValides(reglages)  copie sans les valeurs impossibles (fichier abîmé).
// Règle commune : un son ou une photo du téléphone n'est JAMAIS remplacé par rien ni par {} ; il ne peut l'être que par un vrai fichier.
// Aucune fonction ne modifie ce qu'elle reçoit.
// Dépendances : carnet.js, focus-goals.js, followup-schema.js, grid-layout.js, languages.js. Journal erreurs : aucun.
// Tests : tools/test-lot-al-a02.mjs, tools/test-lexique.mjs.
import { mergeCarnet } from './carnet.js';
import { normalizeFocus, normalizePinned, mergeById as mergeFocusById } from './focus-goals.js';
import { normalizeFollowup } from './followup-schema.js';
import { GRID_SIZES } from './grid-layout.js';
import { LANGS } from './languages.js';

export const EXPORTED_SETTINGS = ['lang', 'twinLang', 'cols', 'darijaScript', 'amazighScript', 'clinic', 'profile', 'toiletReminder', 'levels',
  'customSchedules', 'scheduleTempOverrides', 'stories', 'atecHistory', 'atec_history', 'aacHistory', 'touch', 'switchScan', 'eyeTrackingConfig',
  'visualStyle', 'childGender', 'therapistName', 'speechCloudAllowed', 'friendsAlbum', 'hideFriends', 'timerShowNumbers', 'uppercaseText',
  'placeBoards', 'visualScenes', 'talkMode', 'onlyReviewed', 'emojiSkinTone', 'localNumbers', 'kidShortcuts', 'carnetJour', 'focusGoals',
  'pinnedTips', 'obfGrids', 'installedThematicPacks', 'orthoPath', 'wordOfWeekId', 'sessionLength', 'helpTypes', 'lotSSwitches', 'equalPraise',
  'hintDelaySec', 'fixedChoiceCount', 'calmMode', 'ratingDetail', 'lotAGameStats', 'lotADemosSeen', 'decisionSwitchLog', 'followupCode',
  'followupTherapistCode'];
export const EXPORTED_PREFIXES = ['trialState:']; // les essais en cours de chaque jeu
const hasPrefix = (key) => EXPORTED_PREFIXES.some((prefix) => key.startsWith(prefix));
export const isExportedKey = (key) => EXPORTED_SETTINGS.includes(key) || hasPrefix(String(key));
export const exportedKeys = (allKeys = []) => [...EXPORTED_SETTINGS, ...allKeys.filter((key) => typeof key === 'string' && hasPrefix(key))];

// ---------- Fichiers (sons, photos, vidéos) ----------
export const estFichier = (value) => Boolean(value) && typeof value === 'object' && typeof value.arrayBuffer === 'function' && typeof value.size === 'number';
const isPlain = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value) && !estFichier(value);

export function sansFichiers(valeur) {
  if (estFichier(valeur)) return null;
  if (Array.isArray(valeur)) return valeur.map(sansFichiers);
  if (!isPlain(valeur)) return valeur;
  return Object.fromEntries(Object.entries(valeur).map(([key, value]) => [key, sansFichiers(value)]));
}

const firstFile = (...values) => values.find(estFichier) || null;
const filled = (value) => value !== undefined && value !== null && value !== '';
// { ...b, ...a } sans qu'une case vide de `a` efface une case remplie de `b`.
const says = (value) => filled(value) && !(Array.isArray(value) && !value.length);
function fillGaps(a, b) {
  const out = { ...(isPlain(b) ? b : {}) };
  for (const [key, value] of Object.entries(isPlain(a) ? a : {})) if (says(value) || !says(out[key])) out[key] = value;
  return out;
}
const byId = (list) => new Map((Array.isArray(list) ? list : []).filter((item) => isPlain(item) && item.id).map((item) => [item.id, item]));
const stamp = (item) => Number(item && item.updatedAt) || 0;

// ---------- Histoires ----------
const textOf = (page) => String((page && page.text) || '').trim();
const cleanPages = (story) => (Array.isArray(story && story.pages) ? story.pages : []).filter(isPlain).map((page) => ({ ...page, audio: firstFile(page.audio) }));

// `win` et `other` : les pages de l'histoire gagnante et de l'autre. `otherIsLocal` : l'autre est celle du téléphone.
function mergePages(win, other, otherIsLocal) {
  const free = new Set(other);
  const sameText = win.map((page) => {
    const twin = other.find((candidate) => free.has(candidate) && textOf(candidate) === textOf(page));
    if (twin) free.delete(twin);
    return twin || null;
  });
  const out = win.map((page, i) => {
    const twin = sameText[i];
    if (twin) return { ...twin, ...page, audio: firstFile(page.audio, twin.audio) };
    const before = free.has(other[i]) ? other[i] : null;
    // Même place, autre phrase : la voix du téléphone dit l'ancienne phrase. Les deux restent ensemble, sinon la voix serait perdue.
    if (!otherIsLocal || !before || !before.audio || page.audio) return page;
    free.delete(before);
    return before;
  });
  const alone = otherIsLocal ? other.filter((page) => free.has(page) && page.audio) : [];
  return [...out, ...alone];
}

// Une histoire d'usine jamais touchée (mêmes phrases, aucune voix) laisse passer celle que la famille avait réglée.
const untouched = (story, factory) => Boolean(factory) && story.title === factory.title && !cleanPages(story).some((page) => page.audio)
  && cleanPages(story).map(textOf).join('\n') === cleanPages(factory).map(textOf).join('\n');

function mergeStory(local, recu, gagne) {
  const dated = stamp(local) && stamp(recu) && stamp(local) !== stamp(recu);
  const localWins = dated ? stamp(local) > stamp(recu) : gagne !== 'recu';
  const [win, other] = localWins ? [local, recu] : [recu, local];
  return { ...other, ...win, pages: mergePages(cleanPages(win), cleanPages(other), !localWins) };
}

export function fusionnerHistoires(local, recu, { gagne = 'local', origine = [] } = {}) {
  const incoming = byId(recu);
  const mine = byId(local);
  const factory = byId(origine);
  const out = [...mine.values()].map((story) => {
    if (!incoming.has(story.id)) return { ...story, pages: cleanPages(story) };
    return mergeStory(story, incoming.get(story.id), untouched(story, factory.get(story.id)) ? 'recu' : gagne);
  });
  for (const story of incoming.values()) if (!mine.has(story.id)) out.push({ ...story, pages: cleanPages(story) });
  return out;
}

// ---------- Routines ----------
function stepSounds(step, other = null) {
  const out = { ...step };
  for (const field of ['audioFr', 'audioDr']) {
    const sound = firstFile(step[field], other && other[field]);
    if (sound) out[field] = sound;
    else if (field in out) out[field] = null;
  }
  const audios = {};
  for (const source of [other && other.audios, step.audios]) {
    for (const [code, sound] of Object.entries(isPlain(source) ? source : {})) if (estFichier(sound)) audios[code] = sound;
  }
  if (Object.keys(audios).length || 'audios' in out) out.audios = audios;
  return out;
}
const hasSound = (step) => Boolean(firstFile(step.audioFr, step.audioDr, ...Object.values(isPlain(step.audios) ? step.audios : {})));
const stepsOf = (routine) => [...byId(routine && routine.steps).values()];

function mergeRoutine(win, other) {
  const others = byId(other.steps);
  const steps = stepsOf(win).map((step) => stepSounds(step, others.get(step.id)));
  const kept = new Set(steps.map((step) => step.id));
  // Une étape que l'autre version n'a plus, mais qui porte une voix : gardée, masquée. L'adulte la retrouve dans l'éditeur.
  for (const step of others.values()) if (!kept.has(step.id) && hasSound(step)) steps.push({ ...stepSounds(step), hidden: true });
  return { ...other, ...win, steps };
}

export function fusionnerRoutines(local, recu, { gagne = 'recent' } = {}) {
  const usable = (record) => isPlain(record) && Array.isArray(record.routines);
  if (!usable(recu)) return usable(local) ? local : null;
  if (!usable(local)) return { ...recu, routines: [...byId(recu.routines).values()].map((routine) => ({ ...routine, steps: stepsOf(routine).map((step) => stepSounds(step)) })) };
  const localWins = gagne === 'local' || (gagne !== 'recu' && stamp(local) >= stamp(recu));
  const [win, other] = localWins ? [local, recu] : [recu, local];
  const others = byId(other.routines);
  const routines = [...byId(win.routines).values()].map((routine) => mergeRoutine(routine, others.get(routine.id) || {}));
  const kept = new Set(routines.map((routine) => routine.id));
  for (const routine of others.values()) if (!kept.has(routine.id)) routines.push(mergeRoutine(routine, {}));
  return { ...other, ...win, routines, updatedAt: Math.max(stamp(local), stamp(recu)) };
}

// ---------- Dossiers du cabinet ----------
const MAX_SNAPSHOTS = 400;
function cleanSnapshots(record) {
  const byDay = new Map();
  for (const raw of Array.isArray(record && record.snapshots) ? record.snapshots : []) {
    try { const card = normalizeFollowup(raw); byDay.set(card.day, card); } catch { continue; /* fiche illisible : laissée de côté, les autres sont gardées */ }
  }
  return byDay;
}
const readable = (record) => isPlain(record) && typeof record.code === 'string' && Boolean(record.code);

export function fusionnerFiches(local, recu) {
  if (!readable(recu)) return readable(local) ? local : null;
  const snapshots = cleanSnapshots(recu);
  const base = readable(local) ? local : null;
  // Les fiches du téléphone sont gardées telles quelles ; celles du fichier ne remplissent que les jours absents.
  for (const card of (base && Array.isArray(base.snapshots) ? base.snapshots : [])) if (card && card.day) snapshots.set(card.day, card);
  const list = [...snapshots.values()].sort((a, b) => String(a.day).localeCompare(String(b.day))).slice(-MAX_SNAPSHOTS);
  const days = [base && base.createdDay, recu.createdDay].filter(filled).sort();
  const updated = [base && base.updatedDay, recu.updatedDay].filter(filled).sort();
  const named = base && filled(base.label) && base.labelIsPlaceholder !== true;
  const merged = { ...fillGaps(base, recu), code: recu.code, snapshots: list };
  if (!named && filled(recu.label)) { merged.label = recu.label; merged.labelIsPlaceholder = recu.labelIsPlaceholder === true; }
  merged.label = String(merged.label || recu.code);
  if (days.length) merged.createdDay = days[0];
  if (updated.length) merged.updatedDay = updated[updated.length - 1];
  return merged;
}

// ---------- Réglages ----------
const itemKey = (item) => (isPlain(item) ? (item.id || `${item.day || ''}-${item.ts || ''}-${item.total ?? ''}`) : JSON.stringify(item));
// Union par identifiant : la version du téléphone gagne, et ses éléments passent d'abord si la liste est bornée.
function unionById(local, incoming, max = Infinity) {
  const map = new Map(local.filter(filled).map((item) => [itemKey(item), item]));
  for (const item of incoming.filter(filled)) if (!map.has(itemKey(item))) map.set(itemKey(item), item);
  return [...map.values()].slice(0, Math.max(max, local.length));
}
const when = (item) => Number(item.ts) || Date.parse(item.day) || 0;
const inTime = (list) => [...list].sort((a, b) => when(a) - when(b));

// Le niveau d'un jeu : le plus récent, sinon celui qui a le plus d'essais, sinon le plus haut. Un niveau 1 tout neuf ne gagne pas (A02-17).
const levelRank = (state) => [stamp(state), Number(state.totalCompleted) || 0, Number(state.currentLevel ?? state.level) || 0];
function mergeLevels(local, incoming) {
  const out = { ...incoming, ...local };
  for (const id of Object.keys(out)) {
    const [mine, theirs] = [local[id], incoming[id]];
    if (!isPlain(mine) || !isPlain(theirs)) { out[id] = isPlain(mine) ? mine : (theirs ?? mine); continue; }
    const [a, b] = [levelRank(mine), levelRank(theirs)];
    const both = a[0] && b[0] ? 0 : 1; // une date d'un seul côté ne départage rien
    const at = a.findIndex((value, i) => i >= both && value !== b[i]);
    const best = at >= 0 && b[at] > a[at] ? theirs : mine;
    const highest = Math.max(Number(mine.maxUnlocked) || 0, Number(theirs.maxUnlocked) || 0);
    out[id] = highest ? { ...best, maxUnlocked: highest } : best;
  }
  return out;
}

const maxCounts = (a, b) => {
  const out = {};
  for (const source of [a, b]) {
    for (const [key, value] of Object.entries(isPlain(source) ? source : {})) out[key] = Math.max(Number(value) || 0, out[key] || 0);
  }
  return out;
};
// Mots proposés : { uni: { mot: n }, bi: { mot: { suivant: n } } }. Le plus grand nombre gagne, y compris pour les suites de mots.
function mergeAacHistory(local, incoming) {
  const bi = {};
  for (const id of new Set([...Object.keys(isPlain(incoming.bi) ? incoming.bi : {}), ...Object.keys(isPlain(local.bi) ? local.bi : {})])) {
    bi[id] = maxCounts((incoming.bi || {})[id], (local.bi || {})[id]);
  }
  return { uni: maxCounts(incoming.uni, local.uni), bi };
}

const asList = (value) => (Array.isArray(value) ? value : []);
function mergeAlbum(local, incoming) {
  return {
    ...incoming,
    ...local,
    unlocked: [...new Set([...asList(local.unlocked), ...asList(incoming.unlocked)])],
    history: inTime(unionById(asList(local.history), asList(incoming.history))).reverse().slice(0, 50), // la plus récente d'abord, comme friends.js
  };
}
const mergePath = (local, incoming) => ({ ...incoming, ...local, wins: maxCounts(incoming.wins, local.wins) });

const LIST_LIMITS = { atecHistory: Infinity, atec_history: Infinity, placeBoards: 20, visualScenes: 12, obfGrids: 200, installedThematicPacks: Infinity, decisionSwitchLog: 100 };
const FORMS = ['profile', 'clinic', 'aboutMe']; // fiches remplies par l'adulte : case par case
const TABLES = ['customSchedules', 'scheduleTempOverrides', 'touch', 'helpTypes', 'lotSSwitches', 'lotAGameStats', 'lotADemosSeen', 'eyeTrackingConfig', 'switchScan'];

function mergeObjects(key, local, incoming, neuf) {
  if (key === 'levels') return mergeLevels(local, incoming);
  if (key === 'aacHistory') return mergeAacHistory(local, incoming);
  if (key === 'friendsAlbum') return mergeAlbum(local, incoming);
  if (key === 'orthoPath') return mergePath(local, incoming);
  if (hasPrefix(key)) return (Number(incoming.trialCount) || 0) > (Number(local.trialCount) || 0) ? incoming : local;
  // Ce que l'adulte a écrit ici (prénom, âge, fiche « Sur moi ») reste toujours ; « clinic » a des valeurs toutes faites, elle ne compte pas.
  if (FORMS.includes(key)) return neuf && key === 'clinic' ? fillGaps(incoming, local) : fillGaps(local, incoming);
  if (TABLES.includes(key)) return neuf ? { ...local, ...incoming } : { ...incoming, ...local };
  return neuf ? incoming : local;
}

// Un choix déjà fait sur ce téléphone reste ; le fichier remplit ce qui manque (A02-16). Sur un téléphone neuf, c'est l'inverse :
// la langue, la taille de grille et les réglages de la famille reviennent comme avant.
export function fusionnerReglage(cle, local, recu, { neuf = false, origine = [] } = {}) {
  if (cle === 'carnetJour') return mergeCarnet(local, recu);
  if (cle === 'focusGoals') return normalizeFocus(mergeFocusById(local, recu));
  if (cle === 'pinnedTips') return normalizePinned(mergeFocusById(local, recu));
  if (cle === 'stories') return fusionnerHistoires(local, recu, { gagne: neuf ? 'recu' : 'local', origine });
  // Lot AL (A09-21) : le curseur suivi par la caméra se choisit sur chaque appareil. Une sauvegarde n'allume jamais la caméra d'un autre téléphone.
  if (cle === 'eyeTrackingConfig' && isPlain(recu)) return { ...(isPlain(local) ? mergeObjects(cle, local, recu, neuf) : recu), headCamera: isPlain(local) && local.headCamera === true };
  if (!filled(local)) return recu;
  if (!filled(recu)) return local;
  if (cle in LIST_LIMITS) {
    const merged = unionById(asList(local), asList(recu), LIST_LIMITS[cle]);
    return cle.startsWith('atec') || cle === 'decisionSwitchLog' ? inTime(merged) : merged;
  }
  if (cle === 'onlyReviewed') return local;
  if (cle === 'emojiSkinTone') return local === 'default' ? recu : local;
  if (isPlain(local) && isPlain(recu)) return mergeObjects(cle, local, recu, neuf);
  return neuf ? recu : local;
}

// ---------- Contrôle d'un fichier (A02-47) ----------
const LISTS = ['stories', 'atecHistory', 'atec_history', 'placeBoards', 'visualScenes', 'obfGrids', 'installedThematicPacks', 'decisionSwitchLog',
  'kidShortcuts', 'carnetJour', 'focusGoals', 'pinnedTips'];
const OBJECTS = ['levels', 'aacHistory', 'friendsAlbum', 'orthoPath', 'toiletReminder', ...FORMS, ...TABLES];
const SIMPLE = ['string', 'number', 'boolean'];
function validSetting(key, value) {
  if (!filled(value)) return key === 'therapistName' && value === '';
  if (key === 'lang') return LANGS.some((lang) => lang.code === value);
  if (key === 'cols') return GRID_SIZES.includes(Number(value));
  if (LISTS.includes(key)) return Array.isArray(value);
  if (OBJECTS.includes(key) || hasPrefix(key)) return isPlain(value);
  if (key === 'twinLang') return isPlain(value);
  return SIMPLE.includes(typeof value) || isPlain(value);
}
export function reglagesValides(reglages) {
  const out = {};
  for (const [key, value] of Object.entries(isPlain(reglages) ? reglages : {})) {
    if (validSetting(key, value)) out[key] = key === 'cols' ? Number(value) : value;
  }
  return out;
}
