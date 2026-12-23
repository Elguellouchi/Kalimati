// test-reponses-s.mjs — 11.07, réponses d'Aziz (mots darija et sens des cartes) : 9, 10, 11, 12, 13, 15, 18, et les sons des réponses 14, 24, 52.
// La vraie application est ouverte dans Node (page-factice.mjs) : on touche, on lit l'écran, on écoute ce qui est dit.
// Usage : node tools/test-reponses-s.mjs
import assert from 'node:assert/strict';
import { dodo, entendu, garder, lire, ouvrirLApplication, partir } from './page-factice.mjs';

const M = (f) => import(`../modules/${f}.js`);
const essais = [];
const essai = (n, titre, faire) => essais.push({ n, titre, faire });
const app = await ouvrirLApplication({ lang: 'fr' });
const { state } = app;
const { setActiveLang } = await M('section-i18n');
const { syncArabicScreen, arabicText } = await M('ecran-arabe');
const { setDarijaScript } = await M('languages');
const S = await import('../speech.js');
await S.voicesReady?.();
const langue = async (lang) => { garder('lang', lang); state.strip = []; await app.refreshAfterDataUpdate({ entier: true }); await dodo(60); setActiveLang(lang); await syncArabicScreen(lang); assert.equal(state.lang, lang); };
const ecouter = async (geste, ms = 200) => { entendu.length = 0; await geste(); await dodo(ms); return entendu.map((e) => e.texte); };
const acceptes = new Set(Object.values(JSON.parse(lire('tools/sons-valides.json'))).map(([texte]) => texte));
const lettres = (t) => String(t).replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
const aucunFrancais = (t) => assert.doesNotMatch(String(t), /[A-Za-zÀ-ÿ]{2}/, t);

// Branche des sons : ces mots choisis par Aziz attendent leur enregistrement. La branche n'est réunie qu'avec eux ; la liste se vide alors.
const SONS_ATTENDUS = ['نفاخة', 'حبس', 'الكورة', 'الجردة', 'البيضة', 'البنانة', 'الطابليط', 'المونيكا', 'الطياشة', 'الطوموبيل', 'الترامبولين', 'عطاني', 'عطاتني', 'عطاوني', 'يعطيني', 'تعطيني'];
const horsAttente = (morceaux) => morceaux.filter((m) => !m.split(/\s+/).some((mot) => SONS_ATTENDUS.includes(mot)));

