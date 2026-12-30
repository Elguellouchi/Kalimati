// atec.js — Bilan tous les 3 mois, inspiré de l'ATEC : 77 questions en 4 parties, courbe, export et impression.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, ui-icons.js, aba.js, ex-abc.js (csvCell), deux-touchers.js, impression.js, error-log.js.
// API exportée : ATEC_SECTIONS, getAtecHistory, atecVides, atecManquantes, atecScores, atecPoints, atecSummaryCard, atecScreen.
// État partagé : aucun. Réglages : atec_history (bilans), atecHistory (copie lue par la synchro), atecDraft (questionnaire commencé).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (bilans illisibles, bilan ou brouillon non enregistré).
// Tests : tools/test-lot-al-a16.mjs.
// Plus le score est bas, plus les difficultés diminuent (0 à 179 points). 100 % local (IndexedDB settings).
// Lot AL (A16-26) : le barème est celui de l'ATEC (14, 20, 18 et 25 questions, 179 points), mais plusieurs questions ont été
// adaptées ici. L'écran le dit : ce score ne se compare pas à un ATEC rempli ailleurs.
import * as db from '../db.js';
import { h, btn, dayKey, svgNode } from './util.js';
import { iconLabel } from './ui-icons.js';
import { ofName } from './aba.js';
import { csvCell } from './ex-abc.js';
import { deuxTouchers } from './deux-touchers.js';
import { imprimerFeuille } from './impression.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const ATEC_KEY = 'atec_history';
const ATEC_COPY_KEY = 'atecHistory'; // la synchro lit les deux : un bilan retiré d'une seule reviendrait
const DRAFT_KEY = 'atecDraft';
const noter = (code, sev = 'warn') => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/atec.js', sev });

