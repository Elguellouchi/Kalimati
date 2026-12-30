// Fichier : modules/carnet-ui.js
// Rôle : Lot X — interface du carnet du jour : bouton « ＋ Noter » (2 touches), repères, écran 14 jours, CSV.
// Version : v10.93 (Lot X, L X-01, L X-02, L X-04, L X-15, L X-17).
// Dépendances : db.js, deux-touchers.js, util.js, ui-icons.js, languages.js, section-i18n.js, error-log.js, carnet.js, carnet-i18n.js,
//   aba.js (clinic, lecture seule), ex-abc.js (csvCell).
// API exportée : fenetreAdulte, carnetQuickButton, openCarnetChooser, openCarnetScreen.
// État partagé : réglages IndexedDB « carnetJour » (lu/écrit uniquement ici et dans la synchro) et « carnetWho » (qui note).
// Journal erreurs : LOG_TYPES.JS_RUNTIME, sans donnée personnelle (jamais le texte de la note).
// Tests : tools/test-lot-al-a21.mjs, tools/e2e/lot-x-outils-pro.spec.mjs.

import * as db from '../db.js';
import { sansDoubleToucher } from './deux-touchers.js';
import { h, btn, uid, dayKey, addDays } from './util.js';
import { appIcon } from './ui-icons.js';
import { getDarijaScript } from './languages.js';
import { langueEcran } from './section-i18n.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { CARNET_KEY, CARNET_TAGS, CARNET_MARKS, addEntry, noteEntry, removeEntry, normalizeCarnet, isCarnetMark } from './carnet.js';
import { carnetT } from './carnet-i18n.js';
import { clinic } from './aba.js';
import { csvCell } from './ex-abc.js';
import { fermerAvecLeCadenas } from './cadenas-referme.js'; // Lot 1 (1.e)

const MAX_DAYS_BACK = 120;
const RECENT_DAYS = 14;
const NOTE_MAX = 140;
const WHO_IDS = ['parents', 'psy', 'ortho', 'teacher', 'doctor', 'other']; // Lot AL (A06-50) : le carnet de l'orthophoniste s'ouvrait sur « Papa / Maman »
// Lot AL (A21-12) : « Qui note ? » du carnet a son propre réglage. Avant, « Santé » changeait aussi l'adulte noté dans tous les jeux.
const WHO_KEY = 'carnetWho';

function warn(code, error) {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'carnet-ui.js', sev: 'warn' });
}

