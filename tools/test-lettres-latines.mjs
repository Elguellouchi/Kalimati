// 11.21 — darija en lettres latines : l'enfant entend la même darija qu'en lettres arabes, et l'écran n'a plus de français.
// Avant, rien ne changeait le français en darija dans cette écriture : 35 jeux parlaient avec la voix française du téléphone.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { attendre, avancerHeure, journal, jusque } from './fausse-page-j.mjs';

const M = (f) => import(`../${f}`);
const ok = (t) => console.log(`✅ ${t}`);
const { chargerEcritureLatine, enLettresLatines } = await M('modules/ecriture-latine.js');
const ecran = await M('modules/ecran-arabe.js');
const { setDarijaScript, getDarijaScript } = await M('modules/languages.js');
const { setActiveLang } = await M('modules/section-i18n.js');
await chargerEcritureLatine();
const ecrit = (t) => enLettresLatines(t, { entier: false });
const ARABE = /[\u0600-\u06FF]/;

// Ceux qui parlaient français en lettres latines avant la 11.21 (compte du 30/12/2026), et quatre jeux qui choisissaient leur contenu selon l'écriture.
const IDS = ['A.2', 'A.6', 'C.1', 'C.2', 'C.5', 'C.6', 'C.7', 'C.9', 'C.10', 'D.3', 'D.4', 'E.1', 'E.2', 'E.3', 'E.4', 'E.6', 'F.6', 'G.1', 'H.1', 'H.2', 'H.3', 'L.1', 'L.2', 'L.4', 'L.6', 'N.4', 'Q.1', 'Q.2', 'Q.3', 'Q.4', 'Q.5', 'Q.6', 'Q.7', 'R.1', 'R.2', 'T.1', 'T.2', 'T.3', 'T.4', 'W.3', 'X.2', 'Y.4'];