// ---------- 9. « En colère » = مقلق, « Calme » = هادي, partout ----------
essai(9, '« En colère » = مقلق et « Calme » = هادي dans l’atelier du miroir, les jeux d’émotions et le coin calme', async () => {
  await langue('dr');
  const { mirrorWorkshop } = await M('atelier-miroir');
  const miroir = mirrorWorkshop({ lang: 'dr', parent: false }); document.body.append(miroir);
  const pastilles = miroir.querySelectorAll('.atelier-pill');
  assert.deepEqual(pastilles.map((p) => p.querySelector('b').textContent), ['فرحان', 'حزين', 'مقلق', 'هادي']);
  assert.deepEqual(await ecouter(() => pastilles[2].click()), ['مقلق'], 'dit comme écrit'); assert.equal(entendu[0].par, 'son');
  assert.deepEqual(await ecouter(() => miroir.querySelectorAll('.atelier-pill')[3].click()), ['هادي']); assert.equal(entendu[0].par, 'son');
  miroir.remove();
  const { EMOTIONS } = await M('visuals'); const { emotionWord } = await M('ex-emotions');
  const colere = emotionWord(EMOTIONS.find((e) => e.id === 'colere'), 'dr'); assert.match(colere, /^مقلقة?$/); assert.ok(acceptes.has(colere), 'son accepté par Aziz');
  assert.match(emotionWord(EMOTIONS.find((e) => e.id === 'calme'), 'dr'), /^هادية?$/);
  setDarijaScript('latin'); assert.match(emotionWord(EMOTIONS.find((e) => e.id === 'colere'), 'dr'), /^Mqel/); setDarijaScript('arabe');
  const { openCalm, closeCalm } = await M('calm'); openCalm('dr'); await dodo(60);
  const fenetre = document.body.querySelector('.calm-overlay'); const fini = fenetre.querySelectorAll('button').filter((b) => /هاد|calme$/.test(b.textContent));
  assert.equal(fini.length, 3); for (const b of fini) assert.match(b.textContent, /^😌 أنا هادية?$/);
  await ecouter(() => fini[0].click(), 0); for (let i = 0; i < 100 && !entendu.some((e) => /برافو/.test(e.texte)); i += 1) await dodo(50);
  assert.ok(entendu.some((e) => e.texte === 'برافو، أنا هادئة' && e.par === 'son'), `même son qu’avant (écrit هادئة dans la liste des sons) : ${JSON.stringify(entendu)}`); assert.ok(entendu.every((e) => e.par === 'son'));
  assert.match(fenetre.querySelector('.calm-text').textContent, /^برافو، أنا هادية? 🌈$/); closeCalm(); await dodo(60);
  for (const t of ['En colère', 'Je suis en colère', 'Je me fâche']) assert.match(arabicText(t, 'dr'), /مقلق|كنتقلق/, t);
  assert.equal(state.cards.find((c) => c.id === 'c-besoins-calme').ar, 'نتهدّن', 'la carte « Calme » (je veux me calmer) ne change pas');
  // Aucun autre mot pour « en colère » dans les textes de l'enfant (« Fâché » et « Colère », deux autres cartes du lexique, gardent le leur).
  for (const f of ['atelier-miroir', 'section-i18n-dr-ar', 'section-i18n-emotions', 'feelings', 'calm', 'spaces', 'clinique', 'lot-l-i18n', 'mood-meter', 'morphology-data', 'stories', 'utterance-stats']) assert.doesNotMatch(lire(`modules/${f}.js`).replace(/\/\/.*$/gm, ''), /مغضوب|غضبان|معصب/, f);
});

// ---------- 11. Le ballon gonflable ----------
essai(11, '🎈 : « Ballon gonflable », بالون en arabe ; l’habit, le renforçateur et les phrases disent نفاخة en darija', async () => {
  const { openWardrobe } = await M('rewards-kids');
  const habit = async (lang) => { await langue(lang); openWardrobe(); await dodo(30); const b = document.body.querySelectorAll('.wardrobe-item').find((x) => x.textContent.includes('🎈')); const nom = b.getAttribute('aria-label'); document.body.querySelectorAll('.kid-overlay').forEach((o) => o.remove()); return nom; };
  assert.match(await habit('fr'), /^Ballon gonflable, 3 étoiles$/);
  assert.equal(arabicText(await habit('ar'), 'ar'), 'بالون، الثمن بالنجوم: 3');
  for (const [lang, mot] of Object.entries({ en: 'Balloon', es: 'Globo', de: 'Luftballon', it: 'Palloncino', pt: 'Balão', nl: 'Ballon', tr: 'Balon', zh: '气球' })) assert.ok((await habit(lang)).startsWith(mot), lang);
  // Le renforçateur 🎈 aussi. La photo déjà mise par la famille sous « Ballon » reste liée.
  const { REINFORCERS } = await M('content'); const { keyFor } = await M('visuals');
  const r = REINFORCERS.find((x) => x.emoji === '🎈'); assert.equal(r.id, 'ballon', 'les choix déjà notés gardent leur identifiant'); assert.equal(r.fr, 'Ballon gonflable'); assert.equal(keyFor(r), keyFor({ fr: 'Ballon' }));
  assert.equal(arabicText('Ballon', 'dr'), 'كورة', 'le ballon de foot ⚽ ne change pas'); assert.equal(arabicText('Ballon', 'ar'), 'كرة');
  await langue('dr');
  assert.equal(arabicText(await habit('dr'), 'dr').split('،')[0], 'نفاخة'); assert.equal((await ecouter(() => S.sayWordIn(r.fr, 'dr'))).join(' '), 'نفاخة', 'dit comme écrit'); assert.equal(entendu.every((e) => e.par === 'son'), !SONS_ATTENDUS.includes('نفاخة'), 'enregistrement attendu');
  for (const t of ['🎈 Gonfler', 'Je gonfle le ballon', '🎉 Le ballon est plein, bravo !', 'Le ballon qui gonfle quand je parle', 'Souffle fort sur le téléphone pour gonfler le ballon.', 'Touche les ballons, une par une, doucement.']) { assert.match(arabicText(t, 'dr'), /نفاخ/, t); assert.doesNotMatch(arabicText(t, 'ar'), /نفاخ/, t); }
  const { clinicT } = await M('clinic-i18n'); for (const k of ['dailySub', 'voiceTitle', 'voiceHint', 'balloons', 'balloonsHint']) assert.match(clinicT(k, 'dr'), /نفاخ/, k);
  for (const mot of ['étoiles', 'bulles', 'poissons', 'fleurs', 'cœurs', 'ballons', 'coccinelles', 'papillons', 'fraises', 'lunes']) for (const l of ['dr', 'ar']) aucunFrancais(arabicText(`Touche les ${mot}, une par une, doucement.`, l));
});

