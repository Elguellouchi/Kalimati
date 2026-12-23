#!/usr/bin/env node
// test-reponses-w.mjs — 11.07 : les mots relus par Aziz (1 à 19, 39, 51 à 110), ses 3 images (64) et ses réponses 7, 8, 16, 17 et 22 (23/12/2026).
// Vrai comportement : les mots sont lus là où l'enfant les lit, dits par le vrai moteur dans une fausse page, et le journal dit quel son est joué.
// Les deux sons qui n'existent pas encore (chevreau, poésie) sont essayés dans un deuxième passage (SONS_EN_PLUS), comme s'ils venaient d'arriver.
// Node seul, sans dépendance. RACINE=/autre/copie essaie une autre version de l'application.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = fileURLToPath(import.meta.url);
const { ROOT, journal, attendre, jusque, index } = await import('./fausse-page-j.mjs');
const M = (f) => import(path.join(ROOT, f)); const lire = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const speech = await M('speech.js'); const { setActiveLang } = await M('modules/section-i18n.js'); const ecran = await M('modules/ecran-arabe.js');
const { setDarijaScript } = await M('modules/languages.js'); const W = await M('modules/widgets.js'); const { defaultCards } = await M('data.js');
const { LEXIQUE } = await M('modules/lexique-data.js'); const { GAME_WORDS_DR } = await M('modules/game-words-dr.js'); const { normWord } = await M('modules/word-key.js');
const { corrigerMots } = await M('modules/mots-corriges.js'); const catalogue = await M('modules/catalog.js'); const outils = await M('modules/jeux-outils.js');
const { darijaOf } = await M('modules/word-lang.js'); const images = await M('modules/visuals.js'); await images.loadVisuals(); const packs = await M('modules/eye-and-packs.js');
const texteArabe = await M('modules/texte-arabe.js'); await texteArabe.loadArabicTexts();

const { CATALOG } = catalogue; const lexique = new Map(LEXIQUE.words.map((w) => [w.wordId, w])); const depart = defaultCards();
const langue = async (l, ecriture = 'arabe') => { setDarijaScript(ecriture); setActiveLang(l); await ecran.syncArabicScreen(l); await speech.loadDefaultVoices(); };
const ecouter = async (dire) => { speech.stopSpeaking(); await attendre(2); journal.length = 0; dire(); await jusque(() => journal.length > 0, 1500); await attendre(12); return journal.map((x) => x.id || `${x.voix} : ${x.texte}`).join(' + '); };
const carte = (id) => { const w = lexique.get(id); return { id: w.legacyId || id, cat: w.categorie, fr: w.fr, dr: w.drLat, ar: w.drAr, emoji: w.emoji, lexicon: { wordId: id }, audios: {} }; };
const image = (emoji, mot) => String(images.freePicture(emoji, mot) || '').split('/').pop(); // le dessin libre montré pour ce mot
const packCards = Object.values(packs).flatMap((x) => (Array.isArray(x) ? x : [])).flatMap((p) => p?.cards || []);

const erreurs = [];
const vrai = (v, message) => { if (!v) erreurs.push(message); };
const egal = (a, b, message) => vrai(JSON.stringify(a) === JSON.stringify(b), `${message} : « ${JSON.stringify(a)} » au lieu de « ${JSON.stringify(b)} »`);
async function partie(nom, faire) {
  const avant = erreurs.length;
  try { await faire(); } catch (e) { erreurs.push(`${nom} : ${String(e?.stack || e).split('\n').slice(0, 4).join(' ')}`); }
  console.log(`${erreurs.length > avant ? '❌' : '✅'} ${nom}`);
}

