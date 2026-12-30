#!/usr/bin/env node
// test-voix-famille.mjs — 11.19 (retour d'une orthophoniste, 30/12/2026) : la voix et les mots de la famille dans les jeux.
// Les vrais jeux sont ouverts dans la fausse page ; le journal dit ce que l'enfant entend, et par quelle voix (« famille » = la voix enregistrée).
// Le vrai micro, la vraie page et les tailles d'écran sont essayés dans tools/e2e/voix-dans-les-jeux.spec.mjs.
// Node seul, sans dépendance. Enfant inventé, aucune donnée de famille.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const F = await import('./fausse-page-j.mjs');
const { ROOT, journal, attendre, jusque, tables, rejets } = F;
const M = (f) => import(path.join(ROOT, f));
const speech = await M('speech.js'); const S = await M('modules/section-i18n.js'); const E = await M('modules/ecran-arabe.js');
const langues = await M('modules/languages.js'); const niveaux = await M('modules/levels.js'); const { defaultCards } = await M('data.js');
const V = await M('modules/voix-famille.js'); const { createNavigator, REGISTRY } = await M('modules/spaces.js'); const db = await M('db.js');
const D = await M('modules/donnees-famille.js'); const pause = await M('modules/temps-pause.js'); const { h, btn } = await M('modules/util.js');
const { choiceBoard, stopAllChoiceTimers } = await M('modules/widgets.js'); const { MESSAGES_ADULTES } = await M('modules/messages-adultes.js');
const { ONLINE_EXERCISES } = await M('modules/ex-online.js'); await M('modules/ex-next.js');

// ---------- Faux micro : rend un son nommé, vide ou refusé ----------
const son = (nom, taille = 4) => Object.assign(new Blob(['x'.repeat(taille)], { type: 'audio/webm' }), { nom });
const micro = { prochain: 'papa', taille: 4, refus: '', ouverts: 0, retard: 0 };
Object.assign(navigator, { mediaDevices: { getUserMedia: async () => {
  if (micro.retard) await attendre(micro.retard);
  if (micro.refus) throw Object.assign(new Error('refus'), { name: micro.refus });
  micro.ouverts += 1; return { getTracks: () => [{ stop() { micro.ouverts -= 1; } }] };
} } });
globalThis.MediaRecorder = class { constructor() { this.state = 'inactive'; this.mimeType = 'audio/webm'; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; this.ondataavailable({ data: { faux: true, size: micro.taille } }); this.onstop(); } };
const VraiBlob = Blob; globalThis.Blob = class extends VraiBlob { constructor(morceaux, o) { super(morceaux.map((x) => (x?.faux ? 'x'.repeat(x.size) : x)), o); this.nom = micro.prochain; } };

// ---------- Outils ----------
const cards = defaultCards(); speech.setCardCatalog(cards); await niveaux.loadLevels();
const vue = h('main', {}); document.body.append(vue);
const state = { lang: 'dr', parent: true, cards, onlyReviewed: false, space: 'session' };
const nav = createNavigator({ container: vue, state, goHome() {} });
const langue = async (l, ecriture = 'arabe') => { langues.setDarijaScript(ecriture); S.setActiveLang(l); state.lang = l; await E.syncArabicScreen(l); await speech.loadDefaultVoices(); };
const cadenas = (ouvert) => { state.parent = ouvert; document.dispatchEvent(Object.assign(new Event('kalimati-parent'), { detail: { parent: ouvert } })); };
// Un jeu de l'essai : une question avec son 🔊, et deux images. Il passe par le vrai écran de jeu.
const jeuVrai = REGISTRY['B.1'];
let question = 'شكون كيصفق؟'; let bonMot = 'ballon'; let options = {};
const jeuEssai = () => h('div', {}, h('p', { class: 'ask' }, question, btn('🔊', () => speech.speak(question), 'ghost tiny')),
  choiceBoard({ gameId: 'B.1', targetWord: bonMot, choices: [{ emoji: '⚽', label: bonMot, targetId: 'x-bon', correct: true }, { emoji: '🍎', label: 'pomme', targetId: 'x-pomme' }], cols: 2, praise: 'Bravo !', ...options }));
