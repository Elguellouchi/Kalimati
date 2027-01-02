// sync-fusion.js — Les règles de la synchro entre deux téléphones : qui a raison, ce qui s'ajoute, ce qui a été supprimé.
// Lot AL (A04) : rien de ce que ce téléphone a de plus récent n'est perdu ; en cas de doute, les deux versions restent.
// Module sans écran, sans base et sans réseau : il calcule, cloud-sync.js lit, écrit et envoie.
//
// Vocabulaire :
//   base       ce que ce téléphone a envoyé la dernière fois (réglage cloudSyncBase). Elle dit QUI a changé depuis : si le paquet reçu vaut la
//              base, l'autre n'a rien changé et le téléphone garde le sien ; si le téléphone vaut la base, c'est l'autre qui a changé.
//   suivi      vrai si le paquet reçu a été fabriqué APRÈS avoir lu le nôtre (son arbre `ancetres` contient notre dernier envoi). Sans
//              cela, un paquet différent peut être seulement plus vieux : le téléphone garde alors le sien.
//   traces     { 'trials:ID': date } : suppressions faites par un adulte (réglage syncDeleted, écrit par db.js et views.js).
//   envoyees   { 'cards:ID': date } : dates des fiches de notre dernier envoi, et `tracesEnvoyees` ses suppressions. Avec `suivi`, une fiche
//              d'ici qui n'a pas bougé depuis laisse passer celle de l'autre téléphone, qui l'a lue avant de la changer : l'heure des deux
//              téléphones ne compte plus (A04-19). Les dates ne départagent que deux changements faits chacun de son côté.
// Paquet : le schéma « kalimati-sync-v1 » ne change pas, la version 11.06 le lit. Ce qui est nouveau est dans `suite`, qu'elle ignore.
// Dépendances : donnees-famille.js, grid-layout.js, lexique-core.js, mots-corriges.js, media.js.
// API exportée : quand, tropRecent, horloge, corrigerDates, remettreALHeure, depuisEnvoi, nettoyerTraces, reunirTraces, fusionnerJournal, enTextes, enSons, voixDes, porteUneVoix, poserVoix,
//   fichiersDe, garnirCarte, fusionnerCartes, fusionnerNiveaux, fusionnerCarnet, reglageRecu, texteHistoire, histoiresPropres, empreinteHistoire, histoiresRecues, suppressionsDepuis, cleAtec,
//   fusionnerAtec, daterReglages, photosParties, photoDejaPartie, mediasDuPaquet, mediasARetransmettre, MEDIAS_JOURS, PAQUET_MAX, tailleDuPaquet, alleger.
// État partagé : aucun. Journal erreurs : aucun.
// Tests : tools/test-lot-al-a04.mjs, tools/test-cloud-lexique.mjs.
import { blobToDataUrl, dataUrlToBlob } from '../media.js';
import { contientFichier, estFichier, fusionnerReglage, pareil, sansFichiers } from './donnees-famille.js';
import { freeRestoredPlaces, mergeCardLayout } from './grid-layout.js';
import { isLexicallyCustomized, mergeLexicalCard } from './lexique-core.js';
import { corrigerMots } from './mots-corriges.js';

const estObjet = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value) && !estFichier(value);
const liste = (value) => (Array.isArray(value) ? value : []);
const nombre = (value) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? n : 0; };
const vide = (value) => value === undefined || value === null || value === '';
const UN_JOUR = 86400000;
// Numéro court d'un texte (FNV-1a). Ce n'est pas un secret, il reste dans le paquet chiffré.
function code32(texte) {
  let code = 0x811c9dc5;
  for (let i = 0; i < texte.length; i += 1) code = Math.imul(code ^ texte.charCodeAt(i), 0x01000193) >>> 0;
  return code.toString(16).padStart(8, '0');
}
const sans = (value, ...cles) => Object.fromEntries(Object.entries(value).filter(([cle]) => !cles.includes(cle)));

// ---------- Dates ----------
// Date de la dernière modification faite par un adulte. L'heure de l'essai (ts) n'en est pas une : elle ne change pas quand on corrige.
export const quand = (item) => Math.max(nombre(item?.updatedAt), nombre(item?.meta?.corrigeLe));

// Lot AL (A04-19) : un téléphone réglé un mois trop tard donnait à ses cartes des dates impossibles, qui gagnaient toujours. `exportedAt` est
// l'heure de cet appareil au moment de l'envoi, `serveur` la vraie heure : l'écart corrige ses dates. Une date encore à venir ne vaut rien (1).
const MARGE = 120000;
export const tropRecent = (date, now = Date.now()) => nombre(date) > now + MARGE;
export function horloge({ exportedAt, serveur = 0, now = Date.now() } = {}) {
  const recu = nombre(serveur) || now;
  const avance = nombre(exportedAt) - recu > MARGE ? nombre(exportedAt) - recu : 0;
  const maintenant = Math.max(now, recu);
  return (value) => {
    const date = nombre(value);
    if (!date || date <= maintenant + MARGE) return date;
    const vraie = date - avance;
    return avance && vraie <= maintenant + MARGE ? Math.max(1, vraie) : 1;
  };
}

// Remet à l'heure toutes les dates de modification d'un paquet reçu. L'heure des essais et des notes (ts) n'est jamais changée.
export function corrigerDates(value, fixer) {
  if (Array.isArray(value)) return value.map((item) => corrigerDates(item, fixer));
  if (!estObjet(value)) return value;
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === '__proto__') continue; // v10.5 (S17) : jamais un nom piégé venu d'un paquet
    out[key] = (key === 'updatedAt' || key === 'corrigeLe') && typeof item === 'number' ? fixer(item) : corrigerDates(item, fixer);
  }
  return out;
}

