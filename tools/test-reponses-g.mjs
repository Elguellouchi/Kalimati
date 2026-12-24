// test-reponses-g.mjs — 11.07, réponses d'Aziz 24, 25, 26 et 28 : l'application parle à une fille comme à un garçon.
//   24 : les consignes disent « nous » (« نختارو ») ; les émotions suivent l'enfant.     25 : au masculin pour un garçon (studio, quadrillage, histoires…).
//   26 : consignes des ateliers, forme neutre (« نلمسو », « نحبسو »).                    28 : arabe classique et autres langues, une forme neutre pour tous.
// La vraie application est ouverte dans Node (page-factice.mjs) : on lit les écrans et on écoute ce qui est dit.
// Usage : node tools/test-reponses-g.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EN_ATTENTE, enAttente } from './consignes-en-attente.mjs';
import { dodo, entendu, garder, lire, ouvrirLApplication } from './page-factice.mjs';

const M = (f) => import(`../modules/${f}.js`);
const app = await ouvrirLApplication({ lang: 'dr' });
const { aSaVoix, loadDefaultVoices } = await import('../speech.js');
await loadDefaultVoices();
const S = await M('section-i18n'); const L = await M('languages'); const G = await M('morphology'); const E = await M('section-i18n-emotions');
const X = await M('ex-i18n'); const C = await M('clinic-i18n'); const LL = await M('lot-l-i18n'); const T = await M('texte-arabe'); const content = await M('content');
const { GOALS } = await M('goals'); const { EMOTIONS } = await M('visuals'); const { feelingsChoices } = await M('feelings'); const { moodMeterView } = await M('mood-meter');
const { storiesView } = await M('stories'); const { CONSIGNES } = await M('atelier-demo'); const { TIPS } = await M('tips-cards'); const { FRIENDS } = await M('friends');
await T.loadArabicTexts();

const VALIDES = new Set(Object.values(JSON.parse(lire('tools/sons-valides.json'))).map(([t]) => t.replace(/[.!؟?:،…]/g, '').trim()));
// « وري وڭول الأجزاء ديال: … » : Aziz a accepté le son de ce début de phrase, le mot de la carte est dit ensuite.
const accepte = (texte) => { const nu = texte.replace(/[.!؟?:،…]/g, '').trim(); return VALIDES.has(nu) || [...VALIDES].some((v) => v.endsWith(' ديال') && nu.startsWith(`${v} `)); };
const langue = (code, script = 'arabe') => { L.setDarijaScript(script); S.setActiveLang(code); };
let ko = 0;
const essai = async (n, titre, faire) => {
  try { await faire(); console.log(`✅ Réponse ${n} — ${titre}`); } catch (e) { ko += 1; console.log(`❌ Réponse ${n} — ${titre}\n   ${String(e?.message || e).split('\n').slice(0, 12).join('\n   ')}`); }
};
const texteDe = (sel, vue) => vue.querySelectorAll(sel).map((n) => n.textContent.trim());

// ---------- 25. Les émotions suivent l'enfant ----------
const mots = (lang) => EMOTIONS.map((e) => E.motEmotion(e, lang));
const humeurs = (lang) => ['moodYellow', 'moodRed', 'moodGreen', 'moodBlue'].map((k) => S.tx(k, lang).replace(/^\P{L}+/u, ''));
const ronds = (lang) => texteDe('.feel-label', feelingsChoices(lang, { parent: true }));
const histoire = async (lang, id) => {
  const vue = storiesView({ isParent: () => false, lang: () => lang, onCleanup() {} }); document.body.append(vue);
  for (let i = 0; i < 60 && !vue.querySelector('.section-tile'); i += 1) await dodo(20);
  const titres = (await M('stories')).DEFAULT_STORIES().map((s) => s.id);
  vue.querySelectorAll('.section-tile')[titres.indexOf(id)].click(); await dodo(20);
  const pages = [];
  for (let i = 0; i < 12; i += 1) {
    pages.push(vue.querySelector('.story-page').querySelector('.label').textContent);
    const suite = vue.querySelectorAll('button').find((b) => b.textContent === S.tx('nextPage', lang)); if (!suite) break;
    suite.click(); await dodo(10);
  }
  vue.remove(); return pages;
};
const MOTS_FILLE = ['فرحانة', 'حزينة', 'مقلقة', 'خايفة', 'عيانة', 'هادية', 'كيضرني', 'فخورة'];
const MOTS_GARCON = ['فرحان', 'حزين', 'مقلق', 'خايف', 'عيان', 'هادي', 'كيضرني', 'فخور'];