REGISTRY['B.1'] = jeuEssai; REGISTRY['E.1'] = jeuEssai;
const ouvrir = async (id = 'B.1') => { navigator.onLine = false; nav.openGoal(id); assert.ok(await jusque(() => vue.querySelector('.exercise-body')), `${id} s'ouvre`); await attendre(5); };
const dire = async (texte) => { speech.stopSpeaking(); await attendre(2); journal.length = 0; await speech.speak(texte); await attendre(6); return entendu(); };
const entendu = () => journal.map((x) => (x.voix === 'famille' ? `famille:${x.texte.replace('blob:', '')}` : x.voix.startsWith('téléphone') ? `téléphone:${x.texte}` : `kalimati:${x.texte}`));
const boutonsVoix = () => vue.querySelectorAll('.voix-btn');
const fenetre = () => document.body.querySelector('dialog');
const bouton = (re, ou = fenetre()) => ou.querySelectorAll('button').find((b) => re.test(b.textContent));
const toucher = async (b, ms = 8) => { assert.ok(b, 'le bouton existe'); F.avancerHeure(1000); b.click(); await attendre(ms); };
const ouvrirFenetre = async () => { await toucher(boutonsVoix()[0]); assert.ok(await jusque(() => fenetre()), 'la fenêtre s’ouvre'); };
const memoire = () => tables.get('settings')?.get(V.REGLAGE)?.value ?? tables.get('settings')?.get(V.REGLAGE) ?? {};
const vider = async () => { nav.leave(); await db.setSetting(V.REGLAGE, {}); await V.chargerPhrases(); micro.taille = 4; micro.refus = ''; micro.prochain = 'papa'; micro.retard = 0; state.parent = true; question = 'شكون كيصفق؟'; bonMot = 'ballon'; options = {}; stopAllChoiceTimers(); await attendre(3); };
const texteDe = (f = fenetre()) => f.textContent;

let bons = 0; const rates = [];
async function essai(nom, fn) {
  await langue('dr'); await vider();
  try { await fn(); bons += 1; console.log(`✅ ${nom}`); } catch (e) { rates.push(nom); console.log(`❌ ${nom}\n   ${String(e?.stack || e).split('\n').slice(0, 5).join('\n   ')}`); }
  fenetre()?.remove(); pause.poserPause(false);
}

await essai('Sans rien changer, chaque phrase est dite comme avant, dans un jeu et en dehors', async () => {
  for (const [l, t] of [['dr', 'وري لي'], ['fr', 'Touche la pomme'], ['ar', 'اختر الصورة'], ['en', 'Bravo !']]) {
    await langue(l); const dehors = await dire(t); await ouvrir(); const dedans = await dire(t); nav.leave();
    assert.ok(dehors.length, `${l} : une voix`); assert.deepEqual(dedans, dehors, l);
  }
});

await essai('Cadenas fermé : aucun bouton. Cadenas ouvert : un seul 🎙️, à côté du 🔊. Le cadenas change pendant le jeu', async () => {
  state.parent = false; await ouvrir(); assert.equal(boutonsVoix().length, 0); assert.equal(vue.querySelectorAll('.photo-hint').filter((x) => !x.hidden).length, 0);
  cadenas(true); assert.equal(boutonsVoix().length, 1); assert.equal(boutonsVoix()[0].parentElement.className, 'ask'); assert.ok(boutonsVoix()[0].getAttribute('aria-label'));
  cadenas(false); assert.equal(boutonsVoix().length, 0); assert.ok(vue.querySelectorAll('.photo-hint').every((x) => x.hidden));
});

