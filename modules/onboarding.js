// Fichier : modules/onboarding.js
// Rôle : accueil guidé « en 3 minutes » au premier lancement — sans compte, sans donnée envoyée.
//        3 étapes : (1) langue FR/darija/arabe, (2) 1 à 3 mots de départ parmi 6, (3) grille prête.
// Version : v10.79 (Lot I) — mise en page « Papier & Jardin » des images P20-1 à P20-4.
// Dépendances : db.js, util.js, error-log.js, lexique-rules.js, languages.js, ui-icons.js, aba.js.
// API exportée : ONBOARDING_KEY, SUGGESTED_WORDS, onboardingStrings, createOnboarding.
// État partagé : lit state.lang, state.cols, state.cards ; écrit state.lang, state.cat via app.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/e2e/premier-reglage.spec.mjs, tools/test-design-b.mjs, tools/test-i18n-rtl.mjs.
import * as db from '../db.js';
import { h } from './util.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { registerExtraCategory } from './lexique-rules.js';
import { LANGS, htmlDirFor } from './languages.js';
import { ONBOARDING_DRAFT_KEY, sanitizeOnboardingDraft } from './onboarding-draft.js';
import { appIcon } from './ui-icons.js';
import { firstName } from './aba.js';
import { questionGenre } from './genre-enfant.js';

export const ONBOARDING_KEY = 'onboardingDone';
// Lot design B : « Plus tard » met l'encart en pause sans le supprimer pour toujours.
// Il revient au bout de 7 jours, et les trois étapes reprennent où le parent s'est arrêté.
export const ONBOARDING_SNOOZE_KEY = 'onboardingLaterAt';
const SNOOZE_DAYS = 7;

// Les 6 mots proposés au départ. Ils reprennent des cartes qui existent déjà : le parent pourra
// les modifier ensuite avec 📷 en mode parent. Aucune photo, aucune voix n'est copiée ici.
export const SUGGESTED_WORDS = [
  { id: 'c-personnes-maman', fr: 'Maman', dr: 'Mama', ar: 'ماما', emoji: '👩', cat: 'personnes' },
  { id: 'c-actions-manger', fr: 'Manger', dr: 'Nakoul', ar: 'ناكل', emoji: '🍽️', cat: 'actions' },
  { id: 'c-actions-boire', fr: 'Boire', dr: 'Nchreb', ar: 'نشرب', emoji: '🥤', cat: 'actions' },
  { id: 'c-besoins-toilettes', fr: 'Toilettes', dr: 'Twalit', ar: 'طواليط', emoji: '🚽', cat: 'besoins' },
  { id: 'c-actions-jouer', fr: 'Jouer', dr: 'Nl3eb', ar: 'نلعب', emoji: '🧸', cat: 'actions' },
  { id: 'c-base-fini', fr: 'Fini', dr: 'Safi', ar: 'صافي', emoji: '✋', cat: 'base' },
];

// Les trois mots montrés en aperçu (image P20-1) : manger, toilettes, fini.
const PREVIEW_IDS = ['c-actions-manger', 'c-besoins-toilettes', 'c-base-fini'];
// Drapeaux des trois langues de départ (décor seulement : aucune donnée n'en dépend).
const LANG_FLAGS = { fr: '🇫🇷', dr: '🇲🇦', ar: '🌙' };

