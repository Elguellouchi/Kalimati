// Fichier : modules/dashboard.js
// Rôle : écran Progrès PEI (objectifs ABLLS-R), accès Réseau, Partage Équipe et Console Super-Admin.
// Version : v10.62 (Lot 17) — écran de synchro lu depuis cloud-cohort.js.
// Dépendances : aba.js, spaces.js, levels.js, ex-*.js, admin-files.js, cloud-cohort.js, voice-packs.js, error-log.js.
// API exportée : dashboardScreen.
// État partagé : state.* en lecture via l'objet app/nav.
// Journal : LOG_TYPES.JS_RUNTIME (zones safePart). Tests : tools/e2e/*.spec.mjs.
// 📊 Progrès PEI : tableau de bord ABLLS-R des objectifs + Partage Équipe & Console Super-Admin Bêta (protégé par le cadenas parent).
import { childGenderKnown, getChildGender, questionGenre, setChildGender } from './genre-enfant.js';
import * as db from '../db.js';
import { h, btn, dayKey, addDays, percent, svgNode } from './util.js';
import { iconLabel, uiIcon } from './ui-icons.js'; import { isReducedMotion } from './widgets.js';
import { visualStyleBox, textDisplayBox, aboutBox, speechCloudBox, onlineImagesBox } from './about.js';
import { friendsSettingsBox } from './friends.js';
import { cloudSyncAndCohortBox } from './cloud-cohort.js';
import { eyeTrackingAndPacksBox } from './eye-and-packs.js';
import { availableVoices, setPreferredVoice, speak } from '../speech.js';
import { profile, saveProfile, firstName } from './aba.js';
import { SECTIONS, GOALS, goalsOf, sortedGoals } from './goals.js';
import { formatNumber, formatTime, formatDate, localeFor } from './intl-format.js';
import { calculateUtteranceStats } from './utterance-stats.js';
import { reinforcerStats, accidentStats } from './progress.js';
import { evaluateAll, statusChip } from './spaces.js';
import { matrixTable } from './ex-social.js';
import { levelOf } from './levels.js';
import { abcSummaryCard, abcScreen } from './ex-abc.js';
import { orthoSummaryCard, orthoReportScreen } from './ortho-report.js';
import { getAtecHistory, atecSummaryCard, atecScreen } from './atec.js';
import { parentBetaSettingsBox } from './admin-files.js';
import { LANGS, isAmazighLang, isAmazighScript, AMAZIGH_SCRIPTS, DARIJA_SCRIPTS, isDarijaScript, getDarijaScript } from './languages.js';
import { getInstalledVoicePacks, downloadAmazighVoicePack, removeAmazighVoicePack, exportDouarVoicePack, importDouarVoicePack } from './voice-packs.js';
import { deliverBackup } from '../backup.js';
import { getStoragePersistedStatus, requestPersistentStorage } from './storage-persist.js';
import { networkModeBox } from './team-mode.js';
import { isStudyMode, studyModeBox } from './study-mode.js';
import { followupShareBox } from './followup.js';
import { getTimerShowNumbers, setTimerShowNumbers, TIMER_SETTING_KEY } from './timer.js';
import { LOG_TYPES, logDiagnostic, errorLogSettingsBox } from './error-log.js';
import { openAboutMeEditor } from './about-me.js';
import { goalReportsBox, lotRSettingsBox } from './goal-report.js';
import { lotLText } from './lot-l-i18n.js';
import { updateBox } from './app-update.js';
import { kidShortcutsSettingsBox } from './kid-requests.js'; // Lot L (L1.2) : les trois raccourcis de l'enfant
import { storageWarningBox } from './storage-warning.js';
import { childrenBox } from './children-box.js';
import { lexiqueScreen } from './lexique-view.js';
import { utteranceJournalScreen, utteranceJournalSummaryCard } from './utterance-journal.js';
import { measureSessionScreen, measureSessionSummaryCard } from './measure-session-view.js';
import { creditsBox } from './credits.js';
import { localEncryptionBox } from './local-encryption.js';
import { amazighVoicesParentScreen } from './amazigh-voices-screen.js';
import { orthoJourneyScreen } from './ortho-journey-screen.js';
import { syncScreen } from './sync-screen.js';
// Lot X (L X-08, L X-09) : onglet « Résumé 60 s » et régularité (jours avec activité).
import { briefProgressSection } from './brief-view.js';
import { activityDaysOf } from './brief-data.js';
import { briefT } from './brief-i18n.js';

function profileForm() {
  const fields = [['name', 'Prénom de l’enfant'], ['age', 'Âge (ex. 8 ans)'], ['father', 'Prénom du papa'], ['mother', 'Comment l’enfant appelle sa maman'], ['sister', 'Prénom de la sœur ou du frère'], ['psy', 'Prénom de la psychologue / thérapeute'], ['city', 'Ville']];
  const inputs = Object.fromEntries(fields.map(([key]) => [key, h('input', { value: profile[key] || '', maxlength: 30 })]));
  const saved = h('span', { class: 'note' });
  // v10.9 (lot A) : mode calme, aide avant l'erreur et nombre de choix dans les jeux.
  const calm = h('input', { type: 'checkbox' });
  calm.checked = Boolean(profile.calmMode);
  calm.onchange = () => saveProfile({ calmMode: calm.checked });
  // v10.86 (Lot P) : montée rapide des niveaux (oui par défaut quand le réglage est absent).
  const fastClimb = h('input', { type: 'checkbox' });
  fastClimb.checked = profile.fastClimb !== false;
  fastClimb.onchange = () => saveProfile({ fastClimb: fastClimb.checked });
  const options = (list, current) => list.map(([value, label]) => {
    const o = h('option', { value }, label);
    if (String(current) === String(value)) o.selected = true;
    return o;
  });
  const hintSel = h('select', {}, options([['3', '3 secondes'], ['5', '5 secondes (conseillé)'], ['8', '8 secondes'], ['0', 'Pas d’aide']], profile.hintDelaySec ?? 5));
  const choiceSel = h('select', {}, options([['auto', 'Automatique (selon le niveau et les 8 derniers essais)'], ['2', 'Toujours 2'], ['3', 'Toujours 3'], ['4', 'Toujours 4']], profile.fixedChoiceCount ?? 'auto'));
  const timerSel = h('select', {}, options([['silent', 'Silencieux : le disque se remplit doucement, sans chiffres'], ['numbers', 'Compte à rebours chiffré (option parentale)']], getTimerShowNumbers() ? 'numbers' : 'silent'));
  timerSel.onchange = async () => {
    const on = timerSel.value === 'numbers';
    setTimerShowNumbers(on);
    await db.setSetting(TIMER_SETTING_KEY, on);
  };
  // v10.40 (Lot 2.2) : fille ou garçon, pour accorder les mots (« Cansada » / « Cansado », « تعبانة » / « تعبان »).
  const genderSel = h('select', { 'aria-label': 'L’enfant est' }, options([...(childGenderKnown() ? [] : [['', 'À choisir']]), ['girl', 'Une fille'], ['boy', 'Un garçon']], childGenderKnown() ? getChildGender() : ''));
  genderSel.onchange = async () => { if (!genderSel.value) return; await setChildGender(genderSel.value); saved.textContent = 'Accords mis à jour ✅'; };
  const lotA = () => ({ calmMode: calm.checked, fastClimb: fastClimb.checked, hintDelaySec: Number(hintSel.value), fixedChoiceCount: choiceSel.value === 'auto' ? 'auto' : Number(choiceSel.value) });
  return h('details', { class: 'card-box' },
    h('summary', {}, '👧 Profil de l’enfant (reste dans ce téléphone)'),
    h('div', { class: 'stack' }, fields.map(([key, label]) => h('label', { class: 'field' }, label, inputs[key])),
      h('label', { class: 'field' }, '⚧ L’enfant est (pour accorder « fatigué / fatiguée » dans toutes les langues)', genderSel),
      h('label', { class: 'row' }, calm, ' 🌿 Mode calme (pas de petits sons, animations lentes ; la voix reste)'),
      h('label', { class: 'row' }, fastClimb, ' ⚡ Montée rapide (5 réussites sans aide d’affilée : +10 niveaux ; deux fois de suite : début de l’étape suivante)'),
      h('label', { class: 'field' }, '👆 Aide avant l’erreur dans les jeux (la bonne image grossit doucement)', hintSel),
      h('label', { class: 'field' }, '🎯 Nombre d’images à choisir dans les jeux', choiceSel),
      h('label', { class: 'field' }, '⏳ Sablier (jeux et routines)', timerSel),
      h('div', { class: 'row' }, btn('Enregistrer le profil', async () => {
        await saveProfile({ ...Object.fromEntries(fields.map(([key]) => [key, inputs[key].value.trim()])), ...lotA() });
        saved.textContent = 'Enregistré ✅';
      }, 'primary'), saved)));
}

