// spaces.js — Espaces « Séance ABA », « Routines & autonomie » et « Émotions & famille ».
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, speech.js, aba.js, friends.js, goals.js, progress.js, nour.js…
// API exportée : statusText, statusChip, evaluateAll, createNavigator, REGISTRY, routines.
// État partagé : state.parent, state.onlyReviewed.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a09.mjs et e2e généraux.
// Espaces « Séance ABA », « Routines & autonomie » et « Émotions & famille ».
// Machine à états de navigation : home → section → exercise (retour = état précédent).
import * as db from '../db.js';
import { h, btn, skeleton } from './util.js';
import { aSaVoix, sayCard, speak, stopSpeaking } from '../speech.js';
import { clinicBar, firstName, midName, ofName, sisterName, onTrial } from './aba.js';
import { friendCompanionBanner, friendCalmRewardCard, unlockFriendSticker } from './friends.js';
import { SECTIONS, GOALS, goalById, goalsOf } from './goals.js';
import { evaluate } from './progress.js';
import { avecDates } from './objectifs-atteints.js';
import { lireRappels } from './rappel-toilettes.js';
import { faitGagner, faitMonter } from './essais-comptes.js';
import { ouvertA, titreDuJeu, PHRASE_RESERVE, suivreLeCadenas } from './ecrans-adulte.js'; // partie 2 : les écrans réservés à l'adulte
import { ligneAnciennesNotes } from './anciennes-notes.js';
import { formatDate } from './intl-format.js';
import { starBar } from './rewards-kids.js';
import { renderVisual } from './visuals.js';
// v10.9 (lot A) : jeux = cartes non masquées seulement ; minuteurs d'aide coupés en quittant l'écran.
import { AUTO_NEXT_MS, setPlayableCards, playableCards, setActiveGameId, stopAllChoiceTimers, setLevelChoiceProvider, getFixedChoiceCount } from './widgets.js';
import { emotionStudio, photoGallery } from './ex-emotions.js';
import { EXERCISES as A } from './ex-coop.js';
import { EXERCISES as B } from './ex-visual.js';
import { EXERCISES as C } from './ex-receptive.js';
import { EXERCISES as DE } from './ex-imitation.js';
import { EXERCISES as FGH } from './ex-verbal.js';
import { EXERCISES as KP } from './ex-social.js';
import { EXERCISES as QRT } from './ex-academic.js';
import { EXERCISES as S } from './ex-writing.js';
import { EXERCISES as UZ, mealTitle } from './ex-autonomy.js';
import { ONLINE_EXERCISES as ONLINE_BASE } from './ex-online.js';
import { levelHeader, onLevelChange, levelOf, TRIALS_PER_LEVEL, levelParams, followsLevel, jeuPret } from './levels.js';
import { orthoScreen } from './ex-ortho.js';
import { hygieneHubScreen } from './ex-hygiene.js';
import { ateliersScreen } from './ateliers-n3.js';
import { tx, routineText } from './section-i18n.js';
import { cardWord, isAmazighLang } from './languages.js';
import { carteVisage, darijaDuVisage, motVisage } from './section-i18n-emotions.js';
import { accordFrancais } from './accord-enfant.js';
import { isStudyMode } from './study-mode.js';
import { effectiveChoices } from './level-engine.js';
import { appIcon } from './ui-icons.js';
import { openCalm } from './calm.js';
import { retirerFinDeSeance } from './session-plan.js';
import { feelingsChoices } from './feelings.js';
import { aboutMeOpenButton } from './about-me.js';
import { LOT_L_TEXT } from './lot-l-i18n.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { bout } from './texte-dit.js';
import { attendreSilence } from './file-voix.js';
import { enPause, minuteurJeu } from './temps-pause.js';
import { arabicScreenReady, ditEnArabe } from './ecran-arabe.js';
import { arabicTextsReady } from './texte-arabe.js';
import { chargerPhrases, ouvrirJeu, fermerJeu } from './voix-famille.js';
import { suivreEcran } from './voix-famille-ecran.js';
import { TEXTES_JEUX_MONDE } from './textes-jeux-monde.js';

// v10.86 (Lot P) : le niveau pilote le nombre d'images des jeux qui le suivent.
// Les objectifs hors liste retournent null : le mode enfant ne change pas pour eux.
setLevelChoiceProvider((goalId) => {
  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (!followsLevel(goalId, online)) return null;
  const level = levelOf(goalId).currentLevel;
  return { level, choices: effectiveChoices(level, levelParams(level).choices) };
});

