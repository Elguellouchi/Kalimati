// fiche-detail.js — Lot AM (v11.09) : le détail joint à la fiche, pour l'Espace Psy et pour l'Espace orthophoniste.
// Rôle : compter (chez la famille), puis relire champ par champ (chez le professionnel). Module pur : ni écran, ni base, ni réseau.
// Dépendances : brief-data.js (semaines), carnet.js (comptes du carnet), compte-messages.js (messages et relectures).
// API exportée : COMPORTEMENTS, AVANT, APRES, CONTEXTES, REMPLACEMENTS, MOMENTS, LIEUX, FONCTIONS_MOTS, SITUATIONS, TYPES_MOTS, SONS, PLACES_SON,
//   REPONSES_PLAN, ROLES_PRO, detailPsy, detailOrtho, lireDetailPsy, lireDetailOrtho, comptePlan, comparer.
// État partagé : aucun. Journal erreurs : aucun.
// Tests : tools/test-lot-am.mjs, tools/test-relecture-11.11.mjs.
// Règle : des nombres, des semaines et des identifiants connus. Jamais d'heure exacte, de texte libre, de prénom, ni de mot ajouté par la famille.
// Le détail est rangé DANS « abc » et « ortho » : un ancien cabinet l'ignore, et le serveur n'a rien de nouveau à apprendre.
import { weekKeyOfDay } from './brief-data.js';
import { tagCountsOf } from './carnet.js';
import { trierMessages } from './compte-messages.js';

export const ROLES_PRO = ['psy', 'ortho'];
// Mêmes identifiants que le journal ABC (ex-abc.js) et l'atelier Orthophonie (ex-ortho.js) ; le test vérifie qu'ils restent les mêmes.
export const COMPORTEMENTS = ['scream', 'sib', 'aggression', 'throw', 'elope', 'stereo', 'refusal'];
export const AVANT = ['demand', 'transition', 'denied', 'waiting', 'sensory', 'alone'];
export const APRES = ['escape_given', 'tangible_given', 'attention_given', 'redirect', 'extinction', 'prompt_aac'];
export const CONTEXTES = ['fatigue', 'hunger', 'pain', 'noise', 'change', 'illness'];
export const REMPLACEMENTS = ['help', 'break', 'wait', 'done', 'calm', 'aac'];
export const LECTURES = ['S', 'E', 'A', 'T'];
export const MOMENTS = ['morning', 'noon', 'afternoon', 'evening'];
export const LIEUX = ['home', 'school', 'clinic'];
export const FONCTIONS_MOTS = ['demande', 'refus', 'commentaire', 'question', 'social'];
export const SITUATIONS = ['mand', 'refusal', 'tact', 'question', 'repair'];
export const TYPES_MOTS = ['person', 'verb', 'noun', 'adj', 'social'];
export const SONS = ['/p/', '/b/', '/m/', '/t/', '/k/', '/ʃ/', '/s/', '/r/', '/l/', '/f/'];
export const PLACES_SON = ['debut', 'milieu', 'fin', 'mot'];
export const RESULTATS_SON = ['exact', 'approx', 'prompt', 'fail'];
export const REPONSES_PLAN = ['oui', 'peu', 'non'];
const TYPES_MESURE = ['baseline', 'intervention', 'suivi'];
const LIEUX_MESURE = ['maison', 'ecole', 'cabinet'];
const ACTIVITES_MESURE = ['repas', 'jeu_libre', 'livre', 'bain', 'autre'];
const LANGUES = ['fr', 'dr', 'ar', 'en', 'es', 'de', 'it', 'nl', 'pt', 'tr', 'shi', 'tzm', 'rif', 'zgh'];
const MOT_CONNU = /^(?:w|c|req|emotion)-[a-z0-9-]{1,80}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEK_RE = /^\d{4}-W\d{2}$/;
const SEMAINES = 8;
const MOTS_MAX = 12;
const MESURES_MAX = 8;
export const PERIODE = 28; // jours : une période, comparée à celle d'avant

const pad = (n) => String(n).padStart(2, '0');
export function decaler(day, delta) {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d + delta);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
const jourOuNul = (value) => (typeof value === 'string' && DAY_RE.test(value) && decaler(value, 0) === value ? value : null);
const ent = (value, max = 99999) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.round(n)) : 0;
};
const liste = (value) => (Array.isArray(value) ? value : []);
const objet = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});
const plus = (table, cle) => { table[cle] = (table[cle] || 0) + 1; };
// Une table de comptes : seulement les clés attendues, et jamais un zéro (il n'apprend rien).
const comptes = (value, cles) => {
  const source = objet(value);
  return Object.fromEntries(cles.map((cle) => [cle, ent(source[cle])]).filter(([, n]) => n > 0));
};
const huitSemaines = (day) => [...new Set(Array.from({ length: SEMAINES }, (_, i) => weekKeyOfDay(decaler(day, -7 * i))))].sort().slice(-SEMAINES);