if (process.argv[2] === 'jouer') {
  let g = 1;
  Math.random = () => { g = (g + 0x6D2B79F5) | 0; let t = Math.imul(g ^ (g >>> 15), 1 | g); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const graine = (s) => { g = [...s].reduce((n, c) => (Math.imul(n, 31) + c.codePointAt(0)) | 0, 7); };
  const speech = await M('speech.js');
  const W = await M('modules/widgets.js');
  const L = await M('modules/levels.js');
  const { defaultCards } = await M('data.js');
  await M('modules/ex-online.js');
  const JEUX = { ...(await M('modules/spaces.js')).REGISTRY, ...(await M('modules/ex-next.js')).NEXT_EXERCISES };
  const cards = defaultCards();
  speech.setCardCatalog(cards);
  await L.loadLevels();
  setActiveLang('dr');
  await speech.loadDefaultVoices();
  let nettoyer = [];
  const quitter = () => { W.stopAllChoiceTimers(); nettoyer.forEach((f) => { try { f(); } catch { /* écran déjà quitté */ } }); nettoyer = []; speech.stopSpeaking(); document.body.replaceChildren(); journal.length = 0; };
  const calme = async (ms) => { await jusque(() => journal.length > 0, ms); let k = -1; for (let t = 0; k !== journal.length && t < 10; t += 1) { k = journal.length; await attendre(12); } };
  const FRANCAIS = /[éèêëàâçùûîïôœ]|\b(?:les|des|du|une|est|pour|avec|sans|dans|montre|touche|image|images|enfant|adulte|aide|essais?|bravo tu)\b/i;
  const EMPRUNTS = /caméra|métro|météo|béb[ée]|mètre|bébé|télé|canapé|café|cassé|purée/gi; // les mots que la darija dit ainsi
  const lireEcran = (textes) => { const lire = (x, exercice) => { if (x.tagName === '#TEXT') { if (!exercice && String(x.texte).trim()) textes.push(String(x.texte).trim()); return; } if (['SCRIPT', 'STYLE'].includes(x.tagName)) return; const non = exercice || x.getAttribute?.('translate') === 'no'; for (const a of ['aria-label', 'placeholder', 'title', 'alt']) { const v = x.getAttribute?.(a); if (v && !non) textes.push(v.trim()); } x.childNodes?.forEach((c) => lire(c, non)); }; lire(document.body, false); };
  const francais = new Set();
  // Ce que l'enfant lit ou pose : le modèle, les lettres, les syllabes, le mot à écrire. Vu comme à l'écran : peint, sauf ce qui est marqué translate="no".
  const aLire = {};
  const lireExercice = (id) => { const lire = (x, garde, dedans) => { if (x.tagName === '#TEXT') { if (dedans && /[\p{L}]/u.test(x.texte)) (aLire[id] ||= new Set()).add(garde ? x.texte : ecran.texteEcran(x.texte)); return; } const non = garde || x.getAttribute?.('translate') === 'no'; const ici = dedans || /(?:^| )(?:model-word|magnet|letter-card|emoji|pill)(?: |$)/.test(x.className || '') || (non && !garde); x.childNodes?.forEach((c) => lire(c, non, ici)); }; lire(document.body, false, false); };
  async function jouer(id, ecriture) {
    setDarijaScript(ecriture);
    await ecran.syncArabicScreen('dr');
    quitter(); graine(id); navigator.onLine = false; L.setLevel(id, 1); W.setActiveGameId(id); W.markGameDemoSeen(id, { persist: false });
    const textes = [];
    const el = JEUX[id]({ lang: 'dr', parent: false, cards, goalId: id, onCleanup: (f) => nettoyer.push(f), back() {}, state: {} });
    document.body.replaceChildren(el);
    await calme(60); lireEcran(textes); if (ecriture === 'latin') lireExercice(id); avancerHeure(2000);
    const son = [...el.querySelectorAll('button')].find((x) => x.textContent.includes('🔊'));
    if (son) { graine(`${id}son`); son.click(); await calme(60); lireEcran(textes); }
    const dits = journal.map((x) => `${x.voix}|${x.id || ''}|${x.texte}`);
    if (ecriture === 'latin') for (const t of textes) { const vu = ecran.texteEcran(t); if (FRANCAIS.test(vu.replace(EMPRUNTS, ''))) francais.add(`${id} : ${vu}`); }
    return dits;
  }
  const dits = {};
  for (const id of IDS) dits[id] = await jouer(id, process.argv[3]);
  quitter();
  process.stdout.write(JSON.stringify({ dits, francais: [...francais], aLire: Object.fromEntries(Object.entries(aLire).map(([id, t]) => [id, [...t]])) }), () => process.exit(0));
  await new Promise(() => {});
}

// 1. L'écriture, avec les mots d'Aziz (22, 23 et 24 décembre).
for (const [ar, lat] of [['كيرسم', 'kayrssem'], ['نحسبو', 'n7esbou'], ['نجمعو', 'njem3o'], ['تعنيقة', 't3ni9a'], ['بشوية', 'b chwia'], ['نخوي', 'nekhwi'], ['هيا', 'hiya'], ['القشلة', 'l-9echla'],
  ['للجردة', 'le-jerda'], ['الضو', 'a ddo'], ['الدوا', 'a ddwa'], ['نغسل جناب فمي ونيفي', 'neghssel jnab fommi w nifi'], ['ندير شوية د معجون د السنان', 'ndir chwia d ma3joun d s-snan'],
  ['شكون كيصفق؟', 'chkoun kayseffe9 ?'], ['ناخدو القلم ونجيو لهنا', 'nakhdou l-9lem w njiw l hna'], ['3 مع الكبار و3 حوايج', '3 m3a l-kbar w 3 7wayj'], ['لعبة الذاكرة', 'l3bet d-dakira'],
  ['بطاقات معلقة', 'bita9at m3ell9a'], ['ناخد المعلقة', 'nakhod l-m3el9a']]) assert.equal(ecrit(ar), lat, ar);
// Une lettre à reconnaître reste ce que l'enfant doit lire ; un petit mot collé s'écrit.
for (const [ar, lat] of [['وري لي ب', 'wri li ب'], ['فين حرف ل في أول الكلمة؟', 'fin 7erf ل fi lewwel l-kelma ?'], ['بـ', 'بـ'], ['كُـ', 'كُـ'], ['الطبيب يعتني بـ… الناس', 't-tbib ya3tani b… n-nass'], ['أقل من 2 م', 'a9all mn 2 m']]) assert.equal(ecrit(ar), lat, ar);
assert.equal(enLettresLatines('زقزقزق شي حاجة'), null, 'un mot inconnu : l’écran le sait');
ok('L’écriture suit les mots d’Aziz ; les lettres à lire restent');

// 2. Tout ce que l'application sait écrire en lettres arabes s'écrit aussi en lettres latines : aucun mot inconnu.
const { toutesLesPhrases } = await M('modules/filet-arabe.js');
const phrases = new Set();
for (let i = 1; i <= 12; i += 1) for (const [, ar, dr] of (await M(`modules/textes-ar-${i}.js`)).TEXTES) phrases.add(dr || ar);
for (const [, dr] of toutesLesPhrases()) phrases.add(dr);
const inconnus = [...phrases].filter((p) => ARABE.test(p) && enLettresLatines(p) === null && !/^إي+$/.test(p));
assert.deepEqual(inconnus.slice(0, 10), [], `${inconnus.length} textes ont un mot sans écriture latine (modules/section-i18n-dr-latin.js)`);
assert.ok(phrases.size > 7000);
ok(`${phrases.size} textes s’écrivent en entier`);

// 3. Un texte écrit à la main en lettres latines dit les mêmes mots que la voix (« Hadi ghir de7ka » : la voix dit « ghir kand7ek »).
const squelette = (t) => t.replace(/[تدك]/g, (c) => ({ ت: 't', د: 'd', ك: 'k' })[c]).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[sc]h/g, 'c').replace(/kh/g, 'x').replace(/gh/g, 'g').replace(/q/g, '9').replace(/2/g, '')
  .split(/[^a-z0-9]+/).map((w) => w.replace(/[aeiouywh]/g, '').replace(/(.)\1+/g, '$1')).join('');