// ---------- 12. « Stop » ----------
const urgences = async (lang, ecriture = 'arabe') => {
  const { clinicHome, closeClinic } = await M('clinique'); await langue(lang); setDarijaScript(ecriture);
  const ecran = clinicHome({ lang, cards: state.cards }); document.body.append(ecran); ecran.querySelectorAll('.clinic-tile').find((t) => t.textContent.includes('🆘')).click(); await dodo(40);
  const cartes = ecran.querySelectorAll('.clinic-urgent-card').map((b) => ({ b, emoji: b.querySelector('.clinic-big-emoji').textContent, mot: b.querySelector('.label').textContent }));
  return { cartes, stop: cartes.find((c) => c.emoji === '✋'), fermer: () => { closeClinic(); ecran.remove(); } };
};
essai(12, 'carte d’urgence « Stop » = « حبس » (7bess), « Debout » garde « وقف » ; arabe : توقف', async () => {
  const { cartes, stop, fermer } = await urgences('dr'); assert.equal(cartes.length, 24);
  assert.equal(stop.mot, 'حبس'); assert.deepEqual(await ecouter(() => stop.b.click()), ['حبس'], 'dit comme écrit'); fermer();
  assert.equal(new Set(cartes.map((c) => c.mot)).size, 24, 'deux cartes d’urgence ne disent jamais le même mot');
  const latines = await urgences('dr', 'latin'); assert.equal(latines.stop.mot, '7bess'); latines.fermer(); setDarijaScript('arabe');
  const { GAME_WORDS_DR } = await M('game-words-dr'); assert.deepEqual([GAME_WORDS_DR.stop, GAME_WORDS_DR.debout[0]], [['حبس', '7bess'], 'وقف']);
  for (const [lang, mot] of [['dr', 'حبس'], ['ar', 'توقف']]) assert.equal(arabicText('Stop', lang), mot); assert.equal(arabicText('Debout', 'dr'), 'وقف');
  const { tx } = await M('section-i18n'); assert.equal(tx('exStop', 'dr'), '⏹ حبس'); setDarijaScript('latin'); assert.equal(tx('exStop', 'dr'), '⏹ 7bess'); setDarijaScript('arabe');
  await langue('fr');
});

