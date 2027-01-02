#!/usr/bin/env node
// test-partie-2-a.mjs — 01/01/2027, partie 2 du lot, codeur A : le rappel des toilettes, le carnet X.3, le bouton « Toilettes » et la moyenne des accidents.
// La règle : cadenas fermé, l'enfant demande, joue et refuse ; il n'écrit jamais une note d'adulte et ne voit plus les notes de l'adulte.
// La VRAIE application est ouverte dans la fausse page (page-factice.mjs), et ses vrais boutons sont touchés. Node seul, sans dépendance. Enfant inventé.
//   3 : ce que l'enfant voit et touche ;  4 : une note tardive ne repousse rien ;  5 : fermer le cadenas ;  6 : la moyenne ;  10 : le bouton du haut ;
//   11 : sauvegarde et synchro.
// RACINE=/autre/copie essaie une autre version de l'application (celle d'avant doit être rouge). PARTIE=3,4 n'essaie que ces parties.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = fileURLToPath(import.meta.url);
const ROOT = process.env.RACINE || path.resolve(path.dirname(ICI), '..');
const parties = (process.env.PARTIE || '3,4,5,6,10,11').split(',');
const ecriture = process.argv[2] || 'fr'; // « fr », « dr-arabe », « dr-latin », « ar » : une application ouverte par langue
const [lang, script = 'arabe'] = ecriture.split('-');

// ---------- L'heure : un dimanche de janvier, à 14 h 10 ----------
// « Date.now() », « new Date() » et « performance.now() » avancent ensemble, comme dans fausse-page-j.mjs.
const VraieDate = Date; const vraieHeure = VraieDate.now; const DEPART = new VraieDate(2027, 0, 31, 14, 10, 0).getTime();
let avance = DEPART - vraieHeure(); let parcouru = 0;
globalThis.Date = new Proxy(VraieDate, { construct: (cible, valeurs, neuf) => Reflect.construct(cible, valeurs.length ? valeurs : [cible.now()], neuf) });
Date.now = () => vraieHeure() + avance; const chrono = performance.now.bind(performance); performance.now = () => chrono() + parcouru;
const avancer = (ms) => { avance += ms; parcouru += Math.max(0, ms); };
let serie = 0; // jamais deux fois la même milliseconde : l'heure où un rappel sonne est son identité
const regler = (heure, minute, jour = 31) => { serie += 200; const ms = new VraieDate(2027, 0, jour, heure, minute, 0).getTime() + serie - Date.now(); avance += ms; parcouru += Math.max(0, ms); return Date.now(); };
const MIN = 60000; const H = 60 * MIN; const JOUR = 24 * H;

// Les minuteurs courts de l'application sont comptés : on attend qu'ils aient tous fini, au lieu de deviner une durée (une machine chargée va moins vite).
const courts = new Set(); const vraiTimeout = setTimeout; const vraiClear = clearTimeout;
globalThis.setTimeout = (f, ms = 0, ...a) => { const id = vraiTimeout(() => { courts.delete(id); f(...a); }, ms); if (ms <= 100) courts.add(id); return id; };
globalThis.clearTimeout = (id) => { courts.delete(id); vraiClear(id); };
const tour = () => new Promise((ok) => { vraiTimeout(ok, 0); });
const repos = async () => { let calme = 0; while (calme < 3) { await tour(); calme = courts.size ? 0 : calme + 1; } };

const P = await import(path.join(ROOT, 'tools/page-factice.mjs'));
const M = (f) => import(path.join(ROOT, f));
// La mémoire du téléphone peut être pleine : « refuser » fait échouer chaque écriture.
let refuser = false; const ouvrirLaBase = indexedDB.open;
indexedDB.open = (...a) => { const r = ouvrirLaBase(...a); const { transaction } = r.result; r.result.transaction = (...b) => { const tx = transaction(...b); const { objectStore } = tx; tx.objectStore = (nom) => { const o = objectStore(nom); const { put } = o; o.put = (...x) => { if (refuser) throw Object.assign(new Error('plein'), { name: 'QuotaExceededError' }); return put(...x); }; return o; }; return tx; }; return r; };
const app = await P.ouvrirLApplication({ lang, darijaScript: script });
const spaces = await M('modules/spaces.js'); const db = await M('db.js'); const E = await M('modules/ecran-arabe.js');
await E.syncArabicScreen(lang);

