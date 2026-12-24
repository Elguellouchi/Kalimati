#!/usr/bin/env node
// Lot AB (v10.96) — conformité App Store et Google Play. Tests sans navigateur ni téléphone.
// Vérifie : textes de l'appli des stores en 4 écritures, Mode équipe fermé dans l'appli, compteur coupé,
// Espace Pro remplacé par une note, lien vers la page de confidentialité, retour au toucher,
// fichier de confidentialité Apple, déclaration de chiffrement, briques natives, version 10.96.
// Dans un navigateur, rien ne change : chaque règle ne s'applique que dans la coque native.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const ok = (message) => console.log(`✅ ${message}`);
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

globalThis.window ??= globalThis;

const FORBIDDEN = /soign|guéri|diagnosti|thérap|médicalement|bientôt|prochainement|coming soon|علاج|تشخيص|قريبا|9riba/i;

// L AB-01 : textes de l'appli des stores, 4 écritures, sans mot médical ni promesse « bientôt ».
const store = await load('modules/store-app.js');
const variants = [
  store.storeAppTexts('fr'),
  store.storeAppTexts('ar'),
  store.storeAppTexts('dr', 'arabe'),
  store.storeAppTexts('dr', 'latin'),
];
assert.equal(new Set(variants).size, 4, 'quatre jeux de textes distincts');
for (const texts of variants) {
  assert.deepEqual(Object.keys(texts).sort(), ['counter', 'privacy', 'privacyNote', 'team']);
  for (const value of Object.values(texts)) {
    assert.ok(typeof value === 'string' && value.trim().length > 3);
    assert.doesNotMatch(value, FORBIDDEN, `mot interdit dans « ${value} »`);
  }
}
assert.equal(store.storeAppTexts('en'), store.storeAppTexts('fr'), 'langue non gérée : français');
assert.match(variants[1].team, /[\u0600-\u06FF]/);
assert.match(variants[2].team, /[\u0600-\u06FF]/);
assert.doesNotMatch(variants[3].team, /[\u0600-\u06FF]/, 'darija latine sans lettres arabes');
assert.deepEqual(store.storeLangFromHtml('ar-MA'), { lang: 'dr', script: 'arabe' });
assert.deepEqual(store.storeLangFromHtml('ar-Latn'), { lang: 'dr', script: 'latin' });
assert.equal(store.storeLangFromHtml('ar-SA').lang, 'ar');
assert.equal(store.storeLangFromHtml('fr-FR').lang, 'fr');
assert.equal(store.STORE_PRIVACY_URL, 'https://www.kalimati.ma/confidentialite');
assert.equal(store.STORE_PRIVACY_URL_AR, 'https://www.kalimati.ma/ar/confidentialite');
assert.doesNotMatch(read('modules/store-app.js'), /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|indexedDB/, 'aucune requête, aucun stockage');
ok('L AB-01 — textes de l’appli des stores en français, arabe, darija arabe et darija latine, sans mot interdit');

// L AB-02 : dans un navigateur, rien ne change ; dans l'appli des stores, le Mode équipe reste fermé.
delete globalThis.Capacitor;
assert.equal(store.isStoreApp(), false);
const policy = await load('modules/network-policy.js');
const nativeMock = (plugins = []) => {
  const calls = [];
  globalThis.Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => 'ios',
    isPluginAvailable: (name) => plugins.includes(name),
    nativePromise: async (plugin, method, options) => { calls.push({ plugin, method, options }); return {}; },
  };
  return calls;
};
nativeMock();
assert.equal(store.isStoreApp(), true);
assert.equal(await policy.setTeamMode(true), false, 'le Mode équipe ne s’allume pas dans l’appli des stores');
assert.equal(policy.isTeamMode(), false);
assert.throws(() => policy.requireTeamMode('la synchro'), /Mode Socle Clinique/);
delete globalThis.Capacitor;
// Dans un navigateur, l'adulte peut toujours l'allumer ; et un ancien « oui » gardé en mémoire ne compte pas dans l'appli des stores.
assert.equal(await policy.setTeamMode(true), true, 'navigateur : le Mode équipe s’allume comme avant');
assert.equal(policy.isTeamMode(), true);
assert.equal(policy.requireTeamMode('la synchro'), true);
nativeMock();
assert.equal(policy.isTeamMode(), false, 'appli des stores : fermé même si le choix était allumé');
assert.throws(() => policy.requireTeamMode('la synchro'), /Mode Socle Clinique/);
delete globalThis.Capacitor;
assert.equal(await policy.setTeamMode(false), false);
const policySource = read('modules/network-policy.js');
assert.match(policySource, /export const isTeamMode = \(\) => teamMode && !forcedOffline && !isNativeApp\(\);/);
for (const rel of ['modules/team-mode.js', 'modules/socle-clinic-screen.js', 'modules/network-screen.js']) {
  assert.match(read(rel), /isStoreApp\(\)/, `${rel} doit tenir compte de l’appli des stores`);
}
assert.match(read('modules/team-mode.js'), /teamChk\.disabled = true;/);
assert.match(read('modules/socle-clinic-screen.js'), /disabled: isStoreApp\(\) \? true : null/);
ok('L AB-02 — Mode équipe fermé dans l’appli des stores (règle + trois écrans), inchangé dans le navigateur');

