// Fichier : modules/carnet-ui.js
// Rôle : Lot X — interface du carnet du jour : bouton « ＋ Noter » (2 touches), repères, écran 14 jours, CSV.
// Version : v10.93 (Lot X, L X-01, L X-02, L X-04, L X-15, L X-17).
// Dépendances : db.js, util.js, ui-icons.js, languages.js, error-log.js, carnet.js, carnet-i18n.js,
//   aba.js (clinic, saveClinic), child-profiles.js (code KALI-XXXX pour l'export).
// API exportée : carnetQuickButton, openCarnetChooser, openCarnetScreen, carnetScreen.
// État partagé : réglage IndexedDB « carnetJour » (lu/écrit uniquement ici et dans la synchro).
// Journal erreurs : LOG_TYPES.JS_RUNTIME, sans donnée personnelle (jamais le texte de la note).
// Tests : tools/e2e/lot-x-outils-pro.spec.mjs.

import * as db from '../db.js';
import { h, btn, uid, dayKey, addDays } from './util.js';
import { appIcon } from './ui-icons.js';
import { getDarijaScript } from './languages.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { CARNET_KEY, CARNET_TAGS, CARNET_MARKS, addEntry, removeEntry, normalizeCarnet, isCarnetMark } from './carnet.js';
import { carnetT } from './carnet-i18n.js';
import { clinic, saveClinic } from './aba.js';

const MAX_DAYS_BACK = 120;
const WHO_IDS = ['parents', 'psy', 'teacher', 'doctor', 'other'];

function warn(code, error) {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'carnet-ui.js', sev: 'warn' });
}

async function resolveLang(fallback = null) {
  if (fallback && ['fr', 'dr', 'ar'].includes(fallback)) return fallback;
  try {
    const raw = await db.getSetting('lang');
    if (['fr', 'dr', 'ar'].includes(raw)) return raw;
  } catch (error) { warn('carnet_lang_failed', error); }
  return 'fr';
}

function dirOf(lang) {
  if (lang === 'ar') return 'rtl';
  if (lang === 'dr' && getDarijaScript() !== 'latin') return 'rtl';
  return 'ltr';
}

const labelForTag = (key, lang, script) => carnetT(`tag_${key}`, lang, script);
const labelForMark = (key, lang, script) => carnetT(`mark_${key}`, lang, script);
const labelForAny = (key, lang, script) => (isCarnetMark(key) ? labelForMark(key, lang, script) : labelForTag(key, lang, script));
const labelForWho = (who, lang, script) => carnetT(`who_${WHO_IDS.includes(who) ? who : 'other'}`, lang, script);

async function readCarnet() {
  try {
    return normalizeCarnet(await db.getSetting(CARNET_KEY));
  } catch (error) {
    warn('carnet_read_failed', error);
    return [];
  }
}

async function writeCarnet(list) {
  await db.setSetting(CARNET_KEY, normalizeCarnet(list));
}

function closeOverlay(overlay, cleanup) {
  if (cleanup) cleanup();
  overlay.remove();
}

function overlayRoot(label, lang) {
  return h('div', {
    class: 'carnet-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': label,
    dir: dirOf(lang),
  });
}