await essai(25, 'sans réponse du parent, chaque écran garde sa forme d’avant', async () => {
  assert.equal(G.childGenderKnown(), false);
  langue('dr'); assert.deepEqual(mots('dr'), MOTS_FILLE); assert.deepEqual(ronds('dr'), ['فرحان', 'حزين', 'مقلق', 'خايف', 'عيان']); assert.equal(S.tx('childPlaceholder', 'dr'), 'ولدي');
  assert.deepEqual(humeurs('dr'), ['فايقة ومزيانة', 'فايقة ومقلقة', 'مرتاحة ومزيانة', 'عيانة وحزينة']);
  langue('fr'); assert.equal((await histoire('fr', 'docteur')).at(-1), 'C’est fini ! Je suis fière de moi.'); assert.deepEqual(ronds('fr'), ['Content', 'Triste', 'En colère', 'Peur', 'Fatigué']);
});
for (const [genre, dr, humeur, latin, fr, bravo, enfant] of [
  ['boy', MOTS_GARCON, ['فايق ومزيان', 'فايق ومقلق', 'مرتاح ومزيان', 'عيان وحزين'], ['Fer7an', 'Hazine', 'Mqele9', 'Khayef', '3yan', 'Hadi', 'Kayderni', 'Fakhour'], ['Réveillé et bien', 'Réveillé et énervé', 'Posé et bien', 'Fatigué et triste'], 'fier', 'ولدي'],
  ['girl', MOTS_FILLE, ['فايقة ومزيانة', 'فايقة ومقلقة', 'مرتاحة ومزيانة', 'عيانة وحزينة'], ['Fer7ana', 'Hazina', 'Mqel9a', 'Khayfa', '3yana', 'Hadya', 'Kayderni', 'Fakhoura'], ['Réveillée et bien', 'Réveillée et énervée', 'Posée et bien', 'Fatiguée et triste'], 'fière', 'بنتي'],
]) await essai(25, genre === 'boy' ? 'un garçon : tout au masculin' : 'une fille : tout au féminin', async () => {
  await G.setChildGender(genre);
  langue('dr'); assert.deepEqual(mots('dr'), dr, 'studio et quadrillage'); assert.deepEqual(humeurs('dr'), humeur); assert.equal(S.tx('childPlaceholder', 'dr'), enfant);
  assert.deepEqual(ronds('dr'), dr.slice(0, 5), 'les ronds de « Je me sens »');
  const cases = moodMeterView({ lang: 'dr' }, { wordOf: (e) => E.motEmotion(e, 'dr') }); assert.deepEqual(texteDe('.mood-name', cases).map((t) => t.replace(/^\P{L}+/u, '')), humeur);
  for (const mot of dr.filter((m) => m !== 'هادية')) assert.ok(aSaVoix(mot), `${mot} : dit par un son enregistré`);
  langue('dr', 'latin'); assert.deepEqual(mots('dr'), latin, 'lettres latines');
  langue('fr'); assert.deepEqual(humeurs('fr'), fr); assert.equal(ronds('fr')[0], genre === 'boy' ? 'Content' : 'Contente'); assert.equal(C.clinicT('lifeSlot2', 'fr'), genre === 'boy' ? 'Où je suis allé' : 'Où je suis allée');
  assert.equal((await histoire('fr', 'docteur')).at(-1), `C’est fini ! Je suis ${bravo} de moi.`); assert.match((await histoire('fr', 'fratrie_jeu'))[1], genre === 'boy' ? /^Chacun son/ : /^Chacune son/);
  langue('ar'); assert.equal(ronds('ar')[0], genre === 'boy' ? 'سعيد' : 'سعيدة'); langue('es'); assert.equal(ronds('es')[4], genre === 'boy' ? 'Cansado' : 'Cansada');
});
await essai(25, 'la phrase du parent et ce qui est rangé dans le téléphone ne changent pas', async () => {
  const rangee = [{ id: 'docteur', emoji: '🩺', title: 'Chez le docteur', pages: [{ emoji: '⭐', text: 'Je suis fière de moi et de papa.', dr: '' }, { emoji: '🌟', text: 'C’est fini ! Je suis fière de moi.', dr: 'Salina! Ana fer7ana.' }] }];
  garder('stories', structuredClone(rangee)); await G.setChildGender('boy'); langue('fr');
  assert.deepEqual(await histoire('fr', 'docteur'), ['Je suis fière de moi et de papa.', 'C’est fini ! Je suis fier de moi.']);
  langue('dr'); entendu.length = 0; assert.equal((await histoire('dr', 'docteur')).at(-1), 'Salina! Bravo 3liya!', 'une histoire déjà rangée montre la phrase d’aujourd’hui'); await dodo(300);
  assert.ok(entendu.some((e) => /سالينا|برافو عليا/.test(e.texte)), `la phrase est dite en darija (${entendu.map((e) => e.texte).join(' | ')})`);
  assert.deepEqual((await import('./page-factice.mjs')).regle('stories'), rangee, 'rien n’est réécrit');
  garder('stories', undefined);
});

