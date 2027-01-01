// ex-schedule.js — Planning visuel de l'enfant, « Ma routine quotidienne » (fidèle à son tableau plastifié MATIN / SOIR).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, deux-touchers.js, util.js, speech.js, media.js, aba.js, visuals.js, widgets.js, timer.js, coping-choices.js, schedule-day.js, schedule-editor.js, schedule-changements.js, schedule-langues.js…
// API exportée : scheduleView, loadToday, DEFAULT_ROUTINES, COPING_CHOICES, motAJour.
// État partagé : state.routines, state.prefs, state.overrides, state.imprevus, state.logs, state.jour.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a13.mjs et e2e généraux.
// v6 : Planning visuel de l'enfant, « Ma routine quotidienne » (fidèle à son tableau plastifié MATIN / SOIR).
// Modes enfant : « Pas à pas » (ronds à cocher) et « Maintenant / Ensuite » (une étape à la fois + sablier).
// Mode parent : éditeur des étapes (ordre, durée, masquer, supprimer, photo, voix FR / Darija), changement surprise,
// estompage des images (« Je sais déjà lire »), fiche à imprimer. Chaque coche alimente les essais ABA liés.
// Tout reste dans le téléphone (IndexedDB : schedule_logs, schedule_config, visual_overrides).
import * as db from '../db.js';
import { sansDoubleToucher } from './deux-touchers.js';
import { h, btn, uid, dayKey, skeleton } from './util.js';
import { speak, sayCard, playBlob, stopSpeaking, arabicVoiceLikely, noterEtapesDuParent, aSaVoix } from '../speech.js';
import { playClap } from '../media.js';
import { recordTrial, firstName, midName, profile } from './aba.js';
import { rateFromOutcome } from './auto-rating.js';
import { renderVisual, cleDuMot } from './visuals.js';
import { sequenceBoard, praise, bigCard } from './widgets.js';
import { getTimerShowNumbers, timerVisualState } from './timer.js';
import { SEQUENCES } from './content.js';
import { tx, routineLabel, getActiveLang } from './section-i18n.js';
import { formatDarijaText, isExtraLang } from './languages.js';
import { arabicText as enArabe } from './ecran-arabe.js';
import { COPING_CHOICES } from './coping-choices.js';
import { growGardenOncePerDay } from './rewards-kids.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { momentDuJour, routineDuMoment, avecDefauts, motsFratrie, titreWeekend, suivreProfil, remplacerEtape, remettreOrigine, lireImprevus, avecImprevus } from './schedule-day.js';
import { creerEditeur, imprimerRoutines } from './schedule-editor.js';
import { etapeDans, phraseJournee, texteEtape } from './schedule-langues.js';
import { STEP_REPLACEMENTS, creerChangements } from './schedule-changements.js';
import { bout } from './texte-dit.js';

const noter = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `caught_${code}:${error?.name || 'error'}`, { module: 'modules/ex-schedule.js', sev: 'warn' });

// Lot I (I5, maquette E09) : petits mots de la frise verticale, dans la langue de l'enfant.
// Lot AL (A13-23) : darija en lettres latines (drLat) et 7 autres langues ; avant, « Fait » et « Après » y restaient en français.
const SCHED_WORDS = {
  now: { fr: 'nous sommes à l’étape {n}', en: 'we are at step {n}', dr: 'حنا ف المرحلة {n}', drLat: '7na f lmar7ala {n}', ar: 'نحن في الخطوة {n}', es: 'estamos en el paso {n}', de: 'wir sind bei Schritt {n}', it: 'siamo al passo {n}', pt: 'estamos no passo {n}', nl: 'we zijn bij stap {n}', tr: '{n}. adımdayız', zh: '我们在第 {n} 步' },
  done: { fr: 'Fait', en: 'Done', dr: 'سالينا', drLat: 'Salina', ar: 'تم', es: 'Hecho', de: 'Fertig', it: 'Fatto', pt: 'Feito', nl: 'Klaar', tr: 'Bitti', zh: '完成' },
  after: { fr: 'Après', en: 'After', dr: 'من بعد', drLat: 'Men b3d', ar: 'بعد', es: 'Después', de: 'Danach', it: 'Dopo', pt: 'Depois', nl: 'Daarna', tr: 'Sonra', zh: '之后' },
  allDone: { fr: 'tout est fini', en: 'all done', dr: 'كلشي سالا', drLat: 'kolchi sala', ar: 'كل شيء انتهى', es: 'todo terminado', de: 'alles fertig', it: 'tutto finito', pt: 'tudo terminado', nl: 'alles klaar', tr: 'hepsi bitti', zh: '全部完成' },
  // Lot L (L3-d) : la fin de journée se dit avec Nour, jamais avec un score.
  dayDone: { fr: 'Bravo, ta journée est finie', en: 'Well done, your day is finished', dr: 'برافو، نهارك سالا', drLat: 'Bravo, nharek sala', ar: 'أحسنت، انتهى يومك' },
  // Lot AL (A13-17) : après Matin, École ou Week-end, la journée continue.
  partDone: { fr: 'Bravo, tout est fait', en: 'Well done, all done', dr: 'برافو، كلشي سالا', drLat: 'Bravo, kolchi sala', ar: 'أحسنت، انتهى كل شيء' },
};
function schedWord(key, lang, vars = {}) {
  const table = SCHED_WORDS[key] || SCHED_WORDS.done;
  const raw = (lang === 'dr' ? formatDarijaText({ ar: table.dr, dr: table.drLat }) : table[lang]) || table.fr;
  return String(raw).replace(/\{(\w+)\}/g, (match, name, place) => (vars[name] !== undefined ? bout(vars[name], lang, name, !place) : match));
}
// Fin d'une routine : la même phrase est écrite et dite. « Ta journée est finie » seulement après la routine du soir.
const motFin = (routine) => (routine.id === 'soir' ? 'dayDone' : 'partDone');
const finEcrite = (routine, lang) => (isExtraLang(lang) ? tx('allDone', lang) : schedWord(motFin(routine), lang));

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

