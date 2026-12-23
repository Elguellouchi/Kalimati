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
const sons = Object.values(JSON.parse(lire('voix/index.json')).dr);
const acceptes = new Set(Object.values(JSON.parse(lire('tools/sons-valides.json'))).map(([texte]) => texte));
const lettres = (t) => String(t).replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
const aucunFrancais = (t) => assert.doesNotMatch(String(t), /[A-Za-zÀ-ÿ]{2}/, t);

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
essai(11, '🎈 : « Ballon gonflable », بالون en arabe ; les autres phrases du ballon gonflable disent نفاخة en darija', async () => {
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
  const dit = await ecouter(() => S.sayWordIn(r.fr, 'dr')); assert.equal(dit.join(' '), arabicText(r.fr, 'dr')); assert.ok(entendu.every((e) => e.par === 'son'), 'jamais la voix du téléphone');
  for (const t of ['🎈 Gonfler', 'Je gonfle le ballon', '🎉 Le ballon est plein, bravo !', 'Le ballon qui gonfle quand je parle', 'Souffle fort sur le téléphone pour gonfler le ballon.', 'Touche les ballons, une par une, doucement.']) { assert.match(arabicText(t, 'dr'), /نفاخ/, t); assert.doesNotMatch(arabicText(t, 'ar'), /نفاخ/, t); }
  const { clinicT } = await M('clinic-i18n'); for (const k of ['dailySub', 'voiceTitle', 'voiceHint', 'balloons', 'balloonsHint']) assert.match(clinicT(k, 'dr'), /نفاخ/, k);
  for (const mot of ['étoiles', 'bulles', 'poissons', 'fleurs', 'cœurs', 'ballons', 'coccinelles', 'papillons', 'fraises', 'lunes']) for (const l of ['dr', 'ar']) aucunFrancais(arabicText(`Touche les ${mot}, une par une, doucement.`, l));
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

// ---------- 18. Toilettes : « Passage sec » ----------
essai(18, '« Passage sec » = بقى ناشف, sur le rappel et dans le journal des toilettes', async () => {
  const { ui } = await M('languages'); await langue('dr');
  assert.equal(ui('toiletDry', 'dr'), 'بقى ناشف'); setDarijaScript('latin'); assert.equal(ui('toiletDry', 'dr'), 'Bqa nachef'); setDarijaScript('arabe');
  assert.equal(arabicText('Passage sec', 'dr'), 'بقى ناشف'); assert.equal(arabicText('Passage sec ✅', 'dr'), 'بقى ناشف ✅'); assert.equal(arabicText('Passage sec ✅', 'ar'), 'بقي جافا ✅', 'l’arabe ne change pas');
});

for (const { n, titre, faire } of essais) {
  try { await faire(); console.log(`OK ${n} — ${titre}`); } catch (error) { process.exitCode = 1; console.error(`KO ${n} — ${titre}\n   ${String(error?.stack || error).split('\n').slice(0, 14).join('\n   ')}`); }
}
process.exit(process.exitCode || 0);