// ---------- 13. Moins de choses à l'écran ----------
essai(13, 'éteint « نقص الحوايج فالشاشة », allumé « حوايج قل فالشاشة » ; le français et l’arabe gardent leur texte', async () => {
  const { openCalm, closeCalm } = await M('calm'); const { profile } = await M('aba');
  const reglage = (lang) => { openCalm(lang); const ligne = document.body.querySelector('.calm-mode-row'); return { ligne, box: ligne.querySelector('input') }; };
  await langue('dr'); assert.ok(!profile.calmMode);
  const { ligne, box } = reglage('dr'); assert.equal(lettres(ligne.textContent), 'نقص الحوايج فالشاشة');
  box.checked = true; partir(box, 'change'); await dodo(60); assert.equal(lettres(ligne.textContent), 'حوايج قل فالشاشة'); assert.equal(profile.calmMode, true, 'le réglage marche comme avant'); closeCalm(); await dodo(40);
  const encore = reglage('dr'); assert.equal(lettres(encore.ligne.textContent), 'حوايج قل فالشاشة', 'rouvert : toujours allumé');
  encore.box.checked = false; partir(encore.box, 'change'); await dodo(60); assert.equal(lettres(encore.ligne.textContent), 'نقص الحوايج فالشاشة'); closeCalm(); await dodo(40);
  setDarijaScript('latin'); const latin = reglage('dr'); aucunFrancais(latin.ligne.textContent.replace(/N9ess l7wayej f chacha/, '')); closeCalm(); await dodo(40); setDarijaScript('arabe');
  for (const [lang, texte] of [['fr', 'Moins de choses à l’écran'], ['ar', 'أشياء أقل على الشاشة'], ['en', 'Less on the screen']]) { await langue(lang); const x = reglage(lang); assert.equal(lettres(x.ligne.textContent), texte); x.box.checked = true; partir(x.box, 'change'); await dodo(30); assert.equal(lettres(x.ligne.textContent), texte); x.box.checked = false; partir(x.box, 'change'); await dodo(30); closeCalm(); await dodo(40); }
});

