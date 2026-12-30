// ortho-report.js — Dossier orthophonique (espace adulte, cadenas ouvert).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, ui-icons.js, speech.js, aba.js, ex-abc.js (csvCell), ex-ortho.js, ortho-mots-arabe.js, ortho-path-data.js, carte-partagee.js, impression.js, deux-touchers.js, section-i18n.js, error-log.js.
// API exportée : latenceMesuree, cibleSansPrenom, sonsDuDossier, orthoSummaryCard, orthoReportScreen.
// État partagé : aucun.
// Journal erreurs : JS_RUNTIME (dossier, parcours ou voix illisibles, ouverture de l’écran Parcours).
// Tests : tools/test-lot-al-a21.mjs, tools/test-reponses-c.mjs, tools/test-reponses-o.mjs et les e2e généraux.
// v9.0 : Dossier orthophonique (espace adulte, cadenas ouvert). Lit « ortho_logs » et les voix de « recordings ».
// Tout est calculé et généré dans le téléphone : indicateurs, profil pragmatique, matrice des sons, écoute, CSV, bilan à imprimer.
import * as db from '../db.js';
import { h, btn, dayKey, addDays, percent } from './util.js';
import { iconLabel } from './ui-icons.js';
import { playBlob } from '../speech.js';
import { profile, INTERVENANTS, ENVIRONMENTS } from './aba.js';
import { nomsPrives } from './carte-partagee.js';
import { csvCell } from './ex-abc.js';
import { PHONEMES, FUNCTIONS, sonsTravailles } from './ex-ortho.js';
import { articulationMontree, nomDuSon, PLACES } from './ortho-mots-arabe.js'; // 11.07 (réponses 33 et 34)
import { deuxTouchers } from './deux-touchers.js';
import { getActiveLang } from './section-i18n.js';
import { PATH_SETTING_KEY, PATH_STEPS, WINS_TO_OPEN, cleanPath, isOpen } from './ortho-path-data.js';
import { imprimerFeuille } from './impression.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const WEEK = 7;
const MASTERED = 80;
const EMERGING = 50;
const MIN_TRIALS = 5;
const MAX_AUDIO = 12;
const LATENCY_MAX_MS = 12000; // au-delà, ex-ortho.js ne mesure plus
const PROTOCOLS = { dttc: 'Articulation (DTTC)', mlu: 'Construction de phrases', pragmatic: 'Pragmatique', phono: 'Sons et intonation', aac_mlu: 'Phrases dans Parler', path: 'Parcours souffle → mots' };
const RESULTS = { exact: '✅ Exact', approx: '〰️ Approximatif', prompt: '👉 Guidé', fail: '🌱 Non produit' };

const daysBack = (from, count) => new Set(Array.from({ length: count }, (_, i) => addDays(dayKey(), -(from + i))));
const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
const fmt = (value, digits = 1) => (value === null ? '—' : value.toFixed(digits));

const warn = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'modules/ortho-report.js', sev: 'warn' });

// Lot AL (A14-80) : sans micro, l'ancienne « latence » était le temps mis par l'adulte à noter. Le micro n'écoute que si la voix est
// enregistrée : une latence sans voix enregistrée n'est ni comptée ni exportée. L'essai gardé dans le téléphone ne change pas.
export const latenceMesuree = (log) => log.protocol === 'dttc' && Boolean(log.recordingId) && typeof log.latencyMs === 'number' && log.latencyMs <= LATENCY_MAX_MS;

// Indicateurs d'une période (liste de jours).
function indicators(logs, days) {
  const period = logs.filter((l) => days.has(l.day));
  const latencies = period.filter(latenceMesuree).map((l) => l.latencyMs / 1000);
  const mlus = period.filter((l) => typeof l.mlu === 'number' && l.mlu > 0 && (l.protocol === 'aac_mlu' || l.spontaneous)).map((l) => l.mlu);
  const social = period.filter((l) => ['pragmatic', 'aac_mlu', 'mlu'].includes(l.protocol));
  return {
    count: period.length,
    latency: mean(latencies),
    mlu: mean(mlus),
    spontaneity: social.length ? percent(social.filter((l) => l.spontaneous).length, social.length) : null,
    recordings: period.filter((l) => l.recordingId).length,
  };
}