// L'heure de CE téléphone était en avance et vient d'être corrigée : ses fiches gardaient des dates à venir, qui gagnaient toujours. Déjà envoyée
// (avant `dernierEnvoi`), une version de l'autre téléphone peut passer (1) ; sinon elle date de maintenant.
const dateRemise = (date, { now, dernierEnvoi = 0 }) => (date <= dernierEnvoi ? 1 : now);
export function remettreALHeure(item, { now = Date.now(), dernierEnvoi = 0 } = {}) {
  if (!estObjet(item) || !tropRecent(quand(item), now)) return item;
  const date = dateRemise(quand(item), { now, dernierEnvoi });
  return { ...item, updatedAt: date, ...(item.meta?.corrigeLe ? { meta: { ...item.meta, corrigeLe: date } } : {}) };
}

// Rend { intacte(sorte, item), revenue(cle) } : la fiche d'ici n'a pas bougé depuis notre envoi ; la fiche supprimée ici a été gardée exprès là-bas.
export const depuisEnvoi = ({ suivi = false, envoyees = {}, tracesEnvoyees = {}, leurs = {} } = {}) => ({
  intacte: (sorte, item) => suivi && quand(item) === nombre(envoyees[`${sorte}:${item.id}`]),
  revenue: (cle) => suivi && nombre(tracesEnvoyees[cle]) > 0 && !leurs[cle],
});

// ---------- Suppressions ----------
const SORTES = ['cards', 'trials', 'schedule', 'abc', 'atec', 'visual', 'stories'];
const TRACES_JOURS = 400; // un téléphone resté éteint plus d'un an peut ramener une donnée supprimée : mieux vaut cela qu'une liste sans fin
export function nettoyerTraces(brut, { now = Date.now(), fixer = nombre } = {}) {
  const out = {};
  for (const [key, value] of Object.entries(estObjet(brut) ? brut : {})) {
    const date = Math.min(fixer(value), now + MARGE); // jamais une suppression datée de plus tard
    if (key.length <= 200 && SORTES.includes(key.split(':')[0]) && date > now - TRACES_JOURS * UN_JOUR) out[key] = date;
  }
  return out;
}
export function reunirTraces(a, b) {
  const out = { ...a };
  for (const [key, date] of Object.entries(b)) out[key] = Math.max(nombre(out[key]), date);
  return out;
}

// ---------- Journaux (essais, notes, coches) ----------
// `ici` et `recus` : deux listes. `miennes`, `leurs` : traces de chaque côté ; `oubliees` reçoit celles qui ne valent plus rien. `depuis` :
// essais plus anciens rangés sur ce téléphone (storage-screen.js), à ne pas reprendre.
export function fusionnerJournal(sorte, ici, recus, { miennes = {}, leurs = {}, oubliees = new Set(), depuis = 0, now = Date.now(), dernierEnvoi = 0, ...envoi } = {}) {
  const { intacte, revenue } = depuisEnvoi({ ...envoi, leurs });
  const mien = new Map(ici.filter((item) => item && item.id).map((item) => [item.id, remettreALHeure(item, { now, dernierEnvoi })]));
  const puts = new Map(ici.filter((item) => item && item.id && mien.get(item.id) !== item).map((item) => [item.id, mien.get(item.id)]));
  const removed = [];
  let ajoutes = 0;
  let corriges = 0;
  for (const [id, item] of mien) {
    const cle = `${sorte}:${id}`;
    if (miennes[cle]) { // supprimé ici, puis remis : la suppression ne vaut plus, et la fiche doit être plus récente qu'elle
      oubliees.add(cle);
      if (quand(item) <= Math.max(miennes[cle], nombre(leurs[cle]))) puts.set(id, { ...item, updatedAt: Math.max(miennes[cle], nombre(leurs[cle])) + 1 });
    } else if (leurs[cle]) {
      if (quand(item) > leurs[cle] && !intacte(sorte, item)) oubliees.add(cle); // corrigé ici depuis : il reste
      else { removed.push(id); puts.delete(id); }
    }
  }
  for (const item of recus) {
    const cle = `${sorte}:${item.id}`;
    const garde = puts.get(item.id) || mien.get(item.id);
    if (!garde) {
      const trace = Math.max(nombre(miennes[cle]), nombre(leurs[cle]));
      if ((trace && quand(item) <= trace && !revenue(cle)) || (depuis && nombre(item.ts) < depuis)) continue;
      if (trace) oubliees.add(cle);
      puts.set(item.id, item);
      ajoutes += 1;
    } else if (!removed.includes(item.id) && (quand(item) > quand(garde) || (quand(item) && quand(item) !== quand(garde) && intacte(sorte, garde)))) {
      puts.set(item.id, { ...garde, ...item });
      corriges += 1;
    }
  }
  return { puts: [...puts.values()], removed, ajoutes, corriges };
}

// ---------- Sons et photos en texte (le paquet ne transporte que du texte) ----------
const estTexteMedia = (value) => typeof value === 'string' && value.startsWith('data:');
export async function enTextes(value) {
  if (estFichier(value)) return blobToDataUrl(value);
  if (Array.isArray(value)) { const out = []; for (const item of value) out.push(await enTextes(item)); return out; }
  if (!estObjet(value)) return value;
  const out = {};
  for (const [key, item] of Object.entries(value)) out[key] = await enTextes(item);
  return out;
}
export async function enSons(value) {
  if (estTexteMedia(value)) { try { const son = await dataUrlToBlob(value); return son.size ? son : null; } catch { return null; } }
  if (Array.isArray(value)) { const out = []; for (const item of value) out.push(await enSons(item)); return out; }
  if (!estObjet(value)) return value;
  const out = {};
  for (const [key, item] of Object.entries(value)) if (key !== '__proto__') out[key] = await enSons(item);
  return out;
}

