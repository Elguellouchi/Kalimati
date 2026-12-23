// groupe-actif.js — Le petit groupe d'images travaillé en ce moment dans un jeu à grand catalogue (11.07, réponse 37).
// Moteur pur : sans DOM, sans base, sans horloge. Le groupe est gardé dans l'état du jeu (champ « actives » de trialState:<objectif>).
// Dépendances : aucune.
// API exportée : TAILLE_GROUPE, auHasard, groupeActif, tirerDansGroupe, revisionsDues.
// État partagé : aucun. Journal erreurs : aucun.
// Tests : tools/test-reponses-m.mjs.

// Réponse 37 (Aziz) : « 12 images, puis une nouvelle quand une est apprise ». Grand catalogue = plus de deux groupes (24 images). Un petit jeu
// ne change pas : ses images y reviennent déjà assez souvent, toutes ensemble.
export const TAILLE_GROUPE = 12;
const estGrand = (choices, taille) => choices.length > 2 * taille;
const MEMOIRE_GROUPE = 36; // une image absente du jeu d'aujourd'hui (autre langue, autre étape, hors ligne) garde sa place

const estApprise = (t) => t.acquired === true;
const dejaVue = (t) => Boolean(t && (t.presentations > 0 || t.lastSeenDay));
const clamp = (x) => Math.max(0, Math.min(0.999999, Number(x) || 0));
// `n` images au hasard, sans répétition.
export function auHasard(ids, n, rand = Math.random) {
  const reste = [...ids];
  const prises = [];
  while (prises.length < n && reste.length) prises.push(reste.splice(Math.floor(clamp(rand()) * reste.length), 1)[0]);
  return prises;
}

// Ce que l'enfant est en train d'apprendre d'abord : une image apprise puis oubliée, puis la plus près d'être apprise, puis la plus récente.
function rangDe(t) {
  return [t.acquiredDay ? 1 : 0, t.aloneStreak || 0, t.aloneTotal || 0, String(t.lastSeenDay || '')];
}
function plusAvancee(a, b) {
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return a[i] > b[i] ? -1 : 1;
  return 0;
}

// Rend { ids, actives, entier } : les images à montrer, le groupe à garder, et `entier` si le jeu est assez petit pour être montré en entier.
// Une image ne quitte le groupe que lorsqu'elle est apprise (ou masquée), jamais à cause d'une erreur.
export function groupeActif(state, choices, { taille = TAILLE_GROUPE, rand = Math.random, apprise = estApprise } = {}) {
  const cibles = (state && state.targets) || {};
  const gardees = Array.isArray(state && state.actives) ? state.actives : [];
  if (!estGrand(choices, taille)) return { ids: choices, actives: gardees, entier: true };
  const sue = (id) => Boolean(cibles[id] && apprise(cibles[id]));
  const ici = new Set(choices);
  const encore = gardees.filter((id) => !sue(id));
  const groupe = encore.filter((id) => ici.has(id)).slice(0, taille);
  if (groupe.length < taille) {
    const reste = choices.filter((id) => !sue(id) && !encore.includes(id));
    const commencees = reste.filter((id) => dejaVue(cibles[id])).map((id) => ({ id, rang: rangDe(cibles[id]) }))
      .sort((a, b) => plusAvancee(a.rang, b.rang)).map((x) => x.id);
    groupe.push(...commencees.slice(0, taille - groupe.length));
    if (groupe.length < taille) groupe.push(...auHasard(reste.filter((id) => !dejaVue(cibles[id])), taille - groupe.length, rand));
  }
  const actives = [...groupe, ...encore.filter((id) => !groupe.includes(id))].slice(0, MEMOIRE_GROUPE);
  // Presque tout est appris : les images apprises vues il y a le plus longtemps complètent le jeu, sans entrer dans le groupe.
  const ids = groupe.length >= taille ? groupe : [...groupe, ...choices.filter(sue)
    .sort((a, b) => String(cibles[a].lastSeenDay || '').localeCompare(String(cibles[b].lastSeenDay || ''))).slice(0, taille - groupe.length)];
  return { ids, actives, entier: false };
}

// Tire une image du groupe parmi les trois montrées il y a le plus longtemps : elles reviennent toutes, sans ordre fixe à deviner.
export function tirerDansGroupe(ids, recentes, rand = Math.random) {
  const vues = Array.isArray(recentes) ? recentes : [];
  const rang = new Map(ids.map((id) => [id, vues.lastIndexOf(id)]));
  const jamais = ids.filter((id) => rang.get(id) < 0);
  const parmi = jamais.length >= 3 ? jamais : [...ids].sort((a, b) => rang.get(a) - rang.get(b)).slice(0, 3);
  return parmi[Math.floor(clamp(rand()) * parmi.length)];
}

// Images apprises à revoir ce jour-là, la plus en retard d'abord.
export function revisionsDues(state, choices, jour, combien) {
  const cibles = (state && state.targets) || {};
  return choices.filter((id) => cibles[id] && cibles[id].acquired && cibles[id].nextReviewDay && cibles[id].nextReviewDay <= jour)
    .sort((a, b) => cibles[a].nextReviewDay.localeCompare(cibles[b].nextReviewDay)).slice(0, combien);
}
