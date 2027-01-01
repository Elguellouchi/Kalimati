// ex-abc.js — Journal scientifique des comportements à problème (méthode ABA / FBA : ABC + SEAT + Scatterplot).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, ui-icons.js, aba.js, deux-touchers.js, error-log.js.
// API exportée : suggestFunction, csvCell, exportAbcCsv, abcSummaryCard, abcScreen, SETTING_EVENTS, ANTECEDENTS, BEHAVIORS, CONSEQUENCES, FUNCTIONS_SEAT, REPLACEMENTS…
// État partagé : aucun (l'état du formulaire est propre à chaque ouverture de l'écran).
// Journal erreurs : caught_abc_* (enregistrement, lecture, suppression, export).
// Tests : tools/test-lot-al-a14.mjs, tools/test-securite-enfant.mjs (fiche cachée) et les e2e généraux.
// Journal scientifique des comportements à problème (méthode ABA / FBA : ABC + SEAT + Scatterplot).
// Conçu pour les parents et la psychologue de la famille, dans l'espace adulte, 100 % hors ligne.
import * as db from '../db.js';
import { h, btn, uid, dayKey, addDays, mettreEnVue, percent, svgNode } from './util.js';
import { iconLabel } from './ui-icons.js';
import { INTERVENANTS, ENVIRONMENTS, profile } from './aba.js';
import { deuxTouchers, TROP_VITE_MS } from './deux-touchers.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

export const SETTING_EVENTS = [
  { id: 'fatigue', label: '😴 Fatigue / mauvais sommeil' },
  { id: 'hunger', label: '🍽️ Faim / soif' },
  { id: 'pain', label: '🤕 Douleur / inconfort' },
  { id: 'noise', label: '🔊 Bruit / surcharge' },
  { id: 'change', label: '🔄 Changement imprévu' },
  { id: 'illness', label: '🤒 Maladie / fièvre' },
];

export const ANTECEDENTS = [
  { id: 'demand', label: '📚 Consigne / tâche difficile', fn: 'E' },
  { id: 'transition', label: '⏹️ Transition / arrêt d’activité', fn: 'E' },
  { id: 'denied', label: '🚫 Refus d’objet / aliment / écran', fn: 'T' },
  { id: 'waiting', label: '⏳ Attente / adulte occupé', fn: 'A' },
  { id: 'sensory', label: '🎆 Surcharge sensorielle', fn: 'S' },
  { id: 'alone', label: '😶 Ennui / sans sollicitation', fn: 'S' },
];

export const BEHAVIORS = [
  { id: 'scream', label: '🗣️ Cris / pleurs intenses' },
  { id: 'sib', label: '🤕 Auto-agression (taper tête/corps)' },
  { id: 'aggression', label: '✋ Hétéro-agression (pousser/mordre)' },
  { id: 'throw', label: '💥 Jeter / casser des objets' },
  { id: 'elope', label: '🏃 Fuite / quitter la table' },
  { id: 'stereo', label: '🌀 Stéréotypie envahissante' },
  { id: 'refusal', label: '🛑 Blocage / refus complet' },
];

export const CONSEQUENCES = [
  { id: 'escape_given', label: '🛑 Tâche arrêtée / allégée', fn: 'E' },
  { id: 'tangible_given', label: '🎁 Objet / activité donné(e)', fn: 'T' },
  { id: 'attention_given', label: '💬 Réconfort / réprimande / attention', fn: 'A' },
  { id: 'redirect', label: '🧘 Redirection / espace calme 🌈', fn: null },
  { id: 'extinction', label: '🙈 Comportement ignoré (sécurité OK)', fn: null },
  { id: 'prompt_aac', label: '🗣️ Incitation à utiliser CAA / mot', fn: null },
];

export const FUNCTIONS_SEAT = [
  { id: 'S', code: 'S', label: 'Sensoriel / Automatique', color: '#7E57C2', tip: 'Régulation interne, stimulation ou fuite d’un inconfort sensoriel' },
  { id: 'E', code: 'E', label: 'Échappement / Évitement', color: '#8F5A1B', tip: 'Éviter ou arrêter une tâche, consigne ou transition difficile' },
  { id: 'A', code: 'A', label: 'Attention', color: '#1565C0', tip: 'Obtenir une réaction, du réconfort ou de l’attention sociale' },
  { id: 'T', code: 'T', label: 'Tangible / Accès', color: '#2E7D32', tip: 'Obtenir un objet, aliment, jeu ou activité souhaitée' },
];

export const REPLACEMENTS = [
  { id: 'none', label: '— Aucun utilisé' },
  { id: 'help', label: '🆘 « Aide-moi »' },
  { id: 'break', label: '⏸️ « Pause »' },
  { id: 'wait', label: '⏳ « Attends »' },
  { id: 'done', label: '✅ « Fini »' },
  { id: 'calm', label: '🎧 « Calme / Casque »' },
  { id: 'aac', label: '🗣️ Demande CAA / verbale' },
];

export const INTENSITIES = [
  { id: 1, label: '1 · Léger', color: '#8BC34A' },
  { id: 2, label: '2 · Modéré', color: '#FFB300' },
  { id: 3, label: '3 · Élevé', color: '#8F5A1B' },
  { id: 4, label: '4 · Danger', color: '#6F4F6E' },
];

