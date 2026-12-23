#!/usr/bin/env node
/**
 * Lot 11 (L11-01, annexe A1 LSec-14) : sauvegarde chiffrée, aller-retour complet.
 * - 50 cartes avec photo, voix parentale, positions (2 à 5 colonnes), wordId et lexique ;
 * - sauvegarde chiffrée par mot de passe, puis restauration ;
 * - comparaison octet par octet des médias, et contrôle des positions / wordId / lexique ;
 * - mauvais mot de passe : erreur explicite needsPassphrase ;
 * - le fichier chiffré ne montre aucun mot en clair.
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Node n'a pas de FileReader : petit équivalent base64 pour blobToDataUrl.
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(new Uint8Array(buffer)).toString('base64')}`;
        if (this.onload) this.onload();
      }).catch((error) => {
        this.error = error;
        if (this.onerror) this.onerror();
      });
    }
  };
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { buildBackupFile, readBackup, encryptBackupFile } = await import(pathToFileURL(path.join(ROOT, 'backup.js')).href);

const photoBytes = (index) => new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, index, (index * 7) % 251, 0x11, 0x22, 0x33, 0x44]);
const voiceBytes = (index) => new Uint8Array([0x49, 0x44, 0x33, index, (index * 13) % 251, 0x55, 0x66, 0x77]);

const lexicon = {
  owned: true, legacy: false, customized: false, wordId: 'w-chat', revision: 'r1',
  niveau: 'noyau', palier: 2, fonction: 'demande', sourceCategory: 'base', role: 'noun',
  arStandard: '', legacyFr: '', relecteurFr: '', relecteurDr: '', dateRevision: '', secondVoice: '',
};

const cards = Array.from({ length: 50 }, (_, index) => ({
  id: `c-chat-${index}`,
  wordId: 'w-chat',
  cat: 'base',
  fr: `Bonjour ${index}`,
  sub: '',
  dr: '',
  ar: '',
  emoji: '👋',
  order: index,
  gram: 'social',
  positions: { 2: { row: 1, col: (index % 2) + 1 }, 3: { row: 4, col: (index % 3) + 1 }, 4: { row: 2, col: (index % 4) + 1 }, 5: { row: 3, col: (index % 5) + 1 } },
  gridRow: 1, gridCol: 1,
  photo: new Blob([photoBytes(index)], { type: 'image/jpeg' }),
  audios: index % 2 === 0 ? { fr: new Blob([voiceBytes(index)], { type: 'audio/mpeg' }) } : {},
  lexicon,
}));

const file = await buildBackupFile({ cards, includeMedia: true, settings: { lang: 'fr' } });
const password = 'mot-de-passe-famille-2026';
const encrypted = await encryptBackupFile(file, password);
const encryptedText = await encrypted.text();
assert.doesNotMatch(encryptedText, /Bonjour/, 'aucun libellé de carte en clair dans le fichier chiffré');
// Le contenu est en base64 : on l'ouvre avant de chercher, sinon un fichier non chiffré passerait aussi.
const cipherText = Buffer.from(JSON.parse(encryptedText).ciphertext, 'base64').toString('latin1');
assert.ok(cipherText.length > 5000, 'le contenu chiffré est bien dans le fichier');
assert.doesNotMatch(cipherText, /Bonjour|w-chat|kalimati-backup/, 'aucun libellé lisible sous le base64');
assert.doesNotMatch(encryptedText, new RegExp(password), 'aucun mot de passe en clair');

const restored = await readBackup(encrypted, password);
assert.equal(restored.cards.length, 50, 'les 50 cartes sont restaurées');

const sameBytes = async (a, b) => {
  const left = new Uint8Array(await a.arrayBuffer());
  const right = new Uint8Array(await b.arrayBuffer());
  return left.length === right.length && left.every((value, index) => value === right[index]);
};

for (let index = 0; index < cards.length; index += 1) {
  const source = cards[index];
  const back = restored.cards.find((card) => card.id === source.id);
  assert.ok(back, `carte ${source.id} restaurée`);
  assert.equal(back.wordId, source.wordId, `wordId conservé (${source.id})`);
  assert.deepEqual(back.positions, source.positions, `positions conservées pour toutes les tailles (${source.id})`);
  assert.equal(back.fr, source.fr, `libellé conservé (${source.id})`);
  assert.ok(await sameBytes(source.photo, back.photo), `photo identique octet par octet (${source.id})`);
  assert.equal(back.photo.type, source.photo.type, `type de la photo conservé (${source.id})`);
  const sourceVoice = source.audios.fr;
  const backVoice = back.audios && back.audios.fr;
  if (sourceVoice) assert.ok(backVoice && backVoice.type === sourceVoice.type && await sameBytes(sourceVoice, backVoice), `voix identique octet par octet (${source.id})`);
  else assert.equal(backVoice, undefined, `aucune voix inventée (${source.id})`);
  for (const [key, value] of Object.entries(lexicon)) {
    assert.equal(back.lexicon[key], value, `lexique intact : ${key} (${source.id})`);
  }
}

await assert.rejects(
  () => readBackup(encrypted, 'mauvais-mot-de-passe-xx'),
  (error) => error && error.needsPassphrase === true && /Mot de passe incorrect/.test(error.message),
  'mauvais mot de passe : erreur explicite et needsPassphrase',
);

console.log('✅ Sauvegarde chiffrée aller-retour : 50 cartes, médias identiques, positions, wordId et lexique intacts.');
