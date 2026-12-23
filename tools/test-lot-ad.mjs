#!/usr/bin/env node
// Lot AD (v10.98) — en darija, les jeux et les ateliers d'orthophonie disent chaque mot avec la voix de sa
// langue : plus de mot français (« facteur ») lu par la voix arabe, plus de consigne darija lue par la
// voix française. Tests sans navigateur : voix du téléphone simulée.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const ok = (msg) => console.log(`✅ ${msg}`);

const wl = await load('modules/word-lang.js');
const { GAME_WORDS_DR } = await load('modules/game-words-dr.js');
const { LEXIQUE } = await load('modules/lexique-data.js');
const { CATALOG } = await load('modules/catalog.js');
const gen = await load('tools/generer-mots-jeux-dr.mjs');

// L AD-01 : la voix suit l'écriture du texte.
assert.equal(wl.voiceLangFor('facteur', 'dr'), 'fr', 'mot français en darija : voix française');
assert.equal(wl.voiceLangFor('facteur', 'ar'), 'fr', 'mot français en arabe : voix française');
assert.equal(wl.voiceLangFor('لقى لي كيف كيف', 'fr'), 'ar', 'consigne en lettres arabes : voix arabe même sans langue donnée');
assert.equal(wl.voiceLangFor('لقى لي كيف كيف', 'dr'), 'ar');
assert.equal(wl.voiceLangFor('Hello', 'en'), 'en', 'les autres langues gardent leur voix');
assert.equal(wl.voiceLangFor('chèvre', 'fr'), 'fr');
assert.deepEqual(wl.scriptRuns('وري: facteur', 'dr'), [{ text: 'وري:', lang: 'ar' }, { text: 'facteur', lang: 'fr' }], 'texte mélangé dit en deux morceaux');
assert.deepEqual(wl.scriptRuns('عد 3 تفاحات', 'dr'), [{ text: 'عد 3 تفاحات', lang: 'ar' }], 'un chiffre ne coupe pas la phrase arabe');
assert.deepEqual(wl.scriptRuns('   ', 'dr'), []);
ok('L AD-01 — lettres arabes → voix arabe ; lettres latines en darija ou en arabe → voix française ; texte mélangé coupé en morceaux');

// L AD-02 : mots darija des jeux = mots du lexique existant, rien d'inventé, fichier à jour.
const corrections = gen.loadCorrections();
assert.equal(read('modules/game-words-dr.js'), gen.renderModule(gen.buildMap(LEXIQUE.words, corrections)), 'game-words-dr.js doit être régénéré (node tools/generer-mots-jeux-dr.mjs)');
assert.ok(corrections.length >= 40 && corrections.every((c) => c.source.startsWith('Aziz')), 'mots choisis par Aziz, sourcés');
const knownAr = new Set([...LEXIQUE.words.map((w) => w.drAr), ...corrections.map((c) => c.drAr)].filter(Boolean));
for (const [key, [ar]] of Object.entries(GAME_WORDS_DR)) assert.ok(knownAr.has(ar), `mot darija inventé pour « ${key} »`);
assert.equal(wl.darijaOf('coq').ar, 'فروج', 'le choix d’Aziz passe avant le lexique');
assert.equal(wl.darijaOf('poisson rouge').ar, 'حوتة', 'mot ajouté par Aziz');
assert.equal(wl.darijaOf('orange', 'orange').ar, 'ليمون', 'le fruit orange');
assert.equal(wl.darijaOf('orange', 'formes-orange').ar, 'ليموني', 'la couleur orange (choix d’Aziz)');
assert.equal(wl.displayWord('orange', 'dr', 'arabe', 'formes-orange'), 'ليموني');
assert.equal(wl.darijaOf('tableau').ar, 'صبورة', 'tableau de l’école');
assert.equal(wl.darijaOf('nuage').ar, 'سحابة');
assert.equal(wl.darijaOf('maîtresse').ar, 'أستاذة', 'féminin');
assert.deepEqual(wl.darijaOf('facteur'), { ar: 'فاكتور', lat: 'Faktour' });
assert.deepEqual(wl.darijaOf('Chèvre'), { ar: 'معزة', lat: 'm3za' }, 'majuscules et accents ignorés');
assert.equal(wl.darijaOf('verre').ar, 'كاس');
assert.equal(wl.darijaOf('orange').ar, 'ليمون', 'le fruit garde son mot (la couleur a sa propre entrée)');
assert.equal(wl.darijaOf('licorne'), null, 'mot absent : rien d’inventé');
assert.equal(wl.darijaOf('كاس'), null);
const covered = CATALOG.filter((c) => wl.darijaOf(c.fr)).length;
assert.ok(covered >= 300, `catalogue des jeux : ${covered} mots darija sur ${CATALOG.length}`);
ok(`L AD-02 — ${Object.keys(GAME_WORDS_DR).length} mots darija (lexique + ${corrections.length} choix d’Aziz, aucun inventé) ; catalogue des jeux couvert à ${covered}/${CATALOG.length}`);