// L AB-03 : le compteur anonyme ne part jamais de l'appli des stores.
const counter = read('modules/install-count.js');
assert.match(counter, /import \{ isNativeApp \} from '\.\/native-bridge\.js';/);
assert.match(counter, /if \(\(options\.native \?\? isNativeApp\(\)\) === true\) return false;/);
const contextFn = counter.slice(counter.indexOf('function contextAllowed'), counter.indexOf('function isOnline'));
assert.ok(contextFn.includes('isNativeApp()'), 'la garde est dans contextAllowed (avant toute écriture ou envoi)');
// La garde en vrai : même adresse, même téléphone ; seule l'appli des stores coupe le compteur.
const { compteurPossible } = await load('modules/install-count.js');
globalThis.location = { hostname: 'app.kalimati.ma', pathname: '/', search: '', hash: '', href: 'https://app.kalimati.ma/' };
assert.equal(compteurPossible(), true, 'navigateur : le compteur reste possible');
nativeMock();
assert.equal(compteurPossible(), false, 'appli des stores : aucun compteur');
delete globalThis.Capacitor;
delete globalThis.location;
assert.match(read('modules/network-screen.js'), /storeTexts\.counter/);
ok('L AB-03 — aucun compteur dans l’appli des stores, la carte Réseau le dit');