await essai('Enregistrer sa voix : l’enfant l’entend dans ce jeu, puis dans un autre jeu qui dit la même phrase', async () => {
  await ouvrir(); await ouvrirFenetre(); assert.match(texteDe(), /صوت كلماتي/);
  assert.equal(pause.enPause(), true, 'le temps du jeu s’arrête');
  await toucher(bouton(/نسجل صوتي/)); assert.equal(micro.ouverts, 1); assert.match(texteDe(), /حبس/);
  await toucher(bouton(/حبس/)); assert.equal(micro.ouverts, 0, 'le micro est refermé'); assert.match(texteDe(), /كيسمع صوتكم/);
  await toucher(bouton(/ساليت/)); assert.equal(fenetre(), null); assert.equal(pause.enPause(), false);
  assert.ok(boutonsVoix()[0].classList.contains('a-voix'), 'le bouton dit que la voix est changée');
  assert.deepEqual(await dire(question), ['famille:papa']); nav.leave();
  cadenas(false); REGISTRY['B.2'] = jeuEssai; await ouvrir('B.2'); assert.deepEqual(await dire('شكون كيصفق ؟'), ['famille:papa'], 'une espace avant « ؟ » ne change rien');
});

await essai('Écrire ses mots : l’enfant les voit et les entend, avec la vraie voix si elle existe, sinon le téléphone', async () => {
  await ouvrir(); await ouvrirFenetre(); const champ = fenetre().querySelector('textarea'); assert.equal(champ.value, 'شكون كيصفق؟');
  champ.value = 'شكون كيدير برافو بيديه؟'; champ.oninput(); await toucher(bouton(/ساليت/)); assert.equal(fenetre(), null);
  assert.match(vue.querySelector('.ask').textContent, /كيدير برافو بيديه/); assert.doesNotMatch(vue.querySelector('.ask').textContent, /كيصفق/);
  assert.equal(vue.querySelector('.mot-famille').getAttribute('translate'), 'no', 'la traduction de l’écran n’y touche pas');
  const dit = await dire(question); assert.ok(dit.join(' ').includes('كيدير') && !dit.join(' ').includes('كيصفق'), dit.join());
  await ouvrirFenetre(); assert.match(texteDe(), /كيقراه التيليفون/); assert.match(texteDe(), /شكون كيصفق؟/, 'les mots de Kalimati restent visibles');
  const c = fenetre().querySelector('textarea'); c.value = 'وري لي'; c.onchange && c.oninput(); await c.onchange(); await attendre(6); assert.match(texteDe(), /كلامكم، بصوت كلماتي/);
  await toucher(bouton(/ساليت/)); assert.deepEqual(await dire(question), ['kalimati:وري لي']);
});

await essai('Revenir à Kalimati : deux touchers quand une voix serait perdue, un seul sinon', async () => {
  await ouvrir(); await V.garderPhrase({ dit: question }, { audio: son('papa'), texte: 'شكون كيدير هاكا؟' }); await ouvrirFenetre();
  await toucher(bouton(/نرجع لكلماتي/)); assert.equal(Object.keys(memoire()).length, 1, 'un toucher ne suffit pas');
  await toucher(bouton(/نمسح صوتي/)); assert.equal(Object.keys(memoire()).length, 0); assert.match(texteDe(), /رجع صوت كلماتي/);
  await toucher(bouton(/ساليت/)); assert.match(vue.querySelector('.ask').textContent, /شكون كيصفق؟/); assert.equal(vue.querySelector('.mot-famille'), null); assert.ok((await dire(question)).every((x) => !x.startsWith('famille')));
  await V.garderPhrase({ dit: question }, { texte: 'شكون كيدير هاكا؟' }); await ouvrirFenetre(); await toucher(bouton(/نرجع لكلماتي/)); assert.equal(Object.keys(memoire()).length, 0);
});

