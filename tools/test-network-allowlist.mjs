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
// Lecture T08 : chaque destination est comparée en entier. Avant, on vérifiait seulement que « self » y figurait : un site ajouté à côté passait.
const EXACT_AUTRES = {
  'default-src': ["'self'"],
  'script-src': ["'self'"],
  'worker-src': ["'self'"],
  'manifest-src': ["'self'"],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'font-src': ["'self'", 'data:'],
  'media-src': ["'self'", 'data:', 'blob:'],
  'style-src': ["'self'", "'unsafe-inline'"],
  'img-src': ["'self'", 'data:', 'blob:', 'https://api.arasaac.org', 'https://static.arasaac.org', 'https://*.wikimedia.org', 'https://*.wikipedia.org'],
};
for (const [name, expected] of Object.entries(EXACT_AUTRES)) assert.deepEqual(directives.get(name), expected, `M-T3 : ${name} doit rester exactement la liste autorisée`);
assert.deepEqual([...directives.keys()].sort(), ['connect-src', ...Object.keys(EXACT_AUTRES)].sort(), 'M-T3 : aucune ligne de la CSP ajoutée ou retirée sans mettre ce test à jour');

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
  // Lot T (v10.90) : le compteur anonyme n'appelle pas fetch() directement ; il passe par
  // fetchWithTimeout et son propre interrupteur (Progrès → Réseau), hors Mode équipe.
  { file: 'install-count.js', reason: 'compteur anonyme d\'installations, interrupteur propre, 4 champs' },
];

const moduleFiles = fs.readdirSync(path.join(ROOT, 'modules'), { recursive: true })
  .filter((name) => name.endsWith('.js'))
  .map((name) => `modules/${name.replaceAll('\\', '/')}`);
const rootFiles = fs.readdirSync(ROOT)
  .filter((name) => name.endsWith('.js') && name !== 'sw.js')
  .map((name) => name);
