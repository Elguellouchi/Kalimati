// Lot L (v10.82) : contrôles sans navigateur du lot design « clair et calme ».
// 1. Les nouveaux fichiers servis au navigateur existent et entrent dans le précache.
// 2. Les nouveaux textes existent dans les 11 langues (jamais du français dans en/es/de/it/nl/pt/tr/zh).
// 3. Aucune couleur rouge dans les nouveaux CSS, et toutes les couleurs sont dans la palette expliquée.
// 4. La fiche « Sur moi » reste exclue du cloud, de l'OBF, du lien de partage et du QR.
// 5. La promesse de confidentialité du premier lancement est exacte (FR, darija, arabe).
// 6. package.json suit la version de l'application (modules/version.js).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_VERSION } from '../modules/version.js';
import { fauxServeur, fauxTelephone } from './sync-contexte.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

// ---------- 1. Fichiers du lot ----------
const NEW_MODULES = ['modules/kid-requests.js', 'modules/feelings.js', 'modules/about-me.js', 'modules/calm-sounds.js', 'modules/lot-l-i18n.js', 'modules/sky-banner.js'];
const NEW_CSS = ['css/lot-l-cartes.css', 'css/lot-l-coque.css', 'css/lot-l-parent.css'];
for (const file of [...NEW_MODULES, ...NEW_CSS]) assert.ok(exists(file), `${file} doit exister`);

const sw = read('sw.js');
for (const file of [...NEW_MODULES, ...NEW_CSS]) {
  assert.match(sw, new RegExp(`\\./${file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), `${file} doit être dans la liste de précache de sw.js`);
}
assert.doesNotMatch(sw, /\.\/decouvrir\//, 'la page publique Découvrir ne doit pas entrer dans le cache de l’application');

// ---------- 2. Textes dans les 11 langues ----------
const { LOT_L_TEXT, LOT_L_LANGS, lotLText } = await import(new URL('../modules/lot-l-i18n.js', import.meta.url).href);
assert.equal(LOT_L_LANGS.length, 11, 'les 11 langues de l’application doivent être couvertes');
for (const lang of LOT_L_LANGS) {
  for (const key of Object.keys(LOT_L_TEXT.fr)) {
    // Le texte propre à la langue : lotLText() rend le français quand il manque, et cacherait l'oubli.
    const value = LOT_L_TEXT[lang]?.[key];
    assert.ok(typeof value === 'string' && value.trim(), `${key} manque en ${lang}`);
    assert.equal(lotLText(key, lang), value, `${key} : l’écran doit montrer le texte ${lang}`);
    if (lang === 'ar' || lang === 'dr') assert.match(value, /[\u0621-\u064A]/, `${key} doit être écrit en lettres arabes en ${lang}`);
  }
}
// Jamais de texte français dans les huit fichiers de langue du monde : ici, nos clés sont
// toutes traduites, et les valeurs étrangères ne recopient pas le français.
for (const lang of ['en', 'es', 'de', 'it', 'nl', 'pt', 'tr', 'zh']) {
  for (const key of Object.keys(LOT_L_TEXT.fr)) {
    assert.notEqual(lotLText(key, lang), LOT_L_TEXT.fr[key], `${key} ne doit pas rester en français en ${lang}`);
  }
}

// ---------- 3. Zéro rouge + palette ----------
const hexToHsl = (hex) => {
  const m = hex.replace('#', '');
  const r = parseInt(m.slice(0, 2), 16) / 255;
  const g = parseInt(m.slice(2, 4), 16) / 255;
  const b = parseInt(m.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  return { h, s: (d ? d / (1 - Math.abs(2 * l - 1)) : 0) * 100, l: l * 100 };
};
const palette = read('docs/design/palette.md').toLowerCase();
const cssFiles = [...NEW_CSS, 'decouvrir/decouvrir.css'];
for (const file of cssFiles) {
  const css = read(file);
  // Écriture courte comprise (#F00) : elle échappait au contrôle.
  for (const hex of css.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g) || []) {
    const { h, s, l } = hexToHsl(hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex);
    const red = (h <= 18 || h >= 340) && s > 22 && l > 18 && l < 88;
    assert.ok(!red, `${file} ne doit pas contenir de rouge (${hex})`);
    assert.ok(palette.includes(hex.toLowerCase()), `${hex} de ${file} doit être expliqué dans docs/design/palette.md`);
  }
}

// ---------- 4. « Sur moi » ne sort jamais ----------
// Un fichier renommé fait échouer la lecture : avant, un fichier absent était sauté sans rien dire (setup-share.js n'existe pas).
for (const file of ['cloud-sync', 'cloud-cohort', 'sync-fusion', 'sync-lien', 'sync-chiffre', 'obf', 'obf-ui', 'share-link', 'share-ui', 'setting-sheet', 'qr-transfer', 'qr-ui']) {
  assert.doesNotMatch(read(`modules/${file}.js`), /about-?me/i, `modules/${file}.js ne doit pas préparer la fiche « Sur moi »`);
}
// Pour de vrai : une fausse fiche posée dans un faux téléphone n'est pas dans le paquet de synchro, même avec les photos.
const FICHE = { likes: 'FICHE-SUR-MOI-TEST' };
const telephone = await fauxTelephone(fauxServeur());
await telephone.db.setSetting('aboutMe', FICHE);
await telephone.db.setSetting('profile', { name: 'Essai' });
for (const includeMedia of [false, true]) {
  const paquet = JSON.stringify(await telephone.buildLocalSyncPayload({ includeMedia }));
  assert.ok(paquet.includes('kalimati-sync-v1') && !/FICHE-SUR-MOI-TEST|aboutMe/.test(paquet), 'la fiche « Sur moi » ne doit jamais partir par la synchro');
}
// La sauvegarde locale ne garde la fiche que si les photos sont incluses.
const { buildBackupFile } = await import('../backup.js');
const sauvegarde = async (includeMedia) => (await buildBackupFile({ cards: [], settings: { aboutMe: FICHE, lang: 'fr' }, includeMedia })).text();
assert.doesNotMatch(await sauvegarde(false), /FICHE-SUR-MOI-TEST|aboutMe/, 'sauvegarde sans photos : la fiche reste dans le téléphone');
assert.match(await sauvegarde(true), /FICHE-SUR-MOI-TEST/, 'sauvegarde avec photos : la fiche est gardée');

// ---------- 5. Promesse exacte du premier lancement ----------
const onboarding = read('modules/onboarding.js');
assert.ok(onboarding.includes('Les photos et la voix de votre enfant restent dans ce téléphone. Sans compte.'), 'phrase FR exacte attendue');
assert.ok(onboarding.includes('التصاور والصوت ديال ولدك كيبقاو فهاد التليفون. بلا حساب.'), 'phrase darija exacte attendue');
assert.ok(onboarding.includes('تبقى صور طفلك وصوته في هذا الهاتف. بدون حساب.'), 'phrase arabe exacte attendue');
assert.ok(!onboarding.includes('Aucune donnée ne quitte ce téléphone'), 'l’ancienne promesse inexacte doit avoir disparu');
assert.match(onboarding, /Commencer maintenant/, 'le bouton unique doit dire « Commencer maintenant »');

// ---------- 6. Version ----------
const pkg = JSON.parse(read('package.json'));
assert.equal(`v${pkg.version}`, APP_VERSION, 'package.json doit suivre la version de l’application');

console.log('✅ Lot L : fichiers, 11 langues, zéro rouge, palette, vie privée « Sur moi », promesse exacte et version vérifiés.');