// Les 4 parties, avec le barème 0–179 :
// I. Parole/Langage/Communication (14 questions, 0–28, inversé: 0=vrai, 2=faux)
// II. Sociabilité (20 questions, 0–40: 0=pas un problème, 2=très problématique)
// III. Conscience sensorielle/cognitive (18 questions, 0–36, inversé: 0=beaucoup, 2=pas du tout)
// IV. Santé / Comportement physique (25 questions, 0–75, 0=pas un problème à 3=problème sévère)
export const ATEC_SECTIONS = [
  {
    id: 'speech',
    title: 'I. Parole, Langage & Communication',
    color: '#1565C0',
    max: 28,
    hint: '0 = Très vrai (acquis) · 1 = Parfois vrai · 2 = Pas vrai',
    options: [[0, 'Très vrai ✅'], [1, 'Parfois'], [2, 'Pas vrai']],
    items: [
      'Connaît son propre prénom',
      'Répond à « Non » ou « Stop »',
      'Suit certaines consignes simples',
      'Comprend une phrase entière',
      'Sait prononcer des mots simples (ou utilise ses cartes CAA spontanément)',
      'Utilise 2 mots ensemble (« Je veux eau »)',
      'Utilise des phrases de 3 mots ou plus',
      'Sait poser une question simple',
      'Nomme des objets courants quand on lui montre',
      'Utilise les pronoms (je, tu, il/elle)',
      'Explique clairement ses demandes',
      'Tient une petite conversation (2–3 échanges)',
      'Comprend les explications simples',
      'Raconte une petite chose vécue dans sa journée',
    ],
  },
  {
    id: 'social',
    title: 'II. Sociabilité & Interactions',
    color: '#2E7D32',
    max: 40,
    hint: '0 = Pas un problème · 1 = Un peu problématique · 2 = Très problématique',
    options: [[0, 'Pas un problème'], [1, 'Un peu'], [2, 'Très problématique']],
    items: [
      'Semble dans sa propre bulle / difficile à joindre',
      'Ignore les autres personnes autour',
      'Peu d’attention portée quand on lui parle',
      'Manque de coopération avec les adultes',
      'Absence de contact visuel',
      'Préfère rester à l’écart',
      'Ne montre pas d’affection',
      'Ne salue pas ses parents / proches',
      'Évite les autres enfants',
      'Se fâche facilement quand on l’interrompt',
      'Insensible aux émotions des autres',
      'Indifférence à l’affection ou aux félicitations',
      'Ne regarde pas où l’adulte pointe du doigt',
      'Ne cherche pas à imiter les gestes ou les pairs',
      'Ne partage pas ses découvertes / jouets',
      'Ne demande pas d’aide',
      'Anxiété ou peur excessive face aux inconnus',
      'Résistance aux câlins ou au toucher affectueux',
      'Difficile à consoler en cas de contrariété',
      'Crises ou pleurs lors des interactions sociales',
    ],
  },
  {
    id: 'sensory',
    title: 'III. Conscience Sensorielle & Cognitive',
    color: '#7E57C2',
    max: 36,
    hint: '0 = Très présent (acquis) · 1 = Un peu · 2 = Pas du tout',
    options: [[0, 'Très présent ✅'], [1, 'Un peu'], [2, 'Pas du tout']],
    items: [
      'Répond quand on l’appelle par son prénom',
      'Répond aux félicitations et encouragements',
      'Regarde les personnes et les animaux avec intérêt',
      'Regarde les images d’un livre avec attention',
      'Dessine, colorie ou fait des tracés',
      'Joue de façon adaptée avec ses jouets',
      'Expression du visage adaptée à la situation',
      'Comprend les histoires simples',
      'Comprend les explications de cause à effet',
      'A conscience de son environnement',
      'A conscience du danger (escalier, route, chaud)',
      'Montre de l’imagination dans le jeu',
      'Initie des activités sans aide',
      'S’habille avec de plus en plus d’autonomie',
      'Montre de la curiosité pour les nouvelles choses',
      'Cherche à explorer de nouveaux lieux calmement',
      'Sensible aux besoins des autres membres de la famille',
      'S’adapte aux routines du quotidien',
    ],
  },
  {
    id: 'behavior',
    title: 'IV. Santé, Sommeil & Comportements',
    color: '#8F5A1B',
    max: 75,
    hint: '0 = Pas un problème · 1 = Léger · 2 = Modéré · 3 = Sévère',
    options: [[0, 'Aucun (0)'], [1, 'Léger (1)'], [2, 'Modéré (2)'], [3, 'Sévère (3)']],
    items: [
      'Accidents urinaires nocturnes (pipi au lit)',
      'Accidents urinaires le jour',
      'Accidents de selles / constipation ou diarrhée',
      'Troubles du sommeil / réveils nocturnes',
      'Mange trop peu ou sélectivité alimentaire forte',
      'Mange trop ou cherche sans cesse à manger',
      'Manque d’énergie / fatigue marquée',
      'Hyperactivité / agitation incessante',
      'Agitation motrice lors des attentes',
      'Mouvements répétitifs (flapping, balancements)',
      'Sensibilité extrême aux bruits',
      'Sensibilité extrême aux textures / vêtements',
      'Cris ou pleurs fréquents sans raison apparente',
      'Frappe ou se fait mal (auto-agression)',
      'Pousse, mord ou frappe les autres',
      'Jette ou casse des objets',
      'Rigidité extrême / crises au moindre changement',
      'Peurs inhabituelles ou phobies',
      'Fixation obsessionnelle sur certains objets',
      'Répétition incessante des mêmes mots/sons',
      'Tolère mal la frustration ou l’attente',
      'Sensibilité réduite ou excessive à la douleur',
      'Baisse d’attention rapide (< 2 minutes)',
      'Refus fréquent des soins d’hygiène (ongles, dents, douche)',
      'Fatigabilité émotionnelle en fin de journée',
    ],
  },
];

// ---------- Calculs (sans écran) ----------
const nombre = (value) => (value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null);

