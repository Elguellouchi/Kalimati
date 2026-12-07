// Fichier : modules/onboarding.js
// Rôle : accueil guidé « en 3 minutes » au premier lancement — sans compte, sans donnée envoyée.
//        3 étapes : (1) langue FR/darija/arabe, (2) 1 à 3 mots de départ parmi 6, (3) grille prête.
// Version : v10.64 (Lot 14) — textes FR / darija / arabe, repli français pour les autres langues.
// Dépendances : db.js, util.js, error-log.js, lexique-rules.js, languages.js.
// API exportée : ONBOARDING_KEY, SUGGESTED_WORDS, onboardingStrings, createOnboarding.
// État partagé : lit state.lang, state.cols, state.cards ; écrit state.lang, state.cat via app.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/e2e/premier-reglage.spec.mjs.
import * as db from '../db.js';
import { h } from './util.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { registerExtraCategory } from './lexique-rules.js';
import { LANGS, htmlDirFor } from './languages.js';
import { ONBOARDING_DRAFT_KEY, sanitizeOnboardingDraft } from './onboarding-draft.js';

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
  { id: 'c-besoins-toilettes', fr: 'Toilettes', dr: 'Bit lma', ar: 'بيت الما', emoji: '🚽', cat: 'besoins' },
  { id: 'c-actions-jouer', fr: 'Jouer', dr: 'Nl3eb', ar: 'نلعب', emoji: '🧸', cat: 'actions' },
  { id: 'c-base-fini', fr: 'Fini', dr: 'Safi', ar: 'صافي', emoji: '✋', cat: 'base' },
];

const STRINGS = {
  fr: {
    welcome: 'Bienvenue dans Kalimati',
    tagline: 'Votre enfant peut dire son premier mot ce soir.',
    privacy: 'Aucun compte. Aucune donnée ne quitte ce téléphone.',
    start: 'Commencer maintenant',
    step1: '1 sur 3 · Choisissez la langue',
    step2: '2 sur 3 · Choisissez 1 à 3 mots pour commencer',
    step3: '3 sur 3 · Votre grille est prête',
    hint: 'Choisissez au moins un mot, et trois au maximum.',
    next: 'Suivant',
    back: 'Retour',
    show: 'Afficher ma grille',
    later: 'Plus tard',
    gridName: 'Mes premiers mots',
    ready: 'Touchez une image pour entendre le mot. Vous pourrez ajouter des photos en mode parent.',
    chosen: 'Mots choisis :',
    count: '%n% mot(s) sur 3',
    preview: 'Voici à quoi ressemblera sa grille.',
    restore: 'J’ai déjà une sauvegarde',
    resume: 'Reprise : vos choix sont gardés.',
  },
  dr: {
    welcome: 'مرحبا ف كاليماتي',
    tagline: 'ولدك يقدر يقول أول كلمة ديالو هاد الليلة.',
    privacy: 'بلا حساب. حتى شي معلومة ما كتخرج من هاد التليفون.',
    start: 'بدا دابا',
    step1: '1 من 3 · اختار اللغة',
    step2: '2 من 3 · اختار من 1 حتى 3 كلمات',
    step3: '3 من 3 · الشبكة ديالك واجدة',
    hint: 'اختار كلمة وحدة على الأقل، وثلاثة فالأقصى.',
    next: 'التالي',
    back: 'رجوع',
    show: 'وريني الشبكة',
    later: 'من بعد',
    gridName: 'كلماتي اللولة',
    ready: 'دوس على تصويرة باش تسمع الكلمة. تقدر تزيد تصاور فمود الوالدين.',
    chosen: 'الكلمات المختارة:',
    count: '%n% كلمة من 3',
    preview: 'هاكا غادي تكون الشبكة ديالو.',
    restore: 'عندي سوفجارد من قبل',
    resume: 'كنكملو من فين وقفتي: الاختيارات محفوظة.',
  },
  ar: {
    welcome: 'مرحبًا في كاليماتي',
    tagline: 'يمكن لطفلك أن يقول كلمته الأولى هذه الليلة.',
    privacy: 'دون حساب. لا تخرج أي معلومة من هذا الهاتف.',
    start: 'ابدأ الآن',
    step1: '١ من ٣ · اختر اللغة',
    step2: '٢ من ٣ · اختر من ١ إلى ٣ كلمات',
    step3: '٣ من ٣ · شبكتك جاهزة',
    hint: 'اختر كلمة واحدة على الأقل، وثلاثًا كحد أقصى.',
    next: 'التالي',
    back: 'رجوع',
    show: 'أظهر شبكتي',
    later: 'لاحقًا',
    gridName: 'كلماتي الأولى',
    ready: 'المس صورة لتسمع الكلمة. يمكنك إضافة صور في وضع الوالدين.',
    chosen: 'الكلمات المختارة:',
    count: '%n% من 3 كلمات',
    preview: 'هكذا ستبدو شبكته.',
    restore: 'لديّ نسخة احتياطية',
    resume: 'متابعة من حيث توقفت: اختياراتك محفوظة.',
  },
};

export function onboardingStrings(code) {
  return STRINGS[code] || STRINGS.fr;
}

function wordLabel(word, code) {
  if (code === 'dr' || code === 'ar') return word.ar || word.fr;
  return word.fr;
}