// ---------- Mots 1 et 5 : un son pour chaque carte, même écrit pareil ----------
// [mot, carte, mot de jeu, son attendu aujourd'hui, son attendu quand les deux sons seront livrés]
async function jumeaux(livres) {
  await langue('dr'); speech.setCardCatalog([]);
  const papi = depart.find((c) => c.id === 'c-personnes-papi'); const cheveux = depart.find((c) => c.ar === 'شعر') || carte([...lexique.values()].find((w) => w.fr === 'Cheveux').wordId);
  const sonPapi = await ecouter(() => speech.sayCard(papi, 'dr')); const sonCheveux = await ecouter(() => speech.sayCard(cheveux, 'dr'));
  egal(sonPapi, 'c-personnes-papi', 'la carte Papi'); vrai(index.dr[sonCheveux] === 'شعر' && sonCheveux !== 'w-ecole-poesie', `la carte Cheveux : « ${sonCheveux} »`);
  for (const [mot, id, deBase] of [['Chevreau', 'w-animaux-chevreau', sonPapi], ['Poésie', 'w-ecole-poesie', sonCheveux]]) {
    const attendu = livres ? id : deBase; const c = carte(id); const nom = mot.toLowerCase();
    egal(await ecouter(() => speech.sayCard(c, 'dr')), attendu, `la carte ${mot}`);
    egal(await ecouter(() => speech.sayCard({ ...c, id: `u-copie-${nom}` }, 'dr')), attendu, `la carte ${mot} rangée sous un autre numéro`);
    egal(await ecouter(() => speech.sayWordIn(mot, 'dr')), attendu, `« ${mot} » dans un tri ou un choix`);
    egal(await ecouter(() => speech.sayTargetWord(nom, nom, 'dr', [])), attendu, `« ${mot} », mot demandé dans un jeu`);
    egal(await ecouter(() => speech.sayTargetWord(nom, nom, 'dr', [papi, cheveux, c])), attendu, `« ${mot} » demandé dans un jeu, avec les cartes de l'enfant`);
    egal(await ecouter(() => speech.sayCards([{ card: c, lang: 'dr' }])), attendu, `la carte ${mot} dans la bande`);
    // Le mot seul, dans une phrase ou une consigne, garde le son du mot courant.
    egal(await ecouter(() => speech.speak(c.ar, { lang: 'dr' })), deBase, `le mot « ${c.ar} » sans carte`);
  }
  egal(await ecouter(() => speech.sayWordIn('cheveux', 'dr')), sonCheveux, '« cheveux » dans un jeu');
  egal(await ecouter(() => speech.sayTargetWord('papi', 'papi', 'dr', [papi])), sonPapi, '« papi » dans un jeu');
  const famille = { ...carte('w-animaux-chevreau'), ar: 'خروف' }; // la famille a changé le mot de sa carte : le son du chevreau n'est plus le sien
  vrai((await ecouter(() => speech.sayCard(famille, 'dr'))) !== 'w-animaux-chevreau', 'une carte changée par la famille dit encore « jdi »');
}
if (process.env.PASSAGE_SONS) {
  await partie('Mots 1 et 5, sons livrés', () => jumeaux(true));
  for (const e of erreurs) console.log(`   • ${e}`);
  process.exit(erreurs.length ? 1 : 0);
}
await partie('Mots 1 et 5 — aujourd’hui : chevreau et poésie parlent toujours, comme avant', () => jumeaux(false));
await partie('Mots 1 et 5 — quand leurs sons arriveront : le chevreau dit « jdi », la poésie dit « chi3r », Papi et Cheveux gardent leur son', async () => {
  const r = spawnSync(process.execPath, [ICI], { encoding: 'utf8', env: { ...process.env, PASSAGE_SONS: '1', SONS_EN_PLUS: JSON.stringify({ dr: { 'w-animaux-chevreau': 'جدي', 'w-ecole-poesie': 'شعر' } }) } });
  vrai(r.status === 0, `deuxième passage : ${r.stdout.split('\n').filter((l) => l.includes('•')).join(' ') || r.stderr.slice(-400)}`);
});

