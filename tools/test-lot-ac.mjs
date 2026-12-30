#!/usr/bin/env node
// Lot AC (v10.97) — envoi à TestFlight, captures et fiche App Store, appli des stores sans « Bêta ».
// Tests sans navigateur ni téléphone : lecture des fichiers seulement.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const ok = (message) => console.log(`✅ ${message}`);

const FORBIDDEN = /soign|guéri|diagnosti|thérap|médicalement|validé médicalement|علاج|تشخيص|شفاء/i;

// L AC-01 : dans l'appli des stores, la boîte « Réglages parent » n'a ni sous-lien d'équipe ni « Bêta ».
// Lot 1 (11.18) : le site a maintenant la même boîte. Le retour « Bêta » reste à part, sur le site seulement.
const files = read('modules/admin-files.js');
assert.match(files, /import \{ isStoreApp \} from '\.\/store-app\.js';/);
const storeBox = files.slice(files.indexOf('export function parentBetaSettingsBox('), files.indexOf('// Formulaire « retour Bêta »'));
assert.ok(storeBox.length > 200, 'branche « appli des stores » trouvée dans la boîte parent');
const storeCode = storeBox.split('\n').filter((line) => !line.trim().startsWith('//')).join('\n');
assert.doesNotMatch(storeCode, /Bêta|bêta|WhatsApp|invitation|Équipe|generateTeamSubLink|addBetaFeedback|Setup Wizard/);
assert.match(storeCode, /isStoreApp\(\) \? null : retourBeta\(\)/, 'le retour « Bêta » ne s’ajoute jamais dans l’appli des stores');
assert.equal(files.match(/retourBeta\(\)/g).length, 2, 'le formulaire « Bêta » n’a qu’un seul point d’entrée');
assert.match(storeBox, /exportEncryptedBackup/);
ok('L AC-01 — sauvegarde chiffrée sans lien d’équipe ; retour « Bêta » absent de l’appli des stores');

// L AC-02 : l'assistant de bienvenue ne parle ni de Bêta ni de code d'invitation dans l'appli des stores.
assert.match(files, /export async function openSetupWizard\(\{ inviteCode = '', onDone, dryRun = false, permis = \(\) => true \} = \{\}\) \{\n  const store = isStoreApp\(\);/);
assert.match(files, /h\('h2', \{\}, '👋 Bienvenue dans Kalimati !'\)/);
// Lot 1 (11.18) : sur le site non plus. Plus forte qu'avant : aucun texte de l'assistant ne parle de Bêta ni de code d'invitation, nulle part.
const assistant = files.slice(files.indexOf('export async function openSetupWizard('), files.indexOf('// ---------- Sauvegarde & Restauration Chiffrée')).split('\n').filter((line) => !line.trim().startsWith('//')).join('\n');
assert.ok(assistant.length > 5000);
assert.doesNotMatch(assistant, /Bêta|bêta|code d.invitation/);
ok('L AC-02 — assistant de bienvenue sans « Bêta » ni code d’invitation, dans l’appli des stores et sur le site');

// L AC-03 : envoi à TestFlight sans soumission, aucune clé dans le dépôt.
const wf = read('.github/workflows/ios-testflight.yml');
const fast = read('mobile/fastlane/Fastfile');
assert.match(wf, /runs-on: macos-latest/);
assert.match(wf, /secrets\.ASC_KEY_ID/);
assert.match(wf, /secrets\.ASC_ISSUER_ID/);
assert.match(wf, /secrets\.ASC_KEY_P8/);
assert.match(wf, /npm test/);
assert.match(wf, /KALIMATI_BUILD_NUMBER: 1119\.\$\{\{ github\.run_number \}\}/);
assert.match(fast, /skip_submission: true/);
assert.match(fast, /distribute_external: false/);
assert.doesNotMatch(fast + wf, /submit_for_review|upload_to_app_store|deliver\(/);
assert.doesNotMatch(fast + wf, /-----BEGIN PRIVATE KEY-----\s*[A-Za-z0-9+/]{20}/, 'aucune clé privée écrite dans le dépôt');
// Tout le dépôt, pas seulement ces deux fichiers : ni clé collée dans un texte, ni fichier de clé ou de certificat.
const SAUTES = new Set(['node_modules', '.git', 'voix', 'playwright-report', 'test-results']);
const fichiers = (dossier) => fs.readdirSync(path.join(ROOT, dossier), { withFileTypes: true }).flatMap((e) => {
  const rel = dossier ? `${dossier}/${e.name}` : e.name;
  if (e.isDirectory()) return SAUTES.has(e.name) ? [] : fichiers(rel);
  return e.isFile() ? [rel] : [];
});
// Seulement ce qui est dans git : un fichier gardé à part sur l'ordinateur d'Aziz (.env, clé Android) ne fait pas crier le contrôle.
const depot = (() => {
  try {
    const suivis = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }).split('\0');
    return suivis.filter((rel) => rel && !/^voix\//.test(rel) && exists(rel));
  } catch { return fichiers(''); } // copie sans git : tous les fichiers du dossier
})();
assert.ok(depot.length > 300 && depot.includes('mobile/fastlane/Fastfile'), 'le dépôt est bien parcouru');
assert.deepEqual(depot.filter((rel) => /\.(p8|p12|pem|key|jks|keystore|mobileprovision|cer)$/i.test(rel)), [], 'aucun fichier de clé dans le dépôt');
const CLE_PRIVEE = /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----(?:\\n|\s)*[A-Za-z0-9+/]{20}/;
assert.ok(CLE_PRIVEE.test(`-----BEGIN ${'PRIVATE'} KEY-----\n${'A'.repeat(64)}`), 'le contrôle reconnaît une clé');
for (const rel of depot.filter((f) => /\.(m?js|cjs|json|ya?ml|md|txt|rb|sh|ts|html|css|sql|plist|xcprivacy|pbxproj|gradle|properties|xml|toml|log|env)$/i.test(f) || !/\.[^/]+$/.test(f) || /(^|\/)\.env/.test(f))) {
  assert.doesNotMatch(read(rel), CLE_PRIVEE, `clé privée écrite dans ${rel}`);
}
assert.match(read('mobile/fastlane/Appfile'), /ma\.kalimati\.app/);
assert.match(read('mobile/.gitignore'), /^build\/$/m);
ok('L AC-03 — TestFlight : machine Apple, 3 secrets d’Aziz, tests avant construction, aucune soumission');

// L AC-04 : captures aux tailles exigées par Apple, sans vraie photo d'enfant.
const shotsCfg = read('tools/store-shots/playwright.config.mjs');
assert.match(shotsCfg, /width: 430, height: 932 \}, deviceScaleFactor: 3/); // 1290 × 2796
assert.match(shotsCfg, /width: 1032, height: 1376 \}, deviceScaleFactor: 2/); // 2064 × 2752
const shotsSpec = read('tools/store-shots/shots.spec.mjs');
for (const name of ['01-accueil', '02-parler', '03-ma-journee', '04-emotions', '05-progres']) assert.ok(shotsSpec.includes(`'${name}'`));
assert.doesNotMatch(shotsSpec, /\.jpe?g|setInputFiles/i); // aucune image chargée de l’extérieur
assert.match(read('.github/workflows/captures-stores.yml'), /branche « captures-stores »/);
assert.match(read('.gitignore'), /^\/store-shots\/$/m);
ok('L AC-04 — captures iPhone 6,9 pouces et iPad 13 pouces, FR et AR, 5 écrans, branche captures-stores');

