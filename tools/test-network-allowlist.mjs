// Lot M (M-T3, M-T4, M-T5) : garde-fous de la règle « local par défaut ».
// 1. La liste connect-src de la CSP de index.html est exactement celle autorisée.
// 2. Chaque module qui appelle fetch() passe par une porte connue (Mode équipe, Espace Pro,
//    synchronisation) ; les rares exceptions sont listées ici, avec leur raison.
// 3. La page « Sécurité et vie privée » cite chaque fonction réseau qui peut sortir du téléphone.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSource } from './app-source.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readSource(rel);

// --- M-T3 : la CSP n'autorise que ces six destinations ------------------------------
const html = read('index.html');
const cspMeta = /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(html);
assert.ok(cspMeta, 'la CSP de index.html doit exister');

const directives = new Map();
for (const part of cspMeta[1].split(';')) {
  const tokens = part.trim().split(/\s+/).filter(Boolean);
  if (tokens.length) directives.set(tokens[0], tokens.slice(1));
}

const EXACT_CONNECT_SRC = [
  "'self'",
  'https://*.supabase.co',
  'https://api.arasaac.org',
  'https://static.arasaac.org',
  'https://*.wikipedia.org',
  'https://*.wikimedia.org',
];
assert.deepEqual(directives.get('connect-src'), EXACT_CONNECT_SRC,
  'M-T3 : connect-src doit rester exactement la liste autorisée (tout nouveau site fait échouer ce test)');
assert.equal(directives.has('default-src'), true, 'la CSP doit garder default-src');
assert.equal(directives.get('default-src').includes("'self'"), true, 'default-src doit rester limité à self');
assert.equal(directives.get('script-src').includes("'self'"), true, 'script-src doit rester limité à self');

// --- M-T4 : chaque fetch() passe par une porte connue -------------------------------
// Exceptions acceptées : elles ne visent aucun site distant (adresse du site uniquement).
const FETCH_EXCEPTIONS = {
  'modules/net-fetch.js': 'enveloppe commune (délai et signal) : elle reçoit l’adresse de son appelant et n’en choisit aucune',
  'modules/obf-ui.js': 'lit seulement les listes et images du site (assets/…), même origine',
  'modules/voice-packs.js': 'lit seulement les mp3 du site (./voix/…), même origine',
};
// Portes autorisées : la politique réseau (Mode équipe), la garde de l’Espace Pro,
// ou la synchronisation chiffrée qui applique elle-même cette politique.
const GATES = [
  { file: 'network-policy.js', reason: 'Mode équipe exigé' },
  { file: 'pro-auth.js', reason: 'proGuard (Mode équipe + essai refusé)' },
  { file: 'cloud-sync.js', reason: 'synchronisation chiffrée, déjà gardée par network-policy' },
];

const moduleFiles = fs.readdirSync(path.join(ROOT, 'modules'))
  .filter((name) => name.endsWith('.js'))
  .map((name) => `modules/${name}`);
const rootFiles = fs.readdirSync(ROOT)
  .filter((name) => name.endsWith('.js') && name !== 'sw.js')
  .map((name) => name);
const appFiles = [...moduleFiles, ...rootFiles];
const fetchers = appFiles.filter((rel) => /\bfetch\s*\(/.test(read(rel))).sort();

// Le balayage doit voir les vrais appelants : sinon un fichier renommé passerait dans le vide.
assert.deepEqual(fetchers, [
  'modules/cloud-sync.js',
  'modules/net-fetch.js',
  'modules/obf-ui.js',
  'modules/pro-auth.js',
  'modules/pro-backend.js',
  'modules/voice-packs.js',
], 'M-T4 : la liste des modules qui appellent fetch() a changé : mettre à jour ce test (et sa raison)');

for (const rel of fetchers) {
  const source = read(rel);
  if (FETCH_EXCEPTIONS[rel]) {
    assert.doesNotMatch(source, /https?:\/\//,
      `M-T4 : ${rel} est une exception (${FETCH_EXCEPTIONS[rel]}) : elle ne doit citer aucune adresse https`);
    continue;
  }
  if (rel === 'modules/pro-auth.js') continue; // c'est la porte elle-même (proGuard)
  const gate = GATES.find((entry) => new RegExp(`from\\s+['"][^'"]*${entry.file.replace('.', '\\.')}['"]`).test(source));
  assert.ok(gate, `M-T4 : ${rel} appelle fetch() sans passer par une porte connue (${GATES.map((g) => g.file).join(', ')})`);
}

// --- M-T5 : la page de vie privée suit les fonctions réseau -------------------------
const privacy = read('docs/SECURITE-VIE-PRIVEE.md');
assert.match(privacy, /Ce qui peut sortir, seulement si un adulte l'active/,
  'M-07 : la nouvelle partie doit exister avec son titre exact');
for (const word of ['Mode équipe', 'Espace Pro', 'étude clinique', 'ARASAAC', 'Wikipédia', 'Google']) {
  assert.match(privacy, new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
    `M-T5 : la page de vie privée doit citer « ${word} »`);
}
assert.doesNotMatch(privacy, /Aucun serveur ne les reçoit\s*\./,
  'M-07 : la phrase « Aucun serveur ne les reçoit » doit être corrigée pour rester exacte');

console.log('✅ Lot M : CSP exacte, fetch() gardé par les portes connues et page de vie privée à jour vérifiés.');