// Lot AL (A16-29) : un bilan venu d'une ancienne sauvegarde peut n'avoir ni date ni détail par partie : « — », jamais un écran vide.
function normaliser(e) {
  const ts = Number(e.ts) || Date.parse(e.day || '') || 0;
  const scores = Object.fromEntries(ATEC_SECTIONS.map((sec) => [sec.id, nombre(e.scores && e.scores[sec.id])]));
  return { ...e, total: Number(e.total), ts, day: typeof e.day === 'string' && e.day ? e.day : (ts ? dayKey(new Date(ts)) : ''), scores };
}
const lisible = (e) => Boolean(e) && typeof e === 'object' && nombre(e.total) !== null;
const cleBilan = (e) => { const n = normaliser(e); return n.id || `${n.day}|${n.ts}|${n.total}`; };

export async function getAtecHistory() {
  const [saved, copy] = await db.getSettings([ATEC_KEY, ATEC_COPY_KEY]);
  const list = Array.isArray(saved) ? saved : (Array.isArray(copy) ? copy : []);
  // v10.3.1 : on écarte les bilans abîmés (vides ou sans score) au lieu de bloquer la page Progrès.
  return list.filter(lisible).map(normaliser).sort((a, b) => a.ts - b.ts);
}

// Change la liste gardée sans jamais la réécrire à partir de ce que montre l'écran : lecture et écriture d'un seul bloc.
// Relecture R4 : un ancien fichier rendu à la 11.06 n'a que l'ancien nom. L'écran montre ces bilans ; on part donc d'eux, sinon le premier
// bilan ajouté ou retiré les faisait tous disparaître.
async function changerBilans(change) {
  const copie = await db.getSetting(ATEC_COPY_KEY);
  await db.updateSetting(ATEC_KEY, (old) => change([old, copie].find(Array.isArray) || []));
  try {
    await db.updateSetting(ATEC_COPY_KEY, (old) => (Array.isArray(old) ? change(old) : undefined));
  } catch { noter('caught_copie_bilans_non_enregistree'); }
}

// Lot AL (A16-01) : une question sans réponse vaut null, jamais 1. Avant, un questionnaire jamais rempli donnait 77 points.
export const atecVides = () => Object.fromEntries(ATEC_SECTIONS.map((sec) => [sec.id, sec.items.map(() => null)]));
export const atecManquantes = (answers) => ATEC_SECTIONS.reduce((n, sec) => n + answers[sec.id].filter((v) => v === null).length, 0);
export function atecScores(answers) {
  const scores = Object.fromEntries(ATEC_SECTIONS.map((sec) => [sec.id, answers[sec.id].reduce((total, v) => total + (v ?? 0), 0)]));
  return { scores, total: Object.values(scores).reduce((total, v) => total + v, 0) };
}
const NB_QUESTIONS = ATEC_SECTIONS.reduce((n, sec) => n + sec.items.length, 0);

// Un bilan enregistré avant cette version sans aucune réponse : 1 partout (14, 20, 18 et 25 points).
const jamaisRempli = (e) => ATEC_SECTIONS.every((sec) => e.scores[sec.id] === sec.items.length);

// Un brouillon n'est repris que s'il va avec les questions d'aujourd'hui.
function brouillonValide(raw) {
  const a = raw && raw.answers;
  if (!a || typeof a !== 'object') return null;
  const bon = ATEC_SECTIONS.every((sec) => Array.isArray(a[sec.id]) && a[sec.id].length === sec.items.length
    && a[sec.id].every((v) => v === null || sec.options.some(([val]) => val === v)));
  return bon && atecManquantes(a) < NB_QUESTIONS ? { day: typeof raw.day === 'string' ? raw.day : '', answers: a } : null;
}

