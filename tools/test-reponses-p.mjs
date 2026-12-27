// test-reponses-p.mjs — 11.07, réponses d'Aziz (Parler, éditeur, accueil, lexique, langues affichées) : 9, 52 à 57, 59 à 63, 69, 74.
// La vraie application est ouverte dans Node (page-factice.mjs) : on touche les cartes, on lit l'écran, on écoute ce qui est dit.
// Usage : node tools/test-reponses-p.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dodo, entendu, garder, lire, magasins, micro, ouvrirLApplication, poser, remplaces } from './page-factice.mjs';

const ICI = fileURLToPath(import.meta.url);
const M = (f) => import(`../modules/${f}.js`);

// ---------- 57. Un enfant par processus : le réglage lu au démarrage, avec ou sans « ?etude=1 » dans l'adresse ----------
if (process.env.ETUDE_ESSAI) {
  const { enfant, adresse, etude } = JSON.parse(process.env.ETUDE_ESSAI);
  poser('location', { search: adresse, hash: '', pathname: '/', href: `http://localhost/${adresse}` });
  const rangement = { 'kalimati-active-child': enfant, 'kalimati-children': JSON.stringify([{ id: 'main' }, { id: 'c0002' }]) };
  poser('KalimatiStorage', { getItem: (k) => rangement[k] ?? null, setItem() {}, removeItem() {}, isTrial: () => false });
  if (etude !== undefined) garder('studyMode', etude);
  const { loadStudyMode, isStudyMode } = await M('study-mode'); const { activeChildId, MAIN_ID } = await M('child-profiles');
  await loadStudyMode();
  console.log(JSON.stringify({ etude: isStudyMode(), enfant: activeChildId() === MAIN_ID ? 'principal' : activeChildId() }));
  process.exit(0);
}

const essais = [];
const essai = (n, titre, faire) => essais.push({ n, titre, faire });
const app = await ouvrirLApplication({ lang: 'fr' });
const { state } = app;
const vue = document.getElementById('view');
const parId = (id) => state.cards.find((c) => c.id === id);
const textes = (sel, dans = vue) => dans.querySelectorAll(sel).map((n) => n.textContent.trim());
const langue = async (lang) => { garder('lang', lang); state.strip = []; await app.refreshAfterDataUpdate({ entier: true }); await dodo(60); assert.equal(state.lang, lang); };
const parler = async (cat = 'base') => { state.parent = false; state.place = null; state.cat = cat; app.openSpace('talk'); await dodo(40); };
const toucher = async (cat, id) => { state.cat = cat; app.renderView(); await dodo(20); const carte = vue.querySelector('.grid').querySelectorAll('button').find((b) => b.dataset.cardId === id); assert.ok(carte, `carte ${id} à l’écran`); carte.click(); await dodo(60); };
const jeVeuxDuPain = async () => { state.strip = []; await parler(); await toucher('base', 'c-base-je-veux'); await toucher('actions', 'c-actions-manger'); await toucher('manger', 'c-manger-pain'); };
const ecouter = async (geste, ms = 400) => { entendu.length = 0; await geste(); await dodo(ms); return entendu.map((e) => e.texte); };

// ---------- 9. Les visages d'émotion ----------
essai(9, '« En colère » = مقلق, « Calme » = هادي ; écrits et dits pareil ; dans la langue ailleurs', async () => {
  const visages = () => textes('.emotion-card').map((t) => t.replace(/^\P{L}+/u, ''));
  await langue('dr'); app.openSpace('emotions'); await dodo(80);
  assert.deepEqual(visages(), ['فرحان', 'حزين', 'مقلق', 'هادي']);
  for (const [i, mot] of ['فرحان', 'حزين', 'مقلق', 'هادي'].entries()) {
    assert.deepEqual(await ecouter(() => vue.querySelectorAll('.emotion-card')[i].click(), 80), [mot], 'dit comme écrit');
    assert.equal(entendu[0].par, 'son', `${mot} : un son enregistré, jamais la voix du téléphone`);
  }
  assert.equal(vue.textContent.split('مقلق').length - 1, 2, 'le grand rond aussi'); assert.doesNotMatch(vue.textContent, /مغضوب|معصب/);
  await langue('en'); app.openSpace('emotions'); await dodo(80);
  const cartes = vue.querySelectorAll('.emotion-card').map((c) => c.querySelector('b').textContent);
  assert.equal(cartes.length, 4); for (const mot of cartes) assert.doesNotMatch(mot, /Content|Triste|colère|Calme$/, `« ${mot} » : dans la langue`);
  assert.deepEqual(await ecouter(() => vue.querySelectorAll('.emotion-card')[2].click(), 80), [cartes[2]]);
});

