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
//                              gagne peut aussi être une fonction (histoire du téléphone, histoire reçue) => 'local' | 'recu'.
//   fusionnerRoutines(local, recu, { gagne = 'recent', base = null, doute = false })   fiche { id: 'routines', routines, updatedAt }, par
//                              routine puis par étape. gagne : 'recent' (updatedAt), 'local' ou 'recu'. base : la même fiche à la dernière
//                              synchro. doute : tout garder quand on ne sait pas qui a changé quoi (synchro).
//                              Une voix ne passe jamais d'une activité à une autre (A13-04).
//   preferencesRecues(prefs)   préférences de « Ma journée » venues d'un autre téléphone, sans son choix du moment (routineMoment).
//   pareil(a, b), contientFichier(valeur)   comparer deux contenus ; y a-t-il un son ou une photo dedans ?
//   fusionnerFiches(local, recu)   un dossier du cabinet { code, label, snapshots… } : une fiche par jour, celle du téléphone gagne.
//                              Rend null si les deux sont illisibles.
//   fusionnerReglage(cle, local, recu, { neuf = false, origine })   règle de fusion d'un réglage. neuf = téléphone sans vraies données.
//   fusionnerAtteints(local, recu)   dates « Atteint le… » (objectifs-atteints.js) : aucune ne se perd, la plus ancienne gagne.
//   rappelsPropres(valeur), fusionnerRappels(local, recu)   01/01/2027 : le compte des rappels des toilettes (rappel-toilettes.js). Réunion, jour par jour ;
//                              un rappel vu sur deux téléphones compte une fois.
//   phrasesPropres(valeur), fusionnerPhrases(local, recu, { neuf })   11.19 : les phrases des jeux changées par la famille (voix-famille.js).
//   estSon(valeur), rangerSon(fichier), fichierDuSon(son), rangerSons(valeur)   11.19 : une voix rangée en octets { octets, type }. En navigation
//                              privée, Safari refuse de ranger un fichier entier, et la voix n'était pas gardée ; les octets passent partout.
//   reglagesValides(reglages)  copie sans les valeurs impossibles (fichier abîmé).
// Règle commune : un son ou une photo du téléphone n'est JAMAIS remplacé par rien ni par {} ; il ne peut l'être que par un vrai fichier.
// Aucune fonction ne modifie ce qu'elle reçoit.
// Dépendances : carnet.js, focus-goals.js, followup-schema.js, grid-layout.js, languages.js. Journal erreurs : aucun.
// Tests : tools/test-lot-al-a02.mjs, tools/test-lot-al-a04.mjs, tools/test-lexique.mjs, tools/test-partie-2-a.mjs (rappels).
import { mergeCarnet } from './carnet.js';
import { normalizeFocus, normalizePinned, mergeById as mergeFocusById } from './focus-goals.js';
import { completerDetails, normalizeFollowup } from './followup-schema.js';
import { GRID_SIZES } from './grid-layout.js';
import { LANGS } from './languages.js';

export const EXPORTED_SETTINGS = ['lang', 'twinLang', 'cols', 'darijaScript', 'amazighScript', 'clinic', 'profile', 'toiletReminder', 'levels',
  'customSchedules', 'scheduleTempOverrides', 'stories', 'atecHistory', 'atec_history', 'aacHistory', 'touch', 'switchScan', 'eyeTrackingConfig',
  'visualStyle', 'childGender', 'therapistName', 'speechCloudAllowed', 'friendsAlbum', 'hideFriends', 'timerShowNumbers', 'uppercaseText',
  'placeBoards', 'visualScenes', 'talkMode', 'onlyReviewed', 'emojiSkinTone', 'localNumbers', 'kidShortcuts', 'carnetJour', 'focusGoals',
  'pinnedTips', 'obfGrids', 'installedThematicPacks', 'orthoPath', 'wordOfWeekId', 'sessionLength', 'helpTypes', 'lotSSwitches', 'equalPraise',
  'hintDelaySec', 'fixedChoiceCount', 'calmMode', 'ratingDetail', 'lotAGameStats', 'lotADemosSeen', 'decisionSwitchLog', 'followupCode',
  'followupTherapistCode', 'goalsReached',
  'toiletRappels', // 01/01/2027 : sans ce compte, la moyenne des accidents redeviendrait fausse après une restauration (rappel-toilettes.js)
  'phrasesJeux', // 11.19 : la voix et les mots de la famille dans les jeux (voix-famille.js)
  'ficheFor', 'ficheWords', 'proPlans', 'proPlanAnswers']; // Lot AM : pour qui est la fiche, et les plans reçus du psychologue et de l'orthophoniste
