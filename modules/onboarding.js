// Fichier : modules/onboarding.js
// Rôle : accueil guidé « en 3 minutes » au premier lancement — sans compte, sans donnée envoyée.
//        3 étapes : (1) langue FR/darija/arabe, (2) 1 à 3 mots de départ parmi 6, (3) grille prête.
// Version : v10.79 (Lot I) — mise en page « Papier & Jardin » des images P20-1 à P20-4.
// Dépendances : db.js, deux-touchers.js, util.js, error-log.js, lexique-rules.js, languages.js, locales.js, ui-icons.js, aba.js, db-fallback.js.
// API exportée : ONBOARDING_KEY, ONBOARDING_PENDING_KEY, SUGGESTED_WORDS, onboardingStrings, createOnboarding.
// État partagé : lit state.lang, state.cols, state.cards ; écrit state.lang, state.cat via app.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/e2e/premier-reglage.spec.mjs, tools/test-design-b.mjs, tools/test-i18n-rtl.mjs, tools/test-lot-al-a20.mjs.
import * as db from '../db.js';
import { sansDoubleToucher } from './deux-touchers.js';
import { h } from './util.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { allCategories, registerExtraCategory } from './lexique-rules.js';
import { LANGS, htmlDirFor } from './languages.js';
import { localeWord } from './locales.js';
import { ONBOARDING_DRAFT_KEY, sanitizeOnboardingDraft } from './onboarding-draft.js';
import { appIcon } from './ui-icons.js';
import { midName } from './aba.js';
import { questionGenre } from './genre-enfant.js';
import { isFallbackMode } from './db-fallback.js';

export const ONBOARDING_KEY = 'onboardingDone';
// Lot design B : « Plus tard » met l'encart en pause sans le supprimer pour toujours.
// Il revient au bout de 7 jours, et les trois étapes reprennent où le parent s'est arrêté.
export const ONBOARDING_SNOOZE_KEY = 'onboardingLaterAt';
const SNOOZE_DAYS = 7;
// Lot AL (A20-04) : posé au tout premier lancement, retiré quand l'accueil est fini. Sans lui, l'encart ne revenait jamais : « jamais
// lancé » était faux dès la deuxième ouverture. Un téléphone installé avant cette version n'a pas ce drapeau : rien ne change pour lui.
export const ONBOARDING_PENDING_KEY = 'onboardingPending';

// Les 6 mots proposés au départ. Ils reprennent des cartes qui existent déjà : le parent pourra
// les modifier ensuite avec 📷 en mode parent. Aucune photo, aucune voix n'est copiée ici.
export const SUGGESTED_WORDS = [
  { id: 'c-personnes-maman', fr: 'Maman', dr: 'Mama', ar: 'ماما', emoji: '👩' },
  { id: 'c-actions-manger', fr: 'Manger', dr: 'Nakoul', ar: 'ناكل', emoji: '🍽️' },
  { id: 'c-actions-boire', fr: 'Boire', dr: 'Nchreb', ar: 'نشرب', emoji: '🥤' },
  { id: 'c-besoins-toilettes', fr: 'Toilettes', dr: 'Twalit', ar: 'طواليط', emoji: '🚽' },
  { id: 'c-actions-jouer', fr: 'Jouer', dr: 'Nl3eb', ar: 'نلعب', emoji: '🧸' },
  { id: 'c-base-fini', fr: 'Fini', dr: 'Safi', ar: 'صافي', emoji: '✋' },
];

// Les trois mots montrés en aperçu (image P20-1) : manger, toilettes, fini.
const PREVIEW_IDS = ['c-actions-manger', 'c-besoins-toilettes', 'c-base-fini'];
// Drapeaux des trois langues de départ (décor seulement : aucune donnée n'en dépend).
const LANG_FLAGS = { fr: '🇫🇷', dr: '🇲🇦', ar: '🌙' };