// ---------- Les mots relus : [numéro, carte du lexique ou ?mot français, arabe, latin], ses mots exacts ----------
const RELUS = [[2, 'w-base-tout-a-l-heure', 'من بعد', 'men be3d'], [8, '?Bon', 'مزيان', 'mezyan'], [10, 'w-base-lui', 'هو', 'howa'], [12, 'w-manger-poulet', 'دجاج', 'djaj'], [13, '?Courgette', 'ڭرعة', 'guer3a'],
  [51, 'w-transport-fauteuil-roulant', 'كرسي متحرك', 'korsi mota7arrik'], [52, 'w-hygiene-dentifrice', 'معجون الأسنان', 'ma3joun l-asnan'], [53, 'w-maison-salle-de-bain', 'بيت الحمام', 'bit l-7emmam'],
  [54, 'w-lieux-boulangerie', 'المخبزة', 'l-mekhbaza'], [56, 'w-manger-crevette', 'قمرون', '9imroun'], [58, 'w-jouer-piscine', 'مسبح', 'masba7'], [59, 'w-hygiene-eponge', 'سفنجة', 'sfenja'], [60, 'w-hygiene-mouchoir', 'مناديل', 'mnadil'],
  [61, 'w-ecole-craie', 'طباشير', 'tabachir'], [62, 'w-nature-cactus', 'صبار', 'sabbar'], [63, 'w-lieux-musee', 'المتحف', 'l-met7ef'], [64, 'w-lieux-restaurant', 'الريستو', 'r-risto'], [65, 'w-lieux-aeroport', 'المطار', 'l-matar'],
  [66, 'w-actions-reparer', 'نصلح', 'nsslle7'], [67, 'w-emotions-stress', 'توتر', 'tawattor'], [69, 'w-vetements-gilet', 'جيلي', 'jili'], [70, 'w-vetements-maillot-de-bain', 'مايو', 'mayo'], [71, 'w-maison-garage', 'كراج', 'garaj'],
  [72, 'w-maison-matelas', 'مطرح', 'mtre7'], [73, 'w-maison-poele', 'مقلة', 'me9la'], [74, 'w-ecole-feuille', 'ورقة', 'wer9a'], [76, 'w-temps-samedi', 'السبت', 's-sebt'], [77, 'w-lieux-boucherie', 'الگزارة', 'l-gezzara'],
  [78, 'w-outils-marteau', 'مطرقة', 'mter9a'], [79, 'w-outils-perceuse', 'بيرسوز', 'persouz'], [82, 'w-manger-chocolat', 'شوكولا', 'chokola'], [83, 'w-manger-croissant', 'كرواصون', 'krwason'], [84, 'w-manger-pizza', 'بيتزا', 'pitza'],
  [85, 'w-manger-sandwich', 'ساندويتش', 'sandwitch'], [86, 'w-manger-frites', 'فريت', 'frit'], [88, 'w-boire-chocolat-chaud', 'شوكولا سخون', 'chokola skhoun'], [89, 'w-actions-nettoyer', 'ننقّي', 'nne99i'], [90, 'w-actions-glisser', 'نزلق', 'nzle9'],
  [91, 'w-hygiene-baignoire', 'بانيوار', 'baignoire'], [93, 'w-hygiene-gel', 'جيل', 'jel'], [94, 'w-vetements-bottes', 'بوط', 'boutt'], [95, 'w-vetements-bonnet', 'بونيه', 'bonni'], [96, 'w-vetements-valise', 'فاليز', 'valiz'],
  [97, 'w-vetements-chaussons', 'بابوش', 'babouch'], [98, 'w-vetements-moufles', 'موفل', 'moufl'], [99, 'w-vetements-blouson', 'بلوزون', 'blouzon'], [100, 'w-maison-fauteuil', 'فوتوي', 'fotoy'], [101, 'w-maison-prise', 'بريز', 'priz'],
  [103, 'w-maison-micro-ondes', 'ميكرو أوند', 'mikro ond'], [105, 'w-nature-eclair', 'برق', 'ber9'], [106, 'w-nature-prairie', 'مرج', 'merj'], [107, 'w-lieux-commissariat', 'الكوميسارية', 'l-komisariya'], [109, 'w-lieux-cinema', 'السينما', 's-sinima']];
