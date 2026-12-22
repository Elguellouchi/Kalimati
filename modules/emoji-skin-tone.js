// emoji-skin-tone.js — Nuances de peau des emojis : choix, lecture et application.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : aucune.
// API exportée : isSkinTone, setEmojiSkinTone, getEmojiSkinTone, applySkinTone, emojiForItem, SKIN_TONES, SKIN_TONE_LABELS.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-emoji-skin-tone.mjs.
export const SKIN_TONES = Object.freeze(['default', '1', '2', '3', '4', '5']);
export const SKIN_TONE_LABELS = Object.freeze({
  default: 'Jaune par défaut',
  1: 'Peau claire',
  2: 'Moyennement claire',
  3: 'Moyenne',
  4: 'Moyennement foncée',
  5: 'Foncée',
});

const MODIFIERS = Object.freeze({ default: '', 1: '🏻', 2: '🏼', 3: '🏽', 4: '🏾', 5: '🏿' });
let renderedSkinTone = 'default';

export function isSkinTone(value) {
  return SKIN_TONES.includes(value);
}

export function setEmojiSkinTone(value) {
  if (isSkinTone(value)) renderedSkinTone = value;
  return renderedSkinTone;
}

export function getEmojiSkinTone() {
  return renderedSkinTone;
}

export function applySkinTone(emoji, tone) {
  const text = String(emoji || '');
  const selected = isSkinTone(tone) ? tone : 'default';
  // v10.61 (Lot 12, LI18n-08) : la teinte s'ajoute à chaque personne de la séquence, même quand
  // l'emoji d'origine n'en porte pas encore (séquences ZWJ comprises). « default » les retire.
  const bare = text.replace(/(\p{Emoji_Modifier_Base})\p{Emoji_Modifier}/gu, '$1');
  if (!MODIFIERS[selected]) return bare;
  // La poignée de main 🤝 ne reçoit pas de teinte à elle seule : dans « 👩‍🤝‍👨 », ce sont
  // les deux personnes qui portent la teinte (comportement attendu depuis le Lot 3).
  return bare.replace(/(?!\u{1F91D})\p{Emoji_Modifier_Base}/gu, (base) => `${base}${MODIFIERS[selected]}`);
}

export function emojiForItem(item, tone = renderedSkinTone) {
  const emoji = String(item?.emoji || '');
  const person = item?.gram === 'person' || item?.lexicon?.role === 'person';
  return person ? applySkinTone(emoji, tone) : emoji;
}