const PHASE = new Map(GOALS.map((g) => [g.id, g.phase === 'next' ? 'prochains niveaux' : 'PEI']));
const csvCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;

async function exportCsv(lang = 'fr') {
  const trials = (await db.getAllTrials()).sort((a, b) => a.ts - b.ts);
  // Lot R (L R-01) : colonnes séparées pour la cible, la position, la latence, les erreurs, l'aide, la séance et le moteur.
  const header = ['date', 'heure', 'objectif', 'parcours', 'resultat', 'guidance', 'item', 'intervenant', 'lieu', 'renforcateur', 'cible', 'position', 'latence_ms', 'erreurs', 'aide_type', 'aide_delai_ms', 'seance', 'jour_difficile', 'moteur', 'details'];
  const rows = trials.map((t) => { const m = t.meta || {}; return [t.day, formatTime(t.ts, lang), t.goalId, PHASE.get(t.goalId) || '', t.result, t.prompt, t.item, t.intervenant, t.environment, t.reinforcer, m.target ?? '', m.pos ?? '', m.latencyMs ?? '', m.wrongTaps ?? '', m.helpType ?? '', m.helpDelayMs ?? '', m.session ?? '', m.hardDay ? 'oui' : '', m.engine ?? '', JSON.stringify(m)]; }).map((r) => r.map(csvCell).join(';'));
  const blob = new Blob([`\uFEFF${header.join(';')}\n${rows.join('\n')}`], { type: 'text/csv;charset=utf-8' });
  const link = h('a', { href: URL.createObjectURL(blob), download: `kalimati-essais-${dayKey()}.csv` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

// v7 (Aegon) : Graphique SVG d'évolution sur 7 jours (essais autonomes ✅ vs guidés 👉) + Sélecteur de voix naturelles
// La période exacte est dite sous la courbe (voir weeklyTrendChart), pas en haut de l'écran.
const PERIOD_NOTE = 'Période : essais du jour, courbe sur 7 jours, objectifs depuis le début du suivi.';

function weeklyTrendChart(all) {
  const today = dayKey();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const byDay = days.map((d) => {
    const list = all.filter((t) => t.day === d && (t.result === 'plus' || t.result === 'prompt' || t.result === 'minus'));
    const plus = list.filter((t) => t.result === 'plus').length;
    const prompt = list.filter((t) => t.result === 'prompt').length;
    const rate = list.length ? Math.round((100 * plus) / list.length) : 0;
    return { day: d, label: d.slice(8) + '/' + d.slice(5, 7), total: list.length, plus, prompt, rate };
  });
  const maxTotal = Math.max(5, ...byDay.map((x) => x.total));
  const hasData = byDay.some((x) => x.total > 0);
  const w = 520; const hgt = 170; const padL = 32; const padB = 28; const padT = 18;
  const chartH = hgt - padB - padT;
  const colW = (w - padL - 16) / 7;
  const bars = byDay.map((d, i) => {
    const x = padL + i * colW + 10;
    const bw = Math.max(18, colW - 20);
    const hPlus = Math.round((d.plus / maxTotal) * chartH);
    const hPrompt = Math.round((d.prompt / maxTotal) * chartH);
    const yPlus = padT + chartH - hPlus;
    const yPrompt = yPlus - hPrompt;
    const value = d.total ? `${d.total} essai${d.total > 1 ? 's' : ''} · ${d.rate} % d’autonomie` : 'aucun essai';
    return `<g>
      <title>${d.label} : ${value}</title>
      <rect x="${x}" y="${yPrompt}" width="${bw}" height="${hPrompt}" rx="4" fill="#FFB74D"/>
      <rect x="${x}" y="${yPlus}" width="${bw}" height="${hPlus}" rx="4" fill="#2E7D32"/>
      ${d.total ? `<text x="${x + bw / 2}" y="${Math.max(12, yPrompt - 4)}" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">${d.total} · ${d.rate}%</text>` : ''}
      <text x="${x + bw / 2}" y="${hgt - 8}" text-anchor="middle" font-size="12" fill="currentColor">${d.label}</text>
    </g>`;
  }).join('');
  const svg = h('div', { class: 'trend-chart' },
    svgNode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${hgt}" role="img" aria-label="Évolution sur 7 jours">
      <line x1="${padL}" y1="${padT + chartH}" x2="${w - 10}" y2="${padT + chartH}" stroke="currentColor" stroke-opacity=".2"/>
      ${bars}
    </svg>`));
  return h('section', { class: 'card-box trend-card' },
    h('h3', {}, '📈 Évolution sur 7 jours (essais & autonomie)'),
    hasData ? h('p', { class: 'chart-max' }, `Maximum : ${maxTotal} essai${maxTotal > 1 ? 's' : ''} sur un jour.`) : null,
    hasData
      ? svg
      : h('div', { class: 'chart-empty' }, h('span', { 'aria-hidden': 'true' }, '🌱'), h('p', {}, 'Aucun essai noté sur les 7 derniers jours.'), h('p', { class: 'note' }, 'Les barres apparaîtront dès le premier essai.')),
    h('p', { class: 'note' }, '🟩 Essais réussis sans aide (✅) · 🟧 Essais avec guidance (👉) · Le nombre au-dessus de la barre indique les essais du jour et le taux d’autonomie.'),
    h('p', { class: 'note chart-period' }, PERIOD_NOTE));
}

// Lot L (L6-a/L6-b) : « Cette semaine » — un chiffre, une comparaison neutre, une petite courbe.
// Le chiffre est le nombre de mots dits par l'enfant (source « enfant ») depuis lundi.
// La courbe montre 7 jours (lundi → dimanche), la semaine dernière en gris clair derrière.
function weekCard(logs, lang) {
  const entries = (logs || []).filter((e) => e && e.source === 'enfant' && e.day);
  const todayKey = dayKey();
  const day = new Date().getDay();
  const weekday = day === 0 ? 7 : day; // lundi = 1 … dimanche = 7
  const monday = addDays(todayKey, 1 - weekday);
  const daysSinceMonday = Array.from({ length: weekday }, (_, i) => addDays(monday, i));
  const lastWeekDays = daysSinceMonday.map((d) => addDays(d, -7));
  const countWords = (list) => {
    const set = new Set(list);
    return entries.filter((e) => set.has(e.day)).length;
  };
  const weekNumber = countWords(daysSinceMonday);
  const lastNumber = countWords(lastWeekDays);
  const diff = weekNumber - lastNumber;
  const plural = (n) => (n > 1 ? 's' : '');
  const compare = diff > 0
    ? `${formatNumber(diff, lang)} de plus que la semaine dernière`
    : diff < 0
      ? `${formatNumber(-diff, lang)} de moins que la semaine dernière`
      : 'Comme la semaine dernière';
  // Moins de 7 jours de suivi : on le dit, au lieu d'afficher une courbe presque vide.
  const lastSeven = Array.from({ length: 7 }, (_, i) => addDays(todayKey, i - 6));
  const spoken = new Set(entries.map((e) => e.day));
  const dataDays = lastSeven.filter((d) => spoken.has(d)).length;
  if (dataDays < 7) {
    return h('section', { class: 'card-box week-card' },
      h('h3', {}, '📅 Cette semaine'),
      h('div', { class: 'week-empty' },
        h('p', {}, 'La courbe apparaîtra après 7 jours d’utilisation.'),
        h('p', { class: 'note' }, `Déjà ${formatNumber(dataDays, lang)} jour${plural(dataDays)}.`)));
  }
  const perDay = (list) => list.map((d) => entries.filter((e) => e.day === d).length);
  const thisWeek = perDay(Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
  const previousWeek = perDay(Array.from({ length: 7 }, (_, i) => addDays(monday, i - 7)));
  const max = Math.max(1, ...thisWeek, ...previousWeek);
  const w = 280; const hgt = 64; const pad = 6;
  const point = (list, i) => {
    const x = pad + (i * (w - 2 * pad)) / 6;
    const y = hgt - pad - (list[i] / max) * (hgt - 2 * pad);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  };
  const greyLine = previousWeek.map((_, i) => point(previousWeek, i)).join(' ');
  const greenLine = thisWeek.map((_, i) => point(thisWeek, i)).join(' ');
  return h('section', { class: 'card-box week-card' },
    h('h3', {}, '📅 Cette semaine'),
    h('p', { class: 'week-line' },
      h('strong', { class: 'week-number' }, formatNumber(weekNumber, lang)),
      h('span', {}, ` mot${plural(weekNumber)} dit${plural(weekNumber)} cette semaine`)),
    h('p', { class: 'week-compare' }, compare),
    h('div', { class: 'week-chart' },
      svgNode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${hgt}" role="img" aria-label="Mots dits par l’enfant, ces 7 derniers jours">
        <polyline class="week-last" points="${greyLine}" fill="none" stroke="#C9C9C4" stroke-width="2" stroke-linejoin="round"/>
        <g class="week-spark"><polyline points="${greenLine}" fill="none" stroke="#1F6F5C" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></g>
      </svg>`),
      h('p', { class: 'note week-legend' }, '━ Cette semaine · ━ gris clair : la semaine dernière')));
}

// Lot L (L6-c/L6-d) : trois filtres d'objectifs (Tous, En cours, Atteints), « En cours » par défaut.
// Les nombres viennent du même calcul que les objectifs affichés : le total est toujours cohérent.
function goalFilters(results, lang) {
  const statusOf = (g) => results.get(g.id)?.status || 'todo';
  const done = GOALS.filter((g) => statusOf(g) === 'done').length;
  const ongoing = GOALS.filter((g) => statusOf(g) === 'progress').length;
  const other = GOALS.length - done - ongoing;
  const apply = (key) => {
    bar.dataset.goalFilter = key;
    [...bar.querySelectorAll('.goal-filter')].forEach((b) => {
      const on = b.dataset.filter === key;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    document.querySelectorAll('.dash-row').forEach((row) => {
      row.hidden = key !== 'all' && row.dataset.status !== key;
    });
  };
  const mk = (key, label, n) => h('button', {
    type: 'button',
    class: `goal-filter${key === 'progress' ? ' on' : ''}`,
    'data-filter': key,
    'data-count': String(n),
    'aria-pressed': key === 'progress' ? 'true' : 'false',
    onclick: () => apply(key),
  }, `${label} ${formatNumber(n, lang)}`);
  const bar = h('div', { class: 'goal-filters', role: 'group', 'aria-label': 'Filtrer les objectifs', 'data-other': String(other), 'data-goal-filter': 'progress' },
    mk('all', 'Tous', GOALS.length),
    mk('progress', 'En cours', ongoing),
    mk('done', 'Atteints', done),
    h('span', { class: 'note goal-filters-other' }, `${formatNumber(other, lang)} à commencer`));
  // Les lignes d'objectifs sont créées après cette barre : on applique « En cours » juste après.
  requestAnimationFrame(() => apply('progress'));
  return bar;
}

function voiceSettingsBox() {  const frVoices = availableVoices('fr');
  const arVoices = availableVoices('ar');
  const makeSelect = (lang, list) => {
    const sel = h('select', { onchange: (e) => { setPreferredVoice(lang, e.target.value); speak(lang === 'ar' ? 'سلام' : `Bonjour ${firstName()}`, { lang, enFrancais: lang === 'fr' }); } },
      h('option', { value: '' }, '🌟 Automatique (meilleure voix naturelle)'),
      ...list.map((v) => h('option', { value: v.name }, `${v.name} (${v.lang})`)));
    return sel;
  };
  return h('details', { class: 'card-box' },
    h('summary', {}, '🔊 Réglage des voix (Français & Darija / Arabe) ', helpSpeaker('Choisissez la voix du téléphone pour le français et pour la darija.')),
    h('div', { class: 'stack' },
      h('label', { class: 'field' }, 'Voix française du téléphone', makeSelect('fr', frVoices)),
      h('label', { class: 'field' }, 'Voix arabe / darija du téléphone', makeSelect('ar', arVoices)),
      h('p', { class: 'note' }, 'Astuce iPhone / iPad : dans Réglages ➔ Accessibilité ➔ Contenu énoncé ➔ Voix, téléchargez une voix « Améliorée » ou « Premium » (ex. Audrey / Thomas en Français, Majed / Laila en Arabe) pour une voix très humaine hors ligne.')));
}

// v10.7 : petit haut-parleur 🔊 dans un titre replié : il dit l'aide à voix haute (parents qui ne lisent pas).
function helpSpeaker(text) {
  return h('button', {
    type: 'button', class: 'audio-help-btn tiny', 'aria-label': 'Écouter l’aide',
    onclick: (e) => { e.preventDefault(); e.stopPropagation(); speak(text); },
  }, '🔊');
}

// v10.7 : écriture des mots amazighs (tifinagh + latin, latin seul, tifinagh seul).
function amazighScriptBox() {
  const select = h('select', {
    'aria-label': 'Écriture des mots amazighs',
    onchange: async (e) => {
      const mode = isAmazighScript(e.target.value) ? e.target.value : 'both';
      await db.setSetting('amazighScript', mode);
      document.dispatchEvent(new CustomEvent('kalimati-amazigh-script', { detail: mode }));
    },
  }, AMAZIGH_SCRIPTS.map((opt) => h('option', { value: opt.id }, opt.label)));
  db.getSetting('amazighScript').then((v) => { if (isAmazighScript(v)) select.value = v; }).catch(() => {});
  return h('details', { class: 'card-box' },
    h('summary', {}, 'ⵣ Écriture amazighe (tifinagh / latin) ', helpSpeaker('Choisissez comment écrire les mots amazighs : tifinagh et lettres latines, lettres latines seules, ou tifinagh seul.')),
    h('div', { class: 'stack' },
      h('p', { class: 'note' }, 'Pour les 4 variétés amazighes : tachelhit, tamazight, tarifit et tamazight IRCAM. Les mots sont à faire relire par un locuteur natif.'),
      select));
}

// v10.24 : écriture de la darija. Par défaut les lettres arabes — c'est ce que lit la voix arabe du
// téléphone, et ce que reconnaît un enfant marocain scolarisé. Les lettres latines (« Twalit »)
// restent choisissables pour les familles qui les utilisent à la maison.
function darijaScriptBox() {
  const select = h('select', {
    'aria-label': 'Écriture des mots en darija',
    onchange: async (e) => {
      const mode = isDarijaScript(e.target.value) ? e.target.value : 'arabe';
      await db.setSetting('darijaScript', mode);
      document.dispatchEvent(new CustomEvent('kalimati-darija-script', { detail: mode }));
    },
  }, DARIJA_SCRIPTS.map((opt) => h('option', { value: opt.id }, opt.label)));
  db.getSetting('darijaScript').then((v) => { if (isDarijaScript(v)) select.value = v; }).catch(() => {});
  return h('details', { class: 'card-box' },
    h('summary', {}, '✍️ Écriture darija (arabe / latin) ', helpSpeaker('Choisissez comment écrire les mots en darija : lettres arabes, ou lettres latines.')),
    h('div', { class: 'stack' },
      h('p', { class: 'note' }, 'Lettres arabes : ce que voit l’enfant est ce que dit la voix arabe. Les titres des jeux, de « Ma journée » et des domaines ABA suivent le même choix. Rien ne change aux mots enregistrés ni aux fiches du thérapeute.'),
      select));
}

// v10.7 : voix amazighes. Packs vocaux (une seule variété) et « Voix du Douar ».
// v10.7.1 : packs d'essai publiés (voix de synthèse Meta MMS, licence non commerciale) ; celui de la variété
// choisie arrive tout seul (voir autoInstallAmazighVoicePack). Un pack supprimé ici ne revient pas tout seul.
function amazighVoicePacksBox() {
  const amzLangs = LANGS.filter((l) => isAmazighLang(l.code));
  const body = h('div', { class: 'stack' });
  const status = h('p', { class: 'note', role: 'status' });
  const wrap = h('details', { class: 'card-box' },
    h('summary', {}, 'ⵣ Voix amazighes & « Voix du Douar » ', helpSpeaker('En amazigh, la carte dit votre voix si vous l’avez enregistrée, en mode parent. Sinon, elle dit une voix d’essai, faite par un robot. Vous pouvez aussi partager vos voix avec d’autres familles.')),
    body);
  let douarFile = null;

  async function render() {
    const installed = await getInstalledVoicePacks().catch(() => ({}));
    const usage = await db.storageEstimate().catch(() => null);
    const study = isStudyMode(); // Lot 8 (L8-04) : packs de voix grisés en mode étude
    const rows = amzLangs.map((l) => {
      const info = installed[l.code];
      const dl = h('button', { type: 'button', class: 'btn ghost tiny', disabled: study, title: study ? 'Désactivé en mode étude' : null }, info ? '🔄 Mettre à jour' : '📥 Télécharger');
      dl.onclick = async () => {
        dl.disabled = true;
        dl.textContent = '⏳…';
        try {
          const res = await downloadAmazighVoicePack(l.code, { onProgress: (done, total) => { dl.textContent = `⏳ ${done}/${total}`; } });
          status.textContent = `✅ Pack ${l.name} prêt sans internet (${res.count} voix).`;
          render();
        } catch (err) {
          status.textContent = `⚠️ ${err?.message || err}`;
          dl.disabled = false;
          dl.textContent = info ? '🔄 Mettre à jour' : '📥 Télécharger';
        }
      };
      const rm = info ? h('button', { type: 'button', class: 'btn ghost tiny', 'aria-label': `Supprimer le pack ${l.name}` }, '🗑️') : null;
      if (rm) {
        let confirmRm = false;
        rm.onclick = async () => {
          if (!confirmRm) { confirmRm = true; rm.textContent = 'Supprimer ?'; setTimeout(() => { confirmRm = false; rm.textContent = '🗑️'; }, 4000); return; }
          await removeAmazighVoicePack(l.code);
          status.textContent = `Pack ${l.name} supprimé. Vos voix enregistrées restent.`;
          render();
        };
      }
      // v10.7.1 : on dit clairement d'où viennent les voix (robot d'essai, accent, licence).
      const accent = info && l.code !== 'shi' && /mms-tts-shi/.test(String(info.model || '')) ? ', accent tachelhit' : '';
      const kind = info && info.trial ? ` (${info.source === 'douar' ? 'voix du Douar et ' : ''}voix d’essai, robot${accent})` : '';
      return h('div', { class: `amz-pack-card${info ? ' is-ready' : ''}` },
        h('div', { class: 'amz-pack-head' },
          h('div', { class: 'amz-pack-name' },
            h('strong', {}, `${l.flag} ${l.name}`),
            h('small', { class: 'lang-sub' }, info ? `${info.count} voix dans le téléphone${kind}` : `${l.sub} · non installé`)),
          h('span', { class: `amz-chip${info ? ' ok' : ''}` }, info ? '✓ prêtes' : 'à installer')),
        h('div', { class: 'row wrap' }, dl, rm));
    });

    const expLang = h('select', { 'aria-label': 'Variété à partager' }, amzLangs.map((l) => h('option', { value: l.code }, l.name)));
    const adultsOnly = h('input', { type: 'checkbox' });
    const share = h('button', { type: 'button', class: 'btn primary', hidden: true }, '📤 Envoyer le fichier');
    const prepare = h('button', { type: 'button', class: 'btn ghost' }, '📦 Préparer « Voix du Douar »');
    prepare.onclick = async () => {
      if (!adultsOnly.checked) { status.textContent = '⚠️ Cochez d’abord la case : voix d’adultes seulement.'; return; }
      prepare.disabled = true;
      try {
        const res = await exportDouarVoicePack(expLang.value);
        douarFile = res.file;
        share.hidden = false;
        status.textContent = `✅ Fichier prêt (${res.count} voix d’adultes, aucune donnée d’enfant). Touchez « Envoyer le fichier ».`;
      } catch (err) {
        status.textContent = `⚠️ ${err?.message || err}`;
      } finally {
        prepare.disabled = false;
      }
    };
    // Sur iPhone, l'envoi doit partir directement du toucher : le fichier est donc préparé avant.
    share.onclick = async () => {
      if (!douarFile) return;
      share.disabled = true;
      try {
        const result = await deliverBackup(douarFile);
        if (result !== 'cancelled') { douarFile = null; share.hidden = true; status.textContent = '✅ « Voix du Douar » envoyé.'; }
      } catch (err) {
        status.textContent = `⚠️ ${err?.message || err}`;
      } finally {
        share.disabled = false;
      }
    };

    const importInput = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    importInput.onchange = async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const res = await importDouarVoicePack(file);
        const name = (LANGS.find((l) => l.code === res.lang) || {}).name || res.lang;
        status.textContent = `✅ ${res.importedCount} voix ${name} ajoutées${res.skipped ? ` (${res.skipped} ignorées)` : ''}. Vos propres voix passent toujours avant.`;
        render();
      } catch (err) {
        status.textContent = `⚠️ ${err?.message || err}`;
      }
    };
    const importBtn = h('button', { type: 'button', class: 'btn ghost' }, '📥 Importer « Voix du Douar »');
    importBtn.onclick = () => importInput.click();

    body.replaceChildren(
      h('p', { class: 'note' }, 'Sur ce téléphone, sans réseau. Ces voix ne sont pas dans la sauvegarde.'),
      h('h4', {}, '📥 Packs de voix d’essai (une variété à la fois)'),
      ...rows,
      // E17 : les explications longues restent là, mais repliées sous les cartes.
      h('details', { class: 'amz-more' },
        h('summary', {}, 'À savoir sur ces voix'),
        h('p', { class: 'note' }, 'En amazigh, la carte dit la voix enregistrée en mode parent (éditeur de la carte). Sans voix, elle reste muette : en mode parent, elle porte la pastille « 🎙️ » suivie de la variété (par exemple 🎙️ SHI).'),
        h('p', { class: 'note' }, 'Voix faites par un robot, en attendant de vraies voix. Elles peuvent mal prononcer : un locuteur natif doit les écouter. Le pack de la langue choisie arrive tout seul. Votre voix enregistrée passe toujours avant.'),
        h('p', { class: 'note' }, 'Origine : synthèse vocale Meta MMS-TTS (facebook/mms-tts), licence CC BY-NC 4.0 : usage non commercial seulement.')),
      usage ? h('p', { class: 'note' }, `Mémoire utilisée par Kalimati : ${usage.usageMb} Mo.`) : null,
      h('h4', {}, '🤝 « Voix du Douar » : partager vos voix avec d’autres familles'),
      h('p', { class: 'note' }, 'Seules les voix d’adultes partent, jamais celle d’un enfant ni les cartes « Moi », « Sœur / Frère » ou « Thérapeute ».'),
      h('label', { class: 'check' }, adultsOnly, ' Ce sont des voix d’adultes seulement (aucune voix d’enfant).'),
      h('div', { class: 'row wrap' }, expLang, prepare, share),
      h('div', { class: 'row wrap' }, importBtn, importInput),
      status);
  }

  wrap.addEventListener('toggle', () => { if (wrap.open) render().catch(() => {}); });
  return wrap;
}

function kpiBlock(title, goals, results, today = null, lang = 'fr', period = '') {
  const done = goals.filter((g) => results.get(g.id).status === 'done').length;
  const started = goals.filter((g) => results.get(g.id).status === 'progress').length;
  const meanLevel = Math.round(goals.reduce((sum, g) => sum + levelOf(g.id).currentLevel, 0) / goals.length);
  return h('section', { class: 'card-box kpi-block' }, h('h3', {}, title),
    period ? h('p', { class: 'kpi-period' }, period) : null,
    h('div', { class: 'kpis' },
      h('div', { class: 'kpi' }, h('strong', {}, `${formatNumber(done, lang)}/${formatNumber(goals.length, lang)}`), h('span', {}, 'objectifs atteints')),
      // v10.75 (lot design E) : le nombre « en cours » garde son dénominateur, pour ne pas laisser croire à un total.
      h('div', { class: 'kpi' }, h('strong', {}, `${formatNumber(started, lang)}/${formatNumber(goals.length, lang)}`), h('span', {}, 'en cours')),
      today === null
        ? h('div', { class: 'kpi' }, h('strong', {}, formatNumber(meanLevel, lang)), h('span', {}, 'niveau moyen / 1000'))
        : h('div', { class: 'kpi' }, h('strong', {}, formatNumber(today, lang)), h('span', {}, 'essais aujourd’hui'))),
    h('div', { class: 'progress-bar big' }, h('span', { style: { width: `${percent(done, goals.length)}%` } })));
}

// v10.6 (F18) : bilan PEI & ATEC imprimable pour l'orthophoniste. Tout reste sur le téléphone (impression locale).
function printPeiReport(results, atecHistory, orthoLogs, abcLogs) {
  const peiGoals = GOALS.filter((g) => g.phase !== 'next');
  const worked = peiGoals.filter((g) => { const r = results.get(g.id); return r && (r.count > 0 || r.status !== 'todo'); });
  const doneCount = peiGoals.filter((g) => results.get(g.id)?.status === 'done').length;
  const progressCount = peiGoals.filter((g) => results.get(g.id)?.status === 'progress').length;
  const latestAtec = atecHistory.length ? atecHistory[atecHistory.length - 1] : null;
  document.querySelectorAll('.print-area.pei-print').forEach((n) => n.remove());
  const area = h('div', { class: 'print-area pei-print' },
    h('div', { class: 'print-sheet ortho-print' },
      h('h1', {}, `Bilan de suivi PEI & ATEC · ${firstName()} (${dayKey()})`),
      h('p', {}, `Objectifs PEI atteints : ${doneCount} / ${peiGoals.length} · En cours : ${progressCount} · Notes orthophonie : ${orthoLogs.length} · Journal ABC : ${abcLogs.length}`),
      latestAtec ? h('p', {}, `Dernier bilan ATEC (${latestAtec.day || ''}) : score total ${latestAtec.total ?? '?'} / 179.`) : null,
      h('h2', {}, 'Objectifs travaillés'),
      worked.length ? h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, 'Code'), h('th', {}, 'Objectif'), h('th', {}, 'Statut'), h('th', {}, 'Détail'))),
        h('tbody', {}, worked.map((g) => {
          const r = results.get(g.id);
          return h('tr', {}, h('td', {}, g.id), h('td', {}, g.title),
            h('td', {}, r.status === 'done' ? 'Atteint' : r.status === 'progress' ? `${r.pct} %` : 'À commencer'),
            h('td', {}, `${r.detail} (${r.count} essais, niv. ${levelOf(g.id).currentLevel})`));
        }))) : h('p', {}, 'Aucun essai noté pour le moment.'),
      h('p', { class: 'print-note' }, 'Rapport créé sur le téléphone avec Kalimati. Rien n’a été envoyé sur internet.')));
  document.body.append(area);
  const cleanup = () => { area.remove(); window.removeEventListener('afterprint', cleanup); };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => window.print(), 250);
}

// v10.3.1 : la page Progrès s'affiche toujours. Une partie en panne affiche un petit message au lieu de tout bloquer.
const safePart = (label, build) => {
  try { return build(); } catch (err) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'progress_part_failed', { module: `dashboard.js:${label}`, sev: 'warn' });
    return h('p', { class: 'note' }, `⚠️ ${label} : indisponible pour le moment (${String(err?.message || err).slice(0, 80)}).`);
  }
};
const safeAsync = async (promise, fallback, ms = 8000) => {
  let timer = 0;
  try {
    return await Promise.race([promise, new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('trop long')), ms); })]);
  } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'progress_async_failed', { module: 'dashboard.js:safeAsync', sev: 'warn' });
    return fallback;
  } finally {
    clearTimeout(timer);
  }
};

// Lot 1 (L1-02) : l'adulte voit d'un coup d'œil si les cartes sont à l'abri d'un effacement automatique du téléphone.
const isIosDevice = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent || '');

function storageProtectionBox() {
  const line = h('p', { role: 'status' });
  const help = h('p', { class: 'note' }, 'Ajoutez Kalimati à l’écran d’accueil pour protéger vos données.');
  const checkBtn = btn('Vérifier la protection du stockage', async () => {
    checkBtn.disabled = true;
    paint(await requestPersistentStorage());
    checkBtn.disabled = false;
  }, 'ghost tiny');
  const paint = (status) => {
    if (status === true) {
      line.replaceChildren(h('strong', {}, 'Stockage protégé : oui'));
      help.hidden = true;
      checkBtn.hidden = true;
    } else if (status === false || status === 'unsupported') {
      line.replaceChildren(h('strong', {}, 'Stockage protégé : non'));
      help.hidden = !isIosDevice();
      checkBtn.hidden = status === 'unsupported'; // Lot AL (A02-22) : un refus peut devenir un accord, le bouton reste
    } else {
      line.replaceChildren(h('strong', {}, 'Protection du stockage : pas encore vérifiée.'));
      help.hidden = true;
      checkBtn.hidden = false;
    }
  };
  checkBtn.hidden = true;
  getStoragePersistedStatus().then(paint).catch(() => paint(null));
  return h('section', { class: 'card-box' }, h('h3', {}, '🔒 Protection du stockage'), line, help, checkBtn);
}

// v10.75 (lot design E) : squelette stable pendant le calcul des objectifs.
// Lot I (X02) : même forme que la maquette — titre, 2×2 cases, fiche blanche, deux barres.
// Il évite un écran vide ou un spinner qui décale la page, et rappelle que rien n'est bloqué.
function progressSkeleton(lang = 'fr') {
  return h('div', { class: 'pg-skel sk-stack', 'aria-busy': 'true', 'aria-label': 'Chargement des progrès' },
    h('div', { class: 'pg-head' },
      h('div', { class: 'pg-head-text' },
        h('h2', {}, `Progrès de ${firstName(lang)}`),
        h('p', { class: 'pg-sub' }, 'Chargement des essais…'))),
    h('div', { class: 'sk-grid' }, ...Array.from({ length: 4 }, () => h('div', { class: 'sk-card sk-tile sk-pulse' }))),
    h('div', { class: 'sk-card sk-row sk-pulse' },
      h('span', { class: 'sk-line sk-line-short' }), h('span', { class: 'sk-line' }),
      h('span', { class: 'sk-line sk-line-half' }), h('span', { class: 'sk-line sk-line-half' })),
    h('div', { class: 'sk-bar sk-pulse' }),
    h('div', { class: 'sk-bar sk-pulse' }),
    h('p', { class: 'note pg-skel-note' }, 'Rien n’est bloqué : les onglets restent utilisables.'));
}

// Lot I (I7, écran P08) : en-tête « Progrès de <prénom> », onglets d'ancrage et indicateurs.
// Aucun calcul nouveau : les quatre nombres viennent des essais, des objectifs et du journal des mots
// déjà lus par l'écran. Aucune requête réseau.
function progressHead(lang) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(dayKey(), i - 6));
  const first = formatDate(days[0], lang, { day: 'numeric', month: 'short' });
  const last = formatDate(days[6], lang, { day: 'numeric', month: 'short' });
  const exportBtn = h('button', {
    type: 'button',
    class: 'pg-round',
    'aria-label': 'Exporter les essais en CSV',
    title: 'Exporter les essais en CSV',
    onclick: () => exportCsv(lang),
  }, svgNode(uiIcon('download', 18)));
  return h('div', { class: 'pg-head', id: 'pg-overview' },
    h('div', { class: 'pg-head-text' },
      h('h2', {}, `Progrès de ${firstName(lang)}`),
      h('p', { class: 'pg-sub' }, `7 derniers jours · ${first} – ${last}`)),
    exportBtn);
}

// Les onglets mènent aux blocs déjà présents : rien n'est masqué, donc aucun test ne perd son élément.
function progressTabs() {
  const targets = [['Résumé 60 s', 'pg-resume'], ['Vue d’ensemble', 'pg-overview'], ['Objectifs', 'pg-objectifs'], ['Mots dits', 'pg-mots-dits'], ['Lexique', 'lexique']];
  const bar = h('div', { class: 'pg-tabs', 'aria-label': 'Aller à une partie des progrès' });
  targets.forEach(([label, target], index) => {
    const tab = h('button', {
      type: 'button',
      class: `pg-tab${index === 0 ? ' on' : ''}`,
      'aria-pressed': index === 0 ? 'true' : 'false',
      onclick: () => {
        bar.querySelectorAll('.pg-tab').forEach((node) => { node.classList.remove('on'); node.setAttribute('aria-pressed', 'false'); });
        tab.classList.add('on');
        tab.setAttribute('aria-pressed', 'true');
        const node = document.getElementById(target);
        const reduce = isReducedMotion(); // A20-22
        node?.scrollIntoView?.({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
      },
    }, label);
    bar.append(tab);
  });
  return bar;
}

function pgKpi(label, value, sub, tone = '') {
  return h('div', { class: `pg-kpi${tone ? ` ${tone}` : ''}` },
    h('span', { class: 'pg-k-label' }, label),
    h('strong', { class: 'pg-k-value' }, value),
    sub ? h('span', { class: 'pg-k-sub' }, sub) : null);
}

export function dashboardScreen(nav) {
  const lang = nav?.state?.lang || 'fr';
  const body = h('div', { class: 'stack' }, progressSkeleton(lang));
  const self = () => dashboardScreen(nav);
  const locale = localeFor(lang);
  (async () => {
    const evaluated = await safeAsync(evaluateAll(), null);
    const all = evaluated?.all || [];
    const results = evaluated?.results || new Map();
    const today = all.filter((t) => t.day === dayKey() && t.result !== 'log').length;
    // Lot O (réponse Aziz) : repère « auto » discret pour distinguer les essais remplis par un
    // atelier des essais cotés par l'adulte. Aucun calcul nouveau : meta.auto est déjà écrit.
    const autoByGoal = new Map();
    for (const t of all) {
      if (t && t.meta && t.meta.auto === true && (t.result === 'plus' || t.result === 'prompt' || t.result === 'minus')) {
        autoByGoal.set(t.goalId, (autoByGoal.get(t.goalId) || 0) + 1);
      }
    }
    if (evaluated) {
      safeAsync(Promise.all(GOALS.filter((g) => results.get(g.id)).map((g) => db.putGoal({ ...g, status: results.get(g.id).status, pct: results.get(g.id).pct, updatedAt: Date.now() }))), null);
    }
    const [abcLogs, orthoLogs, atecHistory, utteranceLogs, lastBackupAt, scheduleLogs] = await Promise.all([
      safeAsync(db.getAllAbcLogs(), []),
      safeAsync(db.getAllOrthoLogs(), []),
      safeAsync(getAtecHistory(), []),
      safeAsync(db.getAllUtteranceLogs(), []),
      safeAsync(db.getSetting('lastBackupAt'), null),
      safeAsync(db.getAllScheduleLogs(), []),
    ]);
    // Lot X (L X-09) : même définition que le résumé et followup.js (activityDaysOf).
    const activityDays = activityDaysOf(all, orthoLogs, abcLogs, scheduleLogs);
    const activeWeek = Array.from({ length: 7 }, (_, i) => addDays(dayKey(), i - 6)).filter((d) => activityDays.has(d)).length;
    const briefLabel = (key, vars = {}) => briefT(key, lang, getDarijaScript(), vars);
    // Lot I (I7, écran P08) : quatre indicateurs, tous calculés avec les données déjà lues.
    const peiGoals = GOALS.filter((g) => g.phase !== 'next');
    const doneCount = peiGoals.filter((g) => results.get(g.id)?.status === 'done').length;
    const weekDays = Array.from({ length: 7 }, (_, i) => addDays(dayKey(), i - 6));
    const weekSet = new Set(weekDays);
    const weekTotal = all.filter((t) => weekSet.has(t.day) && (t.result === 'plus' || t.result === 'prompt' || t.result === 'minus')).length;
    let words = { occurrences: 0, distinct: 0 };
    try { words = calculateUtteranceStats(utteranceLogs, { period: '7', lang }).enfant; } catch {
      words = { occurrences: 0, distinct: 0 };
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'progress_kpi_words_failed', { module: 'dashboard.js:kpis', sev: 'warn' });
    }
    const backupDays = lastBackupAt ? Math.floor((Date.now() - lastBackupAt) / 86400000) : null;
    const overview = h('div', { class: 'pg-overview-block' },
      progressHead(lang),
      progressTabs(),
      safePart('Résumé 60 s', () => briefProgressSection({ lang, trials: all, abcLogs, orthoLogs, scheduleLogs, goalResults: results })),
      // Lot L (L6.1) : la carte « Cette semaine » passe en tout premier, avant les indicateurs.
      safePart('Cette semaine', () => weekCard(utteranceLogs, lang)),
      h('div', { class: 'pg-kpis' },
        pgKpi('Objectifs atteints', `${formatNumber(doneCount, lang)} / ${formatNumber(peiGoals.length, lang)}`, 'Trimestre en cours', 'good'),
        pgKpi('Essais notés', formatNumber(weekTotal, lang), `${formatNumber(Math.round(weekTotal / 7), lang)} par jour en moyenne`, ''),
        pgKpi(briefLabel('regularity'), `${formatNumber(activeWeek, lang)} / 7`, briefLabel('regularityLine', { n: formatNumber(activeWeek, lang) }), ''),
        pgKpi('Mots dits', formatNumber(words.occurrences, lang), `${formatNumber(words.distinct, lang)} mots différents`, ''),
        pgKpi('Sauvegarde',
          backupDays === null ? 'Jamais' : backupDays === 0 ? 'Aujourd’hui' : `${formatNumber(backupDays, lang)} j`,
          backupDays === null ? 'Sauvegarde à faire' : backupDays >= 14 ? 'À refaire bientôt' : 'Sauvegarde récente',
          backupDays === null || backupDays >= 14 ? 'due' : '')));
    const parts = [
      evaluated ? null : h('p', { class: 'note' }, '⚠️ Le calcul des objectifs n’a pas abouti. Les réglages restent disponibles ci-dessous.'),
      safePart('Profil', () => questionGenre(lang)), // Lot AL (A19-14) : tant que le parent n'a pas répondu
      evaluated && safePart('Filtres des objectifs', () => goalFilters(results, lang)),
      safePart('Courbe de la semaine', () => weeklyTrendChart(all)),
      safePart('Progrès par objectif', () => goalReportsBox(all)),
      evaluated && safePart('Objectifs PEI', () => h('div', { id: 'pg-objectifs', class: 'pg-anchor' }, kpiBlock('🎯 PEI 3 mois (objectifs prioritaires)', peiGoals, results, today, lang, 'Trimestre en cours · essais du jour'))),
      evaluated && safePart('Parcours ABLLS-R', () => kpiBlock('🚀 Parcours ABLLS-R complet (PEI + prochains niveaux)', GOALS, results, null, lang, 'Depuis le début du suivi · niveau actuel')),
      // v10.6 (F18) : impression locale du bilan pour l'orthophoniste.
      evaluated && h('div', { class: 'row' }, btn(iconLabel('printer', 'Imprimer le bilan PEI & ATEC (orthophoniste)'), () => printPeiReport(results, atecHistory, orthoLogs, abcLogs), 'ghost')),
      // v10.75 (lot design E) : une légende toujours visible, avec une icône et un mot (jamais la couleur seule).
      evaluated ? h('p', { class: 'status-legend' },
        h('span', {}, '✅ Atteint'), h('span', {}, '🔄 En cours'), h('span', {}, '○ À commencer')) : null,
      // Lot L (L4.3) : la fiche « Sur moi » se remplit ici, en mode parent. Elle reste locale.
      safePart('Fiche « Sur moi »', () => h('section', { class: 'card-box about-me-entry' },
        h('h3', {}, '📝 Fiche « Sur moi »'),
        h('p', { class: 'note' }, 'Remplie par l’adulte. L’enfant la montre quand il en a besoin. Elle part seulement dans une sauvegarde faite avec les photos et les voix.'),
        h('div', { class: 'row' }, btn(lotLText('aboutMe', lang), () => openAboutMeEditor(lang), 'ghost')))),
      // v10.6 (F14) : les 23 sections sont repliées ; on ouvre seulement celle qu'on veut.
      ...(evaluated ? SECTIONS.map((s) => safePart(`Section ${s.id}`, () => {
        const sectionGoals = goalsOf(s.id);
        const ordered = [
          ...sortedGoals(sectionGoals.filter((g) => g.phase !== 'next'), locale),
          ...sortedGoals(sectionGoals.filter((g) => g.phase === 'next'), locale),
        ];
        return h('details', { class: 'card-box dash-section' },
          h('summary', {}, `${s.emoji} ${s.id}. ${s.name}`),
          ordered.map((g, i, list) => {
            const r = results.get(g.id);
            if (!r) return null;
            const divider = g.phase === 'next' && (i === 0 || list[i - 1].phase !== 'next') ? h('p', { class: 'phase-title small' }, '🚀 Prochains niveaux') : null;
            return [divider, h('button', { type: 'button', class: 'dash-row', 'data-status': r.status, onclick: () => nav.openGoal(g.id, self) },
              h('strong', {}, g.id), h('span', { class: 'goal-title' }, g.title,
                h('small', {}, `${r.detail} · ${formatNumber(r.count, lang)} essai(s) · 🌟 niveau ${formatNumber(levelOf(g.id).currentLevel, lang)}`),
                autoByGoal.get(g.id)
                  ? h('small', { class: 'auto-mark', title: 'Essais remplis par un atelier, sans cotation de l’adulte' }, `auto ${formatNumber(autoByGoal.get(g.id), lang)}`)
                  : null),
              statusChip(r), h('div', { class: 'progress-bar' }, h('span', { style: { width: `${r.pct}%` } })))];
          }));
      })) : []),
      safePart('Lieu × intervenant', () => h('section', { class: 'card-box' }, h('h3', {}, '🌍 P.3 Lieu × intervenant (taux de réussite)'), matrixTable(all))),
      safePart('Accidents', () => {
        const accidents = accidentStats(all.filter((t) => t.goalId === 'X.3'));
        return h('section', { class: 'card-box' }, h('h3', {}, '🚽 X.3 Accidents'),
          h('p', {}, accidents.weeks ? `Semaine 1 : ${accidents.baseline.toFixed(1)}/jour · cette semaine : ${accidents.current.toFixed(1)}/jour · baisse ${Math.round(accidents.reduction)} %` : 'Pas encore de journal.'));
      }),
      safePart('Renforçateurs', () => {
        const reinforcers = reinforcerStats(all).filter((r) => r.trials);
        return h('section', { class: 'card-box' }, h('h3', {}, '🎁 A.2 Renforçateurs'),
          reinforcers.length ? reinforcers.map((r) => h('div', { class: `eff-row${r.effective ? ' ok' : ''}` }, h('span', {}, `${r.emoji} ${r.fr}`), h('span', {}, `${Math.round(r.rate * 100)} % · ${r.trials} essais`))) : h('p', { class: 'note' }, 'Choisissez un renforçateur en A.2 pendant les séances.'));
      }),
      h('div', { class: 'row' }, btn(iconLabel('download', 'Exporter les essais (CSV pour la psychologue)'), () => exportCsv(lang), 'ghost')),
      // v10.16 : fiche de suivi pseudonymisée pour le cabinet du thérapeute (sur toucher explicite).
      safePart('Partage thérapeute', () => followupShareBox()),
      safePart('Réglages parent', () => parentBetaSettingsBox({ onRefresh: () => nav.openScreen(self) })),
      // P11 : le lexique reste toujours affiché (les tests e2e le lisent sans ouvrir de section).
      safePart('Lexique', () => lexiqueScreen(nav, self)),
      safePart('Protection du stockage', () => storageProtectionBox()),
      safePart('Espace de stockage', () => storageWarningBox(nav)),
      safePart('Journal ABC', () => abcSummaryCard(abcLogs, () => nav.openScreen(() => abcScreen(nav), self))),
      safePart('Orthophonie', () => h('div', { class: 'stack' },
        orthoSummaryCard(orthoLogs, () => nav.openScreen(() => orthoReportScreen(nav), self)),
        // Maquette T06 : le parcours souffle → mots s'ouvre en chronologie.
        btn('Voir le parcours', () => nav.openScreen(() => orthoJourneyScreen(nav), self), 'ghost tiny'))),
      safePart('Bilan ATEC', () => atecSummaryCard(atecHistory, () => nav.openScreen(() => atecScreen(nav), self))),
      safePart('Voix', () => voiceSettingsBox()),
      safePart('Écriture darija', () => darijaScriptBox()),
      safePart('Écriture amazighe', () => amazighScriptBox()),
      safePart('Voix amazighes', () => h('div', { class: 'stack' },
        btn('Ouvrir la fiche voix amazighes', () => nav.openScreen(() => amazighVoicesParentScreen(nav, nav.state), self), 'ghost tiny'),
        amazighVoicePacksBox())),
      safePart('Mots dits', () => h('div', { id: 'pg-mots-dits', class: 'pg-anchor' }, utteranceJournalSummaryCard(() => {
        if (nav.state.parent === true) nav.openScreen(() => utteranceJournalScreen(nav), self);
      }))),
      safePart('Séances de mesure', () => measureSessionSummaryCard(() => {
        if (nav.state.parent === true) nav.openScreen(() => measureSessionScreen(nav), self);
      })),
      // v10.8 : journal d'erreurs (dans le téléphone, anonyme), à lire avant chaque amélioration.
      safePart('Journal d’erreurs', () => errorLogSettingsBox({ onDeliverFile: deliverBackup })),
      safePart('Réseau', () => networkModeBox(nav)),
      // Lot 8 (L8-01) : réglage parent « Mode étude ».
      safePart('Mode étude', () => studyModeBox()),
      safePart('Voix en ligne', () => speechCloudBox()),
      safePart('Images en ligne', () => onlineImagesBox()),
      safePart('Images', () => visualStyleBox()),
      safePart('Affichage', () => textDisplayBox()),
      // Lot 11 (L11-06, L11-07) : chiffrement local des photos et voix, clé renouvelable.
      safePart('Chiffrement local', () => localEncryptionBox()),
      // Lot 11 (L11-03) : crédits des voix (page statique, sans connexion).
      safePart('Crédits des voix', () => creditsBox()),
      safePart('Amis', () => friendsSettingsBox()),
      // v10.1 : mode regard (dwell), suivi de tête par caméra locale, packs de cartes ARASAAC.
      safePart('Mode Regard', () => eyeTrackingAndPacksBox({ onCardsAdded: () => document.dispatchEvent(new CustomEvent('kalimati-data-updated')) })),
      // v9.15 : synchro équipe chiffrée (Supabase) + suivi clinique. Rien ne part sans le bouton « Synchroniser ».
      safePart('Synchronisation', () => h('div', { class: 'stack' },
        // Maquette T08 : l'état et la file s'ouvrent en pleine page, sans requête.
        btn('Ouvrir l’écran Synchronisation', () => nav.openScreen(() => syncScreen(nav), self), 'ghost tiny'),
        cloudSyncAndCohortBox({ onMerged: () => document.dispatchEvent(new CustomEvent('kalimati-data-updated')) }))),
      safePart('Raccourcis enfant', () => kidShortcutsSettingsBox(nav)),
      safePart('Enfants', () => childrenBox()),
      safePart('Profil', () => profileForm()),
      safePart('Exercices (séance et changements)', () => lotRSettingsBox()),
      safePart('Mise à jour', () => updateBox()),
      safePart('À propos', () => aboutBox()),
    ];
    body.replaceChildren(overview, ...parts.filter(Boolean));
  })().catch((err) => {
    body.replaceChildren(h('p', { class: 'note' }, `⚠️ La page Progrès n’a pas pu s’afficher (${String(err?.message || err).slice(0, 80)}). Rouvrez Kalimati.`));
  });
  return h('div', { class: 'screen progress-screen' }, body);
}
