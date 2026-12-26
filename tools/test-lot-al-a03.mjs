// test-lot-al-a03.mjs — Lot AL, groupe A03 : la voix de l'enfant. Un son à la fois, jamais muet, jamais l'ancien mot par-dessus.
// Trois téléphones simulés, chacun dans son processus : sans Web Audio (vieil iPhone), avec Web Audio (audio qui s'endort),
// et la mémoire des voix amazighes (mémoire pleine, « Voix du Douar »).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const MODE = process.env.A03_MODE || '';
if (!MODE) {
  for (const mode of ['lecteur', 'web', 'packs']) {
    const fait = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, A03_MODE: mode }, encoding: 'utf8', timeout: 90000 });
    process.stdout.write(fait.stdout || '');
    if (fait.status !== 0) { console.error(`✗ ${mode}\n${String(fait.stderr || fait.error || 'arrêté').slice(0, 2500)}`); process.exit(1); }
  }
  process.exit(0);
}

const ok = (name) => console.log(`✓ ${name}`);
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const index = JSON.parse(readFileSync(new URL('../voix/index.json', import.meta.url), 'utf8'));
index.hf = { 'c-manger-pain': 'abcd1234' };

// ---- Le faux téléphone : ce que l'enfant entend, dans l'ordre, et si deux sons se couvrent ----
const entendu = []; const vivants = new Set(); let deuxSons = 0;
const debut = (qui, nom) => { vivants.add(qui); if (vivants.size > 1) deuxSons += 1; entendu.push(nom); };
const fin = (qui) => vivants.delete(qui);
const nomSon = (url) => (String(url).startsWith('blob:') ? 'parent' : String(url).replace(/^.*voix\//, '').replace(/\?.*$/, '').replace('.mp3', ''));
const reglage = { charge: 5, dure: 40, enLigne: true, copie: false, fige: false };
class FauxSon {
  constructor(src = '') { this.src = src; this.paused = true; this.currentTime = 0; this.readyState = 0; this.playbackRate = 1; this.error = null; this.ecoute = {}; FauxSon.tous.push(this); }
  get duration() { return reglage.dure / 1000; }
  addEventListener(type, f) { (this.ecoute[type] ||= []).push(f); }
  load() { if (this.src && !reglage.enLigne) this.rate(); }
  rate() { this.error = { code: 4 }; for (const f of this.ecoute.error || []) f(); this.onerror?.(); }
  removeAttribute() { this.src = ''; }
  play() {
    this.paused = false; this.tour = (this.tour || 0) + 1; const { tour } = this;
    return new Promise((resolve, reject) => {
      this.refus = reject;
      setTimeout(() => {
        if (this.paused || tour !== this.tour) return;
        if (this.error || (!reglage.enLigne && !this.src.startsWith('blob:'))) { this.paused = true; reject(Object.assign(new Error('x'), { name: 'NotSupportedError' })); this.rate(); return; }
        if (reglage.fige) return;
        debut(this, nomSon(this.src)); FauxSon.vitesses.push(this.playbackRate); this.onplaying?.(); resolve();
        setTimeout(() => { if (this.paused || tour !== this.tour) return; this.paused = true; fin(this); this.onended?.(); }, reglage.dure);
      }, reglage.charge);
    });
  }
  pause() { if (this.paused) return; this.paused = true; fin(this); this.refus?.(Object.assign(new Error('coupé'), { name: 'AbortError' })); }
}
FauxSon.tous = []; FauxSon.vitesses = [];
const VOIX = ['fr-FR Thomas', 'en-GB Daniel', 'ar-SA Majed', 'pt-BR Luciana', 'pt-PT Joana', 'zh-HK Sinji', 'zh-CN Tingting']
  .map((x) => ({ lang: x.split(' ')[0], name: x.split(' ')[1], localService: true }));
const synth = {
  speaking: false, pending: false, dure: 30, liste: VOIX, getVoices() { return this.liste; }, addEventListener() {}, resume() {},
  cancel() { const u = this.u; this.u = null; this.speaking = false; fin(this); u?.onerror?.(); },
  speak(u) { this.u = u; this.speaking = true; debut(this, `tel:${u.lang}:${u.text}`); setTimeout(() => { if (this.u !== u) return; this.u = null; this.speaking = false; fin(this); u.onend?.(); }, this.dure); },
};
const ecoutes = {}; // événements de la page
globalThis.window = globalThis;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', onLine: true } });
globalThis.addEventListener = () => {}; globalThis.dispatchEvent = () => {};
globalThis.document = { addEventListener(type, f) { (ecoutes[type] ||= []).push(f); }, dispatchEvent() {}, documentElement: { lang: 'fr', dataset: {} }, querySelectorAll: () => [] };
globalThis.speechSynthesis = synth;
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
globalThis.Audio = FauxSon;
globalThis.fetch = async (url) => {
  if (!reglage.enLigne) throw new TypeError('hors ligne');
  return { ok: true, json: async () => index, arrayBuffer: async () => new TextEncoder().encode(nomSon(url)).buffer };
};
globalThis.caches = { match: async () => (reglage.copie ? new Response(new Blob(['copie'])) : undefined), has: async () => false };
const vider = () => { entendu.length = 0; deuxSons = 0; FauxSon.vitesses.length = 0; };
const parent = () => new Blob(['voix du parent'], { type: 'audio/mp4' });
const PAIN = { id: 'c-manger-pain', fr: 'Pain', ar: 'خبز' };
const LAIT = { id: 'c-boire-lait', fr: 'Lait', ar: 'حليب' };

if (MODE === 'lecteur') {
  const S = await import('../speech.js');
  const Q = await import('../modules/file-voix.js');
  const { setActiveLang, tx } = await import('../modules/section-i18n.js');
  const { setDarijaScript } = await import('../modules/languages.js');
  setActiveLang('fr');

  // 1) L'ordre : voix du parent, voix livrée, voix du téléphone ; en ligne ou non, avec ou sans voix dans le téléphone.
  await S.sayCard({ ...PAIN, audios: { fr: parent() } }, 'fr');
  await S.sayCard(PAIN, 'fr');
  await S.sayCard({ id: 'x-1', fr: 'Mot jamais enregistré' }, 'fr');
  assert.deepEqual(entendu, ['parent', 'fr/c-manger-pain', 'tel:fr-FR:Mot jamais enregistré']);
  assert.ok(FauxSon.tous.some((a) => a.src.endsWith('c-manger-pain.mp3?h=abcd1234')), 'A03-11 : un son français refait change d’adresse');
  vider(); await S.sayCard({ ...PAIN, audios: { fr: new Blob([]) } }, 'fr');
  assert.deepEqual(entendu, ['fr/c-manger-pain'], 'un enregistrement vide ne rend pas la carte muette');
  vider(); reglage.enLigne = false; reglage.copie = true; await S.sayCard(LAIT, 'fr');
  assert.deepEqual(entendu, ['parent'], 'hors ligne : la copie gardée dans le téléphone');
  vider(); reglage.copie = false; await S.sayCard(LAIT, 'fr');
  assert.deepEqual(entendu, ['tel:fr-FR:Lait'], 'hors ligne sans copie : la voix du téléphone');
  vider(); delete globalThis.speechSynthesis; await S.sayCard(LAIT, 'fr'); assert.deepEqual(entendu, []);
  globalThis.speechSynthesis = synth; reglage.enLigne = true; await S.sayCard(LAIT, 'fr');
  assert.deepEqual(entendu, ['fr/c-boire-lait'], 'aucune voix nulle part : la file n’est pas bloquée, le mot suivant est dit');
  ok('A03 — parent, puis voix livrée, puis voix du téléphone ; hors ligne et sans voix : jamais bloqué');

  // 2) Deux touchers rapides, arrêt pendant un son (A03-01, A03-02, A03-06, A03-09).
  vider(); reglage.charge = 60; reglage.copie = true;
  S.sayCard(PAIN, 'fr'); await wait(20); S.stopSpeaking(); const lait = S.sayCard(LAIT, 'fr'); await lait; await wait(120);
  assert.deepEqual([entendu, deuxSons], [['fr/c-boire-lait'], 0], 'A03-01 : le son coupé n’est pas relu par-dessus le suivant');
  reglage.charge = 5; reglage.copie = false; reglage.dure = 300; vider();
  const { primeVoice, takeVoice, hasVoice } = await import('../modules/voice-ready.js');
  const adresse = (card) => S.defaultVoiceUrl(card, 'fr');
  primeVoice(adresse(PAIN)); primeVoice(adresse(LAIT)); // les mêmes lecteurs servent à chaque toucher
  for (const card of [PAIN, LAIT, PAIN, LAIT]) { S.stopSpeaking(); S.sayCard(card, 'fr'); await wait(250); }
  await Q.attendreSilence(); assert.equal(deuxSons, 0, 'A03-02');
  vider(); const ami = S.playVoiceFile('./voix/fr/c-manger-pain.mp3'); await wait(50); S.stopSpeaking();
  assert.equal(await ami, S.COUPE, 'A03-06 : coupé n’est pas « fichier absent »');
  S.direBientot('Pain', {}, 60); S.stopSpeaking(); await wait(120); assert.equal(entendu.length, 1, 'A03-09 : la consigne d’un écran quitté');
  const pas = []; const phrase = S.sayCards([{ card: PAIN, lang: 'fr' }, { card: LAIT, lang: 'fr' }], { onStep: (i) => pas.push(i) });
  await wait(60); S.stopSpeaking(); assert.equal(await phrase, S.COUPE); assert.equal(pas.at(-1), -1, 'A03-37 : la bande s’éteint');
  reglage.dure = 40;
  ok('A03-01, 02, 06, 09, 37 — un son coupé ne revient jamais, et la suite n’est pas dite');

  // 3) Compter vite, deux syllabes pareilles (A03-18, A03-19), bravo remplacé (la suite du jeu a lieu).
  vider(); await Promise.all(['Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six'].map((n) => S.speak(`${n} test`, { lang: 'fr', garder: true })));
  assert.equal(entendu.length, 6);
  vider(); await Promise.all([S.speak('mi', { lang: 'fr', cle: '1' }), S.speak('mi', { lang: 'fr', cle: '2' }), S.speak('mi', { lang: 'fr', cle: '2' })]);
  assert.equal(entendu.length, 2);
  const ancien = Q.direDansOrdre(async () => true, { key: 'b1', bravo: true }); Q.direDansOrdre(async () => 'nouveau', { key: 'b2', bravo: true });
  assert.equal(await ancien, 'nouveau');
  for (const t of ['Bravo !', '¡Muy bien!', 'Brava, hai vinto!', 'Muito bem', 'Goed zo', 'Aferin', '真棒', 'برافو']) assert.ok(Q.estBravo(t), t);
  assert.equal(Q.estBravo('¡Va a tu jardín!'), false, 'A03-32');
  ok('A03-18, 19, 32 — compter vite, deux syllabes pareilles, bravo dans les 11 langues');

  // 4) « Plus lent » ralentit l'enregistrement, sans changer la hauteur (A03-16) ; le suivant repart normalement.
  vider(); await S.speak('Pain', { lang: 'fr', rate: 0.6 }); await S.speak('Pain', { lang: 'fr' });
  assert.deepEqual(entendu, ['fr/c-manger-pain', 'fr/c-manger-pain'], 'A03-12 : en français aussi, le mot garde sa voix');
  assert.ok(FauxSon.vitesses[0] < 0.75 && FauxSon.vitesses[1] === 1); assert.ok(FauxSon.tous.some((a) => a.preservesPitch === true));
  ok('A03-12, 16 — le même mot a la même voix partout, et « Plus lent » le ralentit');

  // 5) Un lecteur ouvert sans réseau ne reste pas cassé (A03-33).
  reglage.enLigne = false; const eau = './voix/fr/c-boire-eau.mp3'; primeVoice(eau);
  assert.equal(takeVoice(eau), null); assert.equal(hasVoice(eau), false); reglage.enLigne = true;
  vider(); await S.speak('Eau', { lang: 'fr' }); assert.deepEqual(entendu, ['fr/c-boire-eau']);
  ok('A03-33 — réseau revenu : la vraie voix, pas celle du téléphone');

  // 6) La langue de la voix (A03-30, A03-31) : le texte affiché est aussi le texte dit.
  setActiveLang('dr'); setDarijaScript('latin'); await wait(20);
  const { exTx } = await import('../modules/ex-i18n.js');
  vider(); const latin = exTx('Montre-moi', 'dr'); assert.match(latin, /[a-z]/i); await S.speak(latin);
  assert.deepEqual(entendu.filter((x) => x.startsWith('tel:fr')), [], `« ${latin} » n’est pas lu avec l’accent français`);
  assert.ok(entendu.some((x) => x.startsWith('dr/')), 'la voix Achird du même texte');
  vider(); await S.speak('1'); await S.speak('Bravo !'); assert.deepEqual(entendu, ['dr/w-nombres-un', 'dr/w-base-bravo']);
  setDarijaScript('arabe'); setActiveLang('en');
  vider(); const anglais = tx('gamesTitle', 'en'); await S.speak(anglais); await S.sayWordIn('mot-inconnu-du-lexique', 'en');
  assert.match(anglais, /^🎮 /); assert.deepEqual(entendu, [`tel:en-GB:${anglais.slice(3)}`, 'tel:fr-FR:mot-inconnu-du-lexique']);
  const { pickVoice } = await import('../modules/voix-telephone.js');
  assert.deepEqual(['pt', 'zh', 'ar', 'fr'].map((l) => pickVoice(l).name), ['Joana', 'Tingting', 'Majed', 'Thomas'], 'A03-41');
  ok('A03-30, 31, 41 — darija latine en voix darija, anglais en voix anglaise, français en voix française');

  // 7) Tracé d'une lettre arabe (A03-27), carte dont le parent a enregistré la voix (A03-36), mots entendus (A03-20), masque (A03-26).
  setActiveLang('dr');
  const { sayLetter } = await import('../modules/trace-sound.js'); vider(); sayLetter('ب'); await wait(20); await Q.attendreSilence();
  assert.deepEqual(entendu, ['dr/dit-24352f6f']);
  const { corrigerMots } = await import('../modules/mots-corriges.js');
  const coq = { id: 'w-animaux-coq', fr: 'Coq', dr: 'Dik', ar: 'ديك' };
  const corrige = (card) => corrigerMots([card]).cards[0].ar;
  assert.notEqual(corrige({ ...coq }), 'ديك'); assert.equal(corrige({ ...coq, audios: { dr: parent() } }), 'ديك');
  for (const [dit, attendu, final, oui] of [['ma', 'maman', true, false], ['achat', 'chat', true, false], ['on', 'papillon', true, false], ['maman', 'maman', false, true],
    ['je veux maman', 'maman', true, true], ['je veux maman', 'maman', false, false], ['l’eau', 'eau', true, true], ['الكورة', 'كورة', true, true]]) assert.equal(S.paroleReconnue(dit, attendu, final), oui, `${dit} / ${attendu}`);
  const { countBursts } = await import('../modules/voice-mask-data.js'); assert.equal(countBursts([0, 0.4, 0.5, 0.02, 0.3, 0.01]), 2);
  ok('A03-20, 27, 36 — nom de la lettre tracée, voix du parent respectée, un bout de mot n’est pas le mot');

  // 8) Android : une phrase qui attend son tour (0,15 s) et arrêtée ne part pas (A03-21).
  setActiveLang('fr'); Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'Android', onLine: true } });
  const A = await import('../speech.js?android'); await A.loadDefaultVoices(); synth.dure = 400; vider();
  A.speak('Première phrase', { lang: 'fr' }); await wait(60); A.stopSpeaking(); A.speak('Deuxième phrase', { lang: 'fr' }); await wait(80); A.stopSpeaking(); await wait(300);
  assert.deepEqual(entendu, ['tel:fr-FR:Première phrase']); synth.dure = 30;
  ok('A03-21 — Android : une phrase arrêtée avant de partir ne part pas');

  // Voix du parent coupée : l'adresse du son est rendue (A03-35). Application Android : un moteur de voix qui ne répond pas (A03-38).
  const rendues = []; const rendre = URL.revokeObjectURL; URL.revokeObjectURL = (u) => { rendues.push(u); rendre.call(URL, u); };
  reglage.dure = 500; const voix = S.playBlob(parent()); await wait(50); S.stopSpeaking(); await voix; URL.revokeObjectURL = rendre; reglage.dure = 40;
  assert.equal(rendues.length, 1);
  const demandes = []; delete globalThis.speechSynthesis; const minuterie = globalThis.setTimeout; globalThis.setTimeout = (f, ms = 0, ...a) => minuterie(f, ms / 50, ...a);
  globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: () => true, nativePromise: (_, quoi) => { demandes.push(quoi); return quoi === 'speak' ? new Promise(() => {}) : Promise.resolve(); } };
  await S.speak('Moteur bloqué', { lang: 'fr' }); assert.deepEqual(demandes.slice(-2), ['speak', 'stop'], 'le moteur bloqué est arrêté, le jeu continue');
  delete globalThis.Capacitor; globalThis.setTimeout = minuterie; globalThis.speechSynthesis = synth;
  ok('A03-35, 38 — voix du parent coupée bien rangée ; moteur de voix Android bloqué : la suite continue');

  // 9) Un long texte n'est pas couvert (A03-17) ; un son vraiment bloqué est coupé, puis la suite est dite. Horloge 100 fois plus rapide.
  const vrai = globalThis.setTimeout; let echeances = 0; let coupes = 0;
  globalThis.setTimeout = (f, ms = 0, ...a) => vrai(f, ms / 100, ...a);
  const F = await import('../modules/file-voix.js?rapide'); F.surSonBloque(() => { coupes += 1; });
  const long = F.direDansOrdre(async () => { for (let i = 0; i < 9; i += 1) { F.prolonger(3000); await new Promise((r) => { vrai(r, 40); }); echeances += 1; } return 'tout dit'; });
  F.direDansOrdre(async () => { assert.equal(echeances, 9, 'le mot suivant attend la fin du long texte'); });
  assert.equal(await long, 'tout dit'); await F.attendreSilence(); assert.equal(coupes, 0);
  assert.equal(await F.direDansOrdre(() => new Promise(() => {})), false); assert.equal(coupes, 1, 'son bloqué : vraiment coupé');
  assert.equal(await F.direDansOrdre(async () => 'suite'), 'suite'); globalThis.setTimeout = vrai;
  ok('A03-17 — un long texte est dit en entier ; un son bloqué ne rend pas l’application muette');
}