// Les voix des histoires et des routines voyagent à part, avec la phrase qu'elles disent : l'ancienne version de l'appli mettait à leur place
// un {} vide, qui effaçait la voix de l'autre téléphone (A04-01).
const SONS_ETAPE = ['audioFr', 'audioDr', 'audios'];
const extrait = (step) => ({ id: step.id, fr: step.fr, ...Object.fromEntries(SONS_ETAPE.filter((key) => contientFichier(step[key])).map((key) => [key, step[key]])) });
export function voixDes(histoires, routines) {
  const pages = liste(histoires).map((story) => ({ id: story.id, pages: liste(story.pages).filter((page) => estFichier(page?.audio)).map((page) => ({ text: page.text, audio: page.audio })) }))
    .filter((story) => story.pages.length);
  const etapes = liste(routines?.routines).map((routine) => ({ id: routine.id, steps: liste(routine.steps).flatMap((step) => [step, ...liste(step.avant).map((avant) => ({ ...avant, id: step.id }))])
    .filter((step) => SONS_ETAPE.some((key) => contientFichier(step[key]))).map(extrait) })).filter((routine) => routine.steps.length);
  return { histoires: pages, routines: etapes };
}
// Une histoire ou une routine porte-t-elle, ou portait-elle, une voix ? Un paquet de l'ancienne version la montre par un {} vide.
const SONS = ['audio', 'audioFr', 'audioDr'];
export const porteUneVoix = (value) => (Array.isArray(value) ? value.some(porteUneVoix) : estObjet(value) && Object.entries(value).some(([key, item]) => (SONS.includes(key)
  ? Boolean(item) && typeof item === 'object' : key === 'audios' ? Object.values(estObjet(item) ? item : {}).some((son) => son && typeof son === 'object') : porteUneVoix(item))));
// Pose les voix reçues là où il en manque, sur la même phrase ou la même activité seulement. Une voix d'ici n'est jamais remplacée.
const memeTexte = (a, b) => String(a || '').trim() === String(b || '').trim();
export function poserVoix({ histoires, routines }, voix) {
  const parHistoire = new Map(liste(voix?.histoires).filter(estObjet).map((story) => [story.id, liste(story.pages)]));
  const parRoutine = new Map(liste(voix?.routines).filter(estObjet).map((routine) => [routine.id, liste(routine.steps)]));
  const histoiresPosees = liste(histoires).map((story) => ({ ...story, pages: liste(story.pages).map((page) => {
    const son = estFichier(page?.audio) ? null : liste(parHistoire.get(story.id)).find((recue) => estFichier(recue?.audio) && memeTexte(recue.text, page?.text));
    return son ? { ...page, audio: son.audio } : page;
  }) }));
  const garnir = (step, recues) => {
    const source = recues.find((recue) => recue.id === step.id && memeTexte(recue.fr, step.fr));
    if (!source) return step;
    const out = { ...step };
    for (const key of ['audioFr', 'audioDr']) if (!estFichier(out[key]) && estFichier(source[key])) out[key] = source[key];
    const manquants = Object.entries(estObjet(source.audios) ? source.audios : {}).filter(([code, son]) => estFichier(son) && !estFichier(step.audios?.[code]));
    if (manquants.length) out.audios = { ...(estObjet(step.audios) ? step.audios : {}), ...Object.fromEntries(manquants) };
    return out;
  };
  const routinesPosees = estObjet(routines) ? { ...routines, routines: liste(routines.routines).map((routine) => {
    const recues = liste(parRoutine.get(routine.id)).filter(estObjet);
    return recues.length ? { ...routine, steps: liste(routine.steps).map((step) => garnir(step, recues)) } : routine;
  }) } : routines;
  return { histoires: histoiresPosees, routines: routinesPosees };
}

// ---------- Cartes ----------
// Les photos et voix que porte une carte, pour la prochaine synchro : { photo: 'taille|type', fr: … }, ou null si elle n'en a pas.
export function fichiersDe(card) {
  const out = {};
  const noter = (champ, fichier) => { if (estFichier(fichier)) out[champ] = `${fichier.size}|${fichier.type}`; };
  noter('fr', card?.audioFr);
  noter('dr', card?.audioDr);
  for (const [code, son] of Object.entries(estObjet(card?.audios) ? card.audios : {})) noter(code, son);
  noter('photo', card?.photo);
  noter('video', card?.video);
  return Object.keys(out).length ? out : null;
}
// Une carte déjà ici garde sa place. Une carte nouvelle garde la place de l'autre téléphone si elle est libre, sinon la première libre (A04-12).
// Une ancienne carte n'a que gridRow et gridCol : c'est sa place dans la taille active, comme le lit grid-layout.js (assignPositions).
function avecPlace(carte, cols) {
  const [row, col] = [Number(carte.gridRow), Number(carte.gridCol)];
  const sansPlace = !Object.keys(estObjet(carte.positions) ? carte.positions : {}).length;
  return sansPlace && Number.isInteger(row) && Number.isInteger(col) && row >= 1 && col >= 1 && col <= cols ? { ...carte, positions: { [String(cols)]: { row, col } } } : carte;
}
const placer = (cartes, carte, cols) => freeRestoredPlaces(cartes.map((autre) => avecPlace(autre, cols)), avecPlace(carte, cols), cols);

