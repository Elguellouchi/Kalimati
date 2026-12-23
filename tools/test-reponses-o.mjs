#!/usr/bin/env node
// test-reponses-o.mjs — 11.07 : les réponses 30, 31, 33, 34 et 35 d'Aziz (23/12/2026), et ses listes de lettres (lignes 111 à 128).
// Les ateliers et le dossier sont vraiment ouverts et touchés dans une petite fausse page ; le journal dit ce qui est entendu, et par quelle voix.
// Un deuxième passage fait comme si Aziz venait d'accepter le nouveau son de « طين » (SONS_A_REFAIRE vide).
// Node seul, sans dépendance. RACINE=/autre/copie essaie une autre version de l'application.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = fileURLToPath(import.meta.url);
const F = await import('./fausse-page-j.mjs');
const { ROOT, journal, attendre, jusque, tables, rejets } = F;
const M = (f) => import(path.join(ROOT, f));
const speech = await M('speech.js'); const db = await M('db.js');
const { setActiveLang } = await M('modules/section-i18n.js'); const { syncArabicScreen, arabicText } = await M('modules/ecran-arabe.js');
const { hasFrench, toArabic } = await M('modules/texte-arabe.js'); const langues = await M('modules/languages.js');
const O = await M('modules/ex-ortho.js'); const dossier = await M('modules/ortho-report.js');
const mots = await M('modules/ortho-mots-arabe.js').catch(() => ({})); // absent avant la 11.07

const langue = async (l, ecriture = 'arabe') => { langues.setDarijaScript(ecriture); setActiveLang(l); await syncArabicScreen(l); await speech.loadDefaultVoices(); };
let nettoyer = [];
const quitter = async () => { for (const f of nettoyer) await f(); nettoyer = []; speech.stopSpeaking(); document.body.replaceChildren(); await attendre(3); journal.length = 0; };
const montrer = async (el) => { document.body.replaceChildren(el); await attendre(10); return el; };
const atelier = (lang) => montrer(O.orthoScreen({ lang, parent: true, onCleanup: (f) => nettoyer.push(f) }));
const boutons = (el) => el.querySelectorAll('button');
const bouton = (el, re) => boutons(el).find((b) => re.test(b.textContent));
const onglets = (el) => el.querySelectorAll('.seg').at(0).querySelectorAll('button');
const ouvrirDossier = () => montrer(dossier.orthoReportScreen({ back() {}, openScreen() {} })).then(async (el) => { await jusque(() => /Dernières voix|ne peut pas être lu/.test(el.textContent)); return el; });
const nu = (t) => String(t || '').replace(/[\u064B-\u0652\u0640]/g, '').trim().toLowerCase(); // le son français de « pain » porte le nom de la carte : « Pain »
const entendu = async (faire) => { speech.stopSpeaking(); await attendre(2); journal.length = 0; faire(); await jusque(() => journal.length > 0, 1200); await attendre(15); return journal.map((x) => ({ ...x })); };
const sansTelephone = (dits, quoi) => { assert.ok(dits.length, `${quoi} : rien n'est dit`); assert.deepEqual(dits.filter((x) => x.voix !== 'dr').map((x) => `${x.voix} : ${x.texte}`), [], `${quoi} : voix du téléphone`); };
const traduit = (texte, ou) => { for (const l of ['ar', 'dr']) assert.ok(!hasFrench(toArabic(texte, l)), `${ou} (${l}) reste en français : ${toArabic(texte, l)}`); };

// Une voix d'enfant déjà gardée dans le téléphone, avec le nom de son mot.
const rangerVoix = (id, mot) => { if (!tables.has('recordings')) tables.set('recordings', new Map()); tables.get('recordings').set(id, { id, key: `ortho:${mot}`, ts: 1, kind: 'child-voice', blob: new Blob([id]) }); };

const erreurs = [];
async function reponse(n, nom, fn) {
  let mal = '';
  try { await fn(); } catch (e) { mal = String(e?.message || e).split('\n').slice(0, 6).join(' '); erreurs.push(`${n} : ${mal}`); }
  await quitter();
  console.log(`${mal ? '❌' : '✅'} ${n} — ${nom}`);
}