// ---------- Outils ----------
const jusque = async (test, quoi, ms = 4000) => { for (const fin = vraieHeure() + ms; vraieHeure() < fin;) { if (await test()) return true; await P.dodo(5); } if (quoi) assert.fail(quoi); return false; };
const bandeau = () => document.getElementById('reminder');
const vue = () => document.getElementById('view');
const ouvert = () => document.body.classList.contains('parent');
// Ce qui se voit vraiment : la feuille de style cache « rating-adult » quand le cadenas est fermé.
const cache = (n) => n.hidden || (!ouvert() && n.classList?.contains('rating-adult'));
const visible = (n) => { for (let x = n; x && x !== document.body; x = x.parentElement) if (cache(x)) return false; return true; };
const textes = (n) => (n.nodeType === 3 ? [n.textContent.trim()].filter(Boolean) : cache(n) ? [] : n.childNodes.flatMap(textes));
const lu = (n) => textes(n).join(' ').replace(/\u00a0/g, ' '); // un guillemet est collé à son mot : même phrase
const boutons = (n) => n.querySelectorAll('button').filter(visible);
const bouton = (re, n = bandeau()) => boutons(n).find((b) => re.test(b.textContent));
const carte = (id) => boutons(bandeau()).find((b) => b.dataset.cardId === id);
const essais = (id = null) => [...(P.magasins.trials?.values() || [])].filter((t) => !id || t.goalId === id).sort((a, b) => a.ts - b.ts);
const rappel = () => P.regle('toiletReminder');
const comptes = () => Object.values(P.regle('toiletRappels')?.jours || {}).flat();
const dits = () => P.entendu.map((x) => x.texte);
// Un vrai toucher : le bouton existe et se voit, puis tout ce qu'il a lancé finit.
// La carte touchée par l'enfant reste un instant (0,6 s), puis le bandeau s'en va : `tenir` regarde cet instant.
const toucher = async (b, quoi = 'le bouton existe', { tenir = false } = {}) => { assert.ok(b, quoi); assert.ok(visible(b), 'il se voit'); b.click(); await repos(); if (!tenir && b.classList.contains('choisie')) { avancer(650); await battre(); } };
const battre = async () => { document.dispatchEvent({ type: 'visibilitychange' }); await repos(); }; // le téléphone revient au premier plan : l'heure est relue
const cadenas = (oui) => { app.state.parent = oui; app.renderAll(); };
const sonner = async ({ interval = 90, il = 1000 } = {}) => { P.garder('toiletReminder', { interval, next: Date.now() - il }); await battre(); avancer(1500); };
const vider = async () => {
  app.nav.leave(); cadenas(false); regler(14, 10);
  for (const s of ['trials', 'utterance_log']) P.magasins[s]?.clear();
  P.garder('toiletReminder', { interval: 0, next: 0 }); P.garder('toiletRappels', undefined); P.garder('goalsReached', undefined);
  app.openSpace('session'); await battre(); document.body.click(); await repos(); P.entendu.length = 0;
};
const X3 = async () => { cadenas(true); app.nav.openGoal('X.3'); await jusque(() => vue().querySelector('.exercise-body'), 'X.3 s’ouvre'); await repos(); return vue().querySelector('.exercise-body'); };
const jourDe = (ts) => { const d = new VraieDate(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const PHRASE = (mot, h = 14, m = '10') => `${h} h ${m}, l'enfant a touché « ${mot} ». À noter :`;
const ADULTE = /Accident|Passage sec|Dans 10 min|Ne rien noter|À noter|Noté|Annuler|accident|Rappel|rappel|Demande spontanée/;

let bons = 0; const rates = [];
async function essai(partie, nom, fn) {
  if (!parties.includes(partie)) return;
  try { await vider(); await fn(); bons += 1; console.log(`✅ ${partie} ${nom}`); } catch (e) { rates.push(nom); console.log(`❌ ${partie} ${nom}\n   ${String(e?.stack || e).split('\n').slice(0, 5).join('\n   ')}`); }
}

// ==================== Dans les autres langues : les mots du bandeau ====================
const MOTS = {
  'dr-arabe': { titre: 'وقت الطواليط', cartes: ['صافي', 'تسنى', 'لا'], sec: 'بقى ناشف', accident: 'الحادثة', dix: 'ف 10 دقايق', fini: '14:10، الطفل ضغط على « صافي ». شنو نسجلو؟', non: '14:10، الطفل ضغط على « لا ». شنو نسجلو؟', rien: 'ما نسجلو والو', compte: 'هاد السيمانة: 2 مرات مسجلة من 3 تذكير. الملاحظات قليلة جدا للمقارنة.' },
  'dr-latin': { titre: 'W9t twalit', cartes: ['Safi', 'Tsenna', 'La'], sec: 'B9a nachef', accident: 'L-7adssa', dix: 'F 10 d9ayq' },
  ar: { titre: 'وقت المرحاض', cartes: ['انتهى', 'انتظر', 'لا'], sec: 'بقي جافا', accident: 'حادث', dix: 'بعد 10 دقائق', fini: '14:10، لمس الطفل « انتهى ». ماذا نسجل؟', non: '14:10، لمس الطفل « لا ». ماذا نسجل؟', rien: 'لا نسجل شيئا', compte: 'هذا الأسبوع: 2 مرات مسجلة من 3 تذكيرا. الملاحظات قليلة جدا للمقارنة.' },
}[ecriture];
if (MOTS) {
  const ecran = (t) => E.texteEcran(t).replace(/\u2060/g, '').replace(/\u00a0/g, ' ');
  await essai('3', `${ecriture} : le titre, les trois cartes et les boutons de l’adulte, sans un mot de français`, async () => {
    await sonner(); assert.ok(lu(bandeau()).startsWith(MOTS.titre), lu(bandeau())); assert.deepEqual(boutons(bandeau()).map((b) => b.querySelector('.label')?.textContent), MOTS.cartes);
    if (script === 'arabe') assert.doesNotMatch(lu(bandeau()), /[A-Za-zÀ-ÿ]/); P.entendu.length = 0; await toucher(carte('c-base-fini')); assert.equal(P.entendu.length, 1);
    if (lang === 'dr') assert.deepEqual([P.entendu[0].par, P.entendu[0].texte], ['son', 'صافي'], 'le son déjà accepté de Parler, jamais la voix du téléphone');
    cadenas(true); await repos(); if (MOTS.fini) assert.equal(ecran(lu(bandeau().querySelector('strong'))), MOTS.fini); if (MOTS.rien) assert.ok(boutons(bandeau()).some((b) => ecran(b.textContent) === MOTS.rien));
    await vider(); await sonner(); await toucher(carte('c-base-non')); cadenas(true); if (MOTS.non) assert.equal(ecran(lu(bandeau().querySelector('strong'))), MOTS.non);
    await vider(); cadenas(true); await sonner(); assert.deepEqual(boutons(bandeau()).map((b) => b.textContent), [MOTS.sec, MOTS.accident, MOTS.dix]);
  });
  await essai('6', `${ecriture} : la ligne des passages notés et « trop peu de notes »`, async () => {
    const { accidentStats, accidentSentence } = await M('modules/progress.js'); const t = Date.now(); P.garder('toiletRappels', { v: 1, jours: { [jourDe(t)]: [t, t + 1, t + 2] } });
    for (const i of [0, 1]) await db.addTrial({ id: `n${i}`, goalId: 'X.3', result: 'log', item: 'dry', ts: t + i, day: jourDe(t), week: '2027-W04', meta: { kind: 'dry', rappel: t + i } }); const corps = await X3(); const ligne = corps.querySelectorAll('.note').map((n) => textes(n).map(ecran).join(' ')).find((x) => /3/.test(x)) || '';
    const phrase = ecran(accidentSentence(accidentStats(essais('X.3')))); if (MOTS.compte) { assert.equal(ligne, MOTS.compte, 'X.3'); assert.equal(phrase, MOTS.compte, 'là où le professionnel lit la moyenne'); } else { assert.doesNotMatch(`${ligne} ${phrase}`, /passages|rappels|peu de notes/); assert.doesNotMatch(phrase, /[\u0600-\u06FF]/); }
    const mots = boutons(corps).map((b) => ecran(b.textContent)); assert.ok(mots.includes(MOTS.accident), `« ${MOTS.accident} », le même mot que sur le rappel : ${mots.join(' / ')}`);
  });
  fin();
}

// ==================== 3. Le rappel, cadenas fermé ====================
await essai('3', 'cadenas fermé : le dessin des toilettes, la phrase, et les trois cartes de Parler ; aucun mot d’adulte', async () => {
  await sonner(); assert.equal(bandeau().hidden, false, 'le rappel se voit');
  assert.deepEqual(boutons(bandeau()).map((b) => [b.dataset.cardId, b.querySelector('.label')?.textContent]), [['c-base-fini', 'Fini'], ['c-base-attends', 'Attends'], ['c-base-non', 'Non']]);
  assert.match(lu(bandeau()), /^C’est l’heure des toilettes/, lu(bandeau())); assert.doesNotMatch(bandeau().textContent, ADULTE, 'rien d’adulte, même caché'); assert.doesNotMatch(lu(bandeau()), /🚽|✅|⚠️/u);
  assert.deepEqual(dits(), ['C’est l’heure des toilettes'], 'la phrase est dite une fois'); assert.ok(bandeau().querySelectorAll('.visual').length >= 4, 'un dessin des toilettes et un par carte');
  // Le même dessin que dans Parler.
  const dessin = (n) => n?.querySelector('.visual')?.querySelector('img')?.getAttribute('src') || n?.querySelector('.visual')?.textContent; app.openSpace('talk'); await repos(); const parler = vue().querySelectorAll('.card').find((c) => c.dataset.cardId === 'c-base-fini'); if (parler) assert.equal(dessin(carte('c-base-fini')), dessin(parler));
});

for (const [id, mot] of [['c-base-fini', 'Fini'], ['c-base-non', 'Non']]) await essai('3', `« ${mot} » : dit son mot, range le rappel jusqu’au suivant, et n’écrit ni note, ni demande, ni mot du jour`, async () => {
  await sonner(); P.entendu.length = 0; const etoiles = globalThis.KalimatiStorage.getItem('kalimati-rewards-v1'); const quand = Date.now(); await toucher(carte(id), `la carte « ${mot} »`);
  assert.deepEqual(dits(), [mot]); assert.equal(bandeau().hidden, true, 'rangé'); assert.deepEqual(essais(), [], 'aucune note'); assert.equal(P.magasins.utterance_log?.size || 0, 0, 'pas un mot du jour'); assert.equal(globalThis.KalimatiStorage.getItem('kalimati-rewards-v1'), etoiles); assert.equal(document.body.querySelectorAll('.praise, .kid-overlay').length, 0);
  assert.ok(Math.abs(rappel().next - (quand + 90 * MIN)) < 5000, 'le suivant est dans une heure et demie');
  // Plus tard, l'adulte ouvre le cadenas : il voit l'heure, et le mot touché.
  regler(15, 35); await battre(); assert.equal(bandeau().hidden, true, 'l’enfant ne voit rien'); cadenas(true); await repos(); assert.ok(lu(bandeau()).startsWith(PHRASE(mot)), lu(bandeau())); assert.deepEqual(boutons(bandeau()).map((b) => b.textContent), ['Passage sec', 'Accident', 'Ne rien noter']);
  cadenas(false); assert.equal(bandeau().hidden, true, 'cadenas refermé : plus rien, tout de suite');
});

await essai('3', '« Ne rien noter » n’écrit rien et ne revient pas ; un passage d’hier ne revient pas non plus', async () => {
  await sonner(); await toucher(carte('c-base-fini')); cadenas(true); await repos(); await toucher(bouton(/^Ne rien noter$/)); assert.equal(bandeau().hidden, true); assert.deepEqual(essais(), []); cadenas(false); cadenas(true); await battre(); assert.equal(bandeau().hidden, true, 'ne revient pas');
  await vider(); await sonner(); await toucher(carte('c-base-non')); P.garder('toiletReminder', { ...rappel(), interval: 0, next: 0 }); avancer(JOUR); await battre(); cadenas(true); await battre(); assert.doesNotMatch(lu(bandeau()), /À noter/, 'hier'); assert.equal(bandeau().hidden, true);
});

await essai('3', 'un toucher pendant la première seconde dit le mot mais ne range rien ; ensuite, la carte range', async () => {
  for (const id of ['c-base-fini', 'c-base-attends', 'c-base-non']) {
    await vider(); P.garder('toiletReminder', { interval: 90, next: Date.now() - 1000 }); await battre(); const avant = rappel(); P.entendu.length = 0; await toucher(carte(id)); assert.equal(dits().length, 1, 'le mot est dit'); assert.equal(bandeau().hidden, false, `${id} : toujours là`); assert.deepEqual(rappel(), avant);
    avancer(1500); await toucher(carte(id)); assert.equal(dits().length, 2); assert.equal(bandeau().hidden, true, `${id} : rangé`);
  }
});

await essai('3', 'un double toucher ne tombe pas sur ce qui est dessous : la carte reste 0,6 seconde, entourée, et ne répond qu’une fois ; puis le bandeau s’en va tout seul', async () => {
  for (const [id, autre] of [['c-base-fini', 'c-base-non'], ['c-base-attends', 'c-base-fini'], ['c-base-non', 'c-base-attends']]) {
    await vider(); await sonner(); const premiere = carte(id); const deuxieme = carte(autre); await toucher(premiere, id, { tenir: true }); const apres = JSON.stringify(rappel());
    assert.equal(bandeau().hidden, false, `${id} : encore là`); assert.equal(carte(id), premiere, 'la même carte, sous le doigt'); assert.deepEqual(bandeau().querySelectorAll('.choisie').map((c) => c.dataset.cardId), [id], 'elle seule est entourée');
    await toucher(premiere, id, { tenir: true }); await toucher(deuxieme, autre, { tenir: true }); app.renderAll(); await repos(); assert.equal(JSON.stringify(rappel()), apres, `${id} : la première réponse compte, une fois`); assert.equal(bandeau().hidden, false);
    await jusque(() => bandeau().hidden, `${id} : le bandeau s’en va sans qu’on y touche`); assert.deepEqual(essais(), []);
  }
  // Le cadenas ouvert pendant cet instant : la note de l'adulte arrive tout de suite.
  await vider(); await sonner(); await toucher(carte('c-base-fini'), '', { tenir: true }); cadenas(true); await repos(); assert.ok(lu(bandeau()).startsWith(PHRASE('Fini')), lu(bandeau()));
  // La mémoire refuse la réponse : le bandeau reste, la carte n'est plus entourée, et l'enfant peut toucher de nouveau.
  await vider(); await sonner(); refuser = true; try { await toucher(carte('c-base-non'), '', { tenir: true }); } finally { refuser = false; } await jusque(() => !bandeau().querySelector('.choisie'), 'plus entourée'); assert.equal(bandeau().hidden, false, 'rien n’est perdu'); await toucher(carte('c-base-non')); assert.equal(bandeau().hidden, true);
});

await essai('3', 'les phrases du rappel : aucun guillemet seul au bout d’une ligne, dans toutes les écritures', async () => {
  await sonner(); await toucher(carte('c-base-fini')); cadenas(true); await repos(); const brut = bandeau().querySelector('strong').textContent; assert.doesNotMatch(brut, /« | »| :/, JSON.stringify(brut)); assert.match(brut, /^14\u00a0h\u00a0\d\d, l'enfant a touché «\u00a0Fini\u00a0»\. À noter\u00a0:$/);
  const { TEXTES } = await M('modules/textes-ar-11.js'); const lignes = TEXTES.filter(([fr]) => /l'enfant a touché/.test(fr)); assert.equal(lignes.length, 2); for (const [, ...autres] of lignes) for (const t of autres) assert.doesNotMatch(t, /« | »/, t);
});

await essai('3', '« Attends » : le même rappel revient dans dix minutes, et compte une seule fois', async () => {
  await sonner(); const id = rappel().next; const quand = Date.now(); await toucher(carte('c-base-attends')); assert.ok(Math.abs(rappel().next - (quand + 10 * MIN)) < 5000); assert.deepEqual(comptes(), [id]);
  cadenas(true); await repos(); assert.equal(bandeau().hidden, true, 'rien à noter : il revient'); cadenas(false); avancer(9 * MIN); await battre(); assert.equal(bandeau().hidden, true, 'pas avant'); avancer(2 * MIN); P.entendu.length = 0; await battre(); assert.ok(carte('c-base-attends'), 'le voilà'); assert.equal(dits().length, 1, 'redit'); assert.deepEqual(comptes(), [id], 'le même rappel');
  avancer(1500); await toucher(carte('c-base-fini')); cadenas(true); await repos(); await toucher(bouton(/^Passage sec$/)); assert.equal(essais('X.3')[0].meta.rappel, id, 'la note garde l’identité du premier');
});

await essai('3', 'la carte changée par la famille garde son mot et son dessin ; une carte supprimée ou cachée laisse la réponse d’origine', async () => {
  const avant = app.state.cards; const change = (id, f) => { app.state.cards = avant.flatMap((c) => (c.id === id ? f(c) : [c])); };
  try {
    change('c-base-fini', (c) => [{ ...c, fr: 'Terminé', audios: { fr: new Blob(['x'], { type: 'audio/webm' }) } }]); await sonner(); assert.equal(carte('c-base-fini').querySelector('.label').textContent, 'Terminé'); P.entendu.length = 0; await toucher(carte('c-base-fini')); assert.equal(P.entendu[0]?.par, 'parent', 'la voix de la famille');
    for (const f of [() => [], (c) => [{ ...c, fr: 'Pas envie', hidden: true }]]) { await vider(); change('c-base-non', f); await sonner(); assert.deepEqual(boutons(bandeau()).map((b) => b.querySelector('.label').textContent), ['Fini', 'Attends', 'Non']); P.entendu.length = 0; await toucher(carte('c-base-non')); assert.deepEqual(dits(), ['Non']); assert.equal(bandeau().hidden, true); }
  } finally { app.state.cards = avant; }
});

await essai('3', 'toutes les trente secondes, le bandeau n’est pas redessiné sous le doigt si rien n’a changé', async () => {
  await sonner(); const avant = carte('c-base-fini'); assert.ok(avant); for (let i = 0; i < 3; i += 1) { avancer(30000); await battre(); app.renderAll(); } document.dispatchEvent({ type: 'kalimati-data-updated' }); await repos(); await app.refreshAfterDataUpdate(); assert.equal(carte('c-base-fini'), avant, 'la même carte, même après une synchro'); assert.equal(dits().length, 1, 'et la phrase n’est pas redite');
});

await essai('3', 'un enfant au contacteur atteint les trois réponses, après les cartes de son écran ; un enfant au regard aussi', async () => {
  const touche = async (key) => { dispatchEvent({ type: 'keydown', key, code: '', target: document.body, preventDefault() {}, stopPropagation() {} }); await repos(); }; const entoure = () => document.body.querySelector('.scan-focus')?.dataset.cardId;
  app.openSpace('talk'); await sonner(); P.garder('switchScan', { enabled: true, switches: 2, delayMs: 2500 }); document.dispatchEvent({ type: 'kalimati-data-updated' }); await jusque(() => entoure(), 'l’anneau avance'); const vus = [entoure()];
  try { for (let i = 0; i < 60 && vus.at(-1) !== 'c-base-non'; i += 1) { await touche('F1'); vus.push(document.body.querySelector('.scan-focus')?.classList.contains('reminder-carte') || entoure() !== 'c-base-non' ? entoure() : 'parler'); } assert.ok(vus.length > 5, 'les cartes de Parler d’abord'); assert.deepEqual(vus.slice(-3), ['c-base-fini', 'c-base-attends', 'c-base-non']); P.entendu.length = 0; await touche('F2'); assert.deepEqual(dits(), ['Non']); avancer(650); await battre(); assert.equal(bandeau().hidden, true); }
  finally { P.garder('switchScan', { enabled: false }); document.dispatchEvent({ type: 'kalimati-data-updated' }); await jusque(() => !entoure()); await repos(); }
  assert.match(P.lire('modules/eye-and-packs.js'), /const ZONES = '[^']*#reminder/, 'le regard');
});

await essai('3', 'le style : des cartes d’au moins 56 points de haut, trois colonnes égales, aucun côté nommé, aucun rouge, rien d’adulte sans « rating-adult »', async () => {
  const css = P.lire('style.css'); const bloc = css.slice(css.indexOf('.reminder {'), css.indexOf('/* ---------- Mode parent')); const hauteurs = [...bloc.matchAll(/reminder-cartes \.card\.small \{[^}]*min-height: (\d+)px/g)].map((m) => Number(m[1])); assert.equal(hauteurs.length, 2, 'écran ordinaire et écran bas'); assert.ok(hauteurs.every((x) => x >= 56), hauteurs.join()); assert.match(bloc, /repeat\(3, minmax\(0, 1fr\)\)/); assert.doesNotMatch(bloc, /\b(?:left|right)\b|#[fF][0-4]{2}|red\b/);
  cadenas(true); await sonner(); assert.ok([...bandeau().children].every((n) => n.classList.contains('rating-adult')), 'la feuille de style cache tout dès que le cadenas se ferme'); assert.match(css, /body:not\(\.parent\) \.rating-adult \{ display: none !important; \}/);
});

await essai('3', 'l’adulte, à l’heure : « Passage sec », « Accident » et « Dans 10 min » ; les deux résultats ont le même bouton ; rien n’attend une seconde', async () => {
  cadenas(true); P.garder('toiletReminder', { interval: 90, next: Date.now() - 1000 }); await battre(); const id = rappel().next; assert.deepEqual(boutons(bandeau()).map((b) => b.textContent), ['Passage sec', 'Accident', 'Dans 10 min']); assert.equal(bouton(/^Passage sec$/).className, bouton(/^Accident$/).className);
  const quand = Date.now(); await toucher(bouton(/^Accident$/)); const [note] = essais(); assert.deepEqual([note.goalId, note.result, note.item, note.meta.kind, note.meta.rappel], ['X.3', 'log', 'accident', 'accident', id]); assert.ok(Math.abs(note.ts - quand) < 5000, 'à l’heure même'); assert.ok(Math.abs(rappel().next - (quand + 90 * MIN)) < 5000, 'le suivant repart');
  assert.match(lu(bandeau()), /^Noté ✔ Annuler$/); await toucher(bouton(/^Annuler$/)); assert.deepEqual(essais(), []); assert.equal(rappel().next, id, 'le rappel sonne de nouveau'); assert.ok(bouton(/^Accident$/)); assert.deepEqual(comptes(), [id]);
  await toucher(bouton(/^Dans 10 min$/)); assert.equal(bandeau().hidden, true); assert.deepEqual(essais(), []); avancer(11 * MIN); await battre(); assert.ok(bouton(/^Accident$/), 'il revient'); assert.deepEqual(comptes(), [id]);
});

await essai('3', '« Noté ✔ » s’en va au toucher suivant, ou après une minute', async () => {
  cadenas(true); await sonner(); await toucher(bouton(/^Passage sec$/)); assert.match(lu(bandeau()), /Noté ✔/); await toucher(document.getElementById('spaces').querySelector('button')); assert.equal(bandeau().hidden, true, 'au toucher suivant');
  await sonner(); await toucher(bouton(/^Passage sec$/)); assert.match(lu(bandeau()), /Noté ✔/); avancer(61000); await battre(); assert.equal(bandeau().hidden, true, 'après une minute');
});

await essai('3', 'un nouveau rappel qui sonne remplace celui qui attendait sa note', async () => {
  await sonner(); const premier = comptes()[0]; await toucher(carte('c-base-fini')); regler(15, 42); await battre(); assert.ok(carte('c-base-fini'), 'le rappel de 15 h 40'); cadenas(true); await repos(); assert.match(lu(bandeau()), /^C’est l’heure des toilettes/); await toucher(bouton(/^Passage sec$/)); const [note] = essais(); assert.notEqual(note.meta.rappel, premier); assert.ok(note.meta.rappel); assert.equal(comptes().length, 2);
  document.body.click(); await repos(); await battre(); assert.equal(bandeau().hidden, true, 'celui de 14 h 10 ne revient pas');
});

// ==================== 4. Une note tardive ne repousse pas le rappel suivant ====================
await essai('4', 'passage à 14 h 10, note à 15 h 35 : écrite à 14 h 10, et le rappel de 15 h 40 reste à 15 h 40 ; « Annuler » remet tout comme avant', async () => {
  await sonner(); const id = rappel().next; const passage = Date.now(); await toucher(carte('c-base-fini')); const suivant = rappel().next; regler(15, 35); cadenas(true); await repos(); await toucher(bouton(/^Passage sec$/));
  const [note] = essais(); assert.ok(Math.abs(note.ts - passage) < 5000, `à l’heure du passage, pas à ${new VraieDate(note.ts).toTimeString()}`); assert.equal(note.day, jourDe(passage)); assert.ok(note.week); assert.equal(note.meta.rappel, id); assert.equal(rappel().next, suivant, 'le suivant n’a pas bougé');
  await toucher(bouton(/^Annuler$/)); assert.deepEqual(essais(), []); assert.equal(rappel().next, suivant); assert.ok(lu(bandeau()).startsWith(PHRASE('Fini')), 'le passage attend de nouveau sa note'); await toucher(bouton(/^Accident$/)); assert.equal(essais().length, 1); assert.equal(essais()[0].item, 'accident');
  document.body.click(); regler(15, 42); await battre(); assert.match(lu(bandeau()), /^C’est l’heure des toilettes/, 'le rappel de 15 h 40 sonne');
});

await essai('4', 'la même note écrite dans X.3 : rattachée au rappel, à l’heure de maintenant, rien n’est relancé, et le bandeau d’attente s’en va', async () => {
  for (const [re, kind] of [[/^Passage sec/, 'dry'], [/^Accident/, 'accident']]) {
    await vider(); await sonner(); const id = rappel().next; await toucher(carte('c-base-fini')); const suivant = rappel().next; regler(15, 35); const corps = await X3(); assert.match(lu(bandeau()), /À noter/); await toucher(bouton(re, corps)); const [note] = essais('X.3');
    assert.deepEqual([note.item, note.meta.rappel], [kind, id]); assert.ok(Math.abs(note.ts - Date.now()) < 5000); assert.equal(rappel().next, suivant, 'rien n’est relancé'); assert.equal(bandeau().hidden, true, 'le bandeau s’en va');
    await toucher(bouton(/^Annuler$/, corps)); assert.deepEqual(essais(), []); assert.equal(rappel().next, suivant); assert.match(lu(bandeau()), /À noter/, 'et revient avec « Annuler »');
  }
  // Une demande spontanée n'est jamais rattachée, et tant qu'un rappel reste sans note, elle ne relance rien.
  await vider(); await sonner(); await toucher(carte('c-base-non')); const suivant = rappel().next; regler(15, 35); const corps = await X3(); await toucher(bouton(/^Demande spontanée$/, corps)); assert.ok(!('rappel' in essais('X.3')[0].meta)); assert.equal(rappel().next, suivant); assert.match(lu(bandeau()), /À noter/, 'le passage attend toujours');
});

await essai('4', 'X.3 pendant que le rappel sonne : la note lui est rattachée et le suivant repart ; sans rappel en attente, une note relance comme avant', async () => {
  await sonner(); const id = comptes()[0]; assert.ok(id); let corps = await X3(); await toucher(bouton(/^Accident/, corps)); assert.equal(essais('X.3')[0].meta.rappel, id); assert.ok(Math.abs(rappel().next - (Date.now() + 90 * MIN)) < 5000); assert.equal(bandeau().hidden, true);
  avancer(20 * MIN); await toucher(bouton(/^Passage sec/, corps)); assert.ok(!('rappel' in essais('X.3')[1].meta), 'un passage en plus : rattaché à rien'); assert.ok(Math.abs(rappel().next - (Date.now() + 90 * MIN)) < 5000, 'relance, comme avant');
  // Le rappel remis à dix minutes est toujours le même rappel : la note lui va, et il ne sonne pas juste après.
  await vider(); await sonner(); const remis = comptes()[0]; await toucher(carte('c-base-attends')); avancer(5 * MIN); corps = await X3(); await toucher(bouton(/^Passage sec/, corps)); assert.equal(essais('X.3')[0].meta.rappel, remis); assert.ok(rappel().next > Date.now() + 80 * MIN);
});

await essai('4', 'une demande spontanée pendant que le rappel sonne ne le range pas ; démarrer ou arrêter le rappel garde le passage qui attend sa note', async () => {
  await sonner(); const avant = JSON.stringify(rappel()); const corps = await X3(); await toucher(bouton(/^Demande spontanée$/, corps)); assert.equal(JSON.stringify(rappel()), avant, 'il sonne toujours'); assert.ok(bouton(/^Passage sec$/), 'et l’adulte peut noter');
  const { toiletReminder } = await M('modules/rappel-toilettes.js');
  for (const [nom, geste] of [['démarrer', () => toiletReminder.start(60)], ['arrêter', () => toiletReminder.stop()]]) {
    await vider(); await sonner(); const id = rappel().next; await toucher(carte('c-base-fini')); await geste(); await repos(); assert.equal(rappel().attente?.id, id, nom); cadenas(true); await repos(); assert.ok(lu(bandeau()).startsWith(PHRASE('Fini')), `${nom} : ${lu(bandeau())}`); await toucher(bouton(/^Accident$/)); assert.equal(essais('X.3')[0].meta.rappel, id);
  }
});

await essai('4', 'les notes du soir : cinq rappels répondus, le dernier noté au bandeau, les quatre autres dans X.3 ; chacune va à son rappel, et le suivant ne bouge pas', async () => {
  regler(9, 0); for (let i = 0; i < 5; i += 1) { await sonner(); await toucher(carte('c-base-fini')); if (i < 4) avancer(80 * MIN); } const ids = comptes(); assert.equal(ids.length, 5); const suivant = rappel().next;
  cadenas(true); await repos(); await toucher(bouton(/^Passage sec$/)); const corps = await X3(); const dernier = () => essais('X.3').at(-1); const attendre = async () => { avancer(2000); await P.dodo(620); }; await toucher(bouton(/^Demande spontanée$/, corps)); assert.ok(!('rappel' in dernier().meta)); assert.equal(rappel().next, suivant, 'une demande ne relance rien tant qu’un rappel reste sans note');
  for (let i = 3; i >= 0; i -= 1) { await attendre(); await toucher(bouton(i === 1 ? /^Accident/ : /^Passage sec/, corps)); assert.equal(dernier().meta.rappel, ids[i], `le rappel ${i + 1}`); assert.equal(rappel().next, suivant, 'rien n’est relancé'); }
  assert.match(lu(corps), /5 passages notés sur 5 rappels/); await toucher(bouton(/^Annuler$/, corps)); assert.equal(rappel().next, suivant); await attendre(); await toucher(bouton(/^Passage sec/, corps)); assert.equal(dernier().meta.rappel, ids[0], '« Annuler » rend sa place au rappel');
  await attendre(); await toucher(bouton(/^Passage sec/, corps)); assert.ok(!('rappel' in dernier().meta), 'un sixième passage n’a plus de rappel'); assert.ok(rappel().next > suivant, 'et là, le rappel repart');
  // « Attends », puis le rappel est arrêté : il compte, et peut encore recevoir sa note.
  await vider(); await sonner(); const remis = comptes()[0]; await toucher(carte('c-base-attends')); const { toiletReminder } = await M('modules/rappel-toilettes.js'); await toiletReminder.stop(); await repos(); await toucher(bouton(/^Accident/, await X3())); assert.equal(essais('X.3')[0].meta.rappel, remis); assert.equal(rappel().next, 0, 'toujours arrêté');
  // Hier est oublié : une note d'aujourd'hui ne va pas à un rappel d'hier.
  await vider(); P.garder('toiletRappels', { v: 1, jours: { '2027-01-30': [Date.now() - JOUR] } }); await toucher(bouton(/^Passage sec/, await X3())); assert.ok(!('rappel' in essais('X.3')[0].meta));
});
await essai('4', 'X.3, deux boutons touchés au même instant : deux notes, jamais deux pour le même rappel', async () => {
  await sonner(); await toucher(carte('c-base-fini')); const corps = await X3(); const [sec, accident] = [bouton(/^Passage sec$/, corps), bouton(/^Accident$/, corps)]; sec.click(); accident.click(); await repos(); assert.deepEqual(essais('X.3').map((t) => 'rappel' in t.meta).sort(), [false, true]);
});
await essai('4', 'un deuxième toucher, juste avant que le bandeau ne se redessine, n’écrit pas la note deux fois', async () => {
  for (const mot of [/^Accident$/, /^Passage sec$/]) { await vider(); await sonner(); await toucher(carte('c-base-fini')); cadenas(true); await repos(); const b = bouton(mot); for (let i = 0; i < 400 && b.isConnected; i += 1) { b.click(); await (i % 3 ? Promise.resolve() : tour()); } await repos(); assert.ok(!b.isConnected); assert.equal(essais('X.3').length, 1, String(mot)); }
});

await essai('4', 'le téléphone refuse d’écrire : l’adulte le lit, rien ne dit « Noté », et le rappel attend toujours', async () => {
  cadenas(true); await sonner(); const avant = rappel(); refuser = true;
  try { await toucher(bouton(/^Accident$/)); assert.match(lu(bandeau()), /refuse l'écriture/); assert.doesNotMatch(lu(bandeau()), /Noté/); assert.ok(bouton(/^Accident$/)); assert.deepEqual(rappel(), avant); cadenas(false); assert.doesNotMatch(lu(bandeau()), /refuse/, 'pas devant l’enfant'); avancer(1500); await toucher(carte('c-base-fini')); assert.ok(carte('c-base-fini'), 'l’enfant garde ses trois réponses'); } finally { refuser = false; }
  cadenas(true); await repos();
  assert.deepEqual(essais(), []); await toucher(bouton(/^Accident$/)); assert.equal(essais().length, 1); assert.match(lu(bandeau()), /Noté ✔/);
});

// ==================== 5. Fermer et ouvrir le cadenas ====================
await essai('5', 'pendant le rappel : cadenas fermé, rien d’adulte ne reste, tout de suite ; ouvert, les boutons arrivent', async () => {
  cadenas(true); await sonner(); const accident = bouton(/^Accident$/); assert.ok(accident); cadenas(false); assert.doesNotMatch(lu(bandeau()), ADULTE); assert.ok(carte('c-base-non'), 'les trois cartes de l’enfant'); accident.click(); await repos(); assert.deepEqual(essais(), [], 'un toucher parti juste avant la fermeture n’écrit rien');
  const fini = carte('c-base-fini'); cadenas(true); assert.deepEqual(boutons(bandeau()).map((b) => b.textContent), ['Passage sec', 'Accident', 'Dans 10 min']); fini.click(); await repos(); assert.ok(bouton(/^Accident$/), 'la carte partie ne range plus rien');
  await toucher(bouton(/^Passage sec$/)); assert.match(lu(bandeau()), /Noté/); const annuler = bouton(/^Annuler$/); cadenas(false); assert.equal(bandeau().hidden, true); annuler.click(); await repos(); assert.equal(essais().length, 1, 'cadenas fermé, « Annuler » n’enlève rien');
});

await essai('5', 'X.3 : cadenas fermé, aucun texte ni bouton d’adulte ne reste et aucun toucher n’écrit ; ouvert, tout revient', async () => {
  await X3(); const corps = () => vue().querySelector('.exercise-body'); const avant = boutons(corps()); assert.ok(avant.some((b) => /^Accident/.test(b.textContent))); await toucher(bouton(/^Accident/, corps())); assert.equal(essais('X.3').length, 1);
  cadenas(false); await repos(); if (corps()) { assert.doesNotMatch(lu(corps()), ADULTE, lu(corps())); assert.doesNotMatch(lu(corps()), /pas grave|Semaine|Notez/); assert.deepEqual(boutons(corps()).map((b) => b.textContent), []); } avancer(2000); for (const b of avant) b.click(); await repos(); assert.equal(essais('X.3').length, 1, 'rien de plus'); assert.equal(rappel().interval, 0, 'le rappel n’est pas démarré');
  cadenas(true); await repos(); if (corps()) assert.ok(bouton(/^Accident/, corps()));
});

await essai('5', 'X.1 : la même règle', async () => {
  cadenas(true); app.nav.openGoal('X.1'); await jusque(() => vue().querySelector('.exercise-body')); await repos(); const corps = vue().querySelector('.exercise-body'); const avant = boutons(corps); await toucher(bouton(/Demande après rappel/, corps)); assert.equal(essais('X.1').length, 1);
  cadenas(false); await repos(); assert.doesNotMatch(lu(corps), /Demande|demande|Aujourd/); avancer(2000); for (const b of avant) b.click(); await repos(); assert.equal(essais('X.1').length, 1);
});

await essai('5', 'X.3 : ni ✅ ni ⚠️, un seul dessin de bouton ; après un accident la voix se tait, et « Ce n’est pas grave. » est écrit à côté de « Noté ✔ »', async () => {
  const corps = await X3(); const [sec, demande, accident] = [/^Passage sec$/, /^Demande spontanée$/, /^Accident$/].map((re) => bouton(re, corps)); assert.ok(sec && demande && accident, boutons(corps).map((b) => b.textContent).join(' / ')); assert.equal(sec.className, accident.className); P.entendu.length = 0;
  await toucher(accident); assert.deepEqual(dits(), [], 'rien n’est dit à toute la pièce'); const ligne = corps.querySelectorAll('.note').find((n) => /Noté ✔/.test(n.textContent)); assert.match(lu(ligne), /^Noté ✔ Ce n’est pas grave\. Annuler$/); avancer(2000); await toucher(sec); assert.doesNotMatch(lu(corps), /pas grave/);
});

// ==================== 6. La moyenne des accidents reste vraie ====================
// Des semaines entières : cinq rappels par jour, sept jours. `notes(semaine, jour, i)` : 'dry', 'accident' ou rien. La dernière est la semaine en cours.
const LUNDI = new VraieDate(2027, 0, 4, 9, 0, 0).getTime(); // quatre semaines : du 4 au 31 janvier (un dimanche)
const semaines = async (noter, { nombre = 4, parJour = 5, rappels = () => parJour } = {}) => {
  const jours = {}; let n = 0; const debut = LUNDI + (4 - nombre) * 7 * JOUR;
  for (let s = 0; s < nombre; s += 1) for (let j = 0; j < 7; j += 1) for (let i = 0; i < parJour; i += 1) {
    const ts = debut + (s * 7 + j) * JOUR + i * 90 * MIN; const avec = i < rappels(s, j); if (avec) (jours[jourDe(ts)] ||= []).push(ts); const kind = noter(s, j, i); if (!kind) continue; n += 1;
    await db.addTrial({ id: `m${n}`, goalId: 'X.3', result: 'log', item: kind, prompt: null, ts: ts + MIN, day: jourDe(ts), week: '2027-W01', meta: { kind, ...(avec ? { rappel: ts } : {}) }, intervenant: 'parents', environment: 'home', reinforcer: null });
  }
  P.garder('toiletRappels', { v: 1, jours }); regler(20, 0); P.garder('goalsReached', undefined);
};
const lendemain = () => avancer(13 * 60 * MIN); // de dimanche 20 h à lundi 9 h
const TROIS = (j, i) => i === 2 && [1, 3, 5].includes(j); // trois accidents par semaine, toujours
const lire = async () => { const { results } = await spaces.evaluateAll(); const r = results.get('X.3'); const corps = await X3(); const ligne = corps.querySelectorAll('.note').map(lu).find((t) => /Semaine|semaine|comparer/.test(t)) || ''; const { dashboardScreen } = await M('modules/dashboard.js'); const page = dashboardScreen(app.nav); document.body.append(page); await jusque(() => page.querySelectorAll('.card-box').some((b) => /X\.3 Accidents/.test(b.textContent)), 'Progrès'); const pro = lu(page.querySelectorAll('.card-box').find((b) => /X\.3 Accidents/.test(b.textContent)).querySelector('p')); page.remove(); return { r, ligne, pro }; };
const MOYENNE = /baisse|hausse|\d %|accident\/jour/; const PEU = 'Trop peu de notes pour comparer.';
const pasDeComparaison = ({ r, ligne, pro }, notes, total, quoi) => {
  const phrase = `Cette semaine : ${notes} passages notés sur ${total} rappels. ${PEU}`; assert.equal(ligne, phrase, `${quoi}, dans X.3`); assert.equal(pro, phrase, `${quoi}, chez le professionnel`); assert.ok(r.detail.startsWith(phrase), `${quoi} : ${r.detail}`); assert.doesNotMatch(`${r.detail} ${spaces.statusText(r)}`, MOYENNE, quoi); assert.notEqual(r.status, 'done', `${quoi} : jamais « atteint »`);
};

await essai('6', 'trois accidents par semaine, toujours ; la semaine 1 notée en entier, ensuite seulement les accidents : jamais « hausse »', async () => {
  await semaines((s, j, i) => (TROIS(j, i) ? 'accident' : s === 0 ? 'dry' : null)); pasDeComparaison(await lire(), 3, 35, 'seulement les accidents');
});
await essai('6', 'un seul passage noté par jour : jamais « atteint »', async () => {
  await semaines((s, j, i) => (s === 0 ? (TROIS(j, i) ? 'accident' : 'dry') : i === 0 ? 'dry' : null)); pasDeComparaison(await lire(), 7, 35, 'un par jour');
});
await essai('6', '21 notes sur 35, un accident sur deux oublié ; et 20 sur 35 groupées sur quatre jours : pas de comparaison', async () => {
  await semaines((s, j, i) => (s === 0 ? (TROIS(j, i) ? 'accident' : 'dry') : i < 3 ? (TROIS(j, i) && j !== 3 ? 'accident' : 'dry') : null)); pasDeComparaison(await lire(), 21, 35, '21 sur 35');
  await vider(); await semaines((s, j, i) => (s === 0 || j < 4 ? (TROIS(j, i) ? 'accident' : 'dry') : null)); pasDeComparaison(await lire(), 20, 35, '20 sur 35');
});
await essai('6', 'la semaine 1 avec seulement ses accidents : elle n’est pas le point de départ, et rien n’est comparé', async () => {
  await semaines((s, j, i) => (TROIS(j, i) ? 'accident' : s === 1 ? 'dry' : null), { nombre: 2 }); const { r, ligne, pro } = await lire(); for (const t of [ligne, pro, r.detail]) { assert.match(t, /^Cette semaine : 35 passages notés sur 35 rappels\. /); assert.doesNotMatch(t, /baisse|hausse/); } assert.notEqual(r.status, 'done');
});
await essai('6', '28 sur 35 : comparaison permise, divisée par les jours où il y a eu un rappel ; avec quatre semaines assez notées, l’objectif est atteint', async () => {
  const huitSurDix = (accidents) => (s, j, i) => (i === 4 ? null : i === 2 && accidents(s).includes(j) ? 'accident' : 'dry'); await semaines(huitSurDix((s) => (s === 0 ? [0, 1, 2, 3, 4, 5, 6] : s === 3 ? [1, 3] : [1, 2, 3, 4])));
  const { r, ligne, pro } = await lire(); assert.match(ligne, /^Cette semaine : 28 passages notés sur 35 rappels\. Semaine 1 : 1\.0 accident\/jour · cette semaine : 0\.3 · baisse : 71 %/); assert.equal(pro, 'Cette semaine : 28 passages notés sur 35 rappels. Semaine 1 : 1.0 accident/jour · cette semaine : 0.3 · baisse 71 %'); assert.notEqual(r.status, 'done', 'dimanche soir : la quatrième semaine n’est pas finie'); assert.match(r.detail, /3\/4 semaines/);
  lendemain(); const lundi = (await lire()).r; assert.equal(lundi.status, 'done', lundi.detail); assert.equal(lundi.day, '2027-01-31', 'la date est celle du dernier jour de la semaine');
  // Une semaine du milieu trop peu notée ne compte pas dans les quatre.
  await vider(); await semaines((s, j, i) => (s === 1 && i ? null : huitSurDix((x) => (x === 0 ? [0, 1, 2, 3, 4, 5, 6] : [1, 3]))(s, j, i))); const trois = await lire(); assert.notEqual(trois.r.status, 'done'); assert.match(trois.r.detail, /2\/4 semaines/); lendemain(); const encore = (await lire()).r; assert.notEqual(encore.status, 'done'); assert.match(encore.detail, /3\/4 semaines/);
});
await essai('6', 'un objectif déjà atteint le reste, et n’est pas dit « à consolider » quand on ne sait pas comparer', async () => {
  await semaines((s, j, i) => (s === 3 && i ? null : TROIS(j, i) ? 'accident' : 'dry')); P.garder('goalsReached', { v: 1, depuis: 1, vus: 0, jour: jourDe(Date.now()), lus: 999, atteints: { 'X.3': { jour: '2027-01-20' } } }); const { r } = await lire(); assert.equal(r.status, 'done'); assert.equal(r.day, '2027-01-20'); assert.ok(!r.aConsolider, 'on ne sait pas : on ne dit pas qu’il a reculé'); assert.match(r.detail, /^Cette semaine : 7 passages notés sur 35 rappels\. Trop peu/); assert.doesNotMatch(spaces.statusText(r), /consolider/);
  // Atteint sans rappel, puis la famille commence le rappel : ses quatre semaines recommencent. On ne sait pas encore.
  await vider(); await semaines((s, j, i) => (s < 3 ? (i === 0 ? (s === 0 ? 'accident' : 'dry') : null) : TROIS(j, i) ? 'accident' : 'dry'), { rappels: (s) => (s < 3 ? 0 : 5) }); P.garder('goalsReached', { v: 1, depuis: 1, vus: 0, jour: jourDe(Date.now()), lus: 999, atteints: { 'X.3': { jour: '2027-01-20' } } }); const neuf = (await lire()).r; assert.deepEqual([neuf.status, Boolean(neuf.aConsolider)], ['done', false]); assert.match(neuf.detail, /Semaine 1 : 0\.4 accident\/jour/);
  // Assez de notes, et vraiment remonté : là, « à consolider » est vrai.
  await vider(); await semaines((s, j, i) => (i === 2 && (s === 3 || TROIS(j, i)) ? 'accident' : 'dry')); P.garder('goalsReached', { v: 1, depuis: 1, vus: 0, jour: jourDe(Date.now()), lus: 999, atteints: { 'X.3': { jour: '2027-01-20' } } }); assert.ok(!(await lire()).r.aConsolider, 'la quatrième semaine n’est pas finie'); lendemain(); assert.equal((await lire()).r.aConsolider, true);
});
await essai('6', 'le rappel arrêté au milieu de la semaine, ou seulement du lundi au vendredi : les jours notés à la main comptent aussi, secs ou non', async () => {
  // Arrêté le lundi ou le jeudi, puis seulement des accidents, un par jour : six ou trois sur sept jours, après trois. Jamais « baisse 67 % », jamais « atteint ».
  for (const [arret, attendu] of [[0, /hausse 100 %$/], [3, /baisse 0 %$/]]) { await vider(); await semaines((s, j, i) => (s < 3 || j <= arret ? (s < 3 && TROIS(j, i) ? 'accident' : 'dry') : i ? null : 'accident'), { rappels: (s, j) => (s < 3 || j <= arret ? 5 : 0) }); lendemain(); const { r, pro } = await lire(); assert.notEqual(r.status, 'done'); assert.match(pro, attendu, pro); }
  // Le rappel arrêté le mardi soir, un accident le lundi, puis plus rien de noté : un sur deux jours connus (hausse), un sur sept (baisse). On ne sait pas.
  await vider(); await semaines((s, j, i) => (s < 3 ? (!s && TROIS(j, i) ? 'accident' : 'dry') : j > 1 ? null : !j && i === 2 ? 'accident' : 'dry'), { rappels: (s, j) => (s < 3 || j < 2 ? 5 : 0) }); lendemain(); { const { r, pro } = await lire(); assert.notEqual(r.status, 'done'); assert.match(pro, /^Trop peu de notes pour comparer/, pro); }
  // Rappel du lundi au vendredi, accidents du week-end notés seuls : six par semaine, puis deux. Il y a droit, même si le dernier week-end n'a rien.
  await vider(); await semaines((s, j, i) => (j > 4 ? (!s && !i ? 'accident' : null) : (s ? [1, 3] : [0, 1, 2, 3]).includes(j) && i === 2 ? 'accident' : 'dry'), { rappels: (s, j) => (j > 4 ? 0 : 5) }); lendemain(); { const { r, pro } = await lire(); assert.match(pro, /baisse 53 %$/, pro); assert.equal(r.status, 'done'); }
  // La même famille, quatre accidents par semaine, toujours : ni « baisse » ni « hausse » un lundi matin. Et un mercredi soir, les jours à venir ne comptent pas.
  const AA = (qui) => (s, j, i) => (j > 4 ? (qui(s, j) && !i ? 'accident' : null) : qui(s, j) && i === 2 ? 'accident' : 'dry'); const semaine5 = { rappels: (s, j) => (j > 4 ? 0 : 5) };
  await vider(); await semaines(AA((s, j) => (s % 2 ? [0, 1, 2, 3] : [0, 2, 5, 6]).includes(j)), semaine5); lendemain(); { const { r, pro } = await lire(); assert.notEqual(r.status, 'done'); assert.match(pro, /^Trop peu de notes pour comparer/, pro); }
  await vider(); await semaines((s, j, i) => (s > 2 && j > 2 ? null : AA((_, x) => [0, 2, 4, 6].includes(x))(s, j, i)), { rappels: (s, j) => (j > 4 || (s > 2 && j > 2) ? 0 : 5) }); avancer(-4 * JOUR); { const { r, pro } = await lire(); assert.notEqual(r.status, 'done'); assert.match(pro, /baisse 0 %$/, pro); }
  // Un accident noté seul la semaine 2 ; la semaine 4, l'enfant part le mercredi : un accident sur deux jours connus, pas un sur sept.
  await vider(); await semaines((s, j, i) => (s > 2 && j > 1 ? null : s === 1 && j > 5 ? (i ? null : 'accident') : [0, 2, 4, 6].includes(j) && i === 2 ? 'accident' : 'dry'), { rappels: (s, j) => ((s === 1 && j > 5) || (s > 2 && j > 1) ? 0 : 5) }); lendemain(); { const { r, pro } = await lire(); assert.notEqual(r.status, 'done'); assert.match(pro, /baisse 1[23] %$/, pro); }
  // Le week-end noté sec dès la semaine 2, trois accidents par semaine, toujours ; la semaine 4, parti le mercredi : dimanche soir, ni « baisse 67 % », ni « atteint ».
  await vider(); await semaines((s, j, i) => ((!s && j > 4) || (s > 2 && j > 1) ? null : [0, 2, 4].includes(j) && i === 2 ? 'accident' : 'dry'), { rappels: (s, j) => (j > 4 || (s > 2 && j > 1) ? 0 : 5) }); { const { r, pro } = await lire(); assert.notEqual(r.status, 'done'); assert.match(pro, /baisse 17 %$/, pro); }
  // À la main une semaine, rien du lundi au jeudi, le rappel le vendredi : deux accidents en trois jours, puis quatre par semaine. Pas de « hausse 100 % ».
  await vider(); await semaines((s, j, i) => (s === 1 && j < 4 ? null : (s === 1 ? [4, 6] : [0, 2, 4, 6]).includes(j) && i === 2 ? 'accident' : 'dry'), { rappels: (s, j) => (s > 1 || (s && j > 3) ? 5 : 0) }); lendemain(); assert.match((await lire()).pro, /baisse 14 %$/);
  // Seulement des accidents à la main, puis le rappel le dimanche : deux accidents par semaine après trois, ce n'est pas la moitié.
  await vider(); await semaines((s, j, i) => (!s && j < 6 ? (TROIS(j, i) ? 'accident' : null) : s && [1, 3].includes(j) && i === 2 ? 'accident' : 'dry'), { rappels: (s, j) => (s || j > 5 ? 5 : 0) }); lendemain(); assert.notEqual((await lire()).r.status, 'done');
  // Le week-end noté sec à partir de la deuxième semaine : la moyenne par jour noté tombait de 52 % toute seule, pour trois accidents puis deux.
  await vider(); await semaines((s, j, i) => (!s && j > 4 ? null : ((s ? [1, 3] : [0, 2, 4]).includes(j) && i === 2) ? 'accident' : 'dry'), { rappels: (s, j) => (j > 4 ? 0 : 5) }); lendemain(); { const { r, pro } = await lire(); assert.notEqual(r.status, 'done'); assert.match(pro, /baisse 33 %$/, pro); }
  // Un accident le mardi, le rappel arrêté le mercredi, la suite notée sèche : un accident sur sept jours (−67 %), pas un sur deux (« hausse 17 % »).
  await vider(); await semaines((s, j, i) => ((!s && TROIS(j, i)) || (s === 3 && j === 1 && i === 2) ? 'accident' : 'dry'), { rappels: (s, j) => (s < 3 || j < 2 ? 5 : 0) }); lendemain(); const { r, pro } = await lire(); assert.match(pro, /baisse 67 %$/); assert.equal(r.status, 'done');
  // Rappel du lundi au vendredi ; quatre accidents le week-end, notés à la main.
  await vider(); await semaines((s, j, i) => (j > 4 ? (s === 3 && i < 2 ? 'accident' : 'dry') : !s && TROIS(j, i) ? 'accident' : 'dry'), { rappels: (s, j) => (j > 4 ? 0 : 5) }); lendemain(); assert.match((await lire()).pro, /hausse 100 %$/);
});
await essai('6', 'atteint avec l’ancienne version, puis le rappel commence : zéro accident, ou un par semaine, n’est jamais « à consolider » ; le retour au début, si', async () => {
  const garder = (jour) => P.garder('goalsReached', { v: 1, depuis: 1, vus: 0, jour: jourDe(Date.now()), lus: 9999, atteints: { 'X.3': { jour } } });
  for (const [nom, accident, attendu] of [['zéro accident', () => false, false], ['un par semaine', (j, i) => i === 2 && j === 3, false], ['comme au début', TROIS, true]]) {
    await vider(); await semaines((s, j, i) => ((s ? s > 4 && accident(j, i) : TROIS(j, i)) ? 'accident' : 'dry'), { nombre: 9, rappels: (s) => (s < 5 ? 0 : 5) }); garder('2026-12-31'); assert.ok(!(await lire()).r.aConsolider, `${nom}, le dimanche`); lendemain(); const { r } = await lire(); assert.equal(r.status, 'done', nom); assert.equal(r.day, '2026-12-31'); assert.equal(Boolean(r.aConsolider), attendu, `${nom} : ${r.detail}`);
  }
  // Atteint par l'ancienne version dès le mardi de la quatrième semaine : rien à redire avant que cette semaine soit finie.
  await vider(); await semaines((s, j, i) => (s === 3 && j > 1 ? null : !s && TROIS(j, i) ? 'accident' : 'dry'), { rappels: () => 0 }); garder('2027-01-25'); assert.deepEqual([(await lire()).r.status, Boolean((await lire()).r.aConsolider)], ['done', false]);
});
await essai('6', 'atteint, puis « à consolider » seulement s’il a vraiment reculé : à la main, avec le rappel, et d’une façon à l’autre', async () => {
  // Une semaine : M = à la main, tout noté ; A = à la main, seulement les accidents ; R = avec le rappel ; puis son nombre d'accidents. J = commencée le jeudi ; 6 ou 5 = rien n'est noté après le samedi ou le vendredi. La date « Atteint » est celle que Kalimati trouve.
  const jouer = async (plan, attendu, { soir = false } = {}) => {
    await vider(); const l = plan.split(' ').map((x) => ({ sorte: x[0], n: Number(x[1]), jeudi: x[2] === 'J', jours: Number(x[2]) || 7 })); await semaines((s, j, i) => { const { sorte, n, jeudi, jours } = l[s]; const de = jeudi ? 3 : 0; if (j < de || j >= jours || (sorte === 'P' && i)) return null; return i === 2 && j - de < n ? 'accident' : sorte === 'A' ? null : 'dry'; }, { nombre: l.length, rappels: (s, j) => ('RP'.includes(l[s].sorte) && j < l[s].jours ? 5 : 0) });
    if (!soir) lendemain(); const { r } = await lire(); assert.equal(r.status, 'done', plan); assert.equal(Boolean(r.aConsolider), attendu, `${plan} : ${r.detail}`);
  };
  for (const plan of ['M3 M1 M0 M0 R1 R1 R1 R0 R1', 'M3J M1 M0 M0 R2 R2 R2 R2', 'A3 R3 R0 R0 R0 A1 A1 A1 A1', 'R3 R0 R0 R0 A1 A1 A1 A1', 'M6 M0 M0 M0 R3 R3 R3 R3', 'R3 R0 R0 R0 R3 P0', 'M3 M0 M0 M0 R3 R3 R3', 'M36 M16 M06 M06 R1 R1 R1 R1', 'R36 R16 R06 R06 M1 M1', 'M55 M15 M05 M05 R25 R25 R25 R25']) await jouer(plan, false);
  for (const plan of ['M3 M0 M0 M0 M3', 'R3 R0 R0 R0 R3', 'A3 R3 R0 R0 R0 R3', 'M6 M0 M0 M0 R6 R6 R6 R6', 'R3 R0 R0 R0 A3 A3 A3 A3', 'M3 M0 M0 M0 R3 R0 R0 R0 R3', 'R55 R15 R05 R05 M35 M35 M35 M35']) await jouer(plan, true);
  await jouer('R3 R0 R0 R0 R3 P0', true, { soir: true }); // la semaine en cours, mal notée, n'efface pas ce qu'on sait ; finie, si
  // Atteint par l'ancienne version le mardi de la quatrième semaine, à la main ; le rappel commence le mercredi. Puis un accident par semaine, contre trois au départ.
  await vider(); await semaines((s, j, i) => ((!s && TROIS(j, i)) || (s > 3 && i === 2 && j === 3) ? 'accident' : 'dry'), { nombre: 8, rappels: (s, j) => (s > 3 || (s === 3 && j > 1) ? 5 : 0) }); P.garder('goalsReached', { v: 1, depuis: 1, vus: 0, jour: jourDe(Date.now()), lus: 9999, atteints: { 'X.3': { jour: '2026-12-29' } } }); lendemain(); assert.ok(!(await lire()).r.aConsolider, 'la semaine de la date est à moitié avec le rappel');
  // Ses anciennes notes ont été vidées du téléphone : on ne sait plus avec quoi comparer.
  await vider(); await semaines((s, j, i) => (i === 2 && j === 3 ? 'accident' : 'dry')); P.garder('goalsReached', { v: 1, depuis: 1, vus: 0, jour: jourDe(Date.now()), lus: 9999, atteints: { 'X.3': { jour: '2026-11-15' } } }); lendemain(); assert.ok(!(await lire()).r.aConsolider);
});
await essai('6', 'une famille qui ne note rien le dimanche : « Atteint » a sa date, et la garde quand le rappel commence ou s’arrête le lundi', async () => {
  for (const avant of [0, 5]) { await vider(); await semaines((s, j, i) => (j === 6 ? null : !s && TROIS(j, i) ? 'accident' : 'dry'), { rappels: (s, j) => (j === 6 ? 0 : avant) }); lendemain(); assert.equal((await lire()).r.day, '2027-01-31'); const { toiletReminder } = await M('modules/rappel-toilettes.js');
    if (avant) await toiletReminder.stop(); else await sonner(); await toucher(bouton(/^Passage sec/, await X3())); const { r } = await lire(); assert.deepEqual([r.status, r.day], ['done', '2027-01-31'], avant ? 'rappel arrêté' : 'rappel commencé'); }
});
await essai('6', 'trop peu de notes : la fiche envoyée au professionnel le dit ; avec assez de notes, elle ne change pas', async () => {
  const { buildFollowupCard } = await M('modules/followup.js'); const { normalizeFollowup } = await M('modules/followup-schema.js'); const but = async () => normalizeFollowup(JSON.parse(JSON.stringify(await buildFollowupCard()))).goals.find((g) => g.id === 'X.3');
  await semaines((s, j, i) => (s === 3 && i ? null : TROIS(j, i) && !s ? 'accident' : 'dry')); assert.equal((await but()).sansTaux, true); await vider(); await semaines((s, j, i) => (TROIS(j, i) && !s ? 'accident' : 'dry')); const assez = await but(); assert.ok(!('sansTaux' in assez)); assert.equal(assez.pct, 75);
});
await essai('6', 'une famille qui note sans rappel : mêmes phrases, même état qu’avant ; sans aucune note, « Notez chaque passage… » reste', async () => {
  await semaines((s, j, i) => (i < 2 ? (i === 0 && (s === 0 || j === 0) ? 'accident' : 'dry') : null), { rappels: () => 0 }); P.garder('toiletRappels', undefined); const { r, ligne, pro } = await lire(); assert.match(ligne, /^Semaine 1 : 1\.0 accident\/jour · cette semaine : 0\.1 · baisse : 86 % \(but : 50 %\)$/); assert.equal(pro, 'Semaine 1 : 1.0 accident/jour · cette semaine : 0.1 · baisse 86 %'); assert.notEqual(r.status, 'done'); lendemain(); assert.equal((await lire()).r.status, 'done');
  await vider(); const corps = await X3(); assert.match(lu(corps), /Notez chaque passage : la semaine 1 sert de point de départ\./); await vider(); await sonner(); assert.match(lu(await X3()), /Notez chaque passage/, 'des rappels, mais aucune note');
});
await essai('6', 'une semaine avec rappel ne se compare jamais à une semaine sans rappel', async () => {
  const sans = (s) => s < 2; await semaines((s, j, i) => (sans(s) ? (i === 0 ? 'accident' : null) : TROIS(j, i) ? 'accident' : 'dry'), { rappels: (s) => (sans(s) ? 0 : 5) }); const { r, pro } = await lire(); assert.equal(pro, 'Cette semaine : 35 passages notés sur 35 rappels. Semaine 1 : 0.4 accident/jour · cette semaine : 0.4 · baisse 0 %', 'la semaine 1 est la première du même genre'); assert.match(r.detail, /1\/4 semaines/);
});
await essai('6', 'un lundi matin sans accident ne suffit pas : « atteint » se dit quand la semaine est finie, avec ou sans rappel ; et un objectif atteint le reste le lundi d’après, même si rien n’est encore noté', async () => {
  for (const avec of [true, false]) {
    await vider(); await semaines((s, j, i) => (s === 3 && (j || i > 1) ? null : TROIS(j, i) ? 'accident' : 'dry'), { rappels: (s, j) => (!avec || (s === 3 && j) ? 0 : s === 3 ? 2 : 5) }); avancer(-6 * JOUR); const { r, ligne } = await lire(); assert.match(ligne, /cette semaine : 0\.0 · baisse : 100 %/); assert.notEqual(r.status, 'done', `${avec ? 'avec' : 'sans'} rappel : ${r.detail}`); assert.equal(P.regle('goalsReached')?.atteints?.['X.3'], undefined, 'aucune date');
  }
  await vider(); await semaines((s, j, i) => (i === 2 && (s === 0 || j === 1) ? 'accident' : 'dry')); assert.notEqual((await lire()).r.status, 'done'); lendemain(); const ts = Date.now(); const jours = P.regle('toiletRappels'); P.garder('toiletRappels', { ...jours, jours: { ...jours.jours, [jourDe(ts)]: [ts] } });
  const { r, ligne } = await lire(); assert.equal(r.status, 'done', r.detail); assert.match(ligne, /^Cette semaine : 0 passage noté sur 1 rappel\./);
});
await essai('6', 'la phrase n° 706 s’accorde : 0 et 1 au singulier, dans les trois écritures (n° 642 et 643)', async () => {
  const { passagesNotes } = await M('modules/progress.js'); const dire = (notes, rappels) => passagesNotes({ passages: { notes, rappels } });
  assert.deepEqual([dire(0, 1), dire(1, 1), dire(1, 12), dire(2, 12)], ['Cette semaine : 0 passage noté sur 1 rappel.', 'Cette semaine : 1 passage noté sur 1 rappel.', 'Cette semaine : 1 passage noté sur 12 rappels.', 'Cette semaine : 2 passages notés sur 12 rappels.']);
  const { toArabic, loadArabicTexts } = await M('modules/texte-arabe.js'); await loadArabicTexts('dr');
  for (const l of ['dr', 'ar']) for (const t of [dire(0, 1), dire(1, 12), dire(1, 1).slice(0, -1), dire(1, 12).slice(0, -1)]) assert.doesNotMatch(toArabic(t, l), /[A-Za-z]/, `${l} : ${t}`);
});
await essai('6', 'le compte se fait tout seul : un rappel affiché compte une fois, « Fini » sans note reste sans note, et une demande spontanée n’y entre pas', async () => {
  await sonner(); await toucher(carte('c-base-non')); await sonner(); cadenas(true); await repos(); await toucher(bouton(/^Passage sec$/)); const corps = await X3(); await toucher(bouton(/^Demande spontanée$/, corps)); assert.equal(comptes().length, 2); assert.match(lu(corps), /Cette semaine : 1 passage noté sur 2 rappels\. Trop peu de notes pour comparer\./); assert.equal(essais().filter((t) => t.goalId !== 'X.1').length, 2, 'rien d’autre ne s’écrit dans les notes');
});
// Le calcul seul, sans écran : des notes inventées, leurs rappels, et le nombre attendu, compté à la main.
await essai('6', 'le calcul, cas par cas : 27 sur 35 ne suffit pas ; deux téléphones, un accident ; après minuit ; un jour sans note ; une vieille semaine ; une date passée', async () => {
  const { accidentStats, accidentSentence } = await M('modules/progress.js'); regler(20, 0);
  // liste : [jour (0 = lundi 4 janvier), rang dans la journée, sorte ou rien] ; `plus` ajoute des notes telles quelles.
  const monter = (nbJours, noter, { parJour = 5, debut = 0 } = {}) => { const jours = {}; const notes = []; for (let j = debut; j < debut + nbJours; j += 1) for (let i = 0; i < parJour; i += 1) { const ts = LUNDI + j * JOUR + i * 90 * MIN; (jours[jourDe(ts)] ||= []).push(ts); const kind = noter(j, i); if (kind) notes.push({ id: `c${j}-${i}`, ts: ts + MIN, day: jourDe(ts), meta: { kind, rappel: ts } }); } return { rappels: { v: 1, jours }, notes }; };
  const au = (jour) => jourDe(LUNDI + jour * JOUR);
  // Le seuil est huit sur dix, pas un de moins : 27 notes sur 35 font 77 %.
  const presque = monter(7, (j, i) => (i === 4 || (j === 6 && i === 3) ? null : 'dry')); assert.equal(presque.notes.length, 27); assert.equal(accidentStats(presque.notes, { rappels: presque.rappels, day: au(6) }).comparable, false); const juste = monter(7, (j, i) => (i === 4 ? null : 'dry')); assert.equal(accidentStats(juste.notes, { rappels: juste.rappels, day: au(6) }).comparable, true);
  // La maman et le papa notent le même accident, chacun sur son téléphone.
  const deux = monter(7, (j, i) => (j < 2 && i === 0 ? 'accident' : 'dry')); const seule = accidentStats(deux.notes, { rappels: deux.rappels, day: au(6) }).current; deux.notes.push({ ...deux.notes[0], id: 'autre-telephone', ts: deux.notes[0].ts + 5000 }); assert.equal(seule, 2 / 7); assert.equal(accidentStats(deux.notes, { rappels: deux.rappels, day: au(6) }).current, 2 / 7, 'un accident, pas deux');
  // Le rappel de dimanche 23 h 55, noté lundi à 0 h 05 : il reste dans la semaine de dimanche.
  const nuit = monter(7, () => 'dry'); const minuit = LUNDI + 6 * JOUR + 14 * H + 55 * MIN; assert.equal(new VraieDate(minuit).getHours(), 23); nuit.rappels.jours[au(6)].push(minuit); nuit.notes.push({ id: 'nuit', ts: minuit + 10 * MIN, day: au(7), meta: { kind: 'accident', rappel: minuit } }); const n = accidentStats(nuit.notes, { rappels: nuit.rappels, day: au(7) }); assert.equal(n.weeks, 1, 'pas de semaine neuve'); assert.equal(n.current, 1 / 7, 'l’accident est compté le bon jour');
  // Un jour où le rappel a sonné cinq fois et où rien n'est noté compte comme un jour : six accidents en sept jours, pas un par jour.
  const trou = monter(7, (j, i) => (j === 3 ? null : i === 1 ? 'accident' : 'dry')); assert.equal(accidentStats(trou.notes, { rappels: trou.rappels, day: au(6) }).current, 6 / 7);
  // Une vieille semaine n'est pas « cette semaine ».
  const vieille = monter(7, (j, i) => (i === 1 ? 'accident' : 'dry')); const v = accidentStats(vieille.notes, { rappels: vieille.rappels }); assert.equal(v.thisWeek, false); assert.equal(v.passages, null); assert.doesNotMatch(accidentSentence(v), /semaine :|passages? not/i, accidentSentence(v));
  // La date d'un objectif se cherche jour par jour : mercredi soir, les rappels de jeudi à dimanche n'ont pas encore sonné.
  const avant = monter(7, (j) => (j < 3 ? 'dry' : null)); const mercredi = accidentStats(avant.notes, { rappels: avant.rappels, day: au(2) }); assert.equal(mercredi.comparable, true, '15 notes sur 15'); assert.equal(accidentStats(avant.notes, { rappels: avant.rappels, day: au(6) }).comparable, false, 'dimanche : 15 sur 35');
});
await essai('6', 'un passage noté dans X.3 juste avant que le bandeau ne s’affiche compte comme un rappel noté', async () => {
  const corps = await X3(); P.garder('toiletReminder', { interval: 90, next: Date.now() - 1000 }); const id = rappel().next; assert.deepEqual(comptes(), [], 'le bandeau ne l’a pas encore montré'); await toucher(bouton(/^Passage sec$/, corps)); assert.deepEqual(comptes(), [id]); assert.equal(essais('X.3')[0].meta.rappel, id);
});

// ==================== 10. Le bouton « Toilettes » du haut ====================
await essai('10', 'il dit toujours le mot ; cadenas ouvert, il ne compte rien ; l’adulte lit « 12 », pas « 12/4 »', async () => {
  const haut = document.getElementById('toilet'); const nombre = document.getElementById('toilet-count'); for (let i = 0; i < 12; i += 1) { avancer(61000); haut.click(); await repos(); } assert.deepEqual(dits(), Array.from({ length: 12 }, () => 'Toilettes')); assert.equal(essais('X.1').length, 12); assert.equal(haut.getAttribute('aria-label'), 'Toilettes', 'pour l’enfant, le mot seul');
  cadenas(true); await repos(); assert.equal(nombre.textContent, '12'); assert.match(haut.getAttribute('aria-label'), /Demandes aujourd'hui : 12$/); for (let i = 0; i < 3; i += 1) { avancer(61000); haut.click(); await repos(); } assert.equal(dits().length, 15, 'le mot est dit à chaque toucher'); assert.equal(essais('X.1').length, 12, 'un toucher de l’adulte n’est pas une demande'); assert.equal(nombre.textContent, '12');
  cadenas(false); await repos(); assert.equal(haut.getAttribute('aria-label'), 'Toilettes'); haut.click(); await repos(); assert.equal(essais('X.1').length, 13, 'refermé : la demande de l’enfant compte, même juste après un toucher de l’adulte');
});

// ==================== 11. Sauvegarde et synchro ====================
await essai('11', 'une ancienne sauvegarde reprend toutes ses notes ; une neuve garde aussi le compte des rappels et le lien de chaque note', async () => {
  const B = await M('backup.js'); const t = Date.now(); const notes = ['dry', 'request', 'accident'].map((kind, i) => ({ id: `v${i}`, goalId: 'X.3', result: 'log', item: kind, prompt: null, ts: t - i * JOUR, day: jourDe(t - i * JOUR), week: '2027-W04', meta: { kind }, intervenant: 'parents', environment: 'home', reinforcer: null }));
  const vieille = new Blob([JSON.stringify({ format: 'kalimati-backup-v5', exportedAt: new Date().toISOString(), cards: [], trials: notes, settings: { toiletReminder: { interval: 90, next: t + H } } })]); const lue = await B.readBackup(vieille); assert.deepEqual(lue.trials.map((x) => [x.id, x.goalId, x.result, x.item, x.ts, x.day, x.meta.kind]), notes.map((x) => [x.id, x.goalId, x.result, x.item, x.ts, x.day, x.meta.kind])); assert.deepEqual(lue.settings.toiletReminder, { interval: 90, next: t + H });
  const compte = { v: 1, jours: { [jourDe(t)]: [t, t + 1] } }; const neuve = await B.readBackup(await B.buildBackupFile({ cards: [], trials: [{ ...notes[0], meta: { kind: 'dry', rappel: t } }], settings: { toiletRappels: compte } })); assert.deepEqual(neuve.settings.toiletRappels, compte); assert.equal(neuve.trials[0].meta.rappel, t);
  const F = await M('modules/donnees-famille.js'); assert.ok(F.isExportedKey('toiletRappels'), 'il entre dans la sauvegarde'); const ici = { v: 1, jours: { '2027-01-30': [10, 11], '2027-01-31': [20] } }; const recu = { v: 1, jours: { '2027-01-30': [11, 12], '2027-01-29': [20, 5] } };
  for (const neuf of [false, true]) for (const [a, b] of [[ici, recu], [recu, ici]]) assert.deepEqual(F.fusionnerReglage('toiletRappels', a, b, { neuf }), { v: 1, jours: { '2027-01-29': [5, 20], '2027-01-30': [10, 11, 12] } }, 'réunis jour par jour, un rappel compte une fois'); assert.deepEqual(F.fusionnerReglage('toiletRappels', ici, { v: 1, jours: { hier: 'x', '2027-01-31': [null, 'a', -3] } }), ici, 'un fichier abîmé n’enlève rien');
});
await essai('11', 'un autre téléphone a changé le rappel : il se voit tout de suite, et la réponse d’ici ne l’écrase pas ; deux touchers à la fois n’écrivent qu’une note', async () => {
  const synchro = async () => { document.dispatchEvent({ type: 'kalimati-data-updated' }); await repos(); };
  assert.equal(bandeau().hidden, true); P.garder('toiletReminder', { interval: 60, next: Date.now() - 1000 }); await synchro(); assert.equal(bandeau().hidden, false, 'le rappel arrivé d’ailleurs sonne, sans attendre les trente secondes');
  avancer(1500); const ailleurs = { interval: 45, next: Date.now() + 45 * MIN }; P.garder('toiletReminder', ailleurs); /* arrivé pendant que l'enfant lève le doigt */ await toucher(carte('c-base-fini')); assert.deepEqual(rappel(), ailleurs, 'celui de l’autre téléphone est gardé'); assert.equal(bandeau().hidden, true);
  await vider(); cadenas(true); await sonner(); const [sec, accident] = [bouton(/^Passage sec$/), bouton(/^Accident$/)]; sec.click(); accident.click(); sec.click(); await repos(); assert.deepEqual(essais('X.3').map((t) => t.item), ['dry'], 'le premier toucher seulement');
});
await essai('11', 'deux téléphones, la vraie synchronisation : un même rappel compte une fois, rien ne se perd, et une ancienne version le reçoit sans casser', async () => {
  const { fauxServeur, fauxTelephone } = await M('tools/sync-contexte.mjs'); const serveur = fauxServeur(); const [papa, maman] = [await fauxTelephone(serveur), await fauxTelephone(serveur, { role: 'psy' })]; const lus = async (x) => (await x.db.getSetting('toiletRappels'))?.jours;
  await papa.db.setSetting('toiletRappels', { v: 1, jours: { '2027-01-30': [1, 2] } }); await maman.db.setSetting('toiletRappels', { v: 1, jours: { '2027-01-30': [2, 3], '2027-01-31': [9] } }); for (const x of [papa, maman, papa, maman]) await x.syncNowWithTeam(); const tous = { '2027-01-30': [1, 2, 3], '2027-01-31': [9] }; assert.deepEqual(await lus(papa), tous); assert.deepEqual(await lus(maman), tous);
  const avant = [...serveur.salons.values()][0]; const paquet = JSON.parse(avant.contenu.clair); assert.ok(!('toiletRappels' in paquet.settings), 'l’ancienne version remplace sans regarder : il voyage dans « suite », qu’elle ignore'); assert.deepEqual(paquet.suite.reglages.toiletRappels.jours, tous);
  const depart = process.env.DEPART || path.resolve(ROOT, '../depart'); const ancien = await import(path.join(depart, 'tools/sync-contexte.mjs')).then((m) => m.fauxTelephone(serveur), () => null); if (!ancien) { console.log('   (pas de copie d’avant à côté : la réception par l’ancienne version n’est pas essayée)'); return; }
  await ancien.db.putTrials({ id: 'a1', goalId: 'X.3', result: 'log', item: 'dry', ts: Date.now(), day: '2027-01-31', meta: { kind: 'dry' } }); const r = await ancien.syncNowWithTeam(); assert.ok(r); await papa.syncNowWithTeam(); assert.deepEqual(await lus(papa), tous, 'après son envoi, rien n’est perdu'); assert.ok((await papa.db.getAllTrials()).some((t) => t.id === 'a1'), 'et sa note arrive');
});
fin();

function fin() {
  console.log(`${ecriture} : ${bons} essais bons, ${rates.length} ratés`); let code = rates.length ? 1 : 0;
  if (ecriture === 'fr') for (const autre of ['dr-arabe', 'dr-latin', 'ar']) { const r = spawnSync(process.execPath, [ICI, autre], { encoding: 'utf8', timeout: 240000 }); process.stdout.write(r.stdout); if (r.status !== 0) { code = 1; if (!/essais bons/.test(r.stdout)) console.log(r.stderr.slice(-800)); } }
  process.exit(code);
}