// Photo, vidéo et voix d'une carte. `avant` : ce que la carte portait au dernier envoi ({ photo: 'taille|type', fr… }), null si on ne le sait pas.
// Un fichier d'ici n'est remplacé que s'il n'a pas changé depuis, et si l'autre téléphone a une carte plus récente avec un autre fichier. Un
// fichier retiré ici ne revient pas. Dans le doute, celui d'ici reste (A04-06, A04-13).
const empreinte = (fichier) => `${fichier.size}|${fichier.type}`;
function choisirFichier(ici, recu, avant, plusRecente) {
  if (!ici) return avant && avant === empreinte(recu) ? ici : recu;
  const [mien, sien] = [estFichier(ici) ? empreinte(ici) : '', empreinte(recu)];
  return plusRecente && avant && mien === avant && sien !== avant ? recu : ici;
}
export async function garnirCarte(carte, source, { plusRecente = false, avant = null } = {}) {
  const out = { ...carte };
  for (const champ of ['photo', 'video']) {
    const recu = estTexteMedia(source[champ]) ? await enSons(source[champ]) : null;
    if (recu) { const choix = choisirFichier(carte[champ], recu, avant?.[champ], plusRecente); if (choix !== carte[champ]) out[champ] = choix; }
  }
  const deja = { ...(carte.audioFr ? { fr: carte.audioFr } : {}), ...(carte.audioDr ? { dr: carte.audioDr } : {}), ...(carte.audios || {}) };
  const recues = {};
  for (const [code, texte] of Object.entries(estObjet(source.audios) ? source.audios : {})) {
    const recu = estTexteMedia(texte) ? await enSons(texte) : null;
    if (!recu) continue;
    const choix = choisirFichier(deja[code], recu, avant?.[code], plusRecente);
    if (choix !== deja[code]) recues[code] = choix;
  }
  if (Object.keys(recues).length) { out.audios = { ...deja, ...recues }; delete out.audioFr; delete out.audioDr; }
  return out;
}

const LANGUES_CARTE = ['fr', 'dr', 'ar'];
const change = (a, b) => ['fr', 'dr', 'ar', 'hidden', 'emoji', 'visualKey', 'cat', 'gram', 'sub', 'sayFr', 'sayAr'].some((champ) => !vide(a[champ] || b[champ]) && a[champ] !== b[champ])
  || !pareil(a.lexicon, b.lexicon);

// 11.07 : un téléphone resté en 11.06 renvoie les anciens mots de départ (« Donner », « Hzin », « zwin »). Ils sont corrigés à l'arrivée, comme à
// l'ouverture : sinon l'enfant les revoyait après chaque synchro. Une carte d'ici qui a une voix de la famille garde son mot, rien n'est corrigé.
const auxMotsDuJour = (recue, ici) => (Object.values({ fr: ici?.audioFr, dr: ici?.audioDr, ...ici?.audios }).some(Boolean) ? recue : corrigerMots([recue]).cards[0]);

// Sans aucune date des deux côtés : la carte réglée par la famille ici gagne sur l'autre ; une carte d'usine jamais touchée laisse passer.
const gardeSansDate = (locale, usine) => !usine || isLexicallyCustomized(locale, usine);