const appFiles = [...moduleFiles, ...rootFiles];
const fetchers = appFiles.filter((rel) => /\bfetch\s*\(/.test(read(rel))).sort();

// Le balayage doit voir les vrais appelants : sinon un fichier renommé passerait dans le vide.
// Lot AL (A04-16, A04-20) : cloud-sync.js n'appelle plus fetch() lui-même ; il passe par net-fetch.js, comme le compteur.
assert.deepEqual(fetchers, [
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

// --- Lecture T08 : l'enveloppe commune ----------------------------------------------
// Depuis le Lot AL, presque tout passe par net-fetch.js : la recherche de « fetch( » ne voyait plus ces modules. Chacun est listé avec sa raison :
// « site » = seulement les fichiers de Kalimati, aucune adresse https dans le fichier ; sinon, la porte qu'il doit importer ET utiliser.
const ENVELOPPE = {
  'modules/arasaac.js': /import \{ requireTeamMode \} from '\.\/network-policy\.js';[\s\S]*requireTeamMode\('la recherche[\s\S]*requireTeamMode\('le téléchargement/,
  'modules/cloud-sync.js': /import \{ isTeamMode, requireTeamMode \} from '\.\/network-policy\.js';[\s\S]*requireTeamMode\('la synchronisation/,
  'modules/darija-lexicon.js': 'site',
  'modules/install-count.js': /import \{ isForcedOffline \} from '\.\/network-policy\.js';[\s\S]*isForcedOffline\(\)/,
  'modules/online-bank.js': /import \{ isTeamMode \} from '\.\/network-policy\.js';[\s\S]*if \(!lookupAllowed \|\| !isTeamMode\(\)/,
  'modules/visuals.js': 'site',
  'modules/voice-preload.js': 'site',
  'modules/word-week-screen.js': 'site',
  'speech.js': 'site',
};
const envelopeUsers = appFiles.filter((rel) => rel !== 'modules/net-fetch.js' && /(?:from\s+|import\s*\(\s*)['"][^'"]*net-fetch\.js['"]/.test(read(rel))).sort();
assert.deepEqual(envelopeUsers, Object.keys(ENVELOPPE).sort(), 'M-T4 : la liste des modules qui passent par net-fetch.js a changé : mettre à jour ce test (et sa raison)');
for (const [rel, gate] of Object.entries(ENVELOPPE)) {
  const source = read(rel).split('\n').filter((line) => !/^\s*\/\//.test(line)).join('\n');
  if (gate === 'site') assert.doesNotMatch(source, /https?:\/\/(?!www\.w3\.org\/)|DEFAULT_SUPABASE_URL/, `M-T4 : ${rel} ne lit que les fichiers du site : aucune adresse en ligne`);
  else assert.match(source, gate, `M-T4 : ${rel} doit garder sa porte avant tout appel réseau`);
}
// Aucune autre façon de parler à Internet dans l'application.
for (const rel of appFiles) {
  assert.doesNotMatch(read(rel), /\bnew\s+(?:XMLHttpRequest|WebSocket|EventSource|WebTransport|RTCPeerConnection)\b|\bsendBeacon\s*\(|\bimport\s*\(\s*['"`]https?:/, `M-T4 : ${rel} ne doit utiliser aucun autre moyen d’envoi`);
}

// Lot AL (A04) : la synchro garde ses deux gardes (essai, Mode équipe) même si elle passe par l'enveloppe commune.
const syncSource = read('modules/cloud-sync.js');
assert.match(syncSource, /import \{ fetchWithTimeout as lireAvecDelai \} from '\.\/net-fetch\.js';/, 'cloud-sync.js passe par ./net-fetch.js');
assert.match(syncSource, /async function fetchWithTimeout\(url, options\) \{\n {2}if \(isTrial\(\)\) throw cloudRefusal\(\);/, 'cloud-sync.js refuse toujours l’essai avant le réseau');

// --- Lot T (v10.90) : la porte du compteur anonyme d'installations ---------------------
// Elle n'apparaît pas dans la liste M-T4 ci-dessus car elle n'appelle jamais fetch() brut :
// elle passe par fetchWithTimeout et n'a qu'une seule destination, le RPC kalimati_install_ping.
// Lecture T08 : la raison écrite plus haut était comparée à elle-même. Les quatre champs envoyés sont maintenant lus dans le module.
const installCountSource = read('modules/install-count.js');
const pingFields = /return \{ (p_kind[^}]*) \};/.exec(installCountSource);
assert.ok(pingFields, 'l’objet envoyé par le compteur doit être trouvé');
assert.deepEqual([...pingFields[1].matchAll(/\b(p_\w+)/g)].map((match) => match[1]).sort(), ['p_day', 'p_kind', 'p_origin', 'p_platform'],
  'le compteur n’envoie que ses quatre champs : sorte, appareil, provenance, jour');
assert.match(installCountSource, /import\s*\{[^}]*\bfetchWithTimeout\b[^}]*\}\s*from\s*'\.\/net-fetch\.js'/,
  'install-count.js doit passer par fetchWithTimeout de ./net-fetch.js');
assert.doesNotMatch(installCountSource, /\bfetch\s*\(/,
  'install-count.js ne doit pas appeler fetch() directement');
assert.match(installCountSource, /kalimati_install_ping/, 'la destination attendue est le RPC kalimati_install_ping');
assert.equal((installCountSource.match(/\/rest\/v1\/rpc\//g) || []).length, 1,
  'install-count.js ne doit avoir qu’une seule destination RPC');
assert.equal(/https?:\/\//.test(installCountSource), false,
  'install-count.js ne doit contenir aucune adresse en dur (DEFAULT_SUPABASE_URL importé)');
assert.match(installCountSource, /`\$\{DEFAULT_SUPABASE_URL\}\$\{RPC_PATH\}`/,
  'l’adresse du RPC est construite avec DEFAULT_SUPABASE_URL importé');
assert.equal(fetchers.includes('modules/install-count.js'), false,
  'install-count.js ne doit pas rejoindre la liste des appels fetch() bruts');

// --- M-T5 : la page de vie privée suit les fonctions réseau -------------------------
const privacy = read('docs/SECURITE-VIE-PRIVEE.md');
assert.match(privacy, /Ce qui peut sortir, seulement si un adulte l'active/,
  'M-07 : la nouvelle partie doit exister avec son titre exact');
for (const word of ['Mode équipe', 'Espace Pro', 'étude clinique', 'ARASAAC', 'Wikipédia', 'Google', 'Compteur d\'installations']) {
  assert.match(privacy, new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
    `M-T5 : la page de vie privée doit citer « ${word} »`);
}
// Lot T (v10.90) : l'exception du compteur anonyme est écrite en toutes lettres.
assert.ok(privacy.includes('Exception : le compteur d\'installations part par défaut ; un adulte peut l\'arrêter.'),
  'M-T5 : la phrase d’exception du compteur d’installations doit figurer dans la page de vie privée');
assert.doesNotMatch(privacy, /Aucun serveur ne les reçoit\s*\./,
  'M-07 : la phrase « Aucun serveur ne les reçoit » doit être corrigée pour rester exacte');

console.log('✅ Lot M : CSP exacte, fetch() gardé par les portes connues et page de vie privée à jour vérifiés.');
