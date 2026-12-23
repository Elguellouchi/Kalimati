// ex-schedule.js — Planning visuel de l'enfant, « Ma routine quotidienne » (fidèle à son tableau plastifié MATIN / SOIR).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, speech.js, media.js, aba.js, visuals.js, widgets.js, timer.js, coping-choices.js…
// API exportée : scheduleView, loadToday, DEFAULT_ROUTINES, COPING_CHOICES.
// État partagé : state.routines, state.prefs, state.overrides, state.surprise, state.logs.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
// v6 : Planning visuel de l'enfant, « Ma routine quotidienne » (fidèle à son tableau plastifié MATIN / SOIR).
// Modes enfant : « Pas à pas » (ronds à cocher) et « Maintenant / Ensuite » (une étape à la fois + sablier).
// Mode parent : éditeur des étapes (ordre, durée, masquer, supprimer, photo, voix FR / Darija), changement surprise,
// estompage des images (« Je sais déjà lire »), fiche à imprimer. Chaque coche alimente les essais ABA liés.
// Tout reste dans le téléphone (IndexedDB : schedule_logs, schedule_config, visual_overrides).
import * as db from '../db.js';
import { h, btn, uid, dayKey, skeleton } from './util.js';
import { speak, sayCard, playBlob, arabicVoiceLikely, noterEtapesDuParent } from '../speech.js';
import { playClap, canRecord, startRecording } from '../media.js';
import { recordTrial, firstName, profile, midSister } from './aba.js';
import { rateFromOutcome } from './auto-rating.js';
import { renderVisual } from './visuals.js';
import { sequenceBoard, praise, bigCard } from './widgets.js';
import { getTimerShowNumbers, timerVisualState } from './timer.js';
import { SEQUENCES } from './content.js';
import { tx, routineLabel, getActiveLang } from './section-i18n.js';
import { formatDarijaText, isDarijaArabicScript, isExtraLang } from './languages.js';
import { arabicText as enArabe } from './ecran-arabe.js';
import { COPING_CHOICES } from './coping-choices.js';
import { growGardenOncePerDay } from './rewards-kids.js';

// Lot I (I5, maquette E09) : petits mots de la frise verticale, dans la langue de l'enfant.
const SCHED_WORDS = {
  now: { fr: 'nous sommes à l’étape {n}', en: 'we are at step {n}', dr: 'حنا ف المرحلة {n}', ar: 'نحن في الخطوة {n}' },
  done: { fr: 'Fait', en: 'Done', dr: 'سالينا', ar: 'تم' },
  after: { fr: 'Après', en: 'After', dr: 'من بعد', ar: 'بعد' },
  allDone: { fr: 'tout est fini', en: 'all done', dr: 'كلشي سالا', ar: 'كل شيء انتهى' },
  // Lot L (L3-d) : la fin de journée se dit avec Nour, jamais avec un score.
  dayDone: { fr: 'Bravo, ta journée est finie', en: 'Well done, your day is finished', dr: 'برافو، نهارك سالا', ar: 'أحسنت، انتهى يومك' },
};
function schedWord(key, lang, vars = {}) {
  const table = SCHED_WORDS[key] || SCHED_WORDS.done;
  const raw = (lang === 'dr' && !isDarijaArabicScript() ? '' : table[lang]) || table.fr;
  return String(raw).replace(/\{(\w+)\}/g, (match, name) => (vars[name] !== undefined ? String(vars[name]) : match));
}

// ---------- Étapes et routines par défaut ----------
const S = (id, fr, dr, ar, emoji, minutes, extra = {}) => ({ id, fr, dr, ar, emoji, minutes, hidden: false, ...extra });

// Micro-étapes (analyse de tâche) ouvertes en touchant une étape.
const WUDU = [['🙌', 'Se laver les mains'], ['👄', 'Se rincer la bouche'], ['👃', 'Se rincer le nez'], ['😊', 'Se laver le visage'],
  ['💪', 'Se laver les bras'], ['🙆', 'Passer l’eau sur la tête'], ['👂', 'Les oreilles'], ['🦶', 'Se laver les pieds'], ['🧎', 'Prier sur le tapis']];
const TOILET = SEQUENCES['X.2']; // les 9 étapes détaillées (photos « toilet:<id> »)
const TEETH = SEQUENCES['W.3'];
const DRESS = SEQUENCES['U.1'];
const HAIR = [['🪮', 'Prendre ma brosse douce et mes élastiques'], ['💦', 'Mettre un peu d’eau ou de spray démêlant'], ['💇‍♀️', 'Tenir la mèche et brosser le bas des cheveux'], ['🙆‍♀️', 'Brosser doucement du haut vers le bas'], ['🎀', 'Mettre mon élastique ou ma barrette'], ['🪞', 'Me regarder dans le miroir et ranger la brosse']];
const SHOWER = [['🧺', 'Préparer ma serviette et mes habits propres'], ['👕', 'Enlever mes vêtements sales'], ['🌡️', 'Vérifier que l’eau est tiède avec la main'], ['🚿', 'Mouiller tout mon corps'], ['🧴', 'Mettre le savon sur le gant'], ['💪', 'Laver le cou, les bras et le ventre'], ['🦵', 'Laver les jambes et les pieds'], ['💦', 'Rincer toute la mousse'], ['🚰', 'Fermer le robinet'], ['🧖‍♀️', 'Bien me sécher avec ma serviette']];
const NAILS = [['🛁', 'S’installer au calme après le bain'], ['✂️', 'Prendre le coupe-ongles et la lime'], ['🖐️', 'Couper les 5 ongles de la première main (1 à 5)'], ['✋', 'Couper les 5 ongles de l’autre main (6 à 10)'], ['🦶', 'Couper les ongles des pieds si besoin'], ['✨', 'Passer la lime douce'], ['🗑️', 'Jeter les petits bouts et laver mes mains']];
const BED = [['🛏️', 'Tirer la couverture'], ['🧸', 'Poser le coussin'], ['🙌', 'Lisser avec les mains']];
const BAG = [['📓', 'Mettre le cahier'], ['🖍️', 'Mettre la trousse'], ['🥪', 'Mettre le goûter'], ['🎒', 'Fermer le cartable']];

const toilets = (id) => S(id, 'Aller aux toilettes', 'Nemchi l twalit', 'نمشي للطواليط', '🚽', 5, { goalId: 'X.2', sub: TOILET });
const prayer = (id) => S(id, 'Faire les ablutions et la prière', 'Ndir l wudu w nsalli', 'ندير الوضوء ونصلي', '🤲', 10, { sub: WUDU });
const breakfast = (id) => S(id, 'Prendre le petit-déjeuner', 'Nfter', 'نفطر', '🥣', 15, { goalId: 'V.4' });
const dress = (id) => S(id, 'S’habiller', 'Nlbes hwayji', 'نلبس حوايجي', '👕', 10, { goalId: 'U.4', sub: DRESS });
const teeth = (id) => S(id, 'Se brosser les dents', 'Nghsel snani', 'نغسل سناني', '🪥', 3, { goalId: 'W.3', sub: TEETH });
const homework = (id) => S(id, 'Faire ses devoirs', 'Ndir l wajibat', 'ندير الواجبات', '📚', 30);
const story = (id) => S(id, 'Lire une histoire', 'Nqra qissa', 'نقرا قصة', '📖', 10);

