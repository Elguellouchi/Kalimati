#!/usr/bin/env node
// Lot V (v10.95) — coque iOS / Android (Capacitor, dossier mobile/). Tests sans navigateur ni téléphone.
// Vérifie : le pont natif ne fait rien dans un navigateur ; dans l'appli, la voix et les fichiers passent
// par les plugins ; la coque garde la vie privée (pas de sauvegarde Google, permissions expliquées) ;
// l'application web reste sans dépendance ; versions alignées.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const ok = (message) => console.log(`✅ ${message}`);

// error-log.js lit parfois le navigateur : un décor minimal suffit pour importer le pont.
globalThis.window ??= globalThis;
const bridge = await import(pathToFileURL(path.join(ROOT, 'modules/native-bridge.js')).href);

// L V-01 : dans un navigateur (pas de window.Capacitor), rien ne change.
delete globalThis.Capacitor;
assert.equal(bridge.isNativeApp(), false);
assert.equal(bridge.nativePlatform(), 'web');
assert.equal(bridge.nativeTtsAvailable(), false);
assert.equal(await bridge.nativeSpeak('Bonjour'), false);
assert.equal(await bridge.nativeSaveFile(new Blob(['x'])), 'failed');
assert.equal(bridge.installNativeBridge(), false, 'aucun branchement dans un navigateur');
ok('L V-01 — dans un navigateur, le pont natif ne fait rien');

// L V-02 : dans l'appli, la voix passe par le plugin TextToSpeech, avec la bonne langue.
const calls = [];
globalThis.Capacitor = {
  isNativePlatform: () => true,
  getPlatform: () => 'android',
  isPluginAvailable: (name) => ['TextToSpeech', 'Filesystem', 'Share'].includes(name),
  nativePromise: async (plugin, method, options) => {
    calls.push({ plugin, method, options });
    if (plugin === 'Filesystem') return { uri: 'file:///cache/kalimati.json' };
    return {};
  },
};
assert.equal(bridge.isNativeApp(), true);
assert.equal(bridge.nativePlatform(), 'android');
assert.equal(await bridge.nativeSpeak('Manger', { lang: 'fr', tts: 'fr-FR', rate: 0.9 }), true);
assert.equal(calls[0].plugin, 'TextToSpeech');
assert.equal(calls[0].method, 'speak');
assert.equal(calls[0].options.text, 'Manger');
assert.equal(calls[0].options.lang, 'fr-FR');
assert.equal(calls[0].options.rate, 0.9);
assert.equal(await bridge.nativeSpeak('ناكل', { lang: 'dr' }), true);
assert.equal(calls[1].options.lang, 'ar-MA');
ok('L V-02 — voix du téléphone par le plugin, français et darija');

// L V-03 : un fichier part dans le cache de l'appli puis par la feuille de partage.
calls.length = 0;
globalThis.FileReader ??= class {
  readAsDataURL(blob) { blob.arrayBuffer().then((buffer) => { this.result = `data:application/json;base64,${Buffer.from(buffer).toString('base64')}`; this.onload(); }); }
};
const file = new File(['{"ok":true}'], 'kalimati sauvegarde/../x.json', { type: 'application/json' });
assert.equal(await bridge.nativeSaveFile(file), 'shared');
assert.equal(calls.length, 2, 'écrire puis partager, rien d’autre');
assert.equal(calls[0].plugin, 'Filesystem');
assert.equal(calls[0].method, 'writeFile');
assert.equal(calls[0].options.directory, 'CACHE', 'le fichier reste dans le cache privé de l’appli');
assert.match(calls[0].options.path, /^envoi-\d+-\d+\/kalimati-sauvegarde-\.\.-x\.json$/, 'nom de fichier nettoyé, dans un dossier à lui (02/01/2027 : un fichier déjà donné n’est plus jamais réécrit)');
assert.equal(Buffer.from(calls[0].options.data, 'base64').toString(), '{"ok":true}');
assert.equal(calls[1].plugin, 'Share');
assert.equal(calls[1].method, 'share');
assert.deepEqual(calls[1].options.files, ['file:///cache/kalimati.json']);
delete globalThis.Capacitor;
ok('L V-03 — sauvegarde et exports : cache privé puis feuille de partage');