function fill(template, values) {
  return String(template).replace(/%(\w+)%/g, (all, key) => (values[key] !== undefined ? String(values[key]) : all));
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

  // Lot design B : l'encart reste au-dessus du flux enfant (pas dans les tuiles), avec un aperçu
  // du résultat, une seule action principale, la reprise d'une sauvegarde et « Plus tard ».
  function callout() {
    if (!loaded || !fresh || done || Date.now() < snoozedUntil) return null;
    const t = onboardingStrings(state.lang);
    const previewWords = SUGGESTED_WORDS.slice(-3);
    const section = h('section', { class: 'onboarding-callout onboarding-callout--first-run', 'aria-label': t.welcome },
      h('p', { class: 'onboarding-kicker' }, `🌿 ${t.welcome}`),
      h('p', { class: 'onboarding-tagline' }, t.tagline),
      h('p', { class: 'onboarding-privacy' }, t.privacy),
      h('div', { class: 'onboarding-preview', 'aria-hidden': 'true' },
        previewWords.map((word) => h('span', { class: 'onboarding-preview-card' },
          h('span', { class: 'onboarding-preview-emoji' }, word.emoji),
          h('small', {}, wordLabel(word, state.lang))))),
      h('p', { class: 'onboarding-preview-note note' }, t.preview),
      h('div', { class: 'onboarding-actions' },
        h('button', {
          type: 'button', class: 'btn primary onboarding-start',
          onclick: () => { void open(); },
        }, t.start),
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

    const languages = ['fr', 'dr', 'ar'].map((code) => LANGS.find((lang) => lang.code === code)).filter(Boolean);

    function languageStep(t) {
      return h('div', { class: 'onboarding-steps' },
        h('h3', { class: 'onboarding-step-title' }, t.step1),
        h('div', { class: 'onboarding-langs' }, languages.map((lang) => h('button', {
          type: 'button', class: `btn ghost onboarding-lang${lang.code === chosenLang ? ' active' : ''}`,
          'data-onb-lang': lang.code, dir: lang.rtl ? 'rtl' : 'ltr',
          onclick: () => { chosenLang = lang.code; step = 2; saveDraft(); render(); },
        }, `${lang.flag} ${lang.name}`))));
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
      const count = h('p', { class: 'onboarding-count note', role: 'status' }, fill(t.count, { n: selection.length }));
      const tiles = h('div', { class: 'onboarding-words' }, SUGGESTED_WORDS.map((word) => h('button', {
        type: 'button', class: `onboarding-word${selection.includes(word.id) ? ' on' : ''}`, 'aria-pressed': String(selection.includes(word.id)),
        'data-onb-word': word.id,
        onclick: () => toggleWord(word.id),
      }, h('span', { class: 'onboarding-word-emoji', 'aria-hidden': 'true' }, word.emoji),
      h('span', { class: 'onboarding-word-label' }, wordLabel(word, chosenLang)))));
      const back = h('button', { type: 'button', class: 'btn ghost', 'id': 'onb-back', onclick: () => { step = 1; saveDraft(); render(); } }, t.back);
      const next = h('button', {
        type: 'button', class: 'btn primary', id: 'onb-next',
        onclick: () => goNext(),
      }, t.next);
      return h('div', { class: 'onboarding-block' },
        h('h3', { class: 'onboarding-step-title' }, t.step2),
        tiles,
        count,
        h('p', { class: 'onboarding-hint note' }, t.hint),
        h('div', { class: 'row wrap' }, back, next));
    }

    function readyStep(t) {
      const chosen = SUGGESTED_WORDS.filter((word) => selection.includes(word.id));
      const finish = h('button', {
        type: 'button', class: 'btn primary', id: 'onb-finish',
        onclick: () => { void complete(); },
      }, t.show);
      return h('div', { class: 'onboarding-block' },
        h('h3', { class: 'onboarding-step-title' }, t.step3),
        h('p', { class: 'onboarding-chosen-label' }, t.chosen),
        h('ul', { class: 'onboarding-chosen' }, chosen.map((word) => h('li', {}, `${word.emoji} ${wordLabel(word, chosenLang)}`))),
        h('p', { class: 'onboarding-ready note' }, t.ready),
        h('p', { class: 'onboarding-privacy note' }, t.privacy),
        h('div', { class: 'row wrap' },
          h('button', { type: 'button', class: 'btn ghost', id: 'onb-back', onclick: () => { step = 2; saveDraft(); render(); } }, t.back),
          finish));
    }

    function render() {
      const t = onboardingStrings(chosenLang);
      const body = step === 1 ? languageStep(t) : step === 2 ? wordsStep(t) : readyStep(t);
      mount.setAttribute('dir', htmlDirFor(chosenLang));
      mount.replaceChildren(h('div', { class: 'screen onboarding', 'data-step': String(step), dir: htmlDirFor(chosenLang) },
        h('div', { class: 'onboarding-progress', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': '3', 'aria-valuenow': String(step), 'aria-label': `${step} / 3` },
          h('i', { style: `width:${Math.round((step / 3) * 100)}%` })),
        h('h2', { class: 'onboarding-welcome' }, t.welcome),
        h('p', { class: 'onboarding-tagline' }, t.tagline),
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
