#!/usr/bin/env node
/**
 * Vérifie que la version affichée, le cache hors-ligne et le journal d'erreurs
 * viennent bien de la même source (modules/version.js).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readSource } from './app-source.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readSource(rel); // v10.42 : « app.js » = app.js + ses modules découpés
const { APP_VERSION, CACHE_VERSION, TRIAL_CACHE_VERSION } = await import(pathToFileURL(path.join(ROOT, 'modules/version.js')).href);

const expectedCache = `kalimati-${APP_VERSION.replace(/\./g, '-')}`;
const expectedTrialCache = `kalimati-essai-${APP_VERSION.replace(/\./g, '-')}`;

assert.equal(APP_VERSION, 'v11.10');
assert.match(APP_VERSION, /^v\d+\.\d+(\.\d+)?$/, `Version invalide : ${APP_VERSION}`);
assert.equal(CACHE_VERSION, expectedCache, `CACHE_VERSION doit valoir ${expectedCache}`);
assert.equal(TRIAL_CACHE_VERSION, expectedTrialCache, `TRIAL_CACHE_VERSION doit valoir ${expectedTrialCache}`);

const meta = /<meta name="kalimati-version" content="([^"]+)">/.exec(read('index.html'));
assert.ok(meta, 'meta kalimati-version absente de index.html');
assert.equal(meta[1], APP_VERSION, `index.html affiche ${meta[1]}, attendu ${APP_VERSION}`);

const sw = read('sw.js');
assert.match(sw, /const CACHE_VERSION = 'v11-10'/, 'sw.js doit utiliser la version v11-10');
// Lot U (v10.93) : les deux modules des profils sont précachés pour l'hors ligne.
for (const file of ['profile-data', 'profile-journey']) {
  assert.match(sw, new RegExp(`\\./modules/${file}\\.js`), `modules/${file}.js absent de la liste précachée de sw.js`);
}
// Lot P (v10.86) : le moteur pur des paliers est précaché pour l'hors ligne.
assert.match(sw, /\.\/modules\/level-engine\.js/, 'modules/level-engine.js absent de la liste précachée de sw.js');
// Lot R (v10.88) : les sept nouveaux modules servis au navigateur sont précachés.
for (const file of ['trial-engine', 'choice-trial', 'session-plan', 'goal-charts', 'goal-report', 'ex-i18n', 'lot-r-exercices']) {
  assert.match(sw, new RegExp(`\\./modules/${file}\\.js`), `modules/${file}.js absent de la liste précachée de sw.js`);
}
assert.match(sw, /\.\/modules\/obf\.js/, 'modules/obf.js absent de la liste précachée de sw.js');
assert.match(sw, /\.\/modules\/obf-ui\.js/, 'modules/obf-ui.js absent de la liste précachée de sw.js');
// Lot T (v10.90) : le compteur anonyme d'installations et ses textes sont précachés.
assert.match(sw, /\.\/modules\/install-count\.js/, 'modules/install-count.js absent de la liste précachée de sw.js');
assert.match(sw, /\.\/modules\/install-count-texts\.js/, 'modules/install-count-texts.js absent de la liste précachée de sw.js');
// Lot 14 (L14-08) : les quatre nouveaux modules servis au navigateur sont mis en cache hors ligne.
assert.match(sw, /\.\/modules\/onboarding\.js/, 'modules/onboarding.js absent de la liste précachée de sw.js');
assert.match(sw, /\.\/modules\/share-link\.js/, 'modules/share-link.js absent de la liste précachée de sw.js');
assert.match(sw, /\.\/modules\/setting-sheet\.js/, 'modules/setting-sheet.js absent de la liste précachée de sw.js');
assert.match(sw, /\.\/modules\/share-ui\.js/, 'modules/share-ui.js absent de la liste précachée de sw.js');
// Lot 15 (L15-08) : les trois nouveaux modules du transfert QR sont mis en cache hors ligne.
assert.match(sw, /\.\/modules\/qr-code\.js/, 'modules/qr-code.js absent de la liste précachée de sw.js');
assert.match(sw, /\.\/modules\/qr-transfer\.js/, 'modules/qr-transfer.js absent de la liste précachée de sw.js');
assert.match(sw, /\.\/modules\/qr-ui\.js/, 'modules/qr-ui.js absent de la liste précachée de sw.js');
assert.match(sw, /const TRIAL = .*essai/, 'sw.js doit détecter le chemin d’essai');
assert.match(sw, /const CACHE = TRIAL \? `kalimati-essai-\$\{CACHE_VERSION\}` : `kalimati-\$\{CACHE_VERSION\}`/, 'sw.js doit choisir le cache selon le chemin');
assert.match(sw, /const AMAZIGH_VOICES = TRIAL \? 'kalimati-essai-amazigh-voices-' : 'kalimati-amazigh-voices-'/, 'sw.js doit isoler le préfixe des caches vocaux');
assert.match(sw, /!TRIAL && .*essai/, 'le worker principal doit ignorer le chemin d’essai');
assert.match(sw, /\.\/modules\/version\.js/, 'modules/version.js absent de la liste précachée de sw.js');
// Lot Pro (v10.68) : les modules du backend praticien et du super-admin sont servis hors ligne.
for (const file of ['pro-auth', 'pro-backend', 'pro-cabinet', 'admin-dashboard']) {
  assert.match(sw, new RegExp(`\\./modules/${file}\\.js`), `modules/${file}.js absent de la liste précachée de sw.js`);
}

// Lot L (v10.82) : un fichier cité deux fois fait échouer cache.addAll (InvalidStateError)
// et le navigateur supprime alors l'enregistrement du service worker : plus d'hors ligne.
// Cette vérification a été ajoutée après une fusion qui avait dupliqué 34 modules.
const filesLiteral = /const FILES = (\[[\s\S]*?\]);/.exec(sw);
assert.ok(filesLiteral, 'liste FILES introuvable dans sw.js');
const precacheFiles = Function(`return ${filesLiteral[1]}`)();
const precacheDoubles = [...new Set(precacheFiles.filter((file, index) => precacheFiles.indexOf(file) !== index))];
assert.deepEqual(precacheDoubles, [], `sw.js : fichiers précachés en double (cache.addAll échoue) : ${precacheDoubles.join(', ')}`);

// Tous les modules et toutes les feuilles de style, pas seulement ceux nommés plus haut : un fichier oublié = écran vide sans internet.
// lexique-import.js ne sert qu'aux outils (lexique-core.js le dit), jamais au téléphone.
const PAS_POUR_LE_TELEPHONE = ['./modules/lexique-import.js'];
const servis = ['modules', 'css'].flatMap((dossier) => fs.readdirSync(path.join(ROOT, dossier)).filter((f) => /\.(js|css)$/.test(f)).map((f) => `./${dossier}/${f}`));
assert.ok(servis.length > 250, 'les dossiers modules et css sont bien lus');
const precacheNus = new Set(precacheFiles.map((f) => f.split('?')[0]));
assert.deepEqual(servis.filter((f) => !precacheNus.has(f)), PAS_POUR_LE_TELEPHONE, 'fichiers absents de la liste hors ligne de sw.js');

const admin = read('modules/admin-beta.js');
assert.equal(/export const APP_VERSION = 'v/.test(admin), false, 'admin-beta.js doit importer APP_VERSION, pas le redéfinir');
assert.match(read('app.js'), /import \{ APP_VERSION \} from '\.\/modules\/version\.js'/);

const db = read('db.js');
assert.match(sw, /\.\/modules\/utterance-log\.js/, 'modules/utterance-log.js absent de la liste précachée de sw.js');
assert.match(sw, /\.\/modules\/measure-session\.js/, 'modules/measure-session.js absent de la liste précachée de sw.js');
assert.match(sw, /\.\/modules\/measure-session-view\.js/, 'modules/measure-session-view.js absent de la liste précachée de sw.js');
assert.match(sw, /\.\/modules\/print-grid\.js/, 'modules/print-grid.js absent de la liste précachée de sw.js');
assert.match(sw, /\.\/modules\/word-of-week\.js/, 'modules/word-of-week.js absent de la liste précachée de sw.js');
assert.match(sw, /\.\/contenu\/mot-semaine\.json/, 'contenu/mot-semaine.json absent de la liste précachée de sw.js');
assert.match(sw, /\.\/modules\/pause\.js/, 'modules/pause.js absent de la liste précachée de sw.js');
assert.match(db, /const DB_VERSION = 13;/, 'db.js doit déclarer DB_VERSION = 13');

const pkg = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));
assert.equal(pkg.type, 'module', 'package.json doit déclarer "type": "module"');
assert.equal(pkg.version, APP_VERSION.replace(/^v/, ''), `package.json doit être en version ${APP_VERSION}`);
assert.equal(lock.version, pkg.version, 'package-lock.json doit rester aligné sur package.json');
assert.equal(lock.packages[''].version, pkg.version, 'le paquet racine du lockfile doit rester aligné sur package.json');

console.log(`✅ Version cohérente : ${APP_VERSION} (cache ${CACHE_VERSION}).`);
