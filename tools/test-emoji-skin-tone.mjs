// Lot 12 (LI18n-08) : teinte de peau Fitzpatrick, y compris séquences ZWJ.
import assert from 'node:assert/strict';
import { applySkinTone, emojiForItem, setEmojiSkinTone } from '../modules/emoji-skin-tone.js';

const MOD = { 1: '🏻', 2: '🏼', 3: '🏽', 4: '🏾', 5: '🏿' };

assert.equal(applySkinTone('👋', '3'), `👋${MOD[3]}`, 'la teinte s’ajoute à une main nue');
assert.equal(applySkinTone('👨‍👩‍👧', '5'), `👨${MOD[5]}‍👩${MOD[5]}‍👧${MOD[5]}`, 'chaque personne d’une famille ZWJ est teintée');
assert.equal(applySkinTone('👩🏽‍⚕️', 'default'), '👩‍⚕️', 'la teinte par défaut est retirée');
assert.equal(applySkinTone('👋🏽', '4'), `👋${MOD[4]}`, 'une ancienne teinte est remplacée');
assert.equal(applySkinTone('🙂', '3'), '🙂', 'un visage sans bras ne change pas');
assert.equal(applySkinTone('👋', 'invalide'), '👋', 'une valeur inconnue revient au défaut');

setEmojiSkinTone('3');
assert.equal(emojiForItem({ emoji: '👩‍⚕️', gram: 'person' }), `👩${MOD[3]}‍⚕️`);
assert.equal(emojiForItem({ emoji: '👩‍⚕️', gram: 'noun' }), '👩‍⚕️', 'seules les personnes sont teintées');

console.log('test-emoji-skin-tone : modificateurs simples et ZWJ OK');