export const DEFAULT_ROUTINES = () => [
  { id: 'matin', title: 'Matin', emoji: '🌅', steps: [
    toilets('m-toilettes'), prayer('m-priere'),
    S('m-lit', 'Faire le lit', 'Nrettab n-namousiya', 'نرتب النموسية', '🛏️', 5, { sub: BED }),
    breakfast('m-petitdej'), dress('m-habiller'), teeth('m-dents'),
    S('m-coiffer', 'Se coiffer', 'Nmchet cha3ri', 'نمشط شعري', '💇‍♀️', 3, { sub: HAIR }),
  ] },
  { id: 'soir', title: 'Soir', emoji: '🌙', steps: [
    homework('s-devoirs'),
    S('s-jouer', 'Jouer / Ranger sa chambre', 'Nl3eb w nrettab bit', 'نلعب ونرتب بيتي', '🧸', 30),
    S('s-douche', 'Prendre sa douche', 'Ndouwech', 'ندوش', '🚿', 15, { goalId: 'W.4', sub: SHOWER }),
    S('s-diner', 'Dîner', 'Nt3echa', 'نتعشى', '🍽️', 20, { goalId: 'V.4' }),
    S('s-dents', 'Se brosser les dents / Aller aux toilettes', 'Nghsel snani w nemchi l twalit', 'نغسل سناني ونمشي للطواليط', '🪥', 5, { goalId: 'W.3', sub: [...TEETH, ...TOILET] }),
    prayer('s-priere'), story('s-histoire'),
    S('s-coucher', 'Se coucher', 'Nn3ess', 'ننعس', '😴', 5),
  ] },
  { id: 'ecole', title: 'Journée d’école', emoji: '🏫', steps: [
    S('e-lever', 'Se lever', 'Nfiq', 'نفيق', '⏰', 5), toilets('e-toilettes'), dress('e-habiller'), breakfast('e-petitdej'), teeth('e-dents'),
    S('e-cartable', 'Préparer le cartable', 'Nwejjed l mehfda', 'نوجد المحفظة', '🎒', 5, { sub: BAG }),
    S('e-ecole', 'Aller à l’école', 'Nemchi l medrasa', 'نمشي للمدرسة', '🏫', 240),
    S('e-retour', 'Rentrer à la maison', 'Nrje3 l dar', 'نرجع للدار', '🏠', 15),
    S('e-gouter', 'Prendre le goûter', 'Nakoul chi haja', 'ناكل شي حاجة', '🍪', 15), homework('e-devoirs'),
  ] },
  { id: 'weekend', title: profile.city ? `Week-end à ${profile.city}` : 'Week-end en famille', emoji: '🏡', steps: [
    S('w-petitdej', 'Petit-déjeuner en famille', 'Nfter m3a l3a2ila', 'نفطر مع العائلة', '🥣', 20, { goalId: 'V.4' }), dress('w-habiller'),
    S('w-ranger', 'Ranger sa chambre', 'Nrettab bit', 'نرتب بيتي', '🧸', 15),
    S('w-mer', 'Promenade au bord de la mer', 'Ntsara 7da l b7er', 'نتسارا حدا البحر', '🌊', 60),
    S('w-sibling', `Jouer avec ${midSister()}`, 'Nl3eb m3a khti', 'نلعب مع ختي', '👧', 30),
    S('w-dejeuner', 'Déjeuner en famille', 'Ntghedda', 'نتغدى', '🍲', 30, { goalId: 'V.4' }),
    S('w-ongles', 'Couper ses ongles et soins', 'Nqette3 dfari', 'نقطع ضفاري', '💅', 10, { goalId: 'W.4', sub: NAILS }),
    S('w-calme', 'Temps calme', 'Nrta7', 'نرتاح', '🛋️', 30), story('w-histoire'),
  ] },
];

// Imprévus proposés par le bouton « 🔀 Changement / Surprise » (A.6 : flexibilité).
const SURPRISES = [
  ['🚗', 'Sortie en voiture', 'Nkhrjou f tomobil', 'نخرجو فالطوموبيل', 20], ['🧕', 'Visite à la famille', 'Nzouro l3a2ila', 'نزورو العائلة', 60],
  ['🩺', 'Rendez-vous chez le docteur', 'Nemchi l tbib', 'نمشي للطبيب', 45], ['🛒', 'Faire les courses', 'Ntqdaw', 'نتقداو', 30],
  ['🎉', 'Une fête', 'L 7efla', 'الحفلة', 60], ['📞', 'Appel vidéo', 'N3ayto f telephone', 'نعيطو فالتيليفون', 10],
];

// Catalogue de remplacement rapide d'une étape (ex. remplacer « Promenade au bord de la mer » s'il pleut ou si ce n'est pas prévu).
const STEP_REPLACEMENTS = [
  ['🌳', 'Sortie au parc / jardin', 'Nemchiw l jarda', 'نمشيو للجردة', 45],
  ['🧩', 'Jeu calme / Puzzle à la maison', 'Nl3bou puzzle f dar', 'نلعبو البوزل فالدار', 30],
  ['🎨', 'Dessin, peinture et coloriage', 'Nresmou w nlewwnou', 'نرسمو ونلونو', 30],
  ['👩‍🍳', 'Faire un gâteau / pâtisserie en famille', 'Nsawbo l 7elwa', 'نصاوبو الحلوى', 45],
  ['🧕', 'Visite chez les grands-parents / famille', 'Nzouro l3a2ila', 'نزورو العائلة', 60],
  ['🛒', 'Courses au supermarché (Marjane)', 'Ntqdaw f Marjane', 'نتقداو فمرجان', 45],
  ['🎬', 'Regarder un dessin animé / cinéma', 'Ntferrej f rsoum', 'نتفرج فالرسوم', 45],
  ['🤸‍♀️', 'Sauter au trampoline / bouger', 'Nneqqez f trampoline', 'ننقز فالترامبولين', 25],
  ['🚿', 'Prendre une bonne douche tiède', 'Ndouwech b ma dafi', 'ندوش بما دافي', 15],
  ['💅', 'Couper ses ongles et prendre soin de soi', 'Nqette3 dfari', 'نقطع ضفاري', 10],
  ['🚗', 'Promenade en voiture', 'Ntsaraw f tomobil', 'نتساراو فالطوموبيل', 30],
  ['📖', 'Lire un livre calme sur le canapé', 'Nqra ktab f salon', 'نقرا كتاب فالصالون', 20],
];

const CONFIG_ID = 'routines';
const PREFS_ID = 'prefs';
const SURPRISE_ID = 'surprise';
const OVERRIDES_ID = 'day_overrides';

// v7 (Aegon) : Tableau « J'attends / Je me calme » (inspiré de Choiceworks Waiting & Coping Board)
// v10.23 (pépite 4) : la sixième colonne dit dans quelles zones du quadrillage des émotions le moyen aide
// (modules/mood-meter.js). Rien n'est noté : c'est l'enfant qui choisit.
// v10.69 : le tableau vit dans ./coping-choices.js ; il est ré-exporté ici pour les appelants existants.
export { COPING_CHOICES } from './coping-choices.js';