async function resolveLang(fallback = null) {
  if (fallback && ['fr', 'dr', 'ar'].includes(fallback)) return fallback;
  try {
    const raw = await db.getSetting('lang');
    if (['fr', 'dr', 'ar'].includes(raw)) return raw;
  } catch (error) { warn('carnet_lang_failed', error); }
  return langueEcran('fr');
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

// Pour afficher seulement. null = le téléphone n'a pas pu lire : l'écran le dit, et ne montre jamais un carnet vide à la place.
async function readCarnet() {
  try {
    return normalizeCarnet(await db.getSetting(CARNET_KEY));
  } catch (error) {
    warn('carnet_read_failed', error);
    return null;
  }
}

// Lot AL (A21-01) : lecture et écriture d'un seul bloc. Si la lecture rate, rien n'est écrit : le carnet reste entier.
// Rend la nouvelle liste, ou null si rien n'a été enregistré (l'écran doit alors le dire).
async function changeCarnet(change) {
  try {
    return await db.updateSetting(CARNET_KEY, (saved) => change(normalizeCarnet(saved)));
  } catch (error) {
    warn('carnet_save_failed', error);
    return null;
  }
}

async function readWho() {
  try {
    const saved = await db.getSetting(WHO_KEY);
    if (WHO_IDS.includes(saved)) return saved;
  } catch (error) { warn('carnet_who_read_failed', error); }
  return WHO_IDS.includes(clinic.intervenant) ? clinic.intervenant : 'parents';
}

const cleanWord = (input) => input.value.trim().slice(0, NOTE_MAX);

// Le mot va toujours sur SA note (A21-02). Si elle a été retirée entre-temps sur l'autre téléphone, il est gardé dans une note à part.
function writeWord(list, { id, tag, day, who }, text) {
  const ts = Date.now();
  const spare = `${id}-b`;
  return noteEntry(list, id, text, { ts }) || noteEntry(list, spare, text, { ts })
    || (text ? addEntry(list, { id: spare, tag, who, note: text }, { day, ts }) : list);
}

// Lot AL (A21-40) : une fenêtre d'adulte (carnet, objectifs, fiches). Deux touchers n'en ouvrent qu'une, Échap la ferme.
// `avantFermer()` garde ce qui est encore tapé ; s'il rend false, la fenêtre reste ouverte une fois pour montrer le message.
// Rend { overlay, close, quitter, deja } : close() ferme tout de suite, quitter() garde d'abord la saisie. `deja` : rien à dessiner (déjà ouverte, ou cadenas fermé).
export function fenetreAdulte({ cls, nom, label, lang, avantFermer = null, surFond = true }) {
  const existing = document.querySelector(`[data-fenetre="${nom}"]`);
  if (existing) {
    existing.querySelector('button, select, input')?.focus?.();
    return { overlay: existing, close: () => existing.remove(), quitter: () => existing.remove(), deja: true };
  }
  const prevFocus = document.activeElement;
  const overlay = h('div', { class: cls, role: 'dialog', 'aria-modal': 'true', 'aria-label': label, dir: dirOf(lang), 'data-fenetre': nom });
  sansDoubleToucher(overlay); // Lot 1 (T2) : le 2e toucher d'un double toucher sur « ＋ Noter » écrivait une note
  // 11.11 : la langue est lue avant d'ouvrir. Si le cadenas s'est refermé pendant ce temps, l'écran est à l'enfant : rien ne s'ouvre.
  if (!document.body.classList.contains('parent')) return { overlay, close: () => {}, quitter: () => {}, deja: true };
  let refused = false;
  const onHide = () => { if (document.hidden && avantFermer) void avantFermer(); }; // application quittée : le mot tapé est gardé
  let sansCadenas = () => {};
  const close = () => {
    sansCadenas();
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onHide);
    if (!overlay.isConnected) return;
    overlay.remove();
    prevFocus?.focus?.();
  };
  const quitter = async () => {
    if (avantFermer && !refused && await avantFermer() === false) { refused = true; return; }
    close();
  };
  function onKey(event) {
    if (!overlay.isConnected) { close(); return; }
    if (event.key !== 'Escape' || event.isComposing) return;
    if ([...document.querySelectorAll('[data-fenetre], .brief-overlay')].at(-1) !== overlay) return; // seule la fenêtre du dessus se ferme
    event.preventDefault();
    void quitter();
  }
  if (surFond) overlay.addEventListener('click', (event) => { if (event.target === overlay) void quitter(); });
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onHide);
  document.body.append(overlay);
  // Lot 1 (1.e) : le cadenas se referme, la fenêtre aussi ; le mot tapé est gardé d'abord.
  sansCadenas = fermerAvecLeCadenas(() => { if (avantFermer) void avantFermer(); close(); });
  return { overlay, close, quitter, deja: false };
}