// Mot 6 : « 3awd » était déjà écrit ainsi, seul l'arabe change (عاود → عود).
// Ces mots changent quand leur son d'Achird sera là (branche rep-W-sons). D'ici là la carte garde son ancien mot, qui est dit ; l'arabe et le latin changent ensemble.
const ATTENDENT = [[3, 'w-nature-citronnier', 'شجرة الحامض', 'chejret l7amed'], [4, 'w-actions-aimer', 'نبغي', 'nebghi'], [6, 'w-animaux-cheval', 'عود', '3awd'], [9, '?Nager', 'نعوم', 'n3oum'], [11, 'w-besoins-pipi', 'پيپي', 'pipi'],
  [14, 'w-actions-lever', 'نهز', 'nhezz'], [15, '?Ranger', 'نجمع', 'njme3'], [16, '?Inviter', 'نعرض', 'n3red'], [17, '?Finir', 'نسالي', 'nsali'], [18, '?Méchant', 'قبيح', '9bi7'], [19, '?Orage', 'عاصفة', '3asifa'], [39, 'w-actions-vider', 'نخوي', 'nekhwi'],
  [55, 'w-lieux-stade', 'التيران', 'tirane'], [57, 'w-jouer-jeux-video', 'ألعاب الفيديو', 'al3ab l vidyo'], [68, 'w-hygiene-shampoing', 'الشامبوان', 'champouing'], [75, 'w-ecole-surveillant', 'الحارس العام', 'l7ariss-l3amm'], [80, 'w-animaux-mouche', 'دبانة', 'debbana'],
  [81, 'w-manger-avocat', 'أفوكا', 'avouca'], [87, 'w-manger-couscous', 'كسكسو', 'kseksou'], [92, 'w-hygiene-robinet', 'روبيني', 'robini'], [102, 'w-maison-congelateur', 'كونجيلاتور', 'konjilator'], [104, 'w-maison-cuisiniere', 'كويزينيير', 'kwizinyair'],
  [108, 'w-lieux-caserne', 'القشلة', 'l-9echla'], [110, 'w-outils-arrosoir', 'لاروزوار', 'larozwar']];
const duLexique = (id) => (id.startsWith('?') ? LEXIQUE.words.filter((w) => normWord(w.fr) === normWord(id.slice(1))) : [lexique.get(id)].filter(Boolean));
const sansMajuscule = (t) => String(t || '').toLowerCase();

await partie(`${RELUS.length} mots relus : une seule écriture sur la carte, dans les jeux et dans les cartes de départ ; ${ATTENDENT.length} mots attendent leur son`, async () => {
  for (const [n, id, ar, lat] of RELUS) {
    const mots = duLexique(id); vrai(mots.length, `mot ${n} : absent du lexique`);
    for (const w of mots) {
      egal([w.drAr, w.drLat], [ar, lat], `mot ${n}, carte ${w.fr}`);
      const jeu = GAME_WORDS_DR[normWord(w.fr)]; if (jeu) egal([jeu[0], jeu[1]], [ar, lat], `mot ${n}, jeu ${w.fr}`);
      for (const c of [...depart, ...packCards].filter((x) => normWord(x.fr) === normWord(w.fr) && x.id !== 'c-pack-piscine')) // « لابيسين » : son accepté par Aziz, la carte du paquet le garde
        egal([c.ar, sansMajuscule(c.dr)], [ar, lat], `mot ${n}, carte de départ ou de paquet ${c.id}`);
    }
  }
  for (const [n, id, ar, lat] of ATTENDENT) for (const w of duLexique(id)) vrai(n === 6 ? w.drLat === lat : (w.drAr === ar) === (w.drLat === lat), `mot ${n} (${w.fr}) : l'arabe et le latin n'ont pas changé ensemble (${w.drAr} / ${w.drLat})`);
});

