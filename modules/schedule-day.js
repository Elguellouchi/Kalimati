// schedule-day.js — Les règles de « Ma journée » qui se calculent sans écran : quelle routine montrer à cette heure,
// que devient une étape remplacée, comment relire les routines déjà enregistrées dans le téléphone.
// Lot AL : sorti de ex-schedule.js, pour être vérifié sans navigateur.
// Dépendances : util.js (jour), sky-banner.js (moments de la journée), visuals.js (clé d'une photo).
// API exportée : momentDuJour, routineDuMoment, avecDefauts, remplacerEtape, cleActivite, remettreOrigine, lireImprevus, avecImprevus, premierSigne.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a13.mjs.
import { dayKey } from './util.js';
import { skyMoment } from './sky-banner.js';
import { cleTexte } from './visuals.js';

// ---------- L'heure ----------
// Lot AL (A13-02) : le choix de l'adulte vaut pour le moment où il l'a fait (« 2026-12-23|matin »), pas pour toujours.
export const momentDuJour = (d = new Date()) => `${dayKey(d)}|${skyMoment(d)}`;
// Seuls Matin et Soir disent leur heure dans leur nom : le matin finit à midi, comme le ciel de l'accueil (sky-banner.js).
// École, week-end et les routines de la famille n'ont pas d'horaire dans l'application : elles restent jusqu'à ce que l'adulte change.
const SUIVENT_HEURE = ['matin', 'soir'];
const matinOuSoir = (d) => (d.getHours() < 6 || skyMoment(d) === 'matin' ? 'matin' : 'soir');
export function routineDuMoment(prefs, routines, d = new Date()) {
  const existe = (id) => routines.some((r) => r.id === id);
  const choisie = prefs && prefs.routineId;
  if (existe(choisie) && (!SUIVENT_HEURE.includes(choisie) || prefs.routineMoment === momentDuJour(d))) return choisie;
  const voulue = matinOuSoir(d);
  if (existe(voulue)) return voulue;
  return existe(choisie) ? choisie : routines[0]?.id;
}

// ---------- Relire les routines du téléphone ----------
// Lot AL (A13-05) : objectifs notés à tort. Prendre son petit-déjeuner n'est pas « Mettre la table » (V.4), s'habiller n'est
// pas « Choisir ses habits selon la météo » (U.4), une douche n'est pas toute la routine du matin ou du soir (W.4).
const OBJECTIFS_FAUX = ['V.4', 'U.4', 'W.4'];
// Les étapes reprennent les petites étapes à jour. `sub` : absent = celles d'origine ; [] = enlevées par le parent ;
// null = étape remplacée par une autre activité (A13-03) : elle ne reprend ni les gestes ni l'objectif de l'ancienne.
export function avecDefauts(routines, origine) {
  const defauts = new Map(origine.flatMap((r) => r.steps).map((s) => [s.id, s]));
  return routines.map((r) => ({ ...r, steps: (r.steps || []).map((s) => {
    const d = defauts.get(s.id);
    const remplacee = s.sub === null && Boolean(d?.sub);
    const goalId = remplacee || OBJECTIFS_FAUX.includes(s.goalId) ? null : s.goalId;
    const enlevees = s.sub === null || (Array.isArray(s.sub) && !s.sub.length);
    return { ...s, goalId, sub: d?.sub && !enlevees ? d.sub : s.sub };
  }) }));
}

// ---------- Remplacer une étape ----------
// La photo suit l'activité : le même dessin animé retrouve sa photo le lendemain.
// Lot AL (A11-23) : sans signe « % », que la sauvegarde refusait. Un nom fait d'émojis seulement garde les numéros de ses signes.
const cleSignes = (fr) => [...String(fr || '').trim()].map((c) => c.codePointAt(0).toString(16)).join('-').slice(0, 60);
export const cleActivite = (fr) => `step:act-${cleTexte(fr) || cleSignes(fr)}`;
const VOIX = ['audioFr', 'audioDr', 'audios'];
const PROPRE_A_L_ACTIVITE = ['emoji', 'fr', 'dr', 'ar', 'minutes', 'sub', 'goalId', 'photo', ...VOIX];
const garder = (s) => Object.fromEntries(PROPRE_A_L_ACTIVITE.map((k) => [k, s[k]]));
// Lot AL (A13-04) : la nouvelle activité n'hérite ni de la voix, ni de la photo, ni de l'objectif de l'ancienne. L'ancienne
// n'est pas perdue : elle est gardée dans `avant`, avec la voix du parent, et revient si la même activité est remise.
export function remplacerEtape(step, nouvelle) {
  const vierge = { sub: null, goalId: null, audioFr: null, audioDr: null, audios: {}, photo: cleActivite(nouvelle.fr) };
  const gardees = [...(step.avant || []).filter((a) => a.fr !== step.fr), garder(step)];
  const deja = gardees.find((a) => a.fr === nouvelle.fr);
  const retrouvee = deja ? { ...Object.fromEntries(['sub', 'goalId', 'photo', ...VOIX].map((k) => [k, deja[k]])), dr: nouvelle.dr || deja.dr, ar: nouvelle.ar || deja.ar } : {};
  return { ...step, ...vierge, ...nouvelle, ...retrouvee, avant: gardees.filter((a) => a !== deja) };
}

// Lot AL (A13-12) : « Remettre le tableau d'origine » ne touche que la routine affichée. Les voix du parent restent, et ses
// propres étapes passent à la fin, masquées, au lieu d'être effacées.
export function remettreOrigine(steps, origine) {
  const anciennes = new Map(steps.map((s) => [s.id, s]));
  const ids = new Set(origine.map((s) => s.id));
  return [
    ...origine.map((d) => {
      const s = anciennes.get(d.id);
      if (!s) return d;
      // Étape remplacée (elle a sa propre photo) : la voix d'origine attend dans `avant`. Sinon, la voix de l'étape est la bonne.
      const source = s.photo ? (s.avant || []).find((a) => !a.photo) || {} : s;
      const avant = [...(s.avant || []).filter((a) => a !== source), ...(s.fr === d.fr ? [] : [garder(s)])];
      return { ...d, ...Object.fromEntries(VOIX.map((k) => [k, source[k]])), ...(avant.length ? { avant } : {}) };
    }),
    ...steps.filter((s) => !ids.has(s.id)).map((s) => ({ ...s, hidden: true })),
  ];
}

// ---------- Imprévus du jour ----------
// Lot AL (A13-36) : plusieurs imprévus le même jour. L'ancien format (un seul, rangé à plat) est relu tel quel.
export const lireImprevus = (fiche, jour) => (fiche && fiche.day === jour
  ? (Array.isArray(fiche.list) ? fiche.list : [fiche]).filter((x) => x && x.step) : []);
// Chaque imprévu est remis à la place où il a été annoncé, dans l'ordre des annonces.
export function avecImprevus(steps, imprevus, routineId) {
  const out = [...steps];
  for (const x of imprevus) if (x.routineId === routineId) out.splice(Math.min(x.at, out.length), 0, x.step);
  return out;
}

// Lot AL (A08-41) : une famille « 👩‍🍳 » compte pour un seul dessin ; on garde le premier, entier.
export function premierSigne(text) {
  const t = String(text || '').trim();
  if (!t || typeof Intl === 'undefined' || !Intl.Segmenter) return t;
  return [...new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(t)][0]?.segment || t;
}
