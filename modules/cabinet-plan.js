// Fichier : modules/cabinet-plan.js
// Rôle : Lot X — envoyer un plan depuis le cabinet et recevoir/appliquer un plan côté famille.
// Version : v10.93 (Lot X, L X-14, L X-15, L X-17) ; v11.09 (Lot AM) : plan du psychologue et plan de l'orthophoniste côte à côte.
// Dépendances : db.js, util.js, languages.js, error-log.js, backup.js (deliverBackup), focus-goals.js, plan-file.js,
//   tips-cards.js, fichier-recu.js, brief-i18n.js, section-i18n.js (titres des objectifs), deux-touchers.js, ecran-arabe.js, plan-pro.js, plan-famille.js, mots-connus.js.
// API exportée : sendPlanButton, planImportBox.
// État partagé : réglages IndexedDB « focusGoals » et « pinnedTips ».
// Journal erreurs : LOG_TYPES.JS_RUNTIME, sans donnée personnelle.
// Tests : tools/test-lot-x.mjs, tools/test-lot-al-a07.mjs, tools/test-relecture-11.11.mjs, tools/e2e/lot-x-outils-pro.spec.mjs.

import * as db from '../db.js';
import { h, dayKey, mettreEnVue } from './util.js';
import { lignesDonne } from './fichier-donne.js'; // Lot 1 (1.f)
import { TYPES_ACCEPTES, expliquer, montrerLignes } from './fichier-recu.js'; // Lot 1 (1.b)
import { getDarijaScript } from './languages.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { deliverBackup } from '../backup.js';
import { FOCUS_KEY, PINNED_KEY, activeFocus, activePinned } from './focus-goals.js';
import { PLAN_VERSION_PRO, buildPlan, readPlan, planFileName, roleDuNom, applyPlanLists } from './plan-file.js';
import { tipById, tipText } from './tips-cards.js';
import { briefT } from './brief-i18n.js';
import { GOALS } from './goals.js';
import { goalTitle } from './section-i18n.js';
import { deuxTouchers } from './deux-touchers.js';
import { arabicText } from './ecran-arabe.js';
import { PRO_PLANS_KEY, jourDeReception, normalizePlansPro, planProT, planProVide } from './plan-pro.js';
import { ROLES_PRO } from './fiche-detail.js';
import { garderPlanPro, lignesDuPlan } from './plan-famille.js';
import { chargerMotsConnus } from './mots-connus.js';

const PLAN_MAX_BYTES = 65536; // un plan fait moins de 2 Ko : un fichier énorme n'est pas un plan (A18-09)
const CODE_IN_NAME = /KALI-[A-HJ-NP-Z2-9]{4}/;

function warn(code, error) {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'cabinet-plan.js', sev: 'warn' });
}

async function resolveLang(fallback = null) {
  if (fallback && ['fr', 'dr', 'ar'].includes(fallback)) return fallback;
  try {
    const raw = await db.getSetting('lang');
    if (['fr', 'dr', 'ar'].includes(raw)) return raw;
  } catch (error) { warn('plan_lang_failed', error); }
  return 'fr';
}

function dirOf(lang) {
  if (lang === 'ar') return 'rtl';
  if (lang === 'dr' && getDarijaScript() !== 'latin') return 'rtl';
  return 'ltr';
}

const goalTitleOf = (goalId, lang) => { const goal = GOALS.find((one) => one.id === goalId); return goal ? goalTitle(goal, lang) : goalId; };

function announcePlanChange() {
  try { window.dispatchEvent(new CustomEvent('kalimati-period-changed')); } catch (error) { warn('plan_announce_failed', error); }
}

function tipTitleOf(tipId, lang, script) {
  const tip = tipById(tipId);
  if (!tip) return tipId;
  const variant = lang === 'ar' ? 'ar' : (lang === 'dr' ? (script === 'latin' ? 'dr' : 'dr-ar') : 'fr');
  return `${tip.icon} ${tipText(tip, variant).title}`;
}