export const EXPORTED_PREFIXES = ['trialState:']; // les essais en cours de chaque jeu
const hasPrefix = (key) => EXPORTED_PREFIXES.some((prefix) => key.startsWith(prefix));
export const isExportedKey = (key) => EXPORTED_SETTINGS.includes(key) || hasPrefix(String(key));
export const exportedKeys = (allKeys = []) => [...EXPORTED_SETTINGS, ...allKeys.filter((key) => typeof key === 'string' && hasPrefix(key))];

// ---------- Fichiers (sons, photos, vidéos) ----------
export const estFichier = (value) => Boolean(value) && typeof value === 'object' && typeof value.arrayBuffer === 'function' && typeof value.size === 'number';
const asList = (value) => (Array.isArray(value) ? value : []);
const isPlain = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value) && !estFichier(value);

// 11.19 : une voix rangée en octets. Ici, elle compte comme un fichier.
export const estSon = (value) => isPlain(value) && Number(value.octets?.byteLength) > 0 && typeof value.octets.slice === 'function';
export const rangerSon = async (fichier) => (estFichier(fichier) && fichier.size > 0 ? { octets: await fichier.arrayBuffer(), type: String(fichier.type || '') } : null);
export const fichierDuSon = (son) => (estSon(son) ? new Blob([son.octets], { type: son.type }) : null);
export async function rangerSons(valeur) {
  if (estFichier(valeur)) return rangerSon(valeur);
  if (!isPlain(valeur) || estSon(valeur)) return valeur;
  const out = {};
  for (const [key, value] of Object.entries(valeur)) out[key] = await rangerSons(value);
  return out;
}

export function sansFichiers(valeur) {
  if (estFichier(valeur) || estSon(valeur)) return null;
  if (Array.isArray(valeur)) return valeur.map(sansFichiers);
  if (!isPlain(valeur)) return valeur;
  return Object.fromEntries(Object.entries(valeur).map(([key, value]) => [key, sansFichiers(value)]));
}

// Même contenu ? null, absent, [] et {} (même rempli de null) se valent ; deux fichiers sont les mêmes s'ils ont la même taille et le même type.
const rien = (value) => value === undefined || value === null || (Array.isArray(value) ? !value.length : isPlain(value) && Object.values(value).every(rien));
export function pareil(a, b) {
  if (a === b || (rien(a) && rien(b))) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (estFichier(a) || estFichier(b)) return estFichier(a) && estFichier(b) && a.size === b.size && a.type === b.type;
  if (estSon(a) || estSon(b)) return estSon(a) && estSon(b) && a.octets.byteLength === b.octets.byteLength && a.type === b.type;
  if (Array.isArray(a) !== Array.isArray(b) || (Array.isArray(a) && a.length !== b.length)) return false;
  return Object.keys({ ...a, ...b }).every((key) => pareil(a[key], b[key]));
}
export const contientFichier = (value) => estFichier(value) || estSon(value) || (value && typeof value === 'object' ? Object.values(value).some(contientFichier) : false);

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
    const other = incoming.get(story.id);
    const choice = typeof gagne === 'function' ? gagne(story, other) : gagne;
    return mergeStory(story, other, untouched(story, factory.get(story.id)) ? 'recu' : choice);
  });
  for (const story of incoming.values()) if (!mine.has(story.id)) out.push({ ...story, pages: cleanPages(story) });
  return out;
}

// ---------- Routines ----------
// Lot AL (A13-04, demande de A13) : une voix dit UNE activité. Une étape remplacée (« dents » devenu « dessin animé ») ne reprend jamais la
// voix de l'ancienne : celle-ci attend dans `avant`, la liste des activités gardées par « Ma journée » (schedule-day.js, remplacerEtape).
const FICHE_ACTIVITE = ['emoji', 'fr', 'dr', 'ar', 'minutes', 'sub', 'goalId', 'photo', 'audioFr', 'audioDr', 'audios'];
const activite = (step) => String((step && step.fr) || '').trim();
const plainAudios = (step) => Object.entries(isPlain(step && step.audios) ? step.audios : {});
const hasSound = (step) => Boolean(firstFile(step.audioFr, step.audioDr, ...plainAudios(step).map(([, sound]) => sound)));