// L AD-03 : mot montré et mot dit dans la langue de l'enfant.
assert.equal(wl.displayWord('facteur', 'dr', 'arabe'), 'فاكتور');
assert.equal(wl.displayWord('facteur', 'dr', 'latin'), 'Faktour');
assert.equal(wl.displayWord('facteur', 'fr', 'arabe'), 'facteur', 'en français rien ne change');
assert.equal(wl.displayWord('licorne', 'dr', 'arabe'), 'licorne', 'sans mot darija, le mot reste affiché');
assert.deepEqual(wl.spokenWord('verre', 'dr'), { text: 'كاس', lang: 'ar', translated: true, missing: false });
assert.deepEqual(wl.spokenWord('verre', 'fr'), { text: 'verre', lang: 'fr', translated: false, missing: false });
assert.deepEqual(wl.spokenWord('licorne', 'dr'), { text: 'licorne', lang: 'fr', translated: false, missing: true }, 'mot manquant : voix française, jamais la voix arabe');
assert.equal(wl.spokenWord('A', 'dr').missing, false, 'une lettre seule n’est pas un mot manquant');
assert.ok(wl.missingDarijaWords().includes('licorne'));
const b = wl.boardWords('dr', true);
assert.equal(b.label('verre'), 'كاس');
assert.equal(b.praise('pomme'), wl.darijaOf('pomme').ar);
assert.equal(b.spoken({ ar: 'الودن' }, 'Lwden'), 'الودن', 'un choix qui porte son mot arabe est dit tel quel');
const keepFr = wl.boardWords('dr', false);
assert.equal(keepFr.label('pain'), 'pain', 'paires minimales : le mot français reste');
assert.equal(keepFr.wordLang, 'fr');
ok('L AD-03 — en darija : « facteur » → « فاكتور » sous l’image et dit « فاكتور » ; mot manquant gardé en français, voix française');

// L AD-04 : speak() choisit la voix par l'écriture (voix du téléphone simulée).
const speech = await load('speech.js');
const spoken = [];
const VOICES = [{ lang: 'fr-FR', name: 'Thomas', localService: true }, { lang: 'ar-SA', name: 'Majed', localService: true }];
globalThis.window = globalThis.window || {};
globalThis.window.speechSynthesis = {
  speaking: false, pending: false, getVoices: () => VOICES, resume() {}, cancel() {}, addEventListener() {},
  speak(u) { spoken.push({ text: u.text, voice: u.voice ? u.voice.name : null, lang: u.lang }); setTimeout(() => u.onend && u.onend(), 0); },
};
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
const take = () => spoken.splice(0, spoken.length);
await speech.speak('facteur', { lang: 'dr' });
assert.deepEqual(take(), [{ text: 'facteur', voice: 'Thomas', lang: 'fr-FR' }], 'mot français en darija : voix française');
await speech.speak('لقى لي كيف كيف');
assert.deepEqual(take(), [{ text: 'لقى لي كيف كيف', voice: 'Majed', lang: 'ar-SA' }], 'consigne darija sans langue donnée : voix arabe');
await speech.speak('برافو', { lang: 'dr' });
assert.equal(take()[0].voice, 'Majed', 'darija : une voix arabe est choisie explicitement (pas de repli sur la voix française)');
await speech.speak('وري: facteur', { lang: 'dr' });
assert.deepEqual(take().map((u) => u.voice), ['Majed', 'Thomas'], 'phrase mélangée : chaque morceau a sa voix');
ok('L AD-04 — voix du téléphone : « facteur » en darija → voix française ; « لقى لي كيف كيف » → voix arabe ; phrase mélangée en deux voix');

