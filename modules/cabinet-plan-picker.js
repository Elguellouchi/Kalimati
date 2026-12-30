// Fichier : modules/cabinet-plan-picker.js
// Rôle : Lot AA — préparer le plan envoyé à la famille depuis le dossier (choix des objectifs et fiches).
// Version : v10.95 (Lot AA, L AA-03 à L AA-05) ; v11.09 (Lot AM) : ce que l'espace ouvert (Psy ou orthophoniste) ajoute au plan.
// Dépendances : db.js, util.js, languages.js, error-log.js, goals.js, focus-goals.js,
//   tips-cards.js, brief-i18n.js, plan-draft.js, cabinet-plan.js, cabinet-plan-ajout.js, cabinet-espaces.js, section-i18n.js (titres des objectifs).
// API exportée : planPanel, forgetPlanDraft, movePlanDraft.
// État partagé : réglage IndexedDB « cabinetPlanDrafts ». Journal : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-aa.mjs, tools/test-lot-al-a07.mjs, tools/test-relecture-11.11.mjs, tools/e2e/lot-aa-manques.spec.mjs.
// Aucun texte libre : seulement des objectifs, fréquences, lieux et fiches connus.

import * as db from '../db.js';
import { h, dayKey, skeleton, retenir } from './util.js';
import { getDarijaScript } from './languages.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { GOALS, SECTIONS } from './goals.js';
import { FOCUS_FREQ, FOCUS_PLACE, MAX_FOCUS, MAX_PINNED, normalizeFocus, normalizePinned } from './focus-goals.js';
import { TIPS, tipText } from './tips-cards.js';
import { briefT } from './brief-i18n.js';
import { DRAFTS_KEY, normalizeDrafts, draftFor, setDraft, removeDraft, listsForPlan } from './plan-draft.js';
import { sendPlanButton } from './cabinet-plan.js';
import { goalTitle } from './section-i18n.js';
import { ajoutDuPlan } from './cabinet-plan-ajout.js';
import { espaceOuvert } from './cabinet-espaces.js';

function warn(code, error) {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'cabinet-plan-picker.js', sev: 'warn' });
}

function dirOf(lang) {
  if (lang === 'ar') return 'rtl';
  if (lang === 'dr' && getDarijaScript() !== 'latin') return 'rtl';
  return globalThis.document?.documentElement?.dir === 'rtl' ? 'rtl' : 'ltr'; // Lot AM : en arabe, le panneau traduit à l'écran suit le sens de la page
}

const goalById = new Map(GOALS.map((goal) => [goal.id, goal]));
const dayOfStamp = (stamp) => {
  const date = new Date(Number(stamp) || Date.now());
  return Number.isNaN(date.getTime()) ? dayKey() : dayKey(date);
};
const variantOf = (lang, script) => (lang === 'ar' ? 'ar' : (lang === 'dr' ? (script === 'latin' ? 'dr' : 'dr-ar') : 'fr'));

