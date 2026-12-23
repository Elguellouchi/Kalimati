#!/usr/bin/env node
/**
 * Non-régression de la sauvegarde chiffrée (v10.11) :
 * - une sauvegarde normale reste lisible sans mot de passe ;
 * - un fichier chiffré ne contient ni le mot de passe ni les textes de l'enfant en clair ;
 * - la restauration exige le mot de passe et refuse un mauvais mot de passe ;
 * - les anciennes sauvegardes en clair restent acceptées.
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { buildBackupFile, readBackup, encryptBackupFile, BACKUP_PASSWORD_MIN } = await import(
  pathToFileURL(path.join(ROOT, 'backup.js')).href
);

const card = { id: 'c1', fr: 'Bonjour', cat: 'base', sub: '', dr: '', ar: '', emoji: '👋', order: 1, gram: 'social' };
const file = await buildBackupFile({ cards: [card], settings: { lang: 'fr' } });
const plainText = await file.text();
assert.match(plainText, /kalimati-backup-v5/, 'format normal conservé');
assert.match(plainText, /Bonjour/, 'fichier en clair comme avant');

const password = 'mot-de-passe-famille-2026';
assert.ok(password.length >= BACKUP_PASSWORD_MIN, 'mot de passe de test assez long');
const encrypted = await encryptBackupFile(file, password);
const encryptedText = await encrypted.text();
assert.match(encryptedText, /kalimati-backup-encrypted-v1/, 'conteneur chiffré identifié');
assert.match(encryptedText, /"iterations":310000/, 'PBKDF2 310 000 tours');
assert.doesNotMatch(encryptedText, /Bonjour/, 'aucun texte de l’enfant en clair');
// Le contenu est écrit en base64 : « Bonjour » n'y serait jamais lisible, même sans chiffrement. On ouvre donc le base64 avant de chercher.
const box = JSON.parse(encryptedText);
const cipherBytes = Buffer.from(box.ciphertext, 'base64');
assert.ok(cipherBytes.length > plainText.length, 'le contenu chiffré est bien dans le fichier');
assert.doesNotMatch(cipherBytes.toString('latin1'), /Bonjour|kalimati-backup/, 'aucun texte lisible sous le base64');
// Le nombre de tours annoncé est le vrai : on déchiffre ici, sans le code de l'application, avec 310 000 tours.
const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: Buffer.from(box.salt, 'base64'), iterations: 310000, hash: 'SHA-256' },
  baseKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
const opened = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(box.iv, 'base64') }, key, cipherBytes);
assert.equal(new TextDecoder().decode(opened), plainText, 'AES-GCM et 310 000 tours réels');
// Deux sauvegardes du même fichier : jamais le même sel ni le même départ.
const again = JSON.parse(await (await encryptBackupFile(file, password)).text());
assert.notEqual(again.salt, box.salt, 'sel tiré au hasard à chaque sauvegarde');
assert.notEqual(again.iv, box.iv, 'vecteur tiré au hasard à chaque sauvegarde');
assert.doesNotMatch(encryptedText, new RegExp(password), 'aucun mot de passe en clair');
assert.match(encrypted.name, /-chiffree\.json$/, 'nom de fichier explicite');

let missingPassword = null;
try { await readBackup(encrypted); } catch (error) { missingPassword = error; }
assert.equal(missingPassword?.needsPassphrase, true, 'la restauration réclame le mot de passe');

const restored = await readBackup(encrypted, password);
assert.equal(restored.cards[0].fr, 'Bonjour', 'carte restaurée après déchiffrement');
assert.equal(restored.settings.lang, 'fr', 'réglages restaurés après déchiffrement');

await assert.rejects(() => readBackup(encrypted, 'mauvais-mot-de-passe'), /Mot de passe incorrect/, 'mauvais mot de passe refusé');
await assert.rejects(() => encryptBackupFile(file, 'court'), /au moins/, 'mot de passe trop court refusé');

const legacy = await readBackup(new File([plainText], 'ancienne.json', { type: 'application/json' }));
assert.equal(legacy.cards[0].fr, 'Bonjour', 'sauvegarde en clair d’aujourd’hui lisible');
// Les vrais anciens formats (v1 à v4), avec la voix rangée dans l'ancien champ audioFr.
const voice = `data:audio/mpeg;base64,${Buffer.from([0x49, 0x44, 0x33, 1, 2, 3]).toString('base64')}`;
for (const version of ['v1', 'v2', 'v3', 'v4']) {
  const old = await readBackup(new File([JSON.stringify({ format: `kalimati-backup-${version}`, cards: [{ ...card, audioFr: voice }], settings: { lang: 'fr' } })], 'ancienne.json', { type: 'application/json' }));
  assert.equal(old.cards[0].fr, 'Bonjour', `sauvegarde ${version} toujours lisible`);
  assert.equal(old.settings.lang, 'fr', `réglages ${version} toujours lisibles`);
  const [kept] = Object.values(old.cards[0].audios || {}).concat(old.cards[0].audioFr || []);
  assert.equal(kept?.size, 6, `voix de la sauvegarde ${version} toujours là`);
}
await assert.rejects(() => readBackup(new File(['{"format":"autre-chose","cards":[]}'], 'x.json', { type: 'application/json' })), 'un autre fichier est refusé');

console.log('✅ Sauvegarde chiffrée : PBKDF2 310 000, mauvais mot de passe refusé, anciennes sauvegardes lisibles.');