function trend(now, before, lowerIsBetter = false) {
  if (now === null || before === null) return '';
  const diff = now - before;
  if (Math.abs(diff) < 0.05) return ' ➡️';
  const better = lowerIsBetter ? diff < 0 : diff > 0;
  return `${diff > 0 ? ' ↗️' : ' ↘️'}${better ? ' (mieux)' : ''}`;
}

function kpiRow(logs) {
  const week = indicators(logs, daysBack(0, WEEK));
  const previous = indicators(logs, daysBack(WEEK, WEEK));
  const kpi = (value, label) => h('div', { class: 'kpi' }, h('strong', {}, value), h('span', {}, label));
  return h('div', { class: 'kpis ortho-kpis' },
    kpi(`${fmt(week.latency)} s${trend(week.latency, previous.latency, true)}`, 'latence moyenne (7 j)'),
    kpi(`${fmt(week.mlu)}${trend(week.mlu, previous.mlu)}`, 'mots par phrase'),
    kpi(week.spontaneity === null ? '—' : `${week.spontaneity} %`, 'spontané'),
    kpi(String(logs.filter((l) => l.recordingId).length), 'voix enregistrées'));
}

// Aperçu dans Progrès.
export function orthoSummaryCard(logs, onOpen) {
  const today = logs.filter((l) => l.day === dayKey()).length;
  return h('section', { class: 'card-box ortho-summary' },
    h('div', { class: 'row between' }, h('h3', {}, '🗣️ Dossier orthophonique'), btn('Ouvrir le dossier', onOpen, 'primary')),
    kpiRow(logs),
    h('p', { class: 'note' }, `${today} essai(s) aujourd’hui · ${logs.length} au total. Articulation, phrases, situations sociales, sons.`));
}

function pragmaticProfile(logs) {
  const list = logs.filter((l) => l.protocol === 'pragmatic');
  if (!list.length) return h('p', { class: 'note' }, 'Pas encore d’essai dans l’atelier « Situations ».');
  return h('div', { class: 'fn-bars' }, FUNCTIONS.map((fn) => {
    const mine = list.filter((l) => l.fn === fn.id);
    const alone = percent(mine.filter((l) => l.spontaneous).length, mine.length);
    return h('div', { class: 'fn-row' }, h('span', { class: 'fn-name' }, `${fn.emoji} ${fn.label}`),
      h('div', { class: 'progress-bar' }, h('span', { style: { width: `${alone}%` } })),
      h('span', { class: 'fn-value' }, mine.length ? `${alone} % sans aide · ${mine.length} essai(s)` : 'à travailler'));
  }));
}

// 11.07 (réponses 33 et 34) : les sons que l'atelier propose dans la langue de l'enfant, et tous ceux qui ont déjà des essais, quelle que
// soit la langue d'alors. Un essai noté avant ne disparaît donc jamais du dossier.
export const sonsDuDossier = (logs, lang = getActiveLang()) => PHONEMES.filter((p) => sonsTravailles(lang).includes(p) || logs.some((l) => l.protocol === 'dttc' && l.phoneme === p));
// Avant la 11.07, trois mots de l'atelier en darija ne commençaient pas par le son noté. Leurs essais restent comptés : on le dit.
const ANCIENS_MOTS = { '/k/': 'Khobz', '/t/': 'Tomobil', '/s/': 'Safi' };
const avecAnciensMots = (logs) => logs.some((l) => l.protocol === 'dttc' && !l.position && ANCIENS_MOTS[l.phoneme] === l.target);
const NOTE_ANCIENS_MOTS = 'Avant la version 11.07, trois mots de l’atelier en darija (pain, voiture, fini) ne commençaient pas par le son noté. Ces essais restent comptés.';

function phonemeStats(logs) {
  return sonsDuDossier(logs).map((phoneme) => {
    const mine = logs.filter((l) => l.protocol === 'dttc' && l.phoneme === phoneme);
    const exact = percent(mine.filter((l) => l.result === 'exact').length, mine.length);
    const approx = percent(mine.filter((l) => l.result === 'approx').length, mine.length);
    // « Acquis » demande au moins MIN_TRIALS essais : un seul essai réussi ne suffit pas.
    const status = !mine.length ? 'none' : (exact >= MASTERED && mine.length >= MIN_TRIALS ? 'ok' : (exact + approx >= EMERGING ? 'mid' : 'low'));
    return { phoneme, n: mine.length, exact, approx, status };
  });
}
const STATUS_TEXT = { none: 'pas encore testé', ok: '✅ acquis', mid: '〰️ en cours', low: '🎯 à travailler' };

