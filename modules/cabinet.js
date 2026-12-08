// cabinet.js — Espace thérapeute (psychologue / orthophoniste).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Lot Pro : le cabinet reste 100 % hors ligne ; l'Espace Pro Cloud n'agit que sur toucher explicite.
// Dépendances : db.js, util.js, goals.js, followup-schema.js, followup.js, pro-auth.js, pro-cabinet.js, admin-dashboard.js.
// API exportée : cabinetScreen.
// État partagé : aucun.
// Journal erreurs : aucun (les modules pro journalisent leurs propres refus).
// Tests : tools/test-cabinet.mjs, tools/test-pro-backend.mjs.
// v10.16 : Espace thérapeute (psychologue / orthophoniste). Un cabinet local, plusieurs patients.
// Chaque patient arrive avec une fiche de suivi pseudonymisée (aucun prénom, photo ni voix).
// Le tableau de bord est collectif (météo, autonomie, chaleur des sections) et individuel (objectifs, AVS, langage).
// Tout reste dans cet appareil : aucun appel réseau, aucune donnée d'enfant dans le code.
import * as db from '../db.js';
import { h, btn, dayKey, svgNode } from './util.js';
import { GOALS, SECTIONS } from './goals.js';
import {
  summaryOf, weatherOf, sectionAverages, collectiveKpis, avsRows, sparklinePaths, seriesOf, shortDay, promptTotal, newFollowupCode, parseFollowupText,
} from './followup-schema.js';
import { readFollowupFile } from './followup.js';
import { loadProSession } from './pro-auth.js';
import { proCloudBox, proRightsBox } from './pro-cabinet.js';
import { adminDashboardScreen } from './admin-dashboard.js';
import { appIcon } from './ui-icons.js';
import { apercuTab, monthOf } from './cabinet-patient.js';

// Lot J : deux traits Lucide absents du jeu généré (plus et loupe), écrits ici pour ne pas
// toucher au fichier fabriqué par scripts/build_assets.py.
const ICON_PLUS = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>';
const ICON_SEARCH = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>';

const AVATARS = ['🦊', '🐨', '🦉', '🐬', '🦋', '🐢', '🐝', '🦄', '🐙', '🐳', '🦜', '🐼', '🦁', '🐰', '🐸', '🦕'];
const TONES = ['#E4F3EE', '#FFF1D8', '#EAE8FA', '#FBE7E1', '#E2EFF9', '#EDF5DE', '#F7E7F0', '#E8F1E1'];
const ROLE_NAMES = {
  psy: 'Psychologue / thérapeute',
  parents: 'Famille',
  teacher: 'École / AVS',
  avs: 'Auxiliaire de vie (AVS)',
};
const ENV_NAMES = { clinic: '🧩 Cabinet', home: '🏠 Maison', school: '🏫 École' };
const MAX_SNAPSHOTS = 12;

const hashText = (text) => [...String(text || '')].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 9973, 7);
const avatarFor = (code) => AVATARS[hashText(code) % AVATARS.length];
const toneFor = (code) => TONES[hashText(code) % TONES.length];
const latestOf = (record) => (record?.snapshots?.length ? record.snapshots[record.snapshots.length - 1] : null);
const previousOf = (record) => (record?.snapshots?.length > 1 ? record.snapshots[record.snapshots.length - 2] : null);
const roleName = (id) => ROLE_NAMES[id] || id;
const envName = (id) => ENV_NAMES[id] || id;
const cleanLabel = (value) => String(value || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);

function mergeCard(record, card) {
  const kept = record.snapshots.filter((snap) => snap.day !== card.day);
  const snapshots = [...kept, card].sort((a, b) => a.day.localeCompare(b.day)).slice(-MAX_SNAPSHOTS);
  return { ...record, snapshots, updatedDay: [record.updatedDay, card.day].filter(Boolean).sort().pop() || card.day };
}

function sparkline(values, { width = 150, height = 42 } = {}) {
  const paths = sparklinePaths(values, width, height);
  if (!paths.dots.length) return h('div', { class: 'cab-spark empty' }, h('span', {}, '—'));
  const lines = paths.segments.map((segment) => `<path d="${segment}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  const dot = paths.last ? `<circle cx="${paths.last.x.toFixed(1)}" cy="${paths.last.y.toFixed(1)}" r="3.6" fill="currentColor"/>` : '';
  return h('div', { class: 'cab-spark' }, h('div', {}, svgNode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Courbe d’autonomie">${lines}${dot}</svg>`)));
}

function ring(value) {
  const pct = value === null || value === undefined ? 0 : Math.max(0, Math.min(100, value));
  return h('div', {
    class: 'cab-ring',
    style: { background: `conic-gradient(var(--brand) ${pct * 3.6}deg, var(--soft) 0deg)` },
    role: 'img',
    'aria-label': value === null || value === undefined ? 'Autonomie inconnue' : `Autonomie ${value} pour cent`,
  }, h('div', { class: 'cab-ring-in' }, h('strong', {}, value === null || value === undefined ? '—' : `${value}%`), h('small', {}, 'autonomie')));
}