// ---------- Deux périodes de 28 jours qui se suivent ----------
export const bornes = (day) => ({ debut: decaler(day, -(PERIODE - 1)), fin: day, avantDebut: decaler(day, -(2 * PERIODE - 1)), avantFin: decaler(day, -PERIODE) });
const quand = (item, b) => (item.day >= b.debut && item.day <= b.fin ? 'maintenant' : (item.day >= b.avantDebut && item.day <= b.avantFin ? 'avant' : null));

// 11.11 : comparer n'a de sens que si la famille notait déjà pendant TOUTE la période d'avant. Sinon l'installation de l'application se lisait
// comme une hausse. Chaque carnet a son propre début : le journal ABC, le carnet de tous les jours, les mots dits.
const notaitDeja = (lignes, b) => liste(lignes).some((ligne) => ligne && !ligne.deleted && jourOuNul(ligne.day) && ligne.day <= b.avantDebut);
// Une fiche faite avant la 11.11 ne le dit pas : sans rien avant, on ne compare pas ; sinon elle se lit comme avant.
const lireCompare = (value, sinon) => (typeof value === 'boolean' ? value : sinon);

// « plus », « autant », « moins » : des mots, jamais une note. Sous 3 de chaque côté, on ne compare pas.
export function comparer(maintenant, avant, { minimum = 3 } = {}) {
  if (maintenant === null || avant === null || maintenant === undefined || avant === undefined) return 'inconnu';
  if (Math.max(maintenant, avant) < minimum) return 'peu';
  const ecart = maintenant - avant;
  if (Math.abs(ecart) <= Math.max(1, Math.round(0.15 * Math.max(maintenant, avant)))) return 'autant';
  return ecart > 0 ? 'plus' : 'moins';
}

// Réponses de la famille « Avez-vous pu faire le plan aujourd'hui ? », depuis le jour où elle a reçu ce plan (11.11 ; avant, le jour où il a été préparé).
// Les jours sans réponse ne sont pas comptés.
export function comptePlan(plan, reponses, day) {
  const depuis = jourOuNul(plan?.recu) || jourOuNul(plan?.day);
  if (!depuis) return null;
  const out = { depuis, oui: 0, peu: 0, non: 0 };
  for (const [jour, reponse] of Object.entries(objet(reponses))) {
    if (jour === plan.sansReponse) continue; // lot 1 (n° 16) : cette réponse parlait du plan d'avant
    if (jour >= depuis && jour <= day && REPONSES_PLAN.includes(reponse)) out[reponse] += 1;
  }
  return out;
}
const lirePlan = (raw) => {
  const depuis = jourOuNul(raw?.depuis);
  return depuis ? { plan: { depuis, oui: ent(raw.oui, 400), peu: ent(raw.peu, 400), non: ent(raw.non, 400) } } : {};
};

// ---------- Espace Psy ----------
const heureDe = (ts) => {
  const h = new Date(Number(ts)).getHours();
  if (!Number.isFinite(h)) return null;
  return h >= 7 && h < 12 ? 'morning' : (h >= 12 && h < 14 ? 'noon' : (h >= 14 && h < 18 ? 'afternoon' : 'evening'));
};
const remplace = (log) => REMPLACEMENTS.includes(log.replacement);
// 11.19 : « Aucun utilisé » n'est plus coché d'avance. Sans réponse, un moment ne compte pas comme un moment « sans message ».
const aRepondu = (log) => typeof log.replacement === 'string' && log.replacement !== '';

function comportementDe(id, maintenant, avant) {
  const logs = maintenant.filter((log) => log.behavior === id);
  const durees = logs.map((log) => ent(log.durationSec, 86400)).filter(Boolean);
  const row = {
    id, n: logs.length, avantN: avant.filter((log) => log.behavior === id).length,
    duree: durees.length ? Math.round(durees.reduce((a, b) => a + b, 0) / durees.length) : null, durees: durees.length,
    force: [1, 2, 3, 4].map((niveau) => logs.filter((log) => ent(log.intensity) === niveau).length),
    juste: {}, apres: {}, contexte: {}, remplace: {}, famille: {},
  };
  for (const log of logs) {
    for (const cle of new Set(liste(log.antecedents))) if (AVANT.includes(cle)) plus(row.juste, cle);
    for (const cle of new Set(liste(log.consequences))) if (APRES.includes(cle)) plus(row.apres, cle);
    for (const cle of new Set(liste(log.setting))) if (CONTEXTES.includes(cle)) plus(row.contexte, cle);
    if (remplace(log)) plus(row.remplace, log.replacement);
    if (LECTURES.includes(log.fn)) plus(row.famille, log.fn);
  }
  return row;
}