const LATIN = { kelb: 'كلب', '9elb': 'قلب', sif: 'سيف', ssif: 'صيف' };
// Une paire jouée jusqu'à la bonne réponse : ce qui est dit, ce qui est écrit, ce qui est noté.
async function jouerPaire(lang) {
  const el = await atelier(lang); journal.length = 0; onglets(el).at(-1).click(); await jusque(() => el.querySelectorAll('button.choice').length === 2 && journal.length > 0, 1500); await attendre(10);
  const choix = el.querySelectorAll('button.choice'); if (choix.length !== 2) { const texte = el.textContent; await quitter(); return { texte, choix: [] }; }
  const dit = journal.map((x) => ({ ...x })); journal.length = 0;
  const images = choix.map((c) => c.querySelector('.emoji')?.textContent || c.querySelector('img')?.getAttribute('src') || '');
  const bon = choix.find((c) => [nu(c.querySelector('.label').textContent), LATIN[c.querySelector('.label').textContent]].includes(nu(dit[0]?.texte))); assert.ok(bon, `« ${dit[0]?.texte} » n'est pas sous une image`);
  bon.click(); await jusque(() => tables.get('ortho_logs')?.size > 0); await attendre(25);
  const apres = journal.map((x) => ({ ...x })); const note = (await db.getAllOrthoLogs()).at(-1);
  tables.get('ortho_logs')?.clear(); const ecrits = choix.map((c) => c.querySelector('.label').textContent); await quitter();
  return { dit, choix: ecrits, images: Object.fromEntries(ecrits.map((e, i) => [e, images[i]])), apres, note };
}
const PAIRES = ['تين / طين', 'سيف / صيف', 'كلب / قلب'];
const paireDe = (mot) => PAIRES.find((p) => p.split(' / ').includes(mot));
async function pairesVues(lang, fois) {
  const vues = new Set(); const parties = [];
  for (let i = 0; i < fois; i += 1) { const p = await jouerPaire(lang); parties.push(p); const [a, b] = p.choix; if (a) { assert.equal(paireDe(a), paireDe(b), `« ${a} » et « ${b} » ne vont pas ensemble`); vues.add(paireDe(a) || `${a} / ${b}`); } }
  return { vues: [...vues].sort(), parties };
}

if (process.argv.includes('--sons-arrives')) {
  await reponse('35 bis', 'en darija, la paire تين / طين revient quand le son de « طين » est accepté', async () => {
    await langue('dr'); const { SONS_A_REFAIRE } = await import(path.join(ROOT, 'modules/ortho-mots-arabe.js')); assert.deepEqual([...SONS_A_REFAIRE], ['طين']); SONS_A_REFAIRE.clear();
    const { vues, parties } = await pairesVues('dr', 40);
    assert.deepEqual(vues, [...PAIRES].sort());
    for (const p of parties) sansTelephone(p.dit, p.choix.join(' / '));
  });
  if (erreurs.length) { console.error(erreurs.join('\n')); process.exit(1); }
  process.exit(0);
}