// === Lot I (exigence I5) : textes des écrans enfant ===
// Le français suit la maquette « après ». L'anglais et l'arabe sont fournis.
// Lot AL (A09-54) : les sept autres langues du monde sont dans textes-jeux-monde.js.
const KID_COPY = {
  fr: {
    gamesTitle: 'Jeux', gamesSub: 'Choisis une activité avec {name}',
    parcours: 'Mon parcours de voix', parcoursSub: 'Le ballon qui gonfle quand je parle',
    ateliers: 'Ateliers', ateliersSub: 'Miroir, syllabes, écriture',
    seeTitle: 'Je regarde', seeSub: 'Reconnaître les objets de la maison',
    imitateTitle: 'J’imite', imitateSub: 'Faire pareil',
    talkTitle: 'Je parle', talkSub: 'Demander',
    aloneTitle: 'Je fais seul', aloneSub: 'Routines',
    socialTitle: 'Avec les autres', socialSub: 'Social',
    schoolTitle: 'Lettres et nombres', schoolSub: 'École',
    objectives: 'Objectifs du trimestre', nextGoals: 'Ensuite',
    chipProgress: 'En cours', chipDone: 'Atteint', chipTodo: 'À faire',
    successes: '{n} réussites sur {max}', notStarted: 'Pas encore commencé',
    emotionsTitle: 'Comment je me sens ?', emotionsSub: 'Touche le visage qui te ressemble',
    calmNeed: 'J’ai besoin de calme', calmNeedSub: 'Respirer, compter, demander une pause', open: 'Ouvrir',
    dayTitle: 'Ma journée', dayParents: 'On peut changer l’ordre : demandez à un adulte.',
    level: 'Niveau {n}',
  },
  en: {
    gamesTitle: 'Games', gamesSub: 'Choose an activity with {name}',
    parcours: 'My voice path', parcoursSub: 'The balloon that fills up when I talk',
    ateliers: 'Workshops', ateliersSub: 'Mirror, syllables, writing',
    seeTitle: 'I watch', seeSub: 'Recognise things at home',
    imitateTitle: 'I copy', imitateSub: 'Do the same',
    talkTitle: 'I talk', talkSub: 'Ask',
    aloneTitle: 'I do it alone', aloneSub: 'Routines',
    socialTitle: 'With others', socialSub: 'Social',
    schoolTitle: 'Letters and numbers', schoolSub: 'School',
    objectives: 'Goals for this term', nextGoals: 'Then',
    chipProgress: 'Working on it', chipDone: 'Reached', chipTodo: 'To do',
    successes: '{n} successes out of {max}', notStarted: 'Not started yet',
    emotionsTitle: 'How do I feel?', emotionsSub: 'Touch the face that looks like you',
    calmNeed: 'I need calm', calmNeedSub: 'Breathe, count, ask for a break', open: 'Open',
    dayTitle: 'My day', dayParents: 'The order can change: ask an adult.',
    level: 'Level {n}',
  },
  // Lot AE : darija simple, en lettres arabes (à relire par un locuteur natif). Darija latine : l'arabe, comme avant.
  dr: {
    gamesTitle: 'اللعب', gamesSub: 'نختارو لعبة مع {name}',
    parcours: 'الطريق ديال صوتي', parcoursSub: 'النفاخة كتكبر ملي كنهضر',
    ateliers: 'الورشات', ateliersSub: 'المراية، المقاطع، الكتابة',
    seeTitle: 'كنشوف', seeSub: 'كنعرف حوايج الدار',
    imitateTitle: 'كنقلد', imitateSub: 'كندير بحال بحال',
    talkTitle: 'كنهضر', talkSub: 'كنطلب',
    aloneTitle: 'كندير بوحدي', aloneSub: 'حوايج كل نهار',
    socialTitle: 'مع الناس', socialSub: 'كنلعبو مجموعين',
    schoolTitle: 'الحروف و الأرقام', schoolSub: 'المدرسة',
    objectives: 'أهداف هذا الفصل', nextGoals: 'من بعد',
    chipProgress: 'باقي', chipDone: 'صافي', chipTodo: 'مازال',
    successes: 'جاوبتي مزيان {n} من {max}', notStarted: 'مازال ما بدينا',
    emotionsTitle: 'كيفاش كنحس؟', emotionsSub: 'نقيس الوجه اللي كيشبه ليا',
    calmNeed: 'بغيت نرتاح', calmNeedSub: 'نتنفس، نحسب، نطلب استراحة', open: 'نحلو',
    dayTitle: 'نهاري', dayParents: 'نقدرو نبدلو الترتيب: نسولو واحد كبير.',
    level: 'المستوى {n}',
  },
  ar: {
    gamesTitle: 'الألعاب', gamesSub: 'نختار نشاطا مع {name}',
    parcours: 'مساري في الصوت', parcoursSub: 'البالون الذي ينتفخ عندما أتكلم',
    ateliers: 'ورشات', ateliersSub: 'المرآة، المقاطع، الكتابة',
    seeTitle: 'أنظر', seeSub: 'أتعرّف على أشياء البيت',
    imitateTitle: 'أقلّد', imitateSub: 'أفعل نفس الشيء',
    talkTitle: 'أتكلم', talkSub: 'أطلب',
    aloneTitle: 'أفعل وحدي', aloneSub: 'الروتين',
    socialTitle: 'مع الآخرين', socialSub: 'اجتماعي',
    schoolTitle: 'الحروف والأرقام', schoolSub: 'المدرسة',
    objectives: 'أهداف هذا الفصل', nextGoals: 'بعد ذلك',
    chipProgress: 'جاري', chipDone: 'تم', chipTodo: 'لم يبدأ',
    successes: '{n} نجاحات من {max}', notStarted: 'لم يبدأ بعد',
    emotionsTitle: 'كيف أشعر؟', emotionsSub: 'ألمس الوجه الذي يشبهني',
    calmNeed: 'أحتاج إلى الهدوء', calmNeedSub: 'نتنفس، نعد، نطلب راحة', open: 'فتح',
    dayTitle: 'يومي', dayParents: 'يمكن تغيير الترتيب: نسأل شخصا كبيرا.',
    level: 'المستوى {n}',
  },
};
function kidText(key, lang, vars) {
  const table = KID_COPY[lang] || TEXTES_JEUX_MONDE[lang] || KID_COPY.fr; // l'amazigh attend un relecteur : français
  const raw = accordFrancais(table[key] ?? KID_COPY.fr[key] ?? key); // 11.07 (réponse 25)
  return String(raw).replace(/\{(\w+)\}/g, (match, name, place) => (vars && vars[name] !== undefined ? bout(vars[name], lang, name, !place) : match));
}

// Les six activités de l'écran « Jeux » : chaque activité regroupe les sections ABA
// qui demandent la même chose à l'enfant. Aucun objectif n'est retiré, seulement rangé.
const KID_GROUPS = [
  { id: 'regarde', emoji: '👀', sections: ['B', 'C'], title: 'seeTitle', sub: 'seeSub' },
  { id: 'imite', emoji: '🙌', sections: ['D', 'E', 'Y', 'Z'], title: 'imitateTitle', sub: 'imitateSub' },
  { id: 'parle', emoji: '🗣️', sections: ['F', 'G', 'H'], title: 'talkTitle', sub: 'talkSub' },
  { id: 'seul', emoji: '🍽️', sections: ['U', 'V', 'W', 'X'], title: 'aloneTitle', sub: 'aloneSub' },
  { id: 'autres', emoji: '🤝', sections: ['A', 'K', 'L', 'M', 'N', 'P'], title: 'socialTitle', sub: 'socialSub' },
  { id: 'ecole', emoji: '🔤', sections: ['Q', 'R', 'S', 'T'], title: 'schoolTitle', sub: 'schoolSub' },
];
const groupOfGoal = (goalId) => KID_GROUPS.find((g) => g.sections.includes(String(goalId || '').charAt(0)));

// Les quatre visages de « Comment je me sens ? ». La darija reste sous le français,
// comme dans les autres écrans bilingues de l'application.
// 11.07 (réponse 9) : les mots viennent de section-i18n-emotions.js, écrits et dits pareil dans chaque langue.
const KID_EMOTIONS = [
  { id: 'content', emoji: '😊', tone: 'joyeux' },
  { id: 'triste', emoji: '😢', tone: 'triste' },
  { id: 'colere', emoji: '😠', tone: 'en-colere' },
  { id: 'calme', emoji: '😌', tone: 'apaise' },
];
function visageElement(e, L, arabic) {
  const mot = motVisage(e.id, L, aSaVoix);
  // Amazigh : la voix du parent ou du pack, comme sur la carte ; jamais la voix du téléphone.
  const dire = () => (isAmazighLang(L) ? (stopSpeaking(), sayCard(carteVisage(e.id), L)) : speak(mot, { lang: arabic ? 'ar' : L }));
  return h('button', { type: 'button', class: `emotion-card ${e.tone}`, onclick: dire },
    h('span', { class: 'face', 'aria-hidden': 'true' }, e.emoji),
    h('b', { translate: 'no' }, mot),
    arabic ? null : h('small', { class: 'emotion-dr', dir: 'rtl' }, darijaDuVisage(e.id, aSaVoix)));
}