await partie('Mots 2, 8, 10, 12 et 13 : la carte et le jeu disent le nouveau mot avec la vraie voix, jamais celle du téléphone', async () => {
  await langue('dr'); speech.setCardCatalog([]);
  for (const [n, id, ar] of RELUS.slice(0, 5)) for (const w of duLexique(id)) {
    const dit = await ecouter(() => speech.sayCard(carte(w.wordId), 'dr')); egal(index.dr[dit], ar, `mot ${n}, carte ${w.fr} (${dit})`);
    if (GAME_WORDS_DR[normWord(w.fr)]) { const jeu = await ecouter(() => speech.sayWordIn(w.fr, 'dr')); egal(index.dr[jeu], ar, `mot ${n}, jeu ${w.fr} (${jeu})`); }
  }
});

await partie('Cartes déjà rangées : l’ancien mot devient le nouveau, sans toucher une carte changée ou enregistrée par la famille', async () => {
  const vieille = (id, fr, dr, ar, extra = {}) => ({ id, fr, dr, ar, audios: {}, ...extra });
  const cas = [['w-manger-courgette', 'Courgette', 'Gar3a', 'قرعة', 'guer3a', 'ڭرعة'], ['c-manger-poulet', 'Poulet', 'Djaja', 'دجاجة', 'djaj', 'دجاج'], ['c-emotions-triste', 'Triste', 'Hzin', 'حزين', 'Hazine', 'حزين']]
    .map(([id, fr, dr, ar, nDr, nAr]) => { const m = [id, id.replace(/^w-/, 'c-'), id.replace(/^c-/, 'w-')]; return { m, fr, dr, ar, nDr, nAr }; });
  const { MOTS_CORRIGES } = await M('modules/mots-corriges.js');
  for (const { m, fr, nDr, nAr } of cas) {
    const anciens = MOTS_CORRIGES.filter((x) => m.includes(x.id)); vrai(anciens.length, `${fr} : aucune correction pour les cartes déjà rangées`);
    for (const x of anciens) {
      const avant = vieille(x.id, x.fr, ...x.de); const [neuve] = corrigerMots([avant]).cards; egal([neuve.dr, neuve.ar], [nDr, nAr], `carte ${x.id} déjà rangée`);
      const changee = { ...avant, fr: 'Mon mot' }; egal(corrigerMots([changee]).cards[0], changee, `carte ${x.id} changée par la famille`);
      const voix = { ...avant, audioDr: 'voix du parent' }; egal(corrigerMots([voix]).cards[0], voix, `carte ${x.id} avec la voix du parent`);
    }
  }
  // Chaque correction des mots relus arrive bien sur le mot d'aujourd'hui.
  for (const [n, id, ar, lat] of RELUS.filter(([, x]) => x.startsWith('w-'))) for (const x of MOTS_CORRIGES.filter((c) => c.id === id)) egal(x.vers, [lat, ar], `mot ${n}, carte ${id} déjà rangée`);
});

// ---------- Mot 13 : deux mots dits pareil ne sont jamais ensemble dans un jeu ----------
await partie('Mot 13 — courgette et citrouille, bouteille et gourde… : jamais deux images pour le même mot, en lettres arabes ou latines', async () => {
  const dit = (c) => darijaOf(c.fr, c.id)?.ar || c.fr; const parMot = new Map();
  for (const c of CATALOG) parMot.set(dit(c), [...(parMot.get(dit(c)) || []), c]);
  const couples = [...parMot.values()].filter((l) => l.length > 1); vrai(couples.some((l) => l.some((c) => c.fr === 'courgette') && l.some((c) => c.fr === 'citrouille')), 'courgette et citrouille ne se disent plus pareil');
  egal(['courgette', 'citrouille'].map((m) => image(CATALOG.find((c) => c.fr === m).emoji, m)), ['courgette.svg', 'pumpkin.svg'], 'les images de courgette et citrouille');
  for (const ecriture of ['arabe', 'latin']) {
    await langue('dr', ecriture);
    const mots = outils.pool('B.1', () => true, 400).map(dit); egal(mots.length, new Set(mots).size, `mots des jeux (${ecriture}) : un mot en double`);
    for (const l of couples) for (const etiquette of [true, false]) {
      const [a, b] = l; const autre = CATALOG.find((c) => c.fr === 'chat');
      const plateau = W.choiceBoard({ targetId: a.id, choices: [a, b, autre].map((c) => ({ targetId: c.id, emoji: c.emoji, label: etiquette ? c.fr : '', word: c.fr, ok: c === a })), onAnswer() {}, localizeWords: true });
      const montres = plateau.querySelectorAll('.choice').length; vrai(montres === 2, `${a.fr} et ${b.fr} (${ecriture}, ${etiquette ? 'avec' : 'sans'} mot écrit) : ${montres} images au lieu de 2`);
    }
  }
  W.stopAllChoiceTimers(); await langue('fr'); const fr = outils.pool('B.1', () => true, 400).map((c) => c.fr);
  vrai(fr.includes('courgette') && fr.includes('citrouille'), 'en français, courgette et citrouille restent deux mots');
});

