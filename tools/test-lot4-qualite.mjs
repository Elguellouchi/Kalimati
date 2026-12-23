// v10.42 — Lot 4 : découpage d'app.js, zéro mot de secours en français, voix sans langue forcée,
// photos et voix isolées par enfant.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
for (const name of ['Element', 'DocumentFragment', 'Document', 'HTMLElement']) if (!globalThis[name]) globalThis[name] = class {};

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const ok = (m) => console.log(`✓ ${m}`);
const { LANGS, hasWord, isAmazighLang } = await import('../modules/languages.js');
const { LOCALES } = await import('../modules/locales-data.js');
const { defaultCards } = await import('../data.js');
const { tx, TX_FR_KEYS } = await import('../modules/section-i18n.js');

// ---------- 4.1 Découpage ----------
const app = read('app.js');
const PARTS = { 'modules/strip-controller.js': 'createStripController', 'modules/views.js': 'createViews', 'modules/talk-tools.js': 'createTalkTools', 'modules/backup-ui.js': 'createBackupUi' };
for (const [file, factory] of Object.entries(PARTS)) {
  assert.match(read(file), new RegExp(`export function ${factory}\\(app\\)`), file);
  assert.match(app, new RegExp(`Object\\.assign\\(app, ${factory}\\(app\\)\\)`), `${factory} branché`);
}
for (const fn of ['renderTalk', 'renderStrip', 'setupParentBar', 'placeBoardView']) assert.doesNotMatch(app, new RegExp(`^(async )?function ${fn}\\b`, 'm'), `${fn} encore dans app.js`);
const appLines = app.split('\n').length;
assert.ok(appLines < 700, `app.js fait ${appLines} lignes`);
ok(`app.js = chef d’orchestre (${appLines} lignes) + 4 modules (bande, vues, outils adulte, sauvegarde)`);

// ---------- 4.2 Zéro mot de secours en français ----------
const cards = defaultCards();
const frUi = Object.keys(LOCALES.fr.ui);
// Mots identiques au français par nature (pas un oubli).
const SAME_ON_PURPOSE = new Set(['en:pauseTimer', 'de:pauseTimer', 'nl:levelBadge']);
// Amazigh : pas de traduction sans relecture par un natif (règle du projet). Liste tenue à jour :
// chaque nouveau menu s'y inscrit, chaque mot relu en retire une ligne.
// 08/12/2026 (lot J bis) : les six menus de l'écran Parler ajoutés par le lot J restent en attente
// du relecteur natif (talkHintIdle, talkHintAdult, talkHintWord, talkHintWords, gridEmpty, adultOptions).
// 11/12/2026 (lot I correction) : le verrou parent (adultMode, holdAdult3s) attend aussi le relecteur
// natif. Aucune traduction inventée : ces deux clés sortiront de la liste après relecture.
const AMAZIGH_TO_REVIEW = { ui: ['toiletTime', 'toiletDry', 'toiletAccident', 'toiletSnooze', 'talkHintIdle', 'talkHintAdult', 'talkHintWord', 'talkHintWords', 'gridEmpty', 'adultOptions', 'adultMode', 'holdAdult3s'], cards: ['c-personnes-sibling', 'c-personnes-therapist'] };
// Textes d'écran en amazigh : aucun n'est traduit aujourd'hui. Un texte ajouté doit d'abord être relu par un natif, puis écrit ici.
const AMAZIGH_TX_RELUS = [];
let amazighTx = 0;
for (const l of LANGS) {
  if (l.code === 'fr') continue;
  const ui = LOCALES[l.code]?.ui || {}; const latin = LOCALES[l.code]?.uiLatin || {};
  const missUi = frUi.filter((k) => !(k in ui) && !(k in latin));
  const missCards = cards.filter((c) => !hasWord(c, l.code)).map((c) => c.id);
  const missTx = TX_FR_KEYS.filter((k) => tx(k, l.code) === tx(k, 'fr') && !SAME_ON_PURPOSE.has(`${l.code}:${k}`));
  if (isAmazighLang(l.code)) {
    // Égalité dans les deux sens : un mot ajouté sans traduction, ou traduit sans être retiré de la liste, fait échouer le test.
    assert.deepEqual([...missUi].sort(), [...AMAZIGH_TO_REVIEW.ui].sort(), `${l.code} : liste des menus à relire`);
    assert.deepEqual([...missCards].sort(), [...AMAZIGH_TO_REVIEW.cards].sort(), `${l.code} : liste des cartes à relire`);
    amazighTx = Math.max(amazighTx, missTx.length);
    assert.deepEqual(TX_FR_KEYS.filter((k) => !missTx.includes(k)), AMAZIGH_TX_RELUS, `${l.code} : textes amazighs ajoutés sans être inscrits comme relus`);
    continue;
  }
  assert.deepEqual(missUi, [], `${l.code} : menus en français ${missUi}`);
  assert.deepEqual(missCards, [], `${l.code} : cartes en français ${missCards}`);
  assert.deepEqual(missTx, [], `${l.code} : textes en français ${missTx}`);
}
ok(`${LANGS.filter((l) => !isAmazighLang(l.code)).length} langues : 100 % des menus (${frUi.length}), des textes (${TX_FR_KEYS.length}) et des ${cards.length} cartes traduits`);
ok(`amazigh : ${AMAZIGH_TO_REVIEW.ui.length} menus, ${AMAZIGH_TO_REVIEW.cards.length} cartes et ${amazighTx} textes attendent un relecteur natif (liste figée)`);