// ---------- 30 : « المرحاض » partout en arabe classique, « طواليط » partout en darija ----------
await reponse(30, 'toilettes : « المرحاض » en arabe classique, « طواليط » en darija', async () => {
  await langue('ar');
  const autres = /بيت الما|دورة المياه|التواليت|بيت الخلاء/; let vus = 0;
  const lignes = [];
  for (let i = 1; i <= 11; i += 1) for (const [fr, ar, dr] of (await M(`modules/textes-ar-${i}.js`)).TEXTES) lignes.push([fr, ar, dr]);
  for (const [fr, ar] of lignes) {
    assert.doesNotMatch(ar, autres, fr);
    if (!/toilettes|twalit/i.test(fr) || /\{\d\}/.test(fr) || /sans rappel$/.test(fr) && !/^Toilettes/.test(fr)) continue;
    vus += 1; assert.match(toArabic(fr, 'ar'), /المرحاض/, `${fr} → ${toArabic(fr, 'ar')}`); assert.match(toArabic(fr, 'dr'), /طواليط/, `${fr} → ${toArabic(fr, 'dr')}`);
  }
  assert.ok(vus >= 20, `${vus} textes`);
  // Les réglages : la liste des trois raccourcis de l'enfant.
  const { kidShortcutsSettingsBox } = await M('modules/kid-requests.js');
  for (const [l, mot] of [['ar', 'المرحاض'], ['dr', 'طواليط'], ['fr', 'Toilettes']]) { await langue(l); assert.ok(kidShortcutsSettingsBox({ state: { lang: l } }).querySelectorAll('option').some((o) => o.textContent === mot), `raccourci ${l}`); }
  // Le conseil « le même mot partout » nomme le mot de la carte. « قولوا » : l’adulte est au pluriel (réponse 28).
  const { TIPS } = await M('modules/tips-cards.js'); const carte = { id: 'c-besoins-toilettes', fr: 'Toilettes', dr: 'Twalit', ar: 'طواليط', gram: 'social' };
  const conseil = JSON.stringify(TIPS.find((t) => JSON.stringify(t).includes('Si la carte dit « Toilettes »')));
  assert.equal(langues.cardWord(carte, 'ar'), 'المرحاض'); assert.ok(conseil.includes('إذا قالت البطاقة « المرحاض »، قولوا « المرحاض »'), 'conseil'); assert.ok(conseil.includes('« طواليط »'));
  // Les cartes d'urgence, dans les deux langues.
  const { clinicHome, closeClinic } = await M('modules/clinique.js');
  for (const [l, mot] of [['ar', 'المرحاض'], ['dr', 'طواليط']]) {
    await langue(l); closeClinic(); const el = await montrer(clinicHome({ lang: l, cards: [], parent: true }));
    bouton(el, /🆘/)?.click(); await attendre(10); assert.ok(el.textContent.includes(mot), `carte d'urgence ${l}`); assert.doesNotMatch(el.textContent, /الحمام|بيت الما/); closeClinic();
  }
});

// ---------- 31 : « الأخصائي / الأخصائية » en arabe classique, « الطبيبة » sur la carte darija, une forme neutre ailleurs ----------
await reponse(31, 'thérapeute : « الأخصائي / الأخصائية », jamais un seul genre', async () => {
  const carte = { id: 'c-personnes-therapist', fr: 'Thérapeute', dr: 'Tbiba', ar: 'الطبيبة', gram: 'person' };
  assert.equal(langues.cardWord(carte, 'ar'), 'الأخصائي / الأخصائية'); assert.match(nu(langues.cardSpeechText(carte, 'ar')), /^الأخصائي أو الأخصائية$/);
  assert.equal(langues.cardWord(carte, 'de'), 'Therapeutin / Therapeut'); assert.equal(langues.cardSpeechText(carte, 'de'), 'Therapeutin oder Therapeut');
  const attendus = { en: 'Therapist', es: 'Terapeuta', it: 'Terapista', pt: 'Terapeuta', nl: 'Therapeut', tr: 'Terapist', zh: '治疗师' };
  for (const [l, mot] of Object.entries(attendus)) assert.equal(langues.cardWord(carte, l), mot);
  assert.equal(langues.cardWord({ ...carte, fr: 'Nomtest', ar: '' }, 'ar'), 'Nomtest', 'un prénom écrit par le parent reste');
  langues.setDarijaScript('arabe'); assert.equal(langues.cardWord(carte, 'dr'), 'الطبيبة'); assert.ok(speech.defaultVoiceUrl(carte, 'dr') || !F.index.dr[carte.id], 'son de la carte');
  await langue('dr'); assert.match(speech.defaultVoiceUrl(carte, 'dr'), /c-personnes-therapist\.mp3/, 'la carte darija garde son son');
  let vus = 0;
  for (let i = 1; i <= 11; i += 1) for (const [fr, ar] of (await M(`modules/textes-ar-${i}.js`)).TEXTES) {
    if (!/th[ée]rapeute/i.test(fr)) continue;
    vus += 1; assert.match(ar, /(?:ال|لل)أخصائي \/ (?:ال|لل)أخصائية/, `${fr} → ${ar}`); assert.doesNotMatch(ar, /معالج/, fr);
  }
  assert.ok(vus >= 20, `${vus} textes`);
  assert.equal(toArabic('Thérapeute', 'dr'), 'الطبيبة'); assert.match(toArabic('Espace thérapeute · cabinet de plusieurs enfants', 'dr'), /الأخصائي \/ الأخصائية/);
  // La phrase de l'enfant en darija : une carte sans mot darija reprend « الطبيبة », jamais un troisième mot.
  const { inflectStrip } = await M('modules/morphology.js'); const { defaultCards } = await M('data.js'); const mange = defaultCards().find((c) => c.id === 'c-actions-manger');
  const phrase = inflectStrip([{ card: { ...carte, dr: '', ar: '' }, lang: 'dr' }, { card: mange, lang: 'dr' }]).sentenceAr; assert.match(phrase, /^الطبيبة/); assert.doesNotMatch(phrase, /معالج/);
});