// L AC-05 : fiche App Store dans les limites d'Apple, sans mot médical.
const fiche = read('docs/stores/app-store-fiche.md');
const fields = {
  'Kalimati Autisme': 30,
  'كلماتي للتوحد': 30,
  'Images qui parlent, en darija': 30,
  'صور ناطقة بالدارجة والعربية': 30,
};
for (const [value, max] of Object.entries(fields)) {
  assert.ok(fiche.includes(value), `champ présent : ${value}`);
  assert.ok([...value].length <= max, `trop long : ${value}`);
}
// Les vrais champs du tableau : un texte plus long que la limite d'Apple est vu, même si le début n'a pas changé.
const lignes = [...fiche.matchAll(/^\| (Nom|Sous-titre|Mots-clés|Texte promotionnel) \| (\d+) \| (.+) \((\d+)\) \| (.+) \((\d+)\) \|$/gm)];
assert.deepEqual(lignes.map((l) => [l[1], Number(l[2])]), [['Nom', 30], ['Sous-titre', 30], ['Mots-clés', 100], ['Texte promotionnel', 170]], 'les 4 champs et leurs limites');
for (const [, champ, max, fr, longFr, ar, longAr] of lignes) {
  for (const [texte, annonce] of [[fr, longFr], [ar, longAr]]) {
    assert.ok([...texte].length <= Number(max), `${champ} trop long : ${[...texte].length} signes pour ${max}`);
    assert.equal([...texte].length, Number(annonce), `${champ} : longueur notée fausse pour « ${texte} »`);
  }
}
const kwFr = 'CAA,communication,non verbal,pictogramme,darija,arabe,orthophonie,TSA,parler,images,enfant,école';
assert.ok(fiche.includes(kwFr));
assert.ok(kwFr.length <= 100);
assert.doesNotMatch(kwFr, /, /);
assert.doesNotMatch(kwFr, /kalimati|autisme/i, 'les mots du nom ne se répètent pas');
const ficheBody = fiche.replace(/Règle : aucun mot[^\n]*\n/, '').replace(/does not give medical advice and does not diagnose anything/, '');
assert.doesNotMatch(ficheBody, FORBIDDEN);
assert.match(fiche, /Catégorie principale : \*\*Éducation\*\*/);
assert.match(fiche, /No account is needed/);
assert.match(fiche, /https:\/\/www\.kalimati\.ma\/confidentialite/);
assert.ok(exists('docs/stores/testflight.md'));
ok('L AC-05 — fiche App Store : nom, sous-titre, mots-clés dans les limites, aucun mot médical, notes pour Apple');

// L AC-06 : version 11.11 partout, test branché, compte rendu.
const { APP_VERSION, CACHE_VERSION } = await import(pathToFileURL(path.join(ROOT, 'modules/version.js')).href);
assert.equal(APP_VERSION, 'v11.19');
assert.equal(CACHE_VERSION, 'kalimati-v11-19');
assert.match(read('sw.js'), /const CACHE_VERSION = 'v11-19';/);
assert.equal(JSON.parse(read('package.json')).version, '11.19');
assert.equal(JSON.parse(read('mobile/package.json')).version, '11.1.0');
const pbx = read('mobile/ios/App/App.xcodeproj/project.pbxproj');
assert.equal((pbx.match(/MARKETING_VERSION = 11\.19;/g) || []).length, 2);
assert.equal((pbx.match(/CURRENT_PROJECT_VERSION = 1119;/g) || []).length, 2);
assert.match(read('mobile/android/app/build.gradle'), /versionCode 1119\n\s+versionName "11\.19"/);
assert.ok(JSON.parse(read('package.json')).scripts.test.includes('node tools/test-lot-ac.mjs'));
assert.ok(exists('docs/comptes-rendus/lot-AC.md'));
ok('L AC-06 — version 11.19 alignée (web, Android 1119, iOS 11.19 build 1119), test branché, compte rendu');