const READING = [['0', '🖼️ Image + texte'], ['1', '🌫️ Image estompée'], ['2', '🔤 Texte seul']];

// ---------- Lecture / écriture ----------
// Les routines gardées par le parent reprennent les micro-étapes à jour (ex. toilettes en 9 étapes depuis la v6.1).
function withDefaultSubSteps(routines) {
  const defaults = new Map(DEFAULT_ROUTINES().flatMap((r) => r.steps).map((s) => [s.id, s.sub]));
  return routines.map((r) => ({ ...r, steps: r.steps.map((s) => (defaults.get(s.id) ? { ...s, sub: defaults.get(s.id) } : s)) }));
}
// v11.05 : une activité choisie avant la correction du mot garde son ancien texte dans le téléphone. Elle est relue avec le nouveau, comme le son.
const ANCIENS = { 'نلعب البوزل فالدار': '🧩', 'نرسم ونلون': '🎨', 'ننكز فالترامبولين': '🤸‍♀️' };
// Lot AK : « Toilettes » se dit طواليط, « dormir » se dit ننعس.
const TEXTES_CORRIGES = { 'نمشي لبيت الما': ['Nemchi l twalit', 'نمشي للطواليط'], 'نغسل سناني ونمشي لبيت الما': ['Nghsel snani w nemchi l twalit', 'نغسل سناني ونمشي للطواليط'], نعس: ['Nn3ess', 'ننعس'] };
export const motAJour = (step) => {
  const direct = step && TEXTES_CORRIGES[step.ar];
  if (direct) return { ...step, dr: direct[0], ar: direct[1] };
  const neuf = step && ANCIENS[step.ar] && STEP_REPLACEMENTS.find((r) => r[0] === ANCIENS[step.ar]);
  return neuf ? { ...step, dr: neuf[2], ar: neuf[3] } : step;
};
const joursAJour = (map) => Object.fromEntries(Object.entries(map).map(([r, o]) => [r, Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, v?.step ? { ...v, step: motAJour(v.step) } : v]))]));
async function loadState() {
  const [config, prefs, surprise, overrides, logs] = await Promise.all([
    db.getScheduleConfig(CONFIG_ID),
    db.getScheduleConfig(PREFS_ID),
    db.getScheduleConfig(SURPRISE_ID),
    db.getScheduleConfig(OVERRIDES_ID),
    db.getScheduleLogsOfDay(dayKey()),
  ]);
  if (config) etapesEcrites(config.routines);
  noterEtapesDuParent(Object.values((overrides && overrides.map) || {}).flatMap((r) => Object.values(r || {}).map((o) => o?.step?.fr)));
  return {
    routines: config ? withDefaultSubSteps(config.routines).map((r) => ({ ...r, steps: r.steps.map(motAJour) })) : DEFAULT_ROUTINES(),
    prefs: { routineId: 'matin', mode: 'steps', reading: '0', ...(prefs || {}) },
    surprise: surprise && surprise.day === dayKey() ? surprise : null,
    overrides: overrides && overrides.day === dayKey() ? joursAJour(overrides.map || {}) : {},
    logs,
  };
}
const etapesEcrites = (routines) => noterEtapesDuParent((routines || []).flatMap((r) => (r.steps || []).map((s) => s.fr))); // Lot AG : les mots du parent restent dits
const saveRoutines = (routines) => etapesEcrites(routines) || db.putScheduleConfig({ id: CONFIG_ID, routines, updatedAt: Date.now() });
const savePrefs = (prefs) => db.putScheduleConfig({ ...prefs, id: PREFS_ID });

// v10.21 (Lot 1) : l'étape parle via la même carte que le reste (voix par langue dans audios[code]).
const stepCard = (step) => {
  const audios = { ...(step.audios || {}) };
  if (step.audioFr) audios.fr = step.audioFr;
  if (step.audioDr) audios.dr = step.audioDr;
  return { id: `step-${step.id}`, fr: step.fr, dr: step.dr, ar: step.ar, audios };
};
const sayStep = (step, lang) => (step ? sayCard(stepCard(step), lang) : Promise.resolve());
const stepVisual = (step, button = true) => renderVisual({ vkey: `step:${step.id}`, emoji: step.emoji, label: step.fr }, { button });
// Lot AE : en arabe classique, l'étape est écrite en arabe classique (avant : en darija) ; une étape du parent garde son texte.
const arabicStep = (step) => { const t = enArabe(step.fr, 'ar'); return t !== step.fr ? t : (step.ar || step.fr); };
const stepLabel = (step, lang) => (lang === 'dr'
  ? h('span', { class: 'sched-label' }, formatDarijaText(step) || step.fr,
    isDarijaArabicScript() ? null : (step.ar ? h('small', { class: 'ar', dir: 'rtl' }, step.ar) : null))
  : lang === 'ar'
    ? h('span', { class: 'sched-label', dir: 'rtl' }, arabicStep(step))
    : h('span', { class: 'sched-label' }, step.fr));

// Étapes visibles aujourd'hui : routine du parent (sans les masquées) + l'imprévu du jour, inséré là où il a été annoncé.
function todaySteps(state) {
  const routine = state.routines.find((r) => r.id === state.prefs.routineId) || state.routines[0];
  const ov = (state.overrides && state.overrides[routine.id]) || {};
  // v10.15 : une étape annulée n'est plus retirée de la liste. Elle reste visible, barrée,
  // avec « ↩ Rétablir » : l'enfant garde son repère et l'adulte peut revenir en arrière.
  const steps = routine.steps
    .filter((s) => !s.hidden)
    .map((s) => {
      const o = ov[s.id];
      const base = o && o.step ? { ...s, ...o.step, id: s.id, replacedToday: true, origFr: s.fr } : s;
      return o && o.skipToday ? { ...base, annulled: true } : base;
    });
  const extra = state.surprise && state.surprise.routineId === routine.id ? state.surprise : null;
  if (!extra) return { routine, steps };
  const at = Math.min(extra.at, steps.length);
  return { routine, steps: [...steps.slice(0, at), extra.step, ...steps.slice(at)] };
}

// Lot AL (A08-43, A08-44, A08-45) : la journée telle qu'elle est montrée dans « Ma journée » (étapes annulées
// retirées, remplacées, imprévu du jour, textes corrigés). La carte « Maintenant » de l'accueil la lit ici.
export async function loadToday() {
  const state = await loadState();
  const { routine, steps } = todaySteps(state);
  const doneIds = new Set((state.logs || []).filter((log) => log.routineId === routine.id).map((log) => log.stepId));
  return { routine, steps: steps.filter((step) => !step.annulled), doneIds };
}

function openDialog(title, ...content) {
  const dialog = h('dialog', { class: 'sched-dialog' });
  const close = () => { if (dialog.open) dialog.close(); dialog.remove(); };
  dialog.append(h('div', { class: 'stack pad' }, h('h3', {}, title), ...content, btn(tx('close', getActiveLang()), close, 'ghost'))); // Lot AD : « سدي » en darija
  document.body.append(dialog);
  dialog.showModal();
  return close;
}