const STRINGS = {
  fr: {
    welcome: 'Bienvenue dans Kalimati',
    noAccount: 'aucun compte',
    tagline: 'Votre enfant peut dire son premier mot ce soir. Trois minutes, sans compte, tout reste dans ce téléphone.',
    emphasis: 'ce soir',
    privacy: 'Les photos et la voix de votre enfant restent dans ce téléphone. Sans compte.',
    start: 'Commencer maintenant',
    step1: '1 sur 3 · Choisissez la langue',
    step2: '2 sur 3 · Choisissez 1 à 3 mots pour commencer',
    step3: '3 sur 3 · Votre grille est prête',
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
    backupNote: 'Pensez à sauvegarder dans 2 semaines.',
    stayNote: 'Tout reste dans ce téléphone. Pensez à sauvegarder dans 2 semaines.',
    chosen: 'Mots choisis :',
    count: '%n% mot%p% sur 3',
    preview: 'Voici à quoi ressemblera sa grille.',
    restore: 'J’ai déjà une sauvegarde',
    resume: 'Reprise : vos choix sont gardés.',
  },
  dr: {
    welcome: 'مرحبا ف كاليماتي',
    noAccount: 'بلا حساب',
    tagline: 'ولدك يقدر يقول أول كلمة ديالو هاد الليلة. تلاتة د الدقايق، بلا حساب، كلشي كيبقى ف هاد التليفون.',
    emphasis: 'هاد الليلة',
    privacy: 'التصاور والصوت ديال ولدك كيبقاو فهاد التليفون. بلا حساب.',
    start: 'بدا دابا',
    step1: '1 من 3 · اختار اللغة',
    step2: '2 من 3 · اختار من 1 حتى 3 كلمات',
    step3: '3 من 3 · الشبكة ديالك واجدة',
    oneOfThree: '1 من 3',
    twoOfThree: '2 من 3',
    threeOfThree: '3 من 3',
    readyChip: 'واجد',
    langTitle: 'أشمن لغة كتهضرو بها ف الدار؟',
    langNote: 'تقدر تبدلها من بعد.',
    langSubFr: 'الشبكة بالفرنسية',
    langSubDr: 'بالعربية · خط عربي',
    langSubAr: 'العربية الفصحى',
    langInfo: 'الفرنسية والداريجة يقدرو يكونو بجوج ف كل كارت.',
    wordsTitle: 'اختار من 1 حتى 3 كلمات باش تبدا',
    wordsAfter: 'تقدر تزيد كلمات من بعد.',
    hint: 'اختار كلمة وحدة على الأقل، وثلاثة فالأقصى.',
    next: 'التالي',
    back: 'رجوع',
    show: 'وريني الشبكة',
    later: 'من بعد',
    gridName: 'كلماتي اللولة',
    readyTitle: 'الشبكة ديال %n% واجدة',
    ready: 'دوس على تصويرة باش تسمع الكلمة. التصاور غادي تجيو من بعد.',
    backupNote: 'ما تنساش دير سوفجارد من بعد أسبوعين.',
    stayNote: 'كلشي كيبقى ف هاد التليفون. ما تنساش دير سوفجارد من بعد أسبوعين.',
    chosen: 'الكلمات المختارة:',
    count: '%n% كلمة من 3',
    preview: 'هاكا غادي تكون الشبكة ديالو.',
    restore: 'عندي سوفجارد من قبل',
    resume: 'كنكملو من فين وقفتي: الاختيارات محفوظة.',
  },
  ar: {
    welcome: 'مرحبًا في كاليماتي',
    noAccount: 'دون حساب',
    tagline: 'يمكن لطفلك أن يقول كلمته الأولى هذه الليلة. ثلاث دقائق، دون حساب، وكل شيء يبقى في هذا الهاتف.',
    emphasis: 'هذه الليلة',
    privacy: 'تبقى صور طفلك وصوته في هذا الهاتف. بدون حساب.',
    start: 'ابدأ الآن',
    step1: '١ من ٣ · اختر اللغة',
    step2: '٢ من ٣ · اختر من ١ إلى ٣ كلمات',
    step3: '٣ من ٣ · شبكتك جاهزة',
    oneOfThree: '١ من ٣',
    twoOfThree: '٢ من ٣',
    threeOfThree: '٣ من ٣',
    readyChip: 'جاهز',
    langTitle: 'أي لغة تتحدثون بها في المنزل؟',
    langNote: 'يمكنك التغيير لاحقًا.',
    langSubFr: 'الشبكة بالفرنسية',
    langSubDr: 'بالعربية · كتابة عربية',
    langSubAr: 'العربية الفصحى',
    langInfo: 'يمكن أن تتعايش الفرنسية والدارجة على كل بطاقة.',
    wordsTitle: 'اختر من ١ إلى ٣ كلمات للبدء',
    wordsAfter: 'يمكنك إضافة كلمات لاحقًا.',
    hint: 'اختر كلمة واحدة على الأقل، وثلاثًا كحد أقصى.',
    next: 'التالي',
    back: 'رجوع',
    show: 'أظهر شبكتي',
    later: 'لاحقًا',
    gridName: 'كلماتي الأولى',
    readyTitle: 'شبكة %n% جاهزة',
    ready: 'المس صورة لتسمع الكلمة. الصور ستأتي لاحقًا.',
    backupNote: 'تذكّر النسخ الاحتياطي بعد أسبوعين.',
    stayNote: 'كل شيء يبقى في هذا الهاتف. تذكّر النسخ الاحتياطي بعد أسبوعين.',
    chosen: 'الكلمات المختارة:',
    count: '%n% من 3 كلمات',
    preview: 'هكذا ستبدو شبكته.',
    restore: 'لديّ نسخة احتياطية',
    resume: 'متابعة من حيث توقفت: اختياراتك محفوظة.',
  },
};