// ---------- Choix « ＋ Noter » : 2 touches, hors ligne ----------
export function openCarnetChooser({ onDone = null, lang = null } = {}) {
  let garder = null; // le mot tapé et pas encore enregistré
  const { overlay, close, quitter, deja } = fenetreAdulte({
    cls: 'carnet-overlay', nom: 'carnet-choix', label: 'Carnet', lang: 'fr', avantFermer: () => (garder ? garder() : true),
  });
  if (deja) return;
  const script = getDarijaScript();
  let currentLang = lang || 'fr';
  let who = 'parents';
  let busy = false;
  const t = (key, vars) => carnetT(key, currentLang, script, vars);
  const panel = h('div', { class: 'carnet-panel' });
  overlay.append(panel);
  const closeButton = () => h('button', { type: 'button', class: 'btn ghost tiny carnet-close', 'aria-label': t('close'), onclick: () => { void quitter(); } }, appIcon('x', 18));

  // Rend l'identifiant de la note écrite, ou null si le téléphone n'a rien gardé (A21-02).
  async function persist(entry) {
    const id = uid('c');
    const next = await changeCarnet((list) => addEntry(list, { ...entry, id, who }, { day: entry.day || dayKey(), ts: Date.now() }));
    if (!next) return null;
    if (onDone) onDone(next);
    return id;
  }

  async function saveTag(tag) {
    if (isCarnetMark(tag)) { renderMarkDate(tag); return; }
    if (busy || garder) return; // un double toucher n'écrit qu'une note (A21-27)
    busy = true;
    const id = await persist({ tag });
    busy = false;
    if (id) renderSaved(tag, id);
    else panel.replaceChildren(buildChooser(t('notSaved')));
  }

  function renderWho() {
    return h('div', { class: 'row wrap carnet-who', role: 'group', 'aria-label': t('whoLabel') },
      h('span', { class: 'note' }, t('whoLabel')),
      WHO_IDS.map((id) => h('button', {
        type: 'button', class: `btn ghost tiny carnet-who-btn${who === id ? ' active' : ''}`,
        'aria-pressed': String(who === id), 'data-who': id,
        onclick: () => {
          who = id;
          db.setSetting(WHO_KEY, id).catch((error) => warn('carnet_who_save_failed', error));
          panel.replaceChildren(buildChooser());
        },
      }, labelForWho(id, currentLang, script))));
  }

  function buildChooser(message = '') {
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
        closeButton()),
      message ? h('p', { class: 'note', role: 'alert' }, message) : null,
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
    const alert = h('p', { class: 'note', role: 'alert' });
    panel.replaceChildren(h('div', { class: 'carnet-chooser' },
      h('h3', {}, t('markDateTitle')),
      h('p', { class: 'carnet-mark-title' }, labelForMark(tag, currentLang, script)),
      h('label', { class: 'carnet-field' }, h('span', {}, t('dayLabel')), input),
      h('p', { class: 'note' }, t('maxDays')),
      alert,
      h('div', { class: 'row wrap' },
        btn(t('today'), () => { input.value = today; }, 'ghost tiny carnet-date-today'),
        btn(t('pastDay'), () => { input.focus(); if (input.showPicker) { try { input.showPicker(); } catch (error) { warn('carnet_picker_failed', error); } } }, 'ghost tiny')),
      h('div', { class: 'row wrap' },
        btn(t('confirm'), async () => {
          if (busy) return;
          // Lot AL (A21-09) : une date vide ou hors limites n'est plus remplacée en silence par aujourd'hui.
          if (!input.value || input.value > today || input.value < oldest) { alert.textContent = t('dayRefused'); return; }
          busy = true;
          const id = await persist({ tag, day: input.value });
          busy = false;
          if (id) renderSaved(tag, id, input.value);
          else alert.textContent = t('notSaved');
        }, 'primary carnet-confirm'),
        btn(t('cancel'), () => panel.replaceChildren(buildChooser()), 'ghost carnet-cancel'))));
    input.focus?.();
  }

  function renderSaved(tag, id, day = dayKey()) {
    const noteInput = h('input', { type: 'text', maxlength: NOTE_MAX, class: 'carnet-note-input', 'aria-label': t('notePlaceholder'), placeholder: t('notePlaceholder') });
    const alert = h('p', { class: 'note', role: 'alert' });
    let kept = '';
    garder = async () => {
      const text = cleanWord(noteInput);
      if (!text || text === kept) return true;
      const next = await changeCarnet((list) => writeWord(list, { id, tag, day, who }, text));
      if (!next) { alert.textContent = t('notSaved'); return false; }
      kept = text;
      if (onDone) onDone(next);
      return true;
    };
    const saveNote = async () => {
      if (busy) return;
      busy = true;
      const ok = await garder();
      busy = false;
      if (ok) close();
    };
    panel.replaceChildren(h('div', { class: 'carnet-chooser carnet-saved' },
      h('p', { class: 'carnet-saved-line', role: 'status' }, `${t('saved')} ${labelForAny(tag, currentLang, script)}`),
      h('label', { class: 'carnet-field' }, h('span', {}, t('addWord')), noteInput),
      h('p', { class: 'note' }, t('noteMax')),
      alert,
      h('div', { class: 'row wrap' },
        btn(t('saveNote'), () => { void saveNote(); }, 'primary carnet-save-note'),
        btn(t('skip'), close, 'ghost carnet-skip')),
      tag === 'moment_difficile' ? btn(t('abcLink'), async () => {
        if (!await garder()) return;
        close();
        window.dispatchEvent(new CustomEvent('kalimati-open-abc'));
      }, 'ghost carnet-abc-link') : null));
    noteInput.focus?.();
  }

  panel.append(h('p', { class: 'note' }, '…'));
  Promise.all([resolveLang(lang), readWho()]).then(([found, savedWho]) => {
    currentLang = found;
    who = savedWho;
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
    }).catch((error) => warn('carnet_button_lang_failed', error));
  } else {
    button.dir = dirOf(currentLang);
  }
  return button;
}