// Lot AL (A16-32) : place de chaque bilan sur la courbe selon sa date, avec mois et année. Une étiquette qui en toucherait une autre
// n'est pas écrite ; la plus récente l'est toujours.
const COURBE = { w: 520, hgt: 150, padL: 36, padR: 20, padB: 26, padT: 18 };
export function atecPoints(history) {
  const dated = history.filter((e) => e.ts > 0);
  if (!dated.length) return [];
  const { w, hgt, padL, padR, padB, padT } = COURBE;
  const first = dated[0].ts;
  const span = dated[dated.length - 1].ts - first;
  const chartH = hgt - padB - padT;
  const points = dated.map((e) => ({
    x: padL + (span ? (e.ts - first) / span : 0) * (w - padL - padR), y: padT + chartH - (e.total / 179) * chartH,
    total: e.total, label: `${e.day.slice(5, 7)}/${e.day.slice(2, 4)}`,
  }));
  let dateAt = Infinity;
  let totalAt = Infinity;
  for (const p of [...points].reverse()) {
    p.showLabel = dateAt - p.x >= 40;
    if (p.showLabel) dateAt = p.x;
    p.showTotal = totalAt - p.x >= 24;
    if (p.showTotal) totalAt = p.x;
  }
  return points;
}

// ---------- Écran ----------
export function atecSummaryCard(history, onOpen) {
  const latest = history[history.length - 1] || null;
  const prev = history.length > 1 ? history[history.length - 2] : null;
  const delta = latest && prev ? latest.total - prev.total : null;
  const daysSince = latest ? Math.floor((Date.now() - latest.ts) / 86400000) : null;
  const due = !latest || daysSince >= 90;

  return h('section', { class: 'card-box atec-summary' },
    h('div', { class: 'row between' },
      h('h3', {}, '📋 Bilan tous les 3 mois, inspiré de l’ATEC'),
      btn(due ? '✨ Faire le bilan ATEC' : 'Voir l’évolution ATEC', onOpen, due ? 'primary' : 'ghost')),
    latest
      ? h('div', { class: 'kpis' },
        h('div', { class: 'kpi' }, h('strong', {}, `${latest.total}/179`), h('span', {}, 'score total (↓ = progrès)')),
        h('div', { class: 'kpi' }, h('strong', {}, delta === null ? '—' : `${delta > 0 ? '+' : ''}${delta}`), h('span', {}, 'vs bilan précédent')),
        h('div', { class: 'kpi' }, h('strong', {}, `J-${Math.max(0, 90 - daysSince)}`), h('span', {}, due ? 'bilan recommandé' : 'prochain bilan')))
      : h('p', { class: 'note' }, 'Aucun bilan rempli. Répondez à ces 77 questions tous les 3 mois pour suivre l’évolution avec votre équipe.'));
}

function atecTrendSvg(history) {
  const pts = atecPoints(history);
  if (pts.length < 2) return h('p', { class: 'note' }, 'La courbe d’évolution apparaîtra dès le 2e bilan trimestriel.');
  const { w, hgt, padL, padB, padT } = COURBE;
  const base = padT + (hgt - padB - padT);
  const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const dots = pts.map((p) => `<g>
    <circle cx="${p.x}" cy="${p.y}" r="5" fill="#1565C0"/>
    ${p.showTotal ? `<text x="${p.x}" y="${Math.max(12, p.y - 8)}" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">${p.total}</text>` : ''}
    ${p.showLabel ? `<text x="${p.x}" y="${hgt - 6}" text-anchor="middle" font-size="10" fill="currentColor">${p.label}</text>` : ''}
  </g>`).join('');
  return h('div', { class: 'trend-chart' },
    svgNode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${hgt}" role="img" aria-label="Courbe ATEC">
      <line x1="${padL}" y1="${base}" x2="${w - 10}" y2="${base}" stroke="currentColor" stroke-opacity=".2"/>
      <path d="${path}" fill="none" stroke="#1565C0" stroke-width="3" stroke-linecap="round"/>
      ${dots}
    </svg>`));
}

const TEXTE_ADAPTE = 'Questions inspirées de l’ATEC et adaptées pour Kalimati : ce score ne se compare pas à un ATEC rempli ailleurs.';
const ou = (value) => (value === null || value === undefined ? '—' : value);

