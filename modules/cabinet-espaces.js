// cabinet-espaces.js — Lot AM (v11.09) : les deux espaces du cabinet, Psy et orthophoniste. Mêmes dossiers, même code par enfant, deux regards.
// Rôle : quel espace est ouvert, le bouton pour changer, et les petites pièces communes (comparaison, tableau, graphique, choix gardés).
// Dépendances : util.js, fiche-detail.js, profile-data.js, brief-data.js, followup-schema.js, error-log.js.
// API exportée : ESPACES, espaceOuvert, ouvrirEspace, bascule, comparaison, comparaisonCourte, PAS_ENCORE, semaineEnCours, paires, ligneBilan, barresSemaines, sansDetail, pastilles, choixGarde, essaisPlan, partieRepliee.
// État partagé : l'espace choisi, gardé sur cet appareil (clé « cabinetEspace »), jamais envoyé.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (choix d'espace pas gardé).
// Tests : tools/test-lot-am.mjs, tools/test-relecture-11.11.mjs, tools/e2e/lot-am-espaces.spec.mjs.
import { h, svgNode } from './util.js';
import { comparer, ROLES_PRO } from './fiche-detail.js';
import { readUsageProfile } from './profile-data.js';
import { weekKeyOfDay, weekStartOf } from './brief-data.js';
import { shortDay } from './followup-schema.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const CLE = 'cabinetEspace';
let choixDuMoment = '';
const warn = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'cabinet-espaces.js', sev: 'warn' });
export const ESPACES = {
  psy: { nom: 'Espace Psy', bouton: '🧠 Espace Psy', sous: 'Comportements, sommeil, plan pour la maison', qui: '« Psychologue »' },
  ortho: { nom: 'Espace orthophoniste', bouton: '🗣️ Espace orthophoniste', sous: 'Messages, mots, sons, exercice pour la maison', qui: '« Orthophoniste »' },
};

// Le profil de l'appareil ouvre son espace. Un choix fait à la main reste, tant que le profil ne change pas.
export function espaceOuvert() {
  const profil = readUsageProfile();
  let choix = choixDuMoment;
  try { choix ||= globalThis.KalimatiStorage?.getItem(CLE) || ''; } catch (error) { warn('espace_read_failed', error); }
  const [role, pour] = String(choix).split('|');
  if (ROLES_PRO.includes(role) && pour === profil) return role;
  return profil === 'ortho' ? 'ortho' : 'psy';
}
export function ouvrirEspace(role) {
  if (!ROLES_PRO.includes(role)) return;
  choixDuMoment = `${role}|${readUsageProfile()}`; // vaut tout de suite, même si le téléphone ne garde rien
  try { globalThis.KalimatiStorage?.setItem(CLE, choixDuMoment); } catch (error) { warn('espace_not_saved', error); }
}

export function bascule(actuel, onChange) {
  return h('div', { class: 'esp-bascule', role: 'group', 'aria-label': 'Choisir l’espace' },
    ROLES_PRO.map((role) => h('button', {
      type: 'button', class: 'esp-bascule-btn', 'data-espace': role, 'aria-pressed': String(role === actuel),
      onclick: () => { if (role !== actuel) { ouvrirEspace(role); onChange(role); } },
    }, ESPACES[role].bouton)));
}

