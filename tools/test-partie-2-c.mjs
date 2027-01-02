#!/usr/bin/env node
// test-partie-2-c.mjs — 01/01/2027, partie 2 (« les notes de l'adulte sous le cadenas »), part C :
//   A : le conseil avant une photo (n° 703), dans Parler, les lieux, les histoires et le cahier de vie ;
//   B : K.2, « Le docteur » soigne une poupée (n° 704) : écrit partout, entendu en darija et en arabe quand son son sera accepté ;
//   C : F.3, « 20 échanges » et jamais « 0 essai » ;
//   D : les anciennes notes (n° 707) : qui lit la phrase, qui ne la lit pas, et une ancienne sauvegarde reprend toutes ses notes.
// Les vrais écrans sont ouverts et touchés dans la fausse page. Node seul. Enfant inventé, aucune donnée de famille.
// RACINE=/autre/copie essaie une autre version (celle d'avant doit être rouge). PARTIE=A,B n'essaie que ces parties.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { ROOT, attendre, jusque, journal, tables, rejets, avancerHeure } = await import('./fausse-page-j.mjs');
const M = (f) => import(path.join(ROOT, f));

// ---------- La fausse page apprend ce que la fenêtre de Parler demande : lire du HTML, et trouver par « #nom » ----------
const { matches } = Element.prototype;
Element.prototype.matches = function correspond(s) { return matches.call(this, s.replace(/#([\w-]+)/g, '[id="$1"]')); };
document.getElementById = (id) => document.querySelector(`[id="${id}"]`);
document.createDocumentFragment = () => document.createElement('fragment');
const SEULES = new Set(['input', 'br', 'img', 'hr']); const SVG = DOMParser;
globalThis.DOMParser = class {
  parseFromString(texte, type) {
    if (type !== 'text/html') return new SVG().parseFromString(texte, type);
    const body = document.createElement('body'); let ici = body;
    const lisible = (t) => t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    for (const [, fin, tag, attrs, mots] of texte.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([a-zA-Z][\w-]*)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/g)) {
      if (mots !== undefined) { if (mots.trim()) ici.append(lisible(mots.replace(/\s+/g, ' '))); continue; }
      if (fin) { ici = ici.parentElement || body; continue; }
      const n = document.createElement(tag);
      for (const [, k, v] of attrs.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) { n.setAttribute(k, lisible(v ?? '')); if (k === 'hidden') n.hidden = true; }
      ici.append(n); if (!SEULES.has(tag.toLowerCase())) ici = n;
    }
    return { body, documentElement: body };
  }
};
const { h } = await M('modules/util.js');
document.body.append(h('dialog', { id: 'editor' }));

const db = await M('db.js'); const aba = await M('modules/aba.js'); const niveaux = await M('modules/levels.js'); const speech = await M('speech.js');
const S = await M('modules/section-i18n.js'); const E = await M('modules/ecran-arabe.js'); const langues = await M('modules/languages.js'); const W = await M('modules/widgets.js');
const { defaultCards } = await M('data.js'); const { createNavigator, evaluateAll } = await M('modules/spaces.js'); const { evaluate } = await M('modules/progress.js'); const { GOALS, goalById } = await M('modules/goals.js');
const visuals = await M('modules/visuals.js'); const images = await M('modules/choice-trial.js');
const cards = defaultCards(); speech.setCardCatalog(cards); await aba.loadContext(); await niveaux.loadLevels();
const vue = h('main', {}); document.body.append(vue);
const state = { lang: 'fr', parent: true, cards, onlyReviewed: false, space: 'session' };
const nav = createNavigator({ container: vue, state, goHome() {} });

const LIMITE = 60000; const voir = async (test, quoi) => { assert.ok(await jusque(test, LIMITE), quoi); };
const cadenas = (ouvert) => { state.parent = ouvert; document.body.classList.toggle('parent', ouvert); document.dispatchEvent(new CustomEvent('kalimati-parent', { detail: { parent: ouvert, lang: state.lang } })); };
const CINQ = [['fr', 'arabe'], ['dr', 'arabe'], ['dr', 'latin'], ['ar', 'arabe'], ['en', 'arabe']];
const langue = async (l, ecriture = 'arabe') => { langues.setDarijaScript(ecriture); S.setActiveLang(l); state.lang = l; await E.syncArabicScreen(l); await speech.loadDefaultVoices(); };
const toucher = async (b) => { assert.ok(b, 'le bouton existe'); avancerHeure(2000); b.click(); await attendre(5); };
const bouton = (re, ou = vue) => ou.querySelectorAll('button').find((b) => re.test(b.textContent));
// Ce qu'on lit vraiment : rien de caché, et les écrans d'adulte seulement cadenas ouvert (style.css, rating-adult).
const visible = (n) => { for (let x = n; x; x = x.parentElement) if (x.hidden || (x.classList.contains('rating-adult') && !document.body.classList.contains('parent'))) return false; return true; };
const lignes = (phrase, ou = vue) => ou.querySelectorAll('p, small').filter((n) => n.textContent.trim() === phrase && visible(n));
// Écrire une lettre : le champ le dit, puis tout ce qui le contient (sur un vrai téléphone, « input » remonte).
const ecrire = (champ, texte) => { assert.ok(champ, 'le champ existe'); champ.value = texte; champ.dispatchEvent(new Event('input')); for (let n = champ; n; n = n.parentElement) n.oninput?.({ target: champ }); };
const avant = (a, b) => { const tout = document.querySelectorAll('*'); return tout.indexOf(a) < tout.indexOf(b); };
const JOUR = 86400000; const jourDe = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let numero = 0; const note = (goalId, result, { item = null, meta = {}, ts = Date.now() - 2 * JOUR } = {}) => { numero += 1; const quand = ts + numero; return { id: `n${numero}`, goalId, result, item, prompt: null, ts: quand, day: jourDe(quand), week: '2026-W52', meta: { engine: 'R1', kind: 'target', ...meta }, intervenant: 'parents', environment: 'home', reinforcer: null }; };
const garder = async (liste) => { for (const t of liste) await db.addTrial(t); };
const essaisDe = async (id) => (await db.getAllTrials()).filter((t) => t.goalId === id).sort((a, b) => a.ts - b.ts);
const ouvrir = async (id) => { nav.leave(); nav.openGoal(id); await voir(() => vue.querySelector('.exercise-body'), `${id} s’ouvre`); await attendre(10); };
const vider = async () => { nav.leave(); W.stopAllChoiceTimers(); document.getElementById('photo-picker')?.close(); await attendre(5); for (const t of tables.values()) t.clear(); images.resetChoiceTrialCache(); await niveaux.loadLevels(); await visuals.loadVisuals(); cadenas(true); await langue('fr'); navigator.onLine = false; journal.length = 0; };

const parties = (process.env.PARTIE || 'A,B,C,D').split(','); let bons = 0; const rates = [];
async function essai(partie, nom, fn) {
  if (!parties.includes(partie)) return;
  await vider();
  try { await fn(); bons += 1; console.log(`✅ ${partie} ${nom}`); } catch (e) { rates.push(nom); console.log(`❌ ${partie} ${nom}\n   ${String(e?.stack || e).split('\n').slice(0, 6).join('\n   ')}`); }
}

// ==================== A. Le conseil avant une photo (n° 703) ====================
const CONSEIL = 'Conseil : faites la photo sans l’enfant, ou avec l’enfant habillé.';
const SANS_PHOTO = 'Pas de vraie photo pour une étape où l’enfant est déshabillé.';
const OUI = ['Toilettes', 'Bain', 'Douche', 'Changer la couche', 'S’habiller']; const NON = ['couche de peinture', 'chaussure', 'mains', 'Se laver les mains', 'Mettre les chaussures', 'Pomme'];

await essai('A', 'Parler, « Modifier la carte » : le conseil est en gris, sous l’image et au-dessus de « Prendre une photo », pour les toilettes et le bain ; il suit le mot pendant qu’on l’écrit ; les boutons ne changent pas', async () => {
  const { openEditor } = await M('editor.js'); const fenetre = document.getElementById('editor'); let garde = null;
  const ouvrirCarte = (carte) => openEditor(carte, { defaultCat: 'besoins', onSave: async (c) => { garde = c; }, onDelete: async () => {}, onRestore: async () => {}, lang: state.lang });
  const conseils = () => lignes(CONSEIL, fenetre);
  for (const [l, ecriture] of CINQ) {
    await langue(l, ecriture);
    for (const [fr, attendu] of [['Toilettes', 1], ['Bain', 1], ['Changer', 1], ['Pomme', 0], ['Eau', 0]]) {
      const c = cards.find((x) => x.fr === fr); assert.ok(c, fr);
      ouvrirCarte(c); assert.equal(conseils().length, attendu, `${c.fr} en ${l}`);
      assert.deepEqual(fenetre.querySelector('.ed-zone-image').querySelectorAll('.btn').map((b) => b.textContent.trim()).slice(0, 5), ['📷 Prendre une photo', '🤳 Visage', '🖼️ Galerie', '🔍 Pictogramme (ARASAAC)', "Retirer l'image"], 'les mêmes boutons');
      if (attendu) { const [p] = conseils(); assert.ok(p.classList.contains('note'), 'en gris'); assert.ok(avant(fenetre.querySelector('#ed-preview'), p) && avant(p, fenetre.querySelector('#ed-camera')), 'entre l’image et le bouton'); }
      assert.ok(!fenetre.textContent.includes(SANS_PHOTO), 'rien n’est interdit'); fenetre.close(); await attendre(2);
    }
  }
  await langue('fr'); ouvrirCarte({ ...cards.find((x) => x.fr === 'Pomme'), id: 'faim', fr: 'Faim', dr: 'Jou3', ar: 'جوع', emoji: '🛁' }); assert.equal(conseils().length, 0, 'une carte du lexique : son émoji 🛁 ne dit pas qu’elle parle du bain'); fenetre.close(); await attendre(2);
  ouvrirCarte(null); const mot = fenetre.querySelector('#ed-fr'); assert.equal(conseils().length, 0, 'une carte neuve, sans mot');
  for (const m of [...OUI, ...NON]) { ecrire(mot, m); assert.equal(conseils().length, OUI.includes(m) ? 1 : 0, m); }
  ecrire(mot, 'Photo de famille'); ecrire(fenetre.querySelector('#ed-ar'), 'طواليط'); assert.equal(conseils().length, 1, 'le mot en lettres arabes compte aussi'); ecrire(fenetre.querySelector('#ed-ar'), ''); assert.equal(conseils().length, 0);
  // Rien n'est bloqué : la photo choisie est gardée avec la carte. (« webp » : l'application garde ce fichier tel quel, sans le redessiner.)
  ecrire(mot, 'Toilettes'); const galerie = fenetre.querySelector('#ed-gallery'); const image = new Blob(['photo'], { type: 'image/webp' }); galerie.files = [image]; galerie.onchange({ target: galerie });
  for (let i = 0; i < 10 && !garde; i += 1) { await attendre(30); await fenetre.querySelector('#ed-save').onclick(); avancerHeure(2000); } // un mot darija proposé se relit avant d'enregistrer
  assert.ok(garde, 'la carte est enregistrée'); assert.equal(garde.photo, image, 'avec sa photo'); assert.equal(garde.fr, 'Toilettes'); assert.equal(fenetre.open, false);
});

await essai('A', 'les histoires : dans la fenêtre de la photo, selon la phrase de la page ou le titre, même écrits à l’instant ; les autres pages n’ont rien', async () => {
  const { storiesView } = await M('modules/stories.js'); vue.replaceChildren(storiesView({ isParent: () => true, lang: () => 'fr', onCleanup() {} })); await voir(() => bouton(/Nouvelle histoire/), 'la liste');
  const fenetre = () => document.getElementById('photo-picker'); const photo = async (i) => { await toucher(vue.querySelectorAll('.photo-btn')[i]); assert.ok(fenetre().open); assert.ok(/Prendre une photo maintenant/.test(fenetre().textContent), 'la photo reste possible'); return lignes(CONSEIL, fenetre()); };
  // Une histoire écrite par la famille, comme sur le téléphone : trois pages, la darija de la troisième.
  await toucher(bouton(/Nouvelle histoire/)); await toucher(bouton(/Ajouter une page/)); await toucher(bouton(/Ajouter une page/)); const champ = (page, i) => vue.querySelectorAll('.ed-step')[page].querySelectorAll('input')[i]; assert.equal((await photo(0)).length, 0, 'une page neuve'); fenetre().close();
  ecrire(champ(0, 1), 'Je vais aux toilettes.'); ecrire(champ(1, 1), 'Je mange une pomme.'); ecrire(champ(2, 1), 'Le soir.'); ecrire(champ(2, 2), 'ندوش');
  for (const [i, attendu] of [[0, 1], [1, 0], [2, 1]]) { const l = await photo(i); assert.equal(l.length, attendu, `page ${i + 1}`); if (attendu) { assert.ok(l[0].classList.contains('note')); assert.ok(avant(fenetre().querySelector('.picker-preview'), l[0]) && avant(l[0], fenetre().querySelector('label')), 'sous l’image, avant le bouton'); } fenetre().close(); }
  const phrase = champ(1, 1); ecrire(phrase, 'Je prends ma douche.'); assert.equal((await photo(1)).length, 1, 'la phrase tapée à l’instant'); fenetre().close(); ecrire(phrase, 'Je mets une couche de peinture.'); assert.equal((await photo(1)).length, 0); fenetre().close();
  ecrire(champ(0, 1), 'Le canard flotte.'); assert.equal((await photo(0)).length, 0); fenetre().close(); ecrire(vue.querySelectorAll('.ed-grid')[0].querySelector('input'), 'Je prends mon bain'); assert.equal((await photo(0)).length, 1, 'le titre parle du bain'); fenetre().close();
  await toucher(bouton(/Terminé/)); assert.equal((await photo(0)).length, 1, 'la page lue avec l’enfant, cadenas ouvert'); fenetre().close();
  // Les autres fenêtres de photo ne changent pas, et une étape sans vraie photo garde sa seule phrase.
  visuals.openPhotoPickerModal('obj:pyjama', 'pyjama'); assert.equal(lignes(CONSEIL, fenetre()).length, 0); fenetre().close();
  visuals.openPhotoPickerModal('toilet:asseoir', 'S’asseoir sur les toilettes'); assert.equal(lignes(CONSEIL, fenetre()).length, 0); assert.ok(fenetre().textContent.includes(SANS_PHOTO)); fenetre().close();
});

await essai('A', 'les lieux, « Scène sur une vraie photo » : selon le nom de la scène et les mots posés dessus ; le conseil est juste avant le choix de la photo', async () => {
  const { createTalkTools } = await M('modules/talk-tools.js'); const etat = { ...state, scenes: [], videos: [], placeBoards: [] };
  const outils = createTalkTools({ state: etat, label: (c) => c.fr, cardElement: () => h('i', {}), cardVisual: () => h('i', {}), onCardTap() {}, renderAll() {}, renderView() {}, renderMorphSlot() {}, saveCards: async () => {} });
  const poser = () => vue.replaceChildren(outils.sceneEditorBox()); poser(); const nom = () => vue.querySelectorAll('input').find((n) => n.getAttribute('aria-label') === 'Nom de la scène'); const fichier = () => vue.querySelectorAll('input').find((n) => n.getAttribute('type') === 'file');
  assert.equal(lignes(CONSEIL).length, 0, 'rien d’écrit'); ecrire(nom(), 'Notre cuisine'); assert.equal(lignes(CONSEIL).length, 0); ecrire(nom(), 'La salle de bain'); assert.equal(lignes(CONSEIL).length, 1); assert.ok(avant(lignes(CONSEIL)[0], fichier())); poser(); assert.equal(lignes(CONSEIL).length, 1, 'l’écran redessiné');
  ecrire(nom(), 'La maison'); assert.equal(lignes(CONSEIL).length, 0); const mot = vue.querySelectorAll('input').find((n) => n.getAttribute('aria-label') === 'Mot de la case choisie'); ecrire(mot, 'Toilettes'); assert.equal(lignes(CONSEIL).length, 1, 'le mot d’une case'); assert.equal(fichier().disabled, false);
});

await essai('A', 'le cahier de vie : seulement si le texte de l’adulte en parle, et il suit le texte ; l’enfant ne le lit jamais ; une photo déjà là reste', async () => {
  const { lifeTool, LIFE_SLOTS } = await M('modules/cahier-de-vie.js').then((m) => ({ ...m, LIFE_SLOTS: m.LIFE_SLOTS })); assert.ok(lifeTool); void LIFE_SLOTS;
  const { clinicT } = await M('modules/clinic-i18n.js'); const quitter = [];
  const ctx = { lang: 'fr', parent: true, T: (k, v) => clinicT(k, 'fr', v), shell: (t, s, ...x) => h('section', {}, h('h2', {}, t), ...x), onLeave: (f) => quitter.push(f) };
  const ouvrirCahier = async () => { const n = lifeTool(ctx); vue.replaceChildren(n); await n.demarrer(); await voir(() => vue.querySelector('.clinic-life'), 'le cahier'); };
  await ouvrirCahier(); const page = vue.querySelectorAll('.clinic-life')[0]; const texte = page.querySelector('textarea'); assert.equal(lignes(CONSEIL).length, 0, 'rien d’écrit');
  ecrire(texte, 'Ce matin, la mer et le sable'); assert.equal(lignes(CONSEIL).length, 0); ecrire(texte, 'Ce matin, elle a pris son bain'); assert.equal(lignes(CONSEIL).length, 1); assert.equal(lignes(CONSEIL, page).length, 1, 'sur cette ligne seulement');
  assert.ok(avant(page.querySelector('.clinic-life-media'), lignes(CONSEIL)[0]) && avant(lignes(CONSEIL)[0], bouton(/photo/i, page)), 'sous l’image, avant le bouton de la photo'); assert.equal(bouton(/photo/i, page).disabled, false);
  ecrire(texte, 'Ce matin, elle a joué'); assert.equal(lignes(CONSEIL).length, 0); ecrire(texte, 'الصباح دوش'); assert.equal(lignes(CONSEIL).length, 1); texte.onchange(); const pages = () => tables.get('life_book'); await voir(() => pages()?.size === 1, 'le texte est gardé'); const [gardee] = pages().values(); pages().clear(); pages().set(gardee.slot, gardee); // la fausse mémoire range par « id » ; le vrai téléphone, par ligne
  await ouvrirCahier(); assert.equal(lignes(CONSEIL).length, 1, 'le texte gardé, rouvert'); ctx.parent = false; cadenas(false); ctx.onParentChange(); await attendre(30); assert.ok(!vue.textContent.includes(CONSEIL), 'cadenas fermé : il n’est pas dans la page'); quitter.forEach((f) => f());
});

await essai('A', 'la règle des mots est celle de « Ma journée », sans un mot changé ; la phrase est celle de la table, dans les quatre écritures', async () => {
  const { sansVraiePhoto, parleDeToilette } = await M('modules/sans-vraie-photo.js');
  for (const m of [...OUI, ...NON, 'نمشي للطواليط', 'تفاحة', 'nbeddel l7wayej', '🛁', '', null]) assert.equal(parleDeToilette(m), sansVraiePhoto('step:essai', m), String(m)); assert.equal(parleDeToilette('Pomme', 'طواليط'), true); assert.equal(parleDeToilette(), false);
  const { texteEcran } = E; await langue('ar'); assert.equal(texteEcran(CONSEIL), 'نصيحة: صوروا بدون الطفل، أو والطفل يرتدي ملابسه.'); await langue('dr'); assert.equal(texteEcran(CONSEIL), 'نصيحة: صورو بلا الطفل، ولا خليوه لابس حوايجو.'); await langue('dr', 'latin'); assert.doesNotMatch(texteEcran(CONSEIL), /[\u0600-\u06FF]|photo/);
});

// ==================== B. K.2, « On soigne la poupée » (n° 704) ====================
const NEUVE = { fr: 'On soigne la poupée', dr: 'نداويو المونيكة', ar: 'نعالج الدمية' }; const ANCIENNE = { fr: 'On joue : Le docteur', dr: 'نلعبو: طبيب', ar: 'نلعب: طبيب' };
const SON_ACCEPTE = Object.values(JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'sons-valides.json'), 'utf8'))).some(([texte]) => texte === NEUVE.dr);
// Ouvre K.2 jusqu'à tomber sur ce jeu-là (il est tiré au sort), et rend ce qui est écrit et ce qui est dit.
const jouerA = async (nom) => {
  const { PLAYS } = await M('modules/contenu-niveaux.js'); const etapes = PLAYS[nom].map(([, t]) => t); await attendre(40); journal.length = 0; await ouvrir('K.2');
  for (let i = 0; i < 60; i += 1) {
    const vus = vue.querySelectorAll('.exercise-body .label').map((n) => n.textContent); if (etapes.every((t) => vus.includes(t))) break;
    await voir(() => journal.length > 0, 'l’exemple d’avant a fini de parler'); await attendre(40); journal.length = 0; await toucher(bouton(/Autre exemple|مثال|mital/i));
  }
  const consigne = vue.querySelector('.exercise-body .ask'); await voir(() => journal.length > 0, 'la consigne est dite'); await attendre(40); const ouverture = journal.map((x) => x.texte).join(' '); const voix = [...new Set(journal.map((x) => x.voix))]; journal.length = 0;
  await toucher(consigne.querySelector('button')); await voir(() => journal.length > 0, '🔊 répond'); await attendre(40);
  return { ecrit: E.texteEcran(consigne.childNodes[0].textContent), ouverture, bouton: journal.map((x) => x.texte).join(' '), voix };
};
await essai('B', 'en français, « Le docteur » écrit et dit « On soigne la poupée » ; les deux autres jeux gardent leur phrase', async () => {
  const d = await jouerA('Le docteur'); assert.deepEqual([d.ecrit, d.ouverture, d.bouton], [NEUVE.fr, NEUVE.fr, NEUVE.fr]);
  for (const nom of ['La cuisine', 'L’école']) { const x = await jouerA(nom); assert.deepEqual([x.ecrit, x.ouverture], [`On joue : ${nom}`, `On joue : ${nom}`]); }
});
await essai('B', 'en darija et en arabe, la phrase neuve est écrite ; l’enfant entend celle d’aujourd’hui tant que le son n’est pas accepté, jamais la voix du téléphone en darija', async () => {
  for (const [l, ecriture] of [['dr', 'arabe'], ['dr', 'latin'], ['ar', 'arabe']]) {
    await langue(l, ecriture); const d = await jouerA('Le docteur'); const dit = (SON_ACCEPTE ? NEUVE : ANCIENNE)[l];
    if (ecriture === 'latin') { assert.doesNotMatch(d.ecrit, /[\u0600-\u06FF]|poupée|docteur|On /, d.ecrit); assert.match(d.ecrit, /ndawiw/i); } else assert.equal(d.ecrit, NEUVE[l]);
    for (const x of [d.ouverture, d.bouton]) assert.equal(x, dit, `${l} ${ecriture}`); if (l === 'dr') assert.deepEqual(d.voix, ['dr'], 'la voix enregistrée, pas le téléphone');
    const c = await jouerA('La cuisine'); assert.equal(c.ouverture, { dr: 'نلعبو: المطبخ', ar: 'نلعب: المطبخ' }[l], 'les autres jeux, comme avant');
  }
});
await essai('B', 'la liste qui attend son son nomme cette phrase tant que son son n’est pas accepté : le jour où il arrive, une seule ligne change ; la note garde le nom « Le docteur »', async () => {
  const { PHRASES_SANS_SON } = await M('modules/contenu-niveaux.js'); assert.deepEqual([...PHRASES_SANS_SON], SON_ACCEPTE ? [] : [NEUVE.fr], 'PHRASES_SANS_SON (modules/contenu-niveaux.js) : enlever la phrase quand son son est dans tools/sons-valides.json, jamais avant');
  await garder([note('K.2', 'plus', { item: 'Le docteur' })]); await jouerA('Le docteur'); await toucher(vue.querySelector('.exercise-body .rate-plus')); await voir(async () => (await essaisDe('K.2')).length === 2, 'la note est écrite'); assert.deepEqual((await essaisDe('K.2')).map((t) => t.item), ['Le docteur', 'Le docteur']);
});