// ---------- Écran « Carnet du jour » : 14 jours, 120 jours ou tout le carnet ----------
const byTime = (a, b) => (a.day === b.day ? (Number(a.ts) || 0) - (Number(b.ts) || 0) : (a.day < b.day ? -1 : 1));

export async function openCarnetScreen({ lang = null, onChanged = null } = {}) {
  const currentLang = await resolveLang(lang);
  const script = getDarijaScript();
  const t = (key, vars) => carnetT(key, currentLang, script, vars);
  let editing = null; // { entry, value, before } : le mot en cours de modification
  const { overlay, quitter, deja } = fenetreAdulte({
    cls: 'carnet-overlay', nom: 'carnet-ecran', label: t('screenTitle'), lang: currentLang, surFond: false, avantFermer: () => garderMot(),
  });
  if (deja) return overlay;
  const panel = h('div', { class: 'carnet-screen' });
  overlay.append(panel);
  let filter = 'all';
  let period = String(RECENT_DAYS);
  let includeNotes = false;
  let retireLe = 0;
  const statusLine = h('p', { class: 'note', role: 'status', hidden: true });
  const say = (text) => { statusLine.textContent = text; statusLine.hidden = !text; };

  // Lot AL (A21-10) : les notes de la période choisie, et toujours les changements des 120 derniers jours
  // (ils sont sur les graphiques : l'adulte doit pouvoir les corriger ou les retirer).
  const visibleOf = (list) => {
    const today = dayKey();
    const from = period === 'all' ? '' : addDays(today, 1 - Number(period));
    const marksFrom = period === 'all' ? '' : addDays(today, -MAX_DAYS_BACK);
    return list
      .filter((item) => !item.deleted && (item.day >= from || (isCarnetMark(item.tag) && item.day >= marksFrom)))
      .filter((item) => (filter === 'all' ? true : filter === 'marks' ? isCarnetMark(item.tag) : item.tag === filter));
  };

  function exportCsv(list) {
    const header = [t('csvDate'), t('csvElement'), t('csvType'), t('csvWho')];
    if (includeNotes) header.push(t('csvNote'));
    const lines = [header.map(csvCell).join(';')];
    for (const item of visibleOf(list).sort(byTime)) {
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
    const link = h('a', { href: url, download: `kalimati-carnet-${dayKey()}.csv` });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 120000); // le parent peut répondre tard à « Télécharger ? » (A04-40)
  }

  // Rend true si le carnet est bien enregistré. Sinon le message reste et rien ne change à l'écran (le mot tapé non plus).
  async function saveAndDraw(mutator, message) {
    const next = await changeCarnet(mutator);
    if (!next) { say(t('notSaved')); return false; }
    say(message);
    if (onChanged) onChanged(next);
    await draw();
    return true;
  }

  // Le mot tapé et pas encore enregistré est gardé quand la fenêtre se ferme ou quand l'application passe derrière.
  // Un mot effacé ne l'est jamais tout seul : il faut toucher « Enregistrer ».
  async function garderMot() {
    const current = editing;
    const text = current?.value.trim() || '';
    if (!text || text === current.before) return true;
    const next = await changeCarnet((list) => writeWord(list, current.entry, text));
    if (!next) { say(t('notSaved')); return false; }
    current.before = text;
    if (onChanged) onChanged(next);
    return true;
  }

  function entryRow(entry) {
    const isEditing = editing?.entry.id === entry.id;
    const noteInput = isEditing ? h('input', {
      type: 'text', maxlength: NOTE_MAX, value: editing.value, class: 'carnet-edit-input', 'aria-label': t('notePlaceholder'),
      oninput: (event) => { if (editing) editing.value = event.target.value; },
    }) : null;
    return h('div', { class: `carnet-entry${isCarnetMark(entry.tag) ? ' carnet-entry--mark' : ''}`, 'data-carnet-id': entry.id, 'data-tag': entry.tag },
      h('div', { class: 'carnet-entry-main' },
        h('b', { class: 'carnet-entry-tag' }, labelForAny(entry.tag, currentLang, script)),
        h('small', { class: 'carnet-entry-who' }, t('notedBy', { who: labelForWho(entry.who, currentLang, script) })),
        entry.note && !isEditing ? h('p', { class: 'carnet-entry-note', translate: 'no' }, entry.note) : null),
      isEditing ? h('div', { class: 'row wrap carnet-entry-edit' },
        noteInput,
        btn(t('save'), async () => {
          const current = editing;
          if (!current) return;
          editing = null;
          const ok = await saveAndDraw((list) => writeWord(list, entry, cleanWord(noteInput)), t('changed'));
          if (!ok) editing = current; // rien n'est écrit : la case reste ouverte avec le mot
        }, 'primary tiny carnet-save-edit'),
        btn(t('cancel'), () => { editing = null; void draw(); }, 'ghost tiny')) : h('div', { class: 'row wrap carnet-entry-actions' },
        btn(t('edit'), async () => {
          if (!await garderMot()) return; // un autre mot était en cours : il est gardé avant de passer à celui-ci
          editing = { entry, value: entry.note || '', before: entry.note || '' };
          void draw();
        }, 'ghost tiny carnet-edit'),
        btn(t('delete'), () => {
          if (Date.now() - retireLe < 700) return; // le 2e toucher d'un double toucher tombait sur la note suivante, remontée à la même place
          retireLe = Date.now();
          void saveAndDraw((list) => removeEntry(list, entry.id, { ts: Date.now() }), t('deleted'));
        }, 'ghost tiny carnet-delete')));
  }

  async function draw() {
    const list = await readCarnet();
    const visible = visibleOf(list || []).sort((a, b) => (a.day === b.day ? byTime(b, a) : (a.day < b.day ? 1 : -1)));
    const byDay = new Map();
    for (const item of visible) {
      if (!byDay.has(item.day)) byDay.set(item.day, []);
      byDay.get(item.day).push(item);
    }
    const filterSelect = h('select', { class: 'carnet-filter', 'aria-label': t('filterLabel'), onchange: (event) => { filter = event.target.value; void draw(); } },
      h('option', { value: 'all' }, t('filterAll')),
      h('option', { value: 'marks' }, t('filterMarks')),
      ...CARNET_TAGS.map((tag) => h('option', { value: tag }, labelForTag(tag, currentLang, script))),
      ...CARNET_MARKS.map((mark) => h('option', { value: mark }, labelForMark(mark, currentLang, script))));
    filterSelect.value = filter; // Lot AL (A21-08) : la liste montre le vrai choix, « Tous » et « Changements » compris
    const periodSelect = h('select', { class: 'carnet-date carnet-period', 'aria-label': t('periodLabel'), onchange: (event) => { period = event.target.value; void draw(); } },
      h('option', { value: String(RECENT_DAYS) }, t('period14')),
      h('option', { value: String(MAX_DAYS_BACK) }, t('period120')),
      h('option', { value: 'all' }, t('periodAll')));
    periodSelect.value = period;
    const includeBox = h('input', { type: 'checkbox', class: 'carnet-include-notes', onchange: (event) => { includeNotes = Boolean(event.target.checked); } });
    includeBox.checked = includeNotes;
    const emptyText = !list ? t('loadError') : (filter !== 'all' ? t('emptyFilter') : (period === String(RECENT_DAYS) ? t('empty') : t('emptyAll')));

    panel.replaceChildren(
      h('div', { class: 'row between carnet-screen-head' },
        h('div', {}, h('h2', {}, t('screenTitle')), h('p', { class: 'note' }, t(period === String(RECENT_DAYS) ? 'screenSub' : (period === 'all' ? 'screenSubAll' : 'screenSub120')))),
        h('button', { type: 'button', class: 'btn ghost tiny carnet-close', 'aria-label': t('close'), onclick: () => { void quitter(); } }, appIcon('x', 18))),
      h('div', { class: 'row wrap carnet-tools' },
        filterSelect,
        periodSelect,
        list ? btn(t('exportCsv'), () => { exportCsv(list); say(t('exported')); }, 'ghost tiny carnet-export') : null,
        h('label', { class: 'carnet-include' }, includeBox, h('span', {}, t('includeNotes')))),
      statusLine,
      visible.length
        ? h('div', { class: 'carnet-days' }, [...byDay.entries()].map(([day, entries]) => h('section', { class: 'carnet-day', 'data-day': day }, h('h4', {}, day), entries.map(entryRow))))
        : h('p', { class: 'carnet-empty note' }, emptyText));
  }

  await draw();
  return overlay;
}
