// test-dessins-non-dits.mjs — aucun dessin n'est lu à voix haute (défaut trouvé par Aziz le 25/12/2026, sur son iPhone).
// « آه غلطت 🙈 » : le dessin collé au texte empêchait de trouver le son enregistré, et la voix du téléphone décrivait le singe.
// Un faux téléphone note tout ce que sa voix reçoit et tous les sons joués, avec la vraie liste des sons (voix/index.json).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const ok = (nom) => console.log(`✓ ${nom}`);
// Écrit ici sans reprendre la règle de l'application : si elle oublie un dessin, le contrôle le voit.
const DESSIN = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F000}-\u{1FAFF}\u{1F3FB}-\u{1F3FF}\u2190-\u21FF\u25A0-\u27BF\u2B00-\u2BFF\uFE0F\u20E3]/u;

const index = JSON.parse(read('voix/index.json'));
const parle = []; const joue = [];
const nom = (url) => decodeURIComponent(/voix\/(\w+\/.+)\.mp3/.exec(url)?.[1] || url);
class FauxSon {
  constructor(url) { this.url = url; this.duration = 0.02; this.readyState = 0; }
  play() { joue.push(nom(this.url)); setTimeout(() => { this.onplaying?.(); setTimeout(() => this.onended?.(), 1); }, 0); return Promise.resolve(); }
  pause() {}
}
const synth = { speaking: false, pending: false, resume() {}, cancel() {}, getVoices: () => [], addEventListener() {}, speak(u) { parle.push([u.lang.slice(0, 2), u.text]); setTimeout(() => u.onend?.(), 1); } };
Object.defineProperty(globalThis, 'window', { configurable: true, value: { speechSynthesis: synth, addEventListener() {} } });
globalThis.Audio = FauxSon;
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
globalThis.fetch = async () => ({ ok: true, json: async () => index });

const { setActiveLang } = await import('../modules/section-i18n.js');
const { setDarijaScript, isExtraLang, isAmazighLang } = await import('../modules/languages.js');
const { clinicT } = await import('../modules/clinic-i18n.js');
const { loadArabicTexts } = await import('../modules/texte-arabe.js');
const { setNomsProfil } = await import('../modules/morceaux-darija.js');
const { sansDessins } = await import('../modules/texte-dit.js');
const S = await import('../speech.js');
await loadArabicTexts(); await S.loadDefaultVoices();
const LANGUES = ['fr', 'dr', 'ar', 'en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh', 'shi', 'tzm', 'rif', 'zgh'];
// Rend ce que l'enfant entend : les sons enregistrés joués, puis ce que la voix du téléphone a reçu.
async function entendre(lang, faire) { setActiveLang(lang); parle.length = 0; joue.length = 0; await faire(); return { sons: [...joue], tel: parle.map(([, t]) => t), voix: parle.map(([l]) => l) }; }
const dire = (lang, texte, options = {}) => entendre(lang, () => S.speak(texte, options));

// 1) Le bouton d'Aziz : le son qu'il a validé, et rien de la voix du téléphone.
assert.equal(index.dr['dit-cc9e1702'], 'آه غلطت');
assert.deepEqual(await dire('dr', 'آه غلطت 🙈', { lang: 'dr' }), { sons: ['dr/dit-cc9e1702'], tel: [], voix: [] });
setDarijaScript('latin');
assert.deepEqual((await dire('dr', `${clinicT('quickOups', 'dr')} 🙈`, { lang: 'dr' })).sons, ['dr/dit-cc9e1702'], 'darija en lettres latines : le même son');
setDarijaScript('arabe');
ok('« آه غلطت 🙈 » joue le son validé dit-cc9e1702, en lettres arabes et en lettres latines');