// ==================== C. F.3, « 20 échanges » ====================
const son = (o = {}) => note('F.3', 'plus', { item: 'c-x', meta: { vocalized: true, micro: true, auto: true, score: 1 }, ...o }); const silence = (o = {}) => note('F.3', 'log', { item: 'c-x', meta: { vocalized: false, micro: true, auto: true }, ...o });
const VINGT = () => Array.from({ length: 20 }, (_, i) => (i % 2 ? son() : silence())); const PHRASE_F3 = 'Meilleure suite : 5/10 échanges avec un son (but 5/10)';
const progres = async () => { const { dashboardScreen } = await M('modules/dashboard.js'); nav.leave(); cadenas(true); vue.replaceChildren(dashboardScreen(nav)); await voir(() => vue.querySelector('.dash-row'), 'Progrès s’ouvre'); await attendre(50); };
const ligneDe = (id) => vue.querySelectorAll('.dash-row').find((r) => r.querySelector('strong')?.textContent === id);
const feuilles = []; const poserPage = document.body.append; document.body.append = function suivre(...n) { n.forEach((x) => { if (x?.classList?.contains('print-area')) feuilles.push(x); }); return poserPage.apply(this, n); }; globalThis.print = () => { dispatchEvent(new Event('afterprint')); };
const cases = (f, id) => f.querySelectorAll('tr').find((r) => r.querySelector('td')?.textContent === id)?.querySelectorAll('td').map((c) => c.textContent);
// La vraie fiche de cette famille, rangée dans le vrai cabinet, ouverte onglet par onglet.
const cabinet = async (fiches) => {
  const { cabinetScreen } = await M('modules/cabinet.js'); const { ouvrirEspace } = await M('modules/cabinet-espaces.js'); nav.leave(); await db.putFollowup({ code: fiches[0].code, label: 'Lune', createdDay: fiches[0].day, updatedAt: Date.now(), snapshots: fiches }); ouvrirEspace('psy');
  const cab = cabinetScreen({ parent: true, onClose() {} }); vue.replaceChildren(cab); await voir(() => cab.querySelector('.cab-patient'), 'le dossier est là'); await toucher(cab.querySelector('.cab-patient')); await voir(() => cab.querySelector('[role="tab"]'), 'le dossier s’ouvre');
  const pages = []; for (let i = 0; i < cab.querySelectorAll('[role="tab"]').length; i += 1) { await toucher(cab.querySelectorAll('[role="tab"]')[i]); pages.push(cab.textContent); }
  const onglet = async (quoi) => { for (let i = 0; i < cab.querySelectorAll('[role="tab"]').length && !quoi(); i += 1) await toucher(cab.querySelectorAll('[role="tab"]')[i]); assert.ok(quoi(), String(quoi)); return quoi(); };
  return { cab, pages, onglet, but: (id) => cab.querySelectorAll('.cab-goal-row').find((r) => r.querySelector('strong').textContent === id) };
};
await essai('C', 'Progrès et le bilan imprimé : F.3 se lit en échanges, le vrai nombre, silences compris ; les autres jeux gardent leurs essais ; « Essais notés » ne compte toujours ni son ni silence', async () => {
  await garder([...VINGT(), note('B.1', 'plus', { item: 'a' }), note('B.1', 'minus', { item: 'b' })]); await progres(); const f3 = ligneDe('F.3').textContent;
  assert.ok(f3.includes(`${PHRASE_F3} · 20 échanges`), f3); assert.doesNotMatch(f3, /essai/); assert.match(ligneDe('B.1').textContent, /2 essai/);
  const bloc = vue.querySelectorAll('[data-goal]').find((b) => b.dataset.goal === 'F.3' && b.classList.contains('stack')); assert.equal(bloc.textContent, `Objectif F.3${PHRASE_F3} · 20 échanges`);
  const notes = vue.querySelectorAll('.pg-kpi').find((k) => k.textContent.startsWith('Essais notés')); assert.equal(notes.querySelector('strong').textContent, '2', 'les deux essais de B.1');
  feuilles.length = 0; await toucher(bouton(/Imprimer le bilan PEI/)); await voir(() => feuilles.length === 1, 'la feuille'); assert.equal(cases(feuilles[0], 'F.3')[3], `${PHRASE_F3} (20 échanges)`); assert.match(cases(feuilles[0], 'B.1')[3], /2 essais, niv/);
  await vider(); await garder([son()]); await progres(); assert.match(ligneDe('F.3').textContent, /· 1 échange(?!s)/);
});
await essai('C', 'chez le professionnel, une famille qui ne joue qu’à F.3 : « 20 échanges », jamais « 0 essai » ; sa feuille imprimée aussi', async () => {
  const { buildFollowupCard } = await M('modules/followup.js'); await garder(VINGT()); const fiche = await buildFollowupCard(); assert.equal(fiche.totals.scored, 0, 'rien n’entre dans les essais notés');
  const hier = { ...fiche, day: jourDe(Date.now() - JOUR) }; const { cab, pages, onglet } = await cabinet([hier, fiche]); const tout = pages.join('\n'); assert.match(tout, /20 échanges/); assert.doesNotMatch(tout, /(?<!\d)0 essai/, tout);
  feuilles.length = 0; await toucher(await onglet(() => bouton(/Fiche de suivi/, cab))); await voir(() => feuilles.length === 1, 'la feuille du professionnel'); assert.equal(cases(feuilles[0], 'F.3').at(-1), '20 échanges');
  assert.match(tout, /Entre le .* : 20 échanges sur la dernière fiche\./);
  // La famille, au moment d'envoyer cette fiche.
  const { followupShareBox } = await M('modules/followup.js'); vue.replaceChildren(followupShareBox()); await attendre(30); await toucher(vue.querySelectorAll('.fiche-pour-btn')[2]); await toucher(bouton(/^Préparer|Préparer la fiche/)); await voir(() => /Fiche prête/.test(vue.textContent), 'la fiche est prête'); assert.match(vue.textContent, /Fiche prête : \d+ objectif\(s\), 20 échanges, tranche/);
  // Une famille qui joue aussi à autre chose : ses essais, comme avant.
  await vider(); await garder([...VINGT(), note('B.1', 'plus', { item: 'a' })]); const deux = await cabinet([await buildFollowupCard()]); assert.match(deux.pages.join('\n'), /1 essai/); feuilles.length = 0; await toucher(await deux.onglet(() => bouton(/Fiche de suivi/, deux.cab))); await voir(() => feuilles.length === 1, 'sa feuille'); assert.equal(cases(feuilles[0], 'B.1').at(-1), '1');
});
await essai('C', 'X.3, trop peu de passages notés : ni « % » ni barre chez le professionnel, à l’écran et sur sa feuille ; une fiche d’avant se lit comme avant', async () => {
  const { buildFollowupCard } = await M('modules/followup.js'); const { normalizeFollowup, sectionAverages } = await M('modules/followup-schema.js'); await garder([note('B.1', 'plus', { item: 'a' })]); const base = await buildFollowupCard();
  for (const sansTaux of [true, false]) {
    const fiche = normalizeFollowup(JSON.parse(JSON.stringify({ ...base, goals: [...base.goals, { id: 'X.3', status: 'progress', pct: 75, count: 7, ...(sansTaux ? { sansTaux } : {}) }] }))); assert.equal(sectionAverages(fiche).get('X')?.scored || 0, sansTaux ? 0 : 1);
    const { cab, onglet, but } = await cabinet([fiche]); await onglet(() => but('X.3')); const ligne = but('X.3'); const mot = ligne.querySelector('.chip').textContent; assert.equal(mot, sansTaux ? 'En cours' : '75 %'); assert.equal(Boolean(ligne.querySelector('.progress-bar')), !sansTaux);
    feuilles.length = 0; await toucher(await onglet(() => bouton(/Fiche de suivi/, cab))); await voir(() => feuilles.length === 1, 'la feuille'); assert.equal(cases(feuilles[0], 'X.3')[2], sansTaux ? '—' : '75 %');
  }
});
await essai('C', 'la liste des jeux et l’écran du jeu, cadenas ouvert : aucun « 0 essai » pour F.3 ; « échanges » se lit en arabe et en darija', async () => {
  await garder(VINGT()); await ouvrir('F.3'); assert.doesNotMatch(vue.textContent, /(?<!\d)0 essai|aucun essai/i);
  // La séance du jour, puis la liste des demandes, où est F.3.
  nav.leave(); nav.openSession(); await voir(() => vue.querySelectorAll('.kid-tile').length > 5, 'la séance du jour'); assert.doesNotMatch(vue.textContent, /(?<!\d)0 essai/); await toucher(vue.querySelectorAll('.kid-tile').find((b) => b.textContent.includes('🗣️'))); await voir(() => vue.querySelectorAll('.kid-goal').some((b) => b.textContent.startsWith('F.3')), 'la liste'); assert.doesNotMatch(vue.textContent, /(?<!\d)0 essai/); nav.leave();
  await langue('ar'); assert.equal(E.texteEcran(`${PHRASE_F3} · 20 échanges`), 'أفضل سلسلة: 5/10 فيها صوت (الهدف 5/10) · عدد التبادلات: 20', 'les mots restent dans l’ordre');
  for (const [l, ecriture] of [['ar', 'arabe'], ['dr', 'arabe'], ['dr', 'latin']]) { await langue(l, ecriture); for (const t of [`${PHRASE_F3} · 20 échanges`, `${PHRASE_F3} (20 échanges)`, '20 échanges', '1 échange', ...[20, 1].flatMap((n) => [`Entre le 01/01 et le 02/01 : ${n} échange${n > 1 ? 's' : ''} sur la dernière fiche. Les jours sans essai restent vides, jamais inventés.`, `✅ Fiche prête : 3 objectif(s), ${n} échange${n > 1 ? 's' : ''}, tranche d’âge non renseignée.`])]) { const lu = E.texteEcran(t); assert.match(lu, /20|1/); assert.doesNotMatch(lu, ecriture === 'latin' ? /[\u0600-\u06FF]|échange|suite/ : /[A-Za-zÀ-ÿ]/, `${l} ${ecriture} : ${lu}`); } }
});