// L AD-05 : mot cible du jeu (« Trouve le même ») dit en darija.
await speech.sayTargetWord('chevre', 'chèvre', 'dr', []);
assert.deepEqual(take(), [{ text: 'معزة', voice: 'Majed', lang: 'ar-SA' }], 'chèvre en darija : معزة, voix arabe');
await speech.sayTargetWord('chevre', 'chèvre', 'fr', []);
assert.deepEqual(take(), [{ text: 'chèvre', voice: 'Thomas', lang: 'fr-FR' }], 'en français : chèvre, voix française');
await speech.sayTargetWord('licorne', 'licorne', 'dr', []);
assert.equal(take()[0].voice, 'Thomas', 'mot sans darija : voix française, jamais la voix arabe');
const card = { id: 'c-metiers-facteur', fr: 'Facteur', ar: 'فاكتور', dr: 'Faktour', audios: {} };
assert.equal(speech.findCardForTarget('facteur', 'facteur', [card]), card, 'la carte « Facteur » est retrouvée depuis le mot du jeu « facteur »');
await speech.sayTargetWord('facteur', 'facteur', 'dr', [card]);
assert.deepEqual(take(), [{ text: 'فاكتور', voice: 'Majed', lang: 'ar-SA' }], 'carte retrouvée : sa darija est dite');
await speech.sayWordIn('verre', 'dr');
assert.equal(take()[0].text, 'كاس');
ok('L AD-05 — mot cible : « chèvre » → « معزة » en darija, « chèvre » en français ; carte « Facteur » retrouvée malgré la majuscule');

// L AD-06 : consignes avec un nom d'objet traduites en darija, jamais un prénom ni un mot à écrire.
const exI18n = await load('modules/ex-i18n.js');
assert.equal(exI18n.exTx('Montre : verre', 'dr'), 'وري: كاس');
assert.equal(exI18n.exTx('Écris le mot : chat', 'dr'), 'نكتبو الكلمة: chat', 'mot à écrire : il reste en français');
assert.equal(exI18n.exTx('Montre : verre', 'fr'), 'Montre : verre');
ok('L AD-06 — consigne « Montre : verre » → « وري: كاس » ; le mot à écrire reste tel quel');

// L AD-07 : branchements dans l'appli.
const widgets = read('modules/widgets.js');
assert.match(widgets, /import \{ boardWords, motDitDarija, stepIn \} from '\.\/word-lang\.js'/); // 11.07 (mot 13) : deux mots dits pareil ne sont jamais ensemble
assert.match(widgets, /words\.label\(choice\.label, choice\.targetId\)/, 'étiquettes des choix traduites');
assert.match(widgets, /words\.label\(String\(shownWord\), choice\.targetId \|\| targetId\)/, 'mot affiché après la bonne réponse traduit');
assert.match(widgets, /sayTargetWord\(errTargetId, String\(sayWord\), words\.wordLang, catalogCardsState\)/);
assert.match(widgets, /localizeWords = true/);
const ortho = read('modules/ex-ortho.js');
assert.match(ortho, /assessment: true, localizeWords: false, targetId: word\[0\]/, 'paires minimales françaises gardées en français');
assert.match(ortho, /const useArabic = \(lang\) => lang === 'dr' && arabicVoiceLikely\(\);/, 'darija tentée même si l’iPhone n’a pas encore donné ses voix');
assert.match(read('modules/ortho-path.js'), /spokenWord\(target\[0\], 'dr'\)/, 'parcours : mot darija du lexique');
assert.match(read('speech.js'), /const said = spokenWord\(word, lang\);/);
const sw = read('sw.js');
for (const f of ['word-key.js', 'word-lang.js', 'game-words-dr.js']) assert.ok(sw.includes(`'./modules/${f}'`), `${f} précaché`);
assert.ok(fs.existsSync(path.join(ROOT, 'docs/comptes-rendus/lot-AD.md')), 'compte rendu présent');
assert.match(read('package.json'), /tools\/test-lot-ad\.mjs/);
ok('L AD-07 — plateau de choix, ateliers d’orthophonie et parcours branchés ; fichiers précachés ; compte rendu');