function phonemeMatrix(logs) {
  return h('div', { class: 'phoneme-grid' }, phonemeStats(logs).map((p) => h('div', { class: `phoneme-cell ${p.status}` },
    h('strong', {}, nomDuSon(p.phoneme, getActiveLang())), h('span', {}, p.n ? `${p.exact} % exact` : '—'), h('small', {}, p.n ? `${p.approx} % approx · ${p.n} essai(s)` : STATUS_TEXT.none),
    p.n ? h('small', { class: 'phoneme-status' }, STATUS_TEXT[p.status]) : null)));
}

// 11.07 (réponses 33 et 34) : un mot retiré de l'atelier, ou l'atelier caché, n'enferme pas les voix déjà gardées. Elles sont toutes ici, par
// douze, et chacune s'efface en deux touchers. L'essai noté reste.
function audioList(logs) {
  const recorded = logs.filter((l) => l.recordingId).sort((a, b) => b.ts - a.ts);
  if (!recorded.length) {
    return h('p', { class: 'note' }, articulationMontree(getActiveLang()) ? 'Aucune voix enregistrée. Cochez « Enregistrer sa voix » dans l’atelier Articulation.' : 'Aucune voix enregistrée.');
  }
  const ligne = (log) => {
    const play = btn(iconLabel('play', 'Écouter'), async () => {
      try {
        const rec = await db.getRecording(log.recordingId);
        if (!rec) { play.textContent = 'Introuvable'; return; }
        if (!rec.blob || await playBlob(rec.blob) === false) play.textContent = 'Voix illisible';
      } catch (error) {
        warn('ortho_report_voice_failed', error);
        play.textContent = 'Voix illisible';
      }
    }, 'ghost tiny');
    const garde = deuxTouchers();
    const nommer = (texte, nom) => { effacer.textContent = texte; effacer.setAttribute('aria-label', nom); };
    const poubelle = () => nommer('🗑️', 'Effacer cette voix');
    const effacer = btn('🗑️', async () => {
      if (!garde.confirme({ montrer: () => nommer('Confirmer 🗑 ?', 'Confirmer 🗑 ?'), cacher: poubelle })) return;
      try { await db.deleteRecording(log.recordingId); } catch (error) {
        warn('ortho_report_voice_not_deleted', error);
        play.textContent = 'Rien n’a été effacé. Réessayez.';
        return;
      }
      play.replaceWith(h('span', { class: 'note' }, 'Effacé.'));
      effacer.remove();
    }, 'ghost tiny');
    poubelle();
    return h('div', { class: 'audio-row' }, h('span', {}, `${log.day} · ${log.target} ${nomDuSon(log.phoneme || '', getActiveLang())}`), h('span', { class: 'note' }, RESULTS[log.result] || ''), play, effacer);
  };
  const liste = h('div', { class: 'audio-list' });
  const suite = btn('Voir les voix plus anciennes', () => {
    const vues = liste.children.length;
    liste.append(...recorded.slice(vues, vues + MAX_AUDIO).map(ligne));
    if (vues + MAX_AUDIO >= recorded.length) suite.remove();
  }, 'ghost');
  liste.append(...recorded.slice(0, MAX_AUDIO).map(ligne));
  return h('div', { class: 'stack' }, liste, recorded.length > MAX_AUDIO ? suite : null);
}

// ---------- Exports ----------
const nameOf = (list, id) => { const found = list.find((x) => x.id === id); return found ? found.label : (id || ''); };

// 11.07 (réponse 70) : l'atelier « Construction de phrases » écrit le prénom du profil dans ses phrases (« … mange la pomme »). Il ne sort pas
// dans le fichier. Les essais gardés dans le téléphone ne changent pas ; les phrases dites par l'enfant dans Parler non plus.
export function cibleSansPrenom(log, noms = nomsPrives(profile)) {
  if (log.protocol !== 'mlu') return log.target;
  return noms.reduce((texte, nom) => texte.replace(new RegExp(`(^|[^\\p{L}])${nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}])`, 'giu'), '$1…'), String(log.target ?? ''));
}