// ---------- Comparer deux périodes, avec des mots ----------
const SENS = {
  plus: 'plus que les 28 jours d’avant', moins: 'moins que les 28 jours d’avant', autant: 'à peu près autant que les 28 jours d’avant',
  peu: 'trop peu de notes pour comparer', inconnu: 'pas de comparaison possible',
};
// La semaine commence le lundi : une fiche faite avant dimanche laisse une dernière barre plus courte, sans que rien n'ait baissé.
export const semaineEnCours = (card) => new Date(`${card.day}T12:00:00`).getDay() !== 0;
// 11.11 : `possible` faux = la famille ne notait pas encore pendant toute la période d'avant (fiche-detail.js, « compare »). Aucune hausse n'est alors annoncée.
export const comparaison = (maintenant, avant, possible = true) => SENS[possible ? comparer(maintenant, avant) : 'inconnu'];
// La même, quand la phrase a déjà dit « les 28 jours d’avant ».
const COURT = { plus: 'plus maintenant', moins: 'moins maintenant', autant: 'à peu près autant maintenant' };
export const comparaisonCourte = (maintenant, avant) => COURT[comparer(maintenant, avant)] || comparaison(maintenant, avant);
// Dite une fois par écran, au-dessus des nombres.
export const PAS_ENCORE = 'Pas encore de comparaison : il faut 56 jours de notes.';

// Des noms suivis de leur nombre, chacun dans son morceau de texte : une phrase assemblée (« Évitement : 1 ») restait à moitié en français en arabe.
export const paires = (lignes, vide = '—') => (lignes.length ? lignes.map(([nom, n]) => h('span', { class: 'esp-paire' }, h('span', {}, nom), ' ', h('b', {}, String(n)))) : [vide]);

export function ligneBilan(titre, valeur, detail = '', suite = '') {
  return h('div', { class: 'esp-ligne' },
    h('dt', {}, titre),
    h('dd', {}, h('strong', {}, Array.isArray(valeur) ? valeur : String(valeur)), detail ? h('span', {}, detail) : null, suite ? h('small', {}, suite) : null));
}

// La fiche reçue ne porte pas le détail de cet espace : dire comment l'obtenir, sans jamais montrer de zéro.
export function sansDetail(role) {
  return h('section', { class: 'card-box esp-vide' },
    h('h3', {}, 'La fiche reçue n’a pas ce détail'),
    h('p', {}, role === 'psy'
      ? 'La famille choisit pour qui est la fiche. Demandez-lui de toucher « Psychologue » dans Progrès › Partage avec le thérapeute, puis d’envoyer une nouvelle fiche.'
      : 'La famille choisit pour qui est la fiche. Demandez-lui de toucher « Orthophoniste » dans Progrès › Partage avec le thérapeute, puis d’envoyer une nouvelle fiche.'),
    h('p', { class: 'note' }, 'Une fiche faite avant la version 11.09 n’a jamais ce détail. Le reste du dossier se lit comme avant.'));
}

export const pastilles = (lignes, vide = 'pas encore noté') => (lignes.length
  ? h('ul', { class: 'esp-pastilles' }, lignes.map(([nom, n]) => h('li', {}, h('span', {}, nom), h('strong', {}, String(n)))))
  : h('p', { class: 'note' }, vide));

export const partieRepliee = (titre, ...contenu) => h('details', { class: 'card-box esp-replie' }, h('summary', {}, titre), ...contenu);

