// Lot 12 (LI18n-06) : tri alphabétique dans la langue affichée, pas dans l'ordre des codes.
import assert from 'node:assert/strict';
import { localeFor, sortByLocale } from '../modules/intl-format.js';
import { sortedGoals } from '../modules/goals.js';

assert.equal(localeFor('ar'), 'ar-SA');
assert.equal(localeFor('zh'), 'zh-CN');
assert.equal(localeFor('shi'), 'shi');

// Arabe : l'alef hamza passe avant le ba et le ta.
assert.deepEqual(sortByLocale(['ب', 'أ', 'ت'], 'ar'), ['أ', 'ب', 'ت']);

// Français : les accents ne changent pas la place de la lettre.
assert.deepEqual(sortByLocale(['Zèbre', 'école', 'apple'], 'fr'), ['apple', 'école', 'Zèbre']);

// Chinois : ordre pinyin de la locale zh-CN.
assert.deepEqual(sortByLocale(['张', '李', '王'], 'zh'), ['李', '王', '张']);

// Tamazight : ordre de l'alphabet tifinagh, stable, sans perdre d'élément ni changer la liste reçue.
const tifinagh = ['ⵣ', 'ⴰ', 'ⵎ', 'ⵉ'];
const once = sortByLocale(tifinagh, 'shi');
const twice = sortByLocale(tifinagh, 'shi');
assert.deepEqual(once, twice);
assert.equal(once.length, tifinagh.length);
assert.deepEqual(once, ['ⴰ', 'ⵉ', 'ⵎ', 'ⵣ'], 'ordre tifinagh');
assert.deepEqual(tifinagh, ['ⵣ', 'ⴰ', 'ⵎ', 'ⵉ'], 'la liste reçue ne change pas');

// Un sous-ensemble d'objectifs suit aussi la locale (majuscules et accents ignorés).
const goals = [
  { id: 'Z.1', title: 'Zèbre', phase: 'pei' },
  { id: 'A.1', title: 'abeille', phase: 'pei' },
];
assert.deepEqual(sortedGoals(goals, 'fr-FR').map((g) => g.id), ['A.1', 'Z.1']);
assert.deepEqual(sortedGoals(goals, 'ar-SA').map((g) => g.id), ['A.1', 'Z.1']);

console.log('test-i18n-sort : tri AR, ZH, SHI et objectifs OK');