// L V-04 : branchements dans l'application web.
const speech = read('speech.js');
assert.match(speech, /!\('speechSynthesis' in window\) && nativeTtsAvailable\(\)/, 'speak() doit passer au plugin quand la WebView n’a pas de voix');
assert.match(speech, /nativeStopSpeaking\(\)/);
assert.match(read('backup.js'), /if \(isNativeApp\(\)\) \{\n\s+const outcome = await nativeSaveFile\(file/);
assert.match(read('modules/app-update.js'), /if \(isNativeApp\(\)\) \{[\s\S]{0,200}unregister\(\)/, 'pas de cache hors ligne périmé dans l’appli des stores');
assert.match(read('modules/views.js'), /installNativeBridge\(\)/);
const bridgeSource = read('modules/native-bridge.js');
assert.doesNotMatch(bridgeSource, /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon/, 'le pont ne fait aucune requête');
assert.match(read('sw.js'), /\.\/modules\/native-bridge\.js/);
ok('L V-04 — voix, sauvegarde, mise à jour et exports branchés ; aucune requête');

// L V-05 : l'application web reste sans dépendance (règle AGENTS.md) ; la coque a les siennes.
const rootPkg = JSON.parse(read('package.json'));
assert.deepEqual(Object.keys(rootPkg.dependencies || {}), [], 'aucune dépendance d’exécution à la racine');
assert.deepEqual(Object.keys(rootPkg.devDependencies || {}), ['@playwright/test']);
const mobilePkg = JSON.parse(read('mobile/package.json'));
for (const name of ['@capacitor/core', '@capacitor/android', '@capacitor/ios', '@capacitor/filesystem', '@capacitor/share', '@capacitor-community/text-to-speech']) {
  assert.ok(mobilePkg.dependencies[name], `${name} manquant dans mobile/package.json`);
  assert.match(mobilePkg.dependencies[name], /^\d+\.\d+\.\d+$/, `${name} doit être figé à une version exacte`);
}
assert.ok(mobilePkg.devDependencies['@capacitor/cli']);
ok('L V-05 — racine sans dépendance, coque Capacitor 9 figée dans mobile/');

// L V-06 : configuration de la coque.
const config = JSON.parse(read('mobile/capacitor.config.json'));
assert.equal(config.appId, 'ma.kalimati.app');
assert.equal(config.appName, 'Kalimati');
assert.equal(config.webDir, 'www');
assert.equal(config.server?.url, undefined, 'l’appli embarque ses fichiers : aucune adresse distante');
assert.equal(config.android.webContentsDebuggingEnabled, false);
assert.equal(config.plugins.CapacitorHttp.enabled, false, 'les requêtes restent celles de la page (CSP)');
ok('L V-06 — fichiers embarqués, débogage coupé, pas de détour réseau');

// L V-07 : Android — pas de sauvegarde Google des données de l'enfant, permissions justifiées.
const manifest = read('mobile/android/app/src/main/AndroidManifest.xml');
assert.match(manifest, /android:allowBackup="false"/);
assert.match(manifest, /android:dataExtractionRules="@xml\/data_extraction_rules"/);
const regles = read('mobile/android/app/src/main/res/xml/data_extraction_rules.xml');
for (const bloc of ['cloud-backup', 'device-transfer']) {
  const contenu = regles.split(`<${bloc}>`)[1]?.split(`</${bloc}>`)[0] || '';
  for (const domaine of ['root', 'file', 'database', 'sharedpref', 'external']) assert.ok(contenu.includes(`<exclude domain="${domaine}"`), `${bloc} : « ${domaine} » doit être exclu`);
  assert.doesNotMatch(contenu, /<include/, `${bloc} : rien n’est ajouté`);
}
// La liste entière : une permission ajoutée plus tard doit être voulue, puis écrite ici.
const permissions = [...manifest.matchAll(/<uses-permission[^>]*android:name="([^"]+)"/g)].map((m) => m[1].replace('android.permission.', ''));
assert.deepEqual(permissions.sort(), ['CAMERA', 'INTERNET', 'MODIFY_AUDIO_SETTINGS', 'RECORD_AUDIO'], 'seules permissions demandées');
assert.doesNotMatch(manifest, /ACCESS_FINE_LOCATION|ACCESS_COARSE_LOCATION|READ_CONTACTS|AD_ID/, 'aucune permission de localisation, contacts ou publicité');
assert.match(manifest, /android.intent.action.TTS_SERVICE/);
const gradle = read('mobile/android/app/build.gradle');
assert.match(gradle, /versionName "11\.21"/);
assert.match(gradle, /versionCode 1121/);
ok('L V-07 — Android : pas de sauvegarde Google, permissions micro et caméra seulement, version 11.11');

// L V-08 : iOS — chaque permission est expliquée en français, version alignée.
const plist = read('mobile/ios/App/App/Info.plist');
for (const key of ['NSMicrophoneUsageDescription', 'NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription']) {
  assert.match(plist, new RegExp(`<key>${key}</key>\\s*<string>[^<]{20,}</string>`), `${key} doit être expliqué`);
}
const pbx = read('mobile/ios/App/App.xcodeproj/project.pbxproj');
assert.deepEqual(pbx.match(/MARKETING_VERSION = [^;]+;/g), Array(2).fill('MARKETING_VERSION = 11.21;'), 'la même version partout');
assert.deepEqual(pbx.match(/CURRENT_PROJECT_VERSION = [^;]+;/g), Array(2).fill('CURRENT_PROJECT_VERSION = 1121;'), 'le même numéro de fabrication partout');
assert.match(pbx, /PRODUCT_BUNDLE_IDENTIFIER = ma\.kalimati\.app;/);
ok('L V-08 — iOS : micro, caméra et photos expliqués, version 11.11');

// L V-09 : le dossier www est fabriqué depuis la même liste que le site publié, jamais commité.
const build = await import(pathToFileURL(path.join(ROOT, 'mobile/scripts/build-www.mjs')).href);
const lists = await build.webFileLists();
assert.ok(lists.files.includes('index.html') && lists.files.includes('app.js'));
assert.ok(lists.dirs.includes('modules') && lists.dirs.includes('voix'));
assert.match(read('mobile/.gitignore'), /^www\/$/m);
assert.equal(rootPkg.version, '11.21');
assert.ok(exists('.github/workflows/mobile.yml'), 'la fabrication Android et iOS tourne sur GitHub');
// Lot AL (A05-47) : dans l'appli des stores, toute la boîte (connexion et inscription) est remplacée par une note, avant tout le reste.
assert.match(read('modules/pro-cabinet.js'), /export function proCloudBox\(ctx\) \{\n\s+if \(isStoreApp\(\)\) return storeAppProNote\(\);/, 'pas de création de compte dans l’appli des stores');
assert.equal((read('modules/pro-cabinet.js').match(/proSignInBox\(/g) || []).length, 2, 'le formulaire de compte (écrit une fois) n’est dessiné qu’à un endroit, dans proCloudBox, après cette garde');
ok('L V-09 — www fabriqué depuis la liste du site, construction Android/iOS sur GitHub, pas d’inscription Espace Pro dans l’appli');

console.log('✅ Lot V : coque iOS / Android prête à construire, sans rien changer dans le navigateur.');