// ---------- Choix « ＋ Noter » : 2 touches, hors ligne ----------
export function openCarnetChooser({ onDone = null, lang = null, startScreen = false } = {}) {
  if (startScreen) return openCarnetScreen({ lang, onChanged: onDone });
  const overlay = overlayRoot('Carnet', 'fr');
  document.body.append(overlay);
  let script = getDarijaScript();
  let currentLang = lang || 'fr';
  let who = WHO_IDS.includes(clinic.intervenant) ? clinic.intervenant : 'parents';
  const t = (key, vars) => carnetT(key, currentLang, script, vars);
  const prevFocus = document.activeElement;

  const panel = h('div', { class: 'carnet-panel' });
  overlay.append(panel);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) closeOverlay(overlay, () => prevFocus?.focus?.());
  });

  async function persist(entry, { onSaved } = {}) {
    try {
      const list = await readCarnet();
      const today = dayKey();
      const next = addEntry(list, { ...entry, who }, { day: entry.day || today, ts: Date.now() });
      await writeCarnet(next);
      if (onSaved) onSaved(next);
      if (onDone) onDone(next);
    } catch (error) {
      warn('carnet_save_failed', error);
    }
  }

  async function saveTag(tag) {
    if (isCarnetMark(tag)) { renderMarkDate(tag); return; }
    await persist({ id: uid('c'), tag });
    renderSaved(tag);
  }

  function renderWho() {
    return h('div', { class: 'row wrap carnet-who', role: 'group', 'aria-label': t('whoLabel') },
      h('span', { class: 'note' }, t('whoLabel')),
      WHO_IDS.map((id) => h('button', {
        type: 'button', class: `btn ghost tiny carnet-who-btn${who === id ? ' active' : ''}`,
        'aria-pressed': String(who === id), 'data-who': id,
        onclick: () => { who = id; clinic.intervenant = id; saveClinic(); panel.replaceChildren(buildChooser()); },
      }, labelForWho(id, currentLang, script))));
  }

  function buildChooser() {
    const tags = CARNET_TAGS.map((tag) => h('button', {
      type: 'button', class: 'btn ghost carnet-choice carnet-tag', 'data-tag': tag,
      onclick: () => { void saveTag(tag); },
    }, labelForTag(tag, currentLang, script)));
    const marks = CARNET_MARKS.map((mark) => h('button', {
      type: 'button', class: 'btn ghost carnet-choice carnet-mark', 'data-tag': mark,
      onclick: () => { void saveTag(mark); },
    }, labelForMark(mark, currentLang, script)));
    return h('div', { class: 'carnet-chooser' },
      h('div', { class: 'row between carnet-head' },
        h('h3', {}, t('chooseTitle')),
        h('button', { type: 'button', class: 'btn ghost tiny carnet-close', 'aria-label': t('close'), onclick: () => closeOverlay(overlay, () => prevFocus?.focus?.()) }, appIcon('x', 18))),
      renderWho(),
      h('p', { class: 'note' }, t('sectionTags')),
      h('div', { class: 'carnet-choices' }, tags),
      h('p', { class: 'note' }, t('sectionMarks')),
      h('div', { class: 'carnet-choices carnet-choices--marks' }, marks));
  }

  function renderMarkDate(tag) {
    const today = dayKey();
    const oldest = addDays(today, -MAX_DAYS_BACK);
    const input = h('input', { type: 'date', value: today, min: oldest, max: today, 'aria-label': t('dayLabel'), class: 'carnet-date' });
    panel.replaceChildren(h('div', { class: 'carnet-chooser' },
      h('h3', {}, t('markDateTitle')),
      h('p', { class: 'carnet-mark-title' }, labelForMark(tag, currentLang, script)),
      h('label', { class: 'carnet-field' }, h('span', {}, t('dayLabel')), input),
      h('p', { class: 'note' }, t('maxDays')),
      h('div', { class: 'row wrap' },
        btn(t('today'), () => { input.value = today; }, 'ghost tiny carnet-date-today'),
        btn(t('pastDay'), () => { input.focus(); if (input.showPicker) { try { input.showPicker(); } catch (error) { warn('carnet_picker_failed', error); } } }, 'ghost tiny')),
      h('div', { class: 'row wrap' },
        btn(t('confirm'), async () => {
          const chosen = input.value && input.value <= today && input.value >= oldest ? input.value : today;
          await persist({ id: uid('c'), tag, day: chosen }, { onSaved: () => {} });
          renderSaved(tag);
        }, 'primary carnet-confirm'),
        btn(t('cancel'), () => panel.replaceChildren(buildChooser()), 'ghost carnet-cancel'))));
    input.focus?.();
  }

  function renderSaved(tag) {
    const noteInput = h('input', { type: 'text', maxlength: 140, class: 'carnet-note-input', 'aria-label': t('notePlaceholder'), placeholder: t('notePlaceholder') });
    const saveNote = async () => {
      const text = noteInput.value.trim().slice(0, 140);
      if (!text) { closeOverlay(overlay, () => prevFocus?.focus?.()); return; }
      const list = await readCarnet();
      const target = list.filter((item) => !item.deleted).sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0))[0];
      if (!target) { closeOverlay(overlay, () => prevFocus?.focus?.()); return; }
      await persist({ ...target, note: text }, { onSaved: () => {} });
      closeOverlay(overlay, () => prevFocus?.focus?.());
    };
    panel.replaceChildren(h('div', { class: 'carnet-chooser carnet-saved' },
      h('p', { class: 'carnet-saved-line', role: 'status' }, `${t('saved')} ${labelForAny(tag, currentLang, script)}`),
      h('label', { class: 'carnet-field' }, h('span', {}, t('addWord')), noteInput),
      h('p', { class: 'note' }, t('noteMax')),
      h('div', { class: 'row wrap' },
        btn(t('saveNote'), () => { void saveNote(); }, 'primary carnet-save-note'),
        btn(t('skip'), () => closeOverlay(overlay, () => prevFocus?.focus?.()), 'ghost carnet-skip')),
      tag === 'moment_difficile' ? btn(t('abcLink'), () => {
        closeOverlay(overlay, () => prevFocus?.focus?.());
        window.dispatchEvent(new CustomEvent('kalimati-open-abc'));
      }, 'ghost carnet-abc-link') : null));
    noteInput.focus?.();
  }

  panel.append(h('p', { class: 'note' }, '…'));
  resolveLang(lang).then((found) => {
    currentLang = found;
    overlay.setAttribute('aria-label', t('screenTitle'));
    overlay.dir = dirOf(currentLang);
    panel.replaceChildren(buildChooser());
  }).catch((error) => { warn('carnet_open_failed', error); });
}

