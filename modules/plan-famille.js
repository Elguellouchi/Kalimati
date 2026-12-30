// plan-famille.js — Lot AM (v11.09) : chez la famille, ce que le psychologue et l'orthophoniste ont ajouté à leur plan.
// Rôle : le même texte dans l'aperçu du plan reçu et sur l'accueil adulte ; une question par jour et par plan (« Oui / Un peu / Pas aujourd'hui »).
// Dépendances : db.js, util.js, languages.js, ecran-arabe.js, error-log.js, focus-goals.js, goals.js, tips-cards.js, messages-adultes.js, plan-pro.js, fiche-detail.js, mots-connus.js, ortho-mots-arabe.js, ortho-sons.js, deux-touchers.js, visuals.js, data.js.
// API exportée : lignesDuPlan, garderPlanPro, remplirPlansPro.
// État partagé : réglages « proPlans » et « proPlanAnswers ». Journal erreurs : LOG_TYPES.JS_RUNTIME, sans donnée personnelle.
// Tests : tools/test-lot-am.mjs, tools/test-relecture-11.11.mjs, tools/e2e/lot-am-espaces.spec.mjs.
// Jamais de rouge, de série de jours, ni de rappel : un jour sans réponse ne se voit nulle part.
import * as db from '../db.js';
import { h, btn, dayKey } from './util.js';
import { wantsArabic } from './ecran-arabe.js';
import { getDarijaScript } from './languages.js';
import { FOCUS_KEY, PINNED_KEY, activeFocus, activePinned, removeFocus, unpinTip } from './focus-goals.js'; // lot 1 (n° 15)
import { GOALS } from './goals.js';
import { goalTitle } from './section-i18n.js';
import { tipById, tipText } from './tips-cards.js';
import { variantFor } from './lot-x-i18n.js';
import { msg } from './messages-adultes.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { PRO_PLANS_KEY, PRO_ANSWERS_KEY, dateAVenir, finObservation, garderReponse, normalizePlansPro, normalizeReponsesPro, planProT, planProVide, planRepondu, rangerPlan, reponseDuJour } from './plan-pro.js';
import { REPONSES_PLAN, ROLES_PRO } from './fiche-detail.js';
import { chargerMotsConnus, nomDuMot } from './mots-connus.js';
import { nomDuSon } from './ortho-mots-arabe.js';
import { sonsTravailles } from './ortho-sons.js';
import { deuxTouchers, sansDoubleToucher } from './deux-touchers.js';
import { renderVisual } from './visuals.js';
import { visualKeyOf } from '../data.js';

const warn = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'plan-famille.js', sev: 'warn' });
const jourMois = (day) => `${day.slice(8)}/${day.slice(5, 7)}`;
// L'image que l'enfant connaît déjà (la carte de sa grille, avec la photo de la famille s'il y en a une) ; sinon le dessin de Kalimati.
const CARTES_MESSAGE = new Map([['help', 'c-base-aide-moi', '🤝'], ['break', 'c-besoins-pause', '⏸️'], ['wait', 'c-base-attends', '⏳'], ['done', 'c-base-fini', '✋'], ['calm', 'c-besoins-calme', '🤫'], ['want', 'c-base-je-veux', '🙋']].map(([id, ...reste]) => [id, reste]));
async function vignette(id, emoji, nom) {
  const card = await db.getCard(id).catch(() => null);
  return h('li', { class: 'plan-pro-vignette' }, renderVisual({ ...(card ? { visualKey: visualKeyOf(card), gram: card.gram, lexicon: card.lexicon } : {}), emoji: card?.emoji || emoji, label: card?.fr || nom }, { button: false }), h('span', {}, nom));
}
async function vignettes(role, pro, { mots, langue }) {
  const script = getDarijaScript();
  const choix = role === 'psy'
    ? (pro.message ? [[...CARTES_MESSAGE.get(pro.message), planProT(`msg_${pro.message}`, langue, script).replace(/[«»]/g, '').trim()]] : [])
    : (pro.mots || []).map((id) => [id, mots?.get(id)?.emoji, nomDuMot(mots, id, langue, script, { image: false })]).filter(([, , nom]) => nom);
  return choix.length ? h('ul', { class: 'plan-pro-vignettes' }, await Promise.all(choix.map((un) => vignette(...un)))) : null;
}

const langueDe = (lang) => (['dr', 'ar'].includes(lang) ? lang : 'fr');