export function detailPsy({ abcLogs = [], carnet = [], plan = null, reponses = null, day }) {
  const b = bornes(day);
  const logs = liste(abcLogs).filter((log) => log && jourOuNul(log.day) && log.day <= day);
  const maintenant = logs.filter((log) => quand(log, b) === 'maintenant');
  const avant = logs.filter((log) => quand(log, b) === 'avant');
  const tags = (from, to) => tagCountsOf(carnet, { from, to });
  const [ici, la] = [tags(b.debut, b.fin), tags(b.avantDebut, b.avantFin)];
  const moments = {}; const lieux = {};
  for (const log of maintenant) {
    const moment = heureDe(log.ts);
    if (moment) plus(moments, moment);
    if (LIEUX.includes(log.place)) plus(lieux, log.place);
  }
  const compte = comptePlan(plan, reponses, day);
  return lireDetailPsy({
    v: 1,
    semaines: huitSemaines(day).map((week) => {
      const de = logs.filter((log) => weekKeyOfDay(log.day) === week);
      return { week, n: de.length, remplace: de.filter(remplace).length, par: Object.fromEntries(COMPORTEMENTS.map((id) => [id, de.filter((log) => log.behavior === id).length])) };
    }),
    maintenant: { n: maintenant.length, jours: new Set(maintenant.map((log) => log.day)).size, remplace: maintenant.filter(remplace).length, dits: maintenant.filter(aRepondu).length, carnet: ici.moment_difficile, nuits: ici.sommeil_dur, sante: ici.sante },
    avant: { n: avant.length, jours: new Set(avant.map((log) => log.day)).size, remplace: avant.filter(remplace).length, dits: avant.filter(aRepondu).length, carnet: la.moment_difficile, nuits: la.sommeil_dur, sante: la.sante },
    comportements: COMPORTEMENTS.map((id) => comportementDe(id, maintenant, avant)),
    moments, lieux,
    compare: { abc: notaitDeja(logs, b), carnet: notaitDeja(carnet, b) },
    ...(compte ? { plan: compte } : {}),
  });
}

// `dits` manque dans une fiche d'avant la 11.19 : tous les moments y avaient une réponse.
const periodePsy = (raw) => ({ n: ent(raw?.n), jours: ent(raw?.jours, PERIODE), remplace: Math.min(ent(raw?.remplace), ent(raw?.n)), dits: Math.min(raw?.dits === undefined ? ent(raw?.n) : ent(raw.dits), ent(raw?.n)), carnet: ent(raw?.carnet), nuits: ent(raw?.nuits, 400), sante: ent(raw?.sante, 400) });

// Relu par le cabinet : tout ce qui n'est pas écrit ici est écarté. null = la fiche n'a pas ce détail.
export function lireDetailPsy(raw) {
  if (!raw || typeof raw !== 'object' || Number(raw.v) !== 1) return null;
  const semaines = liste(raw.semaines).slice(-SEMAINES).flatMap((row) => (row && WEEK_RE.test(String(row.week)) ? [{
    week: row.week, n: ent(row.n), remplace: Math.min(ent(row.remplace), ent(row.n)), par: comptes(row.par, COMPORTEMENTS),
  }] : []));
  const vus = new Set();
  const comportements = liste(raw.comportements).flatMap((row) => {
    if (!row || !COMPORTEMENTS.includes(row.id) || vus.has(row.id) || !(ent(row.n) || ent(row.avantN))) return [];
    vus.add(row.id);
    const durees = Math.min(ent(row.durees), ent(row.n));
    return [{
      id: row.id, n: ent(row.n), avantN: ent(row.avantN), duree: durees ? ent(row.duree, 86400) : null, durees,
      force: [0, 1, 2, 3].map((i) => ent(liste(row.force)[i])),
      juste: comptes(row.juste, AVANT), apres: comptes(row.apres, APRES), contexte: comptes(row.contexte, CONTEXTES),
      remplace: comptes(row.remplace, REMPLACEMENTS), famille: comptes(row.famille, LECTURES),
    }];
  }).sort((a, b) => b.n - a.n || COMPORTEMENTS.indexOf(a.id) - COMPORTEMENTS.indexOf(b.id));
  const avant = periodePsy(raw.avant);
  const compare = { abc: lireCompare(raw.compare?.abc, avant.n > 0), carnet: lireCompare(raw.compare?.carnet, avant.carnet + avant.nuits + avant.sante > 0) };
  return { v: 1, semaines, maintenant: periodePsy(raw.maintenant), avant, compare, comportements, moments: comptes(raw.moments, MOMENTS), lieux: comptes(raw.lieux, LIEUX), ...lirePlan(raw.plan) };
}