// ---------- 4.2 Voix : jamais le français forcé sur un texte d'une autre langue ----------
// Seuls ces appels disent « fr » en dur, et leur texte est toujours français. Tout nouvel appel fait échouer le test.
// Lot AE (v10.99) : les textes d'écran ne forcent plus le français ; speak() cherche l'arabe en darija et en arabe.
const FR_ONLY = [
  ['speech.js', /speak\(natural, \{ lang: 'fr' \}\)/, 'phrase française accordée'],
  ['speech.js', /speak\(sentenceFr, \{ lang: 'fr' \}\)/, 'phrase française accordée'],
  ['modules/trace-sound.js', /speak\(said, \{ lang: 'fr', rate: 0\.75, enFrancais: true \}\)/, 'son de lettre française'],
  // Lot AL (A14-03) : une lettre latine du prénom écrit par le parent (« Adam ») n'a de nom qu'avec la voix française ; avant, elle était muette en darija.
  ['modules/ex-academic.js', /speak\(nomLettre\(letter\), \/\[A-Za-z.*\{ lang: 'fr', enFrancais: true \}/, 'nom de lettre latine'],
  // Lot AL (A15-50, A03-13) : la phrase que le parent a écrite dans son histoire ; avant, elle était muette en darija.
  ['modules/stories.js', /speak\(texte, PHRASES_DORIGINE\.has\(texte\) \? \{\} : \{ lang: 'fr', enFrancais: true \}\)/, 'phrase écrite par le parent'],
];
const files = ['app.js', 'speech.js', ...fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => f.endsWith('.js') && f !== 'locales-data.js').map((f) => `modules/${f}`)];
let forced = 0;
for (const f of files) {
  for (const line of read(f).split('\n')) {
    if (!/speak\(.*lang: ?'fr'/.test(line)) continue;
    forced += 1;
    assert.ok(FR_ONLY.some(([file, re]) => file === f && re.test(line)), `${f} : voix française forcée → ${line.trim().slice(0, 120)}`);
  }
}
assert.equal(forced, FR_ONLY.length);
assert.doesNotMatch(read('app.js'), /'بيت الما' : '[^']*' \}|state\.lang === 'ar' \? 'الحمام' : 'بيت الما'/, 'le mot Toilettes ne doit plus tomber en darija pour une autre langue');
assert.match(read('app.js'), /isExtraLang\(state\.lang\)\) speak\(cardSpeechText\(\{ id: 'c-besoins-toilettes'/);
assert.match(read('modules/ex-schedule.js'), /speak\(`Fini ! Maintenant : \$\{next\.fr\}`\)/, 'voix de routine : texte français, dit en arabe si besoin');
assert.match(read('modules/ex-schedule.js'), /if \(isExtraLang\(lang\)\) \{\s*if \(!next\) \{ speak\(tx\('allDone', lang\), \{ lang \}\)/);
ok(`voix : ${forced} appels en français, tous sur un texte français ; Toilettes et routines dites dans la langue choisie`);

// ---------- 4.3 Confidentialité : chaque enfant a ses photos, vidéos et voix ----------
const { dbNameFor, perChildKey } = await import('../modules/child-profiles.js');
assert.equal(dbNameFor('main'), 'kalimati');
assert.notEqual(dbNameFor('abc'), dbNameFor('xyz'));
assert.match(read('db.js'), /const DB_NAME = activeDbName\(\)/);
ok('une base par enfant : cartes, photos (visualKey), scènes, vidéos et journaux ne se croisent pas');
// Rien de personnel hors de la base de l'enfant : liste fermée des autres stockages.
// Lot I (v10.79) : trois clés d'affichage revues et bornées, aucune donnée d'enfant.
//   LARGE_TEXT_KEY et MOTION_SETTING_KEY : deux réglages de confort (« 1 » ou « 0 ») ;
//   THEME_MIGRATION_KEY : le marqueur de la migration de thème, écrit une seule fois.
const LOCAL_KEYS_OK = [/KalimatiStorage\.setItem\('kalimati-pb-open'/, /KalimatiStorage\.setItem\('kalimati_voices'/, /KalimatiStorage\.setItem\(THEME_KEY/, /KalimatiStorage\.setItem\(KEY,/,
  /KalimatiStorage\.setItem\(LARGE_TEXT_KEY/, /KalimatiStorage\.setItem\(MOTION_SETTING_KEY/, /KalimatiStorage\.setItem\(THEME_MIGRATION_KEY/,
  // Lot AL (A02-26) : copie de deux réglages d'affichage (code de langue, nombre de colonnes) pour le mode secours ; aucune donnée d'enfant.
  /const keep = \(name, value\) => .*KalimatiStorage\.setItem\(name, value\)/,
  // Lot AL (A04-08) : le compteur d'installations est compté une fois par téléphone, pas une fois par enfant. Quatre statuts et un refus, aucune donnée d'enfant.
  /const keepOnPhone = \(state\) => globalThis\.KalimatiStorage\.setItem\(PHONE_KEY, JSON\.stringify\(state\)\)/];
for (const f of files) {
  for (const line of read(f).split('\n')) {
    if (!/KalimatiStorage\.setItem\(/.test(line)) continue;
    assert.ok(LOCAL_KEYS_OK.some((re) => re.test(line)), `${f} : nouveau stockage local à vérifier → ${line.trim().slice(0, 120)}`);
  }
}
// Ces copies n'ont que deux noms possibles, tous deux propres à l'enfant.
assert.deepEqual([...read('modules/db-fallback.js').matchAll(/\bkeep\(([^,]+),/g)].map((m) => m[1]), ['perChildKey(LANG_COPY)', 'perChildKey(COLS_COPY)']);
assert.match(read('modules/rewards-kids.js'), /const KEY = perChildKey\('kalimati-rewards-v1'\)/);
assert.match(read('modules/voice-packs.js'), /parentCacheName = \(lang\) => perChildKey\(/);
assert.match(read('modules/child-profiles.js'), /n\.endsWith\(`:\$\{id\}`\)/);
assert.match(read('modules/child-profiles.js'), /const perChildKey = \(key\) => \(activeChildId\(\) === MAIN_ID \? key : `\$\{key\}:\$\{activeChildId\(\)\}`\)/);
assert.equal(perChildKey('kalimati-x'), 'kalimati-x', 'le premier enfant garde les noms d’origine');
for (const f of ['modules/talk-tools.js']) {
  const src = read(f);
  for (const key of ['sceneImageKey(', 'videoBlobKey(']) assert.ok(src.includes(`db.setSetting(${key}`), `${f} : ${key} doit rester dans la base de l’enfant`);
}
ok('étoiles, habits, voix du parent : propres à chaque enfant ; enlever un enfant efface aussi ses voix');

// ---------- 4.3 Métriques de qualité (LCode-17, Lot 17) ----------
const { analyze, dashboard } = await import('./quality-metrics.mjs');
const metrics = dashboard(analyze());
assert.ok(metrics.totalFunctions > 2500, `le code est bien lu (${metrics.totalFunctions} fonctions)`);
assert.deepEqual(metrics.filesOver800, [], `fichier > 800 lignes : ${metrics.filesOver800.join(', ')}`);
assert.deepEqual(metrics.deepFunctions, [], `imbrication > 4 : ${metrics.deepFunctions.join(', ')}`);
assert.equal(metrics.consoleCount, 0, `console.* restants : ${metrics.consoleCount}`);
assert.equal(metrics.emptyCatch, 0, `catch vides restants : ${metrics.emptyCatch}`);
ok(`métriques LCode-17 : 0 fichier > 800 l., 0 fonction imbriquée > 4, 0 console.*, 0 catch vide (${metrics.totalFunctions} fonctions analysées)`);
// Objectifs « verts » de l'annexe A6 : mesurés et publiés à chaque test, pour suivre la baisse.
console.log(`  (visé vert) modules > 400 l. : ${metrics.modulesOver400.length} · fonctions > 50 l. : ${metrics.functionsOver50} · fonctions > 40 l. : ${metrics.functionsOver40}`);
console.log('test-lot4-qualite : OK');