await essai('Le mot dit après la bonne réponse : la voix, l’étiquette, et les phrases qui contiennent ce mot', async () => {
  await ouvrir(); const mot = V.motDuJeu(); assert.ok(mot?.dit); await ouvrirFenetre();
  await toucher(bouton(new RegExp(`^${mot.dit}$`))); assert.match(texteDe(), /من بعد الجواب الصحيح/);
  await toucher(bouton(/نسجل صوتي/)); await toucher(bouton(/حبس/)); const c = fenetre().querySelector('textarea'); c.value = 'الطابة'; c.oninput(); await toucher(bouton(/ساليت/));
  assert.ok(vue.querySelectorAll('.label').some((x) => x.textContent === 'الطابة'), 'sous l’image');
  journal.length = 0; await toucher(vue.querySelectorAll('.choice').find((b) => b.textContent.includes('الطابة')), 60); assert.equal(entendu()[0], 'famille:papa', entendu().join());
  const phrase = await dire(`فين كاين ${mot.dit}؟`); assert.ok(phrase.includes('famille:papa') && phrase[0] !== 'famille:papa', phrase.join());
  assert.equal(V.texteAffiche(`فين كاين ${mot.dit}؟`), 'فين كاين الطابة؟'); assert.equal(V.texteAffiche(`فين كاين ب${mot.dit}؟`), '', 'un mot collé ne change pas');
});

await essai('En français, un nom après « le » ou « la » ne change pas : la phrase serait fausse', async () => {
  await langue('fr'); await ouvrir(); await V.garderPhrase({ dit: 'ballon', affiche: 'ballon', mot: true }, { texte: 'baballe' });
  assert.equal(V.texteAffiche('Touche le ballon'), ''); assert.equal(V.texteAffiche('Montre « ballon »'), 'Montre « baballe »'); assert.equal(V.texteAffiche('ballon', { entiere: true }), 'baballe'); assert.equal(V.texteAffiche('Montre « ballon »', { entiere: true }), '');
});

await essai('Une question dont les mots changent à chaque fois : la fenêtre propose les mots, et le dit', async () => {
  await langue('dr', 'latin'); const N = await M('modules/texte-dit.js'); question = N.noter('Werri « Zarafa », mn be3d « Fil »', 'dr', { refaire: () => 'وري «زرافة»، من بعد «فيل»' });
  await ouvrir(); assert.deepEqual(V.motsCites(question), [{ dit: 'زرافة', affiche: 'Zarafa' }, { dit: 'فيل', affiche: 'Fil' }]);
  await ouvrirFenetre(); assert.match(texteDe(), /7sen tbeddlou kelma/); await toucher(bouton(/^Zarafa$/)); assert.equal(fenetre().querySelector('textarea').value, 'Zarafa');
  const c = fenetre().querySelector('textarea'); c.value = 'Zrafa'; c.oninput(); await toucher(bouton(/Salit/)); assert.match(vue.querySelector('.ask').textContent, /« Zrafa », mn be3d « Fil »/);
});

await essai('Les jeux de sons et de lettres gardent la voix de Kalimati, et l’adulte sait pourquoi', async () => {
  await ouvrir(); await V.garderPhrase({ dit: question }, { audio: son('papa') }); nav.leave(); await ouvrir('E.1');
  assert.equal(boutonsVoix().length, 0); assert.match(vue.querySelector('.photo-hint').textContent, /الصوت هو التمرين/); assert.ok((await dire(question)).every((x) => !x.startsWith('famille')));
  const ids = new Set((await M('modules/goals.js')).GOALS.map((g) => g.id)); assert.ok([...V.JEUX_DU_SON].every((id) => ids.has(id)));
});

await essai('En dehors des jeux et dans une autre langue, rien ne change', async () => {
  await ouvrir(); await V.garderPhrase({ dit: question }, { audio: son('papa') }); await langue('fr'); assert.ok((await dire(question)).every((x) => !x.startsWith('famille')), 'autre langue');
  await langue('dr'); nav.leave(); assert.ok((await dire(question)).every((x) => !x.startsWith('famille')), 'jeu fermé'); assert.equal(V.jeuOuvert(), null);
  const visite = nav.openGoal('B.1'); nav.leave(); await visite; await attendre(20); assert.equal(V.jeuOuvert(), null, 'un jeu quitté pendant son ouverture ne reste pas ouvert');
});

