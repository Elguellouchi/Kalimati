#!/usr/bin/env node
// Lot U (v10.91) — démarrage et accueil par profil. Tests sans navigateur.
// Vérifie : profils connus, mémoire sûre du profil, textes complets en français, darija et arabe,
// départs propres à chaque profil, aucun réseau, le parent garde son démarrage à un seul bouton principal.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const ok = (message) => console.log(`✅ ${message}`);

// Stockage local factice, avec le même préfixe « essai- » que modules/storage.js.
const memory = new Map();
globalThis.KalimatiStorage = {
  getItem: (key) => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => { memory.set(key, String(value)); return true; },
};

const data = await import(pathToFileURL(path.join(ROOT, 'modules/profile-data.js')).href);
const {
  PROFILE_IDS, PROFILES, DEFAULT_PROFILE, USAGE_PROFILE_KEY, profileStrings, PROFILE_STRING_LANGS,
  readUsageProfile, writeUsageProfile, cleanProfileId, profileDestinations, defaultMeasurePlace,
} = data;

// L U-01 : quatre profils, le parent par défaut.
assert.deepEqual(PROFILE_IDS, ['parent', 'ortho', 'psy', 'ecole']);
assert.equal(DEFAULT_PROFILE, 'parent');
assert.equal(PROFILES.parent.pro, false);
for (const id of ['ortho', 'psy', 'ecole']) assert.equal(PROFILES[id].pro, true, `${id} doit être un profil professionnel`);
ok('L U-01 — quatre profils, parent par défaut');

// L U-02 : la mémoire du profil refuse les valeurs inconnues et retombe sur « parent ».
assert.equal(readUsageProfile(), 'parent', 'sans réglage, le profil est « parent »');
assert.equal(writeUsageProfile('pirate'), false, 'un profil inconnu ne doit jamais être écrit');
assert.equal(memory.size, 0);
assert.equal(writeUsageProfile('ortho'), true);
assert.equal(memory.get(USAGE_PROFILE_KEY), 'ortho');
assert.equal(readUsageProfile(), 'ortho');
memory.set(USAGE_PROFILE_KEY, '<script>');
assert.equal(readUsageProfile(), 'parent', 'une valeur abîmée retombe sur « parent »');
assert.equal(cleanProfileId(undefined), 'parent');
assert.equal(USAGE_PROFILE_KEY.startsWith('kalimati-'), false, 'la clé ne doit pas passer pour une installation (theme-boot.js)');
ok('L U-02 — mémoire du profil sûre, clé locale sans préfixe « kalimati- »');

// L U-03 : tous les textes existent dans les trois langues du démarrage.
const keys = Object.keys(profileStrings('fr'));
assert.deepEqual(PROFILE_STRING_LANGS, ['fr', 'dr', 'ar']);
for (const code of PROFILE_STRING_LANGS) {
  const strings = profileStrings(code);
  for (const key of keys) assert.ok(String(strings[key] || '').trim(), `texte « ${key} » vide en ${code}`);
  // profileStrings remplace un texte oublié par le français : un texte oublié se voit donc à ce qu'il est resté français.
  if (code !== 'fr') {
    const oublies = keys.filter((key) => strings[key] === profileStrings('fr')[key]);
    assert.deepEqual(oublies, [], `textes restés en français dans « ${code} »`);
  }
}
for (const id of PROFILE_IDS) {
  assert.ok(profileStrings('fr')[`name_${id}`], `nom du profil ${id}`);
  assert.ok(profileStrings('fr')[`sub_${id}`], `sous-titre du profil ${id}`);
}
const forbidden = /validé médicalement|soigne|diagnostic|thérapie/i;
for (const code of PROFILE_STRING_LANGS) {
  for (const value of Object.values(profileStrings(code))) assert.doesNotMatch(value, forbidden, `mot interdit : ${value}`);
}
ok('L U-03 — textes complets en français, darija et arabe, sans mot médical interdit');