const SLOTS = [
  { id: 'morning', label: 'Matin (7h-12h)', check: (hr) => hr >= 7 && hr < 12 },
  { id: 'noon', label: 'Midi (12h-14h)', check: (hr) => hr >= 12 && hr < 14 },
  { id: 'afternoon', label: 'Après-midi (14h-18h)', check: (hr) => hr >= 14 && hr < 18 },
  { id: 'evening', label: 'Soir / Nuit (18h-7h)', check: (hr) => hr >= 18 || hr < 7 },
];

const labelOf = (list, id) => list.find((x) => x.id === id)?.label || id || '';
const fmtDur = (sec) => {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m ? `${m} min ${r ? `${r} s` : ''}`.trim() : `${r} s`;
};
// Lot AL (A14-60) : une note qui commence par = + - @ n'est pas une formule pour le tableur (même règle que utterance-stats.js).
export function csvCell(value) {
  const text = String(value ?? '');
  return `"${(/^[=+\-@\t\r\n]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
}
// 11.19 : une durée jamais mesurée n'est pas « 0 s ». Le chrono compte au moins une seconde, donc 0 veut toujours dire « pas mesurée ».
const chronometres = (logs) => logs.filter((l) => l.durationSec > 0);
const NON_PRECISEE = 'Non précisée';
const PAGE = 25;
const jourMois = (day) => `${String(day).slice(8)}/${String(day).slice(5, 7)}`; // Lot AL (A14-56) : le jour avant le mois
const heure = (ts) => new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
// Valeur d'un champ « date et heure », à l'heure du téléphone.
const champDate = (ts) => { const d = new Date(ts); return `${dayKey(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const noterErreur = (code) => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/ex-abc.js', sev: 'error' });

// Pas de raison proposée, dans aucun ordre de toucher, pour « 🤕 Auto-agression », ni quand « Douleur » ou « Maladie » est cochée : l'enfant a
// peut-être mal, et le professionnel lirait qu'il cherche l'attention. L'adulte peut choisir une raison lui-même.
const SANS_RAISON_PROPOSEE = new Set(['sib']);
const MAL = ['pain', 'illness'];
const aMal = (setting) => MAL.some((id) => [...setting].includes(id));

// Le même bouton touché deux fois de suite, trop vite : le deuxième toucher ne compte pas.
const toucherNerveux = () => {
  let avant = { id: '', a: 0 };
  return (id) => {
    const a = performance.now();
    const double = avant.id === id && a - avant.a < TROP_VITE_MS;
    avant = { id, a };
    return double;
  };
};

// Lot AL (A14-53) : rien de coché, ou rien qui oriente = aucune fonction (null), jamais « Échappement » d'office.
// Le comportement et le contexte (setting) font partie de la question : les donner toujours.
export function suggestFunction(antecedents, consequences, behavior, setting = []) {
  if (SANS_RAISON_PROPOSEE.has(behavior) || aMal(setting)) return null;
  const scores = { S: 0, E: 0, A: 0, T: 0 };
  antecedents.forEach((id) => {
    const fn = ANTECEDENTS.find((a) => a.id === id)?.fn;
    if (fn) scores[fn] += 1;
  });
  consequences.forEach((id) => {
    const fn = CONSEQUENCES.find((c) => c.id === id)?.fn;
    if (fn) scores[fn] += 2; // La conséquence maintient le comportement (poids x2 en FBA)
  });
  const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] > 0 ? best[0] : null;
}

export async function exportAbcCsv() {
  const logs = (await db.getAllAbcLogs()).sort((a, b) => a.ts - b.ts);
  const header = [
    'date', 'heure', 'lieu', 'intervenant', 'facteurs_contextuels',
    'antecedents_A', 'comportement_B', 'intensite_1_4', 'duree_sec',
    'consequences_C', 'fonction_SEAT', 'comportement_remplacement', 'notes',
  ];
  const rows = logs.map((l) => {
    return [
      l.day,
      heure(l.ts),
      labelOf(ENVIRONMENTS, l.place),
      labelOf(INTERVENANTS, l.intervenant),
      (l.setting || []).map((id) => labelOf(SETTING_EVENTS, id)).join(' | '),
      (l.antecedents || []).map((id) => labelOf(ANTECEDENTS, id)).join(' | '),
      labelOf(BEHAVIORS, l.behavior),
      l.intensity,
      l.durationSec > 0 ? l.durationSec : '',
      (l.consequences || []).map((id) => labelOf(CONSEQUENCES, id)).join(' | '),
      labelOf(FUNCTIONS_SEAT, l.fn),
      labelOf(REPLACEMENTS, l.replacement),
      l.note || '',
    ].map(csvCell).join(';');
  });
  const blob = new Blob([`\uFEFF${header.join(';')}\n${rows.join('\n')}`], { type: 'text/csv;charset=utf-8' });
  const link = h('a', { href: URL.createObjectURL(blob), download: `kalimati-abc-${dayKey()}.csv` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 120000); // Lot AL (A04-40) : le téléphone peut demander où ranger le fichier
}

// Aperçu compact affiché directement dans le tableau de bord Progrès PEI
export function abcSummaryCard(logs, onOpen) {
  const today = dayKey();
  const weekDays = new Set(Array.from({ length: 7 }, (_, i) => addDays(today, -i)));
  const weekLogs = logs.filter((l) => weekDays.has(l.day));
  const todayCount = logs.filter((l) => l.day === today).length;
  const forts = weekLogs.filter((l) => l.intensity > 0); // 11.19 : une intensité absente ne compte pas pour « 1 »
  const avgInt = forts.length ? (forts.reduce((s, l) => s + l.intensity, 0) / forts.length).toFixed(1) : '—';
  const fnCounts = { S: 0, E: 0, A: 0, T: 0 };
  weekLogs.forEach((l) => { if (fnCounts[l.fn] !== undefined) fnCounts[l.fn] += 1; });
  const [topId, topCount] = Object.entries(fnCounts).sort((a, b) => b[1] - a[1])[0];
  const sansFn = weekLogs.length - Object.values(fnCounts).reduce((s, n) => s + n, 0);
  const topFn = topCount && topCount >= sansFn ? FUNCTIONS_SEAT.find((f) => f.id === topId) : null;

  return h('section', { class: 'card-box abc-summary' },
    h('div', { class: 'row between' },
      h('h3', {}, '📝 Comportements à problème (ABC / FBA)'),
      btn('Ouvrir le journal ABC', onOpen, 'primary')),
    h('div', { class: 'kpis' },
      h('div', { class: 'kpi' }, h('strong', {}, String(todayCount)), h('span', {}, 'aujourd’hui')),
      h('div', { class: 'kpi' }, h('strong', {}, String(weekLogs.length)), h('span', {}, 'sur 7 jours')),
      h('div', { class: 'kpi' }, h('strong', {}, `${avgInt}/4`), h('span', {}, 'intensité moy.')),
      h('div', { class: 'kpi' }, h('strong', {}, topFn ? topFn.code : '—'), h('span', {}, topFn ? topFn.label.split(' ')[0] : 'fonction dom.'))),
    h('p', { class: 'note' }, 'Méthode scientifique ABA (Antécédent – Comportement – Conséquence, 4 fonctions SEAT et Scatterplot horaire).'));
}

function seatDistributionChart(logs) {
  if (!logs.length) return h('p', { class: 'note' }, 'Aucune observation enregistrée sur la période.');
  const total = logs.length;
  const row = (label, count, color) => {
    const pct = percent(count, total);
    return h('div', { class: 'seat-row' },
      h('div', { class: 'row between' },
        h('strong', {}, label),
        h('span', { class: 'note' }, `${count} (${pct} %)`)),
      h('div', { class: 'progress-bar' }, h('span', { style: { width: `${pct}%`, background: color } })));
  };
  const sansFn = logs.filter((l) => !FUNCTIONS_SEAT.some((f) => f.id === l.fn)).length;
  return h('div', { class: 'stack' },
    ...FUNCTIONS_SEAT.map((f) => row(`${f.code} · ${f.label}`, logs.filter((l) => l.fn === f.id).length, f.color)),
    sansFn ? row(NON_PRECISEE, sansFn, '#555') : null);
}

function scatterplotMatrix(logs) {
  const today = dayKey();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const table = h('table', { class: 'scatter-table' },
    h('thead', {}, h('tr', {},
      h('th', {}, 'Créneau'),
      ...days.map((d) => h('th', {}, jourMois(d))))),
    h('tbody', {}, ...SLOTS.map((slot) => h('tr', {},
      h('th', {}, slot.label),
      ...days.map((d) => {
        const hits = logs.filter((l) => l.day === d && slot.check(new Date(l.ts).getHours()));
        if (!hits.length) return h('td', { class: 'scatter-cell empty' }, '·');
        const maxInt = Math.max(...hits.map((x) => x.intensity || 0));
        const color = INTENSITIES.find((i) => i.id === maxInt)?.color || '#8A8175';
        return h('td', { class: 'scatter-cell hit' },
          h('span', { class: 'scatter-dot', style: { background: color }, title: `${hits.length} épisode(s), intensité max ${maxInt || '—'}/4` }, String(hits.length)));
      })))));
  return h('div', { class: 'scatter-wrap' }, table);
}

function abcTrendSvg(logs) {
  const today = dayKey();
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const counts = days.map((d) => ({ day: d, label: d.slice(8), n: logs.filter((l) => l.day === d).length }));
  const maxN = Math.max(4, ...counts.map((c) => c.n));
  const w = 520; const hgt = 130; const padL = 24; const padB = 24; const padT = 16;
  const chartH = hgt - padB - padT;
  const colW = (w - padL - 12) / 14;
  const bars = counts.map((c, i) => {
    const x = padL + i * colW + 4;
    const bw = Math.max(12, colW - 8);
    const bh = Math.round((c.n / maxN) * chartH);
    const y = padT + chartH - bh;
    return `<g>
      <rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="3" fill="#8F5A1B" fill-opacity="0.85"/>
      ${c.n ? `<text x="${x + bw / 2}" y="${Math.max(11, y - 3)}" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor">${c.n}</text>` : ''}
      <text x="${x + bw / 2}" y="${hgt - 6}" text-anchor="middle" font-size="10" fill="currentColor">${c.label}</text>
    </g>`;
  }).join('');
  return h('div', { class: 'trend-chart' },
    svgNode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${hgt}" role="img" aria-label="Fréquence sur 14 jours">
      <line x1="${padL}" y1="${padT + chartH}" x2="${w - 8}" y2="${padT + chartH}" stroke="currentColor" stroke-opacity=".2"/>
      ${bars}
    </svg>`));
}


const TSARA_CARDS = [
  { id: 'transition', title: '🔀 Crise lors d’un changement / transition',
    now: 'Arrêter les consignes verbales longues. Montrer visuellement « D’abord / Ensuite » ou « Maintenant / Ensuite ».',
    avoid: 'Insister, crier ou répéter la consigne 10 fois pendant la montée émotionnelle.',
    prevent: 'Utiliser le sablier visuel 2 min avant la fin et le bouton « 🔄 Remplacer » du planning.' },
  { id: 'sensory', title: '🔊 Surcharge sensorielle (bruit, foule, lumière)',
    now: 'Proposer le casque anti-bruit, baisser la lumière, proposer l’espace calme 🌈 (respiration + 5 étoiles).',
    avoid: 'Forcer le contact physique ou punir une stéréotypie d’auto-régulation.',
    prevent: 'Anticiper avec l’histoire « Quand il y a un gros bruit » et repérer les pics sur le Scatterplot.' },
  { id: 'hygiene', title: '💅 Refus des soins (ongles, douche, dents)',
    now: 'Valider l’inconfort (« Je vois que c’est difficile »), faire une pause de 30 s, reprendre 1 seule étape.',
    avoid: 'Immobiliser de force sauf danger immédiat (renforce la phobie sensorielle).',
    prevent: 'Couper les ongles après le bain avec le compteur « 1 ongle = 1 ⭐ » et eau tiède testée à la main.' },
  { id: 'wait', title: '⏳ Impatience / crise d’attente',
    now: 'Ouvrir « ⏳ J’attends / Calme » avec un sablier court (1 ou 2 min) et une activité d’attente choisie.',
    avoid: 'Dire « Attends » sans repère temporel visible.',
    prevent: 'Enseigner la carte CAA « Attends » et renforcer chaque attente réussie.' },
  // 31/12/2026 : cachée partout, dans toutes les langues, jusqu'à ce qu'une professionnelle l'ait relue. Elle dit quoi faire quand un enfant se blesse,
  // et elle conseille de ne pas arrêter la demande. Le texte reste ici pour cette relecture ; enlever « cachee » la remontre.
  { id: 'sib', cachee: true, title: '🛡️ Auto-agression ou mise en danger',
    now: 'Protéger physiquement sans parler ni gronder (coussin, écarter les objets durs), rester calme et présent.',
    avoid: 'Donner immédiatement l’objet ou arrêter définitivement la demande si la fonction est Tangible/Échappement.',
    prevent: 'Analyser les facteurs contextuels (douleur, fatigue, faim) dans le journal ABC et enseigner « Aide-moi ».' },
];

function tsaraReflexBox() {
  return h('details', { class: 'card-box tsara-box' },
    h('summary', {}, '🛟 Fiches réflexes : Que faire à chaud ? (méthode TSARA)'),
    h('p', { class: 'note' }, 'Repères rapides pour les parents et l’AVS face aux situations sensibles :'),
    h('div', { class: 'stack' }, TSARA_CARDS.filter((c) => !c.cachee).map((c) => h('div', { class: 'tsara-card' },
      h('strong', {}, c.title),
      h('p', { class: 'note' }, h('b', {}, '1. À chaud : '), c.now),
      h('p', { class: 'note' }, h('b', {}, '2. À éviter : '), c.avoid),
      h('p', { class: 'note' }, h('b', {}, '3. Prévention : '), c.prevent)))));
}

// Une observation vide. 11.19 : rien n'est coché d'avance. « Cris », « Modéré », « Maison », « Aucun utilisé » et « 0 s » s'écrivaient tout seuls,
// et le psychologue les lisait comme des réponses. Une réponse absente reste vide. Le lieu et l'adulte choisis restent pour l'observation suivante.
const vide = (place = '', intervenant = '') => ({
  setting: new Set(), antecedents: new Set(), consequences: new Set(),
  behavior: '', intensity: 0, fn: null, fnManual: false, saitPas: false, origine: null, replacement: '',
  durationSec: 0, minutes: '', note: '', when: '', place, intervenant,
});
const RAISON_PROPOSEE = 'Fonction supposée (suggérée automatiquement d’après A + C, modifiable) :';
const RAISON_POSEE = 'Fonction supposée :'; // rien n'est proposé : pas encore, ou la raison est celle de l'adulte ou d'une ancienne observation
const RAISON_LIBRE = 'Auto-agression : Kalimati ne propose pas de raison. L’enfant a peut-être mal. Choisissez vous-même, ou laissez vide :';
const RAISON_LIBRE_MAL = 'Douleur ou maladie : Kalimati ne propose pas de raison. Choisissez vous-même, ou laissez vide :';
// Les deux réponses sans lesquelles l'observation ne dit rien. Le reste peut manquer.
const MANQUE = { deux: 'Choisissez ce qui s’est passé, puis l’intensité. Rien n’est effacé.', behavior: 'Choisissez ce qui s’est passé. Rien n’est effacé.', intensity: 'Choisissez l’intensité, de 1 à 4. Rien n’est effacé.' };
const manqueDe = ({ behavior, intensity }) => (behavior ? (intensity ? '' : 'intensity') : (intensity ? 'behavior' : 'deux'));

export function abcScreen(nav) {
  const state = vide();
  // Hors du formulaire : chrono, filtre, lignes montrées, observation en cours de modification, brouillon mis de côté.
  const vue = { timerStart: null, timerTick: null, filterFn: 'ALL', shown: PAGE, editing: null, draft: null, busy: false };

  const formStatus = h('span', { class: 'note' });
  const noteInput = h('input', { placeholder: 'Précision optionnelle (ex. refus de ranger la tablette)…', maxlength: 140 });
  const durInput = h('input', { type: 'number', min: 0, max: 180, value: '', style: { width: '72px' } });
  // Lot AL (A14-55) : le jour et l'heure de l'épisode, pour noter le soir ce qui s'est passé le matin.
  const whenInput = h('input', { type: 'datetime-local', 'aria-label': 'Quand ?' });
  const chronoLabel = h('strong', {}, '00:00');
  const fnLabel = h('small', { class: 'note' });
  const fnButtonsBox = h('div', { class: 'chip-grid' });
  const formBox = h('section', { class: 'card-box stack' });
  // 11.19 : ce qui manque se dit à côté des réponses, pas seulement sous le bouton, tout en bas.
  const manque = h('p', { class: 'note note-warn abc-manque', role: 'status', hidden: true });
  const direManque = (quoi) => { manque.textContent = quoi ? MANQUE[quoi] : ''; manque.hidden = !quoi; };
  const analysisBox = h('div', { class: 'stack' });

  const showChrono = (sec) => { chronoLabel.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`; };
  const stopChrono = () => {
    if (vue.timerTick) { clearInterval(vue.timerTick); vue.timerTick = null; }
    vue.timerStart = null;
  };
  // Arrête le chrono et garde sa durée, à la seconde.
  const keepChrono = () => {
    if (!vue.timerStart) return;
    state.durationSec = Math.max(1, Math.round((Date.now() - vue.timerStart) / 1000));
    durInput.value = String(Math.max(1, Math.round(state.durationSec / 60)));
    showChrono(state.durationSec);
    stopChrono();
  };
  // Lot AL (A14-51) : la durée écrite à la main remplace celle du chrono.
  durInput.oninput = () => {
    stopChrono();
    state.durationSec = 0;
    showChrono(0);
    chronoBtn.replaceChildren(...iconLabel('timer', 'Démarrer chrono'));
  };
  whenInput.oninput = () => { state.when = whenInput.value; };
  // Tant que l'adulte n'a pas choisi d'heure, le champ montre l'heure qui sera notée : maintenant.
  formBox.onpointerdown = () => { if (!state.when) whenInput.value = champDate(Date.now()); };

  const renderFnChips = () => {
    fnLabel.textContent = SANS_RAISON_PROPOSEE.has(state.behavior) ? RAISON_LIBRE : aMal(state.setting) ? RAISON_LIBRE_MAL
      : state.fn && !state.fnManual && !state.origine ? RAISON_PROPOSEE : RAISON_POSEE;
    fnButtonsBox.replaceChildren(...FUNCTIONS_SEAT.map((f) => h('button', {
      type: 'button',
      class: `abc-chip${state.fn === f.id ? ' on' : ''}`,
      style: state.fn === f.id ? { borderColor: f.color, background: `${f.color}18` } : {},
      onclick: () => choisirRaison(f.id),
      title: f.tip,
    }, `${f.code} · ${f.label}`)),
    h('button', { type: 'button', class: `abc-chip${state.saitPas ? ' on' : ''}`, onclick: () => choisirRaison(null) }, 'Je ne sais pas'));
  };

  const proposee = (o) => suggestFunction([...o.antecedents], [...o.consequences], o.behavior, [...o.setting]);
  // `origine` : l'observation ouverte avec « Modifier », si elle avait une raison. Cette raison reste ; elle se vide seulement si l'adulte corrige
  // le comportement en « 🤕 », ou coche « Douleur » ou « Maladie » maintenant. Elle revient s'il change d'avis.
  const origineVidee = () => {
    const { behavior, setting, origine } = state;
    return Boolean(origine) && ((SANS_RAISON_PROPOSEE.has(behavior) && behavior !== origine.behavior) || MAL.some((id) => setting.has(id) && !origine.setting.includes(id)));
  };
  const updateSuggestedFn = () => {
    if (!state.fnManual) {
      if (!state.origine) state.fn = proposee(state);
      else state.fn = origineVidee() ? null : state.origine.fn;
    }
    renderFnChips();
  };
  // La raison touchée est celle de l'adulte : elle reste, touchée une ou plusieurs fois, et rien ne la remplace. « Je ne sais pas » (null) la vide, et
  // elle reste vide : Kalimati n'en remet pas une plus haut dans la page sans que l'adulte le voie. Une seule raison revient : celle d'une ancienne
  // observation, vidée par Kalimati, tant que l'adulte n'a touché aucun de ces cinq boutons.
  const choisirRaison = (id) => {
    Object.assign(state, { fn: id, fnManual: true, saitPas: id === null });
    renderFnChips();
  };
  const choisirComportement = (v) => {
    const avant = state.behavior;
    state.behavior = v;
    if (SANS_RAISON_PROPOSEE.has(avant) || SANS_RAISON_PROPOSEE.has(v)) updateSuggestedFn();
    if (!manque.hidden) direManque(manqueDe(state));
  };

  const multiChipGroup = (items, set, onChange) => {
    const wrap = h('div', { class: 'chip-grid' });
    const touchee = toucherNerveux(); // « Douleur » cochée puis décochée d'un double toucher ferait revenir la raison proposée
    items.forEach((item) => {
      const b = h('button', {
        type: 'button',
        class: `abc-chip${set.has(item.id) ? ' on' : ''}`,
        onclick: () => {
          if (touchee(item.id)) return;
          if (set.has(item.id)) set.delete(item.id);
          else set.add(item.id);
          b.classList.toggle('on', set.has(item.id));
          if (onChange) onChange();
        },
      }, item.label);
      wrap.append(b);
    });
    return wrap;
  };

  const singleChipGroup = (items, current, onPick) => {
    const wrap = h('div', { class: 'chip-grid' });
    const draw = (val) => wrap.replaceChildren(...items.map((item) => h('button', {
      type: 'button',
      class: `abc-chip${val === item.id ? ' on' : ''}`,
      style: item.color && val === item.id ? { borderColor: item.color, background: `${item.color}22` } : {},
      onclick: () => { draw(item.id); onPick(item.id); },
    }, item.label)));
    draw(current);
    return wrap;
  };

  const chronoBtn = btn(iconLabel('timer', 'Démarrer chrono'), () => {
    if (vue.timerStart) {
      keepChrono();
      chronoBtn.replaceChildren(...iconLabel('timer', 'Relancer chrono'));
      return;
    }
    vue.timerStart = Date.now();
    chronoBtn.replaceChildren(...iconLabel('square', 'Arrêter chrono'));
    vue.timerTick = setInterval(() => {
      if (!chronoLabel.isConnected) { stopChrono(); return; } // Lot AL (A14-58) : écran quitté par un autre chemin
      showChrono(Math.round((Date.now() - vue.timerStart) / 1000));
    }, 500);
  }, 'ghost');

  // Remplit tout le formulaire avec une observation (vide, brouillon ou ancienne), puis le redessine.
  const fill = (values) => {
    stopChrono();
    Object.assign(state, values);
    noteInput.value = state.note;
    durInput.value = state.minutes;
    showChrono(state.durationSec);
    direManque('');
    whenInput.max = champDate(Date.now());
    whenInput.value = state.when || champDate(Date.now());
    chronoBtn.replaceChildren(...iconLabel('timer', 'Démarrer chrono'));
    renderFnChips();
    drawForm();
  };
  const snapshot = () => { keepChrono(); return { ...state, minutes: durInput.value, note: noteInput.value }; };

  // Lot AL (A14-55) : « Modifier » recharge une observation ; le brouillon en cours est mis de côté puis remis.
  const edit = (log) => {
    if (vue.busy) return;
    if (!vue.editing) vue.draft = snapshot();
    vue.editing = log;
    formStatus.textContent = '';
    fill({
      setting: new Set(log.setting || []), antecedents: new Set(log.antecedents || []), consequences: new Set(log.consequences || []),
      behavior: log.behavior, intensity: log.intensity, fn: log.fn || null,
      // Une observation gardée sans raison le reste : Kalimati n'en met pas une plus tard.
      fnManual: !log.fn, saitPas: false,
      origine: log.fn ? { behavior: log.behavior, fn: log.fn, setting: log.setting || [] } : null, replacement: log.replacement || '',
      durationSec: Math.max(0, log.durationSec || 0), minutes: log.durationSec > 0 ? String(Math.max(1, Math.round(log.durationSec / 60))) : '',
      note: log.note || '', when: champDate(log.ts), place: log.place, intervenant: log.intervenant,
    });
    formBox.scrollIntoView?.({ block: 'start' });
  };
  const endEdit = () => {
    const draft = vue.draft;
    vue.editing = null;
    vue.draft = null;
    fill(draft || vide(state.place, state.intervenant));
  };

  // Lot AL (A14-50) : une lecture en panne le dit, elle ne laisse pas l'écran vide sans un mot.
  async function refreshAnalysis() {
    let logs;
    try { logs = await db.getAllAbcLogs(); } catch {
      noterErreur('caught_abc_lecture');
      analysisBox.replaceChildren(h('p', { class: 'note' }, 'Cet écran n’a pas pu s’ouvrir. Réessayez dans un instant.'));
      return;
    }
    drawAnalysis(logs.sort((a, b) => b.ts - a.ts));
  }

  function historyRow(l) {
    const fnObj = FUNCTIONS_SEAT.find((f) => f.id === l.fn);
    const intObj = INTENSITIES.find((i) => i.id === l.intensity);
    const names = (list, ids) => ids.flatMap((id, i) => [i ? ', ' : '', h('span', {}, labelOf(list, id))]);
    const rowStatus = h('span', { class: 'note' });
    // Lot AL (A16-03) : deux touchers pour supprimer.
    const garde = deuxTouchers(); // Relecture R4 : un double toucher involontaire ne supprime pas
    const remove = btn(iconLabel('trash-2', 'Supprimer'), async () => {
      if (remove.disabled) return;
      if (!garde.confirme({
        montrer: () => { remove.replaceChildren('Supprimer ?'); },
        cacher: () => { remove.replaceChildren(...iconLabel('trash-2', 'Supprimer')); },
      })) return;
      remove.disabled = true;
      try { await db.deleteAbcLog(l.id); } catch {
        noterErreur('caught_abc_suppression');
        remove.disabled = false;
        rowStatus.textContent = 'Suppression impossible : le stockage du téléphone refuse l’écriture.';
        return;
      }
      if (vue.editing?.id === l.id) endEdit(); // sinon « Enregistrer » la ferait revenir
      refreshAnalysis();
    }, 'ghost tiny');
    // Lot AL (A14-59) : un morceau par élément, pour que chacun soit traduit en darija et en arabe.
    return h('div', { class: 'abc-history-row' },
      h('div', { class: 'row between' },
        h('strong', {}, `${jourMois(l.day)} ${heure(l.ts)} · `, h('span', {}, labelOf(BEHAVIORS, l.behavior))),
        h('span', { class: 'chip', style: { background: `${fnObj?.color || '#555555'}20`, color: fnObj?.color || '#333' } },
          fnObj ? [`${fnObj.code} · `, h('span', {}, fnObj.label.split(' ')[0])] : (l.fn || NON_PRECISEE))),
      h('p', { class: 'note' },
        h('span', {}, `Intensité : ${intObj?.label || l.intensity || NON_PRECISEE}`), ' · ',
        l.durationSec > 0 ? h('span', {}, `Durée : ${fmtDur(l.durationSec)}`) : h('span', {}, 'Durée non notée'),
        l.place ? [' · ', h('span', {}, labelOf(ENVIRONMENTS, l.place))] : null,
        l.antecedents?.length ? [' · ', h('span', {}, 'A (avant) : '), ...names(ANTECEDENTS, l.antecedents)] : null,
        l.consequences?.length ? [' · ', h('span', {}, 'C (après) : '), ...names(CONSEQUENCES, l.consequences)] : null,
        l.replacement && l.replacement !== 'none' ? [' · ', h('span', {}, 'Remplacement : '), h('span', {}, labelOf(REPLACEMENTS, l.replacement))] : null,
        l.note ? [' · ', h('span', { translate: 'no' }, `« ${l.note} »`)] : null),
      h('div', { class: 'row' }, btn('✏️ Modifier', () => edit(l), 'ghost tiny'), remove, rowStatus));
  }

  function drawAnalysis(all) {
    const today = dayKey();
    const last30 = new Set(Array.from({ length: 30 }, (_, i) => addDays(today, -i)));
    const logs30 = all.filter((l) => last30.has(l.day));
    const filtered = vue.filterFn === 'ALL' ? all : all.filter((l) => l.fn === vue.filterFn);
    const fctDits = logs30.filter((l) => l.replacement); // 11.19 : seulement les épisodes où l'adulte a répondu
    const fctUsed = fctDits.filter((l) => l.replacement !== 'none').length;
    const mesures = chronometres(logs30);
    const more = filtered.length - vue.shown;

    const filterBtn = (id, content) => btn(content, () => { vue.filterFn = id; vue.shown = PAGE; refreshAnalysis(); }, vue.filterFn === id ? 'primary' : 'ghost');
    const filterBar = h('div', { class: 'row' }, filterBtn('ALL', 'Tous'),
      ...FUNCTIONS_SEAT.map((f) => filterBtn(f.id, [`${f.code} · `, h('span', {}, f.label.split(' ')[0])])));
    const exportStatus = h('span', { class: 'note' });
    const exportBtn = btn(iconLabel('download', `Exporter CSV${profile.psy ? ` (${profile.psy})` : ' (thérapeute)'}`), async () => {
      exportStatus.textContent = '';
      try { await exportAbcCsv(); } catch {
        noterErreur('caught_abc_export');
        exportStatus.textContent = 'Export impossible pour le moment.';
      }
    }, 'ghost');

    analysisBox.replaceChildren(
      h('section', { class: 'card-box' },
        h('h3', {}, '📊 Analyse fonctionnelle (30 derniers jours)'),
        h('div', { class: 'kpis' },
          h('div', { class: 'kpi' }, h('strong', {}, String(logs30.length)), h('span', {}, 'épisodes (30j)')),
          h('div', { class: 'kpi' }, h('strong', {}, mesures.length ? fmtDur(mesures.reduce((s, l) => s + l.durationSec, 0) / mesures.length) : '—'), h('span', {}, 'durée moyenne')),
          h('div', { class: 'kpi' }, h('strong', {}, fctDits.length ? `${percent(fctUsed, fctDits.length)} %` : '—'), h('span', {}, 'remplacement CAA'))),
        seatDistributionChart(logs30)),
      h('section', { class: 'card-box' },
        h('h3', {}, '🕒 Scatterplot (7 jours × créneaux horaires)'),
        scatterplotMatrix(all),
        h('p', { class: 'note' }, 'Permet de repérer les moments critiques de la journée (transitions, fatigue, faim).')),
      h('section', { class: 'card-box' },
        h('h3', {}, '📈 Évolution sur 14 jours'),
        abcTrendSvg(all)),
      h('section', { class: 'card-box' },
        h('div', { class: 'row between' },
          h('h3', {}, `📋 Historique (${filtered.length})`),
          exportBtn, exportStatus),
        filterBar,
        filtered.length ? h('div', { class: 'stack' }, filtered.slice(0, vue.shown).map(historyRow)) : h('p', { class: 'note' }, 'Aucune entrée pour ce filtre.'),
        // Lot AL (A14-57) : les épisodes plus anciens restent visibles et modifiables.
        more > 0 ? btn(`Voir plus (${more})`, () => { vue.shown += PAGE; refreshAnalysis(); }, 'ghost') : null));
  }

  // Le moment de l'épisode : celui choisi par l'adulte (jamais dans le futur), sinon l'heure exacte d'origine ou maintenant.
  const momentOf = () => {
    const original = vue.editing;
    if (original && state.when === champDate(original.ts)) return original.ts;
    const chosen = state.when ? new Date(state.when).getTime() : NaN;
    return Number.isFinite(chosen) ? Math.min(chosen, Date.now()) : Date.now();
  };

  const saveBtn = btn(iconLabel('check-circle-2', 'Enregistrer l’observation ABC'), async () => {
    if (vue.busy) return; // Lot AL (A14-52) : un double toucher ne crée qu'un épisode
    const absent = manqueDe(state);
    if (absent) { formStatus.textContent = ''; direManque(absent); mettreEnVue(manque); return; } // rien n'est écrit ; ce qui est coché, tapé ou chronométré reste là
    vue.busy = true;
    saveBtn.disabled = true;
    formStatus.textContent = '';
    keepChrono();
    const minutes = Math.min(180, Math.max(0, parseFloat(durInput.value) || 0));
    const ts = momentOf();
    const entry = {
      ...(vue.editing || {}),
      id: vue.editing?.id || uid('abc'),
      ts,
      day: dayKey(new Date(ts)),
      place: state.place,
      intervenant: state.intervenant,
      setting: [...state.setting],
      antecedents: [...state.antecedents],
      behavior: state.behavior,
      intensity: state.intensity,
      durationSec: state.durationSec > 0 ? state.durationSec : Math.round(minutes * 60),
      consequences: [...state.consequences],
      fn: state.fn || '',
      replacement: state.replacement,
      note: noteInput.value.trim(),
    };
    if (vue.editing) entry.updatedAt = Math.max(Date.now(), (Number(vue.editing.updatedAt) || 0) + 1); // jamais plus vieille qu'avant, même si l'heure du téléphone recule
    try { await db.addAbcLog(entry); } catch {
      // Lot AL (A14-50) : rien n'est effacé du formulaire, l'adulte peut réessayer.
      noterErreur('caught_abc_non_enregistre');
      formStatus.textContent = '⚠️ Observation non enregistrée. Libérez de la place dans le téléphone, puis réessayez.';
      return;
    } finally {
      setTimeout(() => { vue.busy = false; saveBtn.disabled = false; }, 800);
    }
    formStatus.textContent = 'Observation ABC enregistrée ✅';
    // Lot AL (A14-54) : l'observation suivante repart de zéro ; seuls le lieu et l'adulte restent.
    if (vue.editing) endEdit(); else fill(vide(state.place, state.intervenant));
    await refreshAnalysis();
  }, 'primary');

  function drawForm() {
    formBox.replaceChildren(
      vue.editing ? h('div', { class: 'row between' },
        h('strong', {}, `✏️ ${jourMois(vue.editing.day)} ${heure(vue.editing.ts)}`),
        btn('Annuler', () => { if (!vue.busy) { formStatus.textContent = ''; endEdit(); } }, 'ghost tiny')) : '',
      h('h3', {}, '1. Contexte & Facteurs déclenchants (Setting Events)'),
      h('div', { class: 'row' }, h('small', { class: 'note' }, 'Quand ?'), whenInput),
      h('div', { class: 'row' },
        h('div', {}, h('small', { class: 'note' }, 'Lieu'), singleChipGroup(ENVIRONMENTS, state.place, (v) => { state.place = v; })),
        h('div', {}, h('small', { class: 'note' }, 'Intervenant'), singleChipGroup(INTERVENANTS, state.intervenant, (v) => { state.intervenant = v; }))),
      multiChipGroup(SETTING_EVENTS, state.setting, updateSuggestedFn),
      h('h3', {}, '2. A — Antécédent (juste avant)'),
      multiChipGroup(ANTECEDENTS, state.antecedents, updateSuggestedFn),
      h('h3', {}, '3. B — Comportement observable, Intensité & Durée'),
      manque,
      singleChipGroup(BEHAVIORS, state.behavior, choisirComportement),
      h('small', { class: 'note' }, 'Intensité (1 = léger à 4 = danger)'),
      singleChipGroup(INTENSITIES, state.intensity, (v) => { state.intensity = v; if (!manque.hidden) direManque(manqueDe(state)); }),
      h('div', { class: 'row' }, chronoBtn, chronoLabel, h('span', { class: 'note' }, 'ou durée (min) :'), durInput),
      h('h3', {}, '4. C — Conséquence (juste après) & Fonction SEAT'),
      multiChipGroup(CONSEQUENCES, state.consequences, updateSuggestedFn),
      fnLabel,
      fnButtonsBox,
      h('small', { class: 'note' }, 'Comportement de remplacement enseigné / utilisé :'),
      singleChipGroup(REPLACEMENTS, state.replacement, (v) => { state.replacement = v; }),
      noteInput,
      h('div', { class: 'row' }, saveBtn, formStatus));
  }

  fill(state);
  refreshAnalysis();

  return h('div', { class: 'screen' },
    h('div', { class: 'nav-btns' }, btn('← Retour aux Progrès', () => { stopChrono(); nav.back(); }, 'back-btn')),
    h('h2', {}, '📝 Suivi scientifique ABC (FBA)'),
    h('p', { class: 'note' }, 'Saisie rapide en 4 étapes selon le protocole ABA d’évaluation fonctionnelle (Antécédent · Comportement · Conséquence · Fonction SEAT).'),
    tsaraReflexBox(),
    formBox,
    analysisBox);
}