// ---------- 33 : en arabe classique, Articulation est cachée ; rien d'autre n'est vide ----------
await reponse(33, 'arabe classique : l’onglet Articulation est caché, sa liste est prête, les anciens essais restent lisibles', async () => {
  await langue('ar');
  const el = await atelier('ar'); const noms = onglets(el).map((b) => b.textContent);
  assert.deepEqual(noms, ['🎈 Parcours', '🎭 Masque', '🧱 Phrases', '🤝 Situations', '👂 Sons']); assert.match(el.textContent, /Cinq ateliers/); traduit(el.querySelector('.note').textContent, 'phrase d’accueil');
  for (let i = 0; i < noms.length; i += 1) { onglets(el)[i].click(); await attendre(15); assert.ok(onglets(el)[i].classList.contains('active')); assert.ok(el.children.at(-1).children.at(-1).textContent.length > 20, `${noms[i]} : onglet vide`); assert.doesNotMatch(el.textContent, /Modèle|Articulation/); }
  await quitter();
  for (const l of ['fr', 'dr', 'en']) { await langue(l); const autre = await atelier(l); assert.equal(onglets(autre).length, 6, l); assert.match(autre.textContent, /Six ateliers/); await quitter(); }

  // Le dossier, en arabe : sans essai, aucun renvoi vers l'onglet caché ; avec d'anciens essais, ils sont là, et comptés comme avant.
  await langue('ar'); tables.get('ortho_logs')?.clear();
  let d = await ouvrirDossier(); assert.match(d.textContent, /Aucune voix enregistrée/); assert.doesNotMatch(d.textContent, /atelier Articulation|Matrice des sons/); await quitter();
  for (let i = 0; i < 5; i += 1) await O.logOrtho({ protocol: 'dttc', target: 'pantalon', phoneme: '/p/', step: 2, result: 'exact', recordingId: i ? null : 'voix-1' });
  rangerVoix('voix-1', 'pantalon');
  d = await ouvrirDossier(); const cases = d.querySelectorAll('.phoneme-cell'); assert.equal(cases.length, 1); assert.match(cases[0].textContent, /\/p\/100 % exact0 % approx · 5 essai\(s\)✅ acquis/); assert.match(d.textContent, /pantalon/);

  // La liste acceptée par Aziz est prête, derrière un seul interrupteur : l'atelier s'ouvre et tient debout avec elle.
  assert.equal(mots.ARTICULATION_EN_ARABE, false); assert.equal(mots.articulationMontree('ar'), false); assert.equal(mots.articulationMontree('dr'), true);
  verifierListe(mots.CIBLES_ARABE, ['بيت خبز كلب', 'موز سمك قلم', 'تمساح كتاب بيت', 'كتاب سكر ديك', 'شمس مشط ريش', 'سمك كرسي شمس', 'رمان كرة قمر', 'ليمون كلب جمل', 'فراشة تفاحة خروف']);
  await quitter(); const pret = await montrer(O.dttcWorkshop({ lang: 'ar', parent: true, onCleanup: (f) => nettoyer.push(f) }));
  assert.match(pret.textContent, /ب · \/b\//); assert.match(pret.textContent, /بيت/); const dits = await entendu(() => bouton(pret, /Modèle/).click()); assert.equal(dits[0]?.texte, 'بيت'); assert.equal(dits[0].voix, 'téléphone ar-SA');
});

function verifierListe(cibles, attendu) {
  const lettres = [...'بمتكشسرلف'];
  lettres.forEach((lettre, i) => {
    const siennes = cibles.filter((c) => c.letter === lettre && c.place); assert.deepEqual(siennes.map((c) => c.ar), attendu[i].split(' '), `les trois mots de ${lettre}`);
    const [debut, milieu, fin] = siennes.map((c) => c.ar);
    assert.equal(debut[0], lettre, `${lettre} au début de ${debut}`); assert.ok(milieu.slice(1, -1).includes(lettre) && milieu[0] !== lettre, `${lettre} au milieu de ${milieu}`); assert.equal(fin.at(-1), lettre, `${lettre} à la fin de ${fin}`);
    assert.deepEqual(siennes.map((c) => c.place), ['debut', 'milieu', 'fin']); assert.equal(cibles.find((c) => c.letter === lettre && c.level === 1).ar[0], lettre);
  });
  assert.equal(cibles.length, 36);
}

// ---------- 34 : en darija, la lettre au début, au milieu, à la fin ----------
await reponse(34, 'darija : 9 lettres, la lettre au début, au milieu, puis à la fin, « comme à l’école »', async () => {
  await langue('dr'); tables.get('ortho_logs')?.clear(); tables.get('recordings')?.clear();
  const liste = { ب: 'بابا خبز كلب', م: 'ماما سمك فم', ت: 'تمساح كتاب بيت', ك: 'كتاب سكر سمك', ش: 'شمس مشطة كرش', س: 'سمك كرسي كاس', ر: 'رجل كورة حمار', ل: 'ليمون كلب جمل', ف: 'فروج تفاحة نيف' };
  const sons = { ب: '/b/', م: '/m/', ت: '/t/', ك: '/k/', ش: '/ʃ/', س: '/s/', ر: '/r/', ل: '/l/', ف: '/f/' };
  const places = [['Au début', /est au début du mot/, 'debut'], ['Au milieu', /est au milieu du mot/, 'milieu'], ['À la fin', /est à la fin du mot/, 'fin']];
  const el = await atelier('dr'); onglets(el)[2].click(); await attendre(10);
  const pastilles = () => el.querySelector('.dttc-pickers').children; const nomme = (rangee, texte) => pastilles()[rangee].children.find((b) => b.textContent === texte);
  assert.deepEqual(pastilles()[0].children.map((b) => b.textContent), Object.entries(sons).map(([l, s]) => `${l} · ${s}`));
  let notes = 0;
  for (const [lettre, son] of Object.entries(sons)) for (const [i, [court, phrase, id]] of places.entries()) {
    nomme(0, `${lettre} · ${son}`).click(); nomme(1, court).click(); const mot = liste[lettre].split(' ')[i];
    assert.equal(el.querySelector('.dttc-word').textContent, mot, `${lettre}, ${court}`);
    const texte = el.querySelector('.dttc-place').textContent; assert.match(texte, phrase); assert.ok(texte.includes(lettre)); traduit(texte, 'place de la lettre'); traduit(court, 'pastille');
    const dits = await entendu(() => bouton(el, /Modèle/).click()); sansTelephone(dits, `${lettre} ${mot}`); assert.equal(nu(dits[0].texte), mot);
    bouton(el, /✅ Exact/).click(); notes += 1; await jusque(async () => (await db.getAllOrthoLogs()).length === notes); await attendre(5);
    const note = (await db.getAllOrthoLogs()).sort((a, b) => a.ts - b.ts).at(-1); assert.equal(note.phoneme, son); assert.equal(note.position, id); assert.equal(note.protocol, 'dttc');
  }
  // Les syllabes restent, avec leur son ; « ف » a la sienne.
  for (const [lettre, son] of Object.entries(sons)) { nomme(0, `${lettre} · ${son}`).click(); nomme(1, 'Syllabe').click(); sansTelephone(await entendu(() => bouton(el, /Modèle/).click()), `syllabe de ${lettre}`); }
  // « Sans aide » : la syllabe et le mot sans image juste (le sucre) ne sont pas proposés ; le mot attendu n'est pas écrit.
  nomme(0, 'ك · /k/').click(); bouton(el, /Je dis sans aide/).click(); assert.deepEqual(pastilles()[1].children.map((b) => b.textContent), ['Au début', 'À la fin']); assert.equal(el.querySelector('.dttc-word'), null);
  await quitter();

  // Dans l'écriture latine choisie par le parent, le mot est en lettres latines, et c'est toujours la vraie voix.
  await langue('dr', 'latin'); const latin = await atelier('dr'); onglets(latin)[2].click(); await attendre(5); assert.equal(latin.querySelector('.dttc-word').textContent, 'Baba'); sansTelephone(await entendu(() => bouton(latin, /Modèle/).click()), 'Baba'); await quitter(); await langue('dr');

  // Le français ne change pas : mêmes sons, mêmes niveaux, pas de place.
  await langue('fr'); const fr = await atelier('fr'); onglets(fr)[2].click(); await attendre(5); assert.deepEqual(fr.querySelector('.dttc-pickers').children[0].children.map((b) => b.textContent), ['/p/', '/b/', '/m/', '/t/', '/k/', '/ʃ/', '/s/', '/r/', '/l/']);
  assert.deepEqual(fr.querySelector('.dttc-pickers').children[1].children.map((b) => b.textContent), ['Syllabe', 'Mot court', 'Mot long']); assert.equal(fr.querySelector('.dttc-place'), null); await quitter();

  // Un mot qui n'a pas de son attend : il n'est pas proposé, et rien n'est dit par le téléphone.
  verifierListe(mots.CIBLES_DARIJA, Object.values(liste)); const cible = mots.CIBLES_DARIJA.find((c) => c.ar === 'فروج'); cible.ar = 'فروجسانصوت';
  await langue('dr'); const sans = await atelier('dr'); onglets(sans)[2].click(); await attendre(5); sans.querySelector('.dttc-pickers').children[0].children.at(-1).click();
  assert.deepEqual(sans.querySelector('.dttc-pickers').children[1].children.map((b) => b.textContent), ['Syllabe', 'Au milieu', 'À la fin']); cible.ar = 'فروج'; await quitter();
});

await reponse('34 (dossier)', 'les essais et les voix d’avant restent lisibles, sans être recalculés', async () => {
  await langue('dr'); tables.get('ortho_logs')?.clear(); tables.get('recordings')?.clear();
  const avant = [['Khobz', '/k/', 'exact'], ['Khobz', '/k/', 'exact'], ['Tomobil', '/t/', 'approx'], ['Safi', '/s/', 'fail'], ['Rmmana', '/r/', 'exact']];
  for (const [target, phoneme, result] of avant) await O.logOrtho({ protocol: 'dttc', target, phoneme, step: 2, result });
  for (let i = 0; i < 14; i += 1) { rangerVoix(`v${i}`, 'Tomobil'); await O.logOrtho({ protocol: 'dttc', target: 'Tomobil', phoneme: '/t/', step: 2, result: 'exact', recordingId: `v${i}`, ts: i }); }
  const copie = JSON.stringify([...tables.get('ortho_logs').values()]);
  const d = await ouvrirDossier(); const cases = d.querySelectorAll('.phoneme-cell').map((c) => c.textContent);
  assert.equal(cases.length, 9, 'neuf lettres'); assert.ok(cases.some((c) => /^ك · \/k\/100 % exact0 % approx · 2 essai/.test(c)), cases.join(' | ')); assert.ok(cases.some((c) => /^ف · \/f\/—pas encore testé/.test(c))); assert.ok(!cases.some((c) => c.includes('/p/')));
  const avis = d.querySelectorAll('.note').find((n) => n.textContent.includes('Avant la version 11.07')); assert.match(avis.textContent, /Ces essais restent comptés/); traduit(avis.textContent, 'avis du dossier'); assert.match(arabicText(avis.textContent), /خبز، طوموبيل، صافي/);
  // Quatorze voix d'un mot retiré : toutes se retrouvent, et une voix s'efface en deux touchers.
  const lignes = () => d.querySelectorAll('.audio-row'); assert.equal(lignes().length, 12); bouton(d, /Voir les voix plus anciennes/).click(); assert.equal(lignes().length, 14); assert.equal(bouton(d, /plus anciennes/), undefined);
  const poubelle = lignes()[0].querySelectorAll('button').at(-1); poubelle.click(); await attendre(5); assert.equal(tables.get('recordings').size, 14, 'un seul toucher n’efface rien'); F.avancerHeure(1000); poubelle.click(); await jusque(() => tables.get('recordings').size === 13); assert.equal(tables.get('recordings').size, 13);
  assert.equal(JSON.stringify([...tables.get('ortho_logs').values()]), copie, 'aucun essai réécrit');
  for (const t of ['Voir les voix plus anciennes', 'Effacer cette voix', 'Effacé.']) traduit(t, 'dossier');
  await quitter(); await langue('fr'); const fr = await ouvrirDossier(); assert.ok(fr.querySelectorAll('.phoneme-cell').some((c) => /^\/p\//.test(c.textContent)));
  tables.get('ortho_logs').clear(); tables.get('recordings').clear();
});

// ---------- 35 : de vraies paires ----------
await reponse(35, '« Deux mots qui se ressemblent » : de vraies paires, avec la bonne voix et les bonnes images', async () => {
  tables.get('ortho_logs')?.clear(); await langue('ar'); const ar = await pairesVues('ar', 40); assert.deepEqual(ar.vues, [...PAIRES].sort());
  const contrastes = { 'تين / طين': 'ت/ط', 'سيف / صيف': 'س/ص', 'كلب / قلب': 'ك/ق' };
  const images = { تين: './assets/mulberry/fig.svg', طين: '🟫💧', سيف: '🗡️', صيف: '☀️🏖️', كلب: '🐶', قلب: '❤️' };
  assert.ok(fs.existsSync(path.join(ROOT, images.تين))); assert.ok(fs.readFileSync(path.join(ROOT, 'assets/manifest.json'), 'utf8').includes('mulberry/fig.svg'), 'le dessin est gardé hors connexion');
  for (const p of ar.parties) {
    assert.equal(p.note.target, p.dit[0].texte); assert.equal(p.note.phoneme, contrastes[paireDe(p.note.target)]); assert.equal(p.note.protocol, 'phono'); assert.equal(p.note.result, 'exact');
    for (const mot of p.choix) assert.equal(p.images[mot], images[mot], `image de ${mot}`); assert.equal(p.apres[0]?.texte, p.dit[0].texte, 'le mot est redit après la bonne réponse');
  }
  await langue('dr'); const dr = await pairesVues('dr', 12); assert.deepEqual(dr.vues, [...PAIRES].sort().filter((p) => !p.includes('طين')), 'en darija : les paires dont les deux sons sont là et acceptés (« طين » est à refaire)');
  for (const p of dr.parties) { sansTelephone(p.dit, 'mot de la paire'); sansTelephone(p.apres.slice(0, 1), 'mot redit'); }
  await langue('dr', 'latin'); const lat = await jouerPaire('dr'); assert.ok(['9elb/kelb', 'sif/ssif'].includes([...lat.choix].sort().join('/')), lat.choix.join('/')); sansTelephone(lat.dit, 'paire en lettres latines'); assert.match(lat.note.target, /^(?:كلب|قلب|سيف|صيف)$/);
  await langue('fr'); const fr = await jouerPaire('fr'); assert.ok(fr.choix.every((m) => /^[a-zéû]+$/.test(m)), `en français, rien ne change : ${fr.choix}`); assert.match(fr.note.phoneme, /^.\/.$/);
  traduit('Les sons de ce jeu ne sont pas encore prêts.', 'message du jeu qui attend');
  const suite = spawnSync(process.execPath, [ICI, '--sons-arrives'], { encoding: 'utf8', env: { ...process.env, RACINE: ROOT } });
  assert.equal(suite.status, 0, `${suite.stdout}${suite.stderr}`.slice(0, 800));
});

await attendre(20);
if (rejets.length) erreurs.push(`promesses rejetées : ${rejets.map((e) => e?.message || e).join(' ; ')}`);
if (erreurs.length) { console.error(`\n❌ ${erreurs.length} défaut(s)\n- ${erreurs.join('\n- ')}`); process.exit(1); }
console.log('\n✅ Réponses O (30, 31, 33, 34, 35) : toilettes, thérapeute, lettres « comme à l’école », vraies paires');
process.exit(0);