// ==================== D. Les anciennes notes (n° 707) ====================
const AVANT = 'Avant la mise à jour, l’enfant pouvait toucher ces boutons.'; const DIX = ['X.1', 'X.3', 'X.4', 'P.1', 'P.2', 'L.2', 'Y.2', 'A.1', 'A.4', 'E.3'];
// Une note d'adulte telle que la version d'avant l'écrivait, pour chaque objectif.
const ANCIENNES = () => [note('X.1', 'prompt', { item: 'rappel' }), note('X.3', 'log', { item: 'accident', meta: { kind: 'accident' } }), note('X.4', 'plus', { item: 'seule' }), note('P.1', 'plus', { item: 'B.1' }), note('P.2', 'plus', { item: 'B.1' }), note('L.2', 'plus', { item: '2026-W52' }),
  note('Y.2', 'minus', { item: 'passe-2m', meta: { pass: 1 } }), note('A.1', 'minus', { meta: { minutes: 3, ruptures: 1, valid: false } }), note('A.4', 'log', { meta: { minutes: 2, valid: false, faite: true } }), note('E.3', 'plus', { item: 't:tomate' })];
// Les mêmes notes, écrites par cette version, cadenas ouvert.
const neuves = async () => { cadenas(true); for (const t of ANCIENNES()) await aba.recordTrial(t.goalId, t.result, { item: t.item, meta: Object.fromEntries(Object.entries(t.meta).filter(([k]) => !['engine', 'kind'].includes(k) || t.goalId === 'X.3')) }); };
// Ce que l'enfant ou l'application écrit, cadenas fermé, sans note d'adulte.
const sansAdulte = async () => { cadenas(false); await aba.recordTrial('X.1', 'plus', { item: 'spontanee', meta: { source: 'bouton' } }); await aba.recordTrial('A.1', 'log', { meta: { minutes: 10 } }); await aba.recordTrial('A.4', 'log', { meta: { minutes: 3 } }); await aba.recordTrial('X.1', 'plus', { item: 'Aller aux toilettes', meta: { source: 'planning' } }); cadenas(true); };
const quiLit = async () => { const r = []; for (const id of DIX) { await ouvrir(id); await attendre(20); const l = lignes(AVANT); assert.ok(l.length <= 1, `${id} : une seule ligne`); if (l.length) r.push(id); } return r; };