await essai('24 et 28', 'les textes qui attendent leur son : liste fermée, chacun vraiment utilisé, aucun déjà enregistré', () => {
  const code = ['atelier-demo', 'content', 'contenu-arabe', 'ex-academic', 'ex-hygiene', 'ex-i18n', 'ex-online', 'ex-schedule', 'friends', 'phrases-darija', 'schedule-changements', 'section-i18n', 'section-i18n-dr-ar', ...Array.from({ length: 11 }, (_, i) => `textes-ar-${i + 1}`)]
    .map((f) => lire(`modules/${f}.js`)).join('\n').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[.,!?:;«»…،؛؟"()]/g, ' ').replace(/\s+/g, ' ');
  const sons = new Set(Object.values(JSON.parse(lire('voix/index.json')).dr));
  assert.equal(new Set(EN_ATTENTE).size, EN_ATTENTE.length); assert.deepEqual(EN_ATTENTE.filter((t) => !code.includes(t)), [], 'textes de la liste que l’application ne montre plus');
  assert.deepEqual(EN_ATTENTE.filter((t) => sons.has(t)), [], 'sons arrivés : retirer la ligne de tools/voix-en-fabrication.json');
});

// ---------- 24, 26, 28. Tout ce que l'application peut dire ou écrire, par langue ----------
const source = lire('modules/section-i18n.js'); const bloc = source.slice(source.indexOf('const EX_UI_FR'), source.indexOf('const EX_UI_DR_LATIN'));
const EX_UI = [...bloc.matchAll(/^\s+(\w+): ['`]/gm)].map((m) => m[1]);
const PAIRES = []; for (let i = 1; i <= 11; i += 1) PAIRES.push(...(await M(`textes-ar-${i}`)).TEXTES);
const MODELES = ['Compte les pommes', 'Compte seulement les pommes', 'Touche « pomme », puis « chat »', "Montre d'abord l'image « pomme », puis « chat »", 'Montre : pomme', 'Montre-moi pomme', 'Trouve pomme', 'Fais comme moi : chat', 'Montre et dis les parties : chat', 'Regarde bien 3 secondes', 'Tu veux pomme ?'];
function toutDit(lang) {
  const out = [];
  for (const k of [...S.TX_FR_KEYS, ...EX_UI]) out.push(S.tx(k, lang));
  for (const k of Object.keys(C.CLINIC_FR)) out.push(C.clinicT(k, lang));
  for (const g of GOALS) if (g.id !== 'C.10') out.push(S.goalTitle(g, lang)); // C.10 : comprendre il / elle / ils
  for (const s of content.SITUATIONS) out.push(S.situationLabel(s, lang));
  for (const id of ['docteur', 'coiffeur', 'courses', 'bruit', 'ecole_inclusion', 'fratrie_jeu']) out.push(S.storyLabel({ id, title: id }, lang));
  for (const k of ['feelSub', 'readAloud', 'feelTitle']) out.push(LL.lotLText(k, lang));
  for (const k of [...Object.keys(X.EX_TABLES.DICT), ...MODELES]) out.push(X.exTx(k, lang));
  const ecrit = lang === 'dr' ? (L.getDarijaScript() === 'latin' ? 'dr' : 'dra') : lang;
  for (const v of Object.values(X.EX_TABLES.INSTRUCTION_VARIANTS)) for (const un of [v.short, v.normal, ...v.long]) if (un[ecrit]) out.push(un[ecrit]);
  return out.map(String);
}
const mot = (liste) => new RegExp(`(?<![\\p{L}\\p{M}])(?:و|ف|ثم )?(?:${liste})(?![\\p{L}\\p{M}])`, 'u');
const FILLE = mot('اختاري|ختاري|شوفي|ديري|كبسي|المسي|لمسي|قيسي|حطي|سمعي|اسمعي|استمعي|قولي|ڭولي|عاودي|جربي|سولي|خودي|هزي|سدي|حلي|بداي|ابدئي|بدلي|كتبي|اكتبي|رسمي|ارسمي|قراي|حسبي|عدي|نفخي|انفخي|جلسي|نوضي|غسلي|دخلي|طلبي|حبسي|انتظري|انظري|ابحثي|ضعي|خذي|أعيديها|افتحي|التقطي|تابعي|توقفي|فرقعي|تكلمي|استكشفي|قومي|أعطي|أريني|وحدها|محتاجة|طاحت|وقعت|تشعرين|تريدين|تعرفين|تنتهين|تحتاجينها|لتسمعي|لتسمعيها|لتقوليها|اسمها|أختها|أدواتها|ثيابها|منتبهة|غضبانة|قلبي');
const GARCON_AR = mot('أرني|اعثر|انظر|المس|اضغط|ابحث|افعل|اختر|اكتب|اقرأ|استمع|اسمع|انسخ|ضع|رتب|رتّب|قلد|اسحب|اسأل|اعرض|احسب|عد|ابدأ|توقفي|صنف|راقب|أكمل|أعدها|خذ');
const GARCON_DR = mot('شوف|دير|حط|سمع|قول|ڭول|عاود|جرب|ختار|كبس|قيس|كتب|رسم|قرا|حسب|عد|نفخ|رتب|قلب|لقى|رجع|رجعهم|كمل|جر|دخل|بحالي|بحال مني|نتا');
// « قلبي » : aussi « mon cœur ». « كمل » : « le puzzle est fini ». « رسم » : « un dessin ».
const PAS_UNE_CONSIGNE = /وضع (?:الوالدين|علامة|الصدى|المائدة)|بحال قلبي|يشبه قلبي|وقلبي|البازل كمل|تعذّر|النجاح|عد من /;
const parleAUnSeul = (texte, ...regles) => !PAS_UNE_CONSIGNE.test(texte) && regles.some((r) => r.test(texte));

await essai('24 et 26', 'darija : « nous » pour tous ; une phrase d’avant ne reste que si Aziz a accepté son son', () => {
  langue('dr'); const restes = new Set(toutDit('dr').filter((t) => parleAUnSeul(t, FILLE, GARCON_DR)));
  for (const t of restes) assert.ok(accepte(t), `« ${t} » parle à un seul genre, et Aziz n’a pas accepté ce son`);
  const { ui, atelier } = { ui: (k) => S.tx(k, 'dr'), atelier: (k) => C.clinicT(k, 'dr') };
  assert.equal(ui('exSortBoxes'), 'نحطو كل تصويرة ف الصندوق المقاد.', 'B.5 et B.6'); assert.match(atelier('stop'), /نحبسو/); assert.match(atelier('cardsHint'), /^نلمسو/); assert.match(ui('countHint'), /^نلمسو/);
  assert.match(CONSIGNES.miroir.dr, /^نختارو/); assert.equal(X.exTx('Compte les pommes', 'dr').split(' ')[0], 'نحسبو');
  langue('dr', 'latin'); const latins = toutDit('dr').filter((t) => /(?<![\p{L}\d'])(?:khtari|choufi|diri|kebsi|7etti|sme3i|goli|dowri|smiytha|khtha|fer7ana brassi)(?![\p{L}\d])/iu.test(t) && !/^7seb w kebsi/.test(t));
  assert.deepEqual(latins, [], 'lettres latines');
});
await essai('24', 'les gestes de l’enfant disent « je » dès que le son existe', () => {
  const pas = Object.fromEntries(content.TOILET_STEPS.map((s) => [s.id, s.ar]));
  assert.equal(pas.savon, 'ندير الصابون فيدي'); assert.equal(pas.frotter, 'نحك يدي مع يدي'); assert.equal(pas.mouiller, 'نحل الروبيني ونفزك يديا'); assert.equal(pas.asseoir, 'جلس فالطواليط', 'son accepté par Aziz : le texte reste');
  assert.equal(pas.baisser, 'نهبط السروال'); assert.equal(pas.rincer, 'نشلل وننشف يديا');
  langue('dr'); for (const t of Object.values(pas)) assert.ok(aSaVoix(t) || enAttente(t), `${t} : ni son enregistré, ni ligne dans la liste des sons à faire`);
});
await essai('24', 'les textes dont Aziz a accepté le son n’ont pas bougé', () => {
  langue('dr'); assert.equal(X.EX_TABLES.INSTRUCTION_VARIANTS['Regarde bien…'].short.dra, 'شوف'); assert.equal(C.clinicT('quickHelp', 'dr'), 'عاوني');
  for (const t of ['شوف', 'عاوني', 'تسنى', 'جلس فالطواليط', 'أجي نلعبو']) assert.ok(accepte(t), t);
  assert.equal(T.toArabic('Viens jouer', 'dr'), 'أجي نلعبو');
});
await essai('28', 'arabe classique : une forme neutre, écrans, jeux, ateliers et objectifs', () => {
  langue('ar'); assert.deepEqual(toutDit('ar').filter((t) => parleAUnSeul(t, FILLE, GARCON_AR)), []);
  // Les tables de phrases : un verbe qui commence la phrase et s'adresse à l'enfant.
  const debut = new RegExp(`^\\P{L}*(?:${'أرني|اعثر|انظر|المس|اضغط|ابحث|افعل|اختر|اكتب|اقرأ|استمع|اسمع|ارسم|ارفع|اجلس|اقفز|انفخ|أغمض(?! عيني )|افتح|البس|انزع|صفق|امش|اطرق|افرك|تعال هنا|أشعل|أطفئ'})(?![\\p{L}\\p{M}])`, 'u');
  assert.deepEqual(PAIRES.filter(([fr, ar]) => debut.test(ar) && !/^Viens$/.test(fr)).map((p) => p.slice(0, 2).join(' → ')), []);
  assert.equal(T.toArabic('Lève les bras', 'ar'), 'نرفع أيدينا'); assert.equal(X.exTx('Tu veux pomme ?', 'ar'), `${T.toArabic('pomme', 'ar')}، نعم أم لا؟`);
});
const AUTRES = {
  en: /\b(?:she|her|hers|he|his|him)\b/i, es: /\b(?:ella|sola(?! pantalla)|solo una|niña|sentada|atenta|activa|tranquila|contenta|cansada|enfadada|orgullosa)\b/i,
  it: /\b(?:lei|sola(?! schermata)|brava|andata|caduta|seduta e attenta|attenta|sveglia(?! un )|tranquilla|contenta|stanca|arrabbiata|orgogliosa)\b/i, pt: /\b(?:ela|sozinha|sentada|atenta|acordada|zangada|cansada|orgulhosa|meu filho)\b/i,
  de: /fühlt sie sich|teilt ihr |hat ihre |\bder Schwester\b/, nl: /\b(?:zij zich|haar)\b/, tr: /\bkızım\b/i, zh: /她/,
};
for (const [code, re] of Object.entries(AUTRES)) await essai('28', `${code} : aucun texte ne parle d’une fille`, async () => {
  await G.setChildGender('girl'); langue(code); assert.deepEqual(toutDit(code).filter((t) => re.test(t) && t !== S.tx('moodAxes', code)), []);
});
await essai('28', 'l’adulte : « vous », comme en français (cartes d’aide, page Découvrir)', () => {
  const seul = mot('المس|انتظر|عدّ|قل|أظهر|أضف|ابدأ|اختر|اعرض|امدح|أخبر|استخدم|قيس|تسنى|حسب|قول|وري|زيد|سول|ختار|بدا|شجّع|خبّر|خدم|عرض');
  const cartes = TIPS.flatMap((t) => ['dr-ar', 'ar'].flatMap((l) => [t.title[l], ...t.points[l], t.example[l]])).map((t) => t.replace(/«[^»]*»/g, ''));
  assert.ok(cartes.length > 50); assert.deepEqual(cartes.filter((t) => seul.test(t)), []);
  const page = readFileSync(new URL('../decouvrir/ar/index.html', import.meta.url), 'utf8'); assert.doesNotMatch(page, /تعرّف على|>افتح |بلغتك\./); assert.match(page, /افتحوا كلماتي/);
});
await essai('24', 'les amis et l’accueil : jamais une fille seule', () => {
  for (const f of FRIENDS) for (const p of f.phrases) assert.ok(!FILLE.test(p.ar), p.ar);
  const accueil = JSON.parse(lire('locales/dr.json')).ui; assert.match(accueil.talkHintIdle, /^ندقو/); assert.doesNotMatch(JSON.stringify(accueil), FILLE);
});
void app;
console.log(ko ? `\n${ko} défaut(s)` : '\nRéponses 24, 25, 26 et 28 : tout est tenu.');
process.exit(ko ? 1 : 0);