// L U-04 : chaque profil professionnel a ses propres départs, avec un texte pour chacun.
const startsOf = (id) => profileDestinations(id).map((dest) => dest.id);
assert.deepEqual(startsOf('ortho'), ['cabinet', 'ateliers', 'grille']);
assert.deepEqual(startsOf('psy'), ['cabinet', 'suivi', 'grille']);
assert.deepEqual(startsOf('ecole'), ['grille', 'journee', 'seance']);
assert.deepEqual(startsOf('parent'), []);
for (const id of ['ortho', 'psy', 'ecole']) {
  for (const dest of profileDestinations(id)) {
    assert.ok(profileStrings('fr')[`dest_${dest.id}`], `texte du départ ${dest.id}`);
    assert.ok(profileStrings('fr')[`destNote_${dest.id}`], `note du départ ${dest.id}`);
    assert.ok(['cabinet', 'clinique', 'talk', 'progress', 'routines'].includes(dest.space), `espace inconnu : ${dest.space}`);
  }
}
assert.equal(profileDestinations('ortho').find((d) => d.id === 'cabinet').adult, true, 'le cabinet reste réservé aux adultes');
ok('L U-04 — départs propres à l’orthophoniste, au pédopsychiatre et à l’école');

// L U-05 : le lieu de séance habituel suit le profil ; le parent ne voit rien changer.
assert.equal(defaultMeasurePlace('ecole'), 'ecole');
assert.equal(defaultMeasurePlace('ortho'), 'cabinet');
assert.equal(defaultMeasurePlace('psy'), 'cabinet');
const measureView = read('modules/measure-session-view.js');
assert.match(measureView, /if \(usual !== 'parent'\) placeSelect\.value = defaultMeasurePlace\(usual\)/);
ok('L U-05 — lieu de séance choisi d’avance pour l’école et le cabinet');

// L U-06 : aucun réseau, aucun compte, aucune donnée d'enfant dans les modules du lot.
for (const file of ['modules/profile-data.js', 'modules/profile-journey.js']) {
  const source = read(file);
  assert.doesNotMatch(source, /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|supabase/i, `${file} ne doit faire aucune requête`);
  assert.doesNotMatch(source, /localStorage\./, `${file} passe par KalimatiStorage, jamais localStorage directement`);
}
ok('L U-06 — aucune requête réseau, stockage par KalimatiStorage');

// L U-07 : le parent garde son démarrage ; les professionnels passent par des boutons discrets.
const onboarding = read('modules/onboarding.js');
assert.match(onboarding, /app\.profileProRow\(\)/, 'l’encart doit proposer les profils professionnels');
const journey = read('modules/profile-journey.js');
assert.match(journey, /class: 'btn ghost profile-pro-btn'/, 'les boutons professionnels ne sont pas des boutons principaux');
const [debutRangee, finRangee] = [journey.indexOf('function proRow'), journey.indexOf('async function open')];
assert.ok(debutRangee >= 0 && finRangee > debutRangee, 'proRow puis open sont bien dans profile-journey.js');
assert.doesNotMatch(journey.slice(debutRangee, finRangee), /btn primary/);
assert.match(journey, /writeUsageProfile\(profileId\)/);
assert.match(journey, /db\.setSetting\(ONBOARDING_KEY, true\)/, 'le démarrage pro ferme l’encart du parent');
assert.match(journey, /data-step/);
ok('L U-07 — un seul bouton principal pour le parent, démarrage pro à part');

// L U-08 : branchements (accueil, mode adulte, précache) et app.js sous 700 lignes.
const views = read('modules/views.js');
assert.match(views, /installProfileJourney\(app\)/);
const home = read('modules/views-home.js');
assert.match(home, /app\.profileHomeStrip\?\.\(\)/);
assert.match(home, /app\.profileLine\?\.\(\)/);
const sw = read('sw.js');
for (const file of ['profile-data', 'profile-journey']) assert.match(sw, new RegExp(`\\./modules/${file}\\.js`));
const appLines = read('app.js').split('\n').length;
assert.ok(appLines < 700, `app.js fait ${appLines} lignes`);
assert.match(read('style.css'), /Lot U \(v10\.91\)/);
ok('L U-08 — accueil, ligne « Profil de cet appareil », précache hors ligne');

// L U-09 : changer de profil n'efface rien.
assert.doesNotMatch(journey, /deleteDatabase|\.clear\(|removeItem|putCards|deleteCard/, 'aucun effacement dans le changement de profil');
ok('L U-09 — changer de profil n’efface aucune donnée');

console.log('✅ Lot U : profils, démarrages, accueil et vie privée vérifiés.');