// Les phrases du plan, dans la langue de l'écran. `mots` : la table de mots-connus.js, seulement utile à l'orthophoniste.
export function lignesDuPlan({ role, day, recu, pro }, { lang = 'fr', mots = null, aujourdhui = dayKey() } = {}) {
  const langue = langueDe(lang);
  const script = getDarijaScript();
  const t = (cle, vars) => planProT(cle, langue, script, vars);
  const virgule = langue === 'fr' || (langue === 'dr' && script === 'latin') ? ', ' : '، ';
  const enListe = (prefixe, ids) => ids.map((id) => t(`${prefixe}_${id}`)).join(virgule);
  const out = [];
  if (role === 'psy') {
    if (pro.message) out.push(t('message', { mot: t(`msg_${pro.message}`) }), t('message_note'));
    if (pro.avant) out.push(t('avant', { liste: enListe('av', pro.avant) }));
    if (pro.apres) out.push(t('apres', { liste: enListe('ap', pro.apres) }));
    const fin = finObservation({ day, recu, pro });
    if (fin) out.push(aujourdhui <= fin ? t('observer', { jour: jourMois(fin), quoi: t(`obs_${pro.observer}`) }) : t('observer_fini'));
  } else {
    const noms = (pro.mots || []).map((id) => nomDuMot(mots, id, langue, script)).filter(Boolean);
    if (noms.length) out.push(t('mots', { liste: noms.join(' · ') }));
    if (pro.son) out.push(t('son', { son: nomDuSon(pro.son.son, langue), place: t(`place_${pro.son.place}`), fois: pro.son.fois, min: pro.son.min }), t(sonsTravailles(langue).includes(pro.son.son) ? 'son_ou' : 'son_sans')); // 11.11 : jamais un chemin vers un exercice absent
  }
  if (dateAVenir(pro, aujourdhui)) out.push(t('revoir', { jour: jourMois(pro.revoir) }));
  return out;
}

// Le plan reçu remplace celui du même professionnel ; celui de l'autre ne bouge pas. `par` : lu dans le plan ou dans le nom du fichier.
export async function garderPlanPro(plan, { par = plan.par, avant } = {}) {
  const aujourdhui = dayKey();
  const dejaRepondu = Boolean(normalizeReponsesPro(await db.getSetting(PRO_ANSWERS_KEY))[par]?.[aujourdhui]); // lot 1 (n° 16)
  return db.updateSetting(PRO_PLANS_KEY, (gardes) => rangerPlan(gardes, plan, { par, avant, aujourdhui, dejaRepondu }));
}

// Ce que ce plan a donné, et qui est encore en cours chez la famille : objectifs de la période et fiches conseils.
async function nomsDonnes(plan, lang) {
  const [focus, pinned] = await db.getSettings([FOCUS_KEY, PINNED_KEY]);
  const variante = variantFor(lang, getDarijaScript());
  const objectifs = activeFocus(focus).filter((item) => plan.focus.includes(item.goalId)).map((item) => GOALS.find((goal) => goal.id === item.goalId)).filter(Boolean).map((goal) => goalTitle(goal, lang));
  const conseils = activePinned(pinned).filter((item) => plan.pinned.includes(item.tipId)).map((item) => tipById(item.tipId)).filter(Boolean).map((tip) => tipText(tip, variante).title);
  return [...objectifs, ...conseils];
}
async function retirerDonnes(plan) {
  const ts = Date.now();
  await db.updateSetting(FOCUS_KEY, (liste) => plan.focus.reduce((reste, id) => removeFocus(reste, id, { ts }), liste));
  await db.updateSetting(PINNED_KEY, (liste) => plan.pinned.reduce((reste, id) => unpinTip(reste, id, { ts }), liste));
}