function exportCsv(logs) {
  const header = ['date', 'heure', 'atelier', 'cible', 'son', 'palier', 'resultat', 'latence_s', 'mots_par_phrase', 'fonction', 'spontane', 'voix_enregistree', 'intervenant', 'lieu', 'place_du_son'];
  const rows = [...logs].sort((a, b) => a.ts - b.ts).map((l) => [
    l.day, new Date(l.ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), PROTOCOLS[l.protocol] || l.protocol, cibleSansPrenom(l), l.phoneme, l.step,
    l.result, latenceMesuree(l) ? (l.latencyMs / 1000).toFixed(2).replace('.', ',') : '', l.mlu, l.fn, l.spontaneous ? 'oui' : 'non',
    l.recordingId ? 'oui' : 'non', nameOf(INTERVENANTS, l.intervenant), nameOf(ENVIRONMENTS, l.place), PLACES.find((p) => p.id === l.position)?.court || '',
  ].map(csvCell).join(';'));
  const blob = new Blob([`\ufeff${header.join(';')}\n${rows.join('\n')}`], { type: 'text/csv;charset=utf-8' });
  const link = h('a', { href: URL.createObjectURL(blob), download: `kalimati-ortho-${dayKey()}.csv` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 120000); // le parent peut répondre tard à « Télécharger ? » (A04-40)
}

// Lot AL (A21-14) : les étapes du parcours et leurs réussites, comme sur l'écran « Parcours ». Rien si le parcours n'a pas pu être lu.
function pathTable(path) {
  if (!path) return [];
  return [h('h2', {}, 'Parcours souffle → mots'),
    h('table', {}, h('tr', {}, h('th', {}, 'Étape'), h('th', {}, 'Réussites'), h('th', {}, 'État')),
      PATH_STEPS.map((step, i) => h('tr', {}, h('td', {}, step.title), h('td', {}, String(path.wins[step.id])),
        h('td', {}, path.wins[step.id] >= WINS_TO_OPEN ? 'terminée' : (isOpen(path, i) ? 'en cours' : 'à venir')))))];
}

function printReport(logs, path) {
  const week = indicators(logs, daysBack(0, WEEK));
  const month = indicators(logs, daysBack(0, 30));
  const line = (label, a, b) => h('tr', {}, h('th', {}, label), h('td', {}, a), h('td', {}, b));
  const counts = Object.entries(PROTOCOLS).map(([id, label]) => [label, logs.filter((l) => l.protocol === id).length]);
  const area = h('div', { class: 'print-area', 'data-arabe': 'ecole' }, h('div', { class: 'print-sheet ortho-print' },
    h('h1', {}, 'Bilan orthophonique'),
    h('p', {}, 'Prénom : ____________________'), // 11.07 (réponse 70) : à remplir à la main, jamais écrit par l'application
    h('p', {}, `Édité le ${new Date().toLocaleDateString('fr-FR')} avec Kalimati. Données notées par les adultes pendant les ateliers et relevées dans l’espace Parler.`),
    h('h2', {}, 'Indicateurs'),
    h('table', {}, h('tr', {}, h('th', {}, ''), h('th', {}, '7 derniers jours'), h('th', {}, '30 derniers jours')),
      line('Essais notés', String(week.count), String(month.count)),
      line('Latence moyenne de réponse', `${fmt(week.latency)} s`, `${fmt(month.latency)} s`),
      line('Longueur moyenne des phrases (mots)', fmt(week.mlu), fmt(month.mlu)),
      line('Productions spontanées', week.spontaneity === null ? '—' : `${week.spontaneity} %`, month.spontaneity === null ? '—' : `${month.spontaneity} %`)),
    ...(sonsDuDossier(logs).length ? [h('h2', {}, 'Sons travaillés (articulation)'),
    h('table', {}, h('tr', {}, h('th', {}, 'Son'), h('th', {}, 'Essais'), h('th', {}, 'Exact'), h('th', {}, 'Approximatif'), h('th', {}, 'État')),
      phonemeStats(logs).map((p) => h('tr', {}, h('td', {}, nomDuSon(p.phoneme, getActiveLang())), h('td', {}, String(p.n)), h('td', {}, p.n ? `${p.exact} %` : '—'), h('td', {}, p.n ? `${p.approx} %` : '—'), h('td', {}, STATUS_TEXT[p.status])))),
    avecAnciensMots(logs) ? h('p', {}, NOTE_ANCIENS_MOTS) : null] : []),
    h('h2', {}, 'Fonctions de communication'),
    h('table', {}, h('tr', {}, h('th', {}, 'Fonction'), h('th', {}, 'Essais'), h('th', {}, 'Sans aide')),
      FUNCTIONS.map((fn) => {
        const mine = logs.filter((l) => l.protocol === 'pragmatic' && l.fn === fn.id);
        return h('tr', {}, h('td', {}, fn.label), h('td', {}, String(mine.length)), h('td', {}, mine.length ? `${percent(mine.filter((l) => l.spontaneous).length, mine.length)} %` : '—'));
      })),
    ...pathTable(path),
    h('h2', {}, 'Volume par atelier'),
    h('table', {}, counts.map(([label, n]) => h('tr', {}, h('th', {}, label), h('td', {}, String(n))))),
    h('p', { class: 'print-note' }, 'Ce relevé aide le suivi. Il ne remplace pas le bilan d’un orthophoniste.')));
  // Lot AL (A08-61, A07-19) : dans l'application des stores, la feuille est partagée en fichier ; ailleurs elle s'imprime.
  return imprimerFeuille(area, { titre: 'Bilan orthophonique' });
}

const pathOrNull = () => db.getSetting(PATH_SETTING_KEY).then(cleanPath).catch((error) => { warn('ortho_report_path_failed', error); return null; });

// ---------- Écran ----------
export function orthoReportScreen(nav) {
  const body = h('div', { class: 'stack' }, h('p', { class: 'note' }, 'Calcul en cours…'));
  Promise.all([db.getAllOrthoLogs(), pathOrNull()]).then(([logs, path]) => {
    body.replaceChildren(
      kpiRow(logs),
      h('section', { class: 'card-box' }, h('h3', {}, '🤝 Profil pragmatique'), pragmaticProfile(logs)),
      ...(sonsDuDossier(logs).length ? [h('section', { class: 'card-box' }, h('h3', {}, '🔤 Matrice des sons'), phonemeMatrix(logs), avecAnciensMots(logs) ? h('p', { class: 'note' }, NOTE_ANCIENS_MOTS) : null)] : []),
      h('section', { class: 'card-box' }, h('h3', {}, '🎧 Dernières voix enregistrées'), audioList(logs)),
      h('div', { class: 'row wrap' }, btn(iconLabel('download', 'Exporter en CSV'), () => exportCsv(logs), 'ghost'),
        btn(iconLabel('printer', 'Générer Bilan Orthophonique (PDF / Impression)'), () => { void printReport(logs, path); }, 'primary')),
      h('p', { class: 'note' }, 'Le CSV et le bilan sont créés dans le téléphone. Ils contiennent des données de santé : partagez-les seulement avec les soignants.'));
  }).catch((error) => {
    warn('ortho_report_failed', error);
    body.replaceChildren(h('p', { class: 'note' }, 'Le dossier ne peut pas être lu pour le moment.'));
  });
  // Maquette T06 : le parcours des étapes a son propre écran, ouvert depuis le dossier.
  // Lot AL (A21-13) : openScreen oublie les écrans d'avant. On remet donc « Progrès » dessous, sinon le deuxième « Retour » plantait.
  const progress = () => import('./dashboard.js').then(({ dashboardScreen }) => dashboardScreen(nav));
  const backHere = () => nav.openScreen(() => orthoReportScreen(nav), progress);
  const journeyBtn = btn(iconLabel('sparkle', 'Voir le parcours des étapes'), () => import('./ortho-journey-screen.js')
    .then(({ orthoJourneyScreen }) => nav.openScreen(() => orthoJourneyScreen({ back: backHere }), progress))
    .catch(() => {
      // Le module n'a pas pu être chargé : on le note sans donnée personnelle.
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'journey_screen_open_failed', { module: 'ortho-report.js:orthoReportScreen', sev: 'error' });
    }), 'ghost');
  return h('div', { class: 'screen' },
    h('div', { class: 'screen-head' }, btn('← Retour aux Progrès', () => nav.back(), 'back-btn'), h('div', {}, h('h2', {}, '🗣️ Dossier orthophonique'))),
    h('div', { class: 'row wrap' }, journeyBtn),
    body);
}