// ---------- Espace orthophoniste ----------
// `mots` : Map identifiant du journal → { id, fonction, role, famille }. `famille` = vrai pour un mot ajouté ou renommé par la famille : compté, jamais nommé.
const moyenne = (nombres) => (nombres.length ? Math.round((10 * nombres.reduce((a, b) => a + b, 0)) / nombres.length) / 10 : null);

function periodeOrtho(entrees, mots) {
  const enfant = entrees.filter((e) => e.source === 'enfant');
  const differents = new Set(enfant.flatMap((e) => e.wordIds.map((id) => mots.get(id)?.id || id)));
  return { jours: new Set(enfant.map((e) => e.day)).size, enfant: enfant.length, adulte: entrees.length - enfant.length, mots: differents.size };
}

export function detailOrtho({ entrees = [], seances = [], orthoLogs = [], mots = new Map(), journal = true, avecMots = true, langue = '', plan = null, reponses = null, day }) {
  const b = bornes(day);
  const toutes = liste(entrees).filter((e) => e && jourOuNul(e.day) && e.day <= day && Array.isArray(e.wordIds));
  // 11.11 : une phrase relue avec ▶ n'ajoute ni message ni mot (compte-messages.js).
  const { messages: lignes, phrases: phrasesDites } = trierMessages(toutes);
  const maintenant = lignes.filter((e) => quand(e, b) === 'maintenant');
  const canon = (id) => mots.get(id)?.id || id;
  const fonctions = {}; const comptesMots = new Map(); const types = {};
  for (const e of maintenant) {
    for (const id of e.wordIds) {
      const mot = mots.get(id);
      const fonction = mot?.fonction;
      if (FONCTIONS_MOTS.includes(fonction)) { fonctions[fonction] ||= { enfant: 0, adulte: 0 }; fonctions[fonction][e.source === 'enfant' ? 'enfant' : 'adulte'] += 1; }
      if (e.source === 'enfant') comptesMots.set(canon(id), { n: (comptesMots.get(canon(id))?.n || 0) + 1, famille: !mot || mot.famille, role: mot?.role });
    }
  }
  for (const { role } of comptesMots.values()) if (TYPES_MOTS.includes(role)) plus(types, role);
  const connus = [...comptesMots].filter(([, mot]) => !mot.famille);
  // « Nouveau » n'a de sens que si le journal existait déjà avant ces 28 jours, et depuis assez longtemps (11.11).
  const compare = notaitDeja(toutes, b);
  const dejaDits = new Set(toutes.filter((e) => e.source === 'enfant' && e.day < b.debut).flatMap((e) => e.wordIds.map(canon)));
  const nouveaux = [...comptesMots.keys()].filter((id) => !dejaDits.has(id));
  const phrases = phrasesDites.filter((e) => e.source === 'enfant' && quand(e, b) === 'maintenant').map((e) => e.wordIds.length); // deux images au moins
  const notes = liste(orthoLogs).filter((log) => log && jourOuNul(log.day) && log.day <= day && log.day >= b.avantDebut); // 56 jours : on ne travaille pas un son tous les jours
  const situations = {}; const sons = new Map();
  for (const log of notes) {
    if (log.protocol === 'pragmatic' && SITUATIONS.includes(log.fn)) { situations[log.fn] ||= { seul: 0, aide: 0 }; situations[log.fn][log.spontaneous === true ? 'seul' : 'aide'] += 1; }
    if (log.protocol === 'dttc' && SONS.includes(log.phoneme) && RESULTATS_SON.includes(log.result)) {
      const place = PLACES_SON.includes(log.position) ? log.position : 'mot';
      const cle = `${log.phoneme}|${place}`;
      if (!sons.has(cle)) sons.set(cle, { son: log.phoneme, place });
      plus(sons.get(cle), log.result);
    }
  }
  const compte = comptePlan(plan, reponses, day);
  return lireDetailOrtho({
    v: 1, journal: journal === true, langue, compare, sansRelecture: true,
    semaines: huitSemaines(day).map((week) => ({ week, ...periodeOrtho(lignes.filter((e) => weekKeyOfDay(e.day) === week), mots) })),
    maintenant: periodeOrtho(maintenant, mots),
    avant: periodeOrtho(lignes.filter((e) => quand(e, b) === 'avant'), mots),
    fonctions, situations, types,
    mots: {
      famille: comptesMots.size - connus.length,
      nouveaux: compare && dejaDits.size ? nouveaux.length : null,
      top: avecMots ? connus.sort((x, y) => y[1].n - x[1].n || (x[0] < y[0] ? -1 : 1)).slice(0, MOTS_MAX).map(([id, mot]) => ({ id, n: mot.n })) : [],
    },
    phrases: { n: phrases.length, moyenne: moyenne(phrases), max: phrases.length ? Math.max(...phrases) : null },
    sons: [...sons.values()],
    mesures: liste(seances).slice(-MESURES_MAX),
    ...(compte ? { plan: compte } : {}),
  });
}