// Bouton réutilisable (accueil adulte et hub parent).
export function carnetQuickButton({ lang = null, onChanged = null, cls = '' } = {}) {
  let currentLang = lang || 'fr';
  const label = h('span', {}, carnetT('quickBtn', currentLang, getDarijaScript()));
  const button = h('button', {
    type: 'button', class: `btn ghost carnet-quick-btn ${cls}`.trim(),
    'aria-label': carnetT('quickAria', currentLang, getDarijaScript()), 'data-lotx': 'carnet-quick',
    onclick: () => openCarnetChooser({ lang: currentLang, onDone: onChanged }),
  }, label);
  if (!lang) {
    resolveLang(null).then((found) => {
      currentLang = found;
      label.textContent = carnetT('quickBtn', currentLang, getDarijaScript());
      button.setAttribute('aria-label', carnetT('quickAria', currentLang, getDarijaScript()));
      button.dir = dirOf(currentLang);
    }).catch(() => {});
  } else {
    button.dir = dirOf(currentLang);
  }
  return button;
}

// ---------- Écran « Carnet du jour » (14 jours) ----------
export async function openCarnetScreen({ lang = null, onChanged = null } = {}) {
  const currentLang = await resolveLang(lang);
  const script = getDarijaScript();
  const t = (key, vars) => carnetT(key, currentLang, script, vars);
  const prevFocus = document.activeElement;
  const overlay = overlayRoot(t('screenTitle'), currentLang);
  const panel = h('div', { class: 'carnet-screen' });
  overlay.append(panel);
  document.body.append(overlay);
  let filter = 'all';
  let includeNotes = false;
  let status = '';
  let editingId = null;

  const csvCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;

  function exportCsv(list) {
    const today = dayKey();
    const from = addDays(today, -13);
    const rows = list
      .filter((item) => !item.deleted && item.day >= from && item.day <= today)
      .filter((item) => (filter === 'all' ? true : filter === 'marks' ? isCarnetMark(item.tag) : item.tag === filter))
      .sort((a, b) => (a.day === b.day ? (a.ts || 0) - (b.ts || 0) : (a.day < b.day ? -1 : 1)));
    const header = [t('csvDate'), t('csvElement'), t('csvType'), t('csvWho')];
    if (includeNotes) header.push(t('csvNote'));
    const lines = [header.map(csvCell).join(';')];
    for (const item of rows) {
      const cells = [
        item.day,
        labelForAny(item.tag, currentLang, script),
        isCarnetMark(item.tag) ? t('typeMark') : t('typeTag'),
        labelForWho(item.who, currentLang, script),
      ];
      if (includeNotes) cells.push(item.note || '');
      lines.push(cells.map(csvCell).join(';'));
    }
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = h('a', { href: url, download: `kalimati-carnet-${today}.csv` });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  async function saveAndDraw(mutator, message = '') {
    try {
      const list = await readCarnet();
      const next = await mutator(list);
      await writeCarnet(next);
      status = message;
      editingId = null;
      if (onChanged) onChanged(next);
      await draw();
    } catch (error) {
      warn('carnet_screen_save_failed', error);
    }
  }

  async function draw() {
    const list = await readCarnet();
    const today = dayKey();
    const from = addDays(today, -13);
    const visible = list
      .filter((item) => !item.deleted && item.day >= from && item.day <= today)
      .filter((item) => (filter === 'all' ? true : filter === 'marks' ? isCarnetMark(item.tag) : item.tag === filter))
      .sort((a, b) => (a.day === b.day ? (Number(b.ts) || 0) - (Number(a.ts) || 0) : (a.day < b.day ? 1 : -1)));
    const byDay = new Map();
    for (const item of visible) {
      if (!byDay.has(item.day)) byDay.set(item.day, []);
      byDay.get(item.day).push(item);
    }
    const filterSelect = h('select', { class: 'carnet-filter', 'aria-label': t('filterLabel'), onchange: (event) => { filter = event.target.value; void draw(); } },
      h('option', { value: 'all' }, t('filterAll')),
      h('option', { value: 'marks' }, t('filterMarks')),
      ...CARNET_TAGS.map((tag) => {
        const o = h('option', { value: tag }, labelForTag(tag, currentLang, script));
        if (filter === tag) o.selected = true;
        return o;
      }),
      ...CARNET_MARKS.map((mark) => {
        const o = h('option', { value: mark }, labelForMark(mark, currentLang, script));
        if (filter === mark) o.selected = true;
        return o;
      }));
    const includeBox = h('input', { type: 'checkbox', class: 'carnet-include-notes', onchange: (event) => { includeNotes = Boolean(event.target.checked); } });
    includeBox.checked = includeNotes;

    const dayBlocks = [...byDay.entries()].map(([day, entries]) => h('section', { class: 'carnet-day', 'data-day': day },
      h('h4', {}, day),
      entries.map((entry) => {
        const tagLabel = labelForAny(entry.tag, currentLang, script);
        const whoLabel = labelForWho(entry.who, currentLang, script);
        const editing = editingId === entry.id;
        const noteInput = editing ? h('input', { type: 'text', maxlength: 140, value: entry.note || '', class: 'carnet-edit-input', 'aria-label': t('notePlaceholder') }) : null;
        return h('div', { class: `carnet-entry${isCarnetMark(entry.tag) ? ' carnet-entry--mark' : ''}`, 'data-carnet-id': entry.id, 'data-tag': entry.tag },
          h('div', { class: 'carnet-entry-main' },
            h('b', { class: 'carnet-entry-tag' }, tagLabel),
            h('small', { class: 'carnet-entry-who' }, t('notedBy', { who: whoLabel })),
            entry.note && !editing ? h('p', { class: 'carnet-entry-note', translate: 'no' }, entry.note) : null),
          editing ? h('div', { class: 'row wrap carnet-entry-edit' },
            noteInput,
            btn(t('save'), () => saveAndDraw((current) => addEntry(current, { ...entry, note: noteInput.value.trim().slice(0, 140), updatedAt: Date.now() }, { day: entry.day, ts: Date.now() }), t('changed')), 'primary tiny carnet-save-edit'),
            btn(t('cancel'), () => { editingId = null; void draw(); }, 'ghost tiny')) : h('div', { class: 'row wrap carnet-entry-actions' },
            btn(t('edit'), () => { editingId = entry.id; void draw(); }, 'ghost tiny carnet-edit'),
            btn(t('delete'), () => saveAndDraw((current) => removeEntry(current, entry.id, { ts: Date.now() }), t('deleted')), 'ghost tiny carnet-delete')));
      })));

    panel.replaceChildren(
      h('div', { class: 'row between carnet-screen-head' },
        h('div', {}, h('h2', {}, t('screenTitle')), h('p', { class: 'note' }, t('screenSub'))),
        h('button', { type: 'button', class: 'btn ghost tiny carnet-close', 'aria-label': t('close'), onclick: () => closeOverlay(overlay, () => prevFocus?.focus?.()) }, appIcon('x', 18))),
      h('div', { class: 'row wrap carnet-tools' },
        filterSelect,
        btn(t('exportCsv'), () => { exportCsv(list); status = t('exported'); void draw(); }, 'ghost tiny carnet-export'),
        h('label', { class: 'carnet-include' }, includeBox, h('span', {}, t('includeNotes')))),
      status ? h('p', { class: 'note', role: 'status' }, status) : null,
      visible.length ? h('div', { class: 'carnet-days' }, dayBlocks) : h('p', { class: 'carnet-empty note' }, t('empty')));
  }

  await draw();
  return overlay;
}

export async function carnetScreen(nav) {
  const lang = nav?.state?.lang || null;
  const holder = h('div', { class: 'screen' });
  const overlay = await openCarnetScreen({ lang });
  holder.append(overlay);
  return holder;
}

// Ouvre la feuille modale d'édition d'une note déjà enregistrée (utilitaire simple).
export function openCarnetChooserForTest() { return openCarnetChooser({}); }

// Suppression douce directe (utilisée si besoin par les tests ou le hub).
export async function deleteCarnetEntry(id) {
  const list = await readCarnet();
  await writeCarnet(removeEntry(list, id, { ts: Date.now() }));
}
