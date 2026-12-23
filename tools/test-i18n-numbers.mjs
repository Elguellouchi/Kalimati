// Lot 12 (LI18n-05/11) : dates et nombres par locale, chiffres occidentaux par défaut.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  formatDate, formatNumber, formatTime, getLocalNumbers, localeFor, setLocalNumbers,
} from '../modules/intl-format.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const ARABIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/;

assert.equal(localeFor('fr'), 'fr-FR');
assert.equal(localeFor('ar'), 'ar-SA');
assert.equal(localeFor('en'), 'en-GB');

// Par défaut en arabe : chiffres occidentaux 0-9, comme la voix du téléphone.
setLocalNumbers(false);
assert.equal(getLocalNumbers(), false);
assert.equal(formatNumber(1234, 'fr').replace(/[\s\u00A0\u202F]/g, ' '), '1 234');
const arNumber = formatNumber(1234, 'ar');
assert.match(arNumber, /[0-9]/);
assert.equal(ARABIC_DIGITS.test(arNumber), false, 'pas de chiffres arabe-indiens par défaut');
const arDate = formatDate(Date.UTC(2026, 11, 3, 12), 'ar');
assert.match(arDate, /[0-9]/);
assert.equal(ARABIC_DIGITS.test(arDate), false, 'dates arabes en chiffres occidentaux par défaut');
assert.match(arDate, /2026/, 'année du calendrier courant en arabe, jamais celle de l’hégire');
assert.match(formatDate(Date.UTC(2026, 11, 3, 12), 'fr'), /03\/12\/2026/);
assert.match(formatTime(Date.UTC(2026, 11, 3, 12), 'fr', { timeZone: 'UTC' }), /^12:00$/);

// Option parent « Chiffres locaux » : les nombres passent en arabe-indiens.
setLocalNumbers(true);
assert.equal(getLocalNumbers(), true);
assert.equal(ARABIC_DIGITS.test(formatNumber(1234, 'ar')), true, 'les chiffres locaux sont utilisés sur demande');
assert.match(formatDate(Date.UTC(2026, 11, 3, 12), 'ar'), /٢٠٢٦/, 'la date arabe suit la case, année 2026 comprise');
assert.equal(ARABIC_DIGITS.test(formatNumber(1234, 'dr')), true, 'la case vaut aussi en darija (A18-22)');
assert.equal(ARABIC_DIGITS.test(formatDate(Date.UTC(2026, 11, 3, 12), 'dr')), true, 'dates en darija comprises (A18-22)');
assert.match(formatNumber(1234, 'fr'), /[0-9]/, 'les langues latines gardent 0-9');
setLocalNumbers(false);
assert.equal(ARABIC_DIGITS.test(formatNumber(1234, 'dr')), false, 'darija : 0-9 quand la case est décochée');

// Le réglage est branché dans l'application et dans le panneau parent.
const index = read('index.html');
assert.match(index, /id="local-numbers"/, 'case « Chiffres locaux » présente');
const lexiqueInit = read('modules/lexique-init.js');
assert.match(lexiqueInit, /'localNumbers'/, 'réglage lu au démarrage (lot de réglages)');
assert.match(lexiqueInit, /setLocalNumbers\(localNumbers\)/, 'réglage appliqué au démarrage');
// Lot AL (A06-05) : la liste des réglages sauvegardés est passée d'app.js à modules/donnees-famille.js.
assert.match(read('modules/donnees-famille.js'), /const EXPORTED_SETTINGS = \[[\s\S]*?'localNumbers'[\s\S]*?\];/, 'réglage sauvegardé avec les données');
const backupUi = read('modules/backup-ui.js');
assert.match(backupUi, /db\.setSetting\('localNumbers'/, 'la case enregistre le réglage');

console.log('test-i18n-numbers : dates, nombres et option chiffres locaux OK');