// ---------- Cabinet : bouton « Envoyer un plan à la famille » ----------
// Lot AA (L AA-04) : getLists permet au panneau de préparation de fournir les choix gardés ;
// sans cette option, le bouton reprend exactement les choix de la dernière fiche reçue.
export function sendPlanButton({ code, latest = null, lang = 'fr', onStatus = null, getLists = null } = {}) {
  const t = (key, vars) => briefT(key, lang, getDarijaScript(), vars);
  const status = h('p', { class: 'note plan-status', role: 'status' });
  const report = (text) => { status.textContent = text; if (onStatus) onStatus(text); };
  // Ce qui partirait maintenant. Lot AM : `par` = l'espace ouvert (psy ou ortho), `pro` = ce que ce professionnel ajoute.
  const choix = () => {
    const lists = typeof getLists === 'function' ? getLists() : null;
    if (lists && typeof lists === 'object') {
      return { focus: Array.isArray(lists.focus) ? lists.focus : [], pinned: Array.isArray(lists.pinned) ? lists.pinned : [], par: lists.par || null, pro: lists.pro || null };
    }
    const brief = latest?.brief || null;
    return { focus: Array.isArray(brief?.focus) ? brief.focus : [], pinned: Array.isArray(brief?.pinned) ? brief.pinned : [], par: null, pro: null };
  };
  const envoyer = async ({ court = false } = {}) => {
    const { focus, pinned, par, pro } = choix();
    if (!focus.length && !pinned.length && planProVide(par, pro)) { report(t('planNoGoal')); return; }
    try {
      const day = dayKey();
      const plan = buildPlan({ focus, pinned, day, par, pro: court ? null : pro });
      const name = planFileName(code, day, par);
      const file = new File([JSON.stringify(plan, null, 2)], name, { type: 'application/json;charset=utf-8' });
      const outcome = await deliverBackup(file, { title: arabicText('Plan Kalimati') }); // A07-51 : plus « Sauvegarde Kalimati »
      if (outcome === 'downloaded') montrerLignes(status, lignesDonne(name, 'donne_a_envoyer')); // Lot 1 (1.f)
      else report(outcome === 'cancelled' ? '' : t('planSent'));
    } catch (error) {
      warn('plan_send_failed', error);
      report(t('planSendError'));
    }
  };
  const button = h('button', { type: 'button', class: 'pro-btn pro-btn--ghost cab-plan-send', 'data-lotx': 'plan-send', onclick: () => envoyer() }, t('planSend'));
  // 11.11 : l'application iPhone en 11.07 refuse ce plan (« pas un plan Kalimati valide »), et elle ne peut plus être changée.
  // Le professionnel est donc prévenu ici, et peut envoyer un plan plus court que toutes les versions ouvrent.
  const court = h('button', { type: 'button', class: 'btn ghost tiny cab-plan-court', onclick: () => envoyer({ court: true }) }, t('planShort'));
  const note = h('div', { class: 'cab-plan-version', hidden: true }, h('p', { class: 'note' }, t('planVersion')), court);
  const box = h('div', { class: 'cab-plan-box' }, button, note, status);
  const relire = () => {
    const { focus, pinned, par, pro } = choix();
    let demande = false;
    try { demande = buildPlan({ focus, pinned, day: dayKey(), par, pro }).v === PLAN_VERSION_PRO; } catch (error) { warn('plan_note_failed', error); }
    note.hidden = !demande;
    court.hidden = !(focus.length || pinned.length);
  };
  box.addEventListener('plan-change', () => { report(''); relire(); }); // lot 1 (n° 19) : le message parlait du plan d'avant ce changement ; le panneau de préparation prévient à chaque choix
  relire();
  return box;
}