// ---------- 15. L'adjectif suit le genre du mot darija ----------
const { inflectStrip } = await M('morphology'); const { defaultCards } = await import('../data.js'); const { morceauxDarija } = await M('morceaux-darija');
const depart = new Map(defaultCards().map((c) => [c.id.slice(2), c]));
const carte = (x) => (typeof x === 'string' ? depart.get(x) || assert.fail(`carte ${x}`) : x);
const phrase = (mots, tense = 'present', lang = 'dr') => inflectStrip(mots.map((x) => ({ card: carte(x), lang })), { tense });
const ar = (mots, t) => phrase(mots, t).sentenceAr; const fr = (mots, t) => phrase(mots, t, 'fr').sentenceFr; const latin = (mots, t) => phrase(mots, t).sentenceDr;
const auTelephone = (texte) => morceauxDarija(texte, (t) => S.defaultVoiceUrl({ id: 'zz', ar: t }, 'dr'), []).filter((x) => !x.file).map((x) => x.said);
essai(15, '« الما بارد », « الكورة حمرا », « البيضة صغيرة », « الجردة كبيرة », chips au masculin ; sans « ب » ni « ل » hors de « نلعب بالكورة »', async () => {
  await langue('dr');
  const attendu = [
    [['boire-eau', 'decrire-froid'], 'الما بارد', 'l-ma bared'], [['decrire-froid', 'boire-eau'], 'الما بارد', 'l-ma bared'], [['manger-chips', 'decrire-chaud'], 'شيبس سخون', 'chips skhoun'],
    [['jouer-ballon', 'decrire-rouge'], 'الكورة حمرا', 'l-kora 7emra'], [['manger--uf', 'decrire-petit'], 'البيضة صغيرة', 'l-bida sghira'], [['lieux-parc', 'decrire-grand'], 'الجردة كبيرة', 'l-jarda kbira'], [['decrire-grand', 'lieux-parc'], 'الجردة كبيرة', 'l-jarda kbira'],
    [['lieux-maison', 'decrire-grand'], 'الدار كبيرة', 'd-dar kbira'], [['lieux-ecole', 'decrire-petit'], 'المدرسة صغيرة', 'l-madrasa sghira'], [['besoins-bain', 'decrire-chaud'], 'الحمام سخون', 'l-7ammam skhoun'], [['manger-pomme', 'decrire-rouge'], 'التفاحة حمرا', 't-teffa7a 7emra'],
    [['jouer-dessin-anime', 'decrire-petit'], 'الرسوم صغيرة', 'r-rassoum sghira'], [['boire-coca-cola', 'decrire-froid'], 'كوكا باردة', 'koka barda'],
  ];
  for (const [mots, arabe, lat] of attendu) { assert.equal(ar(mots), arabe); assert.equal(latin(mots), lat); }
  // Avec un verbe, rien ne casse.
  assert.equal(ar(['base-je-veux', 'jouer-ballon']), 'بغيت نلعب بالكورة'); assert.equal(ar(['base-je-veux', 'jouer-ballon', 'decrire-rouge']), 'بغيت نلعب بالكورة حمرا'); assert.equal(ar(['actions-jouer', 'jouer-ballon']), 'كنلعب بالكورة');
  assert.equal(ar(['base-je-veux', 'lieux-parc']), 'بغيت نمشي للجردة'); assert.equal(ar(['personnes-papa', 'lieux-parc']), 'بابا للجردة'); assert.equal(ar(['base-je-veux', 'boire-eau', 'decrire-froid']), 'بغيت نشرب الما بارد');
  assert.equal(ar(['jouer-ballon']), 'كورة', 'seule, la carte dit son mot'); assert.equal(ar(['base-avec', 'jouer-ballon']), 'مع الكورة'); assert.equal(ar(['base-ou-est-', 'lieux-maison']), 'فين؟ الدار');
  // Le français garde le genre français.
  assert.equal(fr(['boire-eau', 'decrire-froid']), "l'eau froide"); assert.equal(fr(['base-je-veux', 'jouer-ballon', 'decrire-vert']), 'Je veux jouer au ballon vert'); assert.equal(fr(['manger-chips', 'decrire-chaud']), 'les chips chaudes');
  // Un nom hors des tables, ou réécrit par la famille : jugé sur son mot darija.
  const nom = (mot, arabe, cat = 'jouer') => ({ id: 'u-x', cat, fr: mot, dr: '', ar: arabe, gram: 'noun' });
  for (const [mot, arabe, adjectif, juste] of [['Citron', 'حامض', 'decrire-jaune', 'حامض صفر'], ['Bouteille', 'قرعة', 'decrire-petit', 'قرعة صغيرة'], ['Pizza', 'بيتزا', 'decrire-chaud', 'بيتزا سخونة'], ['Chocolat', 'شوكولا', 'decrire-chaud', 'شوكولا سخون'], ['Main', 'يدّ', 'decrire-petit', 'يدّ صغيرة'], ['Brosse à dents', 'شيتة سنان', 'decrire-bleu', 'شيتة سنان زرقا'], ['Lunettes', 'نضاضر', 'decrire-petit', 'نضاضر صغيرة']]) {
    assert.equal(ar([nom(mot, arabe), adjectif]), juste); assert.equal(ar([adjectif, nom(mot, arabe)]), juste);
  }
  assert.equal(ar([{ ...carte('lieux-parc'), fr: 'Jardin', ar: 'جنان' }, 'decrire-grand']), 'جنان كبير', 'mot réécrit par la famille');
  // Aucune de ces phrases ne passe à la voix du téléphone, sauf les mots en attente de leur son : tous les noms de départ avec tous les adjectifs, posés avant ou après.
  const noms = [...depart.values()].filter((c) => c.gram === 'noun'); const adjectifs = ['grand', 'petit', 'rouge', 'bleu', 'jaune', 'vert', 'chaud', 'froid', 'rond'].map((x) => carte(`decrire-${x}`)); const muettes = [];
  for (const n of noms) for (const a of adjectifs) for (const mots of [[n, a], [a, n], ['base-je-veux', n, a], ['personnes-papa', n, a]]) { const t = ar(mots); const reste = horsAttente(auTelephone(t)); if (reste.length) muettes.push(`${t} : ${reste}`); }
  assert.deepEqual(muettes, []); assert.ok(noms.length > 25);
});