// `langue` : celle de la famille, lue dans sa dernière fiche pour l'orthophoniste (cabinet.js). Elle décide des sons proposés.
export function planPanel({ code, latest = null, lang = 'fr', langue = latest?.ortho?.detail?.langue || null } = {}) {
  const script = getDarijaScript();
  const t = (key, vars) => briefT(key, lang, script, vars);
  const variant = variantOf(lang, script);
  const goalTitleOf = (goalId) => (goalById.has(goalId) ? goalTitle(goalById.get(goalId), lang) : goalId);
  const bodyId = `plan-body-${String(code || 'KALI')}`;
  const state = {
    busy: true,
    error: false,
    draft: null,
    focus: [],
    pinned: [],
    pro: {}, // Lot AM : { psy: …, ortho: … }, les choix de chaque espace
    source: 'none',
    showAll: false,
    message: '',
    saisie: { mot: '', goal: '', freq: FOCUS_FREQ[0], place: 'partout' }, // lot 1 (n° 10) : ce qui est commencé et pas encore ajouté
  };
  let loaded = false;
  let expanded = false;

  // Le bouton d'envoi reste visible même replié : sans feuille ouverte, il reprend la fiche reçue.
  const sendBox = sendPlanButton({
    code, latest, lang,
    getLists: () => (loaded ? { focus: state.focus, pinned: state.pinned, par: espaceOuvert(), pro: state.pro[espaceOuvert()] } : null),
  });
  const body = h('div', { class: 'cab-plan-body', id: bodyId, hidden: true });
  const toggle = h('button', {
    type: 'button', class: 'pro-btn pro-btn--ghost cab-plan-toggle', 'data-lotaa': 'plan-toggle',
    'aria-expanded': 'false', 'aria-controls': bodyId,
    onclick: () => {
      expanded = !expanded;
      body.hidden = !expanded;
      toggle.setAttribute('aria-expanded', String(expanded));
      if (expanded && state.error) void load(); // la mémoire du téléphone n'avait pas répondu : on réessaie
      if (expanded) paint();
    },
  }, t('planPrepare'));

  const section = h('section', { class: 'card-box cab-plan-panel', 'data-lotaa': 'plan-panel', 'data-code': String(code || '') },
    h('div', { class: 'row wrap cab-plan-actions' }, toggle),
    body, sendBox); // Lot AM : on remplit, on garde, puis on envoie : le bouton d'envoi vient après la feuille
  section.dir = dirOf(lang);

  const latestGoalIds = () => {
    const raw = Array.isArray(latest?.goals) ? latest.goals : [];
    const seen = new Set();
    const acquis = (goal) => (goal?.status === 'done' && !goal.consolider ? 1 : 0); // un objectif « à consolider » reste en tête
    const ordered = [...raw].sort((a, b) => acquis(a) - acquis(b));
    const out = [];
    for (const goal of ordered) {
      const id = typeof goal?.id === 'string' ? goal.id : '';
      if (!goalById.has(id) || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
    return out;
  };

  const goalOptions = () => {
    const ficheGoals = latestGoalIds();
    if (ficheGoals.length && !state.showAll) {
      return ficheGoals.map((id) => h('option', { value: id }, `${id} — ${goalTitleOf(id)}`));
    }
    return SECTIONS.map((section) => {
      const goals = GOALS.filter((goal) => goal.id.startsWith(`${section.id}.`));
      if (!goals.length) return null;
      return h('optgroup', { label: `${section.id} — ${section.name}` },
        goals.map((goal) => h('option', { value: goal.id }, `${goal.id} — ${goalTitleOf(goal.id)}`)));
    }).filter(Boolean);
  };

  const removeGoal = (goalId) => {
    state.focus = state.focus.filter((item) => item.goalId !== goalId);
    state.message = '';
    paint();
  };

  const addGoal = (goalId, freq, place) => {
    if (!goalById.has(goalId)) return;
    const exists = state.focus.find((item) => item.goalId === goalId);
    if (!exists && state.focus.length >= MAX_FOCUS) {
      state.message = t('periodFull');
      paint();
      return;
    }
    const item = { goalId, freq, place, since: exists?.since || dayKey(), updatedAt: Date.now() }; // la date de début reste (A21-29)
    const cleaned = normalizeFocus([...state.focus.filter((entry) => entry.goalId !== goalId), item]);
    state.focus = cleaned.filter((entry) => !entry.deleted);
    Object.assign(state.saisie, { goal: '', freq: FOCUS_FREQ[0], place: 'partout' }); // ajouté : la ligne repart à vide
    state.message = '';
    paint();
  };

  const toggleTip = (tipId) => {
    const has = state.pinned.some((item) => item.tipId === tipId);
    if (has) {
      state.pinned = state.pinned.filter((item) => item.tipId !== tipId);
    } else {
      if (state.pinned.length >= MAX_PINNED) {
        state.message = t('tipMax');
        paint();
        return;
      }
      state.pinned = normalizePinned([...state.pinned, { tipId, since: dayKey(), updatedAt: Date.now() }])
        .filter((item) => !item.deleted);
    }
    state.message = '';
    paint();
  };

  // Lot AM : un choix de l'espace ouvert. Le doigt reste où il est : le même bouton reprend la main après le dessin.
  const changerPro = (morceau) => {
    const role = espaceOuvert();
    const cle = document.activeElement?.dataset?.id || document.activeElement?.dataset?.mot || '';
    state.pro = { ...state.pro, [role]: { ...state.pro[role], ...morceau } };
    state.message = '';
    paint();
    if (cle) body.querySelector(`.esp-ajout [data-id="${cle}"]`)?.focus();
  };

  const saveDraft = async () => {
    try {
      // Relu au moment d'écrire : le plan gardé entre-temps pour un autre dossier n'est pas effacé.
      const next = await db.updateSetting(DRAFTS_KEY, (kept) => setDraft(kept, code, { focus: state.focus, pinned: state.pinned, pro: state.pro }, Date.now()));
      const saved = draftFor(next, code);
      if (saved) {
        state.focus = saved.focus;
        state.pinned = saved.pinned;
        state.pro = saved.pro || {};
        state.source = 'draft';
        state.draft = saved;
      }
      state.message = t('planSaved');
    } catch (error) {
      warn('plan_draft_save_failed', error);
      state.message = t('planSaveError');
    }
    paint();
  };

  // Lot AL (A07-23) : remettre les choix de la dernière fiche reçue. Rien n'est gardé tant que l'adulte ne touche pas « Garder ce plan ».
  const fromFiche = () => listsForPlan(null, latest?.brief || null);
  const takeFiche = () => {
    const lists = fromFiche();
    state.focus = lists.focus;
    state.pinned = lists.pinned;
    state.source = lists.source;
    state.message = '';
    paint();
  };

  const paint = () => {
    sendBox.dispatchEvent(new Event('plan-change')); // 11.11 : la note sous « Envoyer » suit chaque choix
    if (state.busy) {
      body.replaceChildren(skeleton(2, t('planPrepare')));
      return;
    }
    if (state.error) {
      body.replaceChildren(h('p', { class: 'note cab-plan-error', role: 'status' }, t('planLoadError')));
      return;
    }
    const sourceText = state.source === 'draft' && state.draft
      ? t('planFromDraft', { day: dayOfStamp(state.draft.updatedAt) })
      : (state.source === 'fiche' ? t('planFromFiche') : '');
    const selected = state.focus.map((item) => {
      const freqSel = h('select', { class: 'cab-plan-freq', 'aria-label': t('periodFreq') },
        FOCUS_FREQ.map((freq) => h('option', { value: freq }, t(`freq_${freq}`))));
      freqSel.value = item.freq;
      freqSel.onchange = () => { item.freq = freqSel.value; sendBox.dispatchEvent(new Event('plan-change')); };
      const placeSel = h('select', { class: 'cab-plan-place', 'aria-label': t('periodPlace') },
        FOCUS_PLACE.map((place) => h('option', { value: place }, t(`place_${place}`))));
      placeSel.value = item.place;
      placeSel.onchange = () => { item.place = placeSel.value; sendBox.dispatchEvent(new Event('plan-change')); };
      return h('div', { class: 'period-row cab-plan-goal', 'data-goal': item.goalId },
        h('div', { class: 'period-row-main' },
          h('span', { class: 'period-sentence' }, `${item.goalId} — ${goalTitleOf(item.goalId)}`)),
        h('div', { class: 'row wrap cab-plan-goal-controls' },
          freqSel, placeSel,
          h('button', {
            type: 'button', class: 'btn ghost tiny cab-plan-remove', 'data-lotaa': 'plan-goal-remove',
            onclick: () => removeGoal(item.goalId),
          }, t('periodRemove'))));
    });

    const goalSel = h('select', { class: 'period-goal-select', 'aria-label': t('periodPick') },
      h('option', { value: '' }, t('periodPick')), ...goalOptions());
    const freqSel = h('select', { class: 'period-freq-select', 'aria-label': t('periodFreq') },
      FOCUS_FREQ.map((freq) => h('option', { value: freq }, t(`freq_${freq}`))));
    const placeSel = h('select', { class: 'period-place-select', 'aria-label': t('periodPlace') },
      FOCUS_PLACE.map((place) => h('option', { value: place }, t(`place_${place}`))));
    // Lot 1 (n° 10) : toucher un conseil ou une aide redessinait tout et vidait l'objectif en train d'être choisi.
    for (const [cle, select] of [['goal', goalSel], ['freq', freqSel], ['place', placeSel]]) {
      retenir(select, state.saisie, cle);
      if (select.selectedIndex < 0) select.value = ''; // l'objectif n'est plus dans la liste montrée
    }
    const picker = h('div', { class: 'period-picker cab-plan-picker' },
      h('label', { class: 'field' }, h('span', {}, t('periodPick')), goalSel),
      h('label', { class: 'field' }, h('span', {}, t('periodFreq')), freqSel),
      h('label', { class: 'field' }, h('span', {}, t('periodPlace')), placeSel),
      h('button', {
        type: 'button', class: 'btn primary period-add', 'data-lotaa': 'plan-goal-add',
        onclick: () => addGoal(goalSel.value, freqSel.value, placeSel.value),
      }, t('periodAdd')));
    const moreBtn = latestGoalIds().length && !state.showAll
      ? h('button', {
        type: 'button', class: 'btn ghost tiny cab-plan-all', 'data-lotaa': 'plan-all-goals',
        onclick: () => { state.showAll = true; paint(); },
      }, t('planAllGoals'))
      : null;

    const tipRows = TIPS.map((tip) => {
      const data = tipText(tip, variant);
      const isPinned = state.pinned.some((item) => item.tipId === tip.id);
      return h('div', { class: 'cab-plan-tip', 'data-tip': tip.id },
        h('span', { class: 'cab-plan-tip-title' }, `${tip.icon} ${data.title}`),
        h('button', {
          type: 'button', class: `btn ghost tiny tip-pin${isPinned ? ' active' : ''}`, 'data-lotaa': 'plan-tip-toggle',
          'data-pin': tip.id, 'aria-pressed': String(isPinned),
          onclick: () => toggleTip(tip.id),
        }, isPinned ? t('tipPinned') : t('tipPin')));
    });

    body.replaceChildren(
      sourceText ? h('p', { class: 'note cab-plan-source', 'data-lotaa': 'plan-source' }, sourceText) : null,
      state.source === 'draft' && fromFiche().source === 'fiche'
        ? h('button', { type: 'button', class: 'btn ghost tiny cab-plan-again', 'data-lotaa': 'plan-fiche-again', onclick: takeFiche }, t('planFicheAgain'))
        : null,
      ajoutDuPlan({ role: espaceOuvert(), pro: state.pro[espaceOuvert()] || {}, changer: changerPro, langue, saisie: state.saisie }), // Lot AM : d'abord ce qui est propre au métier
      h('h4', {}, t('periodTitle')),
      h('div', { class: 'cab-plan-list' }, selected.length
        ? selected
        : [h('p', { class: 'note cab-plan-empty' }, t('noFocus'))]),
      h('p', { class: 'note cab-plan-full' }, t('periodFull')),
      picker,
      moreBtn,
      h('div', { class: 'cab-plan-tips' },
        h('h4', {}, t('tipsTitle')),
        h('p', { class: 'note' }, t('tipMax')),
        h('div', { class: 'cab-plan-tip-list' }, tipRows)),
      state.message ? h('p', { class: 'note cab-plan-status', role: 'status', 'data-lotaa': 'plan-status' }, state.message) : null,
      h('button', {
        type: 'button', class: 'btn primary cab-plan-save', 'data-lotaa': 'plan-save',
        onclick: () => { void saveDraft(); },
      }, t('planSave')));
  };

  async function load() {
    state.busy = true;
    state.error = false;
    try {
      const raw = await db.getSetting(DRAFTS_KEY);
      const draft = draftFor(raw, code);
      const lists = listsForPlan(draft, latest?.brief || null);
      state.focus = lists.focus;
      state.pinned = lists.pinned;
      state.source = lists.source;
      state.draft = lists.source === 'draft' ? draft : null;
      state.pro = draft?.pro || {};
      state.busy = false;
      loaded = true;
      if (expanded) paint(); else sendBox.dispatchEvent(new Event('plan-change'));
    } catch (error) {
      warn('plan_draft_read_failed', error);
      state.busy = false;
      state.error = true;
      loaded = false;
      if (expanded) paint();
    }
  }
  paint();
  void load();
  // Lot AM : l'autre espace vient de s'ouvrir. Lot 1 (n° 19) : « Plan préparé… » et « Plan gardé… » parlaient du plan de l'autre professionnel.
  section.addEventListener('espace-change', () => {
    state.message = '';
    if (!state.busy && !state.error) paint(); else sendBox.dispatchEvent(new Event('plan-change'));
  });

  return section;
}

// 11.07 (réponse 67) : un dossier change de code (deux enfants avaient le même) ; son plan en préparation le suit.
export async function movePlanDraft(from, to) {
  try {
    await db.updateSetting(DRAFTS_KEY, (kept) => {
      const draft = draftFor(normalizeDrafts(kept), from);
      return draft ? removeDraft(setDraft(kept, to, draft, draft.updatedAt), from) : undefined;
    });
  } catch (error) {
    warn('plan_draft_move_failed', error);
  }
}

export async function forgetPlanDraft(code) {
  try {
    // Lot AL (T06-07) : relu et réécrit d'un seul coup ; le plan gardé au même instant pour un autre dossier n'est pas perdu.
    await db.updateSetting(DRAFTS_KEY, (kept) => (draftFor(normalizeDrafts(kept), code) ? removeDraft(kept, code) : undefined));
  } catch (error) {
    warn('plan_draft_forget_failed', error);
  }
}