// ---------- Réponse 8 : « Le visage est وْجَهْ » ----------
await partie('Réponse 8 — le mot de jeu « joues » devient « visage » ; en darija il attend son son ; « Joue » et « حناكي » ne changent pas', async () => {
  const joues = CATALOG.filter((c) => c.fr === 'joues' || c.id === 'joues'); egal(joues.length, 0, 'le mot de jeu « joues »');
  const visage = CATALOG.find((c) => c.fr === 'visage'); vrai(visage?.emoji === '😊' && visage?.id === 'visage', 'le mot de jeu « visage » 😊');
  egal(GAME_WORDS_DR.visage, ['وجه', 'wjeh'], 'visage en darija'); vrai(!GAME_WORDS_DR.joues, '« joues » a encore un mot darija (لعب, « il a joué »)');
  egal(catalogue.syllables('visage'), ['vi', 'sa', 'ge'], 'les syllabes de « visage »');
  const vus = async (l) => { await langue(l); return { pool: outils.pool('B.1', () => true, 400).some((c) => c.fr === 'visage'), niveau: outils.pool('B.1', (c) => c.fr === 'visage', 1).length > 0, groupes: outils.groupesVisibles(catalogue.GROUPS, 1, 1).some((g) => g.items.some((c) => c.fr === 'visage')) }; };
  egal(await vus('fr'), { pool: true, niveau: true, groupes: true }, 'visage en français'); egal(await vus('ar'), { pool: true, niveau: true, groupes: true }, 'visage en arabe classique');
  const sonLa = Object.values(index.dr).includes('وجه'); // le jour où le son arrive, « visage » est proposé en darija aussi
  egal(await vus('dr'), { pool: sonLa, niveau: sonLa, groupes: sonLa }, 'visage en darija');
  egal(texteArabe.toArabic('visage', 'ar'), 'وجه', 'visage en arabe classique');
  const joue = LEXIQUE.words.find((w) => w.fr === 'Joue'); egal([joue?.drAr], ['خد'], 'la carte « Joue »');
  vrai(/حناكي/.test(fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => /^(textes-ar|ex-|toilet)/.test(f)).map((f) => lire(`modules/${f}`)).join('')), 'les phrases des toilettes gardent « حناكي »');
});

// ---------- Réponse 16 ----------
await partie('Réponse 16 — la licorne se dit « يونيكورن » ; le rhinocéros reste le rhinocéros', async () => {
  for (const l of ['dr', 'ar']) { await langue(l); egal(ecran.arabicText('Licorne', l), 'يونيكورن', `licorne (${l})`); vrai(/^وحيد/.test(ecran.arabicText('rhinocéros', l)), `rhinocéros (${l})`); }
});

