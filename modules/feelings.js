// feelings.js — écran « Je me sens » : cinq grands ronds, intensité, stratégies de calme.
// Lot L (L4.1, L4.2) : premier écran de l'espace Émotions. Sentir n'est pas un exercice :
// aucun score, aucun essai noté. Seul le journal des mots garde l'émotion touchée (sans donnée personnelle).
// Dépendances : util.js, visuals.js, speech.js, morphology.js, utterance-log.js,
// coping-choices.js, section-i18n-emotions.js, ecran-arabe.js, lot-l-i18n.js, accord-enfant.js, error-log.js.
// API exportée : feelingsChoices.
import { h } from './util.js';
import { renderVisual } from './visuals.js';
import { speak } from '../speech.js';
import { getChildGender } from './morphology.js';
import { recordUtterance, flushUtteranceLogs } from './utterance-log.js';
import { COPING_CHOICES } from './coping-choices.js';
import { phraseEmotion, moyenDeCalme, traduitIci } from './section-i18n-emotions.js';
import { arabicText } from './ecran-arabe.js';
import { lotLText, LOT_L_TEXT } from './lot-l-i18n.js';
import { accordRond } from './accord-enfant.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

// Les cinq émotions de la maquette L4.1, chacune avec sa couleur douce (jamais de rouge).
const FEELINGS = [
  { id: 'content', key: 'joy', zone: 'green' },
  { id: 'triste', key: 'sad', zone: 'blue' },
  { id: 'colere', key: 'angry', zone: 'red' },
  { id: 'peur', key: 'scared', zone: 'yellow' },
  { id: 'fatigue', key: 'tired', zone: 'blue' },
];

// Phrases dites, accordées fille / garçon comme le reste de l'application.
// fr : le sous-titre darija s'affiche sous le mot ; dr : la phrase enregistrée. Arabe et 8 autres langues : section-i18n-emotions.js.
const SAY = {
  content: { fr: ['Je suis content', 'Je suis contente'], dr: ['أنا فرحان', 'أنا فرحانة'] },
  triste: { fr: ['Je suis triste', 'Je suis triste'], dr: ['أنا حزين', 'أنا حزينة'] },
  // 11.07 (réponse 9) : « en colère » se dit مقلق, comme la carte.
  colere: { fr: ['Je suis en colère', 'Je suis en colère'], dr: ['أنا مقلق', 'أنا مقلقة'] },
  peur: { fr: ['J’ai peur', 'J’ai peur'], dr: ['خايف', 'خايفة'] },
  fatigue: { fr: ['Je suis fatigué', 'Je suis fatiguée'], dr: ['أنا عيان', 'أنا عيانة'] },
};

// Intensités : petits mots qui s'insèrent dans la phrase. « beaucoup » dit « très » (test L4-d).
const INTENSITIES = ['peu', 'moyen', 'beaucoup'];
const ADVERB = { peu: 'un peu', moyen: 'assez', beaucoup: 'très' };
const INTENSITY_KEY = { peu: 'little', moyen: 'medium', beaucoup: 'much' };

const isArabic = (lang) => lang === 'dr' || lang === 'ar';
// Lot AL (A15-58, A15-59) : la voix suit la langue du texte. Une phrase restée en français (amazigh) garde la voix française.
const voiceLang = (lang) => (isArabic(lang) ? 'ar' : (traduitIci(lang) ? lang : 'fr'));

function feelingPhrase(id, intensity, lang) {
  const traduite = phraseEmotion(id, intensity, lang);
  if (traduite) return traduite;
  const boy = getChildGender() === 'boy';
  const base = SAY[id][lang === 'dr' ? 'dr' : 'fr'][boy ? 0 : 1];
  if (!intensity) return base;
  if (lang === 'dr') {
    // Darija : « أنا شوية حزينة » (un peu), « أنا حزينة » (moyen), « أنا حزينة بزاف » (beaucoup).
    // Lot AL (A15-61) : « خايفة » n'a pas de « أنا » : le mot vient après, comme « سخون شوية ».
    if (intensity === 'peu') return base.startsWith('أنا ') ? base.replace(/^أنا /, 'أنا شوية ') : `${base} شوية`;
    if (intensity === 'beaucoup') return `${base} بزاف`;
    return base;
  }
  const adv = ADVERB[intensity];
  if (id === 'peur') return `J’ai ${adv} peur`;
  return `Je suis ${adv} ${base.replace(/^Je suis /, '')}`;
}

