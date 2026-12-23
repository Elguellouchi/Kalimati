// admin-dashboard.js — Tableau de bord Super-Admin (comptes professionnels, agrégats sans nominatif).
// Lot Pro. Dépendances : pro-backend.js, util.js, error-log.js.
// API exportée : adminDashboardScreen, filterAndSortPros, adminStatusLabel.
// État partagé : aucun state.* (état local à l'écran).
// Journal : LOG_TYPES.JS_RUNTIME (échec de chargement, sans identité).
// Tests : tools/test-admin-stats.mjs, tools/test-lot-al-a05.mjs.
//
// Réservé au rôle « admin ». Le serveur vérifie aussi ce rôle (RPC security definer) :
// l'écran ne fait que refléter un refus éventuel. Aucune donnée nominative patient n'est
// affichée ; le numéro RPPS/INPE du praticien, lui, est visible (donnée professionnelle)
// avec l'identifiant technique, la spécialité, le statut, les dates et les nombres.

import { h, btn } from './util.js';
import { loadAdminStats, setProAccountStatus, filterAndSortPros, adminStatusLabel, localDayOf } from './pro-backend.js';

// Filtrer/trier et libellés de statut sont testés sans DOM : leur logique vit dans pro-backend.js.
export { filterAndSortPros, adminStatusLabel };

// Jour du téléphone, pas celui du serveur : à 0 h 30 au Maroc, l'heure du serveur dit encore « la veille » (A05-37).
const shortDate = (value) => {
  const day = localDayOf(value);
  return day ? `${day.slice(8)}/${day.slice(5, 7)}/${day.slice(0, 4)}` : '—';
};

const daysSince = (value) => {
  if (!value) return null;
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return null;
  return Math.max(0, Math.floor((Date.now() - ts) / 86400000));
};

function kpi(emoji, value, label) {
  return h('div', { class: 'cab-kpi' },
    h('span', { class: 'cab-kpi-emoji', 'aria-hidden': 'true' }, emoji),
    h('strong', {}, String(value)),
    h('small', {}, label));
}

function skeletonTable() {
  const cell = () => h('td', {}, h('span', {
    style: { display: 'inline-block', width: '70%', height: '12px', borderRadius: '6px', background: 'var(--soft)' },
    'aria-hidden': 'true',
  }, ''));
  return h('div', { 'aria-busy': 'true' },
    h('p', { class: 'note' }, 'Chargement des comptes professionnels…'),
    h('table', { class: 'cab-table' },
      h('thead', {}, h('tr', {}, ['Praticien', 'Spécialité', 'N° d’ordre', 'Inscription', 'Dossiers', 'Actifs 30 j', 'Dernière activité', 'Statut', 'Action'].map((title) => h('th', {}, title)))),
      h('tbody', {}, Array.from({ length: 5 }, () => h('tr', {}, Array.from({ length: 9 }, cell))))));
}