// L AD-08 : voix enregistrées (Shimmer) des mots des jeux, faites sur le PC familial, jouées avant la voix du téléphone.
const prep = await load('tools/preparer-voix-jeux-dr.mjs');
const list = prep.buildList();
assert.equal(read('scripts/voix-openai/jeux-dr.json'), prep.renderList(list), 'jeux-dr.json doit être régénéré (node tools/preparer-voix-jeux-dr.mjs)');
assert.ok(list.mots.length >= 300, `${list.mots.length} mots à enregistrer`);
assert.deepEqual(list.mots.find((m) => m.id === 'jeu-formes-orange'), { id: 'jeu-formes-orange', fr: 'orange', texte: 'ليموني', latin: 'limouni' }, 'la couleur orange garde son mot');
assert.ok(list.mots.every((m) => /^jeu-[a-z0-9-]+$/.test(m.id) && knownAr.has(m.texte)), 'identifiants sûrs, aucun mot inventé');
const gen2 = read('scripts/voix-openai/gen-openai-voix.mjs');
assert.match(gen2, /--jeux/);
assert.match(gen2, /opt\('--voix', 'shimmer'\)/, 'voix Shimmer par défaut pour les jeux');
assert.ok(!/sk-[A-Za-z0-9_-]{10,}/.test(gen2), 'aucune clé dans le script (les clés d’aujourd’hui commencent par « sk-proj- »)');
const fakeMp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(2000, 1)]).toString('base64');
const { kept, skipped } = prep.unpack({ mots: {
  'jeu-chevre': { texte: 'معزة', mp3: fakeMp3 },
  'jeu-pomme': { texte: 'ancien mot', mp3: fakeMp3 },
  'jeu-banane': { texte: 'بنان', mp3: Buffer.from('pas un son').toString('base64') },
  '../sw': { texte: 'x', mp3: fakeMp3 },
} }, list);
assert.deepEqual(kept.map((k) => k.id), ['jeu-chevre'], 'seul le son au bon mot, vrai mp3, est gardé');
assert.deepEqual(skipped.sort(), ['../sw', 'jeu-banane', 'jeu-pomme'].sort());
globalThis.fetch = async () => new Response(JSON.stringify({ fr: {}, dr: { 'jeu-chevre': 'معزة' } }), { status: 200 });
await speech.loadDefaultVoices();
assert.equal(speech.defaultVoiceUrl({ id: 'jeu-chevre', fr: 'chèvre', ar: 'معزة' }, 'dr'), './voix/dr/jeu-chevre.mp3', 'son livré : il est joué');
assert.equal(speech.defaultVoiceUrl({ id: 'jeu-chevre', fr: 'chèvre', ar: 'عتروس' }, 'dr'), null, 'mot changé : pas de vieux son');
const shipped = Object.entries(JSON.parse(read('voix/index.json')).dr).filter(([id]) => id.startsWith('jeu-'));
const want = new Map(list.mots.map((m) => [m.id, m.texte]));
// 11.07 : ces sons disent le mot d'avant (Aziz, 23/12 : mots 6, 12, 13, 68, 87 et 92, réponse 8). Le texte des trois premiers sert encore ailleurs
// (poule, bouteille, « لعب » : il a joué) ; les autres attendent leur nouveau son. Liste fermée : ils ne sont jamais joués pour le mot d'aujourd'hui.
const MOT_D_AVANT = { 'jeu-courgette': 'قرعة', 'jeu-poulet': 'دجاجة', 'jeu-joues': 'لعب', 'jeu-shampoing': 'شامبو', 'jeu-couscous': 'كسكس', 'jeu-robinet': 'روبان', 'jeu-cheval': 'عاود' };
for (const [id, avant] of Object.entries(MOT_D_AVANT)) assert.ok(want.get(id) !== avant && Object.fromEntries(shipped)[id] === avant, `${id} est à jour : l'enlever de la liste`);
for (const [id, texte] of shipped) {
  assert.equal(MOT_D_AVANT[id] || want.get(id), texte, `voix ${id} : elle doit dire le mot actuel`);
  const file = path.join(ROOT, 'voix/dr', `${id}.mp3`);
  assert.ok(fs.existsSync(file) && fs.statSync(file).size > 1000, `voix ${id} : fichier présent`);
}
assert.ok(shipped.length >= 300, `${shipped.length} voix Shimmer livrées`);
const spch = read('speech.js');
assert.match(spch, /`jeu-\$\{targetId\}`/, 'le mot du jeu cherche sa voix « jeu-<id> »');
assert.match(spch, /if \(gameCard && !cardSaysIt\) return sayCard\(gameCard, lang\);/);
ok(`L AD-08 — ${shipped.length}/${list.mots.length} voix Shimmer livrées ; un son n'est gardé que s'il dit le mot actuel ; joué avant la voix du téléphone`);