// Prochains niveaux ABLLS-R : le même jeu sert en ligne (pictos et photos du catalogue) et hors ligne (dessins).
// v10.69 : les prochains niveaux (49 Ko) sont chargés à la demande, à l'ouverture du premier but « next ».
export const REGISTRY = { ...A, ...B, ...C, ...DE, ...FGH, ...KP, ...QRT, ...S, ...UZ };
const ONLINE_EXERCISES = { ...ONLINE_BASE };
const NEXT_IDS = new Set(GOALS.filter((goal) => goal.phase === 'next').map((goal) => goal.id));
let nextPromise = null;
const loadNext = () => {
  if (!nextPromise) {
    nextPromise = import('./ex-next.js').then(({ NEXT_EXERCISES }) => {
      Object.assign(REGISTRY, NEXT_EXERCISES);
      Object.assign(ONLINE_EXERCISES, NEXT_EXERCISES);
      return NEXT_EXERCISES;
    }).catch((error) => {
      nextPromise = null; // un échec réseau ponctuel ne condamne pas les prochains niveaux pour la session
      throw error;
    });
  }
  return nextPromise;
};

// Les routines sont ancrées dans la vraie vie de l'enfant (sa famille, sa maison, sa classe).
export const routines = (lang = 'fr') => {
  const L = (fr, dr) => routineText(lang, fr, dr);
  return [
    { title: L('⏳ Temps et transitions', '⏳ Lw9t w t-taghyir'), items: [['A.1', '⏳', L('Mon sablier visuel (Time Timer)', 'S-sablier dyali')], ['A.3', '➡️', L('D’abord / Ensuite', 'Lwel / Men be3d')], ['A.2', '🎁', L('Ce qui me fait plaisir', 'Li kayferre7ni')]] },
    { title: L('🏫 Classe', '🏫 L9ism'), items: [['M.2', '👧', L('Regroupement 5 min', 'Tjam3o 5 dqiq')], ['N.1', '🎒', L('Arrivée en classe', 'Dkhol l l9ism')], ['N.2', '✋', L('Je lève la main', 'Kanrfe3 yddi')], ['N.3', '🖍️', L('Changer d’activité', 'Nbeddel l3ba')]] },
    { title: `🍽️ ${mealTitle()}`, items: [['V.1', '🥄', L('Je mange à la cuillère', 'Kanakol b lm3el9a')], ['V.2', '🍴', L('Je pique à la fourchette', 'Kanachk b lfourchita')], ['V.3', '🥛', L('Je bois au verre', 'Kanchreb f kass')]] },
    { title: L('🏠 Maison & Habillage', '🏠 Dar w lbas'), items: [['U.1', '👕', L('Je m’habille', 'Kanlbess')], ['U.2', '🧥', L('Je ferme mon vêtement', 'Kansedd lbasi')], ['U.3', '👟', L('Mes chaussures', 'Sbbati')], ['U.4', '🌦️', L('Habits selon la météo', 'Lbas 3la 7sab t-t9s')]] },
    { title: L('🫧 Hygiène & Soins du corps (10 routines)', '🫧 Nadafa w soins (10 routines)'), items: [['W.4', '🫧', L('Toutes mes routines hygiène (Douche, Ongles, Shampoing…)', 'Routines d nadafa (douche, dfar, shampoing…)')], ['W.1', '🧼', L('Je me lave les mains (7 étapes)', 'Kanġsel yeddiya (7 khatwat)')], ['W.2', '😊', L('Je me lave le visage (6 étapes)', 'Kanġsel wejhi (6 khatwat)')], ['W.3', '🪥', L('Je me brosse les dents (8 étapes)', 'Kann99i snani (8 khatwat)')]] },
    { title: L('🚽 Toilettes', '🚽 Twalit'), items: [['X.3', '⏰', L('Rappel et journal', 'T-tnimma w l journal')], ['X.2', '🧻', L('Après les toilettes', 'Men be3d twalit')], ['X.1', '🚽', L('Mes demandes', 'Talabat dyali')]] },
    { title: L('✂️ Ateliers', '✂️ Ateliers'), items: [['Z.2', '✂️', L(`Atelier découpage ${ofName()}`, `Atelier d 9ta3 d ${firstName('dr')}`)], ['Z.3', '📿', L('J’enfile des perles', 'Kandkhel l7beb')]] },
  ];
};

// 11.07 (réponse 48) : l'état d'un objectif pour l'adulte, le même mot partout (Progrès, bilan imprimé, liste des jeux).
// « ✅ Atteint le 24/10/2026 », puis « · à consolider » si la règle n'est plus remplie.
export function statusText(result, lang = 'fr') {
  const { status } = result;
  if (status !== 'done') return status === 'progress' ? `${tx('statusProgress', lang)}${result.sansTaux ? '' : ` ${result.pct} %`}` : tx('statusTodo', lang);
  const base = result.day ? tx('statusDoneOn', lang, { date: formatDate(`${result.day}T12:00:00`, lang, { day: '2-digit', month: '2-digit', year: 'numeric' }) }) : tx('statusDone', lang);
  return result.aConsolider ? `${base} · ${tx('statusConsolidate', lang)}` : base;
}

// Pastille d'état d'un objectif. Enfant (I5) : icône au trait + mot seul, sans pourcentage ni « à consolider ».
// Adulte : mêmes classes, avec le pourcentage ou la date (tableau de bord, mode parent).
export function statusChip(result, lang = 'fr', { kid = false } = {}) {
  const status = result.status;
  if (kid) {
    const label = kidText(status === 'progress' ? 'chipProgress' : status === 'done' ? 'chipDone' : 'chipTodo', lang);
    const icon = status === 'progress' ? 'clock' : status === 'done' ? 'check' : null;
    return h('span', { class: `chip ${status}` }, icon ? appIcon(icon, 14) : null, label);
  }
  return h('span', { class: `chip ${status}${result.aConsolider ? ' a-consolider' : ''}` }, statusText(result, lang));
}

export async function evaluateAll() {
  const [all] = await Promise.all([db.getAllTrials(), lireRappels()]); // X.3 se juge avec le compte des rappels (rappel-toilettes.js)
  const byGoal = new Map(GOALS.map((g) => [g.id, []]));
  all.forEach((t) => { if (byGoal.has(t.goalId)) byGoal.get(t.goalId).push(t); });
  return { all, results: await avecDates(new Map(GOALS.map((g) => [g.id, evaluate(g, byGoal.get(g.id), all)])), all) };
}