// ---------- Réponse 17 ----------
await partie('Réponse 17 — « infusion » et « pintade » : plus proposées, mais une carte déjà rangée reste, et aucune carte ne change de place', async () => {
  const retires = ['w-boire-infusion', 'w-animaux-pintade'];
  for (const id of retires) vrai(!lexique.has(id), `${id} est encore dans le lexique`);
  for (const mot of ['infusion', 'pintade']) vrai(!GAME_WORDS_DR[mot] && !CATALOG.some((c) => c.fr === mot), `« ${mot} » est encore dans les jeux`);
  const { planLexiqueApplication } = await M('modules/lexique-rules.js'); const words = LEXIQUE.words; const cols = 4;
  const neuves = planLexiqueApplication({ words, cards: depart, cols }).additions; vrai(neuves.length > 300 && !neuves.some((c) => /infusion|pintade/i.test(c.fr)), 'une nouvelle famille reçoit encore infusion ou pintade');
  // Une famille les a déjà : l'une jamais touchée, l'autre avec sa photo. Appliquer le lexique ne les change ni ne les retire.
  const rangees = [{ id: 'w-boire-infusion', cat: 'boire', fr: 'Infusion', dr: 'Tizana', ar: 'تيزانة', emoji: '🍵', order: 9001, positions: { 4: { row: 90, col: 1 } }, lexicon: { wordId: 'w-boire-infusion' }, audios: {} },
    { id: 'w-animaux-pintade', cat: 'animaux', fr: 'Pintade', dr: 'Bibi', ar: 'دندي', emoji: '🐾', order: 9002, positions: { 4: { row: 91, col: 1 } }, lexicon: { wordId: 'w-animaux-pintade' }, photo: true, audios: {} }];
  const plan = planLexiqueApplication({ words, cards: [...depart, ...rangees], cols, photos: new Set(['w-animaux-pintade']), voix: new Set() });
  const touchees = [...plan.changed, ...plan.updates].map((x) => x.id || x.card?.id); vrai(!touchees.some((id) => retires.includes(id)), 'une carte déjà rangée est changée'); egal(plan.report.deleted, 0, 'cartes supprimées');
  egal(corrigerMots(rangees).corriges.length, 0, 'cartes déjà rangées réécrites');
  await langue('dr'); for (const c of rangees) vrai((await ecouter(() => speech.sayCard({ ...c, photo: undefined }, 'dr'))).length > 0, `la carte ${c.fr} déjà rangée est muette`);
  for (const w of words) if (!w.positions || !Object.keys(w.positions).length) erreurs.push(`${w.wordId} : sans place écrite`);
});