// 2) Les mots rapides de Parler, dans toutes les langues, avec un dessin collé comme avant : le texte entier est dit, jamais le dessin.
for (const lang of LANGUES) for (const cle of ['quickWait', 'quickJoke', 'quickOups', 'askFeel', 'askWant', 'askWhere', 'askWhat']) {
  const texte = `${clinicT(cle, lang)} 🙈`;
  const { sons, tel } = await dire(lang, texte, { lang: isAmazighLang(lang) ? 'fr' : lang });
  assert.ok(sons.length + tel.length > 0, `${lang} ${cle} : muet`);
  for (const t of tel) assert.doesNotMatch(t, DESSIN, `${lang} ${cle} : « ${t} » donné à la voix du téléphone`);
  if (!sons.length) assert.equal(tel.join(' '), sansDessins(texte), `${lang} ${cle} : le texte entier`);
}
ok(`mots rapides de Parler en ${LANGUES.length} langues, avec un dessin collé : aucun dessin n'est lu`);

// 2 bis) À l'écran, le bouton pose son dessin devant le mot : le texte n'en porte pas un deuxième (« 🙈 آه غلطت 🙈 », vu par Aziz).
const vues = read('modules/views.js');
const boutons = [...vues.matchAll(/railChip\('([^']+)', '(\w+)'/g), ...vues.matchAll(/\['([^']+)', '(ask\w+)', '/g)].map((m) => [m[1], m[2]]);
assert.equal(boutons.length, 8, 'quatre mots rapides (« Oups » a deux places) et quatre questions');
const { setChildGender } = await import('../modules/genre-enfant.js');
for (const genre of ['boy', 'girl']) { await setChildGender(genre).catch(() => {}); /* pas de base ici : le choix reste en mémoire */ for (const ecriture of ['arabe', 'latin']) { setDarijaScript(ecriture); for (const lang of LANGUES) for (const [dessin, cle] of boutons) assert.doesNotMatch(clinicT(cle, lang), DESSIN, `${lang} ${cle} : « ${dessin} ${clinicT(cle, lang)} » montre deux dessins`); } }
setDarijaScript('arabe');
ok(`${new Set(boutons.map(([, cle]) => cle)).size} boutons de Parler en ${LANGUES.length} langues : un seul dessin, devant le mot`);

// 3) Un dessin n'importe où : au début, au milieu, à la fin, en plusieurs signes, drapeau, flèche, couleur de peau.
for (const d of ['🙈', '❤️', '👨‍👩‍👧', '🇲🇦', '👍🏽', '➡️', '→', '★', '✔️', '☀', '🏴󠁧󠁢󠁥󠁮󠁧󠁿']) for (const lang of ['fr', 'dr', 'ar', 'en']) for (const [avant, apres] of [['', ''], [' ', ''], ['', ' '], [' ', ' ']]) {
  const colle = `${avant}${d}${apres}`;
  for (const texte of [`${colle}Maman arrive`, `Maman${colle}arrive`, `Maman arrive${colle}`]) {
    const { tel } = await dire(lang, texte, { lang: 'fr', duParent: true });
    assert.deepEqual(tel, ['Maman arrive'], `${lang} « ${texte} »`);
  }
}
ok('un dessin au début, au milieu ou à la fin n’est jamais lu, et les mots restent entiers');

// 4) Le reste du texte ne change pas : chiffres, signes et lettres qui ne sont pas des dessins, et la langue de la voix.
for (const texte of ['Il fait 20° dehors.', 'سيدنا محمد ﷺ', 'ه\u200D', '3 + 2 = 5', 'n° 4', 'C’est à toi !', '¿Qué pasa?', '你好。', 'ⴰⵣⵓⵍ']) assert.equal(sansDessins(texte), texte);
assert.equal(sansDessins('3️⃣ pommes'), '3 pommes', 'le chiffre d’une touche reste');
assert.equal(sansDessins('Super 🎉 !'), 'Super !');
assert.equal(sansDessins(null), ''); assert.equal(sansDessins(4), '4');
assert.deepEqual(await dire('fr', '3 🍎'), { sons: [], tel: ['3'], voix: ['fr'] }, 'un nombre avec un dessin garde la voix française');
assert.deepEqual((await dire('en', '3 🍎')).voix, ['en']);
ok('degrés, formules, lettres liées et nombres gardés, avec la bonne voix');

// 5) Ce que la famille écrit : carte, étape, prénom. Avec un dessin, c'est dit pareil que sans.
const carte = (fr, ar) => ({ id: 'mot-ajoute', fr, ar, audios: {} });
assert.deepEqual((await entendre('dr', () => S.sayCard(carte('Pain 🍞', 'خبز 🍞'), 'dr'))), await entendre('dr', () => S.sayCard(carte('Pain', 'خبز'), 'dr')));
assert.equal(joue.length, 1, 'carte de la famille « خبز 🍞 » : la vraie voix');
assert.deepEqual((await entendre('fr', () => S.sayCard(carte('Pain 🍞', ''), 'fr'))).sons, ['fr/c-manger-pain']);
assert.deepEqual((await entendre('dr', () => S.sayCard(carte('Foot ⚽', ''), 'dr'))).tel, ['Foot']);
assert.deepEqual((await entendre('en', () => S.sayCard(carte('Foot ⚽', ''), 'en'))).tel, ['Foot']);
S.noterEtapesDuParent(['Aller au foot ⚽']); setNomsProfil(() => ['Zoubida', '🦁']);
for (const texte of ['Aller au foot ⚽', 'Aller au foot', 'Zoubida 🦁']) assert.deepEqual((await dire('dr', texte)).tel, [sansDessins(texte)], `darija : « ${texte} » écrit par la famille reste dit`);
assert.deepEqual((await dire('dr', 'برافو Zoubida 🦁')).tel, ['Zoubida']);
ok('cartes, étapes et prénoms écrits par la famille avec un dessin : dits comme sans dessin');

// 6) Les questions « ce texte a-t-il un son ? » ne s'arrêtent plus au dessin.
setActiveLang('dr');
assert.equal(S.aSaVoix('آه غلطت 🙈'), true); assert.equal(S.aSaVoix('🙈 آه غلطت'), true); assert.equal(S.aSaVoix('جملة ما مسجلاش 🙈'), false);
assert.match(S.defaultVoiceUrl(carte('Pain', 'خبز 🍞'), 'dr'), /voix\/dr\/.+\.mp3/);
ok('un jeu et une carte trouvent le son enregistré malgré le dessin');

// 7) Application Android : la page n'a pas de voix, c'est le téléphone qui parle. Même règle.
const recu = [];
delete window.speechSynthesis;
globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: (n) => n === 'TextToSpeech', nativePromise: async (plugin, methode, o) => { if (methode === 'speak') recu.push(o.text); } };
await dire('fr', 'Maman 🌸 arrive', { lang: 'fr' }); await dire('en', 'Oops, I made a mistake! 🙈', { lang: 'en' });
assert.deepEqual(recu, ['Maman arrive', 'Oops, I made a mistake!']);
delete globalThis.Capacitor; window.speechSynthesis = synth;
ok('application Android : pas de dessin non plus');

// 8) La mélodie de la voix (ex-ortho.js) parle au téléphone sans passer par speech.js : ses phrases n'ont pas de dessin.
const tons = [...read('modules/ex-ortho.js').match(/const TONES = \[([\s\S]*?)\];/)[1].matchAll(/text: '([^']+)'/g)].map((m) => m[1]);
assert.equal(tons.length, 3);
const { arabicText } = await import('../modules/ecran-arabe.js');
for (const t of tons) for (const lang of ['fr', 'dr', 'ar']) assert.doesNotMatch(arabicText(t, lang), DESSIN);
ok('la mélodie de la voix : trois phrases, sans dessin');
assert.ok(isExtraLang('en'));
process.exit(0);