// L AD-09 : puzzle — l'emoji n'est plus écrit sur un canvas (pièces vides sur iPhone, build 1099.7).
const vis = read('modules/ex-visual.js');
assert.ok(!/fillText/.test(vis), 'ex-visual : plus d’emoji écrit sur un canvas');
assert.match(vis, /pieceNode\(source, image, \{ c, r, pw, ph, width, height \}\)/);
assert.match(vis, /const preview = sceneNode\(source, 220, 150\);/);
const scene = read('modules/puzzle-scene.js');
assert.ok(!/fillText/.test(scene), 'puzzle-scene : emoji en SVG');
// Lot AE : le dessin (pictogramme du mot, sinon emoji) reste du SVG dans la page, fabriqué par images-jeux.js.
assert.match(scene, /gameSvg\(`<svg [\s\S]*drawMark\(emoji/);
assert.match(read('modules/images-jeux.js'), /<text x=[\s\S]*<image href=/);
assert.ok(read('sw.js').includes("'./modules/puzzle-scene.js'"), 'puzzle-scene.js précaché');
ok('L AD-09 — puzzle : le dessin (emoji) est fait en SVG dans la page, image et pièces ; la photo reste découpée sur canvas');

// L AD-10 : l'aide ne montre jamais la réponse dès l'ouverture : l'enfant a 3 s pour essayer.
const te = await load('modules/trial-engine.js');
assert.equal(te.FIRST_LOOK_MS, 3000);
assert.equal(te.helpDelayFor(te.defaultTrialState(), 'tout-neuf', { baseSec: 5, stage: 1 }), 3000, 'mot nouveau : main après 3 s');
assert.equal(te.helpDelayFor(te.defaultTrialState(), 'tout-neuf', { baseSec: 0, stage: 1 }), 3000, 'le moteur seul ; « pas d’aide » est géré par le plateau');
assert.match(read('modules/widgets.js'), /demoTimer = minuteurJeu\(playSilentDemo, Math\.max\(0, Number\(demoDelayMs\) \|\| 0\) \+ attenteAcces\(buttons\.length\)\)/, 'la démo attend aussi, contacteurs et regard compris (Lot AL, A10-06)');
assert.match(read('modules/widgets.js'), /demoDelayMs = FIRST_LOOK_MS/);
ok('L AD-10 — aide et démo : 3 s pour que l’enfant essaie avant de voir la réponse');

// L AD-11 : règle d'Aziz — en darija (lettres arabes), jamais un mot français dans une consigne ou une étape.
const rep = await load('modules/arabe-repli.js');
const ex2 = await load('modules/ex-i18n.js');
const content = await load('modules/content.js');
const noLatin = (t) => !rep.hasLatinWords(t);
assert.equal(ex2.exTx('Montre-moi quelque chose de la nature', 'dr'), 'وري لي شي حاجة من الطبيعة', 'capture d’Aziz : plus de « quelque chose de la nature »');
const cats = [...new Set(CATALOG.map((c) => c.catLabel))];
const { FUNCTIONS } = await load('modules/catalog.js');
const colors = [...new Set(CATALOG.map((c) => c.color).filter(Boolean))];
const asks = [
  ...cats.map((c) => `Montre-moi ${c}`),
  ...FUNCTIONS.map((f) => `Montre-moi ce qui ${f.label.toLowerCase()}`),
  ...colors.map((c) => `Montre-moi quelque chose de couleur ${c}`),
  ...colors.flatMap((c) => cats.map((k) => `Montre-moi ${k} de couleur ${c}`)),
  ...['dans la cuisine', 'dans la ferme', 'dans la savane', 'dehors', 'dans la chambre', 'dans la maison', 'dans la salle de bain', "à l'école"].map((p) => `Montre-moi ce qu'on trouve ${p}`),
  ...CATALOG.flatMap((c) => [`Montre le grand ${c.fr}`, `Montre le petit ${c.fr} sur fond rose`, `Montre : ${c.fr} derrière la boîte`]),
];
for (const a of asks) assert.ok(noLatin(ex2.exTx(a, 'dr')), `consigne mélangée : « ${a} » → « ${ex2.exTx(a, 'dr')} »`);
const steps = [...new Set(Object.values(content.SEQUENCES).flat().map((s) => s[1]))];
const sched = read('modules/ex-schedule.js');
const schedSteps = [...sched.slice(sched.indexOf('const WUDU'), sched.indexOf('const toilets')).matchAll(/\['[^']*', (['"])(.*?)\1\]/g)].map((m) => m[2]);
assert.ok(steps.length >= 40 && schedSteps.length >= 35, `étapes bien trouvées dans le code : ${steps.length} + ${schedSteps.length}`);
for (const st of [...steps, ...schedSteps]) {
  const extra = Object.values(content.SEQUENCES).flat().find((s) => s[1] === st)?.[2];
  assert.ok(noLatin(rep.stepWord(st, extra, 'dr', 'arabe')), `étape encore en français : « ${st} »`);
}
assert.equal(rep.stepWord('Baisser le pantalon', content.TOILET_STEPS[0], 'dr', 'arabe'), 'نهبط السروال', 'toilettes : la darija existante garde la main');
assert.equal(rep.stepWord('Prendre la cuillère', null, 'fr'), 'Prendre la cuillère', 'en français rien ne change');
assert.match(read('modules/ex-schedule.js'), /btn\(tx\('close', getActiveLang\(\)\), close, 'ghost'\)/, 'bouton « Fermer » traduit (سدي)');
assert.match(read('modules/calm.js'), /btn\(lotLText\('close', lang\), closeCalm/);
assert.ok(fs.existsSync(path.join(ROOT, 'docs/comptes-rendus/lot-AD-arabe-classique.md')), 'liste à relire par Aziz');
assert.ok(read('sw.js').includes("'./modules/arabe-repli.js'"), 'arabe-repli.js précaché');
ok(`L AD-11 — ${asks.length} consignes et ${steps.length + schedSteps.length} étapes sans mot français en darija (arabe classique à relire par Aziz)`);

console.log('\n🎉 test-lot-ad : OK (11 vérifications).');