// ---------- 52. La phrase de l'enfant ----------
essai(52, '« Je veux manger du pain » dans la bande, une seule fois à l’écran, dans le journal, la feuille et la voix', async () => {
  await langue('fr'); (magasins.utterance_logs || magasins.utteranceLogs)?.clear();
  await jeVeuxDuPain();
  assert.equal(textes('.label', document.getElementById('strip-cards')).join(' '), 'Je veux manger du pain');
  // 11.15 : la phrase n'est écrite nulle part ailleurs, ni sous le titre, ni dans la barre des temps (le bouton dit « Dire la phrase »).
  const ailleurs = () => `${vue.textContent} ${document.getElementById('morph-slot').textContent}`;
  assert.equal(state.talkMode, 'coach'); assert.doesNotMatch(ailleurs(), /manger du pain/); assert.match(ailleurs(), /🔊 Dire la phrase/);
  document.getElementById('btn-play').click(); await dodo(500);
  const journal = await M('utterance-log'); await journal.flushUtteranceLogs();
  const { getAllUtteranceLogs } = await import('../db.js'); const lignes = await getAllUtteranceLogs();
  assert.ok(lignes.some((l) => l.mode === 'phrase' && l.wordIds.length === 3), 'la phrase est au journal');
  const { buildUtteranceCsv, utteranceExportRows } = await M('utterance-stats');
  const { content } = buildUtteranceCsv(lignes, { period: 'all', cards: state.cards });
  assert.match(content, /Je veux manger du pain/); assert.match(content, /بغيت ناكل الخبز/);
  // Une ligne écrite avant la 11.07 : rien n'est recalculé dans la base, et elle se lit toujours.
  const ancienne = { ...lignes.find((l) => l.mode === 'phrase') }; delete ancienne.temps; const avant = JSON.stringify(ancienne);
  assert.equal(utteranceExportRows([ancienne], { period: 'all', cards: state.cards }).length, 1); assert.equal(JSON.stringify(ancienne), avant);
  await langue('dr'); await jeVeuxDuPain();
  assert.equal(textes('.label', document.getElementById('strip-cards')).join(' '), 'بغيت ناكل الخبز'); assert.doesNotMatch(ailleurs(), /ناكل الخبز/);
  const dit = await ecouter(() => document.getElementById('btn-play').click(), 700);
  assert.equal(dit.join(' '), 'بغيت ناكل الخبز', 'la voix dit la phrase écrite'); assert.ok(entendu.every((e) => e.par === 'son'));
});

// ---------- 53. Façon de parler « Simple » ----------
essai(53, '« Simple » : ni mots qui brillent, ni suggestions ; les autres façons ne changent pas', async () => {
  await langue('fr');
  const regarder = async (mode) => { state.talkMode = mode; state.strip = []; await parler(); await toucher('base', 'c-base-je-veux'); app.renderSuggestions(); const rang = document.getElementById('suggest-row'); return { brillent: vue.querySelectorAll('.grid .hint-glow').length, proposes: rang.hidden ? 0 : rang.querySelectorAll('button').length }; };
  assert.deepEqual(await regarder('simple'), { brillent: 0, proposes: 0 });
  for (const mode of ['aide', 'coach']) assert.ok((await regarder(mode)).proposes >= 1, `${mode} propose toujours des mots`);
  state.talkMode = 'aide';
});