// Lot AL (A16-28) : une vraie feuille (courbe et tableau). Avant, window.print() seul sortait une page blanche.
function imprimerBilans(history) {
  const rows = [...history].reverse().map((e) => h('tr', {}, h('td', {}, e.day || '—'), h('td', {}, String(e.total)),
    ...ATEC_SECTIONS.map((sec) => h('td', {}, String(ou(e.scores[sec.id]))))));
  return imprimerFeuille(h('div', { class: 'print-area atec-print', 'data-arabe': 'ecole' },
    h('div', { class: 'print-sheet ortho-print' },
      h('h1', {}, `Bilan inspiré de l’ATEC (${dayKey()})`),
      h('p', {}, 'Prénom : ____________________'),
      h('p', {}, TEXTE_ADAPTE),
      atecTrendSvg(history),
      h('table', {},
        h('thead', {}, h('tr', {}, ['Date', 'Total / 179', 'Parole / 28', 'Sociabilité / 40', 'Sensoriel / 36', 'Santé et comportement / 75'].map((t) => h('th', {}, t)))),
        h('tbody', {}, rows)),
      h('p', { class: 'print-note' }, 'Rapport créé sur le téléphone avec Kalimati. Rien n’a été envoyé sur internet.'))),
  { titre: `kalimati-atec-${dayKey()}` });
}

// Lot AL (A16-03) : deux touchers pour effacer un bilan (77 réponses, tous les trois mois).
function boutonEffacer(e, onDelete) {
  const garde = deuxTouchers();
  const bouton = btn('🗑️', () => {
    if (garde.confirme({ montrer: () => { bouton.textContent = 'Supprimer ?'; }, cacher: () => { bouton.textContent = '🗑️'; } })) onDelete(e);
  }, 'ghost tiny');
  bouton.setAttribute('aria-label', 'Supprimer ce bilan');
  return bouton;
}

// Historique ATEC : courbe, export CSV et suppression d'un bilan.
function atecHistorySection(history, { onExport, onDelete }) {
  return h('section', { class: 'card-box stack' },
    h('div', { class: 'row between' },
      h('h3', {}, `📈 Évolution ATEC ${ofName()} (${history.length} bilan${history.length > 1 ? 's' : ''})`),
      h('div', { class: 'row' },
        history.length ? btn(iconLabel('download', 'Exporter CSV'), onExport, 'ghost') : null,
        history.length ? btn(iconLabel('printer', 'Imprimer'), () => imprimerBilans(history), 'ghost') : null)),
    atecTrendSvg(history),
    history.length ? h('div', { class: 'stack' }, [...history].reverse().map((e) => h('div', { class: 'abc-history-row' },
      h('div', { class: 'row between' },
        h('strong', {}, `${e.day || '—'} · Score total : ${e.total} / 179`),
        boutonEffacer(e, onDelete)),
      h('p', { class: 'note' }, `Parole : ${ou(e.scores.speech)}/28 · Sociabilité : ${ou(e.scores.social)}/40 · Sensoriel : ${ou(e.scores.sensory)}/36 · Santé/Comportement : ${ou(e.scores.behavior)}/75`),
      jamaisRempli(e) ? h('p', { class: 'note' }, 'Toutes les réponses valent 1 : ce bilan n’a peut-être jamais été rempli. Vous pouvez le supprimer.') : null))) : null);
}