const STRINGS = {
  fr: {
    welcome: 'Bienvenue dans Kalimati',
    noAccount: 'aucun compte',
    tagline: 'Votre enfant peut dire son premier mot ce soir. Trois minutes, sans compte. Vos données restent dans ce téléphone.',
    emphasis: 'ce soir',
    privacy: 'Les photos et la voix de votre enfant restent dans ce téléphone. Sans compte.',
    start: 'Commencer maintenant',
    oneOfThree: '1 sur 3',
    twoOfThree: '2 sur 3',
    threeOfThree: '3 sur 3',
    readyChip: 'prêt',
    langTitle: 'Quelle langue parlez-vous à la maison ?',
    langNote: 'Vous pourrez changer plus tard.',
    langSubFr: 'La grille en français',
    langSubDr: 'بالعربية · écriture arabe',
    langSubAr: 'Arabe littéraire',
    langInfo: 'Le français et la darija peuvent coexister sur chaque carte.',
    wordsTitle: 'Choisissez 1 à 3 mots pour commencer',
    wordsAfter: 'Vous pourrez en ajouter après.',
    hint: 'Choisissez au moins un mot, et trois au maximum.',
    next: 'Suivant',
    back: 'Retour',
    show: 'Afficher ma grille',
    later: 'Plus tard',
    gridName: 'Mes premiers mots',
    readyTitle: 'La grille de %n% est prête',
    ready: 'Touchez une image pour entendre le mot. Les photos viendront après.',
    stayNote: 'Vos données restent dans ce téléphone. Pensez à sauvegarder dans 2 semaines.',
    saveFailed: 'La grille n’a pas pu être gardée. Vos choix sont toujours là : réessayez.',
    count: '%n% mot%p% sur 3',
    preview: 'Voici à quoi ressemblera sa grille.',
    restore: 'J’ai déjà une sauvegarde',
    resume: 'Reprise : vos choix sont gardés.',
  },
  dr: {
    welcome: 'مرحبا ف كلماتي',
    noAccount: 'بلا حساب',
    tagline: 'ولدك يقدر يقول أول كلمة ديالو هاد الليلة. تلاتة د الدقايق، بلا حساب. المعطيات ديالكم كيبقاو ف هاد التليفون.',
    emphasis: 'هاد الليلة',
    privacy: 'التصاور والصوت ديال ولدك كيبقاو فهاد التليفون. بلا حساب.',
    start: 'نبداو دابا',
    oneOfThree: '1 من 3',
    twoOfThree: '2 من 3',
    threeOfThree: '3 من 3',
    readyChip: 'واجد',
    langTitle: 'أشمن لغة كتهضرو بها ف الدار؟',
    langNote: 'تقدرو تبدلوها من بعد.',
    langSubFr: 'الشبكة بالفرنسية',
    langSubDr: 'بالعربية · خط عربي',
    langSubAr: 'العربية الفصحى',
    langInfo: 'الفرنسية والداريجة يقدرو يكونو بجوج ف كل كارت.',
    wordsTitle: 'اختارو من 1 حتى 3 كلمات باش تبداو',
    wordsAfter: 'تقدرو تزيدو كلمات من بعد.',
    hint: 'اختارو كلمة وحدة على الأقل، وثلاثة فالأقصى.',
    next: 'التالي',
    back: 'رجوع',
    show: 'وريني الشبكة',
    later: 'من بعد',
    gridName: 'كلماتي اللولة',
    readyTitle: 'الشبكة ديال %n% واجدة',
    ready: 'دوسو على تصويرة باش تسمعو الكلمة. التصاور غادي يجيو من بعد.',
    stayNote: 'المعطيات ديالكم كيبقاو ف هاد التليفون. ما تنساوش ديرو نسخة احتياطية من بعد أسبوعين.',
    saveFailed: 'الشبكة ما تسجلاتش. الاختيارات ديالكم باقيين: عاودو جربو.',
    count: '%n% كلمة من 3',
    preview: 'هاكا غادي تكون الشبكة ديالو.',
    restore: 'عندي نسخة احتياطية من قبل',
    resume: 'كنكملو من فين وقفتو: الاختيارات محفوظة.',
  },
  ar: {
    welcome: 'مرحبًا في كلماتي',
    noAccount: 'دون حساب',
    tagline: 'يمكن لطفلك أن يقول كلمته الأولى هذه الليلة. ثلاث دقائق، دون حساب. تبقى بياناتكم في هذا الهاتف.',
    emphasis: 'هذه الليلة',
    privacy: 'تبقى صور طفلك وصوته في هذا الهاتف. بدون حساب.',
    start: 'نبدأ الآن',
    oneOfThree: '١ من ٣',
    twoOfThree: '٢ من ٣',
    threeOfThree: '٣ من ٣',
    readyChip: 'جاهز',
    langTitle: 'أي لغة تتحدثون بها في المنزل؟',
    langNote: 'يمكنكم التغيير لاحقًا.',
    langSubFr: 'الشبكة بالفرنسية',
    langSubDr: 'بالعربية · كتابة عربية',
    langSubAr: 'العربية الفصحى',
    langInfo: 'يمكن أن تتعايش الفرنسية والدارجة على كل بطاقة.',
    wordsTitle: 'اختاروا من ١ إلى ٣ كلمات للبدء',
    wordsAfter: 'يمكنكم إضافة كلمات لاحقًا.',
    hint: 'اختاروا كلمة واحدة على الأقل، وثلاثًا كحد أقصى.',
    next: 'التالي',
    back: 'رجوع',
    show: 'عرض شبكتي',
    later: 'لاحقًا',
    gridName: 'كلماتي الأولى',
    readyTitle: 'شبكة %n% جاهزة',
    ready: 'المسوا صورة لتسمعوا الكلمة. الصور ستأتي لاحقًا.',
    stayNote: 'تبقى بياناتكم في هذا الهاتف. تذكّروا النسخ الاحتياطي بعد أسبوعين.',
    saveFailed: 'تعذّر حفظ الشبكة. اختياراتكم ما زالت محفوظة: أعيدوا المحاولة.',
    count: '%n% من 3 كلمات',
    preview: 'هكذا ستبدو شبكته.',
    restore: 'لديّ نسخة احتياطية',
    resume: 'متابعة من حيث توقفتم: اختياراتكم محفوظة.',
  },
};