// app : { container, state (lang, parent, cards) }
export function createNavigator(app) {
  const history = [];
  let cleanups = [];
  let surCadenas = []; // ce que l'écran affiché redessine lui-même quand le cadenas change
  let visites = 0; // augmente à chaque écran quitté
  suivreLeCadenas(() => app.state.parent);

  const runCleanups = () => {
    visites += 1;
    // === [DEBUT MODIF v10.9-lot-A : Arrêt immédiat des minuteurs d'aide et de démo en quittant l'écran] ===
    stopAllChoiceTimers();
    // === [FIN MODIF v10.9-lot-A] ===
    cleanups.forEach((fn) => { try { fn(); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_ecran_deja_ferme', { module: 'modules/spaces.js', sev: 'warn' }); } });
    cleanups = [];
    surCadenas = [];
    retirerFinDeSeance(); // Lot AL (A18-17) : la carte « C'est fini » ne reste pas par-dessus l'écran suivant
    stopSpeaking();
  };
  // v10.69 : un écran peut arriver après un import dynamique (ex. tableau de bord adulte).
  // Dans ce cas on montre tout de suite un squelette stable, remplacé par la vraie vue à l'arrivée.
  let affiche = null; // l'écran posé dans la page en ce moment
  const poser = (node) => { affiche = node; app.container.replaceChildren(node); };
  // Lot AL (A09-56, A09-57) : un écran ou un jeu qui ne s'ouvre pas garde sa flèche de retour, dit une phrase entière
  // (sans message technique) et laisse une trace dans le journal.
  const texteAbsent = () => {
    const L = app.state.lang;
    if (L === 'fr' || ditEnArabe(L)) return 'Cet écran n’a pas pu s’ouvrir. Réessayez dans un instant.';
    return tx('exerciseUnavailable', L, { msg: '' }).replace(/[\s:：]+$/, '');
  };
  const ecranAbsent = (error) => {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, `screen_load_failed:${error?.name || 'error'}`, { module: 'modules/spaces.js', sev: 'error' });
    return h('div', { class: 'screen' }, header(''), h('p', { class: 'ask' }, texteAbsent()));
  };
  // Partie 2 : sur un petit téléphone, « On compte » et « Commencer » étaient sous le bord de l'écran. Un enfant seul ne savait pas quoi toucher : l'écran descend
  // juste assez, et pas du tout si le bouton se voit déjà.
  const montrerPremierGeste = () => { if (!app.state.parent) requestAnimationFrame(() => affiche?.querySelector?.('.premier-geste')?.scrollIntoView?.({ block: 'nearest' })); };
  const show = (screen) => {
    runCleanups();
    document.addEventListener('kalimati-session-fini', finir);
    cleanups.push(() => document.removeEventListener('kalimati-session-fini', finir));
    let result;
    try { result = screen(); } catch (error) { result = ecranAbsent(error); }
    if (result && typeof result.then === 'function') {
      const pending = h('div', { class: 'screen' }, skeleton(6, tx('loading', app.state.lang)));
      poser(pending);
      result.catch(ecranAbsent).then((node) => { if (pending.isConnected) { poser(node); montrerPremierGeste(); } });
    } else {
      poser(result);
    }
    app.container.scrollTop = 0;
    montrerPremierGeste();
  };
  const go = (screen) => { history.push(screen); show(screen); };
  // Lot AL (A09-28) : sans écran précédent (écran ouvert depuis le carnet, l'accueil ou Progrès), « Retour » ramène à la page
  // Progrès si l'adulte y était, sinon à l'accueil. Avant, il ne faisait rien.
  const back = () => {
    history.pop();
    const screen = history[history.length - 1];
    if (screen) { show(screen); return; }
    runCleanups();
    if (app.state.space === 'progress' && app.state.parent && app.renderAll) app.renderAll();
    else if (app.goHome) app.goHome();
  };
  // Lot AL (A09-27) : un écran chargé à la demande vérifie qu'il est encore voulu avant de démarrer. Avant, un jeu quitté
  // pendant son chargement posait sa question sur l'écran suivant.
  const encoreVoulu = () => { const ouverture = visites; return () => ouverture === visites; };
  const ecranQuitte = () => h('div', { class: 'screen' });

  // Lot AL (A09-29) : quand l'adulte referme le cadenas, un écran qui montre ses outils est redessiné pour l'enfant. Un jeu,
  // une histoire ou le studio en cours ne sont pas interrompus : seuls la barre de séance et l'aide photo s'en vont.
  const pourAdulte = (screen, quand = () => true) => Object.assign(screen, { pourAdulte: quand });
  // Partie 2 : un jeu réservé à l'adulte (ecrans-adulte.js) n'est jamais devant l'enfant. Le cadenas se ferme dessus : la liste d'avant revient. Ouvert depuis
  // Progrès, ou sans écran d'avant : l'accueil, jamais une page de l'adulte.
  const jeu = (goalId) => Object.assign(() => exerciseScreen(goalId), { goalId });
  const quitterReserve = () => {
    history.pop();
    const avant = history[history.length - 1];
    if (avant && !avant.pageAdulte) { show(avant); return; }
    history.length = 0;
    runCleanups();
    if (app.goHome) app.goHome();
  };
  let parentAvant = Boolean(app.state.parent);
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('kalimati-parent', () => {
      const ferme = parentAvant && !app.state.parent;
      const ouvre = !parentAvant && Boolean(app.state.parent);
      parentAvant = Boolean(app.state.parent);
      if (!affiche?.isConnected) return;
      const screen = history[history.length - 1];
      if (screen?.goalId && !ouvertA(screen.goalId, app.state.parent)) { quitterReserve(); return; }
      if (ouvre && screen?.surOuverture) { show(screen); return; }
      surCadenas.forEach((fn) => fn());
      if (!ferme) return;
      if (screen?.pourAdulte?.(affiche)) show(screen);
      else { affiche.querySelectorAll('.clinic-bar, .photo-hint').forEach((el) => el.remove()); montrerPremierGeste(); }
    });
  }
  // Lot AL (A18-17) : « Fini » ramène à l'écran d'avant (la liste des jeux). Le jeu, et l'essai suivant qu'il préparait, s'arrêtent.
  const finir = () => back();
  // Partout : 🏠 Accueil (retour direct à l'écran d'accueil) et ← Retour (écran précédent).
  // I5 : pour l'enfant, un seul bouton rond « ← » à gauche du titre, comme sur la maquette.
  // Le parent garde ses deux boutons texte.
  const header = (title, sub, extra = null, sous = null) => {
    const kid = !app.state.parent;
    const backBtn = kid
      ? h('button', { type: 'button', class: 'btn ghost kid-back', 'aria-label': tx('back', app.state.lang), onclick: back }, appIcon('arrow-left', 22))
      : btn(tx('back', app.state.lang), back, 'back-btn');
    return h('div', { class: `screen-head${kid ? ' kid-head' : ''}` },
      h('div', { class: 'nav-btns' }, !kid && app.goHome ? btn(tx('home', app.state.lang), () => { runCleanups(); app.goHome(); }, 'home-btn') : null,
        history.length > 1 ? backBtn : null),
      title ? h('div', { class: 'head-text' }, h('h2', {}, title), sub ? h('p', { class: 'note' }, sub) : null, sous ? h('p', { class: 'note' }, sous) : null) : null,
      extra);
  };
  // v10.9 (lot A, pépite 2) : les jeux ne reçoivent que les cartes non masquées dans Parler.
  const context = () => {
    setPlayableCards(app.state.cards, { parent: app.state.parent, onlyReviewed: app.state.onlyReviewed });
    // Lot I (E11) : certains ateliers portent leur propre en-tête ; ils peuvent revenir en arrière.
    return { lang: app.state.lang, parent: app.state.parent, cards: playableCards(app.state.cards), onCleanup: (fn) => cleanups.push(fn), back };
  };
  const photoHint = () => (app.state.parent ? h('p', { class: 'photo-hint' }, tx('photoHint', app.state.lang)) : null);

  // v9.12 : un seul ami par écran. Le bandeau en haut de chaque espace ; l'autocollant de l'ami après 5 réussites.
  const friendBanner = (mission) => friendCompanionBanner(mission, { lang: app.state.lang });
  // 11.07 (réponse 49) : « Passer à 5 réussites » (3 avant). Les deux sources comptent : la réussite mesurée par le jeu et celle notée par l'adulte.
  // Un ami déjà gagné reste dans l'album.
  const MISSION_TRIALS = 5;
  const gagner = (friendId, holder) => unlockFriendSticker(friendId)
    .then(({ isNew }) => holder.replaceChildren(...[friendCalmRewardCard(friendId, { lang: app.state.lang, isNew })].filter(Boolean)))
    .catch((error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `caught_autocollant:${error?.name || 'error'}`, { module: 'modules/spaces.js', sev: 'warn' }));
  // Lot AL (A09-31) : seules les réussites de cette mission comptent. Avant, trois appuis sur « Toilettes » donnaient l'ami du jeu.
  const missionReward = (friendId, compte = (trial) => trial.meta?.source !== 'bouton') => {
    if (isStudyMode()) return null; // Lot AL (T08-07) : mode étude = pas d'autocollant, comme pour les étoiles
    const holder = h('div', { class: 'friend-reward-slot' });
    let count = 0;
    const off = onTrial((trial) => {
      if (!compte(trial)) return;
      // Lot R (L R-10) : seulement les réussites sans aide (avec aide et échecs ne comptent pas).
      if (trial.result !== 'plus' || !faitGagner(trial)) return;
      count += 1;
      if (count !== MISSION_TRIALS) return;
      gagner(friendId, holder);
    });
    cleanups.push(off);
    return holder;
  };
  // v10.5 (F01) : la barre « intervenant / lieu » n'apparaît qu'en mode parent.
  const adultClinicBar = () => (app.state.parent ? clinicBar() : null);
  const routineIds = () => new Set(routines().flatMap((g) => g.items.map(([id]) => id)));
  const friendOfGoal = (goalId) => (goalId.startsWith('W.') ? 'mchicha' : routineIds().has(goalId) ? 'fakroun' : 'fennou');

  // En ligne : version enrichie (catalogue + images en ligne) quand elle existe ; hors ligne : exercice d'origine.
  const exerciseFor = (goalId) => (navigator.onLine && ONLINE_EXERCISES[goalId]) || REGISTRY[goalId];

  async function exerciseScreen(goalId) {
    const voulu = encoreVoulu();
    // Garde-fou : si un chemin est oublié, l'écran réservé ne s'ouvre pas quand même. L'écran d'avant reste, sinon l'accueil.
    if (!ouvertA(goalId, app.state.parent)) {
      await null;
      if (voulu()) quitterReserve();
      return ecranQuitte();
    }
    // v10.69 : seul un but « next » déclenche l'import ; les autres jeux restent déjà en mémoire.
    if (!REGISTRY[goalId] && NEXT_IDS.has(goalId)) {
      try {
        await loadNext();
      } catch (error) {
        return voulu() ? ecranAbsent(error) : ecranQuitte();
      }
    }
    // Lot AL (A10-01) : la mémoire des images et le niveau sont lus AVANT de choisir la première image ; sinon le jeu
    // repartait d'une mémoire vide et l'écrivait. Écran quitté pendant la lecture : le jeu ne démarre pas en cachette.
    // Lot AL (A10-36) : en arabe et en darija, les textes du jeu sont attendus aussi (jamais longtemps).
    const arabe = ditEnArabe(app.state.lang) && !arabicTextsReady();
    const phrasesLues = chargerPhrases(); // 11.19 : la voix et les mots de la famille, lus en même temps, avant la première phrase
    await Promise.all([jeuPret(goalId), arabe ? arabicScreenReady(app.state.lang) : null]);
    await phrasesLues;
    if (!voulu()) return ecranQuitte();
    ouvrirJeu(goalId);
    const goal = goalById(goalId);
    let local = []; // nettoyages propres à l'exercice affiché (micro, caméra, minuteurs)
    let niveauAffiche = 0; // niveau du jeu posé dans la page
    let relance = 0; // change quand une relance en attente ne doit plus avoir lieu
    let suitLeNiveau = true; // faux pendant l'onglet de l'adulte (« En vrai », « Nomme ») : une montée de niveau ne le relance pas
    const mount = () => {
      setActiveGameId(goalId); // v10.9 : démo muette et règle des 8 essais propres à chaque jeu
      niveauAffiche = levelOf(goalId).currentLevel;
      suitLeNiveau = true;
      const ctx = { ...context(), goalId, onCleanup: (fn) => local.push(fn), suitLeNiveau: (oui) => {
        suitLeNiveau = oui;
        if (oui) { relance += 1; niveauAffiche = levelOf(goalId).currentLevel; } // l'onglet de l'enfant vient de s'ouvrir au bon niveau : le relancer changerait sa question
      } };
      try { return exerciseFor(goalId)(ctx); } catch (error) {
        logDiagnostic(LOG_TYPES.JS_RUNTIME, `exercise_mount_failed:${goalId}:${error?.name || 'error'}`, { module: 'modules/spaces.js', sev: 'error' });
        return h('p', { class: 'note' }, texteAbsent());
      }
    };
    const unmount = () => { stopAllChoiceTimers(); local.forEach((fn) => { try { fn(); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_deja_ferme', { module: 'modules/spaces.js', sev: 'warn' }); } }); local = []; stopSpeaking(); };
    const holder = h('div', { class: 'exercise-body' }, mount());
    const indice = h('p', { class: 'photo-hint' }, tx('photoHint', app.state.lang)); // posé seulement devant l'adulte (dessinerHaut)
    const voix = suivreEcran(holder, { parent: app.state.parent, indice });
    // Changer de niveau relance l'exercice avec les nouveaux paramètres.
    const remount = () => { relance += 1; unmount(); holder.replaceChildren(mount()); };
    // Lot AL (A09-25) : le jeu du nouveau niveau arrive quand le mot et le « Bravo » sont finis, juste avant le passage automatique à
    // la question suivante. Avant, il remplaçait tout au moment de la bonne réponse : l'enfant n'entendait et ne voyait rien.
    // R3-02 : comme le passage automatique, la relance attend la fin de la pause de l'adulte (elle parlait derrière l'écran « Pause »).
    const relancerApresBravo = () => {
      relance += 1;
      const moi = relance;
      const relancer = async () => {
        await attendreSilence();
        if (enPause()) { minuteurJeu(relancer, 0); return; }
        if (moi === relance && suitLeNiveau && holder.isConnected && levelOf(goalId).currentLevel > niveauAffiche) remount(); // réponse corrigée entre-temps : rien
      };
      minuteurJeu(relancer, AUTO_NEXT_MS - 150);
    };
    // I5 : pour l'enfant, une ligne de niveau simple (nom, barre, « 3/5 ») remplace les outils d'adulte.
    const paintLevel = () => {
      const s = levelOf(goalId);
      const done = Math.max(0, Math.min(s.starsInLevel, TRIALS_PER_LEVEL));
      return [h('span', { class: 'kid-level-name' }, kidText('level', app.state.lang, { n: s.currentLevel })),
        h('span', { class: 'track' }, h('i', { style: { width: `${Math.round((done / TRIALS_PER_LEVEL) * 100)}%` } })),
        h('span', { class: 'kid-level-count' }, `${done}/${TRIALS_PER_LEVEL}`)];
    };
    // 31/12/2026, sécurité de l'enfant : rien à gagner à table, aux toilettes, ni pour un son (essais-comptes.js). Ces jeux n'ont donc ni barre d'étoiles, ni
    // ligne de niveau, ni pastille, ni ami à gagner, même en mode adulte : l'enfant est à côté.
    const niveau = faitMonter(goalId);
    const levelText = () => kidText('level', app.state.lang, { n: levelOf(goalId).currentLevel });
    const ami = niveau ? missionReward(friendOfGoal(goalId), (trial) => trial.goalId === goalId) : null;
    const ecran = h('div', { class: 'screen' }, holder, ligneAnciennesNotes(goalId), ami);
    // Partie 2 : le haut de l'écran suit le cadenas tout de suite (titre, critère, barres de l'adulte). Avant, « Critère : … » et « X.2 · … » restaient devant
    // l'enfant. Le jeu, lui, n'est ni relancé ni même retiré de la page : sa question, sa vidéo et sa réponse ne bougent pas.
    let haut = [];
    let hautAdulte = null; // pour qui il est dessiné : l'annonce du cadenas arrive aussi quand rien n'a changé (renderAll)
    let bar = null;
    let levelLine = null;
    let levelChip = null;
    const dessinerHaut = () => {
      const adulte = Boolean(app.state.parent);
      if (adulte === hautAdulte) return;
      hautAdulte = adulte;
      if (bar) bar.cleanup();
      bar = adulte && niveau ? levelHeader(goalId, remount, { fixedChoices: getFixedChoiceCount() }) : null;
      levelLine = !adulte && niveau ? h('div', { class: 'kid-level' }, paintLevel()) : null;
      levelChip = !adulte && niveau ? h('span', { class: 'level-chip' }, levelText()) : null;
      const title = titreDuJeu(goal, app.state.lang, adulte);
      const group = groupOfGoal(goalId);
      haut.forEach((el) => el.remove());
      haut = [
        adulte ? header(`${goal.id} · ${title}`, tx('criterion', app.state.lang, { text: goal.criterion }), null, ouvertA(goalId, false) ? null : PHRASE_RESERVE)
          : header(group ? kidText(group.title, app.state.lang) : title, title, levelChip),
        niveau && !isStudyMode() ? starBar(app.state.lang) : null, levelLine || bar, adultClinicBar(), adulte ? indice : null,
      ].filter(Boolean);
      ecran.className = `screen${adulte ? '' : ' kid-screen screen-exercise'}`;
      ecran.prepend(...haut);
    };
    dessinerHaut();
    surCadenas.push(dessinerHaut);
    // Montée de niveau automatique : tout jeu qui suit le niveau repart avec les nouveaux paramètres.
    // Le retour à un niveau précédent reste silencieux : la barre adulte et la ligne enfant se mettent à jour seules.
    const offLevel = onLevelChange((id, state, reason) => {
      if (id !== goalId || !niveau) return;
      if (levelLine) { levelLine.replaceChildren(...paintLevel()); levelChip.textContent = levelText(); }
      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      if (reason === 'levelup' && followsLevel(goalId, online)) relancerApresBravo();
    });
    cleanups.push(() => {
      relance += 1;
      unmount();
      voix.fermer();
      fermerJeu();
      if (bar) bar.cleanup();
      offLevel();
    });
    return ecran;
  }

  // La liste suit le cadenas dans les deux sens : ouvert, les carnets de l'adulte y sont à leur place ; fermé, ils n'y sont plus (partie 2).
  const ecranListe = (groupId) => Object.assign(pourAdulte(() => groupScreen(groupId)), { surOuverture: true });
  // Liste d'objectifs d'une activité enfant (I5, maquette E06).
  // Le titre passe avant tout ; le statut est une icône + un mot ; le niveau reste au parent.
  function groupScreen(groupId) {
    const L = app.state.lang;
    const group = KID_GROUPS.find((g) => g.id === groupId) || KID_GROUPS[0];
    const sectionIds = new Set(group.sections);
    const goals = SECTIONS.filter((s) => sectionIds.has(s.id)).flatMap((s) => goalsOf(s.id)).filter((g) => ouvertA(g.id, app.state.parent));
    const list = h('div', { class: 'goal-list' });
    let cached = null;
    // v10.6 (F14) : le filtre « jeux en cours » reste un outil d'adulte.
    let onlyInProgress = false;
    const row = (g) => {
      const result = cached.get(g.id) || { status: 'todo', pct: 0 };
      const level = levelOf(g.id);
      const started = result.status !== 'todo' || level.currentLevel > 1;
      const sub = result.status === 'todo' && !started
        ? kidText('notStarted', L)
        : kidText('successes', L, { n: Math.max(0, Math.min(level.starsInLevel, TRIALS_PER_LEVEL)), max: TRIALS_PER_LEVEL }); // étoiles du niveau en cours, comme dans le jeu (A09-26)
      return h('button', { type: 'button', class: 'goal-row kid-goal', onclick: () => go(jeu(g.id)) },
        app.state.parent ? h('strong', {}, g.id) : null,
        h('div', { class: 'goal-main' },
          h('b', { class: 'goal-title' }, titreDuJeu(g, L, app.state.parent)),
          !faitMonter(g.id) ? null : h('div', { class: 'goal-sub' }, app.state.parent && level.currentLevel > 1
            ? `${sub} · ${tx('levelBadge', L, { n: level.currentLevel })}` : sub)),
        faitMonter(g.id) || app.state.parent ? statusChip(result, L, { kid: true }) : null); // là où il n'y a rien à gagner, « En cours » et « Atteint » sont pour l'adulte
    };
    const renderList = () => {
      if (!cached) return;
      const shown = (items) => (onlyInProgress ? items.filter((g) => cached.get(g.id)?.status === 'progress' || cached.get(g.id)?.aConsolider) : items);
      const parts = [
        [kidText('objectives', L), shown(goals.filter((g) => g.phase !== 'next'))],
        [kidText('nextGoals', L), shown(goals.filter((g) => g.phase === 'next'))],
      ];
      const children = [];
      parts.forEach(([title, items]) => {
        if (!items.length) return;
        children.push(h('h3', { class: 'phase-title' }, title), ...items.map(row));
      });
      list.replaceChildren(...(children.length ? children : [h('p', { class: 'note' }, tx('noGames', L))]));
    };
    evaluateAll().then(({ results }) => {
      cached = results;
      renderList();
    }).catch(() => {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_liste_objectifs_indisponible', { module: 'modules/spaces.js', sev: 'warn' });
      if (!cached) list.replaceChildren(h('p', { class: 'note' }, tx('noGames', L)));
    });
    return h('div', { class: 'screen kid-screen screen-section' }, header(kidText(group.title, L), kidText(group.sub, L)),
      app.state.parent ? h('div', { class: 'row' }, (() => {
        const filterBtn = btn(tx('onlyInProgress', L), () => {
          onlyInProgress = !onlyInProgress;
          filterBtn.textContent = tx(onlyInProgress ? 'allGames' : 'onlyInProgress', L);
          renderList();
        }, 'ghost tiny');
        return filterBtn;
      })()) : null,
      list);
  }

  // Lot N3 : l'écran « Ateliers » garde ses trois tuiles et gère lui-même ses nettoyages (caméra du miroir).
  const ateliersHome = () => {
    setActiveGameId('ateliers-n3');
    return ateliersScreen(context());
  };

  // Écran « Jeux » enfant (I5, maquette E05).
  // Le parcours de voix d'abord (pour l'adulte), les étoiles discrètes, puis six activités de même taille.
  // Le bandeau de l'ami, l'atelier Orthophonie en grand et le Pôle Hygiène quittent cet écran :
  // l'atelier reste ici (carte « Mon parcours de voix »), l'hygiène reste dans Ma journée (routine W.4)
  // et, pour l'adulte, dans le raccourci en bas de cet écran.
  function sessionHome() {
    const L = app.state.lang;
    return h('div', { class: 'screen kid-screen screen-jeux' },
      h('div', { class: 'kid-page-head' },
        h('h2', { class: 'kid-title' }, kidText('gamesTitle', L)),
        h('p', { class: 'kid-sub' }, kidText('gamesSub', L, { name: midName(L) }))),
      // 11.07 (réponse 56) : « Mon parcours de voix » se fait avec un adulte : la tuile n'est plus montrée à l'enfant, qui trouvait un écran fermé.
      app.state.parent ? h('button', { type: 'button', class: 'section-tile big ortho voice-path', onclick: () => go(orthoHome) },
        h('span', { class: 'ico', 'aria-hidden': 'true' }, '🗣️'),
        h('span', { class: 'grow' }, h('b', {}, kidText('parcours', L)), h('span', {}, kidText('parcoursSub', L))),
        h('span', { class: 'tile-chevron', 'aria-hidden': 'true' }, appIcon('chevron', 22))) : null,
      isStudyMode() ? null : starBar(L),
      // Une activité dont tous les jeux sont réservés à l'adulte ne mènerait l'enfant à rien : elle ne serait pas montrée.
      h('div', { class: 'section-grid kid-groups' }, KID_GROUPS.filter((g) => g.sections.some((s) => goalsOf(s).some((goal) => ouvertA(goal.id, app.state.parent)))).map((g) => h('button', { type: 'button', class: 'section-tile kid-tile', onclick: () => go(ecranListe(g.id)) },
        h('span', { class: 'ico', 'aria-hidden': 'true' }, g.emoji),
        h('span', { class: 'tile-text' }, h('b', {}, kidText(g.title, L)), h('span', {}, kidText(g.sub, L)))))),
      h('button', { type: 'button', class: 'section-tile big ateliers-entry', onclick: () => go(ateliersHome) },
        h('span', { class: 'ico', 'aria-hidden': 'true' }, '🛠️'),
        h('span', { class: 'grow' }, h('b', {}, kidText('ateliers', L)), h('span', {}, kidText('ateliersSub', L))),
        h('span', { class: 'tile-chevron', 'aria-hidden': 'true' }, appIcon('chevron', 22))),
      adultClinicBar(),
      app.state.parent ? h('div', { class: 'row wrap parent-shortcuts' },
        h('button', { type: 'button', class: 'section-tile', onclick: () => go(hygieneHome) },
          h('span', { class: 'ico', 'aria-hidden': 'true' }, '🫧'), h('span', { class: 'tile-text' }, h('b', {}, tx('hygieneTitle', L)), h('span', {}, tx('hygieneSub', L))))) : null);
  }

  // « Ma journée » enfant (I5, maquette E09) : le planning visuel d'abord, en une seule colonne.
  // Le bandeau de l'ami et les grosses tuiles Matin / Soir / École / Week-end quittent le haut de l'écran :
  // les routines restent sous « Autres activités », et les modes (étapes, d'abord/ensuite, j'attends)
  // restent dans la rangée discrète du planning.
  // v10.69 : le planning (44 Ko) arrive à la demande ; show() affiche un squelette en attendant.
  async function routinesHome() {
    const voulu = encoreVoulu();
    const { scheduleView } = await import('./ex-schedule.js');
    if (!voulu()) return ecranQuitte();
    const L = app.state.lang;
    const summary = h('p', { class: 'kid-sub' }, '');
    const planning = scheduleView({
      isParent: () => app.state.parent,
      lang: () => app.state.lang,
      onSummary: (text) => { summary.textContent = text; },
      onCleanup: (fn) => cleanups.push(fn),
    });
    // « Autres activités » suit le cadenas ; le planning au-dessus se gère lui-même. Une famille de jeux vide ne laisse pas son titre.
    const autres = h('details', { class: 'more-day' });
    let autresAdulte = null;
    const dessinerAutres = () => {
      const adulte = Boolean(app.state.parent);
      if (adulte === autresAdulte) return;
      autresAdulte = adulte;
      const groupes = routines(L).map((group) => ({ ...group, items: group.items.filter(([id]) => ouvertA(id, adulte)) })).filter((group) => group.items.length);
      autres.replaceChildren(...[h('summary', {}, tx('otherActivities', L)), adultClinicBar(),
        ...groupes.map((group) => h('section', {}, h('h3', {}, group.title),
          h('div', { class: 'section-grid' }, group.items.map(([id, emoji, label]) => h('button', { type: 'button', class: 'section-tile', onclick: () => go(jeu(id)) },
            h('span', { class: 'ico', 'aria-hidden': 'true' }, emoji), h('span', { class: 'tile-text' }, h('b', {}, label)))))))].filter(Boolean));
    };
    dessinerAutres();
    surCadenas.push(dessinerAutres);
    return h('div', { class: 'screen kid-screen screen-day' },
      h('div', { class: 'kid-page-head' }, h('h2', { class: 'kid-title' }, kidText('dayTitle', L)), summary),
      planning,
      h('p', { class: 'ds-banner ds-banner--info day-hint' }, appIcon('info', 18), h('span', {}, kidText('dayParents', L))),
      autres);
  }

  // v10.69 : les histoires ne sont chargées qu'à l'ouverture de l'écran (13 Ko hors du premier écran).
  // Bouma : son autocollant est donné par stories.js, seulement quand c'est l'enfant qui lit (Lot AL, A15-51).
  const storiesScreen = pourAdulte(async () => {
    const voulu = encoreVoulu();
    const { storiesView } = await import('./stories.js');
    return voulu() ? storiesScreenBody(storiesView) : ecranQuitte();
  }, (node) => !node.querySelector('.story-page'));
  const storiesScreenBody = (storiesView) => h('div', { class: 'screen' }, header(`📖 ${tx('storiesTitle', app.state.lang)}`), friendBanner('stories'),
    storiesView({ isParent: () => app.state.parent, lang: () => app.state.lang, onCleanup: (fn) => cleanups.push(fn) }));
  // v10.5 (G-09) : l'atelier orthophonie (notation par l'adulte) s'ouvre en mode parent seulement.
  const orthoTitle = () => `🗣️ ${tx('orthoTitle', app.state.lang)}`; // lu à l'ouverture, dans la langue du moment (A09-53)
  const orthoHome = pourAdulte(() => (app.state.parent
    ? h('div', { class: 'screen' }, header(orthoTitle()), friendBanner('talk'), clinicBar(), orthoScreen(context()), missionReward('nour'))
    : h('div', { class: 'screen' }, header(orthoTitle()), friendBanner('talk'),
      h('div', { class: 'card-box stack' },
        h('p', { class: 'ask' }, '🔒 L’atelier orthophonie se fait avec un adulte.'),
        h('p', { class: 'note' }, 'Adulte : restez appuyé 3 secondes sur le cadenas en haut, puis rouvrez l’atelier.')))));
  const hygieneHome = () => (setActiveGameId('hygiene-hub'), h('div', { class: 'screen' }, header(`🫧 ${tx('hygieneTitle', app.state.lang)}`, tx('hygieneSub', app.state.lang)), friendBanner('hygiene'), adultClinicBar(), photoHint(), hygieneHubScreen(context()), missionReward('mchicha', (trial) => String(trial.goalId).startsWith('W.'))));
  // Lot I (E11) : le studio porte son propre en-tête compact (flèche + titre) pour que
  // la consigne et les six visages tiennent dans le premier écran, comme sur la maquette.
  // Lot AL (A09-31) : le studio ne note aucun essai, Hmama ne pouvait donc jamais être gagnée. Elle arrive après cinq
  // visages trouvés (réponse 49, trois avant) (la bonne image devient verte).
  const studioScreen = () => {
    setActiveGameId('emotions-studio');
    const holder = h('div', { class: 'friend-reward-slot' });
    const trouves = new Set();
    const studio = h('div', { class: 'screen kid-screen screen-studio' }, emotionStudio(context()), holder);
    studio.addEventListener('click', () => {
      const bon = studio.querySelector('.face-tile.right, .choice.right');
      if (!bon || trouves.has(bon)) return;
      trouves.add(bon);
      if (trouves.size === MISSION_TRIALS) gagner('hmama', holder);
    });
    return studio;
  };
  const galleryScreen = pourAdulte(() => h('div', { class: 'screen' }, header(`📸 ${tx('photosTitle', app.state.lang)}`),
    app.state.parent ? photoGallery() : h('p', { class: 'ask' }, '🔒 Réservé aux adultes : restez appuyé sur le cadenas en haut à droite.')));

  // Écran « Émotions » enfant (I5, maquette E10) :
  // quatre visages pastel grands, puis la carte « J'ai besoin de calme ».
  // Le studio, les histoires et les photos de famille restent ouverts à l'adulte.
  function emotionsHome() {
    const L = app.state.lang;
    const arabic = L === 'dr' || L === 'ar';
    const familyWord = (vkey, fallback) => {
      const card = app.state.cards.find((c) => c.visualKey === vkey);
      return card ? cardWord(card, L) : fallback;
    };
    const family = [['person:child', firstName(L)], ['person:sibling', familyWord('person:sibling', sisterName())],
      ['person:papa', familyWord('person:papa', 'Papa')], ['person:maman', familyWord('person:maman', 'Maman')]];
    return h('div', { class: 'screen kid-screen screen-emotions' },
      h('div', { class: 'kid-page-head feel-head' },
        h('div', { class: 'grow' },
          h('h2', { class: 'kid-title' }, LOT_L_TEXT[L]?.feelTitle || kidText('emotionsTitle', L)),
          h('p', { class: 'kid-sub' }, LOT_L_TEXT[L]?.feelSub || kidText('emotionsSub', L))),
        aboutMeOpenButton(L)),
      // Lot L (L4.1) : cinq grands ronds en premier écran. Les jeux et anciens visages
      // restent disponibles juste en dessous, derrière « Plus d'émotions ».
      feelingsChoices(L, { parent: app.state.parent }),
      h('details', { class: 'more-emotions' },
        h('summary', { class: 'btn ghost more-emotions-btn' }, LOT_L_TEXT[L]?.moreEmotions || 'Plus d’émotions'),
        h('div', { class: 'emotion-grid' }, KID_EMOTIONS.map((e) => visageElement(e, L, arabic)))),
      h('div', { class: 'calm-invite' },
        h('span', { class: 'calm-ico', 'aria-hidden': 'true' }, '🌈'),
        h('span', { class: 'grow' }, h('b', {}, kidText('calmNeed', L)), h('small', {}, kidText('calmNeedSub', L))),
        h('button', { type: 'button', class: 'btn ghost calm-open', onclick: () => openCalm(L) }, kidText('open', L))),
      app.state.parent ? h('div', { class: 'stack parent-emotions' },
        h('div', { class: 'family-table' }, family.map(([vkey, label]) => h('div', { class: 'family-seat' }, renderVisual({ vkey, label }), h('span', {}, label)))),
        h('div', { class: 'section-grid' },
          h('button', { type: 'button', class: 'section-tile', onclick: () => go(studioScreen) }, h('span', { class: 'ico', 'aria-hidden': 'true' }, '😊'), h('span', { class: 'tile-text' }, h('b', {}, tx('studioTitle', L)))),
          h('button', { type: 'button', class: 'section-tile', onclick: () => go(storiesScreen) }, h('span', { class: 'ico', 'aria-hidden': 'true' }, '📖'), h('span', { class: 'tile-text' }, h('b', {}, tx('storiesTitle', L)))),
          h('button', { type: 'button', class: 'section-tile', onclick: () => go(galleryScreen) }, h('span', { class: 'ico', 'aria-hidden': 'true' }, '📸'), h('span', { class: 'tile-text' }, h('b', {}, tx('photosTitle', L)))))) : null);
  }

  return {
    state: app.state,
    renderAll: app.renderAll,
    renderAllTalk: app.renderAllTalk,
    attach(container) { app.container = container; },
    openSession() { history.length = 0; go(pourAdulte(sessionHome)); },
    openRoutines() { history.length = 0; go(routinesHome); },
    openEmotions() { history.length = 0; go(pourAdulte(emotionsHome)); },
    openGallery() { history.length = 0; history.push(pourAdulte(emotionsHome)); go(galleryScreen); },
    openGoal(goalId, home) { history.length = 0; if (home) history.push(Object.assign(() => home(), { pageAdulte: true })); go(jeu(goalId)); }, // ouvert par Progrès seulement
    openScreen(screenFn, home) { history.length = 0; if (home) history.push(home); go(screenFn); },
    pushScreen: go, // ouvre un écran par-dessus celui d'avant : « Retour » y ramène (A04-28, A21-13)
    back,
    leave: runCleanups,
  };
}