// Les voix de `step`, complétées par celles d'une autre version de la MÊME activité. {} (son perdu par une ancienne version) devient null.
function sameSounds(step, other = null) {
  const out = { ...step };
  for (const field of ['audioFr', 'audioDr']) {
    const sound = firstFile(step[field], other && other[field]);
    if (sound) out[field] = sound;
    else if (field in out) out[field] = null;
  }
  const audios = Object.fromEntries([...plainAudios(other), ...plainAudios(step)].filter(([, sound]) => estFichier(sound)));
  if (Object.keys(audios).length || 'audios' in out) out.audios = audios;
  return out;
}

// Réunit des listes `avant` : une fiche par activité, celle qui a une voix gagne sur celle qui n'en a pas.
function mergeBefore(...lists) {
  const byName = new Map();
  for (const item of lists.flat()) {
    if (!isPlain(item) || !activite(item)) continue;
    const known = byName.get(activite(item));
    byName.set(activite(item), known ? sameSounds(known, item) : sameSounds(item));
  }
  return byName;
}

// `conflit` : les deux versions ont changé l'étape. L'autre activité attend aussi dans `avant`, même sans voix : rien n'est perdu.
function stepSounds(step, other = null, conflit = false) {
  const twin = other && activite(other) === activite(step) ? other : null;
  const replaced = other && !twin && activite(other) && (conflit || hasSound(other)) ? Object.fromEntries(FICHE_ACTIVITE.filter((key) => key in other).map((key) => [key, other[key]])) : null;
  const before = mergeBefore(asList(step.avant), asList(other && other.avant), replaced ? [replaced] : []);
  let out = sameSounds(step, twin);
  // L'activité a pu être remise ici alors que sa voix attend encore dans `avant` de l'autre version.
  if (before.has(activite(step))) { out = sameSounds(out, before.get(activite(step))); before.delete(activite(step)); }
  if (before.size || 'avant' in out) out.avant = [...before.values()];
  return out;
}
const stepsOf = (routine) => [...byId(routine && routine.steps).values()];
// Même contenu, sans compter les voix (elles ne voyagent pas toujours).
const memesMots = (a, b) => pareil(sansFichiers(a), sansFichiers(b));

// `base` : la même routine à la dernière synchro réussie, connue des deux téléphones (null si on ne la connaît pas). `doute` : sans base,
// personne ne sait qui a changé quoi : les étapes que l'autre version a en plus restent, visibles, et l'adulte choisit dans l'éditeur.
function mergeRoutine(win, other, base = null, doute = false) {
  const others = byId(other.steps);
  const known = byId(base && base.steps);
  const steps = stepsOf(win).map((step) => {
    const theirs = others.get(step.id);
    const before = known.get(step.id);
    // Lot AL (A04-02) : seule l'autre version a changé cette étape depuis la dernière synchro. C'est ce changement qui compte.
    const onlyTheirs = theirs && before && memesMots(step, before) && !memesMots(theirs, before);
    const conflit = before ? theirs && !memesMots(step, before) && !memesMots(theirs, before) : doute;
    return onlyTheirs ? stepSounds(theirs, step) : stepSounds(step, theirs, conflit);
  });
  const kept = new Set(steps.map((step) => step.id));
  for (const step of others.values()) {
    if (kept.has(step.id)) continue;
    const before = known.get(step.id);
    // Ajoutée, ou changée, dans l'autre version depuis la dernière synchro (ou on ne le sait pas) : elle est gardée telle quelle.
    if (base ? !before || !memesMots(step, before) : doute) steps.push(stepSounds(step));
    // Une étape que l'autre version n'a plus, mais qui porte une voix : gardée, masquée. L'adulte la retrouve dans l'éditeur.
    else if (hasSound(step) || asList(step.avant).some(hasSound)) steps.push({ ...stepSounds(step), hidden: true });
  }
  return { ...other, ...win, steps };
}