await essai('Une voix vide ou illisible : l’enfant entend la suite, jamais le silence', async () => {
  await ouvrir(); const avant = await dire('وري لي'); await V.garderPhrase({ dit: 'وري لي' }, { audio: son('casse') });
  const VraiAudio = globalThis.Audio; globalThis.Audio = class extends VraiAudio { play() { return this.src.includes('casse') ? Promise.reject(Object.assign(new Error('x'), { name: 'NotSupportedError' })) : super.play(); } };
  try { assert.deepEqual(await dire('وري لي'), avant); } finally { globalThis.Audio = VraiAudio; }
});

await essai('Le micro : son vide, refus, micro occupé. L’adulte lit pourquoi, la bonne voix reste, ses mots aussi', async () => {
  await ouvrir(); await V.garderPhrase({ dit: question }, { audio: son('maman') }); await ouvrirFenetre();
  micro.taille = 0; await toucher(bouton(/نعاود نسجل/)); await toucher(bouton(/حبس/)); assert.match(texteDe(), /ما تسجل والو/); assert.equal(Object.values(memoire())[0].audio.nom, 'maman');
  micro.taille = 4; micro.refus = 'NotAllowedError'; await toucher(bouton(/نعاود نسجل/)); assert.match(texteDe(), /الميكرو ما عندوش الإذن/);
  micro.refus = 'NotReadableError'; await toucher(bouton(/نعاود نسجل/)); assert.match(texteDe(), /ما كيجاوبش/); assert.equal(micro.ouverts, 0); await toucher(bouton(/ساليت/)); assert.equal(fenetre(), null, 'la fenêtre se ferme quand même');
});

await essai('« Terminé » pendant l’enregistrement garde le son. Cadenas refermé ou jeu quitté : le micro se coupe, rien n’est écrit', async () => {
  await ouvrir(); await ouvrirFenetre(); await toucher(bouton(/نسجل صوتي/)); await toucher(bouton(/ساليت/), 15); assert.equal(fenetre(), null); assert.equal(Object.values(memoire())[0].audio.nom, 'papa'); assert.equal(micro.ouverts, 0);
  for (const sortir of [() => cadenas(false), () => nav.leave()]) {
    await vider(); await ouvrir(); await ouvrirFenetre(); await toucher(bouton(/نسجل صوتي/)); assert.equal(micro.ouverts, 1);
    sortir(); await attendre(8); assert.equal(fenetre(), null); assert.equal(micro.ouverts, 0); assert.equal(Object.keys(memoire()).length, 0); assert.equal(pause.enPause(), false);
  }
  await vider(); micro.retard = 15; await ouvrir(); await ouvrirFenetre(); bouton(/نسجل صوتي/).click(); await attendre(3); nav.leave(); await attendre(30); assert.equal(micro.ouverts, 0, 'l’accord du micro arrive après la sortie');
});

await essai('Un micro oublié s’arrête seul et garde la voix ; la mémoire pleine est dite à l’adulte', async () => {
  await ouvrir(); await ouvrirFenetre(); await toucher(bouton(/نسجل صوتي/)); assert.ok(await jusque(() => micro.ouverts === 0, 4000), 'arrêt au bout de 30 secondes'); await attendre(10); assert.equal(Object.values(memoire())[0].audio.nom, 'papa');
  const vrai = tables.get('settings'); const set = vrai.set; vrai.set = () => { throw Object.assign(new Error('plein'), { name: 'QuotaExceededError' }); };
  try { const c = fenetre().querySelector('textarea'); c.value = 'شكون هادا؟'; c.oninput(); await toucher(bouton(/ساليت/), 20); assert.ok(fenetre(), 'la fenêtre reste ouverte'); assert.equal(fenetre().querySelector('textarea').value, 'شكون هادا؟', 'les mots tapés aussi'); } finally { vrai.set = set; }
  await toucher(bouton(/ساليت/), 20); assert.equal(fenetre(), null); assert.equal(Object.values(memoire())[0].texte, 'شكون هادا؟');
});