// Rend { puts, removed, changees, cartes }. `ici` : les cartes de ce téléphone. `recues` : celles du paquet, déjà contrôlées. `usine(id)` : la carte
// d'usine, si elle existe. `dernierEnvoi` : heure de la dernière synchro de ce téléphone. `avant(id)` : voir garnirCarte.
export async function fusionnerCartes(ici, recues, { miennes = {}, leurs = {}, oubliees = new Set(), cols = 4, now = Date.now(), dernierEnvoi = 0, usine = () => null, avant = () => null, ...envoi } = {}) {
  const { intacte, revenue } = depuisEnvoi({ ...envoi, leurs });
  const cartes = new Map(ici.map((card) => [card.id, card]));
  const puts = new Map();
  const removed = new Set();
  let changees = 0;
  const ecrire = (card) => { cartes.set(card.id, card); puts.set(card.id, card); };
  for (const card of ici) {
    // L'heure de ce téléphone était en avance et vient d'être corrigée. Déjà envoyée : une version de l'autre téléphone peut passer.
    if (tropRecent(card.updatedAt, now)) ecrire(remettreALHeure(card, { now, dernierEnvoi }));
    const cle = `cards:${card.id}`;
    const [mienne, autre] = [nombre(miennes[cle]), nombre(leurs[cle])];
    const date = quand(cartes.get(card.id));
    if (card.supprimeeAilleurs && date <= Math.max(mienne, autre)) continue; // déjà masquée, voir plus bas
    if (mienne) { // supprimée puis remise ici
      oubliees.add(cle);
      if (date <= Math.max(mienne, autre)) ecrire({ ...cartes.get(card.id), updatedAt: Math.max(mienne, autre) + 1 });
    } else if (autre && date > autre && !intacte('cards', cartes.get(card.id))) oubliees.add(cle); // changée ici depuis sa suppression ailleurs : elle reste
    else if (autre) {
      changees += 1;
      // Supprimée ailleurs, mais une photo ou une voix n'existe peut-être qu'ici : elle est masquée pour l'enfant, jamais détruite. Elle ne
      // repart pas chez l'autre. Si l'adulte la modifie, elle redevient une carte comme les autres.
      if (contientFichier(card)) ecrire({ ...cartes.get(card.id), hidden: true, supprimeeAilleurs: true });
      else { removed.add(card.id); cartes.delete(card.id); puts.delete(card.id); }
    }
  }
  const mots = new Map(); // mot du lexique → cartes qui le portent
  const noter = (card) => { const mot = card.lexicon?.wordId; if (mot && !String(card.id).startsWith('u-')) mots.set(mot, new Set([...(mots.get(mot) || []), card.id])); };
  ici.forEach(noter);

  for (const recue of recues) {
    const cle = `cards:${recue.id}`;
    const lc = cartes.get(recue.id);
    const rc = auxMotsDuJour(recue, lc);
    const trace = Math.max(nombre(miennes[cle]), nombre(leurs[cle]));
    if (removed.has(rc.id) || lc?.supprimeeAilleurs) continue;
    if (!lc && trace && trace >= quand(rc) && !revenue(cle)) continue; // Lot AL (A08-29) : supprimée ici ou ailleurs, elle ne revient pas
    const mot = rc.lexicon?.wordId;
    if (mot && [...(mots.get(mot) || [])].some((id) => id !== lc?.id)) continue;
    if (!lc) {
      if (trace) oubliees.add(cle);
      const neuve = await garnirCarte({ ...sans(rc, 'audioFr', 'audioDr'), photo: null, video: null, audios: {} }, rc);
      if (!nombre(neuve.updatedAt)) neuve.updatedAt = now;
      ecrire(placer([...cartes.values()], neuve, cols));
      noter(neuve);
      changees += 1;
      continue;
    }
    const plusRecente = quand(rc) > quand(lc) || (quand(rc) && quand(rc) !== quand(lc) && intacte('cards', lc)) || (quand(rc) === quand(lc) && !quand(lc) && change(lc, rc) && !gardeSansDate(lc, usine(lc.id)));
    let next = lc;
    if (lc.lexicon?.wordId || rc.lexicon) {
      const fusion = mergeLexicalCard(lc, rc);
      if (!fusion) continue;
      next = pareil(fusion, lc) ? lc : fusion;
      // Lot AL (A04-13, A06-20) : une carte du lexique masquée, ou dont l'image a changé, passe aussi d'un téléphone à l'autre.
      // 11.07 (réponse 61) : l'image passe si la famille l'a choisie (l'éditeur marque la carte). L'ancienne image d'un téléphone où le lexique
      // n'a pas encore été appliqué ne remplace pas la nouvelle.
      if (plusRecente) {
        for (const champ of ['hidden', 'visualKey', ...(rc.lexicon?.customized ? ['emoji'] : [])]) if (Object.hasOwn(rc, champ)) next = { ...next, [champ]: rc[champ] };
        // Le mot réécrit par la famille sur l'autre téléphone, plus tard qu'ici.
        if (rc.lexicon?.customized) for (const champ of LANGUES_CARTE) if (rc[champ]) next = { ...next, [champ]: rc[champ] };
      }
    } else if (plusRecente) {
      next = mergeCardLayout(lc, sans(rc, 'photo', 'video', 'audios', 'audioFr', 'audioDr', 'supprimeeAilleurs'));
      if (next.cat !== lc.cat) next = placer([...cartes.values()], next, cols); // changée de dossier : une case libre là-bas
    }
    next = await garnirCarte(next, rc, { plusRecente, avant: avant(rc.id) });
    if (pareil(next, lc)) continue;
    if (change(lc, next)) changees += 1;
    else if (contientFichier({ ...next, positions: null }) && !pareil({ p: lc.photo, v: lc.video, a: lc.audios }, { p: next.photo, v: next.video, a: next.audios })) changees += 1;
    ecrire(next);
    noter(next);
  }
  return { puts: [...puts.values()], removed: [...removed], changees, cartes: [...cartes.values()] };
}

// ---------- Réglages ----------
// `dates` : quand chaque réglage a changé pour la dernière fois, d'après le téléphone qui l'a changé (daterReglages). Un réglage reçu passe
// si celui d'ici n'a pas bougé depuis notre dernier envoi, et si l'autre l'a changé après l'avoir lu (`suivi`) ou plus tard (`dates`).
const inchange = (cle, ici, { base, suivi, dates, datesRecues }) => pareil(ici, base) && (suivi || nombre(datesRecues?.[cle]) > nombre(dates?.[cle]));
const CASE_PAR_CASE = ['profile'];
// Règle de donnees-famille.js : réunis par numéro, ou choix de ce téléphone gardé (kidShortcuts : les boutons de l'enfant ne changent pas de place).
const REUNIS = ['goalsReached', 'toiletRappels', 'focusGoals', 'pinnedTips', 'friendsAlbum', 'aacHistory', 'onlyReviewed', 'emojiSkinTone', 'kidShortcuts', 'obfGrids'];

const numero = (item) => item?.id || item?.goalId || item?.tipId;
const parNumero = (items) => new Map(liste(items).filter((item) => estObjet(item) && numero(item)).map((item) => [numero(item), item]));
// Sans les lignes d'ici qui n'ont pas bougé depuis notre envoi, quand l'autre téléphone les a lues puis changées : la sienne passe, quelle que soit l'heure.
function sansIntactes(ici, recu, base, suivi) {
  if (!suivi || !Array.isArray(base)) return ici;
  const [avant, autres] = [parNumero(base), parNumero(recu)];
  return ici.filter((item) => !(autres.has(numero(item)) && avant.has(numero(item)) && quand(item) === quand(avant.get(numero(item)))));
}

// Le carnet du jour : la version la plus récente de chaque note gagne. Une note écrite n'est jamais perdue : si les deux téléphones ont changé la
// même note depuis la dernière synchro (ou si l'un l'a retirée pendant que l'autre la réécrivait), l'autre texte reste dans une note à part.
export function fusionnerCarnet(ici, recu, base, { now = Date.now(), suivi = false } = {}) {
  const fusion = fusionnerReglage('carnetJour', ici, recu);
  if (!Array.isArray(base)) return fusion;
  const [gagnantes, avant] = [parNumero(fusion), parNumero(base)];
  const ecrite = (note, reecrite) => { // un vrai texte, écrit depuis la dernière synchro, et que la note gardée ne dit pas
    if (!note?.note || note.deleted || !gagnantes.has(note.id) || gagnantes.get(note.id).note === note.note) return false;
    const ancienne = avant.get(note.id);
    return !ancienne || (note.note !== ancienne.note && reecrite(quand(note), quand(ancienne)));
  };
  const autres = [...liste(ici).filter((note) => ecrite(note, (date, ancienne) => date !== ancienne)),
    ...liste(recu).filter((note) => ecrite(note, (date, ancienne) => suivi || date > ancienne || tropRecent(ancienne, now)))].map((note) => ({ ...note, id: `${String(note.id).slice(0, 70)}.${code32(note.note)}` }));
  return autres.length ? fusionnerReglage('carnetJour', fusion, autres) : fusion;
}