if (MODE === 'web') {
  // Web Audio : l'horloge du contexte n'avance que s'il est réveillé ; une source démarrée pendant le sommeil part au réveil.
  let ctx = null;
  class Source {
    constructor() { this.playbackRate = { value: 1 }; }
    connect() {} disconnect() {}
    start() { this.demarree = true; ctx.sources.add(this); if (ctx.state === 'running') this.jouer(); }
    jouer() { if (this.joue || !this.demarree) return; this.joue = true; debut(this, this.buffer.nom); setTimeout(() => { if (!this.joue || this.arret) return; fin(this); ctx.sources.delete(this); this.onended?.(); }, this.buffer.duration * 1000); }
    stop() { this.arret = true; this.demarree = false; ctx.sources.delete(this); fin(this); }
  }
  globalThis.AudioContext = class {
    constructor() { ctx = this; this.state = 'suspended'; this.sources = new Set(); this.destination = {}; this.t = 0; this.depuis = 0; this.permis = false; }
    get currentTime() { return this.t + (this.state === 'running' ? (performance.now() - this.depuis) / 1000 : 0); }
    resume() { if (!this.permis) return new Promise(() => {}); if (this.state !== 'running') { this.state = 'running'; this.depuis = performance.now(); for (const s of [...this.sources]) s.jouer(); } return Promise.resolve(); }
    dormir() { this.t = this.currentTime; this.state = 'interrupted'; this.permis = false; }
    createBufferSource() { return new Source(); }
    async decodeAudioData(bytes) { const nom = new TextDecoder().decode(bytes); if (nom === 'illisible') throw new Error('decode'); return { nom: nom.startsWith('voix du parent') ? 'parent' : nom, duration: 0.05, length: 100, numberOfChannels: 1 }; }
  };
  const V = await import('../modules/voice-audio.js');
  const S = await import('../speech.js');
  const { setActiveLang } = await import('../modules/section-i18n.js');
  assert.equal(V.canUseVoiceBuffers, true); setActiveLang('dr');
  for (const type of ['pointerdown', 'touchend', 'click']) assert.ok(ecoutes[type]?.length, `A03-05 : réveil sur ${type}`);

  await S.loadDefaultVoices(); V.sharedAudioContext(); vider();
  reglage.charge = 5; await S.speak('طواليط', { lang: 'ar' }); // rappel avant tout toucher : contexte endormi
  assert.deepEqual(entendu, ['dr/c-besoins-toilettes'], 'le lecteur habituel dit le rappel');
  ctx.permis = true; for (const f of ecoutes.click) f(); await S.sayCard(PAIN, 'dr'); await wait(80);
  assert.deepEqual([entendu.at(-1), entendu.length, deuxSons], ['dr/c-manger-pain', 2, 0], 'A03-03 : l’ancien son ne part pas au réveil');
  ok('A03-03, 05 — un son demandé pendant que l’audio dort est annulé, puis dit autrement');

  // iPhone verrouillé pendant un mot, puis rouvert : le vieux mot n'est pas redit, le suivant parle.
  vider(); ctx.dormir(); const horloge = Date.now; let saut = 0; Date.now = () => horloge() + saut;
  const vieux = S.sayCard(LAIT, 'dr'); await wait(200); saut = 60000; await vieux; Date.now = horloge;
  assert.deepEqual(entendu, [], 'au retour, un vieux mot n’est pas redit');
  ctx.permis = true; for (const f of ecoutes.click) f(); await S.sayCard(PAIN, 'dr');
  assert.deepEqual([entendu, deuxSons], [['dr/c-manger-pain'], 0]);
  ok('A03-03 — iPhone verrouillé puis rouvert : le mot suivant parle, seul');

  vider(); await S.sayCard({ ...PAIN, audios: { dr: parent() } }, 'dr');
  await S.sayCard({ ...PAIN, audios: { dr: new Blob(['illisible']) } }, 'dr');
  assert.equal(entendu[0], 'parent'); assert.equal(entendu.length, 2, 'son illisible pour Web Audio : le lecteur habituel prend la suite');
  vider(); S.sayCard(PAIN, 'dr'); await wait(15); S.stopSpeaking(); const suite = S.sayCard(LAIT, 'dr'); await suite; await wait(100);
  assert.deepEqual([entendu.at(-1), deuxSons], ['dr/c-boire-lait', 0]);

  // Micro sur iPhone (A03-04) : la session passe en « lecture et micro », et revient seulement quand le dernier micro est fermé.
  navigator.audioSession = { type: 'playback' };
  const types = [true, true, false, false, false, true].map((actif) => { V.sessionMicro(actif); return navigator.audioSession.type; });
  assert.deepEqual(types, ['play-and-record', 'play-and-record', 'play-and-record', 'playback', 'playback', 'play-and-record']);
  ok('A03-04 — le mode « micro » dure le temps de l’écoute, puis revient');
}

