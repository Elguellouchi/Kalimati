// mood-meter.js — Deux axes simples, dessinés avec les couleurs déjà utilisées pour les visages (Zones of Regulation) :.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : util.js, speech.js, visuals.js, coping-choices.js, section-i18n-emotions.js, ecran-arabe.js, widgets.js, section-i18n.js, languages.js.
// API exportée : moodMeterView, MOOD_QUADRANTS, emotionsOf, copingFor.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
// v10.23 (pépites 6 et 4) : le quadrillage des émotions et le tableau de coping qui va avec.
// Deux axes simples, dessinés avec les couleurs déjà utilisées pour les visages (Zones of Regulation) :
//   en haut  = mon corps est réveillé   /  en bas = mon corps est posé
//   à gauche = c'est difficile          /  à droite = c'est agréable
// L'enfant touche une case, puis choisit une stratégie : « Quand je suis [En colère], je peux [Boire de l’eau] ».
// Règle clinique : ce studio ne note aucun essai, ne donne ni point ni chrono. Sentir n'est pas un exercice.
import { h } from './util.js';
import { speak } from '../speech.js';
import { EMOTIONS, ZONE, renderVisual } from './visuals.js';
import { COPING_CHOICES } from './coping-choices.js';
import { praise } from './widgets.js';
import { tx, hasTxTranslation } from './section-i18n.js';
import { formatDarijaText } from './languages.js';
import { moyenDeCalme, traduitIci } from './section-i18n-emotions.js';
import { arabicText } from './ecran-arabe.js';

// v10.24 : la voix arabe lit les lettres arabes ; l'affichage darija suit l'écriture du réglage parent.
// Lot AL (A15-58) : dans les 8 autres langues, le conseil est écrit et dit dans la langue de l'enfant (il était dit en darija).
const voiceOf = (lang, translated = traduitIci(lang)) => (lang === 'dr' || lang === 'ar' ? 'ar' : (translated ? lang : 'fr'));
const copingSaid = (c, lang) => {
  if (lang === 'dr') return c[3];
  if (lang !== 'ar') return moyenDeCalme(c[1], lang);
  const arabe = arabicText(c[1], 'ar');
  return /[A-Za-zÀ-ÿ]/.test(arabe) ? c[3] : arabe;
};
const copingLabel = (c, lang) => (lang === 'dr' ? (formatDarijaText({ ar: c[3], dr: c[2] }) || c[1]) : copingSaid(c, lang));
// Lot AL (A15-62) : la voix ne reçoit pas le dessin (« soleil ») écrit devant le titre de la case.
const sansDessin = (text) => String(text).replace(/^[^\p{L}\p{N}]+/u, '');

// id = la couleur de la zone ; key = le libellé traduit ; emotions = les visages rangés dans la case.
export const MOOD_QUADRANTS = [
  { id: 'yellow', key: 'moodYellow', emotions: ['content', 'fier'] },
  { id: 'red', key: 'moodRed', emotions: ['colere', 'peur'] },
  { id: 'green', key: 'moodGreen', emotions: ['calme'] },
  { id: 'blue', key: 'moodBlue', emotions: ['triste', 'fatigue', 'mal'] },
];

export const emotionsOf = (quadrant) => quadrant.emotions
  .map((id) => EMOTIONS.find((e) => e.id === id)).filter(Boolean);

// Chaque case doit avoir au moins un visage et au moins une stratégie : vérifié par tools/test-pepites.mjs.
export const copingFor = (quadrant) => COPING_CHOICES.filter((c) => (c[5] || []).includes(quadrant.id));

export function moodMeterView(ctx, { wordOf }) {
  const lang = ctx.lang;
  let picked = null;
  const after = h('div', { class: 'stack' });
  const cells = MOOD_QUADRANTS.map((quadrant) => {
    const cell = h('button', {
      type: 'button',
      class: `mood-cell mood-${quadrant.id}`,
      style: { background: ZONE[quadrant.id] },
      'aria-label': tx(quadrant.key, lang),
      onclick: () => {
        picked = quadrant;
        cells.forEach((c) => c.classList.toggle('on', c === cell));
        speak(sansDessin(tx(quadrant.key, lang)), { lang: voiceOf(lang, traduitIci(lang) && hasTxTranslation(quadrant.key, lang)) });
        drawCoping();
      },
    },
    h('span', { class: 'mood-name' }, tx(quadrant.key, lang)),
    h('span', { class: 'faces' }, emotionsOf(quadrant).map((e) => renderVisual({ vkey: e.vkey, label: wordOf(e) }, { button: false }))));
    return cell;
  });
  const drawCoping = () => {
    if (!picked) return;
    const words = emotionsOf(picked).map((e) => wordOf(e)).join(' / ');
    const choices = copingFor(picked);
    after.replaceChildren(
      h('div', { class: 'card-box' },
        h('h3', {}, tx('moodCoping', lang, { word: words })),
        h('div', { class: 'mood-coping' }, choices.map((c) => {
          const button = h('button', {
            type: 'button',
            class: 'choice',
            onclick: () => {
              speak(copingSaid(c, lang), { lang: voiceOf(lang) });
              after.replaceChildren(praise(tx('moodChosen', lang)),
                h('div', { class: 'row center' }, btnBack()));
            },
          });
          button.append(
            h('span', { class: 'emoji' }, c[0]),
            h('span', { class: 'label' }, copingLabel(c, lang)),
          );
          return button;
        }))),
      h('div', { class: 'row center' }, btnBack()));
  };
  const btnBack = () => h('button', { type: 'button', class: 'btn ghost tiny', onclick: () => { picked = null; cells.forEach((c) => c.classList.remove('on')); after.replaceChildren(); } }, tx('moodBack', lang));
  return h('div', { class: 'stack mood-box' },
    h('h2', {}, tx('moodTitle', lang)),
    h('p', { class: 'ask' }, tx('moodAsk', lang)),
    h('div', { class: 'mood-meter' }, cells),
    h('p', { class: 'note' }, tx('moodAxes', lang)),
    after,
    h('p', { class: 'note' }, tx('moodNote', lang)));
}