// Le niveau d'un jeu. Demande de A10 : le plus haut gagne, avec tout son état (les champs ne se mélangent pas). Seule exception : ce téléphone
// n'a pas rejoué depuis la dernière synchro et l'autre a continué ce jeu (autant d'essais ou plus) ; son niveau du jour est alors le bon.
const rangNiveau = (etat) => [nombre(etat.currentLevel ?? etat.level), nombre(etat.totalCompleted), nombre(etat.starsInLevel)];
export function fusionnerNiveaux(ici, recus, { base = null, suivi = false } = {}) {
  const miens = estObjet(ici) ? ici : {};
  const autres = estObjet(recus) ? recus : {};
  const out = {};
  for (const jeu of new Set([...Object.keys(miens), ...Object.keys(autres)])) {
    const [a, b, avant] = [miens[jeu], autres[jeu], base?.[jeu]];
    if (!estObjet(a) || !estObjet(b)) { out[jeu] = estObjet(a) ? a : (b ?? a); continue; }
    if (pareil(a, b) || pareil(b, avant)) { out[jeu] = a; continue; }
    const [ra, rb] = [rangNiveau(a), rangNiveau(b)];
    const ecart = ra.findIndex((valeur, i) => valeur !== rb[i]);
    const suite = suivi && pareil(a, avant) && rb[1] >= ra[1];
    const choisi = suite || (ecart >= 0 && rb[ecart] > ra[ecart]) ? b : a;
    const atteint = Math.max(nombre(a.maxUnlocked), nombre(b.maxUnlocked)); // plus haut niveau jamais atteint : il ne redescend pas
    out[jeu] = atteint > nombre(choisi.maxUnlocked) ? { ...choisi, maxUnlocked: atteint } : choisi;
  }
  return out;
}

// La valeur à garder pour un réglage partagé (sauf les histoires et les routines, plus bas). `ctx` : { base, suivi, dates, datesRecues, now, dernierEnvoi }.
const DATES_PAR_LIGNE = ['carnetJour', 'focusGoals', 'pinnedTips'];
export function reglageRecu(cle, local, recu, ctx = {}) {
  const base = ctx.base?.[cle];
  const ici = DATES_PAR_LIGNE.includes(cle) && Array.isArray(local) ? sansIntactes(local, recu, base, ctx.suivi).map((item) => remettreALHeure(item, ctx)) : local;
  if (vide(recu) || pareil(ici, recu)) return ici;
  if (cle === 'levels') return fusionnerNiveaux(ici, recu, { base, suivi: ctx.suivi });
  if (cle === 'carnetJour') return fusionnerCarnet(ici, recu, base, ctx);
  if (REUNIS.includes(cle)) return fusionnerReglage(cle, ici, recu);
  if (CASE_PAR_CASE.includes(cle) && estObjet(ici) && estObjet(recu)) {
    const out = { ...recu, ...ici };
    for (const [champ, valeur] of Object.entries(recu)) {
      const [mienne, avant] = [ici[champ], base?.[champ]];
      if (vide(valeur) || pareil(valeur, avant)) continue; // rien de neuf là-bas : une case vidée ici reste vide
      if (vide(mienne) || inchange(cle, mienne, { ...ctx, base: avant })) out[champ] = valeur;
    }
    return out;
  }
  if (vide(ici)) return recu;
  return inchange(cle, ici, { ...ctx, base }) ? recu : ici;
}

// ---------- Histoires ----------
// Le texte d'une histoire, sans les voix (elles voyagent à part) ni la date. Une page sans numéro vaut sa place, et « pas masquée » vaut « rien » :
// stories.js pose ces deux champs en ouvrant l'écran, ce n'est pas un changement de l'adulte.
export const texteHistoire = (story) => ({ ...sans(sansFichiers(story), 'updatedAt', ...(story.masquee ? [] : ['masquee'])),
  pages: liste(story.pages).filter(estObjet).map((page, i) => sans(sansFichiers(page), 'audio', ...(vide(page.pid) || page.pid === String(i) ? ['pid'] : []))) });
// Une liste d'histoires reçue : sans élément abîmé, et sans les {} vides que l'ancienne version mettait à la place des voix.
export const histoiresPropres = (value) => histoiresDe(value).filter((story) => story.id.length <= 120).slice(0, 500)
  .map((story) => ({ ...story, title: String(story.title || ''), pages: liste(story.pages).filter(estObjet).map((page) => ({ ...page, text: String(page.text || ''), audio: null })) }));
const memeHistoire = (a, b) => Boolean(a && b) && pareil(texteHistoire(a), texteHistoire(b));
const sansNumero = (titre) => String(titre || '').replace(/ \(2\)$/, '');
// Numéro court du contenu : reconnaître une version déjà vue.
export const empreinteHistoire = (story) => code32(JSON.stringify([sansNumero(story?.title), story?.emoji || '', liste(story?.pages).map((page) => [page?.text || '', page?.dr || '', page?.emoji || ''])]));
const famille = (id) => String(id).split('~')[0];
const histoiresDe = (value) => liste(value).filter((story) => estObjet(story) && typeof story.id === 'string' && story.id);
// Le numéro d'une copie vient de son texte : les deux téléphones fabriquent la même. Une copie réécrite depuis garde ce numéro : la nouvelle en prend un autre.
function copieDe(story, voisines) {
  let id = `${famille(story.id)}~${empreinteHistoire(story)}`;
  while (voisines.some((autre) => autre.id === id)) id += 'b';
  return { ...story, id, title: `${sansNumero(story.title)} (2)` };
}