// L AB-04 : l'Espace Pro Cloud est remplacé par une note dans l'appli des stores.
const proCabinet = read('modules/pro-cabinet.js');
assert.match(proCabinet, /export function proCloudBox\(ctx\) \{\n\s+if \(isStoreApp\(\)\) return storeAppProNote\(\);/);
assert.match(proCabinet, /export function proRightsBox\(ctx, record\) \{\n\s+if \(isStoreApp\(\)\) return null;/);
assert.match(proCabinet, /storeTextsForPage\(\)\.team/);
ok('L AB-04 — Espace Pro Cloud : note dans l’appli des stores, cabinet local inchangé');

// L AB-05 : lien vers la page de confidentialité dans le menu adulte (Aide et confidentialité).
const hub = read('modules/parent-hub.js');
assert.match(hub, /function privacyLink\(\)/);
assert.match(hub, /href: STORE_PRIVACY_URL, target: '_blank', rel: 'noopener noreferrer'/);
const aideBlock = hub.slice(hub.indexOf('    aide: ['), hub.indexOf('  };', hub.indexOf('    aide: [')));
assert.ok(aideBlock.includes('privacyLink()'), 'le lien est dans la section « Aide et confidentialité »');
ok('L AB-05 — lien « Politique de confidentialité » dans le menu adulte, ouvert seulement sur toucher');

// L AB-06 : petit retour au toucher d'une carte, seulement dans l'appli, jamais en « mouvement réduit ».
const bridge = await load('modules/native-bridge.js');
assert.equal(bridge.nativeTapFeedback(), false, 'navigateur : rien');
let calls = nativeMock(['Haptics']);
assert.equal(bridge.nativeTapFeedback(), true);
assert.deepEqual(calls[0], { plugin: 'Haptics', method: 'impact', options: { style: 'LIGHT' } });
const savedDocument = globalThis.document;
globalThis.document = { documentElement: { classList: { contains: (name) => name === 'motion-reduced' } } };
calls = nativeMock(['Haptics']);
assert.equal(bridge.nativeTapFeedback(), false, 'mouvement réduit : pas de vibration');
assert.equal(calls.length, 0);
globalThis.document = savedDocument;
delete globalThis.Capacitor;
assert.match(read('modules/tap-engine.js'), /el\._tapFeedbackTimer = setTimeout\([^\n]+\n\s+nativeTapFeedback\(\);/);
ok('L AB-06 — retour au toucher léger dans l’appli, coupé en mouvement réduit, rien dans le navigateur');

// L AB-07 : iOS — fichier de confidentialité Apple, déclaration de chiffrement, architecture arm64.
const privacy = read('mobile/ios/App/App/PrivacyInfo.xcprivacy');
assert.match(privacy, /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
assert.match(privacy, /<key>NSPrivacyTrackingDomains<\/key>\s*<array\/>/);
assert.match(privacy, /<key>NSPrivacyCollectedDataTypes<\/key>\s*<array\/>/);
assert.match(privacy, /NSPrivacyAccessedAPICategoryUserDefaults<\/string>\s*<key>NSPrivacyAccessedAPITypeReasons<\/key>\s*<array>\s*<string>CA92\.1<\/string>/);
assert.match(privacy, /NSPrivacyAccessedAPICategoryFileTimestamp<\/string>\s*<key>NSPrivacyAccessedAPITypeReasons<\/key>\s*<array>\s*<string>C617\.1<\/string>/);
const pbx = read('mobile/ios/App/App.xcodeproj/project.pbxproj');
assert.match(pbx, /\/\* PrivacyInfo\.xcprivacy in Resources \*\/ = \{isa = PBXBuildFile;/);
assert.match(pbx, /\/\* PrivacyInfo\.xcprivacy \*\/ = \{isa = PBXFileReference; lastKnownFileType = text\.xml; path = PrivacyInfo\.xcprivacy;/);
assert.equal((pbx.match(/PrivacyInfo\.xcprivacy in Resources \*\/,/g) || []).length, 1, 'copié une fois dans l’appli');
assert.equal((pbx.match(/CURRENT_PROJECT_VERSION = 1109;/g) || []).length, 2, 'numéro de build 1109');
const plist = read('mobile/ios/App/App/Info.plist');
assert.match(plist, /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/);
assert.match(plist, /<key>UIRequiredDeviceCapabilities<\/key>\s*<array>\s*<string>arm64<\/string>/);
assert.doesNotMatch(plist, /armv7/);
assert.match(plist, /<key>UIViewControllerBasedStatusBarAppearance<\/key>\s*<true\/>/);
ok('L AB-07 — iOS : confidentialité Apple (aucun suivi, aucune donnée), chiffrement déclaré, arm64, build 1109');

// L AB-08 : briques natives gratuites (MIT) — barre d'état, écran de lancement, retour haptique.
const mobilePkg = JSON.parse(read('mobile/package.json'));
const natives = { '@capacitor/status-bar': '9.0.2', '@capacitor/splash-screen': '9.0.2', '@capacitor/haptics': '9.0.0' };
for (const [name, version] of Object.entries(natives)) {
  assert.equal(mobilePkg.dependencies[name], version, `${name} figé à ${version}`);
}
const rootPkg = JSON.parse(read('package.json'));
assert.deepEqual(Object.keys(rootPkg.dependencies || {}), [], 'l’application web reste sans dépendance');
const config = JSON.parse(read('mobile/capacitor.config.json'));
assert.equal(config.plugins.SplashScreen.launchAutoHide, true);
assert.equal(config.plugins.SplashScreen.showSpinner, false);
assert.equal(config.plugins.SplashScreen.backgroundColor, '#F7F5F0');
assert.equal(config.plugins.StatusBar.overlaysWebView, false);
assert.equal(config.server?.url, undefined, 'toujours des fichiers embarqués');
const spm = read('mobile/ios/App/CapApp-SPM/Package.swift');
const gradleSettings = read('mobile/android/capacitor.settings.gradle');
for (const [product, module] of [['CapacitorStatusBar', 'capacitor-status-bar'], ['CapacitorSplashScreen', 'capacitor-splash-screen'], ['CapacitorHaptics', 'capacitor-haptics']]) {
  assert.ok(spm.includes(`.product(name: "${product}"`), `${product} dans l’appli iOS`);
  assert.ok(gradleSettings.includes(`include ':${module}'`), `${module} dans l’appli Android`);
}
ok('L AB-08 — barre d’état, écran de lancement et retour haptique branchés sur iOS et Android');

// L AB-09 : version 11.09 alignée, fichier précaché, test branché.
const { APP_VERSION, CACHE_VERSION, TRIAL_CACHE_VERSION } = await load('modules/version.js');
assert.equal(APP_VERSION, 'v11.09');
assert.equal(CACHE_VERSION, 'kalimati-v11-09');
assert.equal(TRIAL_CACHE_VERSION, 'kalimati-essai-v11-09');
const sw = read('sw.js');
assert.match(sw, /const CACHE_VERSION = 'v11-09';/);
assert.ok(sw.includes("'./modules/store-app.js'"), 'store-app.js précaché');
assert.equal(rootPkg.version, '11.09');
assert.equal(mobilePkg.version, '11.1.0');
assert.match(read('mobile/android/app/build.gradle'), /versionCode 1109\n\s+versionName "11\.09"/);
assert.ok(rootPkg.scripts.test.includes('node tools/test-lot-ab.mjs'));
assert.ok(exists('docs/comptes-rendus/lot-AB.md'), 'compte rendu du lot');
assert.ok(read('app.js').split('\n').length < 700, 'app.js reste sous 700 lignes');
ok('L AB-09 — version 11.09 alignée (web, Android, iOS), store-app.js précaché, test branché');

console.log('✅ Lot AB : appli des stores conforme (confidentialité, chiffrement, Mode équipe fermé, briques natives), navigateur inchangé.');