await essai('D', 'l’écran du jeu, cadenas ouvert : la phrase paraît pour les dix objectifs qui ont une ancienne note, pas pour un enfant qui n’a que des notes neuves, ni pour les autres jeux ; l’enfant ne la lit jamais', async () => {
  await neuves(); await sansAdulte(); assert.deepEqual(await quiLit(), [], 'seulement des notes neuves');
  await vider(); await garder([note('X.1', 'plus', { item: 'spontanee', meta: { source: 'bouton' } }), note('X.4', 'plus', { meta: { source: 'planning' } })]); assert.deepEqual(await quiLit(), [], 'ce que l’enfant demandait lui-même n’est pas une note d’adulte');
  await vider(); await garder([...ANCIENNES(), note('B.1', 'plus', { item: 'a' }), note('X.2', 'plus', { item: 'b' })]); await neuves(); assert.deepEqual(await quiLit(), DIX); for (const id of ['B.1', 'X.2', 'F.3']) { await ouvrir(id); await attendre(20); assert.equal(lignes(AVANT).length, 0, id); }
  await ouvrir('X.4'); await voir(() => lignes(AVANT).length === 1, 'la ligne'); const [p] = lignes(AVANT); assert.ok(p.classList.contains('note') && p.classList.contains('rating-adult'), 'en gris, sous le cadenas'); cadenas(false); assert.equal(lignes(AVANT).length, 0, 'le cadenas se ferme : elle s’en va tout de suite'); cadenas(true); assert.equal(lignes(AVANT).length, 1);
  cadenas(false); await ouvrir('E.3'); await attendre(20); assert.equal(lignes(AVANT).length, 0);
});
await essai('D', 'Progrès : sur la ligne de l’objectif ; le professionnel : dans l’espace et sur la feuille ; seulement pour ces objectifs-là', async () => {
  const { buildFollowupCard } = await M('modules/followup.js'); const { parseFollowupText } = await M('modules/followup-schema.js'); await garder([note('X.4', 'plus', { item: 'seule' }), note('Y.2', 'plus', { item: 'passe-2m' }), note('B.1', 'plus', { item: 'a' })]); cadenas(true); await aba.recordTrial('L.2', 'plus', { item: '2026-W53' });
  await progres(); assert.deepEqual(vue.querySelectorAll('.dash-row').filter((r) => lignes(AVANT, r).length).map((r) => r.querySelector('strong').textContent).sort(), ['X.4', 'Y.2']);
  const fiche = await buildFollowupCard(); assert.deepEqual(fiche.goals.filter((g) => g.avant).map((g) => g.id).sort(), ['X.4', 'Y.2']); assert.deepEqual(parseFollowupText(JSON.stringify(fiche)), fiche, 'la fiche se relit telle quelle'); const c = await cabinet([fiche]);
  await c.onglet(() => c.but('X.4')); for (const [id, n] of [['X.4', 1], ['Y.2', 1], ['L.2', 0], ['B.1', 0]]) assert.equal(lignes(AVANT, c.but(id)).length, n, id);
  feuilles.length = 0; await toucher(await c.onglet(() => bouton(/Fiche de suivi/, c.cab))); await voir(() => feuilles.length === 1, 'la feuille'); assert.ok(cases(feuilles[0], 'X.4')[1].includes(AVANT)); assert.ok(!cases(feuilles[0], 'L.2')[1].includes(AVANT));
  // La version d'avant lit cette fiche : elle laisse le petit champ de côté. Une fiche d'avant se lit ici, sans la phrase.
  const ancienne = JSON.parse(JSON.stringify(fiche)); ancienne.goals.forEach((g) => { delete g.avant; }); assert.ok(parseFollowupText(JSON.stringify(ancienne)).goals.every((g) => g.avant === undefined)); assert.equal(fiche.v, 1); assert.ok(parseFollowupText(JSON.stringify({ ...fiche, goals: [{ ...fiche.goals[0], avant: 'texte libre' }] })).goals[0].avant === undefined, 'seulement oui');
});
await essai('D', 'essai 11 : une ancienne sauvegarde reprend toutes ses notes, telles quelles, même après des notes neuves ; la phrase paraît pour ces objectifs-là', async () => {
  const B = await M('backup.js'); const R = await M('modules/restauration.js'); const avant11 = [...ANCIENNES(), ...VINGT(), note('B.1', 'plus', { item: 'a' })];
  const fait = await B.buildBackupFile({ cards: [], settings: {}, trials: avant11, includeMedia: false }); const fichier = fait.file || fait; const lue = await B.readBackup(fichier); assert.equal(lue.trials.length, avant11.length);
  await neuves(); const n = (await db.getAllTrials()).length; const plan = await R.preparer(lue); await R.ecrire(plan); const tous = await db.getAllTrials(); assert.equal(tous.length, n + avant11.length, 'aucune note perdue, aucune en double');
  for (const t of avant11) { const r = tous.find((x) => x.id === t.id); assert.deepEqual([r.goalId, r.result, r.item, r.ts, r.day, r.meta], [t.goalId, t.result, t.item, t.ts, t.day, t.meta], `${t.goalId} : rien n’est réécrit`); }
  assert.deepEqual(await quiLit(), DIX);
});
await essai('D', 'la marque ne change rien d’autre : ni un objectif, ni un niveau, ni la synchro ; elle revient d’une sauvegarde ; les autres jeux ne la portent pas', async () => {
  await neuves(); await sansAdulte(); cadenas(true); await aba.recordTrial('B.1', 'plus', { item: 'a' }); const tous = await db.getAllTrials(); assert.ok(DIX.every((id) => tous.some((t) => t.goalId === id && t.meta.cadenas === true)), 'les dix la portent'); assert.ok(!('cadenas' in tous.find((t) => t.goalId === 'B.1').meta));
  const sans = tous.map((t) => { const { cadenas: _c, ...meta } = t.meta; return { ...t, meta }; }); const { evaluer1106 } = await M('modules/regles-1106.js');
  for (const g of GOALS) { const de = (liste) => liste.filter((t) => t.goalId === g.id); assert.deepEqual(evaluate(g, de(tous), tous), evaluate(g, de(sans), sans), g.id); assert.deepEqual(evaluer1106(g, de(tous), tous), evaluer1106(g, de(sans), sans), `${g.id}, la règle de la 11.06`); }
  const { fusionnerJournal, quand } = await M('modules/sync-fusion.js'); for (const t of tous) assert.equal(quand(t), quand(sans.find((x) => x.id === t.id))); for (const [ici, recu] of [[sans, tous], [tous, sans]]) { const r = fusionnerJournal('trials', ici, recu); assert.deepEqual([r.puts, r.removed, r.ajoutes, r.corriges], [[], [], 0, 0], 'deux téléphones, la même note : rien à changer'); }
  const niveauxDe = async (liste) => { await vider(); await garder(liste); images.resetChoiceTrialCache(); await niveaux.loadLevels(); return JSON.stringify(DIX.map((id) => niveaux.levelOf(id))); }; assert.equal(await niveauxDe(tous), await niveauxDe(sans));
  const B = await M('backup.js'); const f = await B.buildBackupFile({ cards: [], settings: {}, trials: tous, includeMedia: false }); assert.deepEqual((await B.readBackup(f.file || f)).trials.filter((t) => t.meta.cadenas === true).length, tous.filter((t) => t.meta.cadenas === true).length);
});

await attendre(20);
if (rejets.length) { rates.push('erreurs non attrapées'); console.log(rejets.slice(0, 3)); }
console.log(`${bons} essais bons, ${rates.length} ratés`);
process.exit(rates.length ? 1 : 0);