export function adminDashboardScreen({ onBack = null } = {}) {
  const root = h('div', { class: 'screen admin-dash' });
  let state = { loaded: false, error: '', summary: null, errorCode: 0 };
  let query = '';
  let status = 'all';
  let sortField = 'createdAt';
  let sortDir = 'desc';
  let busy = false;
  let tableHolder = null; // la table se repeint seule : le champ de recherche garde le clavier et le curseur (A05-21)

  const goBack = () => { if (typeof onBack === 'function') onBack(); };

  async function reload() {
    state = { ...state, loaded: false, error: '' };
    draw();
    try {
      const summary = await loadAdminStats();
      state = { loaded: true, error: '', summary, errorCode: 0 };
    } catch (err) {
      const code = Number(err?.code) || 0;
      void import('./error-log.js')
        .then(({ LOG_TYPES, logDiagnostic }) => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'admin_stats_load_failed', { module: 'modules/admin-dashboard.js', sev: 'warn' }))
        .catch(() => {});
      state = {
        loaded: true,
        error: code === 403 ? 'Réservé aux administrateurs.' : (err?.message || 'Chargement impossible.'),
        errorCode: code,
        summary: null,
      };
    }
    draw();
  }

  async function toggleStatus(pro) {
    if (busy) return;
    busy = true;
    const next = pro.status === 'active' ? 'suspended' : 'active';
    try {
      await setProAccountStatus(pro.proId, next);
      await reload();
    } catch (err) {
      state = { ...state, error: err?.message || 'Action impossible.' };
      draw();
    } finally {
      busy = false;
    }
  }

  function paintTable(focusField = '') {
    if (!tableHolder || !state.summary) return;
    tableHolder.replaceChildren(table(state.summary));
    if (focusField) tableHolder.querySelector(`[data-tri="${focusField}"]`)?.focus();
  }

  function table(summary) {
    const rows = filterAndSortPros(summary.pros, { query, status, sortField, sortDir });
    const header = (label, field) => h('th', {},
      h('button', {
        type: 'button',
        class: 'btn ghost tiny',
        'data-tri': field,
        'aria-label': `Trier par ${label}`,
        onclick: () => {
          if (sortField === field) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
          else { sortField = field; sortDir = field === 'createdAt' ? 'desc' : 'asc'; }
          paintTable(field);
        },
      }, `${label}${sortField === field ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}`));

    return h('div', { class: 'cab-table-scroll' },
      h('table', { class: 'cab-table' },
        h('thead', {}, h('tr', {},
          header('Inscription', 'createdAt'),
          h('th', {}, 'Praticien'),
          h('th', {}, 'Spécialité'),
          h('th', {}, 'N° d’ordre'),
          header('Dossiers', 'childrenCount'),
          header('Actifs 30 j', 'activeChildren30d'),
          header('Dernière activité', 'lastActivityAt'),
          h('th', {}, 'Statut'),
          h('th', {}, 'Action'))),
        h('tbody', {}, rows.length ? rows.map((pro) => {
          const idle = daysSince(pro.lastActivityAt);
          return h('tr', {},
            h('td', {}, shortDate(pro.createdAt)),
            h('td', {}, h('strong', {}, pro.proId.slice(0, 8) || '—'), h('small', { class: 'cab-code' }, pro.role === 'admin' ? 'administrateur' : 'praticien')),
            h('td', {}, pro.specialty || pro.role || '—'),
            h('td', {},
              pro.rpps ? h('span', { class: 'cab-code' }, pro.rpps) : h('span', { class: 'note' }, 'Manquant'),
              // A22-26 : à lire avant d'activer un compte.
              pro.rppsDouble ? [' ', h('small', { class: 'note' }, 'Numéro déjà utilisé par un autre compte.')] : null,
              pro.emailUnconfirmed ? [' ', h('small', { class: 'note' }, 'Email non confirmé.')] : null),
            h('td', {}, String(pro.childrenCount)),
            h('td', {}, String(pro.activeChildren30d)),
            h('td', {}, pro.lastActivityAt ? `${shortDate(pro.lastActivityAt)}${idle === null ? '' : ` · il y a ${idle} j`}` : '—'),
            h('td', {}, h('span', { class: 'chip' }, adminStatusLabel(pro.status))),
            h('td', {}, pro.role === 'admin' ? h('small', { class: 'note' }, '—') : btn(
              pro.status === 'active' ? 'Suspendre' : 'Activer',
              () => toggleStatus(pro),
              'ghost tiny',
            )));
        }) : h('tr', {}, h('td', { colspan: '9' }, h('span', { class: 'note' }, 'Aucun praticien ne correspond au filtre.'))))));
  }

  function draw() {
    if (!state.loaded) {
      root.replaceChildren(
        h('div', { class: 'cab-head' },
          h('button', { type: 'button', class: 'btn ghost tiny', onclick: goBack }, '← Cabinet'),
          h('h2', {}, '🛡️ Super-Admin Kalimati')),
        skeletonTable());
      return;
    }

    if (state.summary === null) {
      root.replaceChildren(
        h('div', { class: 'cab-head' },
          h('button', { type: 'button', class: 'btn ghost tiny', onclick: goBack }, '← Cabinet'),
          h('h2', {}, '🛡️ Super-Admin Kalimati')),
        h('section', { class: 'card-box' },
          h('p', { class: 'note', role: 'status' }, state.error || 'Chargement impossible.'),
          h('div', { class: 'row wrap' }, btn('🔄 Réessayer', () => reload(), 'primary'))));
      return;
    }

    const summary = state.summary;
    const search = h('input', {
      placeholder: 'Filtrer par identifiant, spécialité ou n° d’ordre…',
      'aria-label': 'Filtrer les praticiens',
      value: query,
      oninput: (event) => { query = event.target.value; paintTable(); },
    });
    const statusSelect = h('select', {
      'aria-label': 'Filtrer par statut',
      onchange: (event) => { status = event.target.value; paintTable(); },
    },
    h('option', { value: 'all', selected: status === 'all' ? '' : null }, 'Tous les statuts'),
    h('option', { value: 'active', selected: status === 'active' ? '' : null }, 'Actifs'),
    h('option', { value: 'pending', selected: status === 'pending' ? '' : null }, 'En attente'),
    h('option', { value: 'suspended', selected: status === 'suspended' ? '' : null }, 'Suspendus'));

    const specialtyChips = Object.entries(summary.accounts.bySpecialty)
      .map(([name, count]) => h('span', { class: 'chip' }, `${name} : ${count}`));

    tableHolder = h('div', {});
    root.replaceChildren(
      h('div', { class: 'cab-head' },
        h('div', { class: 'row spread' },
          h('button', { type: 'button', class: 'btn ghost tiny', onclick: goBack }, '← Cabinet'),
          btn('🔄 Rafraîchir', () => reload(), 'ghost tiny')),
        h('h2', {}, '🛡️ Super-Admin Kalimati'),
        h('p', { class: 'note' }, 'Compteurs globaux, sans prénom d’enfant, sans email et sans contenu de fiche.')),
      state.error ? h('p', { class: 'note', role: 'status' }, state.error) : null,
      h('div', { class: 'cab-kpis' },
        kpi('👩‍⚕️', summary.accounts.total, 'comptes professionnels'),
        kpi('📁', summary.children.total, 'dossiers enfants actifs'),
        kpi('🔥', summary.children.active30d, 'actifs 30 jours'),
        kpi('📊', summary.childrenPerPro.median === null ? '—' : summary.childrenPerPro.median, 'dossiers (médiane)')),
      h('section', { class: 'card-box' },
        h('h3', {}, 'Répartition'),
        h('p', { class: 'note' }, `Moyenne : ${summary.childrenPerPro.average === null ? '—' : summary.childrenPerPro.average} dossier(s) par praticien.`),
        h('div', { class: 'row wrap' }, specialtyChips.length ? specialtyChips : h('span', { class: 'note' }, 'Aucun compte.')),
        h('div', { class: 'row wrap' }, Object.entries(summary.accounts.byStatus).map(([name, count]) => h('span', { class: 'chip' }, `${adminStatusLabel(name)} : ${count}`)))),
      h('section', { class: 'card-box stack' },
        h('div', { class: 'row wrap' }, search, statusSelect),
        tableHolder),
      h('p', { class: 'note' }, '🔒 Agrégats uniquement. L’activation ou la suspension ne supprime aucune donnée.'),
    );
    paintTable();
  }

  draw();
  reload();
  return root;
}