async function carteDuPlan(role, plan, { lang, mots, reponse, redessiner }) {
  const script = getDarijaScript();
  const t = (cle, vars) => planProT(cle, lang, script, vars);
  const today = dayKey();
  const [resume, ...reste] = lignesDuPlan({ role, day: plan.day, recu: plan.recu, pro: plan.pro }, { lang, mots });
  const etat = h('p', { class: 'note plan-pro-etat', role: 'status' }, '');
  const boutons = REPONSES_PLAN.map((id) => h('button', {
    type: 'button', class: 'plan-pro-reponse', 'data-reponse': id, 'aria-pressed': String(reponse === id),
    onclick: async () => {
      try {
        await db.updateSetting(PRO_PLANS_KEY, (gardes) => planRepondu(gardes, role)); // lot 1 (n° 16)
        await db.updateSetting(PRO_ANSWERS_KEY, (gardees) => garderReponse(gardees, role, today, id));
        for (const bouton of boutons) bouton.setAttribute('aria-pressed', String(bouton.dataset.reponse === id));
        etat.textContent = t('rep_merci');
      } catch (error) { warn('plan_answer_not_saved', error); etat.textContent = t('rep_rate'); }
    },
  }, t(`rep_${id}`)));
  const garde = deuxTouchers({ delai: 5000 });
  const retirer = h('button', { type: 'button', class: 'btn ghost tiny plan-pro-retirer' }, t('retirer'));
  // Lot 1 (défaut n° 15) : les objectifs et les fiches donnés par ce plan restaient sans un mot. Ils sont nommés, et l'adulte choisit.
  const choix = sansDoubleToucher(h('div', { class: 'stack plan-pro-choix', hidden: true })); // T2 : le choix s'ouvre à la place du bouton
  const oter = async ({ avecObjectifs = false } = {}) => {
    try {
      if (avecObjectifs) await retirerDonnes(plan);
      await db.updateSetting(PRO_PLANS_KEY, (gardes) => { const { [role]: _, ...autres } = normalizePlansPro(gardes); return autres; });
      if (avecObjectifs) window.dispatchEvent(new CustomEvent('kalimati-period-changed'));
      redessiner();
    } catch (error) { warn('plan_remove_failed', error); etat.textContent = t('rep_rate'); }
  };
  const demander = (noms) => {
    const fermer = () => { choix.replaceChildren(); choix.hidden = true; retirer.hidden = false; };
    choix.replaceChildren(h('p', { class: 'note' }, msg('retirer_objectifs', { liste: noms.join(wantsArabic(lang) ? '، ' : ', ') }, lang)),
      btn(msg('retirer_tout', {}, lang), () => oter({ avecObjectifs: true }), 'ghost'), btn(msg('retirer_plan_seul', {}, lang), () => oter(), 'ghost'), btn(msg('retirer_non', {}, lang), fermer, 'ghost'));
    choix.hidden = false; retirer.hidden = true;
  };
  retirer.onclick = async () => {
    const noms = await nomsDonnes(plan, lang).catch((error) => { warn('plan_goals_read_failed', error); return []; });
    if (noms.length) { demander(noms); return; }
    if (!garde.confirme({ montrer: () => { retirer.textContent = t('retirer_oui'); }, cacher: () => { retirer.textContent = t('retirer'); } })) return;
    await oter();
  };
  const images = await vignettes(role, plan.pro, { mots, langue: lang });
  const fin = finObservation(plan);
  const noter = fin && today <= fin ? h('button', { type: 'button', class: 'btn ghost tiny plan-pro-noter', onclick: () => window.dispatchEvent(new CustomEvent('kalimati-open-abc')) }, t('noter')) : null;
  const question = `plan-pro-question-${role}`;
  return h('section', { class: 'card-box plan-pro', 'data-role': role },
    h('h3', {}, t(`titre_${role}`)),
    resume ? h('p', { class: 'plan-pro-cle' }, images ? resume.replace(/\s*:.*$/s, '') : resume) : null, // les images disent la suite
    images,
    reste.length ? h('ul', { class: 'plan-pro-lignes' }, reste.map((ligne) => h('li', {}, ligne))) : null,
    noter,
    planProVide(role, plan.pro) ? etat : h('div', { class: 'plan-pro-jour', role: 'group', 'aria-labelledby': question }, // une date seule : rien à faire chaque jour, donc aucune question
      h('p', { id: question, class: 'plan-pro-question' }, t('question')), h('div', { class: 'plan-pro-reponses' }, boutons), etat),
    retirer, choix);
}

// Remplit une boîte vide de l'accueil adulte. Aucun plan de professionnel : la boîte reste vide, l'accueil ne change pas.
export async function remplirPlansPro(box, { lang = 'fr' } = {}) {
  const langue = langueDe(lang);
  try {
    const [bruts, reponses] = await db.getSettings([PRO_PLANS_KEY, PRO_ANSWERS_KEY]);
    const plans = normalizePlansPro(bruts);
    const gardees = normalizeReponsesPro(reponses);
    const roles = ROLES_PRO.filter((role) => plans[role] && (!planProVide(role, plans[role].pro) || dateAVenir(plans[role].pro, dayKey())));
    const mots = plans.ortho?.pro?.mots?.length ? await chargerMotsConnus() : null;
    box.replaceChildren(...await Promise.all(roles.map((role) => carteDuPlan(role, plans[role], {
      lang: langue, mots, reponse: reponseDuJour(plans[role], gardees[role], dayKey()), redessiner: () => remplirPlansPro(box, { lang }),
    }))));
  } catch (error) { warn('plans_pro_failed', error); }
  return box;
}