// Lot AL (A13-05) : `goalId` seulement quand l'étape est vraiment l'objectif (toilettes X.2, dents W.3). Manger n'est pas
// « Mettre la table », s'habiller n'est pas « Choisir ses habits », une douche n'est pas toute la routine.
const toilets = (id) => S(id, 'Aller aux toilettes', 'Nemchi l twalit', 'نمشي للطواليط', '🚽', 5, { goalId: 'X.2', sub: TOILET });
const prayer = (id) => S(id, 'Faire les ablutions et la prière', 'Ndir l wudu w nsalli', 'ندير الوضوء ونصلي', '🤲', 10, { sub: WUDU });
const breakfast = (id) => S(id, 'Prendre le petit-déjeuner', 'Nfter', 'نفطر', '🥣', 15);
const dress = (id) => S(id, 'S’habiller', 'Nlbes hwayji', 'نلبس حوايجي', '👕', 10, { sub: DRESS });
const teeth = (id) => S(id, 'Se brosser les dents', 'Nghsel snani', 'نغسل سناني', '🪥', 3, { goalId: 'W.3', sub: TEETH });
const homework = (id) => S(id, 'Faire ses devoirs', 'Ndir ttamarin', 'ندير التمارين', '📚', 30);
const story = (id) => S(id, 'Lire une histoire', 'Nqra qissa', 'نقرا قصة', '📖', 10);

// 11.07 (réponse 27) : frère, sœur et ville viennent du profil (schedule-day.js).
const sibling = (id) => { const { fr, dr, ar, emoji, auto } = motsFratrie(profile); return S(id, fr, dr, ar, emoji, 30, { auto }); };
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
    S('s-douche', 'Prendre sa douche', 'Ndouwech', 'ندوش', '🚿', 15, { sub: SHOWER }),
    S('s-diner', 'Dîner', 'Nt3echa', 'نتعشى', '🍽️', 20),
    S('s-dents', 'Se brosser les dents / Aller aux toilettes', 'Nghsel snani w nemchi l twalit', 'نغسل سناني ونمشي للطواليط', '🪥', 5, { goalId: 'W.3', sub: [...TEETH, ...TOILET] }),
    prayer('s-priere'), story('s-histoire'),
    S('s-coucher', 'Se coucher', 'Nn3ess', 'ننعس', '😴', 5),
  ] },
  { id: 'ecole', title: 'Journée d’école', emoji: '🏫', steps: [
    S('e-lever', 'Se lever', 'Nfiq', 'نفيق', '⏰', 5), toilets('e-toilettes'), dress('e-habiller'), breakfast('e-petitdej'), teeth('e-dents'),
    S('e-cartable', 'Préparer le cartable', 'Nwejjed l mehfda', 'نوجد المحفظة', '🎒', 5, { sub: BAG }),
    S('e-ecole', 'Aller à l’école', 'Nemchi l medrasa', 'نمشي للمدرسة', '🏫', 240),
    S('e-retour', 'Rentrer à la maison', 'Nrje3 l dar', 'نرجع للدار', '🏠', 15),
    S('e-gouter', 'Prendre le goûter', 'Nakoul l-gouté', 'ناكل الڭوتي', '🍪', 15), homework('e-devoirs'),
  ] },
  { id: 'weekend', title: titreWeekend(profile.city), emoji: '🏡', steps: [
    S('w-petitdej', 'Petit-déjeuner en famille', 'Nfter m3a l3a2ila', 'نفطر مع العائلة', '🥣', 20), dress('w-habiller'),
    S('w-ranger', 'Ranger sa chambre', 'Nrettab bit', 'نرتب بيتي', '🧸', 15),
    S('w-mer', 'Promenade au bord de la mer', 'Ntsara 7da l b7er', 'نتسارا حدا البحر', '🌊', 60),
    sibling('w-sibling'),
    S('w-dejeuner', 'Déjeuner en famille', 'Ntghedda', 'نتغدى', '🍲', 30),
    S('w-ongles', 'Couper ses ongles et soins', 'Nqette3 dfari', 'نقطع ضفاري', '💅', 10, { sub: NAILS }),
    S('w-calme', 'Temps calme', 'Nrta7', 'نرتاح', '🛋️', 30), story('w-histoire'),
  ] },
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

const READING = [['0', 'imageText'], ['1', 'imageFaded'], ['2', 'textOnly']]; // Lot AL (A19-42) : clés de section-i18n.js, déjà traduites

// ---------- Lecture / écriture ----------
// v11.05 : une activité choisie avant la correction du mot garde son ancien texte dans le téléphone. Elle est relue avec le nouveau, comme le son.
const ANCIENS = { 'نلعب البوزل فالدار': '🧩', 'نرسم ونلون': '🎨', 'ننكز فالترامبولين': '🤸‍♀️' };
// Lot AK : « Toilettes » se dit طواليط, « dormir » se dit ننعس. 11.07 (réponses d'Aziz, 23/12, 23:42) : devoirs, goûter et appel vidéo.
const TEXTES_CORRIGES = { 'نمشي لبيت الما': ['Nemchi l twalit', 'نمشي للطواليط'], 'نغسل سناني ونمشي لبيت الما': ['Nghsel snani w nemchi l twalit', 'نغسل سناني ونمشي للطواليط'], نعس: ['Nn3ess', 'ننعس'],
  'ندير الواجبات': ['Ndir ttamarin', 'ندير التمارين'], 'ناكل شي حاجة': ['Nakoul l-gouté', 'ناكل الڭوتي'], 'نعيطو فالتيليفون': ['N3ayto b l-vidéo', 'نعيطو بالفيديو'] };