export function onboardingStrings(code) {
  // Tout texte absent dans une langue retombe sur le français : jamais de trou à l'écran.
  return { ...STRINGS.fr, ...(STRINGS[code] || {}) };
}

// Lot AL (A20-08) : en arabe, le mot montré est celui que la carte montrera et dira (« آكل »), pas le mot darija.
function wordLabel(word, code) {
  if (code === 'ar') return localeWord('ar', word.id) || word.ar;
  if (code === 'dr') return word.ar || word.fr;
  return word.fr;
}

function fill(template, values) {
  return String(template).replace(/%(\w+)%/g, (all, key) => (values[key] !== undefined ? String(values[key]) : all));
}

// Titre sur deux lignes comme les images : « Bienvenue » puis le reste.
function welcomeNode(text) {
  const words = String(text).split(' ');
  if (words.length < 3) return h('h1', { class: 'pro-welcome-title' }, text);
  return h('h1', { class: 'pro-welcome-title' }, words[0], h('br'), words.slice(1).join(' '));
}

// Phrase d'accroche avec le mot mis en valeur (« ce soir »), sans casser le texte lu par les tests.
function taglineNode(t) {
  const text = String(t.tagline);
  const mark = t.emphasis ? text.indexOf(t.emphasis) : -1;
  if (mark < 0) return h('p', { class: 'onboarding-tagline' }, text);
  return h('p', { class: 'onboarding-tagline' },
    text.slice(0, mark), h('b', {}, t.emphasis), text.slice(mark + t.emphasis.length));
}

function langSub(t, code) {
  if (code === 'dr') return t.langSubDr;
  if (code === 'ar') return t.langSubAr;
  return t.langSubFr;
}