export function onboardingStrings(code) {
  // Tout texte absent dans une langue retombe sur le français : jamais de trou à l'écran.
  return { ...STRINGS.fr, ...(STRINGS[code] || {}) };
}

function wordLabel(word, code) {
  if (code === 'dr' || code === 'ar') return word.ar || word.fr;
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

  // Lu une seule fois au démarrage, AVANT que les cartes de départ soient semées : « aucune grille ».
  async function load() {
    try {
      const [doneValue, seeded, migrated, laterValue] = await db.getSettings([ONBOARDING_KEY, 'seeded', 'v3migrated', ONBOARDING_SNOOZE_KEY]);
      done = doneValue === true;
      fresh = !done && !seeded && !migrated;
      snoozedUntil = Number(laterValue) || 0;
    } catch {
      done = true;
      fresh = false;
    }
    loaded = true;
  }

  // Lot I (P20-1) : l'encart reste au-dessus du flux enfant, avec la promesse, la preuve de
  // confidentialité, l'aperçu du résultat, une seule action principale et la reprise d'une sauvegarde.
  function callout() {
    if (!loaded || !fresh || done || Date.now() < snoozedUntil) return null;
    const t = onboardingStrings(state.lang);
    const preview = PREVIEW_IDS.map((id) => SUGGESTED_WORDS.find((word) => word.id === id)).filter(Boolean);
    const previewWords = preview.length ? preview : SUGGESTED_WORDS.slice(-3);
    const section = h('section', { class: 'onboarding-callout onboarding-callout--first-run', 'aria-label': t.welcome },
      h('span', { class: 'pro-chip pro-chip--done onboarding-kicker' }, appIcon('shield', 13), t.noAccount),
      welcomeNode(t.welcome),
      taglineNode(t),
      // Lot L (L6-e) : une seule action principale, large et visible sans défiler.
      h('div', { class: 'onboarding-main-action' },
        h('button', {
          type: 'button', class: 'btn primary onboarding-start',
          onclick: () => { void open(); },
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
              h('small', {}, wordLabel(word, state.lang)))))),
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
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `onboarding_snooze_failed:${error?.name || 'error'}`, { module: 'onboarding.js', sev: 'warn' });
    }
  }

  async function markDone() {
    done = true;
    fresh = false;
    try {
      await db.setSetting(ONBOARDING_KEY, true);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `onboarding_save_failed:${error?.name || 'error'}`, { module: 'onboarding.js', sev: 'warn' });
    }
  }

  function makeCategory(id, name) {
    return { family: name, id, fr: name, dr: name, ar: name, emoji: '⭐', color: '#F4B400', colorSoft: '#C9B273' };
  }

  async function saveGridEntry(id, name) {
    try {
      const saved = await db.getSetting('obfGrids');
      const list = Array.isArray(saved) ? saved.filter((entry) => entry && entry.id !== id && /^obf-[a-z0-9]+$/.test(String(entry.id))) : [];
      await db.setSetting('obfGrids', [...list, { id, name }].slice(-20));
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `onboarding_grids_save_failed:${error?.name || 'error'}`, { module: 'onboarding.js', sev: 'warn' });
    }
  }

  // Crée une grille neuve (catégorie « Mes premiers mots ») : rien n'est déplacé ni effacé.
  async function createStarterGrid(selection, code) {
    const width = Number(state.cols) || 4;
    const now = Date.now();
    const catId = `obf-${now.toString(36)}`;
    const name = onboardingStrings(code).gridName;
    const chosen = SUGGESTED_WORDS.filter((word) => selection.includes(word.id));
    const cards = chosen.map((word, index) => {
      const base = state.cards.find((card) => card.id === word.id) || {};
      const col = Math.min(index + 1, width);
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
        gridRow: 1,
        gridCol: col,
        positions: { [String(width)]: { row: 1, col } },
        hidden: false,
      };
    }).filter((card) => card.fr);
    if (!cards.length) return null;
    registerExtraCategory(makeCategory(catId, name));
    await saveGridEntry(catId, name);
    await db.putCards(cards);
    state.cards = [...state.cards, ...cards];
    return catId;
  }

  async function open() {
    let chosenLang = (['fr', 'dr', 'ar'].includes(state.lang) ? state.lang : 'fr');
    let selection = [];
    let step = 1;
    let resumed = false;
    // Lot design B : si le parent a fermé l'application en route, ses choix reviennent.
    try {
      const draft = sanitizeOnboardingDraft(
        await db.getSetting(ONBOARDING_DRAFT_KEY),
        SUGGESTED_WORDS.map((word) => word.id),
      );
      if (draft) {
        chosenLang = draft.lang;
        selection = draft.selection;
        step = draft.step;
        resumed = true;
      }
    } catch (error) {
      // Sans brouillon lisible, on repart de l'étape 1 ; l'incident reste dans le journal local.
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `onboarding_draft_read_failed:${error?.name || 'error'}`, { module: 'onboarding.js', sev: 'warn' });
    }
    const mount = h('div', { class: 'onboarding-root', dir: htmlDirFor(chosenLang), 'aria-label': onboardingStrings(chosenLang).welcome });

    function saveDraft() {
      db.setSetting(ONBOARDING_DRAFT_KEY, { lang: chosenLang, selection, step, at: Date.now() }).catch(() => {});
    }

    // « Plus tard » : l'encart est mis en pause sept jours et l'écran se referme.
    async function leave() {
      await snooze();
      try {
        if (typeof app.nav?.back === 'function') app.nav.back();
      } catch (error) {
        logDiagnostic(LOG_TYPES.JS_RUNTIME, `onboarding_leave_failed:${error?.name || 'error'}`, { module: 'onboarding.js', sev: 'warn' });
      }
    }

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
      const title = fill(t.readyTitle, { n: firstName(state.lang) });
      const finish = h('button', {
        type: 'button', class: 'btn primary onboarding-finish', id: 'onb-finish',
        onclick: () => { void complete(); },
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
        finish,
        h('div', { class: 'pro-banner pro-banner--ok onboarding-privacy', style: 'margin-top:10px' },
          appIcon('shield', 16), t.stayNote));
    }

    function stepAction(t) {
      if (step === 1) {
        return h('button', { type: 'button', class: 'btn ghost onboarding-skip', onclick: () => { void leave(); } }, t.later);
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

    async function complete() {
      try {
        await markDone();
        db.setSetting(ONBOARDING_DRAFT_KEY, null).catch(() => {});
        const catId = await createStarterGrid(selection, chosenLang);
        if (typeof app.setLang === 'function') await app.setLang(chosenLang);
        if (catId) state.cat = catId;
        if (typeof app.openSpace === 'function') app.openSpace('talk');
        else if (typeof app.renderAll === 'function') app.renderAll();
      } catch (error) {
        logDiagnostic(LOG_TYPES.JS_RUNTIME, `onboarding_finish_failed:${error?.name || 'error'}`, { module: 'onboarding.js', sev: 'warn' });
      }
    }

    render();
    app.nav.openScreen(() => mount, app.homeScreen);
  }

  return { load, callout, open, isFresh: () => fresh && !done };
}