export function fusionnerRoutines(local, recu, { gagne = 'recent', base = null, doute = false } = {}) {
  const usable = (record) => isPlain(record) && Array.isArray(record.routines);
  if (!usable(recu)) return usable(local) ? local : null;
  if (!usable(local)) return { ...recu, routines: [...byId(recu.routines).values()].map((routine) => ({ ...routine, steps: stepsOf(routine).map((step) => stepSounds(step)) })) };
  const localWins = gagne === 'local' || (gagne !== 'recu' && stamp(local) >= stamp(recu));
  const [win, other] = localWins ? [local, recu] : [recu, local];
  const others = byId(other.routines);
  const known = byId(usable(base) ? base.routines : []);
  const routines = [...byId(win.routines).values()].map((routine) => mergeRoutine(routine, others.get(routine.id) || {}, known.get(routine.id), doute));
  const kept = new Set(routines.map((routine) => routine.id));
  for (const routine of others.values()) if (!kept.has(routine.id)) routines.push(mergeRoutine(routine, {}));
  return { ...other, ...win, routines, updatedAt: Math.max(stamp(local), stamp(recu)) };
}

// Les préférences de « Ma journée » d'un autre téléphone : `routineMoment` (« 2026-12-23|matin ») est le choix fait là-bas ce jour-là.
export function preferencesRecues(prefs) {
  return Object.fromEntries(Object.entries(isPlain(prefs) ? prefs : {}).filter(([key]) => key !== 'routineMoment'));
}

// ---------- Dossiers du cabinet ----------
const MAX_SNAPSHOTS = 400;
function cleanSnapshots(record) {
  const byDay = new Map();
  for (const raw of Array.isArray(record && record.snapshots) ? record.snapshots : []) {
    // 11.11 : deux fiches du même jour (une pour le psychologue, une pour l'orthophoniste) se complètent, comme à la réception (followup-schema.js).
    try { const card = normalizeFollowup(raw); byDay.set(card.day, completerDetails(card, byDay.get(card.day))); } catch { continue; /* fiche illisible : laissée de côté, les autres sont gardées */ }
  }
  return byDay;
}
const readable = (record) => isPlain(record) && typeof record.code === 'string' && Boolean(record.code);

export function fusionnerFiches(local, recu) {
  if (!readable(recu)) return readable(local) ? local : null;
  const snapshots = cleanSnapshots(recu);
  const base = readable(local) ? local : null;
  // Les fiches du téléphone sont gardées ; celles du fichier remplissent les jours absents et, le même jour, le détail que la fiche du téléphone n'a pas.
  for (const card of (base && Array.isArray(base.snapshots) ? base.snapshots : [])) if (card && card.day) snapshots.set(card.day, completerDetails(card, snapshots.get(card.day)));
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

function mergeAlbum(local, incoming) {
  return {
    ...incoming,
    ...local,
    unlocked: [...new Set([...asList(local.unlocked), ...asList(incoming.unlocked)])],
    history: inTime(unionById(asList(local.history), asList(incoming.history))).reverse().slice(0, 50), // la plus récente d'abord, comme friends.js
  };
}
const mergePath = (local, incoming) => ({ ...incoming, ...local, wins: maxCounts(incoming.wins, local.wins) });

// 11.07 (réponse 48) : les dates « Atteint le… ». Deux téléphones : toutes les dates sont gardées, la plus ancienne gagne. Les repères de lecture
// (vus, jour, lus) sont ceux de ce téléphone ; `depuis` est la première mise à jour des deux, et ce qui était avant est relu une fois.
export function fusionnerAtteints(local, recu) {
  const [ici, la] = [isPlain(local) ? local : {}, isPlain(recu) ? recu : {}];
  const [a, b] = [isPlain(ici.atteints) ? ici.atteints : {}, isPlain(la.atteints) ? la.atteints : {}];
  const atteints = {};
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const dates = [a[id], b[id]].filter((x) => isPlain(x) && typeof x.jour === 'string').sort((x, y) => (x.jour < y.jour ? -1 : 1));
    if (dates.length) atteints[id] = { ...dates[0], ...(dates.some((x) => x.avant === true) ? { avant: true } : {}) };
  }
  const depuis = Math.min(...[ici.depuis, la.depuis].map(Number).filter((x) => x > 0));
  if (!Number.isFinite(depuis)) return { ...ici, atteints };
  return { ...ici, v: 1, depuis, ...(depuis === ici.depuis ? {} : { vus: -1 }), atteints };
}