// ---------- Réponse 22 ----------
await partie('Réponse 22 — « Triste » s’écrit « Hazine » partout (« Hazina » pour une fille)', async () => {
  for (const c of [...depart, ...packCards].filter((x) => x.fr === 'Triste')) egal(c.dr, 'Hazine', `carte ${c.id}`);
  for (const w of LEXIQUE.words.filter((x) => x.fr === 'Triste')) egal(sansMajuscule(w.drLat), 'hazine', `lexique ${w.wordId}`);
  egal(sansMajuscule(GAME_WORDS_DR.triste?.[1]), 'hazine', 'triste dans les jeux');
  const formes = await M('modules/morphology-data.js'); vrai(/hazine/i.test(JSON.stringify(formes)) && /hazina/i.test(JSON.stringify(formes)), 'les deux formes, garçon et fille');
  const restes = ['data.js', ...fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => f.endsWith('.js') && f !== 'mots-corriges.js').map((f) => `modules/${f}`), 'locales/dr.json'].filter((f) => /['"« ](hzin|7zin|hzina|7zina)[a]?['"» .,!]/i.test(lire(f).replace(/^\s*\/\/.*$/gm, '')));
  egal(restes, [], 'fichiers qui écrivent encore « Hzin »');
});

// ---------- Réponse 64 : trois images ----------
await partie('Réponse 64 — Famille, Pattes et Marteau ont leur image Mulberry ; les autres cartes qui portent les mêmes dessins ne changent pas', async () => {
  for (const [mot, emoji, fichier] of [['Famille', '👨‍👩‍👧', 'family.svg'], ['Pattes', '🐾', 'paw_1.svg'], ['Marteau', '🔨', 'hammer.svg']]) {
    egal(image(emoji, mot), fichier, `l'image de ${mot}`); vrai(fs.existsSync(path.join(ROOT, 'assets/mulberry', fichier)) && !/metadata|c2pa/i.test(lire(`assets/mulberry/${fichier}`)), `le dessin ${fichier}`);
    vrai(lire('assets/manifest.json').includes(fichier), `${fichier} dans le manifeste des images`);
  }
  const neufs = new Set(['family.svg', 'paw_1.svg', 'hammer.svg']);
  const montrent = [...LEXIQUE.words, ...depart, ...CATALOG, ...packCards].filter((c) => neufs.has(image(c.emoji, c.fr))).map((c) => normWord(c.fr));
  egal([...new Set(montrent)].sort(), ['famille', 'marteau'], 'les cartes et les mots qui montrent ces images');
});

// ---------- Réponse 7 : les anciens sons ----------
const RETIRES = 'animaux-coq animaux-dauphin animaux-araignee animaux-loup animaux-coccinelle manger-cerise manger-mangue manger-pates manger-salade manger-aubergine jouer-peinture jouer-velo jouer-piano jouer-guitare jouer-toboggan decrire-triangle hygiene-papier-toilette hygiene-poubelle vetements-pyjama vetements-pull vetements-veste vetements-jupe vetements-casquette vetements-gants vetements-lunettes vetements-parapluie maison-escalier maison-couverture maison-armoire maison-rideau maison-lampe maison-refrigerateur maison-four maison-casserole maison-bol maison-tasse maison-bouteille ecole-classe ecole-tableau ecole-taille-crayon nature-nuage nature-herbe transport-bateau transport-camion transport-ambulance lieux-pharmacie outils-pinceau'
  .split(' ').map((x) => `w-${x}`).concat('dit-c63c401e', 'dit-36c1affc', 'dit-cfc4c00f');
await partie(`Réponse 7 — ${RETIRES.length} anciens sons retirés ; Gomme, Règle, Gare (acceptés) et Poulet (de nouveau utile) restent`, async () => {
  for (const id of RETIRES) { // « Pas encore refait » ou « refait » : jamais l'ancien fichier sans son texte, ni l'inverse.
    const fichier = fs.existsSync(path.join(ROOT, `voix/dr/${id}.mp3`)); vrai(!fichier && !index.dr[id] && !index.h?.dr?.[id], `${id} est encore là`);
  }
  const acceptes = JSON.parse(lire('tools/sons-valides.json')); for (const id of RETIRES) vrai(!JSON.stringify(acceptes).includes(`"${id}"`), `${id} était accepté par Aziz`);
  for (const id of ['w-ecole-gomme', 'w-ecole-regle', 'w-lieux-gare', 'w-manger-poulet']) vrai(index.dr[id] && fs.existsSync(path.join(ROOT, `voix/dr/${id}.mp3`)), `${id} a disparu`);
  // Chaque carte dont l'ancien son est parti parle toujours avec la voix enregistrée, pour son mot d'aujourd'hui.
  await langue('dr'); speech.setCardCatalog([]);
  for (const id of RETIRES.filter((x) => lexique.has(x))) { const c = carte(id); const dit = await ecouter(() => speech.sayCard(c, 'dr')); vrai(!/téléphone/.test(dit) && dit, `la carte ${c.fr} (${c.ar}) : « ${dit} »`); }
  vrai(!/بيت الما(?!ء)/.test(Object.values(index.dr).join('\n')), 'un son dit encore « بيت الما »');
});

for (const e of erreurs) console.log(`   • ${e}`);
if (erreurs.length) { console.error(`❌ test-reponses-w : ${erreurs.length} défaut(s)`); process.exit(1); }
console.log('✅ test-reponses-w : mots relus, homonymes, chevreau et poésie, visage, licorne, infusion et pintade, Hazine, trois images et anciens sons vérifiés');
process.exit(0);