if (MODE === 'packs') {
  // Réglages et armoires de sons en mémoire. db.js est remplacé par un petit réglage sans IndexedDB.
  globalThis.__reglages = new Map();
  const db = `const m = globalThis.__reglages; export const getSetting = async (k) => m.get(k); export const setSetting = async (k, v) => { m.set(k, v); };
    export const updateSetting = async (k, f) => { const v = await f(m.get(k)); if (v !== undefined) m.set(k, v); return v; };`;
  const remplace = `export async function resolve(nom, ctx, suite) { return /(^|\\/)db\\.js$/.test(nom) ? { url: ${JSON.stringify(`data:text/javascript,${encodeURIComponent(db)}`)}, shortCircuit: true } : suite(nom, ctx); }`;
  register(`data:text/javascript,${encodeURIComponent(remplace)}`);
  const armoires = new Map(); let plein = false; let lent = 0;
  const abs = (r) => new URL(typeof r === 'string' ? r : r.url, 'http://localhost/').href;
  const ouvrir = (m) => ({
    keys: async () => [...m.keys()].map((url) => ({ url })), match: async (r) => m.get(abs(r))?.clone(), delete: async (r) => m.delete(abs(r)),
    put: async (r, x) => { if (plein) throw Object.assign(new Error('plein'), { name: 'QuotaExceededError' }); m.set(abs(r), x); },
  });
  globalThis.caches = { has: async (n) => armoires.has(n), open: async (n) => { await wait(lent); if (!armoires.has(n)) armoires.set(n, new Map()); return ouvrir(armoires.get(n)); }, delete: async (n) => armoires.delete(n) };
  globalThis.FileReader = class { readAsDataURL(b) { b.arrayBuffer().then((x) => { this.result = `data:;base64,${Buffer.from(x).toString('base64')}`; this.onload(); }); } };
  globalThis.fetch = async (url) => (String(url).includes('index.json')
    ? new Response(JSON.stringify({ lang: 'shi', version: 3, trial: true, source: 'mms', entries: { 'c-manger-pain': 'a', 'c-boire-eau': 'b', 'c-boire-lait': 'c' } }))
    : new Response(new Blob(['robot'], { type: 'audio/mpeg' })));
  const P = await import('../modules/voice-packs.js');
  const armoire = () => armoires.get(P.packCacheName('shi')) || new Map();
  const contenu = async () => Promise.all([...armoire().values()].map((r) => r.clone().text()));
  const fichier = (voix, plus = {}) => new File([JSON.stringify({ format: 'kalimati-voicepack-v1', lang: 'shi', ...plus, voices: Object.fromEntries(voix.map(([id, texte, mime]) => [id, { mime, dataBase64: Buffer.from(texte).toString('base64') }])) })], 'x.json');

  await P.importDouarVoicePack(fichier([['c-manger-pain', 'humaine', 'audio/mp4'], ['c-boire-eau', 'humaine', 'audio/mp4']]));
  plein = true; await assert.rejects(P.downloadAmazighVoicePack('shi'), /pleine/i); plein = false;
  assert.deepEqual(await contenu(), ['humaine', 'humaine'], 'A03-23 : mémoire pleine, les voix humaines restent');
  assert.equal((await P.getInstalledVoicePacks()).shi?.source, 'douar');
  await P.downloadAmazighVoicePack('shi');
  assert.deepEqual((await contenu()).sort(), ['humaine', 'humaine', 'robot'], 'une mise à jour réussie ne remplace pas une voix humaine');
  ok('A03-23 — mémoire pleine ou mise à jour : les voix humaines restent');

  const partage = JSON.parse(await (await P.exportDouarVoicePack('shi')).file.text());
  assert.deepEqual(Object.keys(partage.voices).sort(), ['c-boire-eau', 'c-manger-pain'], 'A03-24 : la voix de robot n’est pas partagée');
  await P.importDouarVoicePack(fichier([['c-manger-pain', 'vieux robot', 'audio/mpeg'], ['c-boire-lait', 'humaine', 'audio/mp4']]));
  assert.deepEqual(await contenu(), ['humaine', 'humaine', 'humaine'], 'un robot d’un ancien fichier ne prend pas la place d’une voix humaine');
  ok('A03-24 — « Voix du Douar » : seulement des voix d’adultes');

  // Premier mot amazigh touché (A03-22) : les voix pas encore en mémoire sont attendues.
  const S = await import('../speech.js'); await P.loadAmazighVoices('fr'); lent = 80; vider();
  await S.sayCard(PAIN, 'shi'); assert.deepEqual(entendu, ['parent'], 'le premier toucher parle');
  vider(); await S.sayCard({ id: 'c-sans-voix', fr: 'Zut' }, 'shi'); assert.deepEqual(entendu, [], 'jamais l’amazigh lu par la voix du téléphone');
  ok('A03-22 — le premier mot amazigh parle dès le premier toucher');
}
process.exit(0);