export const motAJour = (step) => {
  const direct = step && TEXTES_CORRIGES[step.ar];
  if (direct) return { ...step, dr: direct[0], ar: direct[1] };
  const neuf = step && ANCIENS[step.ar] && STEP_REPLACEMENTS.find((r) => r[0] === ANCIENS[step.ar]);
  return neuf ? { ...step, dr: neuf[2], ar: neuf[3] } : step;
};
const joursAJour = (map) => Object.fromEntries(Object.entries(map).map(([r, o]) => [r, Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, v?.step ? { ...v, step: motAJour(v.step) } : v]))]));
async function loadState() {
  const jour = dayKey();
  const [config, prefs, surprise, overrides, logs] = await Promise.all([
    db.getScheduleConfig(CONFIG_ID),
    db.getScheduleConfig(PREFS_ID),
    db.getScheduleConfig(SURPRISE_ID),
    db.getScheduleConfig(OVERRIDES_ID),
    db.getScheduleLogsOfDay(jour),
  ]);
  const origine = DEFAULT_ROUTINES();
  const gardees = Array.isArray(config?.routines) && config.routines.length ? config.routines : null;
  if (gardees) etapesEcrites(gardees);
  noterEtapesDuParent(Object.values((overrides && overrides.map) || {}).flatMap((r) => Object.values(r || {}).map((o) => o?.step?.fr)));
  const routines = gardees ? suivreProfil(avecDefauts(gardees, origine), profile).map((r) => ({ ...r, steps: r.steps.map(motAJour) })) : origine;
  return {
    jour,
    routines,
    // Lot AL (A13-02) : la routine affichée suit l'heure ; le choix de l'adulte vaut pour ce moment de la journée.
    prefs: { mode: 'steps', reading: '0', ...(prefs || {}), routineId: routineDuMoment(prefs, routines) },
    imprevus: lireImprevus(surprise, jour),
    overrides: overrides && overrides.day === jour ? joursAJour(overrides.map || {}) : {},
    logs,
  };
}
const etapesEcrites = (routines) => noterEtapesDuParent((routines || []).flatMap((r) => (r.steps || []).map((s) => s.fr))); // Lot AG : les mots du parent restent dits
const saveRoutines = (routines) => etapesEcrites(routines) || db.putScheduleConfig({ id: CONFIG_ID, routines, updatedAt: Date.now() });
const savePrefs = (prefs) => db.putScheduleConfig({ ...prefs, id: PREFS_ID });

// v10.21 (Lot 1) : l'étape parle via la même carte que le reste (voix par langue dans audios[code]).
// Lot AL (A13-14) : un enregistrement vide gardé par une ancienne version ne rend plus l'étape muette.
const vraiSon = (blob) => (blob && blob.size > 0 ? blob : null);
// 11.07 (réponse 27) : « نلعب مع خويا ولا ختي » n'a pas encore son son. En attendant, la vraie voix dit « نلعب مع خويا », puis « ختي ».
const SANS_SON = { 'نلعب مع خويا ولا ختي': 'نلعب مع خويا / ختي' };
const arDit = (step) => (SANS_SON[step.ar] && !aSaVoix(step.ar) ? SANS_SON[step.ar] : step.ar);
const stepCard = (step) => {
  const audios = Object.fromEntries(Object.entries(step.audios || {}).filter(([, blob]) => vraiSon(blob)));
  if (vraiSon(step.audioFr)) audios.fr = step.audioFr;
  if (vraiSon(step.audioDr)) audios.dr = step.audioDr;
  return { id: `step-${step.id}`, fr: step.fr, dr: step.dr, ar: step.ar, sayAr: arDit(step), audios };
};
// La voix du parent d'abord ; dans une autre langue du monde, le texte traduit avec la voix de cette langue (A13-23).
function sayStep(step, lang) {
  if (!step) return Promise.resolve();
  const carte = stepCard(step);
  const traduit = carte.audios[lang] ? '' : etapeDans(step.fr, lang);
  return traduit ? speak(traduit, { lang }) : sayCard(carte, lang);
}
const stepVisual = (step, button = true) => renderVisual({ vkey: step.photo || `step:${step.id}`, emoji: step.emoji, label: step.fr, textes: [step.dr, step.ar] }, { button });
// Lot AL (A19-04) : une étape tapée par le parent, sans darija, reste telle quelle : la voix la dit ainsi (« Goûter », pas « ندوق »).
const stepLabel = (step, lang) => h('span', { class: 'sched-label', dir: lang === 'ar' ? 'rtl' : null, translate: step.dr || step.ar || step.fr === 'Nouvelle étape' ? null : 'no' }, texteEtape(step, lang)); // 11.21 : une seule écriture à la fois
// Petites étapes : dans les autres langues du monde, leur traduction voyage avec elles (sequenceBoard, word-lang.js).
const gestesDans = (sub, lang) => sub.map(([emoji, fr, plus]) => { const mot = etapeDans(fr, lang); return mot ? [emoji, fr, { ...plus, [lang]: mot }] : [emoji, fr, plus]; });

// Étapes visibles aujourd'hui : routine du parent (sans les masquées) + les imprévus du jour, insérés là où ils ont été annoncés.
function todaySteps(state) {
  const routine = state.routines.find((r) => r.id === state.prefs.routineId) || state.routines[0];
  const ov = (state.overrides && state.overrides[routine.id]) || {};
  // v10.15 : une étape annulée n'est plus retirée de la liste. Elle reste visible, barrée,
  // avec « ↩ Rétablir » : l'enfant garde son repère et l'adulte peut revenir en arrière.
  const steps = routine.steps
    .filter((s) => !s.hidden)
    .map((s) => {
      const o = ov[s.id];
      // Lot AL (A13-04) : l'activité du jour n'hérite ni de la voix, ni de la photo, ni de l'objectif de l'étape remplacée.
      const base = o && o.step ? { ...remplacerEtape(s, o.step), id: s.id, replacedToday: true, orig: s } : s;
      return o && o.skipToday ? { ...base, annulled: true } : base;
    });
  return { routine, steps: avecImprevus(steps, state.imprevus || [], routine.id) };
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
  const dialog = sansDoubleToucher(h('dialog', { class: 'sched-dialog' })); // Lot 1 (T2)
  const close = () => { if (dialog.open) dialog.close(); dialog.remove(); };
  dialog.append(h('div', { class: 'stack pad' }, h('h3', {}, title), ...content, btn(tx('close', getActiveLang()), close, 'ghost'))); // Lot AD : « سدي » en darija
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove()); // Lot AL (A13-40) : fermée avec Échap ou le bouton retour d'Android
  dialog.showModal();
  return close;
}

// ---------- Vue principale ----------
// Lot AL (A13-08) : une étape faite « avec rappel » le reste si l'enfant la décoche puis la recoche. Vaut pour la journée.
const aidesDuJour = new Map(); // « jour|routine|étape » → 'rappel'
const HEURE_MS = 60000; // l'heure et le jour sont relus chaque minute
const CALME_MS = 10 * 60000; // la routine ne change pas sous les doigts de l'enfant
const ECRITURE_REFUSEE = "Enregistrement impossible : le stockage du téléphone refuse l'écriture.";