// 11.19 : les phrases des jeux changées par la famille. Une fiche abîmée, ou qui ne porte ni mots ni voix, n'est pas gardée.
export function phrasesPropres(valeur) {
  const out = {};
  for (const [cle, p] of Object.entries(isPlain(valeur) ? valeur : {})) {
    if (!isPlain(p) || typeof p.dit !== 'string' || typeof p.lang !== 'string' || !cle.startsWith(`${p.lang}|`)) continue;
    const texte = typeof p.texte === 'string' ? p.texte : '';
    const audio = estSon(p.audio) ? p.audio : null;
    if (texte.trim() || audio) out[cle] = { ...p, affiche: typeof p.affiche === 'string' ? p.affiche : '', texte, audio };
  }
  return out;
}
// Phrase par phrase. Le téléphone gagne (un téléphone neuf : le fichier). Une voix ne passe jamais sur d'autres mots : elle ne sert que si
// les mots sont les mêmes. Et la voix du téléphone n'est jamais remplacée par rien : face à une phrase reçue sans voix, celle du téléphone reste.
export function fusionnerPhrases(local, recu, { neuf = false } = {}) {
  const [a, b] = neuf ? [phrasesPropres(recu), phrasesPropres(local)] : [phrasesPropres(local), phrasesPropres(recu)];
  const out = { ...b, ...a };
  for (const cle of Object.keys(a)) {
    if (!b[cle]?.audio || a[cle].audio) continue;
    if (a[cle].texte === b[cle].texte) out[cle] = { ...a[cle], audio: b[cle].audio }; else if (neuf) out[cle] = b[cle];
  }
  return out;
}

// 01/01/2027 : { v: 1, jours: { '2027-01-31': [identités] } }. L'identité d'un rappel est l'heure où il devait sonner la première fois. Un rappel
// affiché à deux jours différents (deux téléphones, autour de minuit) reste au premier : il ne compte qu'une fois.
const JOUR = /^\d{4}-\d{2}-\d{2}$/;
export function rappelsPropres(valeur) {
  const vus = new Set();
  const jours = {};
  for (const [jour, liste] of Object.entries(isPlain(valeur?.jours) ? valeur.jours : {}).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const neufs = JOUR.test(jour) ? [...new Set(asList(liste))].filter((id) => Number.isFinite(id) && id > 0 && !vus.has(id)).sort((a, b) => a - b) : [];
    neufs.forEach((id) => vus.add(id));
    if (neufs.length) jours[jour] = neufs;
  }
  return { v: 1, jours };
}
export function fusionnerRappels(local, recu) {
  const [a, b] = [rappelsPropres(local).jours, rappelsPropres(recu).jours];
  return rappelsPropres({ jours: Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((jour) => [jour, [...asList(a[jour]), ...asList(b[jour])]])) });
}

const LIST_LIMITS = { atecHistory: Infinity, atec_history: Infinity, placeBoards: 20, visualScenes: 12, obfGrids: 200, installedThematicPacks: Infinity, decisionSwitchLog: 100 };
const FORMS = ['profile', 'clinic', 'aboutMe']; // fiches remplies par l'adulte : case par case
const TABLES = ['customSchedules', 'scheduleTempOverrides', 'touch', 'helpTypes', 'lotSSwitches', 'lotAGameStats', 'lotADemosSeen', 'eyeTrackingConfig', 'switchScan'];

function mergeObjects(key, local, incoming, neuf) {
  if (key === 'levels') return mergeLevels(local, incoming);
  if (key === 'aacHistory') return mergeAacHistory(local, incoming);
  if (key === 'friendsAlbum') return mergeAlbum(local, incoming);
  if (key === 'goalsReached') return fusionnerAtteints(local, incoming);
  if (key === 'toiletRappels') return fusionnerRappels(local, incoming);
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
  if (cle === 'phrasesJeux') return fusionnerPhrases(local, recu, { neuf });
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
const OBJECTS = ['phrasesJeux', 'proPlans', 'proPlanAnswers', 'goalsReached', 'levels', 'aacHistory', 'friendsAlbum', 'orthoPath', 'toiletReminder', 'toiletRappels', ...FORMS, ...TABLES];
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