// ---------- 54. La voix du parent en arabe, anglais, espagnol ----------
essai(54, 'voix du parent en arabe : enregistrer, écouter, remplacer, effacer, sauvegarder, restaurer, synchroniser, chiffrer', async () => {
  await langue('ar'); state.parent = true; state.cat = 'manger'; app.openSpace('talk'); await dodo(40);
  const fenetre = document.getElementById('editor');
  const ouvrir = async () => { await app.editCard(parId('c-manger-pain')); await dodo(60); return fenetre.querySelector('.ed-voice[data-lang="ar"]'); };
  const act = (rang, nom) => rang.querySelector(`[data-act="${nom}"]`);
  const enregistrer = async () => { document.getElementById('ed-save').click(); await dodo(300); assert.equal(Boolean(fenetre.open), false, document.getElementById('ed-error')?.textContent); };
  const dicter = async (rang, taille) => { micro.taille = taille; act(rang, 'rec').click(); if (/Remplacer la voix/.test(act(rang, 'rec').textContent)) { await dodo(700); act(rang, 'rec').click(); } await dodo(900); act(rang, 'rec').click(); await dodo(60); };
  let rang = await ouvrir(); assert.ok(rang, 'une ligne « voix » en arabe dans l’éditeur');
  await dicter(rang, 4000); assert.equal(Boolean(act(rang, 'play').disabled), false, 'elle s’écoute avant d’enregistrer'); await enregistrer();
  const taille = () => parId('c-manger-pain').audios?.ar?.size;
  assert.equal(taille(), 4000);
  state.parent = false; assert.deepEqual((await ecouter(async () => { app.openSpace('talk'); await toucher('manger', 'c-manger-pain'); }, 100)).length, 1); assert.equal(entendu[0].par, 'parent', 'la carte dit la voix du parent');
  state.parent = true; rang = await ouvrir(); await dicter(rang, 5000); await enregistrer(); assert.equal(taille(), 5000, 'remplacée');
  // Sauvegarde puis restauration sur un téléphone neuf.
  const { buildBackupFile, readBackup, mergeBackupCards } = await import('../backup.js'); const db = await import('../db.js'); const { defaultCards } = await import('../data.js');
  const cartes = await db.getAllCards();
  const fichier = await buildBackupFile({ cards: cartes, includeMedia: true }); const lu = await readBackup(fichier);
  assert.equal(mergeBackupCards(defaultCards(), lu.cards, { neuf: true }).find((c) => c.id === 'c-manger-pain').audios.ar.size, 5000, 'la voix revient de la sauvegarde');
  // Synchronisation : l'autre téléphone n'a pas cette voix.
  const { buildLocalSyncPayload } = await M('cloud-sync'); const { fusionnerCartes } = await M('sync-fusion');
  const paquet = await buildLocalSyncPayload({ includeMedia: true }); const envoyee = (paquet.payload || paquet).cards.find((c) => c.id === 'c-manger-pain');
  const { cartes: ailleurs } = await fusionnerCartes(cartes.map((c) => ({ ...c, audios: {}, updatedAt: null })), [envoyee]);
  assert.equal(ailleurs.find((c) => c.id === 'c-manger-pain').audios.ar.size, 5000, 'la voix passe sur l’autre téléphone');
  // Chiffrée au repos comme les autres.
  const coffre = await M('idb-crypto'); const cle = coffre.randomFamilyKey(); const chiffree = await coffre.encryptRecord('cards', parId('c-manger-pain'), cle);
  assert.ok(coffre.isEnvelope(chiffree.audios.ar)); assert.equal((await coffre.decryptRecord('cards', chiffree, cle)).audios.ar.size, 5000);
  rang = await ouvrir(); act(rang, 'clear').click(); await dodo(700); act(rang, 'clear').click(); await dodo(30); await enregistrer(); assert.equal(taille(), undefined, 'effacée');
  state.parent = false;
  const { languesDeVoix } = await import('../editor.js');
  assert.deepEqual(languesDeVoix({ lang: 'fr' }), ['fr', 'dr']);
  for (const code of ['ar', 'en', 'es']) { assert.deepEqual(languesDeVoix({ lang: code }), ['fr', 'dr', code]); assert.deepEqual(languesDeVoix({ lang: 'dr', autre: code }), ['fr', 'dr', code]); assert.ok(languesDeVoix({ lang: 'fr', card: { audios: { [code]: new Blob(['x']) } } }).includes(code), 'une voix déjà là reste visible'); }
});

// ---------- 55. Deux langues sur la même carte ----------
essai(55, 'en darija, du français sous l’arabe seulement si le parent a choisi ces deux langues', async () => {
  const { syncArabicScreen } = await M('ecran-arabe');
  const sous = async (binome) => { await langue('dr'); state.twin = binome; await parler('manger'); await syncArabicScreen('fr'); await syncArabicScreen('dr'); return textes('.grid .twin-label'); };
  assert.deepEqual((await sous(null)).filter((t) => /[A-Za-z]/.test(t)), []);
  assert.deepEqual((await sous({ a: 'fr', b: 'en' })).filter((t) => /[A-Za-z]/.test(t)), [], 'deux autres langues choisies : pas de français en darija');
  const deux = await sous({ a: 'dr', b: 'fr' }); assert.ok(deux.includes('Pain') && deux.length > 5, 'les deux langues choisies : le français reste écrit');
  assert.ok(textes('.grid .label').every((t) => !/[A-Za-z]/.test(t)), 'le mot parlé reste en arabe');
  state.twin = null; await langue('fr'); await syncArabicScreen('fr');
});

// ---------- 56. « Mon parcours de voix » ----------
essai(56, 'la tuile est cachée à l’enfant, visible pour le parent', async () => {
  await langue('fr');
  for (const parent of [false, true]) { state.parent = parent; app.openSpace('session'); await dodo(60); assert.ok(vue.querySelectorAll('.kid-tile').length >= 6); assert.equal(vue.querySelectorAll('.voice-path').length, parent ? 1 : 0); }
  state.parent = false;
});