function kpi(emoji, value, label) {
  return h('div', { class: 'cab-kpi' }, h('span', { class: 'cab-kpi-emoji', 'aria-hidden': 'true' }, emoji), h('strong', {}, String(value)), h('small', {}, label));
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// v10.75 (lot design E) : le cabinet garde une structure stable pendant la lecture locale des fiches.
function cabinetSkeleton() {
  return h('div', { class: 'sk-stack', 'aria-busy': 'true', 'aria-label': 'Chargement du cabinet' },
    h('div', { class: 'sk-kpis' }, ...Array.from({ length: 4 }, () => h('div', { class: 'sk-card sk-pulse' },
      h('span', { class: 'sk-line sk-line-short' }), h('span', { class: 'sk-line' })))),
    h('div', { class: 'sk-card sk-pulse sk-card-tall' },
      h('span', { class: 'sk-line sk-line-short' }), h('span', { class: 'sk-line' }), h('span', { class: 'sk-line sk-line-half' })));
}

export function cabinetScreen({ parent = false, onClose = null } = {}) {
  const root = h('div', { class: 'screen cabinet' });
  if (!parent) {
    root.append(h('div', { class: 'screen locked' },
      h('p', { class: 'ask' }, '🔒 L’espace thérapeute est réservé aux adultes.'),
      h('p', { class: 'note' }, 'Restez appuyé 3 secondes sur le cadenas en haut à droite, puis rouvrez l’espace thérapeute depuis l’accueil.')));
    return root;
  }

  let patients = [];
  let view = { name: 'hub' };
  let loaded = false;
  let loadError = '';
  let newFormOpen = false;
  let showAllGoals = false;
  let sharedStatus = '';
  // v10.75 (lot design E) : recherche et tri restent locaux, sur les dossiers déjà chargés.
  // Lot J (maquettes T01/T02) : un filtre « Tous / À revoir / À jour », calculé en mémoire.
  let hubQuery = '';
  let hubSort = 'recent';
  let hubFilter = 'all';
  // Maquette T03 : quatre onglets dans la fiche, un seul affiché à la fois.
  let patientTab = 'apercu';
  let patientSettings = false;
  // Lot Pro : état local de l'Espace Pro Cloud. Aucune requête au chargement de l'écran.
  const pro = { session: null, email: '', children: [], message: '', busy: false, loadedOnce: false };
  // Contexte transmis aux vues pro (pro-cabinet.js) : elles ne connaissent pas ce module.
  const proUi = () => ({
    pro, draw, reload, copyText, shortDay,
    notify: (message) => { sharedStatus = message; draw(); },
    openAdmin: () => {
      root.replaceChildren(adminDashboardScreen({ onBack: () => { view = { name: 'hub' }; draw(); } }));
    },
  });

  const go = (next) => {
    view = next;
    showAllGoals = false;
    patientTab = 'apercu';
    patientSettings = false;
    draw();
    root.scrollTop = 0;
  };

  // Session pro relue localement (IndexedDB) : aucun réseau au chargement du cabinet.
  loadProSession().then((session) => {
    if (!session?.accessToken) return;
    pro.session = session;
    pro.email = session.email || '';
    if (loaded && view.name === 'hub') draw();
  }).catch(() => {});

  async function reload() {
    patients = (await db.getAllFollowups()).sort((a, b) => a.label.localeCompare(b.label));
    loaded = true;
    draw();
  }

  function recordOf(code) {
    return patients.find((record) => record.code === code) || null;
  }

  function draw() {
    if (!loaded) {
      root.replaceChildren(loadError ? h('p', { class: 'note' }, loadError) : cabinetSkeleton());
      return;
    }
    if (view.name === 'patient') {
      const record = recordOf(view.code);
      if (!record) { view = { name: 'hub' }; draw(); return; }
      root.replaceChildren(...patientView(record));
      return;
    }
    if (view.name === 'avs') { root.replaceChildren(...avsView()); return; }
    if (view.name === 'import') { root.replaceChildren(...importView()); return; }
    root.replaceChildren(...hubView());
  }

  // ---------- Accueil du cabinet ----------
  // Maquettes T01/T02 : un en-tête simple, une recherche, trois pastilles de filtre,
  // puis des dossiers lisibles d'un coup d'œil. Tout se calcule dans le téléphone.
  const isToReview = (weather) => ['new', 'wait', 'watch'].includes(weather.id);
  const hubHead = (title, sub, actions = null) => h('div', { class: 'pro-head' },
    h('div', { class: 'pro-titles' }, h('h2', {}, title), h('p', { class: 'pro-sub' }, sub)),
    actions ? h('div', { class: 'pro-head-actions' }, actions) : null);

  function hubView() {
    const closeBtn = onClose
      ? h('button', { type: 'button', class: 'pro-round', 'aria-label': 'Fermer l’espace clinique', onclick: () => onClose() }, appIcon('x', 18))
      : null;
    if (!patients.length) return [
      hubHead('Espace clinique', 'Sur ce téléphone · pseudonymisé', closeBtn),
      newFormOpen ? newPatientForm() : null,
      h('section', { class: 'pro-card pro-card--center cab-empty' },
        h('div', { class: 'cab-empty-emoji', 'aria-hidden': 'true' }, '🗂️'),
        h('h3', {}, 'Aucun dossier pour l’instant'),
        h('p', { class: 'note' }, 'Créez un dossier pseudonymisé pour suivre les objectifs et les séances. Aucun nom complet n’est demandé.')),
      h('button', { type: 'button', class: 'pro-btn pro-btn--primary', onclick: () => { newFormOpen = true; draw(); } }, '+ Créer un dossier KALI-…'),
      h('button', { type: 'button', class: 'pro-btn pro-btn--ghost', onclick: () => go({ name: 'import' }) }, 'Importer une fiche Kalimati'),
      h('div', { class: 'pro-banner pro-banner--info' }, appIcon('shield', 16), h('span', {}, 'Les dossiers restent dans ce téléphone. Rien ne part sans votre accord explicite.')),
      h('div', { class: 'pro-banner pro-banner--soft' }, h('span', {}, 'Vous êtes orthophoniste ? Le mode équipe s’active dans Réseau, jamais par défaut.')),
    ];

    const decorated = () => patients.map((record) => {
      const latest = latestOf(record);
      const previous = previousOf(record);
      const summary = summaryOf(latest);
      return { record, latest, summary, weather: weatherOf(summary, previous?.autonomy ?? null) };
    });
    const allRows = decorated();
    const reviewCount = allRows.filter((row) => isToReview(row.weather)).length;
    const okCount = allRows.length - reviewCount;
    const goalTitles = new Map(GOALS.map((goal) => [goal.id, String(goal.title).toLowerCase()]));
    // v10.75 (lot design E) : recherche et tri sur les dossiers déjà en mémoire, sans nouvelle requête.
    const hubRows = () => {
      const query = hubQuery.trim().toLowerCase();
      const filtered = allRows.filter((row) => {
        if (hubFilter === 'review' && !isToReview(row.weather)) return false;
        if (hubFilter === 'ok' && isToReview(row.weather)) return false;
        if (!query) return true;
        if (row.record.code.toLowerCase().includes(query) || row.record.label.toLowerCase().includes(query)) return true;
        const goals = row.latest?.goals || [];
        return goals.some((goal) => (goalTitles.get(goal.id) || '').includes(query));
      });
      return filtered.sort((a, b) => {
        if (hubSort === 'code') return a.record.code.localeCompare(b.record.code);
        if (hubSort === 'name') return a.record.label.localeCompare(b.record.label);
        if (hubSort === 'review') {
          return (b.summary.daysSince ?? 9999) - (a.summary.daysSince ?? 9999)
            || a.record.code.localeCompare(b.record.code);
        }
        return (b.latest?.day || '').localeCompare(a.latest?.day || '')
          || a.record.label.localeCompare(b.record.label);
      });
    };
    const listBox = h('div', { class: 'cab-grid' });
    const countNote = h('p', { class: 'note cab-search-count' });
    const chips = h('div', { class: 'cab-filters' });
    const paintChips = () => {
      const chip = (id, label) => h('button', {
        type: 'button',
        class: `pro-chip ${hubFilter === id ? 'pro-chip--info' : 'pro-chip--ghost'}`,
        'aria-pressed': String(hubFilter === id),
        onclick: () => { hubFilter = id; paintChips(); paintList(); },
      }, label);
      chips.replaceChildren(
        chip('all', 'Tous'),
        chip('review', `⏱ À revoir · ${reviewCount}`),
        chip('ok', `✓ À jour · ${okCount}`));
    };
    const paintList = () => {
      const rows = hubRows();
      countNote.textContent = `${rows.length} dossier${rows.length > 1 ? 's' : ''} affiché${rows.length > 1 ? 's' : ''} sur ${patients.length}.`;
      listBox.replaceChildren(...(rows.length
        ? rows.map((row) => patientCard(row))
        : [h('p', { class: 'note cab-search-empty' }, 'Aucun dossier ne correspond à cette recherche.')]));
    };
    const search = h('input', { type: 'search', class: 'cab-search', autocomplete: 'off', spellcheck: 'false',
      placeholder: 'Chercher un code, un objectif…', 'aria-label': 'Chercher un dossier du cabinet' });
    let searchTimer = 0;
    search.oninput = () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { hubQuery = search.value; paintList(); }, 120);
    };
    // Lot J bis : le tri local revient à côté des pastilles Tous / À revoir / À jour.
    const sort = h('select', { 'aria-label': 'Trier les dossiers' },
      h('option', { value: 'recent' }, 'Dernière fiche'), h('option', { value: 'review' }, 'À revoir d’abord'), h('option', { value: 'code' }, 'Code du dossier'), h('option', { value: 'name' }, 'Surnom local'));
    sort.value = hubSort; sort.onchange = () => { hubSort = sort.value; paintList(); };
    paintChips(); paintList();
    return [
      hubHead('Cabinet', `${patients.length} dossier${patients.length > 1 ? 's' : ''} · ${reviewCount} à revoir`,
        closeBtn ? [h('button', { type: 'button', class: 'pro-round', 'aria-label': 'Créer un dossier', onclick: () => { newFormOpen = !newFormOpen; draw(); } }, svgNode(ICON_PLUS)), closeBtn] : null),
      newFormOpen ? newPatientForm() : null,
      h('div', { class: 'pro-search cab-search-box' }, svgNode(ICON_SEARCH), search),
      h('div', { class: 'cab-tools-row cab-filters-row' }, chips, h('label', { class: 'cab-sort' }, h('span', {}, 'Trier'), sort)),
      listBox,
      countNote,
      sharedStatus ? h('p', { class: 'note', role: 'status' }, sharedStatus) : null,
      h('p', { class: 'note cab-privacy-note' }, 'Le code KALI-XXXX est créé ici et ne contient aucun nom. Vous seul savez à qui il correspond.'),
      h('details', { class: 'card-box cab-heat-box' },
        h('summary', {}, '🌡️ Chaleur des sections (moyenne du cabinet)'),
        h('p', { class: 'note' }, 'Chaque ligne regroupe les objectifs ABLLS-R de la section. Les fiches les plus récentes de chaque enfant sont utilisées.'),
        heatmap(patients)),
      // Lot Pro : file active + langage collectif + Espace Pro Cloud (réseau seulement sur toucher).
      activeQueueBox(),
      languageCabinetBox(),
      proCloudBox(proUi()),
      h('p', { class: 'note cab-privacy-note' }, '🔒 Aucun envoi sur internet. Les fiches restent dans cet appareil ; le prénom ou le surnom que vous notez ici n’est jamais transmis.'),
    ];
  }

  function patientCard(row) {
    const { record, latest, summary, weather } = row;
    const review = isToReview(weather);
    const age = latest?.ageBand ? ` · ${latest.ageBand}` : '';
    const when = summary.daysSince === null ? 'Aucune fiche'
      : summary.daysSince <= 0 ? 'aujourd’hui'
        : summary.daysSince === 1 ? 'hier' : `il y a ${summary.daysSince} j`;
    return h('button', { type: 'button', class: 'cab-patient pro-row', onclick: () => go({ name: 'patient', code: record.code }) },
      h('span', { class: 'pro-lead cab-avatar', style: { background: toneFor(record.code) }, 'aria-hidden': 'true' }, record.code.replace(/^KALI-/, '')),
      h('div', { class: 'pro-row-main' },
        h('b', {}, `${record.code}${age}`),
        h('small', {}, `${when} · ${summary.goalsWorked} objectif${summary.goalsWorked > 1 ? 's' : ''}`)),
      h('span', { class: `pro-row-side cab-weather ${review ? 'pro-chip pro-chip--progress' : 'pro-chip pro-chip--done'}` },
        review ? '⏱ À revoir' : '✓ À jour'));
  }

  function newPatientForm() {
    const input = h('input', { maxlength: 40, placeholder: 'Surnom local (facultatif)', 'aria-label': 'Surnom local du patient' });
    const note = h('p', { class: 'note' });
    const create = async () => {
      createBtn.disabled = true;
      try {
        let code = newFollowupCode();
        while (patients.some((record) => record.code === code)) code = newFollowupCode();
        const today = dayKey();
        const record = {
          code,
          label: cleanLabel(input.value) || `Patient ${patients.length + 1}`,
          emoji: avatarFor(code),
          createdDay: today,
          updatedDay: null,
          snapshots: [],
        };
        await db.putFollowup(record);
        newFormOpen = false;
        sharedStatus = `✅ Patient créé. Donnez le code ${code} à la famille : Progrès › Partage avec le thérapeute.`;
        await reload();
        go({ name: 'patient', code });
      } catch (err) {
        note.textContent = `⚠️ ${err?.message || err}`;
      } finally {
        createBtn.disabled = false;
      }
    };
    const createBtn = btn('Créer le patient', create, 'primary');
    return h('section', { class: 'card-box cab-new' },
      h('h3', {}, '➕ Nouveau patient'),
      h('p', { class: 'note' }, 'Un code KALI-XXXX est créé pour relier la fiche de la famille à ce cabinet. Le surnom reste uniquement ici.'),
      h('div', { class: 'row wrap' }, input, createBtn),
      note);
  }

  function emptyStart() {
    return h('section', { class: 'card-box cab-empty' },
      h('div', { class: 'cab-empty-emoji', 'aria-hidden': 'true' }, '🌱'),
      h('h3', {}, 'Le cabinet est prêt à accueillir ses premiers patients'),
      h('ol', {},
        h('li', {}, '➕ Créez un patient : Kalimati fabrique un code KALI-XXXX.'),
        h('li', {}, '👨‍👧 Sur le téléphone de la famille : Progrès › Partage avec le thérapeute, puis saisir ce code.'),
        h('li', {}, '📥 Importez la fiche reçue : le tableau de bord se remplit tout seul.')),
      h('div', { class: 'row wrap' }, btn('➕ Nouveau patient', () => { newFormOpen = true; draw(); }, 'primary'), btn('📥 Importer une fiche', () => go({ name: 'import' }), 'ghost')),
      h('p', { class: 'note' }, 'Aucun nom d’enfant n’est nécessaire : le code relie la fiche, le surnom reste local.'));
  }

  function heatmap(list) {
    const rows = SECTIONS.map((section) => {
      const values = list.map((record) => {
        const latest = latestOf(record);
        return latest ? sectionAverages(latest).get(section.id) : null;
      }).filter((entry) => entry && entry.scored > 0);
      if (!values.length) return null;
      const pct = Math.round(values.reduce((sum, entry) => sum + entry.pct, 0) / values.length);
      return h('div', { class: 'cab-heat-row' },
        h('span', { class: 'cab-heat-name' }, `${section.emoji} ${section.name}`),
        h('div', { class: 'cab-heat-bar', style: { background: `color-mix(in srgb, var(--brand) ${Math.max(10, pct)}%, var(--surface))` } }, h('span', {}, `${pct}%`)),
        h('small', {}, `${values.length} enfant${values.length > 1 ? 's' : ''}`));
    }).filter(Boolean);
    return rows.length ? h('div', { class: 'cab-heat' }, rows) : h('p', { class: 'note' }, 'Pas encore assez de fiches pour dessiner la chaleur des sections.');
  }

  // ---------- Lot Pro : file active, langage collectif, Espace Pro Cloud ----------
  function activeQueueBox() {
    const rows = patients.map((record) => {
      const latest = latestOf(record);
      const previous = previousOf(record);
      const summary = summaryOf(latest);
      return { record, summary, weather: weatherOf(summary, previous?.autonomy ?? null) };
    }).filter((row) => row.weather.id !== 'ok' && row.weather.id !== 'great')
      .sort((a, b) => (b.summary.daysSince ?? 999) - (a.summary.daysSince ?? 999));
    return h('details', { class: 'card-box', open: rows.length > 0 },
      h('summary', {}, `📋 File active (${rows.length})`),
      h('p', { class: 'note' }, 'Enfants sans fiche récente, à relancer ou à surveiller (repère doux, jamais une note).'),
      rows.length
        ? h('div', { class: 'cab-history' }, rows.map((row) => h('button', {
          type: 'button',
          class: 'cab-history-row',
          onclick: () => go({ name: 'patient', code: row.record.code }),
        },
        h('strong', {}, `${row.record.emoji} ${row.record.label}`),
        h('span', {}, row.summary.daysSince === null ? 'Aucune fiche' : `Il y a ${row.summary.daysSince} j`),
        h('span', { class: `cab-weather ${row.weather.tone}` }, `${row.weather.emoji} ${row.weather.label}`))))
        : h('p', { class: 'note' }, 'Tous les dossiers ont une fiche récente. 🌤️'));
  }

  function languageCabinetBox() {
    const latest = patients.map(latestOf).filter(Boolean);
    const sum = { ortho: 0, ortho30: 0, abc: 0, abc30: 0, mluCount: 0, mluSum: 0, atec: 0 };
    latest.forEach((card) => {
      sum.ortho += card.ortho.total;
      sum.ortho30 += card.ortho.last30;
      sum.abc += card.abc.total;
      sum.abc30 += card.abc.last30;
      if (card.ortho.mlu !== null) { sum.mluCount += 1; sum.mluSum += card.ortho.mlu; }
      if (card.atec) sum.atec += 1;
    });
    return h('details', { class: 'card-box' },
      h('summary', {}, '🗣️ Langage & comportements (cabinet)'),
      h('div', { class: 'cab-kpis small' },
        kpi('🗣️', sum.ortho, 'notes orthophonie'),
        kpi('📏', sum.mluCount ? Math.round((sum.mluSum / sum.mluCount) * 10) / 10 : '—', 'MLU moyen'),
        kpi('🧩', sum.abc, 'épisodes ABC'),
        kpi('📋', sum.atec ? `${sum.atec}/${latest.length}` : '—', 'bilans ATEC')),
      h('p', { class: 'note' }, `Sur les 30 derniers jours : ${sum.ortho30} note(s) orthophonie, ${sum.abc30} épisode(s) ABC.`));
  }

  function downloadText(name, text, mime = 'text/csv;charset=utf-8') {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = h('a', { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  // Export local d'un patient (CSV, aucune donnée nominative) : code, jour, essais, autonomie, objectifs.
  function exportCsv(record) {
    const lines = ['code;jour;essais_notés;autonomie_pourcent;objectifs_atteints'];
    for (const snap of record.snapshots) {
      const summary = summaryOf(snap);
      lines.push([
        record.code,
        snap.day,
        summary.trials,
        summary.autonomy === null ? '' : summary.autonomy,
        `${summary.goalsDone}/${summary.goalsWorked || 0}`,
      ].join(';'));
    }
    downloadText(`kalimati-cabinet-${record.code}.csv`, `\uFEFF${lines.join('\n')}`);
    sharedStatus = `✅ Export CSV préparé pour ${record.code} (rien n’est envoyé sur internet).`;
    draw();
  }

  // ---------- Fiche individuelle ----------
  // Maquette T03 : en-tête (retour, code, tranche d’âge, réglages), quatre onglets
  // Aperçu / Objectifs / Séances / Notes. Chaque chiffre vient des fiches reçues ; rien n’est simulé.
  function patientView(record) {
    const latest = latestOf(record);
    const previous = previousOf(record);
    if (!latest) {
      return [
        head(record.label, `Code ${record.code} · aucune fiche reçue`),
        h('section', { class: 'card-box cab-empty' },
          h('span', { class: 'cab-avatar big', style: { background: toneFor(record.code) }, 'aria-hidden': 'true' }, record.emoji),
          h('h3', {}, 'En attente de la première fiche'),
          h('p', {}, 'Sur le téléphone de la famille : Progrès › Partage avec le thérapeute. Il suffit de saisir ce code, puis d’envoyer la fiche.'),
          h('div', { class: 'cab-code-big' }, record.code),
          h('div', { class: 'row wrap' },
            btn('📋 Copier le code', async () => { sharedStatus = (await copyText(record.code)) ? '✅ Code copié.' : 'Copiez le code affiché ci-dessus.'; draw(); }, 'primary'),
            btn('📥 J’ai reçu la fiche', () => go({ name: 'import', code: record.code }), 'ghost'))),
        renameBox(record),
        removeBox(record),
      ];
    }
    const summary = summaryOf(latest);
    const weather = weatherOf(summary, previous?.autonomy ?? null);
    const codeShort = record.code.replace(/^KALI-/, '');
    const ageLine = latest.ageBand ? `${latest.ageBand}` : 'Tranche d’âge non renseignée';
    const since = monthOf(record.createdDay) ? ` · suivi depuis ${monthOf(record.createdDay)}` : '';
    const tabs = [
      ['apercu', 'Aperçu'],
      ['objectifs', 'Objectifs'],
      ['seances', 'Séances'],
      ['notes', 'Notes'],
    ];
    const tabBar = h('div', { class: 'cab-tabs', role: 'tablist', 'aria-label': 'Sections de la fiche' },
      tabs.map(([id, label]) => h('button', {
        type: 'button',
        role: 'tab',
        class: `cab-tab${patientTab === id ? ' active' : ''}`,
        'aria-selected': String(patientTab === id),
        onclick: () => { patientTab = id; patientSettings = false; draw(); },
      }, label)));
    return [
      h('div', { class: 'cab-head cab-head--patient' },
        h('button', { type: 'button', class: 'pro-round', 'aria-label': 'Retour au cabinet', onclick: () => go({ name: 'hub' }) }, appIcon('arrow-left', 18)),
        h('div', { class: 'cab-title cab-id cab-id-sticky' },
          h('div', {},
            h('h2', {}, codeShort),
            h('p', { class: 'note' }, `${ageLine}${since}`))),
        h('button', {
          type: 'button', class: 'pro-round', 'aria-label': 'Réglages du dossier',
          'aria-expanded': String(patientSettings),
          onclick: () => { patientSettings = !patientSettings; draw(); },
        }, appIcon('settings', 18))),
      tabBar,
      sharedStatus ? h('p', { class: 'note', role: 'status' }, sharedStatus) : null,
      ...(patientTab === 'apercu' ? apercuTab({ record, summary, weather, onExport: () => exportCsv(record) }) : []),
      ...(patientTab === 'objectifs' ? [goalsBox(latest)] : []),
      ...(patientTab === 'seances' ? [seancesTab(record, latest, summary, weather)] : []),
      ...(patientTab === 'notes' ? [languageBox(latest), proRightsBox(proUi(), record)] : []),
      patientSettings ? h('section', { class: 'cab-settings' }, renameBox(record), removeBox(record)) : null,
      h('p', { class: 'note cab-privacy-note' }, '🔒 Fiche pseudonymisée : aucun prénom, photo, voix ni date de naissance.'),
    ];
  }

  function seancesTab(record, latest, summary, weather) {
    const series = seriesOf(latest, 28);
    const daysText = summary.daysSince === null ? '' : `Dernière activité il y a ${summary.daysSince} jour${summary.daysSince > 1 ? 's' : ''}.`;
    return h('div', { class: 'cab-stack' },
      h('section', { class: 'card-box' },
        h('div', { class: 'row spread' }, h('h3', {}, '📈 Autonomie sur 28 jours'), h('span', { class: `cab-weather ${weather.tone}` }, `${weather.emoji} ${weather.label}`)),
        sparkline(series.map((entry) => entry.autonomy), { width: 520, height: 120 }),
        daysText ? h('p', { class: 'note' }, daysText) : null),
      h('div', { class: 'row wrap cab-actions' },
        btn('🧾 Export CSV', () => exportCsv(record), 'ghost tiny'),
        btn('🖨️ Fiche patient', () => printReport([record], record.code), 'ghost tiny')),
      historyBox(record),
      evolutionBox(record),
      avsPatientBox(latest));
  }

  function head(title, sub) {
    return h('div', { class: 'cab-head' },
      h('button', { type: 'button', class: 'btn ghost tiny', onclick: () => go({ name: 'hub' }) }, '← Cabinet'),
      h('h2', {}, title),
      sub ? h('p', { class: 'note' }, sub) : null);
  }

  function renameBox(record) {
    const input = h('input', { value: record.label, maxlength: 40, 'aria-label': 'Surnom local du patient' });
    const save = async () => {
      const label = cleanLabel(input.value) || record.label;
      record.label = label;
      await db.putFollowup(record);
      await reload();
    };
    return h('details', { class: 'card-box' },
      h('summary', {}, '✏️ Surnom local'),
      h('p', { class: 'note' }, 'Le surnom vous aide à reconnaître le patient. Il n’est jamais inclus dans une fiche et ne quitte pas cet appareil.'),
      h('div', { class: 'row wrap' }, input, btn('Enregistrer', save)));
  }

  function removeBox(record) {
    let armed = false;
    const removeBtn = h('button', { type: 'button', class: 'btn ghost tiny' }, '🗑️ Retirer du cabinet');
    removeBtn.onclick = async () => {
      if (!armed) {
        armed = true;
        removeBtn.textContent = 'Confirmer le retrait ?';
        removeBtn.classList.add('cab-danger-soft');
        setTimeout(() => { armed = false; removeBtn.textContent = '🗑️ Retirer du cabinet'; removeBtn.classList.remove('cab-danger-soft'); }, 5000);
        return;
      }
      await db.deleteFollowup(record.code);
      sharedStatus = 'Patient retiré du cabinet. La famille garde ses données sur son téléphone.';
      view = { name: 'hub' };
      await reload();
    };
    return h('div', { class: 'row cab-remove' }, removeBtn);
  }

  function historyBox(record) {
    const snaps = [...record.snapshots].slice(-8).reverse();
    return h('details', { class: 'card-box' },
      h('summary', {}, `📬 Fiches reçues (${record.snapshots.length})`),
      h('div', { class: 'cab-history' }, snaps.map((snap, index) => {
        const summary = summaryOf(snap);
        const before = snaps[index + 1] ? summaryOf(snaps[index + 1]).autonomy : null;
        const delta = summary.autonomy !== null && before !== null ? summary.autonomy - before : null;
        return h('div', { class: 'cab-history-row' },
          h('strong', {}, shortDay(snap.day)),
          h('span', {}, `${summary.trials} essais`),
          h('span', {}, summary.autonomy === null ? '—' : `${summary.autonomy}%`),
          delta === null ? h('span', { class: 'note' }, '') : h('span', { class: `cab-delta ${delta >= 0 ? 'up' : 'down'}` }, delta >= 0 ? `+${delta}` : String(delta)));
      })),
      h('p', { class: 'note' }, 'Un envoi le même jour remplace la fiche du jour ; les 12 dernières fiches sont gardées.'));
  }

  // Évolution longue : 120 jours d'autonomie reconstitués depuis les fiches reçues, plus un avant/après.
  function evolutionBox(record) {
    if (record.snapshots.length < 2) return null;
    const current = latestOf(record);
    const reference = record.snapshots[0];
    const nowSummary = summaryOf(current);
    const thenSummary = summaryOf(reference);
    const series = seriesOf(current, 120);
    const delta = nowSummary.autonomy !== null && thenSummary.autonomy !== null
      ? nowSummary.autonomy - thenSummary.autonomy
      : null;
    const deltaText = delta === null ? '—' : `${delta >= 0 ? '+' : ''}${delta} pts`;
    const goalDelta = nowSummary.goalsDone - thenSummary.goalsDone;
    return h('details', { class: 'card-box', open: true },
      h('summary', {}, '📊 Évolution sur 120 jours'),
      sparkline(series.map((entry) => entry.autonomy), { width: 520, height: 110 }),
      h('div', { class: 'cab-kpis small' },
        kpi('⏳', shortDay(reference.day), 'fiche de départ'),
        kpi('🌟', thenSummary.autonomy === null ? '—' : `${thenSummary.autonomy}%`, 'autonomie de départ'),
        kpi(delta !== null && delta >= 0 ? '📈' : '📉', deltaText, 'écart autonomie'),
        kpi('🎯', `${goalDelta >= 0 ? '+' : ''}${goalDelta}`, 'écart objectifs atteints')),
      h('p', { class: 'note' }, `Entre le ${shortDay(reference.day)} et le ${shortDay(current.day)} : ${nowSummary.trials} essais notés sur la dernière fiche. Les jours sans essai restent vides, jamais inventés.`));
  }

  function goalsBox(card) {
    const workedOf = (sectionId) => card.goals.filter((goal) => goal.id.startsWith(`${sectionId}.`));
    const sectionList = SECTIONS.map((section) => {
      const all = GOALS.filter((goal) => goal.section === section.id);
      const cardsById = new Map(workedOf(section.id).map((goal) => [goal.id, goal]));
      const shown = all.filter((goal) => cardsById.has(goal.id) || showAllGoals);
      if (!shown.length) return null;
      const done = [...cardsById.values()].filter((goal) => goal.status === 'done').length;
      return h('details', { class: 'card-box cab-section', open: Boolean(cardsById.size) },
        h('summary', {}, `${section.emoji} ${section.id}. ${section.name}`, h('small', {}, ` · ${cardsById.size} travaillé${cardsById.size > 1 ? 's' : ''}, ${done} atteint${done > 1 ? 's' : ''}`)),
        shown.map((goal) => {
          const result = cardsById.get(goal.id) || { status: 'todo', pct: 0, count: 0 };
          const label = result.status === 'done' ? 'Atteint' : result.status === 'progress' ? `${result.pct} %` : 'À commencer';
          return h('div', { class: 'cab-goal-row' },
            h('strong', {}, goal.id),
            h('span', { class: 'cab-goal-title' }, goal.title),
            h('span', { class: `chip ${result.status}` }, label),
            h('div', { class: 'progress-bar' }, h('span', { style: { width: `${result.pct}%` } })));
        }));
    }).filter(Boolean);
    const toggle = btn(showAllGoals ? 'Voir seulement les objectifs travaillés' : 'Voir aussi les objectifs non commencés', () => {
      showAllGoals = !showAllGoals;
      draw();
    }, 'ghost tiny');
    return h('section', {}, h('div', { class: 'row spread' }, h('h3', {}, '🎯 Objectifs ABLLS-R'), toggle),
      sectionList.length ? sectionList : h('p', { class: 'note' }, 'Aucun objectif travaillé dans les fiches reçues.'));
  }

  function avsPatientBox(card) {
    const roles = card.intervenants;
    const envs = card.environments;
    const routines = card.routines;
    const routineAutonomy = routines.logs ? Math.round((100 * routines.autonomous) / routines.logs) : null;
    const roleRows = roles.map((row) => h('div', { class: 'cab-bar-row' },
      h('span', {}, roleName(row.id)),
      h('div', { class: 'progress-bar' }, h('span', { style: { width: `${row.autonomy ?? 0}%` } })),
      h('strong', {}, row.autonomy === null ? '—' : `${row.autonomy}%`),
      h('small', {}, `${row.trials} essais · ${row.days} j`)));
    const envRows = envs.map((row) => h('div', { class: 'cab-bar-row' },
      h('span', {}, envName(row.id)),
      h('div', { class: 'progress-bar' }, h('span', { style: { width: `${row.autonomy ?? 0}%` } })),
      h('strong', {}, row.autonomy === null ? '—' : `${row.autonomy}%`),
      h('small', {}, `${row.trials} essais`)));
    return h('details', { class: 'card-box', open: true },
      h('summary', {}, '🤝 Accompagnement & AVS'),
      h('p', { class: 'note' }, 'Essais notés selon le rôle présent (école / AVS, famille, psychologue) et routines réussies seule ou avec rappel. Ces chiffres décrivent le travail de l’équipe ; ils ne remplacent pas votre observation clinique.'),
      h('div', { class: 'cab-cols' },
        h('div', {}, h('h4', {}, 'Rôles'), roleRows.length ? roleRows : h('p', { class: 'note' }, 'Aucun essai par rôle.')),
        h('div', {}, h('h4', {}, 'Lieux'), envRows.length ? envRows : h('p', { class: 'note' }, 'Aucun essai par lieu.'))),
      h('div', { class: 'cab-kpis small' },
        kpi('📅', routines.logs, 'routines notées'),
        kpi('✨', routineAutonomy === null ? '—' : `${routineAutonomy}%`, 'routines seule'),
        kpi('🧭', promptTotal(card), 'aides guidées'),
        kpi('🏫', routines.reminded, 'routines avec rappel')));
  }

  function languageBox(card) {
    const ortho = card.ortho;
    const abc = card.abc;
    const atec = card.atec;
    if (!ortho.total && !abc.total && !atec) {
      return h('details', { class: 'card-box' }, h('summary', {}, '🗣️ Langage & comportements'), h('p', { class: 'note' }, 'Pas encore de notes orthophonie, de journal ABC ni de bilan ATEC dans les fiches reçues.'));
    }
    const atecDelta = atec && atec.baseline !== null ? atec.total - atec.baseline : null;
    return h('details', { class: 'card-box' },
      h('summary', {}, '🗣️ Langage & comportements'),
      h('div', { class: 'cab-kpis small' },
        kpi('🗣️', ortho.total, 'notes orthophonie'),
        kpi('📏', ortho.mlu === null ? '—' : ortho.mlu, 'MLU récent'),
        kpi('🧩', abc.total, 'épisodes ABC'),
        kpi('📋', atec ? `${atec.total}/179` : '—', 'dernier ATEC')),
      atecDelta !== null ? h('p', { class: 'note' }, `ATEC : ${atecDelta === 0 ? 'stable' : atecDelta < 0 ? `baisse de ${Math.abs(atecDelta)} points (progrès)` : `hausse de ${atecDelta} points`} depuis le premier bilan.`) : null,
      h('p', { class: 'note' }, `Sur les 30 derniers jours : ${ortho.last30} note(s) orthophonie, ${abc.last30} épisode(s) ABC.`));
  }

  // ---------- Suivi collectif AVS ----------
  function avsView() {
    const rows = avsRows(patients);
    const table = h('table', { class: 'cab-table' },
      h('thead', {}, h('tr', {},
        h('th', {}, 'Patient'), h('th', {}, 'Fiche'), h('th', {}, '🏫 École / AVS'), h('th', {}, '🏠 Maison'), h('th', {}, '📅 Routines seule'), h('th', {}, '🧭 Aides'), h('th', {}, 'Météo'))),
      h('tbody', {}, rows.map((row) => h('tr', {},
        h('td', {}, h('strong', {}, `${row.emoji} ${row.label}`), h('small', { class: 'cab-code' }, row.code)),
        h('td', {}, row.summary.lastDay ? shortDay(row.summary.lastDay) : '—'),
        h('td', {}, row.school ? `${row.school.autonomy ?? '—'}% · ${row.school.trials} essais` : '—'),
        h('td', {}, row.home ? `${row.home.autonomy ?? '—'}% · ${row.home.trials} essais` : '—'),
        h('td', {}, row.routines.logs ? `${row.routines.autonomous}/${row.routines.logs}` : '—'),
        h('td', {}, String(row.prompts)),
        h('td', {}, `${row.weather.emoji}`)))));
    return [
      head('🤝 Accompagnement AVS', 'Le travail de l’équipe, enfant par enfant.'),
      h('p', { class: 'note' }, '« École / AVS » regroupe les essais notés quand l’accompagnant était présent. « Routines seule » compare les étapes réussies seule aux étapes avec rappel.'),
      patients.length ? h('div', { class: 'cab-table-scroll' }, table) : h('p', { class: 'note' }, 'Aucun patient dans le cabinet pour le moment.'),
      patients.length ? h('div', { class: 'row' }, btn('🖨️ Imprimer ce tableau', () => printReport(patients), 'ghost')) : null,
      h('p', { class: 'note cab-privacy-note' }, '🔒 Ces chiffres restent sur cet appareil.'),
    ];
  }

  // ---------- Import d'une fiche ----------
  function importView() {
    const status = h('p', { class: 'note', role: 'status' });
    const input = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    const textarea = h('textarea', { rows: 6, placeholder: 'Coller ici le contenu JSON d’une fiche Kalimati…', 'aria-label': 'Contenu JSON de la fiche' });
    const importCard = async (card) => {
      const existing = recordOf(card.code);
      const today = dayKey();
      const record = existing
        ? mergeCard(existing, card)
        : { code: card.code, label: `Patient ${patients.length + 1}`, emoji: avatarFor(card.code), createdDay: today, updatedDay: card.day, snapshots: [card] };
      await db.putFollowup(record);
      sharedStatus = `✅ Fiche du ${shortDay(card.day)} importée pour ${record.label} (${card.code}).`;
      await reload();
      go({ name: 'patient', code: card.code });
    };
    const handle = async (file) => {
      status.textContent = 'Lecture de la fiche…';
      try {
        const card = await readFollowupFile(file);
        await importCard(card);
      } catch (err) {
        status.textContent = `⚠️ ${err?.message || err}`;
      }
    };
    input.onchange = () => {
      const file = input.files && input.files[0];
      input.value = '';
      if (file) handle(file);
    };
    return [
      head('📥 Importer une fiche', 'La fiche arrive du téléphone de la famille.'),
      h('section', { class: 'card-box stack' },
        h('p', {}, 'Choisissez le fichier reçu (nom commençant par kalimati-fiche-), ou collez son contenu si vous l’avez reçu par message.'),
        h('div', { class: 'row wrap' }, btn('📂 Choisir un fichier', () => input.click(), 'primary'), input),
        textarea,
        h('div', { class: 'row' }, btn('Importer le contenu collé', async () => {
          try {
            await importCard(parseFollowupText(textarea.value));
          } catch (err) {
            status.textContent = `⚠️ ${err?.message || err}`;
          }
        }, 'ghost')),
        status,
        h('details', { class: 'cab-privacy' },
          h('summary', {}, '🔒 Ce que vérifie l’import'),
          h('p', { class: 'note' }, 'Le fichier doit être une fiche Kalimati version 1 avec un code KALI-XXXX. Tout champ inconnu est écarté ; aucun texte libre, prénom, photo ni voix n’est accepté.'))),
    ];
  }

  // ---------- Bilan imprimé ----------
  function printReport(list, onlyCode = null) {
    const records = onlyCode ? list.filter((record) => record.code === onlyCode) : list;
    const single = onlyCode && records.length === 1 ? records[0] : null;
    document.querySelectorAll('.print-area.cabinet-print').forEach((node) => node.remove());

    const collectiveTable = h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Dossier'), h('th', {}, 'Fiche'), h('th', {}, 'Autonomie'), h('th', {}, 'Objectifs atteints'), h('th', {}, 'École / AVS'), h('th', {}, 'Routines seule'))),
      h('tbody', {}, avsRows(records).map((row) => h('tr', {},
        // v10.75 (lot design E) : l'impression ne porte que le code pseudonymisé, jamais le surnom local.
        h('td', {}, row.code),
        h('td', {}, row.summary.lastDay || '—'),
        h('td', {}, row.summary.autonomy === null ? '—' : `${row.summary.autonomy} %`),
        h('td', {}, `${row.summary.goalsDone}/${row.summary.goalsWorked || 0}`),
        h('td', {}, row.school ? `${row.school.autonomy ?? '—'} % (${row.school.trials} essais)` : '—'),
        h('td', {}, row.routines.logs ? `${row.routines.autonomous}/${row.routines.logs}` : '—')))));

    const patientSheet = single ? (() => {
      const latest = latestOf(single);
      const summary = summaryOf(latest);
      const goals = latest ? latest.goals.slice().sort((a, b) => a.id.localeCompare(b.id)) : [];
      return [
        h('p', {}, `Fiche de suivi · code ${single.code} · tranche d’âge ${latest?.ageBand || 'non renseignée'} · fiche du ${latest?.day || '—'}`),
        h('p', {}, `Autonomie : ${summary.autonomy === null ? '—' : `${summary.autonomy} %`} · Essais notés : ${summary.trials} · Objectifs atteints : ${summary.goalsDone}/${summary.goalsWorked || 0}`),
        h('h2', {}, 'Objectifs travaillés'),
        goals.length ? h('table', {},
          h('thead', {}, h('tr', {}, h('th', {}, 'Code'), h('th', {}, 'Statut'), h('th', {}, 'Progression'), h('th', {}, 'Essais'))),
          h('tbody', {}, goals.map((goal) => {
            const title = GOALS.find((entry) => entry.id === goal.id)?.title || '';
            return h('tr', {}, h('td', {}, goal.id), h('td', {}, `${title} — ${goal.status === 'done' ? 'Atteint' : goal.status === 'progress' ? 'En cours' : 'À commencer'}`), h('td', {}, `${goal.pct} %`), h('td', {}, String(goal.count)));
          }))) : h('p', {}, 'Aucun objectif travaillé.'),
        latest ? h('p', { class: 'print-note' }, `Accompagnement : ${latest.intervenants.map((row) => `${roleName(row.id)} ${row.autonomy ?? '—'} %`).join(' · ') || '—'}. Routines : ${latest.routines.autonomous}/${latest.routines.logs} réussies seule.`) : null,
      ];
    })() : null;

    const area = h('div', { class: 'print-area cabinet-print' },
      h('div', { class: 'print-sheet' },
        h('h1', {}, single ? `Fiche de suivi · ${single.code}` : `Bilan collectif du cabinet · ${dayKey()}`),
        single ? null : h('p', {}, `${records.length} patient(s) · moyenne d’autonomie ${collectiveKpis(records).autonomy ?? '—'} % · objectifs atteints ${collectiveKpis(records).goalsDone}`),
        single ? patientSheet : collectiveTable,
        h('p', { class: 'print-note' }, 'Rapport créé sur l’appareil avec Kalimati. Données pseudonymisées, rien n’a été envoyé sur internet.')));
    document.body.append(area);
    const cleanup = () => { area.remove(); window.removeEventListener('afterprint', cleanup); };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => window.print(), 250);
  }

  reload().catch((err) => { loadError = `⚠️ Le cabinet n’a pas pu s’ouvrir (${String(err?.message || err).slice(0, 80)}).`; draw(); });
  root.append(cabinetSkeleton());
  return root;
}