// Rend la nouvelle liste des histoires. `vues` : empreintes des versions déjà passées par ce téléphone ; `usine` : les histoires d'origine.
// Deux versions changées chacune de leur côté : les deux restent, la deuxième avec « (2) » à la fin du titre.
export function histoiresRecues(ici, recues, { base, suivi = false, dates = {}, datesRecues = {}, vues = [], usine = [], miennes = {}, leurs = {}, oubliees = new Set() } = {}) {
  const locales = histoiresDe(ici);
  const autres = new Map(histoiresDe(recues).map((story) => [story.id, story]));
  const avant = new Map(histoiresDe(base).map((story) => [story.id, story]));
  const origine = new Map(histoiresDe(usine).map((story) => [story.id, story]));
  const dejaVues = new Set([...vues, ...histoiresDe(usine).map(empreinteHistoire)]);
  const contenusRecus = new Set([...autres.values()].map(empreinteHistoire));
  const out = [];
  const copies = [];
  for (const story of locales) {
    const cle = `stories:${story.id}`;
    const recue = autres.get(story.id);
    autres.delete(story.id);
    const trace = nombre(leurs[cle]);
    if (!recue) {
      const intacte = !avant.has(story.id) || memeHistoire(story, avant.get(story.id));
      if (trace > nombre(dates[cle]) && intacte && !contientFichier(story)) continue; // supprimée ailleurs, pas changée ici, aucune voix ici
      if (trace) oubliees.add(cle);
      out.push(story);
      continue;
    }
    if (trace || miennes[cle]) oubliees.add(cle);
    const nouvelle = !memeHistoire(story, recue) && !memeHistoire(recue, avant.get(story.id));
    if (!nouvelle) { out.push(story); continue; }
    if (memeHistoire(story, origine.get(story.id)) || contenusRecus.has(empreinteHistoire(story))
      || (memeHistoire(story, avant.get(story.id)) && (suivi || nombre(datesRecues[cle]) > nombre(dates[cle])))) out.push(recue);
    else { out.push(story); if (!dejaVues.has(empreinteHistoire(recue))) copies.push(recue); }
  }
  for (const story of autres.values()) {
    const cle = `stories:${story.id}`;
    const trace = Math.max(nombre(miennes[cle]), nombre(leurs[cle]));
    // Supprimée ici ou ailleurs, et pas réécrite depuis : elle ne revient pas.
    if (trace && (memeHistoire(story, avant.get(story.id)) || nombre(datesRecues[cle]) <= trace)) continue;
    if (trace) oubliees.add(cle);
    out.push(story);
  }
  const ajouterCopie = (story) => { if (!out.some((autre) => empreinteHistoire(autre) === empreinteHistoire(story))) out.push(copieDe(story, [...locales, ...histoiresDe(recues), ...out])); };
  copies.forEach(ajouterCopie);
  // Les voix de ce téléphone reviennent sur les mêmes phrases. Une phrase changée ailleurs alors que la voix est ici : la version d'ici reste aussi.
  const voix = (id) => locales.filter((story) => famille(story.id) === famille(id)).flatMap((story) => liste(story.pages)).filter((page) => estFichier(page?.audio));
  const garnir = (story) => poserVoix({ histoires: [story] }, { histoires: [{ id: story.id, pages: voix(story.id) }] }).histoires[0];
  const finales = out.map(garnir);
  for (const story of locales) {
    const perdue = liste(story.pages).some((page) => estFichier(page?.audio) && !finales.some((autre) => famille(autre.id) === famille(story.id)
      && liste(autre.pages).some((candidate) => estFichier(candidate?.audio) && memeTexte(candidate.text, page.text))));
    if (perdue) finales.push(copieDe(story, [...locales, ...histoiresDe(recues), ...finales]));
  }
  return finales;
}

// ---------- Ce que ce téléphone a envoyé la dernière fois ----------
// Les bilans ATEC et les histoires n'ont pas de date de suppression : ce qui était dans le dernier envoi et n'est plus ici a été supprimé.
export function suppressionsDepuis(base, { histoires, atec }, maintenant) {
  const out = {};
  const noter = (sorte, avant, apres) => { if (Array.isArray(apres)) for (const id of liste(avant)) if (!apres.includes(id)) out[`${sorte}:${id}`] = Math.max(maintenant, nombre(base?.dates?.[`${sorte}:${id}`]) + 1); };
  noter('stories', histoiresDe(base?.reglages?.stories).map((story) => story.id), Array.isArray(histoires) ? histoiresDe(histoires).map((story) => story.id) : null);
  noter('atec', base?.atec, Array.isArray(atec) ? atec.map(cleAtec) : null);
  return out;
}
export const cleAtec = (bilan) => String(bilan?.id || `${bilan?.day || ''}-${bilan?.ts || bilan?.total || ''}`);
// Relecture R1 : un bilan supprimé ici, puis remis par une sauvegarde, reste. La synchro suivante l'effaçait encore.
export function fusionnerAtec(ici, recus, { miennes = {}, leurs = {}, oubliees = new Set(), ...envoi } = {}) {
  const { revenue } = depuisEnvoi({ ...envoi, leurs });
  const out = new Map();
  const cleDe = (bilan) => `atec:${cleAtec(bilan)}`;
  const remis = new Set(liste(ici).filter(estObjet).map(cleDe).filter((cle) => miennes[cle]));
  for (const bilan of [...liste(recus), ...liste(ici)].filter(estObjet)) {
    const cle = cleDe(bilan);
    if (remis.has(cle) || revenue(cle)) oubliees.add(cle);
    else if (miennes[cle] || leurs[cle]) continue;
    out.set(cle, bilan);
  }
  return [...out.values()].sort((a, b) => nombre(a.ts) - nombre(b.ts));
}