// ---------- 57. Mode étude ----------
essai(57, 'le mode étude vaut pour l’enfant ouvert seulement, même si l’adresse garde « ?etude=1 »', async () => {
  const lancer = (cas) => { const r = spawnSync(process.execPath, [ICI], { env: { ...process.env, ETUDE_ESSAI: JSON.stringify(cas) }, encoding: 'utf8', timeout: 20000 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout.trim().split('\n').at(-1)); };
  assert.deepEqual(lancer({ enfant: null, adresse: '?etude=1' }), { etude: true, enfant: 'principal' }, 'première installation d’une famille test');
  assert.deepEqual(lancer({ enfant: 'c0002', adresse: '?etude=1' }), { etude: false, enfant: 'c0002' }, 'l’autre enfant garde son propre réglage');
  assert.deepEqual(lancer({ enfant: 'c0002', adresse: '', etude: true }), { etude: true, enfant: 'c0002' });
  assert.deepEqual(lancer({ enfant: null, adresse: '?etude=1', etude: false }), { etude: false, enfant: 'principal' }, 'un choix déjà fait gagne sur l’adresse');
  const { studyModeBox } = await M('study-mode'); if (studyModeBox) assert.match(studyModeBox().textContent, /l’enfant ouvert seulement/);
  for (const f of ['modules/study-mode.js', 'modules/network-policy.js']) assert.doesNotMatch(lire(f), /(tout|chaque) le? ?téléphone/i);
});

// ---------- 59. « Annulé » ----------
essai(59, '« Annulé » sans signe ni croix, dans les 11 langues et en amazigh', async () => {
  const { tx } = await M('section-i18n'); const { clinicT } = await M('clinic-i18n'); const { LANGS } = await M('languages');
  assert.ok(LANGS.length >= 11);
  for (const { code } of LANGS) for (const dire of [tx, clinicT]) { const mot = dire('annulled', code); assert.match(mot, /^[\p{L}\p{M} ’'-]+$/u, `${code} : « ${mot} »`); assert.doesNotMatch(mot, /[❌✕✖✗×]/u); }
});

// ---------- 60. « Oups » sur téléphone ----------
// La valeur de « display » que les feuilles de style donnent à cet élément, à cette taille d'écran.
const { feuilles } = { feuilles: ['style.css', ...readdirSync(new URL('../css/', import.meta.url)).filter((f) => f.endsWith('.css')).map((f) => `css/${f}`)] };
function affichage(el, largeur, hauteur) {
  let gagne = { poids: -1, valeur: 'block' };
  const vaut = (media) => [...media.matchAll(/\((max|min)-(width|height):\s*(\d+)px\)/g)].every(([, sens, cote, n]) => (sens === 'max' ? (cote === 'width' ? largeur : hauteur) <= Number(n) : (cote === 'width' ? largeur : hauteur) >= Number(n))) && !/print|prefers-|forced|orientation|hover/.test(media);
  const lireRegles = (css, actif) => {
    for (let i = 0; i < css.length;) {
      const debut = css.indexOf('{', i); if (debut < 0) return;
      let fin = debut + 1; for (let n = 1; n && fin < css.length; fin += 1) n += css[fin] === '{' ? 1 : css[fin] === '}' ? -1 : 0;
      const tete = css.slice(i, debut).trim().replace(/^.*;\s*/s, ''); const corps = css.slice(debut + 1, fin - 1); i = fin;
      if (tete.startsWith('@')) { if (/^@(media|supports)/.test(tete)) lireRegles(corps, actif && (!tete.startsWith('@media') || vaut(tete))); continue; }
      const regleAffichage = /(?:^|;)\s*display:\s*([\w-]+)(\s*!important)?/.exec(corps);
      if (!actif || !regleAffichage || !/oups-ligne|talk-rail|rail-help|rail-chip/.test(tete)) continue;
      for (const sel of tete.replace(/:is\(([^()]*)\)/g, (_, l) => (l.includes('oups') && el.className.includes('oups') ? '.oups-ligne' : l.split(',')[0])).split(',')) {
        if (/::|data-theme/.test(sel)) continue;
        const poids = (sel.match(/[.[]|:not/g) || []).length + (regleAffichage[2] ? 100 : 0);
        if (el.matches(sel.replace(/^body:not\(\.paused\) /, '')) && poids >= gagne.poids) gagne = { poids, valeur: regleAffichage[1] };
      }
    }
  };
  for (const f of feuilles) lireRegles(lire(f).replace(/\/\*[\s\S]*?\*\//g, ''), true);
  return gagne.valeur;
}
essai(60, 'téléphone : « Oups, je me suis trompé » seul sous la grille, sans déplacer une carte', async () => {
  await langue('fr'); await parler('manger');
  const montre = (l, h) => ['.oups-ligne', '.talk-rail'].map((s) => { const el = vue.querySelector(s); return Boolean(el) && affichage(el, l, h) !== 'none'; });
  for (const [l, h] of [[375, 553], [390, 664], [390, 844], [430, 932]]) assert.deepEqual(montre(l, h), [true, false], `${l} × ${h}`);
  assert.deepEqual(montre(820, 1180), [false, true], 'tablette : la barre complète, comme avant');
  assert.deepEqual(montre(874, 402), [true, false], '11.15, téléphone tenu de côté : comme debout');
  const ligne = vue.querySelector('.oups-ligne'); assert.equal(ligne.querySelectorAll('button').length, 1);
  assert.equal(ligne.parentElement, vue.querySelector('.grid').parentElement, 'sous la grille, hors de la grille');
  await toucher('base', 'c-base-je-veux'); const avant = state.strip.length;
  assert.deepEqual(await ecouter(() => vue.querySelector('.oups-ligne').querySelector('button').click(), 60), ['Oups, je me suis trompé ! 🙈'.replace(/ 🙈$/, '')].map(() => entendu[0]?.texte)); assert.match(entendu[0].texte, /^Oups, je me suis trompé/); assert.equal(state.strip.length, avant, 'la phrase reste');
  state.parent = true; app.renderView(); assert.equal(vue.querySelector('.oups-ligne'), null, 'mode parent : rien'); state.parent = false;
});

// ---------- 61, 62. Le lexique et les cartes déjà installées ----------
const { LEXIQUE } = await M('lexique-data'); const { planLexiqueApplication, sanitizeLexiconMetadata, mergeLexicalCard } = await M('lexique-core'); const { toutesLesPlaces } = await M('lexique-view');
const { defaultCards } = await import('../data.js');
const corriger = (mots) => LEXIQUE.words.map((w) => (mots[w.wordId] ? { ...w, ...mots[w.wordId] } : w));
const appliquer = (cartes, words, revision, plus = {}) => { const placees = toutesLesPlaces(cartes, 4); const plan = planLexiqueApplication({ words, cards: placees, cols: 4, revision, ...plus }); const neuves = new Map(plan.changed.map((c) => [c.id, c])); return { plan, cartes: [...placees.map((c) => neuves.get(c.id) || c), ...plan.additions] }; };
// Un téléphone servi par la 11.06 : le lexique appliqué deux fois. Il datait ses cartes en texte, et marquait « Triste » comme une carte de la famille.
const telephone1106 = () => appliquer(toutesLesPlaces(defaultCards(), 4), LEXIQUE.words, 'r1').cartes.map((c) => { const lexicon = { ...c.lexicon }; delete lexicon.applied; return { ...c, wordId: c.wordId || c.id, updatedAt: '2026-12-20T10:00:00.000Z', lexicon: { ...lexicon, customized: c.id === 'c-emotions-triste' } }; });
const MOT = LEXIQUE.words.find((w) => !w.legacyId && w.categorie === 'manger'); // un mot ajouté par le lexique, avec l'image de sa catégorie
const R2 = { [MOT.wordId]: { emoji: '🫖' }, 'w-base-oui': { fr: 'Oui !', emoji: '🆗' }, 'w-emotions-triste': { drLat: 'Hazin', emoji: '🥲' } };
const R3 = { ...R2, 'w-base-oui': { fr: 'Oui', drLat: 'Ayeh', emoji: '✅' } };
const vu = (cartes, id) => { const c = cartes.find((x) => x.id === id); return [c.fr, c.dr, c.emoji]; };

essai(61, 'une carte installée prend la nouvelle image du lexique, sauf si la famille a changé l’image ou mis une photo', async () => {
  const avant = telephone1106(); const { cartes } = appliquer(avant, corriger(R2), 'r2');
  assert.equal(vu(cartes, MOT.wordId)[2], '🫖', 'mot ajouté'); assert.equal(vu(cartes, 'c-base-oui')[2], '🆗', 'carte de départ'); assert.equal(vu(cartes, 'c-emotions-triste')[2], '🥲', 'carte marquée à tort par la 11.06');
  assert.deepEqual(cartes.map((c) => [c.id, c.positions, c.gridRow, c.gridCol]), avant.map((c) => [c.id, c.positions, c.gridRow, c.gridCol]), 'aucune carte ne change de place');
  const photo = new Blob(['p'], { type: 'image/png' });
  for (const id of [MOT.wordId, 'c-base-oui']) {
    const changer = (plus) => avant.map((c) => (c.id === id ? { ...c, ...plus, lexicon: { ...c.lexicon, ...(plus.emoji ? { customized: true } : {}) }, updatedAt: Date.now() } : c));
    assert.equal(vu(appliquer(changer({ emoji: '🦄' }), corriger(R2), 'r2').cartes, id)[2], '🦄', `${id} : l’image choisie par la famille reste`);
    const depart = avant.find((c) => c.id === id).emoji;
    assert.equal(vu(appliquer(changer({ photo }), corriger(R2), 'r2').cartes, id)[2], depart, `${id} : la carte avec une photo ne change pas`);
    assert.equal(vu(appliquer(avant, corriger(R2), 'r2', { photos: new Set([`card:${id}`]) }).cartes, id)[2], depart, `${id} : photo partagée`);
  }
  // Un autre téléphone, ou un ancien fichier, encore avec l'ancienne image, ne la remet pas ; une image choisie par la famille passe.
  const { fusionnerCartes } = await M('sync-fusion'); const { mergeBackupCards } = await import('../backup.js');
  for (const id of [MOT.wordId, 'c-base-oui']) {
    const vieille = avant.find((c) => c.id === id); const ici = cartes.filter((c) => c.id === id);
    const recevoir = async (plus) => (await fusionnerCartes(ici, [{ ...vieille, updatedAt: Date.now(), ...plus }])).cartes[0].emoji;
    assert.equal(await recevoir({}), ici[0].emoji, `${id} : synchro`); assert.equal(await recevoir({ emoji: '🦄', lexicon: { ...vieille.lexicon, customized: true } }), '🦄');
    assert.equal(mergeBackupCards(ici, [{ ...vieille, updatedAt: null }], { exportedAt: Date.now() })[0].emoji, ici[0].emoji, `${id} : restauration`);
  }
  // Par l'écran « Lexique », avec la vraie base : la photo mise ailleurs (« Nos vraies photos ») et la voix amazighe comptent aussi.
  const { lexiqueScreen } = await M('lexique-view'); const db = await import('../db.js');
  const cartesAvant = await db.getAllCards(); magasins.cards.clear(); for (const c of avant) magasins.cards.set(c.id, c); magasins.visual_overrides = new Map([[`card:${MOT.wordId}`, { key: `card:${MOT.wordId}`, blob: photo }]]);
  const garde = LEXIQUE.words.slice(); LEXIQUE.words.splice(0, garde.length, ...corriger(R2)); poser('confirm', () => true);
  try {
    const ecran = lexiqueScreen({ state: { cards: avant, cols: 4, lang: 'fr', strip: [] }, renderAllTalk() {} }); document.body.append(ecran); await dodo(400); document.getElementById('lexique-apply').click();
    for (let i = 0; i < 100 && magasins.cards.get('c-base-oui').emoji !== '🆗'; i += 1) await dodo(50);
    assert.equal(magasins.cards.get('c-base-oui').emoji, '🆗'); assert.equal(magasins.cards.get(MOT.wordId).emoji, MOT.emoji, 'photo partagée : la carte ne change pas'); ecran.remove();
  } finally { LEXIQUE.words.splice(0, LEXIQUE.words.length, ...garde); magasins.cards.clear(); for (const c of cartesAvant) magasins.cards.set(c.id, c); magasins.visual_overrides.clear(); }
  // Une nouvelle image d'un mot s'écrit « mot|emoji » dans la liste d'images : sinon elle cacherait aussi l'emoji choisi par la famille.
  const seuls = Object.keys(JSON.parse(lire('assets/mulberry/index.json')).words).filter((k) => !k.includes('|'));
  assert.ok(seuls.length <= 281, `${seuls.length - 281} image(s) ajoutée(s) sans emoji : écrire « mot|emoji » dans assets/mulberry/index.json`);
});

essai(62, 'une carte de départ jamais touchée est corrigée à chaque application ; une carte changée par la famille ne bouge jamais', async () => {
  let cartes = telephone1106();
  cartes = appliquer(cartes, corriger(R2), 'r2').cartes; assert.deepEqual(vu(cartes, 'c-base-oui').slice(0, 1), ['Oui !']); assert.equal(vu(cartes, 'c-emotions-triste')[1], 'Hazin', 'marquée à tort : corrigée');
  cartes = appliquer(cartes, corriger(R3), 'r3').cartes; assert.deepEqual(vu(cartes, 'c-base-oui'), ['Oui', 'Ayeh', '✅'], 'corrigée aussi la fois suivante');
  assert.equal(appliquer(cartes, corriger(R3), 'r3').plan.report.updates, 0, 'rien à refaire'); assert.equal(cartes.find((c) => c.id === 'c-base-oui').lexicon.customized, false);
  // Un téléphone neuf, sans la 11.06 : la même suite.
  let neuf = appliquer(toutesLesPlaces(defaultCards(), 4), LEXIQUE.words, 'r1').cartes; for (const [mots, r] of [[R2, 'r2'], [R3, 'r3']]) neuf = appliquer(neuf, corriger(mots), r).cartes; assert.deepEqual(vu(neuf, 'c-base-oui'), ['Oui', 'Ayeh', '✅']);
  // Une synchro ou une restauration date toutes les cartes d'un coup : ce n'est pas un geste de la famille.
  const datees = telephone1106().map((c) => ({ ...c, updatedAt: 1766500000000, positions: c.id === MOT.wordId ? { ...c.positions, 4: { row: 90, col: 1 } } : c.positions })); assert.equal(vu(appliquer(datees, corriger(R2), 'r2').cartes, MOT.wordId)[2], '🫖');
  // … mais le prénom écrit sur « Moi » par l'assistant de la 11.06 (jamais marqué) reste, même quand la restauration a donné la même date à toutes les cartes.
  const prenom = { fr: 'Zyx (Moi)', sayFr: 'Je m\'appelle Zyx', emoji: '👦' }; const restaurees = telephone1106().map((c) => ({ ...c, ...(c.id === 'c-personnes-moi' ? prenom : {}), updatedAt: 1766500000000 }));
  const moi = appliquer(restaurees, corriger(R2), 'r2').cartes.find((c) => c.id === 'c-personnes-moi'); assert.deepEqual([moi.fr, moi.sayFr, moi.emoji], Object.values(prenom), 'l’enfant garde son prénom');
  // Tout ce qu'une famille peut faire à une carte, comme l'éditeur l'écrit : la carte reste exactement la même, à toutes les applications.
  const son = new Blob(['s'], { type: 'audio/webm' }); const marque = { customized: true };
  const gestes = {
    mot: { fr: 'Ouiii', lexicon: marque }, 'mot darija': { dr: 'Wah', ar: 'واه', lexicon: marque }, image: { emoji: '🙃', lexicon: marque }, couleur: { gram: 'verb', lexicon: marque }, 'petit texte': { sub: 'à table', lexicon: marque },
    photo: { photo: son }, vidéo: { video: son }, 'voix française': { audios: { fr: son } }, 'voix arabe': { audios: { ar: son } }, 'ancienne voix': { audioDr: son }, masquée: { hidden: true }, déplacée: { positions: { 2: { row: 40, col: 1 }, 3: { row: 40, col: 1 }, 4: { row: 40, col: 1 }, 5: { row: 40, col: 1 } }, gridRow: 40, gridCol: 1 }, 'autre dossier': { cat: 'jouer', lexicon: marque }, 'prénom écrit sans marque': { fr: 'Lina (Moi)' },
  };
  for (const depart of [telephone1106(), appliquer(telephone1106(), corriger(R2), 'r2').cartes, neuf, toutesLesPlaces(defaultCards(), 4)]) for (const id of ['c-base-oui', MOT.wordId]) for (const [geste, { lexicon, ...plus }] of Object.entries(gestes)) {
    const carte = depart.find((c) => c.id === id); if (!carte || (id === MOT.wordId && geste.startsWith('prénom'))) continue;
    const touchee = { ...carte, ...plus, ...(carte.lexicon ? { lexicon: { ...carte.lexicon, ...lexicon } } : {}), updatedAt: Date.now() };
    let liste = depart.map((c) => (c.id === id ? touchee : c)); for (const [mots, r] of [[R2, 'r2'], [R3, 'r3']]) liste = appliquer(liste, corriger({ ...mots, [MOT.wordId]: { fr: `Mot ${r}`, emoji: '🫖', role: 'social' } }), r).cartes;
    const apres = liste.filter((c) => c.id === id); assert.equal(apres.length, 1); const net = (c) => ({ ...c, lexicon: null, wordId: null }); assert.deepEqual(net(apres[0]), net(touchee), `${id}, ${geste} : la carte de la famille ne bouge pas`);
    if (carte.lexicon && lexicon) assert.equal(apres[0].lexicon.customized, true, `${id}, ${geste} : la marque reste, l’enfant voit toujours sa carte`);
  }
  // Masquée puis remontrée, sans autre changement : elle rattrape les corrections à l'application suivante.
  const cachee = telephone1106().map((c) => (c.id === 'c-base-oui' ? { ...c, hidden: true, updatedAt: Date.now() } : c)); const remontree = appliquer(cachee, corriger(R2), 'r2').cartes.map((c) => (c.id === 'c-base-oui' ? { ...c, hidden: false } : c)); assert.equal(vu(appliquer(remontree, corriger(R3), 'r3').cartes, 'c-base-oui')[1], 'Ayeh');
  // La sauvegarde et la synchro gardent la dernière valeur posée, et l'autre téléphone resté en 11.06 n'arrête pas les corrections d'ici.
  const oui = cartes.find((c) => c.id === 'c-base-oui'); assert.deepEqual(sanitizeLexiconMetadata(JSON.parse(JSON.stringify(oui.lexicon))).applied, oui.lexicon.applied); assert.equal(sanitizeLexiconMetadata({ ...oui.lexicon, applied: { fr: 'x'.repeat(5000) } }).applied, undefined);
  const { applied, ...ancien } = oui.lexicon; const fusion = mergeLexicalCard(oui, { ...oui, lexicon: { ...ancien, customized: true } }); assert.equal(fusion.lexicon.customized, false); assert.deepEqual(fusion.lexicon.applied, applied);
});

// ---------- 63. Lieux et scènes ----------
essai(63, 'après « Appliquer le lexique », les lieux et les scènes gardent leurs dessins ; un mot masqué par le parent reste caché', async () => {
  await langue('fr'); const cartesAvant = state.cards; await parler();
  const lieu = async (id) => { state.place = id; app.renderView(); await dodo(30); return { images: vue.querySelectorAll('.grid .card').filter((c) => !c.classList.contains('place-word')).map((c) => c.textContent), mots: textes('.place-word') }; };
  const scene = async (id) => { state.place = `explore:${id}`; app.renderView(); await dodo(30); return textes('.scene-label'); };
  const LIEUX = ['coiffeur', 'dentiste', 'medecin', 'ecole', 'parc', 'restaurant']; const SCENES = ['cuisine', 'chambre', 'bain', 'parc'];
  const tout = async () => ({ lieux: await LIEUX.reduce(async (l, id) => [...await l, (await lieu(id)).mots], []), scenes: await SCENES.reduce(async (l, id) => [...await l, (await scene(id)).length], []) });
  state.cards = toutesLesPlaces(defaultCards(), 4); const sans = await tout();
  state.cards = appliquer(state.cards, LEXIQUE.words, 'r1').cartes; assert.deepEqual(await tout(), sans, 'les mêmes dessins qu’avant le lexique');
  assert.ok((await scene('bain')).some((m) => /douche/i.test(m))); assert.ok((await lieu('coiffeur')).images.some((t) => /ciseaux/i.test(t)));
  state.cards = state.cards.map((c) => (c.fr === 'Ciseaux' ? { ...c, hidden: true } : c)); const { images, mots } = await lieu('coiffeur'); assert.ok(!images.some((t) => /ciseaux/i.test(t)) && mots.includes('ciseaux'), 'masqué par le parent : pas de dessin');
  state.place = null; state.cards = cartesAvant; app.renderView();
});

// ---------- 69. Mot de la semaine ----------
essai(69, 'l’encart « Mot de la semaine » est caché sans fiche relue, et revient seul dès qu’une fiche a un relecteur', async () => {
  await langue('fr'); const fiches = JSON.parse(lire('contenu/mot-semaine.json')); const { getSetting, setSetting } = await import('../db.js');
  const accueil = async (contenu) => { remplaces.set('contenu/mot-semaine.json', JSON.stringify(contenu)); state.parent = true; app.openSpace('home'); await dodo(250); return document.getElementById('word-of-week'); };
  const nues = fiches.map((f) => ({ ...f, relecteur: '' }));
  assert.equal((await accueil(nues)).hidden, true); await setSetting('showUnreviewedContent', true); assert.equal((await accueil(nues)).hidden, true, 'même avec les contenus non relus affichés'); assert.equal((await accueil([])).hidden, true);
  await setSetting('showUnreviewedContent', false); const encart = await accueil([{ ...fiches[0], relecteur: 'Relecteur' }]); assert.ok(!encart.hidden); assert.match(encart.textContent, /Mot de la semaine/); assert.match(encart.textContent, /Encore/);
  await setSetting('wordOfWeekVideo', { blob: new Blob(['v'], { type: 'video/mp4' }), at: 1 }); const video = await accueil(nues); assert.ok(!video.hidden && video.querySelector('.wow-video'), 'une vidéo de la famille reste accessible'); assert.doesNotMatch(video.textContent, /Mot de la semaine/); assert.ok(await getSetting('wordOfWeekVideo'));
  await setSetting('wordOfWeekVideo', null); remplaces.delete('contenu/mot-semaine.json'); state.parent = false;
});

// ---------- 74. Dans quelles langues les jeux sont complets ----------
essai(74, 'au choix de la langue : les jeux complets, et ceux encore en partie en français', async () => {
  const { LANGS } = await M('languages'); const { syncArabicScreen } = await M('ecran-arabe');
  const ouvrir = async (lang) => { await langue(lang); app.openLangPicker(); if (lang === 'dr') { await syncArabicScreen('fr'); await syncArabicScreen('dr'); } const dialogue = document.body.querySelector('.lang-dialog'); const texte = dialogue.textContent; const note = dialogue.querySelector('.jeux-langues-note')?.textContent || ''; dialogue.remove(); return { texte, note }; };
  const fr = await ouvrir('fr'); assert.match(fr.note, /complets en français, en darija et en arabe/); assert.match(fr.note, /encore en français/); const { noteDesJeux, jeuxEnPartie } = await M('langues-des-jeux');
  for (const { code } of LANGS.filter((l) => ['en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh'].includes(l.code))) { assert.ok(fr.texte.includes(jeuxEnPartie(code)), code); assert.notEqual(noteDesJeux(code), noteDesJeux('fr')); assert.equal((await ouvrir(code)).note, noteDesJeux(code)); }
  for (const code of ['fr', 'dr', 'ar']) assert.equal(jeuxEnPartie(code), '');
  assert.doesNotMatch((await ouvrir('dr')).note, /[A-Za-z]/, 'en darija, aucun mot français');
  for (const page of ['decouvrir/index.html', 'decouvrir/ar/index.html']) assert.match(lire(page), /jeux sont complets en français|الألعاب كاملة بالفرنسية/);
});

for (const { n, titre, faire } of essais) {
  try { await faire(); console.log(`OK ${n} — ${titre}`); } catch (error) { process.exitCode = 1; console.error(`KO ${n} — ${titre}\n   ${String(error?.stack || error).split('\n').slice(0, 12).join('\n   ')}`); }
}
process.exit(process.exitCode || 0);