export function createOnboarding(app) {
  const state = app.state;
  let loaded = false;
  let done = false;
  let fresh = false;
  let snoozedUntil = 0;
  let savedDraft = null; // accueil commencé et pas fini : { lang, selection, step }
  const warn = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'onboarding.js', sev: 'warn' });

  // Lu une seule fois au démarrage, AVANT que les cartes de départ soient semées : « aucune grille ».
  // Lot AL (A20-04) : l'accueil pas fini est proposé de nouveau, sauf si la famille a réglé son téléphone autrement
  // (prénom écrit, assistant terminé, grille reçue) et n'a rien commencé ici.
  async function load() {
    try {
      const [doneValue, seeded, migrated, laterValue, pending, rawDraft, kept, wizardDone, grids] = await db.getSettings([ONBOARDING_KEY, 'seeded', 'v3migrated',
        ONBOARDING_SNOOZE_KEY, ONBOARDING_PENDING_KEY, ONBOARDING_DRAFT_KEY, 'profile', 'onboardingCompleted', 'obfGrids']);
      done = doneValue === true;
      const firstLaunch = !done && !seeded && !migrated;
      savedDraft = sanitizeOnboardingDraft(rawDraft, SUGGESTED_WORDS.map((word) => word.id));
      const setUpElsewhere = Boolean(kept?.name) || wizardDone === true || (Array.isArray(grids) && grids.length > 0);
      fresh = firstLaunch || (!done && pending === true && (Boolean(savedDraft) || !setUpElsewhere));
      snoozedUntil = Number(laterValue) || 0;
      if (snoozedUntil > Date.now() + SNOOZE_DAYS * 86400000) snoozedUntil = 0; // date du téléphone changée : jamais une pause sans fin
      // Écrit avant les cartes de départ (même file d'attente de la base), sans faire attendre le premier écran.
      if (firstLaunch && pending !== true) db.setSetting(ONBOARDING_PENDING_KEY, true).catch((error) => warn('onboarding_pending_save_failed', error));
    } catch (error) {
      warn('onboarding_read_failed', error);
      done = true;
      fresh = false;
    }
    loaded = true;
  }

  // Lot I (P20-1) : l'encart reste au-dessus du flux enfant, avec la promesse, la preuve de
  // confidentialité, l'aperçu du résultat, une seule action principale et la reprise d'une sauvegarde.
  function callout() {
    if (!loaded || !fresh || done || Date.now() < snoozedUntil || isFallbackMode()) return null;
    const lang = state.lang === 'fr' && savedDraft ? savedDraft.lang : state.lang; // l'encart revient dans la langue déjà choisie
    const t = onboardingStrings(lang);
    const preview = PREVIEW_IDS.map((id) => SUGGESTED_WORDS.find((word) => word.id === id)).filter(Boolean);
    const previewWords = preview.length ? preview : SUGGESTED_WORDS.slice(-3);
    const section = h('section', { class: 'onboarding-callout onboarding-callout--first-run', 'aria-label': t.welcome, dir: htmlDirFor(lang) },
      h('span', { class: 'pro-chip pro-chip--done onboarding-kicker' }, appIcon('shield', 13), t.noAccount),
      welcomeNode(t.welcome),
      taglineNode(t),
      // Lot L (L6-e) : une seule action principale, large et visible sans défiler.
      h('div', { class: 'onboarding-main-action' },
        h('button', {
          type: 'button', class: 'btn primary onboarding-start',
          onclick: () => open(),
        }, t.start)),
      h('p', { class: 'onboarding-privacy pro-note pro-note--center' }, t.privacy),
      // Lot U : les professionnels (orthophoniste, pédopsy, AVS/école) ont leur propre démarrage.
      // Boutons discrets : l'action principale reste celle du parent.
      typeof app.profileProRow === 'function' ? app.profileProRow() : null,
      h('div', { class: 'pro-card pro-card--soft pro-card--tight onboarding-preview-box' },
        h('div', { class: 'pro-rowline' },
          h('span', { class: 'pro-avatar', 'aria-hidden': 'true' }, '🍽️'),
          h('div', { class: 'onboarding-preview', 'aria-hidden': 'true' },
            previewWords.map((word) => h('span', { class: 'onboarding-preview-card' },
              h('span', { class: 'onboarding-preview-emoji' }, word.emoji),
              h('small', {}, wordLabel(word, lang)))))),
        h('p', { class: 'onboarding-preview-note pro-note' }, t.preview)),
      h('div', { class: 'onboarding-actions' },
        h('button', {
          type: 'button', class: 'btn ghost onboarding-restore',
          onclick: () => { document.getElementById('import')?.click(); },
        }, t.restore),
        h('button', {
          type: 'button', class: 'btn ghost onboarding-later',
          onclick: () => { void snooze(); section.remove(); },
        }, t.later)));
    return section;
  }

  async function snooze() {
    snoozedUntil = Date.now() + SNOOZE_DAYS * 86400000;
    try {
      await db.setSetting(ONBOARDING_SNOOZE_KEY, snoozedUntil);
    } catch (error) {
      warn('onboarding_snooze_failed', error);
    }
  }

  // L'accueil est fini : drapeau, langue, brouillon et attente dans une seule écriture. L'encart ne revient plus, même dans cette séance.
  async function markDone(lang = null) {
    done = true;
    fresh = false;
    savedDraft = null;
    try {
      await db.setSettings({ ...(lang ? { lang } : {}), [ONBOARDING_KEY]: true, [ONBOARDING_PENDING_KEY]: false, [ONBOARDING_DRAFT_KEY]: null });
    } catch (error) {
      warn('onboarding_save_failed', error);
    }
  }

  function makeCategory(id, name) {
    return { family: name, id, fr: name, dr: name, ar: name, emoji: '⭐', color: '#F4B400', colorSoft: '#C9B273' };
  }

  // Le nom, l'image et la couleur du dossier (A18-14). Aucun ancien dossier n'est oublié (A18-32). Le dossier marche sans cette ligne :
  // il s'appelle alors « Grille importée ».
  async function saveGridEntry({ id, fr: name, emoji, color, colorSoft }) {
    try {
      await db.updateSetting('obfGrids', (saved) => [
        ...(Array.isArray(saved) ? saved.filter((entry) => entry && entry.id !== id) : []),
        { id, name, emoji, color, colorSoft },
      ]);
    } catch (error) {
      warn('onboarding_grids_save_failed', error);
    }
  }

  function uniqueName(base) {
    const names = new Set(allCategories.map((entry) => entry.fr));
    let name = base;
    for (let n = 2; names.has(name); n += 1) name = `${base} (${n})`;
    return name;
  }

  // Crée une grille neuve (catégorie « Mes premiers mots ») : rien n'est déplacé ni effacé.
  // Lot AL (A20-07) : les cartes d'abord. Si le téléphone les refuse, aucun dossier vide ne reste.
  async function createStarterGrid(selection, code) {
    const width = Number(state.cols) || 4;
    const now = Date.now();
    const catId = `obf-${now.toString(36)}`;
    const chosen = SUGGESTED_WORDS.filter((word) => selection.includes(word.id));
    const cards = chosen.map((word, index) => {
      const base = state.cards.find((card) => card.id === word.id) || {};
      // Lot AL (A20-05) : la ligne suivante quand la première est pleine. Avec 2 colonnes, le troisième mot cachait le deuxième.
      const place = { row: Math.floor(index / width) + 1, col: (index % width) + 1 };
      return {
        id: `onb-${now.toString(36)}-${index + 1}`,
        // Lot design B : la carte garde l'identité du mot choisi, même si son identifiant change.
        wordId: word.id,
        cat: catId,
        fr: base.fr || word.fr,
        sub: '',
        dr: base.dr || word.dr,
        ar: base.ar || word.ar,
        emoji: base.emoji || word.emoji,
        gram: base.gram || 'noun',
        visualKey: base.visualKey || null,
        sayFr: '',
        sayAr: '',
        photo: null,
        video: null,
        audios: {},
        order: index,
        gridRow: place.row,
        gridCol: place.col,
        positions: { [String(width)]: place },
        hidden: false,
      };
    }).filter((card) => card.fr);
    if (!cards.length) return null;
    await db.putCards(cards);
    const category = makeCategory(catId, uniqueName(onboardingStrings(code).gridName));
    registerExtraCategory(category);
    await saveGridEntry(category);
    state.cards = [...state.cards, ...cards];
    // Lot AL (A20-10) : des cartes ajoutées par l'adulte. Sans cette empreinte, le journal notait une fausse alerte à chaque ouverture.
    if (typeof app.saveLayoutFingerprint === 'function') await app.saveLayoutFingerprint(state.cards);
    return catId;
  }

  function open() {
    // Lot design B : si le parent a fermé l'application en route, ses choix reviennent. Lot AL (A20-04) : ils sont déjà lus par load(),
    // donc l'accueil s'ouvre tout de suite, même si la mémoire du téléphone ne répond plus.
    const resumed = Boolean(savedDraft);
    let chosenLang = savedDraft?.lang || (['fr', 'dr', 'ar'].includes(state.lang) ? state.lang : 'fr');
    let selection = savedDraft?.selection || [];
    let step = savedDraft?.step || 1;
    const mount = sansDoubleToucher(h('div', { class: 'onboarding-root', dir: htmlDirFor(chosenLang), 'aria-label': onboardingStrings(chosenLang).welcome })); // Lot 1 (T2) : l'étape suivante s'ouvre sous le doigt

    function saveDraft() {
      savedDraft = { lang: chosenLang, selection, step };
      db.setSetting(ONBOARDING_DRAFT_KEY, { ...savedDraft, at: Date.now() }).catch((error) => warn('onboarding_draft_save_failed', error));
    }

    // « Plus tard » : l'encart est mis en pause sept jours et l'écran se referme.
    let leaving = false;
    function leave() {
      if (leaving) return; // un double toucher ne revient pas deux écrans en arrière
      leaving = true;
      void snooze(); // la pause vaut tout de suite ; l'écriture ne retient pas le parent
      try {
        if (typeof app.nav?.back === 'function') app.nav.back();
      } catch (error) {
        warn('onboarding_leave_failed', error);
      }
    }

    let finishing = false;
    let failed = false; // la grille n'a pas pu être gardée : dit à l'étape 3
    let madeId = null; // dossier déjà créé : un nouvel essai ne le refait pas
    const languages = ['fr', 'dr', 'ar'].map((code) => LANGS.find((lang) => lang.code === code)).filter(Boolean);

    function languageStep(t) {
      return h('div', { class: 'onboarding-steps' },
        h('h2', { class: 'onboarding-title' }, t.langTitle),
        h('p', { class: 'onboarding-subtitle' }, t.langNote),
        h('div', { class: 'onboarding-langs' }, languages.map((lang) => {
          const active = lang.code === chosenLang;
          return h('button', {
            type: 'button', class: `btn ghost onboarding-lang${active ? ' active' : ''}`,
            'data-onb-lang': lang.code, dir: lang.rtl ? 'rtl' : 'ltr', 'aria-pressed': String(active),
            onclick: () => { chosenLang = lang.code; step = 2; saveDraft(); render(); },
          },
          h('span', { class: 'onboarding-lang-flag', 'aria-hidden': 'true' }, LANG_FLAGS[lang.code] || lang.flag),
          h('span', { class: 'onboarding-lang-main' }, h('b', {}, lang.name), h('small', {}, langSub(t, lang.code))),
          h('span', { class: 'onboarding-lang-mark', 'aria-hidden': 'true' }, appIcon(active ? 'check' : 'chevron', 18)));
        })),
        h('div', { class: 'pro-banner pro-banner--info', style: 'margin-top:18px' }, appIcon('info', 16), t.langInfo));
    }

    function goNext() {
      if (selection.length >= 1) { step = 3; saveDraft(); render(); }
    }

    // Un seul endroit pour cocher/décocher un mot : les tuiles restent simples à lire.
    function toggleWord(id) {
      if (selection.includes(id)) selection = selection.filter((item) => item !== id);
      else if (selection.length < 3) selection = [...selection, id];
      saveDraft();
      render();
    }

    function wordsStep(t) {
      const count = h('p', { class: 'onboarding-count', role: 'status' }, appIcon('check', 12), fill(t.count, { n: selection.length, p: selection.length > 1 ? 's' : '' }));
      const tiles = h('div', { class: 'onboarding-words' }, SUGGESTED_WORDS.map((word) => {
        const on = selection.includes(word.id);
        return h('button', {
          type: 'button', class: `onboarding-word${on ? ' on' : ''}`, 'aria-pressed': String(on),
          'data-onb-word': word.id,
          onclick: () => toggleWord(word.id),
        },
        h('span', { class: 'onboarding-word-emoji', 'aria-hidden': 'true' }, word.emoji),
        h('span', { class: 'onboarding-word-label' }, wordLabel(word, chosenLang)),
        h('span', { class: 'onboarding-word-sub', dir: 'rtl', lang: 'ar' }, word.ar));
      }));
      const next = h('button', {
        type: 'button', class: 'btn primary onboarding-next', id: 'onb-next',
        disabled: selection.length ? null : true,
        onclick: () => goNext(),
      }, t.next);
      return h('div', { class: 'onboarding-block' },
        h('h2', { class: 'onboarding-title' }, t.wordsTitle),
        tiles,
        h('div', { class: 'pro-rowline', style: 'margin-top:12px; flex-wrap:wrap; gap:8px' },
          count, h('span', { class: 'onboarding-after' }, t.wordsAfter)),
        h('div', { class: 'onboarding-nav' }, next),
        h('p', { class: 'onboarding-hint note' }, t.hint));
    }

    function readyStep(t) {
      const chosen = SUGGESTED_WORDS.filter((word) => selection.includes(word.id));
      const title = fill(t.readyTitle, { n: midName(chosenLang) }); // Lot AL (A20-09) : « de mon enfant », ou « ولدي » en darija
      const finish = h('button', {
        type: 'button', class: 'btn primary onboarding-finish', id: 'onb-finish',
        onclick: () => { finish.disabled = true; void complete(); },
      }, t.show);
      return h('div', { class: 'onboarding-block' },
        h('h2', { class: 'onboarding-title' }, title),
        h('p', { class: 'onboarding-subtitle' }, t.ready),
        questionGenre(chosenLang), // Lot AL (A19-14) : fille ou garçon, une seule fois
        h('div', { class: 'pro-card pro-card--soft', style: 'margin-top:14px' },
          h('ul', { class: 'onboarding-chosen' }, chosen.map((word) => h('li', {},
            h('span', { class: 'onboarding-chosen-emoji', 'aria-hidden': 'true' }, word.emoji),
            wordLabel(word, chosenLang),
            h('span', { class: 'onboarding-chosen-sub', dir: 'rtl', lang: 'ar' }, word.ar))))),
        failed ? h('p', { class: 'onboarding-failed note', role: 'alert' }, t.saveFailed) : null,
        finish,
        h('div', { class: 'pro-banner pro-banner--ok onboarding-privacy', style: 'margin-top:10px' },
          appIcon('shield', 16), t.stayNote));
    }

    function stepAction(t) {
      if (step === 1) {
        return h('button', { type: 'button', class: 'btn ghost onboarding-skip', onclick: () => leave() }, t.later);
      }
      if (step === 2) {
        return h('button', { type: 'button', class: 'btn ghost onboarding-skip', id: 'onb-back', onclick: () => { step = 1; saveDraft(); render(); } }, t.back);
      }
      return h('span', { class: 'pro-chip pro-chip--done' }, appIcon('check', 12), t.readyChip);
    }

    function render() {
      const t = onboardingStrings(chosenLang);
      const body = step === 1 ? languageStep(t) : step === 2 ? wordsStep(t) : readyStep(t);
      const labels = { 1: t.oneOfThree, 2: t.twoOfThree, 3: t.threeOfThree };
      mount.setAttribute('dir', htmlDirFor(chosenLang));
      mount.replaceChildren(h('div', { class: 'screen onboarding', 'data-step': String(step), dir: htmlDirFor(chosenLang) },
        h('div', { class: 'onboarding-steprow' },
          h('span', { class: 'onboarding-stepcount' }, labels[step]),
          stepAction(t)),
        h('div', { class: 'onboarding-progress', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': '3', 'aria-valuenow': String(step), 'aria-label': `${step} / 3` },
          h('i', { style: `width:${Math.round((step / 3) * 100)}%` })),
        resumed && step > 1 ? h('p', { class: 'onboarding-resume note' }, t.resume) : null,
        body));
    }

    // Lot AL (A20-06, A20-07) : une seule fois, et « terminé » seulement quand la grille est vraiment gardée. Un refus du téléphone
    // se voit à l'écran, les choix restent, et un nouvel essai ne crée pas un deuxième dossier.
    async function complete() {
      if (finishing) return;
      finishing = true;
      failed = false;
      try {
        if (isFallbackMode()) throw new Error('mode secours');
        if (!madeId) madeId = await createStarterGrid(selection, chosenLang);
      } catch (error) {
        warn('onboarding_grid_save_failed', error);
        failed = true;
        finishing = false;
        render();
        return;
      }
      await markDone(chosenLang);
      try {
        if (madeId) state.cat = madeId;
        if (typeof app.setLang === 'function') await app.setLang(chosenLang);
        if (typeof app.openSpace === 'function') app.openSpace('talk');
        else if (typeof app.renderAll === 'function') app.renderAll();
      } catch (error) {
        warn('onboarding_finish_failed', error);
        render();
      }
      finishing = false;
    }

    render();
    app.nav.openScreen(() => mount, app.homeScreen);
  }

  return { load, callout, open, markDone, isFresh: () => fresh && !done };
}