// Date de chaque réglage du paquet. Sans envoi d'avant (`base` absente), rien n'est daté : un téléphone qui rejoint la famille ne lui impose rien.
const DATES = ['toiletReminder', 'visualStyle', 'hideFriends', 'childGender', 'profile'];
const aDater = (reglages) => ({ ...Object.fromEntries(DATES.filter((cle) => !vide(reglages?.[cle])).map((cle) => [cle, reglages[cle]])),
  ...Object.fromEntries(histoiresDe(reglages?.stories).map((story) => [`stories:${story.id}`, texteHistoire(story)])) });
export function daterReglages(reglages, { base = null, dates = {}, recus = null, datesRecues = {}, maintenant = Date.now() } = {}) {
  const [present, avant, autre] = [aDater(reglages), aDater(base), aDater(recus)];
  const out = {};
  for (const [cle, valeur] of Object.entries(present)) {
    let date = 0;
    if (cle in autre && nombre(datesRecues[cle]) && pareil(valeur, autre[cle])) date = nombre(datesRecues[cle]);
    else if (base) date = cle in avant && pareil(valeur, avant[cle]) ? nombre(dates[cle]) : maintenant;
    if (date) out[cle] = date;
  }
  return out;
}

// ---------- Photos et voix reçues, à faire suivre ----------
// Relecture R1 : un téléphone en 11.06 date du jour toute photo qu'il reçoit. Notre ancienne photo revenait donc de chez lui « plus récente »
// que celle choisie ici depuis, et l'effaçait. `envoyees` : { clé: [empreintes] } des photos déjà parties d'ici (réglage cloudSyncBase).
export const photosParties = (avant, visuals) => liste(visuals).reduce((out, v) => ({ ...out, [v.key]: [...new Set([...liste(out[v.key]), code32(v.data)])].slice(-5) }), { ...(estObjet(avant) ? avant : {}) });
export const photoDejaPartie = (envoyees, v) => liste(envoyees?.[v.key]).includes(code32(v.data));
// Lot AL (A04-14) : le serveur ne garde qu'un paquet. Les photos envoyées « exceptionnellement » disparaissaient au premier envoi sans photos,
// avant que l'autre parent les ait reçues. Chaque téléphone les fait donc suivre pendant 7 jours. Rien de nouveau ne part : elles y étaient.
export const MEDIAS_JOURS = 7;
const aUnMedia = (card) => estTexteMedia(card?.photo) || estTexteMedia(card?.video) || Object.values(estObjet(card?.audios) ? card.audios : {}).some(estTexteMedia);
export function mediasDuPaquet(remote, { now = Date.now(), fixer = nombre } = {}) {
  const suite = estObjet(remote?.suite?.medias) ? remote.suite.medias : null;
  const at = Math.min(now, fixer(suite?.at) || (remote?.includeMedia ? fixer(remote.exportedAt) : 0));
  if (!at || now - at > MEDIAS_JOURS * UN_JOUR) return null;
  const cartes = remote.includeMedia ? remote.cards : suite?.cartes;
  const visuals = remote.includeMedia ? remote.visuals : suite?.visuals;
  return { at, histoires: histoiresDe(suite?.histoires), routines: liste(suite?.routines).filter(estObjet),
    cartes: liste(cartes).filter(aUnMedia).map(({ id, photo, video, audios, updatedAt }) => ({ id, updatedAt, ...(estTexteMedia(photo) ? { photo } : {}), ...(estTexteMedia(video) ? { video } : {}), ...(estObjet(audios) ? { audios } : {}) })),
    visuals: liste(visuals).filter((visual) => estObjet(visual) && estTexteMedia(visual.data)) };
}
// `cartes` : identifiants encore dans la famille. `dateVisuel(cle)` : date de la photo d'ici, ou de sa suppression.
export function mediasARetransmettre(medias, { cartes = new Set(), dateVisuel = () => 0 } = {}) {
  if (!medias) return null;
  const out = { ...medias, cartes: medias.cartes.filter((card) => cartes.has(card.id)), visuals: medias.visuals.filter((visual) => dateVisuel(visual.key) <= nombre(visual.ts)) };
  return out.cartes.length || out.visuals.length || out.histoires.length || out.routines.length ? out : null;
}

// ---------- Taille ----------
// Lot AL (A04-15) : le serveur refuse au-delà de 5 242 880 octets (supabase-v10.5-effacement.sql). Marge gardée pour l'enveloppe.
export const PAQUET_MAX = 5000000;
const octets = (value) => Math.ceil(new TextEncoder().encode(JSON.stringify(value) ?? '').length / 3) * 4; // le texte chiffré est écrit en base64
export const tailleDuPaquet = (payload) => octets(payload) + 600;
// Retire les plus anciens essais, puis les plus anciennes coches, jusqu'à ce que le paquet passe. Ils restent dans le téléphone.
export function alleger(payload, max = PAQUET_MAX) {
  let trop = tailleDuPaquet(payload) - max;
  const out = { ...payload };
  let retires = 0;
  for (const nom of ['trials', 'scheduleLogs']) {
    if (trop <= 0) break;
    const parDate = [...liste(out[nom])].sort((a, b) => nombre(a.ts) - nombre(b.ts));
    let i = 0;
    while (i < parDate.length && trop > 0) { trop -= octets(parDate[i]); i += 1; }
    out[nom] = parDate.slice(i);
    retires += i;
  }
  return { payload: out, retires, passe: trop <= 0 };
}