// ---------- Vue principale ----------
// ctx : { isParent(), lang(), onCleanup(fn) }
export function scheduleView(ctx) {
  const L = (key, vars) => tx(key, ctx.lang(), vars);
  const root = h('div', { class: 'schedule' }, skeleton(4, L('loadingPlanning')));
  let state = null;
  let view = 'child';
  let wizard = null; // v10.38 : { lang, i } pendant l'enregistrement de la voix étape par étape
  let nextAutonomy = 'seule';
  let stopTimer = () => {};
  const rerender = () => { stopTimer(); stopTimer = () => {}; root.replaceChildren(view === 'editor' ? editorView() : childView()); };
  const onParent = () => { if (!ctx.isParent()) view = 'child'; if (state) rerender(); };
  document.addEventListener('kalimati-parent', onParent);
  ctx.onCleanup(() => { stopTimer(); document.removeEventListener('kalimati-parent', onParent); });
  loadState().then((s) => { state = s; rerender(); }).catch((error) => root.replaceChildren(h('p', { class: 'note' }, L('planningUnavailable', { msg: error.message }))));

  const setPrefs = (patch) => { state = { ...state, prefs: { ...state.prefs, ...patch } }; savePrefs(state.prefs); rerender(); };
  const doneIds = (routineId) => new Map(state.logs.filter((l) => l.routineId === routineId).map((l) => [l.stepId, l]));
  // v10.24 : la darija et l'arabe passent par la voix arabe ; le français reste la langue de secours.
  const arabicText = () => ctx.lang() === 'dr' || ctx.lang() === 'ar';
  const voiceLang = () => (arabicText() ? 'ar' : 'fr');

  // ----- Coche d'une étape : journal + essais ABA liés + renforcement -----
  // Sur téléphone, le son et la voix ne partent que s'ils sont lancés pendant le toucher :
  // on félicite et on annonce l'étape suivante tout de suite, puis on enregistre.
  function cheer(next) {
    // v10.42 (Lot 4.2) : une langue du monde est dite dans sa langue, jamais en français.
    const lang = ctx.lang();
    if (isExtraLang(lang)) {
      if (!next) { speak(tx('allDone', lang), { lang }); return; }
      sayStep(next, lang); // voix du parent dans cette langue, sinon voix du téléphone
      return;
    }
    const dr = ctx.lang() === 'dr';
    const arabic = dr && arabicVoiceLikely();
    if (!next) {
      speak(arabic ? 'تم! برافو، نهارك سالا' : `Fini ! Bravo, ta journée est finie`, { lang: voiceLang() });
      return;
    }
    const recording = dr ? next.audioDr : next.audioFr;
    if (recording) { speak(arabic ? 'تم' : 'Fini', { lang: voiceLang() }).then(() => playBlob(recording)); return; }
    if (arabic && next.ar) speak(`تم! دابا: ${next.ar}`, { lang: 'ar' });
    else speak(`Fini ! Maintenant : ${next.fr}`);
  }

  async function check(step, { fromTimer = false } = {}) {
    const { routine, steps } = todaySteps(state);
    const active = steps.filter((s) => !s.annulled);
    const before = doneIds(routine.id);
    if (before.has(step.id)) return;
    playClap();
    cheer(active.find((s) => s.id !== step.id && !before.has(s.id)));
    const autonomy = nextAutonomy;
    nextAutonomy = 'seule';
    const result = autonomy === 'seule' ? 'plus' : 'prompt';
    const meta = { source: 'planning', routine: routine.id, step: step.id };
    const goals = [step.goalId, step.surprise ? 'A.6' : null, fromTimer ? 'A.3' : null].filter(Boolean);
    const trials = await Promise.all(goals.map((goalId) => recordTrial(goalId, result, { item: step.fr, meta })));
    const log = { id: uid('slog'), day: dayKey(), ts: Date.now(), routineId: routine.id, stepId: step.id, autonomy, goals, trials: trials.map((t) => t && t.id).filter(Boolean) };
    await db.addScheduleLog(log);
    state = { ...state, logs: [...state.logs, log] };
    const done = doneIds(routine.id);
    // v10.6 (G-01) : petit encouragement doux à la moitié de la routine.
    const half = Math.max(1, Math.ceil(active.length / 2));
    if (active.length >= 4 && done.size === half) {
      speak(ctx.lang() === 'ar' ? 'أحسنت، أنت في منتصف الطريق!' : arabicText() ? 'برافو، نص الطريق!' : 'Bravo, tu es à la moitié !', { lang: voiceLang() });
    }
    if (!active.some((s) => !done.has(s.id))) await finishRoutine(routine, active, done);
    rerender();
    const row = root.querySelector(`[data-step="${CSS.escape(step.id)}"]`);
    if (row) row.classList.add('just-done');
  }

  async function finishRoutine(routine, steps, done) {
    // Lot L (L3-d) : le jardin grandit d'une seule étape par journée terminée, jamais ne recule.
    growGardenOncePerDay(dayKey());
    const allAlone = steps.every((s) => done.get(s.id).autonomy === 'seule');
    // Lot N1 : routine terminée = essai coté seul ; une étape faite avec rappel compte comme aide de l'adulte.
    const trial = await rateFromOutcome('W.4', { erred: false, helped: !allAlone, prompt: 'adulte' }, { item: routine.title, meta: { source: 'planning', routine: routine.id } });
    const last = state.logs[state.logs.length - 1];
    if (trial && last) {
      const updated = { ...last, trials: [...last.trials, trial.id] };
      await db.addScheduleLog(updated);
      state = { ...state, logs: [...state.logs.slice(0, -1), updated] };
    }
  }

  async function uncheck(step) {
    const log = doneIds(todaySteps(state).routine.id).get(step.id);
    if (!log) return;
    await Promise.all((log.trials || []).map((id) => db.deleteTrial(id)));
    await db.deleteScheduleLog(log.id);
    state = { ...state, logs: state.logs.filter((l) => l.id !== log.id) };
    rerender();
  }

  function childView() {
    const { routine, steps } = todaySteps(state);
    const done = doneIds(routine.id);
    const mode = state.prefs.mode || 'steps';
    // I5 : la ligne sous le titre dit où l'on en est (« Matin — nous sommes à l'étape 2 »).
    if (ctx.onSummary) {
      const active = steps.filter((s) => !s.annulled);
      const firstOpen = active.find((s) => !done.has(s.id));
      const where = firstOpen
        ? schedWord('now', ctx.lang(), { n: active.indexOf(firstOpen) + 1 })
        : schedWord('allDone', ctx.lang());
      ctx.onSummary(`${routineLabel(routine, ctx.lang())} — ${where}`);
    }
    return h('div', { class: `sched-wrap read-${state.prefs.reading}` },
      routineTabs(routine),
      h('div', { class: 'sched-top' },
        h('div', { class: 'seg' },
          btn(L('modeSteps'), () => setPrefs({ mode: 'steps' }), mode === 'steps' ? 'active' : ''),
          btn(L('modeFirstThen'), () => setPrefs({ mode: 'firstThen' }), mode === 'firstThen' ? 'active' : ''),
          btn(L('modeWait'), () => setPrefs({ mode: 'wait' }), mode === 'wait' ? 'active' : '')),
        h('div', { class: 'sched-stars', title: L('starsTodayTitle') }, `⭐ ${state.logs.length}`, h('small', {}, ` · ${done.size}/${steps.filter((s) => !s.annulled).length}`))),
      mode === 'firstThen' ? firstThenView(steps, done) : (mode === 'wait' ? waitingBoardView() : stepsView(steps, done)),
      autonomyBar(),
      ctx.isParent() ? parentTools(routine) : null);
  }

  // v7 (Aegon) : Tableau d'attente et d'auto-régulation (« J'attends X minutes · Pendant que j'attends, je peux… »)
  function waitingBoardView() {
    let waitMin = 2;
    const stage = h('div', { class: 'stack' });
    const activityBox = h('div', { class: 'wait-activity' });
    const renderTimer = () => {
      stopTimer();
      const t = stepTimer({ minutes: waitMin, fr: L('waitFor').replace(/^⏳\s*/, '') });
      stopTimer = t.stop;
      stage.replaceChildren(
        h('div', { class: 'row center' },
          h('strong', {}, L('waitFor')),
          ...[1, 2, 3, 5, 10].map((m) => btn(`${m} min`, () => { waitMin = m; renderTimer(); }, waitMin === m ? 'primary tiny' : 'ghost tiny'))),
        t.element,
        btn(L('waitedCalm'), async () => {
          playClap();
          speak(ctx.lang() === 'ar' ? 'أحسنت، انتظرت جيدا' : arabicText() ? 'برافو، تسنيتي مزيان' : `Bravo ${firstName()}, tu as très bien attendu !`, { lang: voiceLang() });
          await recordTrial('A.5', nextAutonomy === 'seule' ? 'plus' : 'prompt', { item: `attente-${waitMin}min`, meta: { source: 'waiting-board' } });
          stage.append(praise(L('waitedCalm')));
        }, 'primary wide'));
    };
    const openCoping = ([emoji, fr, dr, ar, kind]) => {
      speak(ctx.lang() === 'ar' ? enArabe(fr, 'ar') : arabicText() ? ar : fr, { lang: voiceLang() });
      if (kind === 'breath') {
        activityBox.replaceChildren(h('div', { class: 'card-box breath-box' },
          h('div', { class: 'breath-circle' }, '🫁'),
          h('p', { class: 'ask' }, ctx.lang() === 'dr' ? 'طلع النفس… هبط النفس…' : L('breathText'))));
      } else if (kind === 'count') {
        const nums = h('div', { class: 'order-slots' }, Array.from({ length: 10 }, (_, i) => {
          const b = h('button', { type: 'button', class: 'order-slot', onclick: () => { b.classList.add('on'); speak(String(i + 1), { lang: voiceLang() }); } }, String(i + 1));
          return b;
        }));
        activityBox.replaceChildren(h('div', { class: 'card-box stack center' }, h('p', { class: 'ask' }, L('countHint')), nums));
      } else {
        activityBox.replaceChildren(bigCard(emoji, ctx.lang() === 'dr' ? formatDarijaText({ ar, dr }) : fr));
      }
    };
    renderTimer();
    return h('div', { class: 'stack wait-board' },
      stage,
      h('section', { class: 'card-box' },
        h('h3', {}, L('waitingChoose')),
        h('div', { class: 'choices', style: { '--cols': 3 } }, COPING_CHOICES.map((c) => h('button', {
          type: 'button', class: 'choice', onclick: () => openCoping(c),
        }, h('span', { class: 'emoji' }, c[0]), h('span', { class: 'label' }, ctx.lang() === 'dr' ? formatDarijaText({ ar: c[3], dr: c[2] }) : c[1]))))),
      activityBox);
  }


  const routineTabs = (current) => h('div', { class: 'sched-tabs' }, state.routines.map((r) => h('button', {
    type: 'button', class: `sched-tab${r.id === current.id ? ' on' : ''}`, onclick: () => setPrefs({ routineId: r.id }),
  }, h('span', { class: 'emoji' }, r.emoji), h('span', {}, routineLabel(r, ctx.lang())))));

  function stepRow(step, log, isCurrent) {
    const annulled = Boolean(step.annulled);
    const isDone = Boolean(log) && !annulled;
    // Lot L (L3-c) : l'enfant peut décocher sans bruit (erreur de toucher), puis recocher.
    const toggle = () => { if (!isDone) check(step); else uncheck(step); };
    // I5 : frise verticale — le point, les mots « Fait » / « Après » et la pastille MAINTENANT.
    const sub = isDone ? schedWord('done', ctx.lang()) : (isCurrent ? null : schedWord('after', ctx.lang()));
    return h('div', { class: `sched-row${isDone ? ' done' : ''}${annulled ? ' annulled' : ''}${isCurrent ? ' current' : ''}${step.surprise || step.replacedToday ? ' surprise' : ''}`, dataset: { step: step.id } },
      // I9 (E09) : la maquette montre des cartes sans case visible. Une étape simple
      // se coche donc en touchant la carte ; une étape à micro-étapes ouvre son panneau.
      h('button', { type: 'button', class: 'sched-step', onclick: () => (step.sub && step.sub.length ? openStep(step) : toggle()) }, stepVisual(step), stepLabel(step, ctx.lang()),
        sub ? h('small', { class: 'sched-sub' }, sub) : null,
        step.surprise ? h('span', { class: 'chip-surprise' }, L('chipChange')) : null,
        step.replacedToday ? h('span', { class: 'chip-surprise' }, L('insteadOf', { text: step.origFr })) : null,
        annulled ? h('span', { class: 'chip-annulled' }, L('annulled')) : null,
        step.sub ? h('span', { class: 'sub-hint' }, L('smallSteps')) : null),
      isCurrent ? h('span', { class: 'now-pill' }, L('now')) : null,
      annulled && ctx.isParent() ? h('div', { class: 'row step-parent-actions' }, btn(L('restoreStep'), () => restoreStep(step), 'ghost tiny')) : null,
      !annulled && ctx.isParent() && !step.surprise ? h('div', { class: 'row step-parent-actions' },
        btn(L('replace'), () => replaceStepDialog(step), 'ghost tiny'),
        btn(L('notToday'), () => skipStepToday(step), 'ghost tiny')) : null,
      isDone && ctx.isParent() ? h('span', { class: 'sched-auto' }, log.autonomy === 'seule' ? L('alone') : L('withPrompt')) : null,
      // v10.74 (lot design D) : « Rétablir » reste derrière le cadenas parent.
      // En mode enfant, l'étape annulée garde son repère barré, mais aucune action n'est offerte.
      annulled ? (ctx.isParent()
        ? h('button', { type: 'button', class: 'sched-check', 'aria-label': L('restoreStep'), onclick: () => restoreStep(step) }, '↩')
        : h('span', { class: 'sched-check locked', 'aria-hidden': 'true' }, '🔒'))
        : h('button', { type: 'button', class: 'sched-check', 'aria-label': isDone ? L('doneAria') : L('checkAria'), onclick: toggle }, isDone ? '✔' : ''));
  }

  function stepsView(steps, done) {
    const active = steps.filter((s) => !s.annulled);
    if (!active.length) return h('p', { class: 'note' }, L('noSteps'));
    const firstOpen = active.find((s) => !done.has(s.id));
    // Lot N2 : les étapes de la journée sont une portée du défilement pour contacteurs.
    return [h('div', { class: 'sched-list', 'data-scan-scope': 'day' }, steps.map((step) => stepRow(step, done.get(step.id), step === firstOpen))),
      firstOpen ? null : praise(schedWord('dayDone', ctx.lang()))];
  }

  function firstThenView(steps, done) {
    const open = steps.filter((s) => !s.annulled && !done.has(s.id));
    if (!open.length) return praise(L('allDone'));
    const [now, then] = open;
    const timer = stepTimer(now);
    stopTimer = timer.stop;
    return h('div', { class: 'ft-view' },
      h('div', { class: 'ft-now' }, h('span', { class: 'ft-title' }, L('now')),
        h('button', { type: 'button', class: 'big-card sched-big', onclick: () => openStep(now) }, stepVisual(now), stepLabel(now, ctx.lang()))),
      then ? h('div', { class: 'ft-next' }, h('span', { class: 'ft-title' }, L('then')), h('div', { class: 'big-card small-card' }, stepVisual(then, false), stepLabel(then, ctx.lang()))) : null,
      timer.element,
      btn(L('finished'), () => check(now, { fromTimer: true }), 'primary wide sched-finish'));
  }

  // Sablier silencieux par défaut : le disque se remplit doucement, sans chiffres ni son.
  // Le compte à rebours chiffré est une option parentale ; aucune relance vocale automatique.
  function stepTimer(step) {
    const showNumbers = getTimerShowNumbers();
    const total = Math.max(1, Number(step.minutes) || 5) * 60;
    let remaining = total;
    let interval = 0;
    const disc = h('div', { class: 'tt-disc' });
    const clock = h('span', { class: 'tt-clock' });
    const alert = h('p', { class: 'tt-alert', 'aria-live': 'polite' });
    const draw = () => {
      const view = timerVisualState(remaining, total, showNumbers);
      disc.style.setProperty('--p', String(view.fraction));
      clock.hidden = !view.showClock;
      if (view.showClock) clock.textContent = `${Math.floor(remaining / 60)}:${String(Math.floor(remaining % 60)).padStart(2, '0')}`;
    };
    const tick = () => {
      remaining = Math.max(0, remaining - 1);
      if (!remaining) { clearInterval(interval); alert.textContent = L('timeNext'); }
      draw();
    };
    const start = btn(L('launchTimer'), () => { if (interval) return; interval = setInterval(tick, 1000); start.disabled = true; }, 'ghost');
    draw();
    return { element: h('div', { class: 'tt' }, h('div', { class: 'tt-row' }, disc, clock), alert, start), stop: () => clearInterval(interval) };
  }

  // Toucher une étape : on l'entend ; si elle a des micro-étapes, elles s'ouvrent à cocher.
  function openStep(step) {
    sayStep(step, ctx.lang());
    if (!step.sub || !step.sub.length) return;
    let close = () => {};
    const board = sequenceBoard(step.sub, { onComplete: () => { close(); check(step); } });
    const label = ctx.lang() === 'dr' ? (formatDarijaText(step) || step.fr) : ctx.lang() === 'ar' ? arabicStep(step) : step.fr;
    close = openDialog(`${step.emoji} ${label}`, h('p', { class: 'note' }, L('touchSub')), board.element);
  }

  // Note discrète de l'adulte : la prochaine coche compte « seule » ou « avec rappel ».
  // v10.74 (lot design D) : réservée à l'adulte. L'enfant ne peut pas se noter lui-même.
  function autonomyBar() {
    if (!ctx.isParent()) return null;
    const choice = (value, text) => h('button', { type: 'button', class: `pill-btn${nextAutonomy === value ? ' on' : ''}`, dataset: { v: value }, onclick: () => set(value) }, text);
    const bar = h('div', { class: 'auto-bar' }, h('span', {}, L('nextCheck')), choice('seule', L('alone')), choice('rappel', L('withPrompt')));
    function set(value) { nextAutonomy = value; bar.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === value)); }
    return bar;
  }

  async function saveDayOverride(routineId, stepId, patch) {
    const currentRoutineOv = { ...((state.overrides && state.overrides[routineId]) || {}), [stepId]: patch };
    const map = { ...(state.overrides || {}), [routineId]: currentRoutineOv };
    await db.putScheduleConfig({ id: OVERRIDES_ID, day: dayKey(), map });
    state = { ...state, overrides: map };
    rerender();
  }

  async function clearDayOverrides(routineId) {
    const map = { ...(state.overrides || {}) };
    delete map[routineId];
    await db.putScheduleConfig({ id: OVERRIDES_ID, day: dayKey(), map });
    state = { ...state, overrides: map };
    rerender();
  }

  async function skipStepToday(step) {
    const { routine } = todaySteps(state);
    const current = (state.overrides[routine.id] || {})[step.id] || {};
    await saveDayOverride(routine.id, step.id, { ...current, skipToday: true });
  }

  async function restoreStep(step) {
    const { routine } = todaySteps(state);
    const current = (state.overrides[routine.id] || {})[step.id] || {};
    await saveDayOverride(routine.id, step.id, { ...current, skipToday: false });
  }

  function replaceStepDialog(step, onPermanent = null) {
    const { routine } = todaySteps(state);
    let close = () => {};
    let scope = onPermanent ? 'perm' : 'today';
    const customEmoji = h('input', { value: step.emoji || '⭐', maxlength: 6, style: { width: '64px' } });
    const customFr = h('input', { value: step.fr || '', placeholder: 'Activité en français (ex. Jeux de société)' });
    const customDr = h('input', { value: step.dr || '', placeholder: 'Darija en lettres latines (ex. Nl3eb f dar)' });
    const customAr = h('input', { value: step.ar || '', placeholder: 'بالدارجة', dir: 'rtl' });
    const customMin = h('input', { type: 'number', value: String(step.minutes || 30), min: 1, max: 300, style: { width: '80px' } });

    const applyReplacement = async (emoji, fr, dr, ar, minutes) => {
      noterEtapesDuParent([fr]);
      if (onPermanent || scope === 'perm') {
        const updatedSteps = routine.steps.map((s) => (s.id === step.id ? { ...s, emoji, fr, dr, ar, minutes, sub: null } : s));
        const routines = state.routines.map((r) => (r.id === routine.id ? { ...r, steps: updatedSteps } : r));
        state = { ...state, routines };
        await saveRoutines(routines);
        if (state.overrides?.[routine.id]?.[step.id]) {
          const map = { ...state.overrides, [routine.id]: { ...state.overrides[routine.id] } };
          delete map[routine.id][step.id];
          await db.putScheduleConfig({ id: OVERRIDES_ID, day: dayKey(), map });
          state = { ...state, overrides: map };
        }
      } else {
        await saveDayOverride(routine.id, step.id, { step: { emoji, fr, dr, ar, minutes, sub: null } });
        await recordTrial('A.6', 'plus', { item: `remplacement:${step.fr}->${fr}`, meta: { source: 'replace-step', routine: routine.id } });
      }
      close();
      rerender();
      speak(ctx.lang() === 'ar' ? `اليوم سنفعل: ${enArabe(fr, 'ar')}` : ctx.lang() === 'dr' && ar ? `اليوم غانديرو: ${ar}` : `Aujourd’hui, on remplace par : ${fr}`, { lang: voiceLang() });
    };

    const scopeBar = onPermanent ? null : h('div', { class: 'seg' },
      btn('📅 Juste pour aujourd’hui', () => { scope = 'today'; scopeBar.children[0].classList.add('active'); scopeBar.children[1].classList.remove('active'); }, 'active'),
      btn('📌 Toujours dans cette routine', () => { scope = 'perm'; scopeBar.children[1].classList.add('active'); scopeBar.children[0].classList.remove('active'); }, ''));

    close = openDialog(`🔄 Remplacer « ${step.fr} »`,
      h('p', { class: 'note' }, 'Si une activité n’est pas possible (ex. météo, imprévu), remplacez-la à l’avance pour éviter toute frustration à l’enfant.'),
      scopeBar,
      h('h4', {}, '1. Choisir une activité prête en 1 clic :'),
      h('div', { class: 'choices', style: { '--cols': 2 } }, STEP_REPLACEMENTS.map(([emoji, fr, dr, ar, minutes]) =>
        h('button', { type: 'button', class: 'choice', onclick: () => applyReplacement(emoji, fr, dr, ar, minutes) },
          h('span', { class: 'emoji' }, emoji), h('span', { class: 'label' }, ctx.lang() === 'dr' ? formatDarijaText({ ar, dr }) : fr)))),
      h('h4', {}, '2. Ou écrire votre propre activité :'),
      h('div', { class: 'ed-grid' },
        h('label', { class: 'ed-field' }, h('span', {}, 'Émoji'), customEmoji),
        h('label', { class: 'ed-field' }, h('span', {}, 'Français'), customFr),
        h('label', { class: 'ed-field' }, h('span', {}, 'Darija (latin)'), customDr),
        h('label', { class: 'ed-field' }, h('span', {}, 'Darija (arabe)'), customAr),
        h('label', { class: 'ed-field' }, h('span', {}, 'Durée (min)'), customMin)),
      btn('✅ Valider cette activité personnalisée', () => {
        if (!customFr.value.trim()) return;
        applyReplacement(customEmoji.value.trim() || '⭐', customFr.value.trim(), customDr.value.trim(), customAr.value.trim(), Math.max(1, Number(customMin.value) || 20));
      }, 'primary'));
  }

  function parentTools(routine) {
    const reading = h('select', { 'aria-label': 'Je sais déjà lire', onchange: (e) => setPrefs({ reading: e.target.value }) },
      READING.map(([v, label]) => h('option', { value: v, selected: v === state.prefs.reading }, label)));
    const hasOv = state.overrides && state.overrides[routine.id] && Object.keys(state.overrides[routine.id]).length > 0;
    return h('section', { class: 'card-box sched-parent' }, h('h3', {}, L('adultChoice')),
      h('p', { class: 'note' }, L('tip')),
      h('div', { class: 'row' },
        btn(L('addSurprise'), () => surpriseDialog(routine), 'ghost'),
        btn(L('editRoutine'), () => { view = 'editor'; rerender(); }, 'ghost'),
        hasOv ? btn(L('restoreToday'), () => clearDayOverrides(routine.id), 'ghost') : null,
        btn(L('printBoard'), printSheet, 'ghost')),
      h('label', { class: 'check' }, `${L('alreadyRead')} `, reading));
  }

  function surpriseDialog(routine) {
    let close = () => {};
    const choose = async ([emoji, fr, dr, ar, minutes]) => {
      const { steps } = todaySteps({ ...state, surprise: null });
      const done = doneIds(routine.id);
      const open = steps.findIndex((s) => !s.annulled && !done.has(s.id));
      const surprise = { id: SURPRISE_ID, day: dayKey(), routineId: routine.id, at: open < 0 ? steps.length : open, step: S(uid('surprise'), fr, dr, ar, emoji, minutes, { surprise: true }) };
      await db.putScheduleConfig(surprise);
      state = { ...state, surprise };
      close();
      rerender();
      speak(ctx.lang() === 'ar' ? `تغيير! الآن: ${enArabe(fr, 'ar')}` : arabicText() ? `تبديل! دابا ${ar}` : `Changement ! Maintenant : ${fr}`, { lang: voiceLang() });
    };
    const clear = async () => { await db.deleteScheduleConfig(SURPRISE_ID); state = { ...state, surprise: null }; close(); rerender(); };
    close = openDialog('🔀 Un changement aujourd’hui',
      h('p', { class: 'note' }, 'L’imprévu s’ajoute avant la prochaine étape. Montrez-le à l’enfant pour la préparer.'),
      h('div', { class: 'choices', style: { '--cols': 2 } }, SURPRISES.map((s) => h('button', { type: 'button', class: 'choice', onclick: () => choose(s) },
        h('span', { class: 'emoji' }, s[0]), h('span', { class: 'label' }, s[1])))),
      state.surprise ? btn('Retirer le changement du jour', clear, 'ghost') : null);
  }

  // Fiche imprimable fidèle au tableau plastifié : deux colonnes, ronds vides à cocher au feutre.
  function printSheet() {
    const column = (id) => {
      const routine = state.routines.find((r) => r.id === id);
      if (!routine) return null;
      return h('div', { class: 'ps-col' }, h('h2', {}, `${routine.emoji} ${routine.title.toUpperCase()}`),
        routine.steps.filter((s) => !s.hidden).map((s, i) => h('div', { class: 'ps-row' }, h('span', { class: 'ps-num' }, String(i + 1)),
          stepVisual(s, false), h('span', { class: 'ps-label' }, s.fr, h('small', {}, s.dr)), h('span', { class: 'ps-circle' }))));
    };
    const area = h('div', { class: 'print-area' }, h('div', { class: 'print-sheet routine-sheet' },
      h('h1', {}, `Ma routine quotidienne · ${firstName()}`), h('div', { class: 'ps-cols' }, column('matin'), column('soir'))));
    document.body.append(area);
    const cleanup = () => { area.remove(); window.removeEventListener('afterprint', cleanup); };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => window.print(), 300);
  }

  // ---------- Éditeur parent ----------
  function editorView() {
    if (!ctx.isParent()) { view = 'child'; return childView(); }
    const routine = state.routines.find((r) => r.id === state.prefs.routineId) || state.routines[0];
    const update = async (steps) => {
      const routines = state.routines.map((r) => (r.id === routine.id ? { ...r, steps } : r));
      state = { ...state, routines };
      await saveRoutines(routines);
      rerender();
    };
    const actions = {
      patch: (i, values) => update(routine.steps.map((s, j) => (j === i ? { ...s, ...values } : s))),
      move: (i, d) => {
        const j = i + d;
        if (j < 0 || j >= routine.steps.length) return;
        const steps = [...routine.steps];
        [steps[i], steps[j]] = [steps[j], steps[i]];
        update(steps);
      },
      // v10.6 (C11) : 2 touchers au lieu d'une boîte système bloquante.
      remove: (i, b) => {
        if (b && !b.dataset.armed) {
          b.dataset.armed = '1'; b.textContent = 'Confirmer 🗑 ?';
          setTimeout(() => { if (b.dataset.armed) { delete b.dataset.armed; b.textContent = '🗑'; } }, 4000);
          return;
        }
        update(routine.steps.filter((_, j) => j !== i));
      },
    };
    const add = () => update([...routine.steps, S(uid('step'), 'Nouvelle étape', '', '', '⭐', 5)]);
    const reset = async (e) => {
      const b = e && e.currentTarget;
      if (b && !b.dataset.armed) {
        b.dataset.armed = '1'; b.textContent = 'Toucher encore pour remettre (les photos restent)';
        setTimeout(() => { if (b.dataset.armed) { delete b.dataset.armed; b.textContent = '↺ Remettre le tableau d’origine'; } }, 4000);
        return;
      }
      state = { ...state, routines: DEFAULT_ROUTINES() };
      await saveRoutines(state.routines);
      rerender();
    };
    return h('div', { class: 'sched-wrap editor' },
      h('div', { class: 'row' }, btn('✔ Terminé', () => { view = 'child'; wizard = null; rerender(); }, 'primary'), btn('↺ Remettre le tableau d’origine', reset, 'ghost tiny')),
      routineTabs(routine),
      voiceWizard(routine, actions),
      h('p', { class: 'note' }, '📷 sur l’image : mettre une vraie photo (son lit, son tapis de prière, sa brosse à dents). 🎙️ : enregistrer votre voix.'),
      h('div', { class: 'ed-steps' }, routine.steps.map((step, i) => stepEditor(step, i, actions))),
      btn('➕ Ajouter une étape', add, 'primary'));
  }

  // v10.38 (pépite « Séquences avec voix sécurisante », First Then) : la voix du parent sur chaque étape,
  // enregistrée à la suite, étape par étape. Les voix restent dans le téléphone.
  function voiceWizard(routine, { patch }) {
    const steps = routine.steps;
    const count = (key) => steps.filter((s) => s[key]).length;
    const summary = h('p', { class: 'note voice-summary' }, `🎙️ Votre voix : français ${count('audioFr')}/${steps.length} étapes · darija ${count('audioDr')}/${steps.length} étapes.`);
    if (!canRecord()) return summary;
    if (!wizard) {
      return h('div', { class: 'voice-wizard-start' }, summary,
        h('div', { class: 'row wrap' },
          btn('🎙️ Ma voix étape par étape (FR)', () => { wizard = { lang: 'fr', i: 0 }; rerender(); }, 'ghost tiny'),
          btn('🎙️ Étape par étape (darija)', () => { wizard = { lang: 'dr', i: 0 }; rerender(); }, 'ghost tiny')));
    }
    const i = Math.min(wizard.i, steps.length - 1);
    const step = steps[i];
    if (!step) { wizard = null; return summary; }
    const key = wizard.lang === 'dr' ? 'audioDr' : 'audioFr';
    const text = wizard.lang === 'dr' ? (formatDarijaText(step) || step.fr) : step.fr;
    let stop = null;
    const rec = btn(step[key] ? '🎙️ Refaire' : '🎙️ Enregistrer', async () => {
      if (stop) { const blob = await stop(); stop = null; await patch(i, { [key]: blob }); return; }
      try { stop = await startRecording(); rec.textContent = '⏹ Arrêter'; rec.classList.add('recording'); } catch { rec.textContent = 'Micro refusé'; }
    }, 'primary');
    const go = (d) => { wizard = { ...wizard, i: Math.max(0, Math.min(steps.length - 1, i + d)) }; rerender(); };
    return h('div', { class: 'voice-wizard card-box' },
      h('p', { class: 'note' }, `Étape ${i + 1} sur ${steps.length} · ${wizard.lang === 'dr' ? 'darija' : 'français'}. Dites la phrase calmement, comme à la maison.`),
      h('div', { class: 'voice-wizard-step' }, stepVisual(step, false), h('strong', {}, text), step[key] ? h('span', { class: 'voice-ok' }, '✔ voix enregistrée') : null),
      h('div', { class: 'row wrap center' },
        btn('←', () => go(-1), 'ghost tiny'), rec,
        step[key] ? btn('▶ Écouter', () => playBlob(step[key]), 'ghost tiny') : null,
        i < steps.length - 1 ? btn('Suivante →', () => go(1), 'ghost') : btn('✔ Fini', () => { wizard = null; rerender(); }, 'ghost')),
      summary);
  }

  function stepEditor(step, i, { patch, move, remove }) {
    const field = (key, label, attrs = {}) => h('label', { class: 'ed-field' }, h('span', {}, label),
      h('input', { value: step[key] ?? '', ...attrs, onchange: (e) => patch(i, { [key]: attrs.type === 'number' ? Math.max(1, Number(e.target.value) || 1) : e.target.value }) }));
    return h('div', { class: `ed-step${step.hidden ? ' is-hidden' : ''}` },
      h('div', { class: 'ed-step-head' }, h('span', { class: 'ed-num' }, String(i + 1)), stepVisual(step),
        h('div', { class: 'row' },
          btn('🔄 Remplacer par…', () => replaceStepDialog(step, true), 'ghost tiny'),
          btn('↑', () => move(i, -1), 'ghost tiny'), btn('↓', () => move(i, 1), 'ghost tiny'),
          btn(step.hidden ? '🙈 Masquée' : '👁 Visible', () => patch(i, { hidden: !step.hidden }), 'ghost tiny'), btn('🗑', (e) => remove(i, e.currentTarget), 'ghost tiny'))),
      h('div', { class: 'ed-grid' }, field('emoji', 'Image', { maxlength: 8 }), field('fr', 'Français'), field('dr', 'Darija (lettres latines)'),
        field('ar', 'Darija (lettres arabes)', { dir: 'rtl' }), field('minutes', 'Durée (min)', { type: 'number', min: 1, max: 600 })),
      h('div', { class: 'row' }, voiceButtons(step, 'fr', (v) => patch(i, v)), voiceButtons(step, 'dr', (v) => patch(i, v))));
  }

  function voiceButtons(step, lang, save) {
    const key = lang === 'dr' ? 'audioDr' : 'audioFr';
    const name = lang === 'dr' ? 'Darija' : 'FR';
    if (!canRecord()) return h('span', { class: 'note' }, 'Micro indisponible');
    let stop = null;
    const rec = btn(`🎙️ Voix ${name}`, async () => {
      if (stop) { const blob = await stop(); stop = null; save({ [key]: blob }); return; }
      try { stop = await startRecording(); rec.textContent = '⏹ Arrêter'; rec.classList.add('recording'); } catch { rec.textContent = 'Micro refusé'; }
    }, 'ghost tiny');
    return h('span', { class: 'voice-btns' }, rec,
      step[key] ? btn('▶', () => playBlob(step[key]), 'ghost tiny') : null,
      step[key] ? btn('✖', () => save({ [key]: null }), 'ghost tiny') : null);
  }

  return root;
}