// ---------- 10. La carte « Donner » veut dire « Donne-moi » ----------
essai(10, '« Donne-moi » : carte, voix, phrases au présent, passé, futur, après « Je veux », « Papa », « Non » ; cartes déjà installées, grilles, langues', async () => {
  // Les phrases, dans les deux langues.
  const deux = (mots, t) => [fr(mots, t), ar(mots, t)];
  for (const [mots, t, attendu] of [
    [['actions-donner', 'boire-eau'], 'present', ["Donne-moi de l'eau", 'عطيني الما']], [['personnes-moi', 'actions-donner', 'boire-eau'], 'present', ["Donne-moi de l'eau", 'عطيني الما']],
    [['personnes-papa', 'actions-donner', 'boire-eau'], 'present', ["Papa, donne-moi de l'eau", 'بابا، عطيني الما']], [['personnes-maman', 'actions-donner', 'manger-pain'], 'present', ['Maman, donne-moi du pain', 'ماما، عطيني الخبز']],
    [['base-non', 'actions-donner', 'boire-eau'], 'present', ["Non, donne-moi de l'eau", 'لا، عطيني الما']], [['base-s-il-te-plait', 'actions-donner', 'boire-eau'], 'present', ["S'il te plaît, donne-moi de l'eau", 'عافاك، عطيني الما']],
    [['actions-donner', 'actions-manger'], 'present', ['Donne-moi à manger', 'عطيني ناكل']], [['actions-donner', 'jouer-ballon', 'actions-jouer'], 'present', ['Donne-moi le ballon pour jouer', 'عطيني الكورة نلعب']],
    [['actions-donner', 'boire-eau'], 'future', ["Donne-moi de l'eau", 'عطيني الما']], [['personnes-papa', 'actions-donner', 'boire-eau'], 'future', ["Papa va me donner de l'eau", 'بابا غادي يعطيني الما']],
    [['personnes-maman', 'actions-donner', 'boire-eau'], 'future', ["Maman va me donner de l'eau", 'ماما غادة تعطيني الما']],
    [['base-je-veux', 'actions-donner', 'boire-eau'], 'present', ["Je veux que tu me donnes de l'eau", 'بغيت تعطيني الما']], [['personnes-moi', 'base-je-veux', 'actions-donner', 'boire-eau'], 'past', ["Je voulais que tu me donnes de l'eau", 'أنا كنت بغيت تعطيني الما']],
    [['personnes-papa', 'base-je-veux', 'actions-donner', 'boire-eau'], 'present', ["Papa veut me donner de l'eau", 'بابا بغى يعطيني الما']],
    [['actions-donner', 'boire-eau'], 'past', ["On m'a donné de l'eau", 'عطاوني الما']], [['personnes-papa', 'actions-donner', 'boire-eau'], 'past', ["Papa m'a donné de l'eau", 'بابا عطاني الما']],
    [['personnes-maman', 'actions-donner', 'actions-manger'], 'past', ["Maman m'a donné à manger", 'ماما عطاتني ناكل']],
  ]) assert.deepEqual(deux(mots, t), attendu, `${mots} (${t})`);
  const refus = { id: 'w-base-je-ne-veux-pas', cat: 'base', gram: 'social', fr: 'Je ne veux pas', dr: 'Ma bghitch', ar: 'ما بغيتش' };
  assert.deepEqual(deux([refus, 'actions-donner', 'boire-eau']), ["Je ne veux pas que tu me donnes de l'eau", 'ما بغيتش تعطيني الما']); // jamais « … , donne-moi »
  // Avec chaque nom de départ, seul, avec « Moi », « Papa », « Je veux » : jamais « أنا عطيني » ni « Je donne », et aucun morceau au téléphone.
  const noms = [...depart.values()].filter((c) => c.gram === 'noun'); const defauts = [];
  for (const n of noms) for (const t of ['present', 'past', 'future']) for (const avant of [[], ['personnes-moi'], ['personnes-papa'], ['personnes-maman'], ['base-je-veux'], ['personnes-moi', 'base-je-veux']]) {
    const mots = [...avant, 'actions-donner', n]; const [f, a] = deux(mots, t);
    if (/أنا،? عطيني/.test(a) || /\b[Jj]e donne|j'ai donné|vais donner/.test(f)) defauts.push(`${f} | ${a}`);
    if (t === 'present' && horsAttente(auTelephone(a)).length) defauts.push(`${a} : ${horsAttente(auTelephone(a))}`);
  }
  assert.deepEqual(defauts, []); assert.ok(noms.length > 25);
  // ▶ : « Moi » n'est pas redit, dans aucune langue. La demande garde le son accepté par Aziz.
  const poser = (mots, lang) => mots.map((x) => ({ card: carte(x), lang })); await langue('dr');
  const dits = await ecouter(() => S.sayCards(poser(['personnes-moi', 'actions-donner', 'boire-eau'], 'dr')), 300);
  assert.equal(dits.join(' '), 'عطيني الما'); assert.ok(entendu.every((e) => e.par === 'son')); assert.ok(acceptes.has('عطيني'));
  for (const lang of ['fr', 'en', 'zh']) { await langue(lang); const mots = (await ecouter(() => S.sayCards(poser(['personnes-moi', 'actions-donner', 'boire-eau'], lang)), 300)).join(' '); assert.match(mots, { fr: /^Donne-moi (?:de l'eau|Eau)$/, en: /^Give me [Ww]ater$/, zh: /^给我 ?水$/ }[lang], mots); }
  // La carte de départ, son identifiant, sa voix, son image et ses traductions.
  const carteDonner = carte('actions-donner'); assert.deepEqual([carteDonner.fr, carteDonner.dr, carteDonner.ar, carteDonner.emoji], ['Donne-moi', '3tini', 'عطيني', '🫴']);
  const { cardWord } = await M('languages');
  const MOTS = { en: 'Give me', es: 'Dame', de: 'Gib mir', it: 'Dammi', pt: 'Dá-me', nl: 'Geef me', tr: 'Bana ver', zh: '给我', ar: 'أعطني', shi: 'Fk', tzm: 'Wš', rif: 'Uš', zgh: 'Fk' }; // amazigh : le mot déjà relu, « donne »
  const traduit = (c, quoi) => { for (const [lang, mot] of Object.entries(MOTS)) assert.equal(cardWord(c, lang, { scriptMode: 'latin' }), mot, `${quoi} : ${lang}`); };
  traduit(carteDonner, 'carte de départ'); traduit({ ...carteDonner, id: 'u-copie', wordId: carteDonner.id, cat: 'u' }, 'carte copiée'); assert.equal(arabicText('Donne-moi', 'dr'), 'عطيني');
  const mulberry = JSON.parse(lire('assets/mulberry/index.json')).words; assert.equal(mulberry['donne-moi|🫴'], mulberry.donner);
  // Un téléphone de la 11.06 : la carte prend le nouveau nom à l'ouverture ; celle de la famille ne bouge pas.
  const { corrigerMots, motRenomme } = await M('mots-corriges');
  const vieille = { ...carteDonner, fr: 'Donner', photo: null, positions: { 4: { row: 7, col: 3 } }, updatedAt: 5 }; const pose = { fr: 'Donner', dr: '3tini', ar: 'عطيني', emoji: '🫴', gram: 'verb' };
  assert.deepEqual(corrigerMots([vieille]).cards, [{ ...vieille, fr: 'Donne-moi' }], 'seul le nom change : identifiant, place et date restent');
  const lexique = { ...vieille, wordId: vieille.id, lexicon: { owned: true, legacy: true, customized: false, wordId: 'w-actions-donner', legacyFr: 'Donner', applied: pose } };
  const { motDeLaFamille } = await M('carte-d-usine'); const [neuve] = corrigerMots([lexique]).cards;
  assert.equal(neuve.fr, 'Donne-moi'); assert.equal(motDeLaFamille(neuve, { usine: carteDonner }), false, 'pas prise pour une carte de la famille'); traduit(neuve, 'carte du lexique');
  const voix = new Blob(['v']);
  for (const plus of [{ audios: { fr: voix } }, { audios: { dr: voix } }, { audioFr: voix }, { fr: 'Offrir' }, { dr: 'N3ti', ar: 'نعطي' }, { sayFr: 'Je te le donne' }, { sub: 'à papa' }]) assert.deepEqual(corrigerMots([{ ...vieille, ...plus }]), { cards: [{ ...vieille, ...plus }], corriges: [] }, Object.keys(plus).join());
  traduit({ ...lexique, audios: { fr: voix } }, 'carte « Donner » avec la voix du parent');
  assert.deepEqual(deux([{ ...vieille, dr: 'N3ti', ar: 'نعطي' }, 'boire-eau']), ["Je donne de l'eau", 'نعطي الما'], 'la famille a écrit « نعطي » : le verbe reste');
  // « Appliquer le lexique » ne remet pas « Donner ».
  const { planLexiqueApplication } = await M('lexique-rules'); const { LEXIQUE } = await M('lexique-data');
  const plan = planLexiqueApplication({ words: LEXIQUE.words.filter((w) => w.wordId === 'w-actions-donner').map(motRenomme), cards: [neuve], cols: 4, revision: 'essai' }); assert.equal((plan.changed?.[0] || neuve).fr, 'Donne-moi');
  // Une grille envoyée par une ancienne version garde sa darija et son dessin, et une ancienne version comprend la nôtre.
  const { carteRecue, ficheDuMot } = await M('carte-partagee'); const recue = (mot, fiche) => carteRecue({ id: 'u-1', cat: 'u', order: 0, mot, fiche, place: { row: 1, col: 1, positions: {} } });
  for (const [mot, fiche, nom] of [['Donner', { m: 'c-actions-donner' }, 'Donne-moi'], ['Donner', {}, 'Donner'], ['Donne-moi', {}, 'Donne-moi']]) { const c = recue(mot, fiche); assert.deepEqual([c.fr, c.ar, c.emoji, c.gram], [nom, 'عطيني', '🫴', 'verb']); traduit(c, 'grille reçue'); }
  assert.deepEqual(ficheDuMot(carteDonner).plus, { m: 'c-actions-donner', e: '🫴', g: 'verb', d: '3tini', a: 'عطيني' });
  // Le texte tapé par l'adulte retrouve la carte.
  const { buildIndex, matchPictos } = await M('text-to-picto'); const index = buildIndex([...depart.values()], (c) => [c.fr]);
  for (const t of ['Donne-moi le ballon', 'donner le ballon', 'il donne le ballon']) assert.ok(matchPictos(t, index).some((x) => x.card?.id === 'c-actions-donner'), t);
});

// ---------- 18. Toilettes : « Passage sec » ----------
essai(18, '« Passage sec » = بقى ناشف, sur le rappel et dans le journal des toilettes', async () => {
  const { ui } = await M('languages'); await langue('dr');
  assert.equal(ui('toiletDry', 'dr'), 'بقى ناشف'); setDarijaScript('latin'); assert.equal(ui('toiletDry', 'dr'), 'B9a nachef'); setDarijaScript('arabe');
  assert.equal(arabicText('Passage sec', 'dr'), 'بقى ناشف'); assert.equal(arabicText('Passage sec ✅', 'dr'), 'بقى ناشف ✅'); assert.equal(arabicText('Passage sec ✅', 'ar'), 'بقي جافا ✅', 'l’arabe ne change pas');
});

for (const { n, titre, faire } of essais) {
  try { await faire(); console.log(`OK ${n} — ${titre}`); } catch (error) { process.exitCode = 1; console.error(`KO ${n} — ${titre}\n   ${String(error?.stack || error).split('\n').slice(0, 14).join('\n   ')}`); }
}
process.exit(process.exitCode || 0);