// ---------- Famille (hub parent) : « J'ai reçu un plan » ----------
export function planImportBox({ lang = null, onChanged = null } = {}) {
  let currentLang = lang || 'fr';
  const t = (key, vars) => briefT(key, currentLang, getDarijaScript(), vars);
  const status = h('p', { class: 'note plan-status', role: 'status' });
  const preview = h('div', { class: 'plan-preview' });
  const input = h('input', { type: 'file', accept: TYPES_ACCEPTES, class: 'plan-file-input', 'aria-label': briefT('planFileLabel', currentLang, getDarijaScript()) });
  input.hidden = true;
  let pending = null;

  const clearPreview = () => { pending = null; preview.replaceChildren(); };
  // Lot 1 (1.d) : l'aperçu est long. Quand il se referme, la page remonte et le message restait caché sous la barre du haut.
  const dire = (texte) => { status.textContent = texte; mettreEnVue(status); };

  // Lot AL (A21-01, A21-03) : lire et écrire d'un bloc. Avant, une lecture ratée passait pour « aucun objectif ».
  // Lot AM : `toutGarder` = la famille ajoute ce plan sans retirer ce qui est déjà là (par exemple le plan de l'autre professionnel).
  const apply = async (toutGarder = false) => {
    if (!pending) return;
    const { plan, par, garder } = pending;
    const ts = Date.now();
    const avant = { focus: [], pinned: [] }; // 11.11 : ce qui était en cours juste avant ce plan, pour savoir de qui vient chaque objectif
    try {
      await db.updateSetting(FOCUS_KEY, (local) => { avant.focus = activeFocus(local).map((item) => item.goalId); return applyPlanLists(local, [], plan, { ts, garder: toutGarder ? 'tout' : garder }).focus; });
      await db.updateSetting(PINNED_KEY, (local) => { avant.pinned = activePinned(local).map((item) => item.tipId); return applyPlanLists([], local, plan, { ts, garder: toutGarder ? 'tout' : garder }).pinned; });
      if (par) await garderPlanPro(plan, { par, avant });
      clearPreview();
      dire(t('planApplied'));
      announcePlanChange();
      if (onChanged) onChanged();
    } catch (error) {
      warn('plan_apply_failed', error);
      dire(t('planApplyError'));
    }
  };

  // Ce que l'adulte doit savoir avant de toucher « Appliquer » : ce que le plan enlève (A18-18), et s'il est pour un autre enfant (A18-19).
  const examine = async (plan, fileName) => {
    const [localFocus, localPinned, therapistCode, ownCode, plansPro] = await db.getSettings([FOCUS_KEY, PINNED_KEY, 'followupTherapistCode', 'followupCode', PRO_PLANS_KEY]);
    // Lot AM : le plan de l'orthophoniste ne retire plus les objectifs venus du psychologue, et l'inverse.
    // 11.11 : un plan d'objectifs seuls dit qui l'envoie dans son nom ; sans ce nom, il est lu comme avant.
    const par = plan.par || roleDuNom(fileName);
    const gardes = normalizePlansPro(plansPro);
    const autre = par ? gardes[ROLES_PRO.find((role) => role !== par)] : null;
    const garder = autre ? { focus: autre.focus, pinned: autre.pinned } : null;
    const sortants = (choix) => {
      const next = applyPlanLists(localFocus, localPinned, plan, { ts: Date.now(), garder: choix });
      const goals = new Set(activeFocus(next.focus).map((item) => item.goalId));
      const tips = new Set(activePinned(next.pinned).map((item) => item.tipId));
      return {
        goalsOut: activeFocus(localFocus).map((item) => item.goalId).filter((id) => !goals.has(id)),
        tipsOut: activePinned(localPinned).map((item) => item.tipId).filter((id) => !tips.has(id)),
      };
    };
    const { goalsOut, tipsOut } = sortants(garder);
    const sansPerte = sortants('tout');
    return {
      plan, par, garder, goalsOut, tipsOut,
      recu: par ? jourDeReception(gardes[par], plan, par, dayKey()) : null, // les 14 jours partent d'aujourd'hui, pas du jour où le plan a été préparé
      peutToutGarder: Boolean(goalsOut.length || tipsOut.length) && !sansPerte.goalsOut.length && !sansPerte.tipsOut.length,
      mots: plan.pro?.mots ? await chargerMotsConnus() : null,
      planCode: (CODE_IN_NAME.exec(String(fileName || '').toUpperCase())?.[0] || '').replace('KALI-XXXX', ''), // XXXX : nom de secours, pas un code
      childCode: therapistCode || ownCode || '',
    };
  };

  const drawPreview = () => {
    const { plan, par, recu, goalsOut, tipsOut, planCode, childCode, mots, peutToutGarder } = pending;
    const lignes = plan.par ? lignesDuPlan({ role: plan.par, day: plan.day, recu, pro: plan.pro }, { lang: currentLang, mots }) : [];
    const script = getDarijaScript();
    const removed = [...goalsOut.map((id) => goalTitleOf(id, currentLang)), ...tipsOut.map((id) => tipTitleOf(id, currentLang, script))];
    const otherChild = Boolean(planCode && childCode && planCode !== childCode);
    const guard = deuxTouchers();
    const applyBtn = h('button', {
      type: 'button', class: 'btn primary plan-apply',
      onclick: () => {
        const ask = (text) => () => { applyBtn.textContent = text; };
        if (otherChild && !guard.confirme({ montrer: ask(t('planApplyAnyway')), cacher: ask(t('planApply')) })) return;
        void apply();
      },
    }, t('planApply'));
    // Pas proposé quand le plan semble être pour un autre enfant : une seule question à la fois.
    const addBtn = peutToutGarder && !otherChild
      ? h('button', { type: 'button', class: 'btn ghost plan-add', onclick: () => apply(true) }, planProT('ajouter', currentLang, script)) : null;
    const focusRows = plan.focus.length
      ? plan.focus.map((item) => h('li', {}, briefT('periodSentence', currentLang, script, {
        goal: goalTitleOf(item.goalId, currentLang),
        freq: briefT(`freq_${item.freq}`, currentLang, script),
        place: briefT(`place_${item.place}`, currentLang, script),
      })))
      : [h('li', { class: 'note' }, briefT('noFocus', currentLang, script))];
    preview.replaceChildren(
      h('h4', {}, briefT('planReceiveTitle', currentLang, script)),
      h('p', { class: 'note' }, briefT('planFrom', currentLang, script, { day: plan.day })),
      par ? h('div', { class: 'plan-preview-pro', 'data-role': par }, h('p', { class: 'plan-pro-cle' }, planProT(`titre_${par}`, currentLang, script)), lignes.length ? h('ul', {}, lignes.map((ligne) => h('li', {}, ligne))) : null) : null,
      otherChild ? h('p', { class: 'note plan-other-child', role: 'status' }, t('planOtherChild', { code: planCode, own: childCode })) : null,
      planCode ? null : h('p', { class: 'note' }, t('planNoChild')),
      h('p', { class: 'note' }, briefT('planPreviewFocus', currentLang, script)),
      h('ul', { class: 'plan-focus-list' }, focusRows),
      h('p', { class: 'note' }, briefT('planPreviewTips', currentLang, script)),
      h('ul', { class: 'plan-tips-list' }, plan.pinned.length
        ? plan.pinned.map((tipId) => h('li', {}, tipTitleOf(tipId, currentLang, script)))
        : [h('li', { class: 'note' }, '—')]),
      removed.length ? h('p', { class: 'note plan-replaces' }, t('planReplaces', { list: removed.join(', ') })) : null,
      h('div', { class: 'row wrap' },
        applyBtn,
        addBtn,
        h('button', {
          type: 'button', class: 'btn ghost plan-cancel',
          onclick: () => { clearPreview(); dire(briefT('planCancelled', currentLang, script)); },
        }, briefT('planCancel', currentLang, script))));
  };

  input.onchange = async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    let plan = null;
    try {
      if (file.size > PLAN_MAX_BYTES) throw new Error('Fichier trop grand pour un plan.');
      plan = readPlan(await file.text());
      pending = await examine(plan, file.name);
      status.textContent = '';
      drawPreview();
    } catch (error) {
      warn('plan_read_failed', error);
      clearPreview();
      // Trois causes, trois messages : ce téléphone ne répond pas, plan trop récent, mauvais fichier (A07-49).
      // Lot 1 (1.b) : le mauvais fichier est regardé, puis expliqué : ce qui a été reçu, et quoi faire.
      if (plan) dire(t('planLoadError'));
      else if (/^Version/.test(error?.message || '')) dire(t('planTooNew'));
      else montrerLignes(status, await expliquer({ fichier: file, lieu: 'plan', erreur: error }));
    } finally {
      input.value = '';
    }
  };

  const button = h('button', {
    type: 'button', class: 'btn ghost tiny plan-receive-btn', 'data-lotx': 'plan-receive',
    onclick: () => input.click(),
  });

  const box = h('div', { class: 'plan-import-box' },
    h('div', { class: 'row wrap' }, button, input), status, preview);

  // Lot AL (A07-48) : la boîte est fabriquée une seule fois, au démarrage. Elle suit maintenant la langue choisie ensuite.
  let spoken = '';
  const speakIn = (found) => {
    const now = `${found}|${getDarijaScript()}`;
    if (now === spoken) return;
    spoken = now;
    currentLang = found;
    button.textContent = t('planReceive');
    input.setAttribute('aria-label', t('planFileLabel'));
    box.dir = dirOf(currentLang);
    if (pending) drawPreview();
  };
  speakIn(currentLang);
  if (!lang) {
    void resolveLang(null).then(speakIn);
    document.addEventListener('kalimati-parent', (event) => {
      const chosen = event.detail?.lang;
      speakIn(['dr', 'ar'].includes(chosen) ? chosen : 'fr');
    });
  }
  return box;
}