// ---------- Deux séries de barres sur 8 semaines ----------
// `series` : [{ nom, classe: 'a'|'b', valeurs: [n | null] }] (deux au plus). `reperes` : dates notées par la famille (école, santé…), un trait chacune.
// Les nombres se lisent aussi dans un tableau : le dessin n'est jamais le seul moyen de savoir.
export function barresSemaines({ titre, semaines, series, reperes = [], enCours = false }) {
  const debut = (week) => shortDay(weekStartOf(week));
  // Une famille qui commence : pas de dessin vide, une phrase.
  if (!series.some((serie) => serie.valeurs.some((n) => n > 0))) return h('figure', { class: 'esp-graphe esp-graphe-vide' }, h('figcaption', {}, titre), h('p', { class: 'note' }, `Rien de noté depuis le ${debut(semaines[0])}.`));
  const [large, haut, gauche, bas] = [344, 128, 22, 4];
  const max = Math.max(1, ...series.flatMap((serie) => serie.valeurs.map((n) => n || 0)));
  const pas = (large - gauche) / Math.max(1, semaines.length);
  const trait = Math.min(16, (pas - 8) / series.length - 2);
  const y = (n) => haut - bas - (n / max) * (haut - bas - 14);
  const barre = (n, i, j, serie) => {
    if (n === null || n === undefined) return '';
    const x = gauche + i * pas + (pas - series.length * (trait + 2)) / 2 + j * (trait + 2);
    const hauteur = Math.max(n > 0 ? 3 : 1, haut - bas - y(n));
    return `<rect class="esp-barre-${serie.classe}" x="${x.toFixed(1)}" y="${(haut - bas - hauteur).toFixed(1)}" width="${trait.toFixed(1)}" height="${hauteur.toFixed(1)}" rx="${n > 0 ? 3 : 0}"/>`;
  };
  const traits = [...new Set(reperes.map((mark) => semaines.indexOf(weekKeyOfDay(mark.day))).filter((i) => i >= 0))]
    .map((i) => `<line class="esp-repere" x1="${(gauche + i * pas).toFixed(1)}" x2="${(gauche + i * pas).toFixed(1)}" y1="2" y2="${haut - bas}"/>`).join('');
  const dessin = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${large} ${haut}" role="img" aria-hidden="true"><line class="esp-axe" x1="${gauche}" x2="${large}" y1="${haut - bas}" y2="${haut - bas}"/><line class="esp-grille" x1="${gauche}" x2="${large}" y1="${y(max).toFixed(1)}" y2="${y(max).toFixed(1)}"/>${traits}${semaines.map((_, i) => series.map((serie, j) => barre(serie.valeurs[i], i, j, serie)).join('')).join('')}</svg>`;
  return h('figure', { class: 'esp-graphe' },
    h('figcaption', {}, titre),
    series.length > 1 ? h('ul', { class: 'esp-legende' }, series.map((serie) => h('li', {}, h('span', { class: `esp-puce esp-puce-${serie.classe}`, 'aria-hidden': 'true' }), serie.nom))) : null,
    h('div', { class: 'esp-dessin' }, h('span', { class: 'esp-max', 'aria-hidden': 'true' }, String(max)), svgNode(dessin)),
    h('div', { class: 'esp-dates', 'aria-hidden': 'true' }, h('span', {}, debut(semaines[0])), h('span', {}, debut(semaines.at(-1)))),
    traits ? h('p', { class: 'note' }, 'Trait pointillé : un changement noté par la famille cette semaine-là.') : null,
    enCours ? h('p', { class: 'note' }, 'La dernière semaine n’était pas finie quand la fiche a été faite.') : null,
    h('details', { class: 'esp-nombres' }, h('summary', {}, 'Lire les nombres'),
      h('div', { class: 'cab-table-scroll' }, h('table', { class: 'esp-table' },
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Semaine du'), series.map((serie) => h('th', { scope: 'col' }, serie.nom)))),
        h('tbody', {}, semaines.map((week, i) => h('tr', {}, h('th', { scope: 'row' }, debut(week)), series.map((serie) => h('td', {}, serie.valeurs[i] === null || serie.valeurs[i] === undefined ? '—' : String(serie.valeurs[i]))))))))));
}

// Une liste à choix gardée tout de suite dans le dossier. `options` : [valeur, texte].
export function choixGarde(label, options, valeur, garder) {
  const select = h('select', { onchange: () => garder(select.value) }, options.map(([id, texte]) => h('option', { value: id }, texte)));
  select.value = options.some(([id]) => id === valeur) ? valeur : options[0][0];
  return h('label', { class: 'field esp-choix' }, h('span', {}, label), select);
}

export function essaisPlan(plan) {
  if (!plan) return null;
  const total = plan.oui + plan.peu + plan.non;
  return ligneBilan('Plan à la maison', total ? `Oui ${plan.oui} · Un peu ${plan.peu}` : 'pas encore de réponse',
    total ? `Pas ce jour-là ${plan.non}` : '', `Réponses de la famille depuis le ${shortDay(plan.depuis)}. Les jours sans réponse ne sont pas comptés.`);
}