// Formulaires des 4 sous-échelles, avec un badge par section : réponses données et score.
function atecFormSections(answers, onAnswer) {
  return ATEC_SECTIONS.map((sec) => {
    const scoreBadge = h('span', { class: 'chip', style: { background: `${sec.color}18`, color: sec.color } }, '');
    const refreshBadge = () => {
      const given = answers[sec.id].filter((v) => v !== null).length;
      scoreBadge.textContent = `${given}/${sec.items.length} réponses · ${atecScores(answers).scores[sec.id]} / ${sec.max}`;
    };
    refreshBadge();
    return h('details', { class: 'card-box', open: sec.id === 'speech' },
      h('summary', { class: 'row between' }, h('strong', {}, sec.title), scoreBadge),
      h('p', { class: 'note' }, sec.hint),
      h('div', { class: 'stack' }, sec.items.map((q, idx) => {
        const row = h('div', { class: 'atec-q' }, h('span', {}, `${idx + 1}. ${q}`));
        const pills = h('div', { class: 'chip-grid' });
        const drawPills = () => pills.replaceChildren(...sec.options.map(([val, label]) => h('button', {
          type: 'button',
          class: `abc-chip${answers[sec.id][idx] === val ? ' on' : ''}`,
          'aria-pressed': String(answers[sec.id][idx] === val),
          onclick: () => { answers[sec.id][idx] = val; drawPills(); refreshBadge(); onAnswer(); },
        }, label)));
        drawPills();
        row.append(pills);
        return row;
      })));
  });
}