// Le moyen de se calmer, dans la langue de l'enfant : phrase enregistrée en darija, arabe simple en arabe.
function copingText(choice, lang) {
  if (lang === 'dr') return choice[3];
  if (lang !== 'ar') return moyenDeCalme(choice[1], lang);
  const arabe = arabicText(choice[1], 'ar');
  return /[A-Za-zÀ-ÿ]/.test(arabe) ? choice[3] : arabe;
}

function copingForZone(zone) {
  return COPING_CHOICES.filter((choice) => (choice[5] || []).includes(zone)).slice(0, 4);
}

// L'émotion alimente le journal des mots, sans texte libre ni média. Le parent qui montre
// l'écran ne remplit pas le journal de l'enfant : seule la source « enfant » est notée.
function noteFeeling(id, lang, parent) {
  if (parent) return;
  try {
    recordUtterance({ cards: [{ id: `emotion-${id}` }], source: 'enfant', mode: 'carte', lang, page: 'base:emotions' });
    flushUtteranceLogs().catch(() => {});
  } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_journal_emotion_indisponible', { module: 'modules/feelings.js', sev: 'warn' });
  }
}

export function feelingsChoices(lang = 'fr', { parent = false } = {}) {
  const said = h('p', { class: 'feel-said', 'aria-live': 'polite' }, lotLText('feelSub', lang));
  const extras = h('div', { class: 'feel-extra' });
  const circles = [];

  const clear = () => circles.forEach((circle) => {
    circle.classList.remove('on');
    circle.setAttribute('aria-pressed', 'false');
  });

  const drawExtras = (feeling) => {
    const row = h('div', { class: 'feel-intensity-row', role: 'group', 'aria-label': lotLText('feelTitle', lang) },
      INTENSITIES.map((key) => {
        const button = h('button', {
          type: 'button',
          class: `feel-intensity feel-intensity-${key} feel-zone-${feeling.id}`,
          'data-intensity': key,
          onclick: () => {
            const phrase = feelingPhrase(feeling.id, key, lang);
            said.textContent = phrase;
            speak(phrase, { lang: voiceLang(lang), rate: 0.85 });
            drawCoping(feeling);
          },
        }, h('span', { 'aria-hidden': 'true' }, '●'), h('span', {}, lotLText(INTENSITY_KEY[key], lang)));
        return button;
      }));
    extras.replaceChildren(row);
  };

  const drawCoping = (feeling) => {
    extras.querySelector('.feel-coping')?.remove(); // Lot AL (A15-60) : un seul bloc de conseils à l'écran
    const strategies = copingForZone(feeling.zone);
    if (!strategies.length) return;
    extras.append(
      h('div', { class: 'feel-coping' },
        strategies.map((choice) => h('button', {
          type: 'button',
          class: 'choice feel-coping-choice',
          onclick: () => speak(copingText(choice, lang), { lang: voiceLang(lang), rate: 0.85 }),
        }, h('span', { class: 'emoji' }, choice[0]), h('span', { class: 'label' }, copingText(choice, lang))))));
  };

  const choose = (feeling, circle) => {
    clear();
    circle.classList.add('on');
    circle.setAttribute('aria-pressed', 'true');
    const phrase = feelingPhrase(feeling.id, null, lang);
    said.textContent = phrase;
    speak(phrase, { lang: voiceLang(lang), rate: 0.85 });
    noteFeeling(feeling.id, lang, parent);
    drawExtras(feeling);
  };

  const grid = h('div', { class: 'feel-grid' }, FEELINGS.map((feeling) => {
    const label = accordRond(feeling.key, lang, lotLText(feeling.key, lang)); // 11.07 (réponse 25)
    const circle = h('button', {
      type: 'button',
      class: `feel-circle feel-${feeling.id}`,
      'data-feeling': feeling.id,
      'aria-pressed': 'false',
      'aria-label': label,
      onclick: () => choose(feeling, circle),
    },
    h('span', { class: 'feel-face' }, renderVisual({ vkey: `emotion:${feeling.id}`, label }, { button: false })),
    h('span', { class: 'feel-label' }, label),
    isArabic(lang) ? null : h('span', { class: 'feel-dr', dir: 'rtl' }, accordRond(feeling.key, 'dr', LOT_L_TEXT.dr[feeling.key])),
    h('span', { class: 'check-dot', 'aria-hidden': 'true' }, '✓'));
    circles.push(circle);
    return circle;
  }));

  return h('div', { class: 'feel-screen-block' }, grid, said, extras);
}