// ctx : { isParent(), lang(), onCleanup(fn) }
export function scheduleView(ctx) {
  const L = (key, vars) => tx(key, ctx.lang(), vars);
  const root = h('div', { class: 'schedule' }, skeleton(4, L('loadingPlanning')));
  let state = null;
  let view = 'child';
  let nextAutonomy = 'seule';
  let stopTimer = () => {};
  let sablier = null; // Lot AL (A13-21) : { cle, total, fin, note } ; il continue quand l'écran est redessiné (cadenas)
  let waitMin = 2;
  let panne = false; // la dernière écriture a été refusée par le téléphone
  let ferme = false;
  let toucheLe = 0;
  const enCours = new Set(); // étapes dont la coche est en train d'être écrite (A13-07)
  const fenetres = new Set();
  const dialogue = (titre, ...contenu) => {
    const close = openDialog(titre, ...contenu);
    fenetres.add(close);
    return () => { fenetres.delete(close); close(); };
  };
  const rerender = () => { if (ferme) return; stopTimer(); stopTimer = () => {}; root.replaceChildren(view === 'editor' ? editorView() : childView()); };
  const onParent = () => {
    if (!ctx.isParent() && view === 'editor') { editeur.fermer(); view = 'child'; }
    if (state && !jourPasse()) rerender();
  };
  document.addEventListener('kalimati-parent', onParent);

  // Lot AL (A13-15, A13-02) : écran resté ouvert la nuit, application rouverte le matin : la journée est relue. La routine du
  // matin laisse la place à celle du soir seulement si personne ne touche l'écran et si aucun sablier ne tourne.
  let relecture = null;
  const relire = () => {
    relecture = relecture || loadState().then((s) => { state = s; sablier = null; rerender(); })
      .catch((error) => noter('journee_non_relue', error)).finally(() => { relecture = null; });
    return relecture;
  };
  const jourPasse = () => { if (dayKey() === state.jour) return false; relire(); return true; };
  const suivreHeure = () => {
    if (!state || view === 'editor' || document.hidden || enCours.size) return;
    const calme = !fenetres.size && !(sablier?.fin > Date.now()) && Date.now() - toucheLe > CALME_MS;
    if (dayKey() !== state.jour || (calme && routineDuMoment(state.prefs, state.routines) !== state.prefs.routineId)) relire();
  };
  const horloge = setInterval(suivreHeure, HEURE_MS);
  document.addEventListener('visibilitychange', suivreHeure);
  root.addEventListener('click', () => { toucheLe = Date.now(); });
  ctx.onCleanup(() => {
    ferme = true;
    stopTimer();
    clearInterval(horloge);
    document.removeEventListener('visibilitychange', suivreHeure);
    document.removeEventListener('kalimati-parent', onParent);
    editeur.fermer();
    fenetres.forEach((close) => close());
  });
  loadState().then((s) => { state = s; rerender(); }).catch((error) => {
    noter('planning_indisponible', error); // Lot AL (A13-53) : la raison va au journal, pas devant l'enfant
    root.replaceChildren(h('p', { class: 'note' }, L('planningUnavailable', { msg: '' }).replace(/[\s:：]+$/, '')));
  });

  // Lot AL (A13-22) : une écriture refusée (mémoire pleine) se voit et va au journal ; elle n'est plus avalée.
  async function ecrire(action, { redessiner = true } = {}) {
    const avant = panne;
    try { await action(); panne = false; } catch (error) { panne = true; noter('routine_non_enregistree', error); }
    if (redessiner || panne !== avant) rerender();
    return !panne;
  }
  const messagePanne = () => (panne ? h('p', { class: 'note', role: 'status' }, ECRITURE_REFUSEE) : null);

  const setPrefs = (patch) => {
    editeur.couper();
    const choix = patch.routineId ? { routineMoment: momentDuJour() } : {};
    state = { ...state, prefs: { ...state.prefs, ...patch, ...choix } };
    if (patch.routineId) sablier = null;
    rerender();
    ecrire(() => savePrefs(state.prefs), { redessiner: false });
  };
  const doneIds = (routineId) => new Map(state.logs.filter((l) => l.routineId === routineId).map((l) => [l.stepId, l]));
  // v10.24 : la darija et l'arabe passent par la voix arabe ; le français reste la langue de secours.
  const arabicText = () => ctx.lang() === 'dr' || ctx.lang() === 'ar';
  const voiceLang = () => (arabicText() ? 'ar' : 'fr');

  // ----- Coche d'une étape : journal + essais ABA liés + renforcement -----
  // Sur téléphone, le son et la voix ne partent que s'ils sont lancés pendant le toucher :
  // on félicite et on annonce l'étape suivante tout de suite, puis on enregistre.
  function cheer(next, routine) {
    // v10.42 (Lot 4.2) : une langue du monde est dite dans sa langue, jamais en français.
    const lang = ctx.lang();
    if (isExtraLang(lang)) {
      if (!next) { speak(tx('allDone', lang), { lang }); return; }
      speak(L('now'), { lang }); // Lot AL (A13-01) : « Maintenant » d'abord, sinon l'étape annoncée passe pour l'image touchée
      sayStep(next, lang); // voix du parent dans cette langue, sinon voix du téléphone
      return;
    }
    const dr = ctx.lang() === 'dr';
    const arabic = dr && arabicVoiceLikely();
    if (!next) {
      const fin = SCHED_WORDS[motFin(routine)];
      speak(arabic ? `صافي! ${fin.dr}` : `Fini ! ${fin.fr}`, { lang: voiceLang() });
      return;
    }
    const recording = vraiSon(dr ? next.audioDr : next.audioFr);
    // Lot AL (A13-38) : les deux sons entrent ensemble dans la file ; écran quitté, aucun des deux n'est dit.
    if (recording) { speak(arabic ? 'صافي' : 'Fini', { lang: voiceLang() }); playBlob(recording); return; }
    if (arabic && next.ar) speak(`صافي! دابا: ${arDit(next)}`, { lang: 'ar' });
    else speak(`Fini ! Maintenant : ${next.fr}`);
  }

  async function check(step, { fromTimer = false } = {}) {
    // Lot AL (A13-07, A13-09) : jamais deux fois la même coche, jamais une étape annulée par l'adulte.
    if (step.annulled || enCours.has(step.id) || jourPasse()) return;
    const { routine, steps } = todaySteps(state);
    const active = steps.filter((s) => !s.annulled);
    const before = doneIds(routine.id);
    if (before.has(step.id)) return;
    enCours.add(step.id);
    playClap();
    cheer(active.find((s) => !before.has(s.id) && !enCours.has(s.id)), routine);
    const rappel = `${state.jour}|${routine.id}|${step.id}`;
    const autonomy = nextAutonomy === 'seule' && !ctx.isParent() ? aidesDuJour.get(rappel) || 'seule' : nextAutonomy;
    nextAutonomy = 'seule';
    sablier = null;
    const result = autonomy === 'seule' ? 'plus' : 'prompt';
    const meta = { source: 'planning', routine: routine.id, step: step.id };
    // Lot AL (A13-06) : « accepter un changement » (A.6) se note quand l'enfant fait l'étape changée, pas quand l'adulte la change.
    const goals = [step.goalId, step.surprise || step.replacedToday ? 'A.6' : null, fromTimer ? 'A.3' : null].filter(Boolean);
    const garder = (log) => { state = { ...state, logs: [...state.logs.filter((l) => l.id !== log.id), log] }; };
    // La coche d'abord, les essais ensuite : si la mémoire est pleine, rien n'est noté à moitié (A13-22).
    const ok = await ecrire(async () => {
      const log = { id: uid('slog'), day: state.jour, ts: Date.now(), routineId: routine.id, stepId: step.id, autonomy, goals, trials: [] };
      await db.addScheduleLog(log);
      garder(log);
      if (!goals.length) return;
      const trials = await Promise.all(goals.map((goalId) => recordTrial(goalId, result, { item: step.fr, meta })));
      const complet = { ...log, trials: trials.map((t) => t && t.id).filter(Boolean), updatedAt: Date.now() }; // A04-17 : la version complétée passe à l'autre téléphone
      garder(complet);
      await db.addScheduleLog(complet);
    }, { redessiner: false });
    enCours.delete(step.id);
    if (ok) {
      const done = doneIds(routine.id);
      // v10.6 (G-01) : petit encouragement doux à la moitié de la routine. Lot AL (A13-35) : les étapes annulées ne comptent pas.
      const half = Math.max(1, Math.ceil(active.length / 2));
      if (!ferme && active.length >= 4 && active.filter((s) => done.has(s.id)).length === half) direMoitie();
      await accorderFin(routine);
    }
    rerender();
    const row = root.querySelector(`[data-step="${CSS.escape(step.id)}"]`);
    if (row && ok) row.classList.add('just-done');
  }
  function direMoitie() {
    const ailleurs = phraseJournee('moitie', ctx.lang());
    if (ailleurs) { speak(ailleurs, { lang: ctx.lang() }); return; }
    speak(ctx.lang() === 'ar' ? 'أحسنت، أنت في منتصف الطريق!' : arabicText() ? 'برافو، نص الطريق!' : 'Bravo, tu es à la moitié !', { lang: voiceLang() });
  }

  // Lot AL (A13-08) : « routine faite » (W.4) est notée une seule fois par jour et par routine, sur la coche qui porte
  // `finRoutine`. Une étape décochée ou rétablie enlève cette note ; la dernière étape annulée par l'adulte la donne aussi.
  let accord = Promise.resolve();
  const accorderFin = (routine) => { accord = accord.then(() => ecrire(() => noterFin(routine.id), { redessiner: false })); return accord; };
  async function noterFin(routineId) {
    const routine = state.routines.find((r) => r.id === routineId);
    const { steps } = todaySteps({ ...state, prefs: { ...state.prefs, routineId } });
    const active = steps.filter((s) => !s.annulled);
    const done = doneIds(routineId);
    const finie = active.length > 0 && active.every((s) => done.has(s.id));
    const note = state.logs.find((l) => l.routineId === routineId && l.finRoutine);
    const remplacer = (log) => { state = { ...state, logs: state.logs.map((l) => (l.id === log.id ? log : l)) }; return db.addScheduleLog({ ...log, updatedAt: Date.now() }); };
    if (!finie && note) { await db.deleteTrial(note.finRoutine); await remplacer({ ...note, finRoutine: null }); return; }
    if (!finie || note) return;
    // Lot L (L3-d) : le jardin grandit d'une seule étape par journée terminée, jamais ne recule.
    growGardenOncePerDay(dayKey());
    const allAlone = active.every((s) => done.get(s.id).autonomy === 'seule');
    // Lot N1 : routine terminée = essai coté seul ; une étape faite avec rappel compte comme aide de l'adulte.
    const trial = await rateFromOutcome('W.4', { erred: false, helped: !allAlone, prompt: 'adulte' }, { item: routine.title, meta: { source: 'planning', routine: routine.id } });
    const last = state.logs.filter((l) => l.routineId === routineId).at(-1);
    if (trial && last) await remplacer({ ...last, finRoutine: trial.id });
  }

  async function uncheck(step) {
    if (enCours.has(step.id) || jourPasse()) return;
    const { routine } = todaySteps(state);
    const log = doneIds(routine.id).get(step.id);
    if (!log) return;
    enCours.add(step.id);
    if (!ctx.isParent() && log.autonomy !== 'seule') aidesDuJour.set(`${state.jour}|${routine.id}|${step.id}`, log.autonomy);
    await ecrire(async () => {
      await Promise.all([...(log.trials || []), log.finRoutine].filter(Boolean).map((id) => db.deleteTrial(id)));
      await db.deleteScheduleLog(log.id);
      state = { ...state, logs: state.logs.filter((l) => l.id !== log.id) };
    }, { redessiner: false });
    enCours.delete(step.id);
    await accorderFin(routine);
    rerender();
  }

  function childView() {
    const { routine, steps } = todaySteps(state);
    const done = doneIds(routine.id);
    const actives = steps.filter((s) => !s.annulled);
    const mode = state.prefs.mode || 'steps';
    // I5 : la ligne sous le titre dit où l'on en est (« Matin — nous sommes à l'étape 2 »).
    if (ctx.onSummary) {
      const firstOpen = actives.find((s) => !done.has(s.id));
      const where = firstOpen
        ? schedWord('now', ctx.lang(), { n: actives.indexOf(firstOpen) + 1 })
        : schedWord('allDone', ctx.lang());
      ctx.onSummary(`${routineLabel(routine, ctx.lang())} — ${where}`);
    }
    return h('div', { class: `sched-wrap read-${state.prefs.reading}` },
      messagePanne(),
      routineTabs(routine),
      h('div', { class: 'sched-top' },
        h('div', { class: 'seg' },
          btn(L('modeSteps'), () => setPrefs({ mode: 'steps' }), mode === 'steps' ? 'active' : ''),
          btn(L('modeFirstThen'), () => setPrefs({ mode: 'firstThen' }), mode === 'firstThen' ? 'active' : ''),
          btn(L('modeWait'), () => setPrefs({ mode: 'wait' }), mode === 'wait' ? 'active' : '')),
        h('div', { class: 'sched-stars', title: L('starsTodayTitle') }, `⭐ ${state.logs.length}`, h('small', {}, ` · ${actives.filter((s) => done.has(s.id)).length}/${actives.length}`))), // Lot AL (A13-35)
      mode === 'firstThen' ? firstThenView(steps, done, routine) : (mode === 'wait' ? waitingBoardView() : stepsView(steps, done, routine)),
      autonomyBar(),
      ctx.isParent() ? parentTools(routine) : null);
  }

  // v7 (Aegon) : Tableau d'attente et d'auto-régulation (« J'attends X minutes · Pendant que j'attends, je peux… »)
  function waitingBoardView() {
    const stage = h('div', { class: 'stack' });
    const activityBox = h('div', { class: 'wait-activity' });
    const renderTimer = () => {
      stopTimer();
      const t = stepTimer({ minutes: waitMin }, `attente-${waitMin}`);
      stopTimer = t.stop;
      const encore = h('p', { class: 'note', role: 'status' });
      stage.replaceChildren(
        h('div', { class: 'row center' },
          h('strong', {}, L('waitFor')),
          ...[1, 2, 3, 5, 10].map((m) => btn(`${m} min`, () => { waitMin = m; sablier = null; renderTimer(); }, waitMin === m ? 'primary tiny' : 'ghost tiny'))),
        t.element,
        encore,
        btn(L('waitedCalm'), async () => {
          // Lot AL (A13-10) : une seule réussite par sablier, et seulement quand il est fini (ou si l'adulte le confirme).
          if (t.etat.note) return;
          if (!t.fini() && !ctx.isParent()) { encore.textContent = L('waitFor').replace(/[:：\s]+$/, '…'); return; }
          t.etat.note = true;
          encore.textContent = '';
          playClap();
          const ailleurs = phraseJournee('attendu', ctx.lang());
          if (ailleurs) speak(ailleurs, { lang: ctx.lang() });
          else speak(ctx.lang() === 'ar' ? 'أحسنت، انتظرت جيدا' : arabicText() ? 'برافو، تسنيتي مزيان' : `Bravo ${midName()}, tu as très bien attendu !`, { lang: voiceLang() });
          stage.append(praise(L('waitedCalm')));
          const autonomy = nextAutonomy;
          await ecrire(() => recordTrial('A.5', autonomy === 'seule' ? 'plus' : 'prompt', { item: `attente-${waitMin}min`, meta: { source: 'waiting-board' } }), { redessiner: false });
        }, 'primary wide'));
    };
    const openCoping = ([emoji, fr, dr, ar, kind]) => {
      const ailleurs = etapeDans(fr, ctx.lang());
      speak(ailleurs || (ctx.lang() === 'ar' ? enArabe(fr, 'ar') : arabicText() ? ar : fr), { lang: ailleurs ? ctx.lang() : voiceLang() });
      if (kind === 'breath') {
        activityBox.replaceChildren(h('div', { class: 'card-box breath-box' },
          h('div', { class: 'breath-circle' }, '🫁'),
          h('p', { class: 'ask' }, ctx.lang() === 'dr' ? 'طلع النفس… هبط النفس…' : L('breathText'))));
      } else if (kind === 'count') {
        const nums = h('div', { class: 'order-slots' }, Array.from({ length: 10 }, (_, i) => {
          const b = h('button', { type: 'button', class: 'order-slot', onclick: () => { b.classList.add('on'); speak(String(i + 1), { lang: isExtraLang(ctx.lang()) ? ctx.lang() : voiceLang() }); } }, String(i + 1));
          return b;
        }));
        activityBox.replaceChildren(h('div', { class: 'card-box stack center' }, h('p', { class: 'ask' }, L('countHint')), nums));
      } else {
        activityBox.replaceChildren(bigCard(emoji, texteEtape({ fr, dr, ar }, ctx.lang()), '', cleDuMot(fr) || null));
      }
    };
    renderTimer();
    return h('div', { class: 'stack wait-board' },
      stage,
      h('section', { class: 'card-box' },
        h('h3', {}, L('waitingChoose')),
        h('div', { class: 'choices', style: { '--cols': 3 } }, COPING_CHOICES.map((c) => h('button', {
          type: 'button', class: 'choice', onclick: () => openCoping(c),
        }, h('span', { class: 'emoji' }, c[0]), h('span', { class: 'label' }, texteEtape({ fr: c[1], dr: c[2], ar: c[3] }, ctx.lang())))))),
      activityBox);
  }

  const routineTabs = (current, avant = (action) => action) => h('div', { class: 'sched-tabs' }, state.routines.map((r) => h('button', {
    type: 'button', class: `sched-tab${r.id === current.id ? ' on' : ''}`, onclick: avant(() => setPrefs({ routineId: r.id })),
  }, h('span', { class: 'emoji' }, r.emoji), h('span', {}, routineLabel(r, ctx.lang())))));

  function stepRow(step, log, isCurrent) {
    const annulled = Boolean(step.annulled);
    const isDone = Boolean(log) && !annulled;
    // Lot L (L3-c) : l'enfant peut décocher sans bruit (erreur de toucher), puis recocher. C'est le rôle du rond.
    const toggle = () => { stopSpeaking(); if (!isDone) check(step); else uncheck(step); };
    // Lot AL (A13-01) : toucher l'image dit toujours le nom de CETTE étape, et coupe ce qui était en train d'être dit. Avant, une
    // étape simple ne disait que « Fini ! Maintenant : » et le nom de la suivante. Une étape simple est ensuite cochée ;
    // déjà faite ou annulée, elle est seulement redite.
    const toucher = () => {
      stopSpeaking();
      if (!annulled && step.sub && step.sub.length) { openStep(step); return; }
      sayStep(step, ctx.lang());
      if (!annulled && !isDone) check(step);
    };
    // I5 : frise verticale — le point, les mots « Fait » / « Après » et la pastille MAINTENANT.
    const sub = isDone ? schedWord('done', ctx.lang()) : (isCurrent ? null : schedWord('after', ctx.lang()));
    return h('div', { class: `sched-row${isDone ? ' done' : ''}${annulled ? ' annulled' : ''}${isCurrent ? ' current' : ''}${step.surprise || step.replacedToday ? ' surprise' : ''}`, dataset: { step: step.id } },
      h('button', { type: 'button', class: 'sched-step', onclick: toucher }, stepVisual(step), stepLabel(step, ctx.lang()),
        sub ? h('small', { class: 'sched-sub' }, sub) : null,
        step.surprise ? h('span', { class: 'chip-surprise' }, L('chipChange')) : null,
        step.replacedToday ? h('span', { class: 'chip-surprise' }, L('insteadOf', { text: texteEtape(step.orig, ctx.lang()) })) : null,
        annulled ? h('span', { class: 'chip-annulled' }, L('annulled')) : null,
        step.sub && step.sub.length ? h('span', { class: 'sub-hint' }, L('smallSteps')) : null),
      isCurrent ? h('span', { class: 'now-pill' }, L('now')) : null,
      annulled && ctx.isParent() ? h('div', { class: 'row step-parent-actions' }, btn(L('restoreStep'), () => restoreStep(step), 'ghost tiny')) : null,
      !annulled && ctx.isParent() && !step.surprise ? h('div', { class: 'row step-parent-actions' },
        btn(L('replace'), () => changements.remplacer(step), 'ghost tiny'),
        btn(L('notToday'), () => skipStepToday(step), 'ghost tiny')) : null,
      isDone && ctx.isParent() ? h('span', { class: 'sched-auto' }, log.autonomy === 'seule' ? L('alone') : L('withPrompt')) : null,
      // v10.74 (lot design D) : « Rétablir » reste derrière le cadenas parent.
      // En mode enfant, l'étape annulée garde son repère barré, mais aucune action n'est offerte.
      annulled ? (ctx.isParent()
        ? h('button', { type: 'button', class: 'sched-check', 'aria-label': L('restoreStep'), onclick: () => restoreStep(step) }, '↩')
        : h('span', { class: 'sched-check locked', 'aria-hidden': 'true' }, '🔒'))
        : h('button', { type: 'button', class: 'sched-check', 'aria-label': isDone ? L('doneAria') : L('checkAria'), onclick: toggle }, isDone ? '✔' : ''));
  }

  function stepsView(steps, done, routine) {
    const active = steps.filter((s) => !s.annulled);
    if (!active.length) return h('p', { class: 'note' }, L('noSteps'));
    const firstOpen = active.find((s) => !done.has(s.id));
    // Lot N2 : les étapes de la journée sont une portée du défilement pour contacteurs.
    return [h('div', { class: 'sched-list', 'data-scan-scope': 'day' }, steps.map((step) => stepRow(step, done.get(step.id), step === firstOpen))),
      firstOpen ? null : praise(finEcrite(routine, ctx.lang()))];
  }

  function firstThenView(steps, done, routine) {
    const open = steps.filter((s) => !s.annulled && !done.has(s.id));
    if (!open.length) return praise(finEcrite(routine, ctx.lang()));
    const [now, then] = open;
    const timer = stepTimer(now, `${routine.id}|${now.id}`);
    stopTimer = timer.stop;
    return h('div', { class: 'ft-view' },
      h('div', { class: 'ft-now' }, h('span', { class: 'ft-title' }, L('now')),
        h('button', { type: 'button', class: 'big-card sched-big', onclick: () => { stopSpeaking(); openStep(now); } }, stepVisual(now), stepLabel(now, ctx.lang()))),
      then ? h('div', { class: 'ft-next' }, h('span', { class: 'ft-title' }, L('then')), h('div', { class: 'big-card small-card' }, stepVisual(then, false), stepLabel(then, ctx.lang()))) : null,
      timer.element,
      // Lot AL (A13-19) : la transition (A.3) est notée seulement si le sablier a vraiment été lancé.
      btn(L('finished'), () => { stopSpeaking(); check(now, { fromTimer: timer.lance() }); }, 'primary wide sched-finish'));
  }

  // Sablier silencieux par défaut : le disque se remplit doucement, sans chiffres ni son.
  // Le compte à rebours chiffré est une option parentale ; aucune relance vocale automatique.
  // Lot AL (A13-20, A13-21, A13-42) : il suit l'heure du téléphone (la veille ne l'arrête plus), continue si l'écran est
  // redessiné pour la même étape (`cle`), et se relance une fois fini.
  function stepTimer(step, cle) {
    const showNumbers = getTimerShowNumbers();
    const total = Math.max(1, Number(step.minutes) || 5) * 60;
    if (!sablier || sablier.cle !== cle || sablier.total !== total) sablier = { cle, total, fin: 0, note: false };
    const etat = sablier;
    const reste = () => (etat.fin ? Math.max(0, (etat.fin - Date.now()) / 1000) : total);
    let interval = 0;
    const disc = h('div', { class: 'tt-disc' });
    const clock = h('span', { class: 'tt-clock' });
    const alert = h('p', { class: 'tt-alert', 'aria-live': 'polite' });
    const draw = () => {
      const remaining = Math.ceil(reste());
      const view = timerVisualState(remaining, total, showNumbers);
      disc.style.setProperty('--p', String(view.fraction));
      clock.hidden = !view.showClock;
      if (view.showClock) clock.textContent = `${Math.floor(remaining / 60)}:${String(Math.floor(remaining % 60)).padStart(2, '0')}`;
      alert.textContent = remaining ? '' : L('timeNext');
    };
    const stop = () => { clearInterval(interval); interval = 0; start.disabled = false; };
    const tick = () => { draw(); if (!reste()) stop(); };
    const suivre = () => { interval = setInterval(tick, 1000); start.disabled = true; };
    const start = btn(L('launchTimer'), () => {
      if (interval) return;
      etat.fin = Date.now() + total * 1000;
      etat.note = false;
      draw();
      suivre();
    }, 'ghost');
    draw();
    if (etat.fin && reste()) suivre();
    return { etat, element: h('div', { class: 'tt' }, h('div', { class: 'tt-row' }, disc, clock), alert, start), stop, lance: () => etat.fin > 0, fini: () => etat.fin > 0 && !reste() };
  }

  // Toucher une étape : on l'entend ; si elle a des micro-étapes, elles s'ouvrent à cocher.
  function openStep(step) {
    sayStep(step, ctx.lang());
    if (!step.sub || !step.sub.length) return;
    let close = () => {};
    const board = sequenceBoard(gestesDans(step.sub, ctx.lang()), { onComplete: () => { close(); check(step); } });
    close = dialogue(`${step.emoji} ${texteEtape(step, ctx.lang())}`, h('p', { class: 'note' }, L('touchSub')), board.element);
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

  // ----- Changements du jour (adulte) -----
  async function saveOverrides(map) {
    if (jourPasse()) return false; // Lot AL (A13-15) : jamais les annulations d'hier recopiées sur aujourd'hui
    return ecrire(async () => { await db.putScheduleConfig({ id: OVERRIDES_ID, day: state.jour, map }); state = { ...state, overrides: map }; });
  }
  // patch null : l'étape redevient celle de la routine.
  const saveDayOverride = (routineId, stepId, patch) => {
    const jour = { ...(state.overrides[routineId] || {}) };
    if (patch) jour[stepId] = patch; else delete jour[stepId];
    return saveOverrides({ ...state.overrides, [routineId]: jour });
  };
  async function clearDayOverrides(routine) {
    for (const step of todaySteps(state).steps) if (step.replacedToday) await detacherCoche(routine, step);
    if (await saveOverrides({ ...state.overrides, [routine.id]: {} })) await accorderFin(routine);
  }
  async function passer(step, skipToday) {
    const { routine } = todaySteps(state);
    const current = (state.overrides[routine.id] || {})[step.id] || {};
    if (await saveDayOverride(routine.id, step.id, { ...current, skipToday })) await accorderFin(routine);
  }
  const skipStepToday = (step) => passer(step, true);
  const restoreStep = (step) => passer(step, false);
  // Lot AL (A13-43) : l'enfant a fait l'ancienne activité, pas la nouvelle. Sa coche et ses essais restent dans le suivi,
  // mais la nouvelle activité n'apparaît pas déjà faite.
  async function detacherCoche(routine, step) {
    const log = doneIds(routine.id).get(step.id);
    if (!log) return;
    const ancienne = { ...log, stepId: `${step.id}:avant`, updatedAt: Date.now() };
    await ecrire(async () => { await db.addScheduleLog(ancienne); state = { ...state, logs: state.logs.map((l) => (l.id === log.id ? ancienne : l)) }; }, { redessiner: false });
    await accorderFin(routine);
  }

  function parentTools(routine) {
    const reading = h('select', { 'aria-label': 'Je sais déjà lire', onchange: (e) => setPrefs({ reading: e.target.value }) },
      READING.map(([v, cle]) => h('option', { value: v, selected: v === state.prefs.reading }, L(cle))));
    const hasOv = state.overrides && state.overrides[routine.id] && Object.keys(state.overrides[routine.id]).length > 0;
    return h('section', { class: 'card-box sched-parent' }, h('h3', {}, L('adultChoice')),
      h('p', { class: 'note' }, L('tip')),
      h('div', { class: 'row' },
        btn(L('addSurprise'), () => changements.imprevu(), 'ghost'),
        btn(L('editRoutine'), () => { view = 'editor'; rerender(); }, 'ghost'),
        hasOv ? btn(L('restoreToday'), () => clearDayOverrides(routine), 'ghost') : null,
        btn(L('printBoard'), printSheet, 'ghost')), // Lot AL (A08-61, A09-36) : dans l'application des stores, la feuille est partagée
      h('label', { class: 'check' }, `${L('alreadyRead')} `, reading));
  }

  // Lot AL (A13-39) : la feuille montre la routine choisie ; Matin et Soir restent côte à côte, comme le tableau plastifié.
  function printSheet() {
    const id = todaySteps(state).routine.id;
    const ids = ['matin', 'soir'].includes(id) ? ['matin', 'soir'] : [id];
    void imprimerRoutines(state.routines.filter((r) => ids.includes(r.id)), `Ma routine quotidienne · ${firstName()}`, stepVisual, 'Ma routine quotidienne');
  }

  // ---------- Éditeur parent (schedule-editor.js) ----------
  // Lot AL (A13-11) : chaque changement part des étapes à jour, jamais de celles lues au dessin de l'écran.
  const changerEtapes = (change, options) => {
    const id = todaySteps(state).routine.id;
    state = { ...state, routines: state.routines.map((r) => (r.id === id ? { ...r, steps: change(r.steps) } : r)) };
    return ecrire(() => saveRoutines(state.routines), options);
  };
  const changements = creerChangements(ctx, {
    journee: () => todaySteps(state),
    faites: doneIds,
    imprevus: () => state.imprevus,
    rangerImprevus: (imprevus) => ecrire(async () => {
      if (imprevus.length) await db.putScheduleConfig({ id: SURPRISE_ID, day: state.jour, list: imprevus });
      else await db.deleteScheduleConfig(SURPRISE_ID);
      state = { ...state, imprevus };
    }),
    changerEtapes, changerJour: saveDayOverride, detacherCoche, dialogue, jourPasse, voix: voiceLang,
  });
  const origine = () => DEFAULT_ROUTINES().find((r) => r.id === state.prefs.routineId);
  const editeur = creerEditeur({
    routine: () => todaySteps(state).routine,
    changer: changerEtapes,
    ajouter: () => changerEtapes((steps) => [...steps, S(uid('step'), 'Nouvelle étape', '', '', '⭐', 5)]),
    remettre: () => origine() && changerEtapes((steps) => remettreOrigine(steps, origine().steps)),
    gestes: (id) => DEFAULT_ROUTINES().flatMap((r) => r.steps).find((s) => s.id === id)?.sub || null,
    remplacer: (step) => changements.remplacer(step, true),
    onglets: (avant) => routineTabs(todaySteps(state).routine, avant),
    redessiner: () => rerender(),
    terminer: () => { view = 'child'; if (!jourPasse()) rerender(); },
    stepVisual,
  });
  function editorView() {
    if (!ctx.isParent()) { view = 'child'; return childView(); }
    return h('div', {}, messagePanne(), editeur.vue());
  }

  return root;
}