const distance = (a, b) => { const d = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i += 1) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j += 1) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
const ecart = (ar, lat) => { const [a, b] = [squelette(ecrit(ar)), squelette(lat)]; return distance(a, b) / Math.max(1, a.length, b.length); };
const DONNE_A_LIRE = new Set(['photoHint']); // tableau n° 472 à 478, donné à Aziz le 30/12 : attend sa lecture
const differents = [];
for (const [latin, arabe] of [['section-i18n-dr', 'section-i18n-dr-ar'], ['clinic-i18n-dr', 'clinic-i18n-dr-ar']]) {
  const [L, A] = [await M(`modules/${latin}.js`), await M(`modules/${arabe}.js`)];
  for (const [nom, table] of Object.entries(L)) for (const [cle, texte] of Object.entries(typeof table === 'object' ? table : {})) {
    const twin = (A[nom.replace(/DR$/, 'DRA')] || {})[cle];
    if (typeof texte === 'string' && typeof twin === 'string' && ARABE.test(twin) && ecart(twin, texte) >= (/^(?:SITUATION|STORY|EMOTION)_/.test(nom) ? 0.12 : 0.25)) differents.push(`${nom}.${cle} : écran « ${texte} », voix « ${ecrit(twin)} »`);
  }
}
assert.deepEqual(differents.filter((x) => ![...DONNE_A_LIRE].some((k) => x.includes(`.${k} `))), []);
// Et aucun ne garde un nom français que les jeux savent écrire autrement (« La glace ta7 f l-ard »).
{
  const { GAME_WORDS_DR } = await M('modules/game-words-dr.js'); const { MOTS_LATINS } = await M('modules/section-i18n-dr-latin.js'); const mots = (t) => t.toLowerCase().match(/[\p{L}\d’']+/gu) || [];
  const darija = new Set([...MOTS_LATINS.split('|').flatMap((x) => mots(x.slice(x.indexOf(' ')))), ...Object.values(GAME_WORDS_DR).flatMap((x) => mots(x[1]))]);
  const noms = new Set(Object.keys(GAME_WORDS_DR).filter((x) => /^\p{L}{4,}$/u.test(x) && !darija.has(x))); const restes = [];
  for (const f of ['section-i18n-dr', 'clinic-i18n-dr']) for (const table of Object.values(await M(`modules/${f}.js`))) for (const t of Object.values(typeof table === 'object' ? table : {})) if (typeof t === 'string' && mots(t.replace(/\{\w+\}/g, '')).some((m) => noms.has(m))) restes.push(t);
  assert.ok(noms.size > 300, String(noms.size)); assert.deepEqual(restes, []);
}
ok('Les textes écrits à la main disent les mots de la voix (jeux, ateliers, boutons de Parler)');

// 4. Les jeux : avec le même tirage au sort, l'enfant entend exactement la même chose dans les deux écritures, jamais la voix du téléphone.
// Une écriture par programme : un jeu se souvient de sa dernière image, et ne la redonne pas tout de suite.
const programme = (ecriture) => new Promise((rendre, rater) => {
  const p = spawn(process.execPath, [fileURLToPath(import.meta.url), 'jouer', ecriture], { stdio: ['ignore', 'pipe', 'inherit'] });
  let sortie = ''; p.stdout.on('data', (d) => { sortie += d; }); p.on('close', () => { try { rendre(JSON.parse(sortie.slice(sortie.indexOf('{"dits"')))); } catch (e) { rater(new Error(`${ecriture} : ${e.message} ${sortie.slice(-300)}`)); } });
});
const [arabe, latin] = await Promise.all([programme('arabe'), programme('latin')]);
const pasPareils = []; let entendus = 0;
for (const id of IDS) {
  const [a, l] = [arabe.dits[id], latin.dits[id]];
  entendus += l.length;
  if (l.some((x) => x.startsWith('téléphone'))) pasPareils.push(`${id} : voix du téléphone, ${l.find((x) => x.startsWith('téléphone'))}`);
  else if (JSON.stringify(a) !== JSON.stringify(l)) pasPareils.push(`${id} : ${a.join(' ; ')} ≠ ${l.join(' ; ')}`);
}
assert.deepEqual(pasPareils, []);
assert.ok(entendus >= IDS.length, `${entendus} sons entendus : l’essai écoute vraiment`);
assert.deepEqual(latin.francais, [], 'aucun français à l’écran de ces jeux');
ok(`${IDS.length} jeux : mêmes sons dans les deux écritures, ${entendus} sons, aucun par la voix du téléphone, aucun français écrit`);

// 4 bis. Lettres à toucher, modèle à copier, syllabe et mot à lire : la même écriture dans un jeu. Avant : « mama » en modèle, et م ا م ا à poser.
for (const id of ['Q.4', 'Q.5', 'Q.6', 'Q.7', 'T.1', 'T.2', 'T.3', 'T.4']) {
  assert.ok(latin.aLire[id]?.length, `${id} : l’essai voit l’exercice`);
  assert.deepEqual(latin.aLire[id].filter((t) => /\p{Script=Latin}/u.test(t)), [], `${id} : ${latin.aLire[id].join(' ; ')}`);
}
// Les syllabes que l'enfant DIT s'écrivent comme l'écran (« fa · ra · cha »), jamais une en lettres arabes à côté des autres.
for (const id of ['E.1', 'E.4']) assert.deepEqual(latin.aLire[id].filter((t) => ARABE.test(t)), [], `${id} : ${latin.aLire[id].join(' ; ')}`);
ok('Lettres, syllabes et mots à lire : une seule écriture par jeu ; les syllabes à dire suivent l’écran');

// 5. Changer d'écriture puis revenir au français, sur la même page : rien n'est perdu.
document.createTreeWalker = (racine) => { const L2 = []; const aller = (x) => x.childNodes.forEach((c) => { L2.push(c); aller(c); }); aller(racine); let i = -1; return { nextNode() { i += 1; this.currentNode = L2[i]; return i < L2.length; } }; };
const Faux = Object.getPrototypeOf(document.body);
if (!('nodeType' in Faux)) Object.defineProperty(Faux, 'nodeType', { get() { return this.tagName === '#TEXT' ? 3 : 1; } });
if (!('nodeValue' in Faux)) Object.defineProperty(Faux, 'nodeValue', { get() { return this.tagName === '#TEXT' ? this.texte : null; }, set(v) { this.texte = v; } });
const p = document.createElement('p'); p.append('Je veux'); p.setAttribute('aria-label', 'Avec aide');
const lettre = document.createElement('b'); lettre.setAttribute('translate', 'no'); lettre.append('chat');
document.body.replaceChildren(p, lettre);
const vues = [];
for (const [langue, ecriture] of [['dr', 'latin'], ['dr', 'arabe'], ['dr', 'latin'], ['fr', 'latin'], ['dr', 'latin']]) { setDarijaScript(ecriture); setActiveLang(langue); await ecran.syncArabicScreen(langue); vues.push(`${p.childNodes[0].texte} / ${p.getAttribute('aria-label')} / ${lettre.childNodes[0].texte}`); }
assert.equal(vues[0], vues[2]); assert.equal(vues[0], vues[4]);
assert.ok(ARABE.test(vues[1]) && !ARABE.test(vues[0]) && !/veux|aide/.test(vues[0]), vues.join(' || '));
assert.equal(vues[3], 'Je veux / Avec aide / chat');
assert.ok(vues.every((v) => v.endsWith('/ chat')), 'ce qui est marqué translate="no" ne change pas');
assert.equal(getDarijaScript(), 'latin');
ok('La même page passe du latin à l’arabe et au français, sans rien perdre');
{ // Les fins de ligne et les majuscules, sur la page peinte.
  const lire = async (balise, texte) => { const x = document.createElement(balise); x.append(texte); document.body.replaceChildren(x); await ecran.syncArabicScreen('fr'); await ecran.syncArabicScreen('dr'); return x.childNodes[0].texte; };
  assert.equal(await lire('p', 'نكملو من بعد الغلط'), 'Nkemmlou mn be3d l-\u2060ghlet', '« l- » ne finit jamais une ligne');
  assert.equal(await lire('p', 'شنو هادا؟'), 'Chno hada\u00a0?', '« ? » ne passe pas seul à la ligne');
  assert.equal(await lire('p', '« التفاح » ومن بعد'), '«\u00a0T-\u2060teffa7\u00a0» w mn be3d', 'les guillemets restent avec leur mot');
  assert.equal(await lire('h2', 'كنشوف'), 'Kanchouf', 'un titre a sa majuscule');
  assert.equal(await lire('button', 'نحلو'), 'N7ellou', 'un bouton aussi');
  for (const code of ['KALI-7Q4M', 'ecrire@l-exemple.ma']) assert.equal(await lire('p', code), code, 'un code ou une adresse se copie sans signe invisible');
  assert.equal(await lire('p', 'baba kaysewwel : « nle3bo ? »'), 'Baba kaysewwel\u00a0: «\u00a0nle3bo\u00a0?\u00a0»', 'une phrase écrite à la main aussi');
  { // Un morceau en gras au milieu d'une phrase, et l'invite de la barre vide de Parler, montrée par la feuille de style.
    const x = document.createElement('p'); const gras = document.createElement('b'); gras.append('هاد الليلة'); x.append('ولدك يقدر يقول', gras); x.setAttribute('data-invite', 'لمسو تصويرة باش نبداو');
    x.childNodes.forEach((c, i) => Object.defineProperty(c, 'previousSibling', { value: x.childNodes[i - 1] || null, configurable: true }));
    document.body.replaceChildren(x); await ecran.syncArabicScreen('fr'); await ecran.syncArabicScreen('dr');
    assert.equal(gras.childNodes[0].texte, 'had l-\u2060layla'); assert.ok(!ARABE.test(x.getAttribute('data-invite')), x.getAttribute('data-invite'));
  }
  { // Un titre sur deux lignes : « Mer7ba », puis « f Kalimati », sans majuscule au milieu. Deux lignes qui ne sont pas un titre gardent la leur.
    for (const [balise, suite] of [['h1', 'f Kalimati'], ['div', 'F Kalimati']]) {
      const x = document.createElement(balise); x.append('مرحبا', document.createElement('br'), 'ف كلماتي');
      x.childNodes.forEach((c, i) => Object.defineProperty(c, 'previousSibling', { value: x.childNodes[i - 1] || null, configurable: true }));
      document.body.replaceChildren(x); await ecran.syncArabicScreen('fr'); await ecran.syncArabicScreen('dr'); assert.equal(x.childNodes[2].texte, suite, balise);
    }
  }
  assert.equal((await M('modules/texte-dit.js')).noteEcran('n9iyed l-\u2060ghlet')?.lang, 'dr');
  ok('Aucun petit mot ni signe seul en fin de ligne ; phrases et titres ont leur majuscule');
}

// 5 bis. Un mot glissé dans une phrase est en darija lui aussi : le mot à écrire (T.4), le mot de départ (C.4), le titre d'un puzzle.
{
  const S = await M('modules/section-i18n.js'); setDarijaScript('latin'); S.setActiveLang('dr'); await ecran.syncArabicScreen('dr');
  const X = await M('modules/ex-i18n.js'); const { CATALOG } = await M('modules/catalog.js'); const { darijaOf } = await M('modules/word-lang.js'); const restes = [];
  const emprunt = (fr) => { const d = darijaOf(fr); return [d?.lat, d && enLettresLatines(d.ar)].some((x) => String(x).toLowerCase() === fr.toLowerCase()); }; // « kiwi », « panda » : le même mot
  for (const c of CATALOG.filter((x) => !emprunt(x.fr))) for (const t of [X.exTx(`Écris le mot : ${c.fr}`, 'dr'), S.tx('exShowGoesWith', 'dr', { word: c.fr }), X.exTx(`Puzzle : ${c.fr}`, 'dr'), X.exTx(`Montre-moi ce qui va avec : ${c.fr}`, 'dr')]) {
    const vu = ecran.texteEcran(t); if (vu.endsWith(` ${c.fr}`)) restes.push(vu);
  }
  assert.deepEqual(restes, []);
  // La darija écrite à la main avant la 11.21 reste : la table des écrans y voyait du français et mettait l'arabe de l'école (« Nakoul » → « Aakol »).
  const { DEJA_EN_DARIJA } = await M('modules/section-i18n-dr-latin.js'); assert.ok(DEJA_EN_DARIJA.length > 80);
  assert.deepEqual([...DEJA_EN_DARIJA, 'nakoul', '🏠 Dar w lbas', 'Nghsel 3on9i w idiya w kerchi', 'Nmse7 b l papier'].filter((t) => ecran.texteEcran(t) !== t), []);
  assert.equal(ecran.texteEcran('Manger'), 'Nakoul', 'le français, lui, s’écrit en darija');
  assert.equal(ecran.texteEcran('Darija'), 'Darija', 'le bouton de langue ne s’élargit pas (« D-darija »)');
  ok(`${CATALOG.length} mots de jeux glissés dans quatre phrases : jamais le mot français`);
}

// 5 ter. Une copie de ce que l'écran a écrit ne se retraduit pas (« La choukran » devenait « Choukran », « Fin 7erf ح… » devenait « R9i9 7erf ح… »).
{
  const sources = new Set((await M('modules/filet-arabe.js')).toutesLesPhrases().map(([fr]) => fr));
  for (const f of readdirSync(new URL('../modules/', import.meta.url)).filter((x) => /^textes-ar-\d+\.js$/.test(x))) for (const [fr] of (await M(`modules/${f}`)).TEXTES) sources.add(fr);
  const change = []; let relus = 0; const francais = [];
  for (const fr of [...sources, 'فين حرف ح في لول الكلمة؟'].filter((x) => !/\{\w+\}/.test(x) && /[\p{L}\d]\S*\s+\S*[\p{L}\d]/u.test(x))) {
    const vu = ecran.texteEcran(fr); if (vu === fr || !/[\p{L}\d]\S*\s+\S*[\p{L}\d]/u.test(vu)) continue; // un mot seul (« fil ») peut aussi être un mot français
    relus += 1; if (ecran.texteEcran(vu) !== vu || ecran.texteEcran(vu.replace(/ /g, '\u00a0')) !== vu.replace(/ /g, '\u00a0')) change.push(vu);
    if (ecran.texteEcran(fr) !== vu) francais.push(fr); // et le français, lui, se traduit toujours
  }
  assert.ok(relus > 4500, String(relus)); assert.deepEqual(change, []); assert.deepEqual(francais, []);
  ok(`${relus} phrases écrites, puis relues : aucune ne change`);
}

// 5 quater. Un bout de français glissé dans une phrase à trou (« Rbe7ti molsa9 dyal Fennou le petit fennec ») : écrit en darija, dans chaque table de textes.
// Un nom propre reste tel quel (« Fennou », pas « f nou »).
{
  setDarijaScript('latin'); const S = await M('modules/section-i18n.js'); S.setActiveLang('dr'); await ecran.syncArabicScreen('dr');
  const X = await M('modules/ex-i18n.js'); const C = await M('modules/clinic-i18n.js'); const B = await M('modules/brief-i18n.js'); const J = await M('modules/carnet-i18n.js'); const A = await M('modules/messages-adultes.js'); const P = await M('modules/plan-pro.js');
  const familles = [[Object.keys((await M('modules/section-i18n-dr.js')).TX_DR), (k, v) => S.tx(k, 'dr', v)], [Object.keys(C.CLINIC_FR), (k, v) => C.clinicT(k, 'dr', v)], [Object.keys(B.BRIEF_TEXT), (k, v) => B.briefT(k, 'dr', 'latin', v)],
    [Object.keys(J.CARNET_TEXT), (k, v) => J.carnetT(k, 'dr', 'latin', v)], [Object.keys(A.MESSAGES_ADULTES), (k, v) => A.msg(k, v, 'dr')], [Object.keys(P.PLAN_PRO_TEXT), (k, v) => P.planProT(k, 'dr', 'latin', v)]];
  const restes = []; let trous = 0;
  for (const [cles, ecrire] of familles) for (const k of cles) {
    const noms = [...String(ecrire(k)).matchAll(/\{(\w+)\}/g)].map((x) => x[1]).filter((x) => !['n', 's', 'name', 'nom', 'sister', 'own', 'code'].includes(x));
    for (const nom of noms) { trous += 1; const vu = ecran.texteEcran(ecrire(k, { [nom]: 'le petit fennec' })); if (/fennec|petit/.test(vu)) restes.push(vu); }
  }
  assert.ok(trous > 60, String(trous)); assert.deepEqual(restes, []);
  assert.ok(!/fennec|petit/.test(X.exTx('Écris le mot : {word}', 'dr', { word: 'le petit fennec' })));
  const { FRIENDS } = await M('modules/friends.js');
  for (const ami of FRIENDS) { assert.equal(ecran.texteEcran(ami.name), ami.name); const vu = ecran.texteEcran(S.tx('friendWon', 'dr', { name: ami.name, species: ami.species })); assert.ok(vu.includes(`dyal ${ami.name} `) && !vu.includes(ami.species) && !ARABE.test(vu), vu); }
  ok(`${trous} trous dans les phrases : jamais un bout de français ; les ${FRIENDS.length} amis gardent leur nom`);
}

// 5 quinquies. Le scratch se dit « السكراتش » partout : le mot validé par Aziz le 22 décembre 2026. « لصاق » reste la colle.
{
  const S = await M('modules/section-i18n.js'); const { GOALS } = await M('modules/goals.js'); const { DARIJA } = await M('modules/phrases-darija.js');
  const but = GOALS.find((g) => g.id === 'U.2'); assert.match(but.title, /scratch/);
  const textes = DARIJA.filter(([fr]) => /scratch/i.test(fr)).map(([, dr]) => dr); assert.equal(textes.length, 2);
  setDarijaScript('arabic'); S.setActiveLang('dr'); textes.push(S.goalTitle(but, 'dr'));
  for (const t of textes) { assert.ok(t.includes('السكراتش') && !t.includes('لصاق'), t); assert.match(enLettresLatines(t), /s-scratch/); }
  setDarijaScript('latin'); await ecran.syncArabicScreen('dr'); const vu = ecran.texteEcran(S.goalTitle(but, 'dr'));
  assert.equal(vu, 'Nseddou s-scratch wla zrar kbir');
  ok(`${textes.length} textes nomment le scratch avec le mot d’Aziz, dans les deux écritures`);
}

// 6. Hors ligne : les deux fichiers neufs sont dans la liste gardée par le téléphone.
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
for (const f of ['ecriture-latine.js', 'section-i18n-dr-latin.js']) assert.ok(sw.includes(`./modules/${f}`), `${f} manque dans sw.js`);
assert.ok(readdirSync(new URL('../modules/', import.meta.url)).includes('ecriture-latine.js'));
ok('L’écriture latine marche sans internet');
process.exit(0);