export function atecScreen(nav) {
  let answers = atecVides();
  let commence = dayKey();
  const enHaut = h('p', { class: 'note', role: 'status' });
  const enBas = h('p', { class: 'note', role: 'status' });
  const historique = h('div', {});
  const questionnaire = h('div', { class: 'stack' });
  const compte = h('p', { class: 'note', role: 'status' });
  const ecran = h('div', { class: 'screen' });

  const exportAtecCsv = async () => {
    try {
      const hist = await getAtecHistory();
      const header = ['date', 'total_179', 'I_parole_28', 'II_sociabilite_40', 'III_sensoriel_36', 'IV_comportement_75'];
      const rows = hist.map((x) => [x.day, x.total, ...ATEC_SECTIONS.map((sec) => x.scores[sec.id])].map(csvCell).join(';'));
      const blob = new Blob([`\uFEFF${header.join(';')}\n${rows.join('\n')}`], { type: 'text/csv;charset=utf-8' });
      const a = h('a', { href: URL.createObjectURL(blob), download: `kalimati-atec-${dayKey()}.csv` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 120000); // Lot AL (A04-40) : le téléphone peut demander où ranger le fichier
    } catch { noter('caught_export_bilans'); enHaut.textContent = 'Le fichier n’a pas pu être préparé. Réessayez.'; }
  };

  async function onDelete(e) {
    const cle = cleBilan(e);
    try {
      await changerBilans((list) => {
        const place = list.findIndex((x) => lisible(x) && cleBilan(x) === cle);
        return place < 0 ? list : list.filter((_, i) => i !== place);
      });
      enHaut.textContent = 'Bilan supprimé.';
    } catch { noter('caught_bilan_non_supprime', 'error'); enHaut.textContent = 'Le bilan n’a pas pu être supprimé. Réessayez.'; }
    await drawHistory();
  }

  async function drawHistory() {
    try {
      historique.replaceChildren(atecHistorySection(await getAtecHistory(), { onExport: exportAtecCsv, onDelete }));
    } catch {
      noter('caught_bilans_illisibles', 'error');
      historique.replaceChildren(h('p', { class: 'note' }, 'Les anciens bilans n’ont pas pu être lus. Vous pouvez répondre aux questions ci-dessous.'));
    }
  }

  // Lot AL (A16-30) : chaque réponse est gardée tout de suite. Un appel, « Retour » ou un changement de langue ne fait plus tout perdre.
  const garder = () => {
    compte.textContent = `Réponses : ${NB_QUESTIONS - atecManquantes(answers)} / ${NB_QUESTIONS}`;
    enBas.textContent = ''; enHaut.textContent = '';
    vientDEnregistrer = false;
    db.setSetting(DRAFT_KEY, { day: commence, answers }).catch(() => {
      noter('caught_brouillon_bilan_non_enregistre');
      enBas.textContent = 'Vos réponses ne sont pas gardées sur ce téléphone : terminez avant de quitter cet écran.';
    });
  };
  const oublierBrouillon = () => db.setSetting(DRAFT_KEY, null).catch(() => noter('caught_brouillon_bilan_non_efface'));

  // Lot AL (A16-27) : un bilan enregistré se dit, les réponses se vident, et un deuxième bilan le même jour demande avant de remplacer.
  const remplacer = deuxTouchers();
  let occupe = false;
  let vientDEnregistrer = false;
  const enregistrer = async () => {
    if (occupe) return;
    const manque = atecManquantes(answers);
    if (vientDEnregistrer) { enBas.textContent = 'Bilan enregistré ✅'; return; } // deuxième toucher : rien de plus, et rien d'inquiétant
    if (manque) { enBas.textContent = `Il reste ${manque} question${manque > 1 ? 's' : ''} sans réponse. Le bilan n’est pas encore enregistré.`; return; }
    occupe = true;
    try {
      const day = dayKey();
      const duJour = (await getAtecHistory()).some((e) => e.day === day);
      if (duJour && !remplacer.confirme({
        montrer: () => { enBas.textContent = 'Un bilan existe déjà aujourd’hui. Touchez encore pour le remplacer.'; },
        cacher: () => { enBas.textContent = ''; },
      })) return;
      const entry = { id: `atec_${Date.now()}`, ts: Date.now(), day, ...atecScores(answers) };
      await changerBilans((list) => [...list.filter((e) => !(lisible(e) && normaliser(e).day === day)), entry]);
      await oublierBrouillon();
      nouveau();
      vientDEnregistrer = true;
      await drawHistory();
      enHaut.textContent = 'Bilan enregistré ✅';
      ecran.scrollIntoView?.({ block: 'start' });
    } catch {
      noter('caught_bilan_non_enregistre', 'error');
      enBas.textContent = 'Pas enregistré. Réessayez.';
    } finally { occupe = false; }
  };

  function drawForm(repris = '') {
    const garde = deuxTouchers();
    const zero = btn('Recommencer à zéro', () => {
      if (!garde.confirme({ montrer: () => { zero.textContent = 'Effacer les réponses ?'; }, cacher: () => { zero.textContent = 'Recommencer à zéro'; } })) return;
      oublierBrouillon();
      nouveau();
    }, 'ghost tiny');
    compte.textContent = `Réponses : ${NB_QUESTIONS - atecManquantes(answers)} / ${NB_QUESTIONS}`;
    enBas.textContent = '';
    questionnaire.replaceChildren(
      repris ? h('div', { class: 'row wrap' }, h('p', { class: 'note' }, `Bilan commencé le ${repris.slice(8)}/${repris.slice(5, 7)} : vos réponses sont gardées.`), zero) : null,
      ...atecFormSections(answers, garder));
  }
  function nouveau() { answers = atecVides(); commence = dayKey(); drawForm(); }

  async function ouvrir() {
    const brouillon = await db.getSetting(DRAFT_KEY).then(brouillonValide).catch(() => { noter('caught_brouillon_bilan_illisible'); return null; });
    if (brouillon) { answers = brouillon.answers; commence = brouillon.day || commence; }
    drawForm(brouillon ? commence : '');
    await drawHistory();
  }

  ecran.append(
    h('div', { class: 'nav-btns' }, btn('← Retour aux Progrès', () => nav.back(), 'back-btn')),
    h('h2', {}, '📋 Bilan tous les 3 mois, inspiré de l’ATEC'),
    h('div', { class: 'stack' },
      h('p', { class: 'note' }, TEXTE_ADAPTE),
      h('p', { class: 'note' }, '77 questions en 4 parties. Plus le score baisse d’un bilan à l’autre, plus les difficultés diminuent.'),
      enHaut, historique, questionnaire, compte,
      btn('💾 Enregistrer ce bilan', enregistrer, 'primary wide'), enBas));
  ouvrir().catch(() => noter('caught_ecran_bilan', 'error'));
  return ecran;
}