const lirePeriodeOrtho = (raw) => ({ jours: ent(raw?.jours, PERIODE), enfant: ent(raw?.enfant), adulte: ent(raw?.adulte), mots: ent(raw?.mots, 9999) });
const nombreOuNul = (value, max) => { const n = Number(value); return value !== null && value !== undefined && Number.isFinite(n) && n >= 0 ? Math.min(max, Math.round(n * 10) / 10) : null; };

export function lireDetailOrtho(raw) {
  if (!raw || typeof raw !== 'object' || Number(raw.v) !== 1) return null;
  const paires = (value, cles, champs) => Object.fromEntries(cles.flatMap((cle) => {
    const row = Object.fromEntries(champs.map((champ) => [champ, ent(objet(value)[cle]?.[champ])]));
    return champs.some((champ) => row[champ]) ? [[cle, row]] : [];
  }));
  const vus = new Set();
  const sons = liste(raw.sons).slice(0, 60).flatMap((row) => {
    const cle = `${row?.son}|${row?.place}`;
    if (!row || !SONS.includes(row.son) || !PLACES_SON.includes(row.place) || vus.has(cle)) return [];
    vus.add(cle);
    const bilan = Object.fromEntries(RESULTATS_SON.map((nom) => [nom, ent(row[nom])]));
    return Object.values(bilan).some(Boolean) ? [{ son: row.son, place: row.place, ...bilan }] : [];
  });
  const mots = objet(raw.mots);
  const top = new Map(liste(mots.top).filter((row) => row && typeof row.id === 'string' && MOT_CONNU.test(row.id) && ent(row.n)).slice(0, MOTS_MAX).map((row) => [row.id, ent(row.n)]));
  const mesures = liste(raw.mesures).slice(-MESURES_MAX).flatMap((row) => {
    if (!row || !jourOuNul(row.day) || !TYPES_MESURE.includes(row.type) || !LIEUX_MESURE.includes(row.lieu) || !ACTIVITES_MESURE.includes(row.activite)) return [];
    const secondes = ent(row.secondes, 7200);
    return secondes >= 60 ? [{ day: row.day, type: row.type, lieu: row.lieu, activite: row.activite, secondes, enfant: ent(row.enfant), adulte: ent(row.adulte), mots: ent(row.mots, 999) }] : [];
  });
  const phrases = objet(raw.phrases);
  const n = ent(phrases.n);
  const avant = lirePeriodeOrtho(raw.avant);
  const compare = lireCompare(raw.compare, avant.enfant + avant.adulte > 0);
  return {
    v: 1, journal: raw.journal === true, langue: LANGUES.includes(raw.langue) ? raw.langue : null, compare,
    sansRelecture: raw.sansRelecture === true, // faux : fiche d'avant la 11.11, où une phrase relue avec ▶ comptait comme un message
    semaines: liste(raw.semaines).slice(-SEMAINES).flatMap((row) => (row && WEEK_RE.test(String(row.week)) ? [{ week: row.week, ...lirePeriodeOrtho(row), jours: ent(row.jours, 7) }] : [])),
    maintenant: lirePeriodeOrtho(raw.maintenant), avant,
    fonctions: paires(raw.fonctions, FONCTIONS_MOTS, ['enfant', 'adulte']),
    situations: paires(raw.situations, SITUATIONS, ['seul', 'aide']),
    types: comptes(raw.types, TYPES_MOTS),
    mots: { famille: ent(mots.famille, 9999), nouveaux: !compare || mots.nouveaux === null || mots.nouveaux === undefined ? null : ent(mots.nouveaux, 9999), top: [...top].map(([id, nombre]) => ({ id, n: nombre })) },
    phrases: { n, moyenne: n ? nombreOuNul(phrases.moyenne, 64) : null, max: n ? nombreOuNul(phrases.max, 64) : null },
    sons, mesures, ...lirePlan(raw.plan),
  };
}