await essai('La sauvegarde : les mots toujours, la voix seulement avec « photos et voix », et la restauration n’efface rien', async () => {
  assert.ok(D.EXPORTED_SETTINGS.includes(V.REGLAGE)); const a = { 'dr|شكون': { lang: 'dr', dit: 'شكون', texte: 'منو', audio: son('ici'), at: 2 } }; const b = { 'dr|شكون': { lang: 'dr', dit: 'شكون', texte: 'أشكون', audio: null, at: 1 }, 'fr|oui': { lang: 'fr', dit: 'oui', texte: 'ouais', audio: null, at: 1 } };
  const f = D.fusionnerPhrases(a, b); assert.equal(f['dr|شكون'].texte, 'منو'); assert.equal(f['dr|شكون'].audio.nom, 'ici'); assert.equal(f['fr|oui'].texte, 'ouais');
  assert.deepEqual(D.phrasesPropres({ x: 1, 'dr|a': { lang: 'dr', dit: 'a', texte: '', audio: 'data:…' }, 'fr|b': null }), {});
  // Un vrai fichier, écrit puis relu : avec la case « photos et voix », la voix revient ; sans elle, seulement les mots.
  globalThis.FileReader ||= class { readAsDataURL(b) { b.arrayBuffer().then((x) => { this.result = `data:${b.type};base64,${Buffer.from(x).toString('base64')}`; this.onload?.({ target: this }); }); } };
  const { buildBackupFile, parseBackup } = await M('backup.js'); const { avecMedias } = await M('modules/restauration.js'); const garde = { ...a, 'fr|non': { lang: 'fr', dit: 'non', texte: '', audio: son('seule'), at: 3 } };
  const relire = async (includeMedia) => { const r = await buildBackupFile({ cards: [], settings: { phrasesJeux: garde }, includeMedia }); const texte = typeof r === 'string' ? r : await (r.blob || r).text(); return parseBackup(JSON.parse(texte)); };
  const avec = await relire(true); assert.equal(await avec.settings.phrasesJeux['dr|شكون'].audio.text(), 'xxxx'); assert.equal(Object.keys(avec.settings.phrasesJeux).length, 2); assert.equal(avecMedias(avec), true);
  const sans = await relire(false); assert.deepEqual(Object.keys(sans.settings.phrasesJeux), ['dr|شكون'], 'une voix seule, absente du fichier, ne laisse pas une phrase vide'); assert.equal(sans.settings.phrasesJeux['dr|شكون'].audio, null); assert.equal(sans.settings.phrasesJeux['dr|شكون'].texte, 'منو'); assert.equal(avecMedias(sans), false);
  const { exportedKeys } = D; assert.ok(exportedKeys([]).includes(V.REGLAGE));
  for (const fichier of ['modules/cloud-sync.js', 'modules/followup.js', 'modules/followup-schema.js', 'modules/fiche-detail.js']) assert.ok(!fs.readFileSync(path.join(ROOT, fichier), 'utf8').includes(V.REGLAGE), `${fichier} : jamais envoyé`);
});

await essai('Les textes : quatre versions chacun, sans français en darija ; les fichiers marchent hors ligne et restent courts', async () => {
  const cles = Object.keys(MESSAGES_ADULTES).filter((k) => k.startsWith('voix_')); assert.ok(cles.length > 30); const code = ['ecran', 'fenetre'].map((x) => fs.readFileSync(path.join(ROOT, `modules/voix-famille-${x}.js`), 'utf8')).join('\n');
  for (const k of cles) { assert.ok(code.includes(k) || /^voix_en_/.test(k), `${k} sert`); const lignes = Object.values(MESSAGES_ADULTES[k]).flatMap((x) => (typeof x === 'string' ? [x] : Object.values(x))); assert.equal(lignes.length, 4, k); assert.ok(lignes.every(Boolean), k); }
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'); for (const nom of ['langue-dite', 'voix-famille', 'voix-famille-ecran', 'voix-famille-fenetre']) { assert.ok(sw.includes(`'./modules/${nom}.js'`), nom); assert.ok(fs.readFileSync(path.join(ROOT, `modules/${nom}.js`), 'utf8').split('\n').length <= 800); }
});

REGISTRY['B.1'] = jeuVrai; assert.deepEqual(rejets.map(String), []);
console.log(`${bons} essais bons, ${rates.length} rouge(s)`);
process.exit(rates.length ? 1 : 0);
