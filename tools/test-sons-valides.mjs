// test-sons-valides.mjs — 11.07 : les sons qu'Aziz a écoutés et acceptés sont livrés à l'octet près.
// En 11.06, une étape automatique avait changé leur volume et les avait compressés une deuxième fois. Personne ne l'avait vu.
// tools/sons-valides.json = { id: [texte, empreinte sha256 du fichier accepté] }. On n'y ajoute un son qu'après l'accord d'Aziz, et on n'y
// change jamais une empreinte pour faire passer ce contrôle. Usage : node tools/test-sons-valides.mjs [dossier de l'application]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const racine = process.argv[2] ? pathToFileURL(`${process.argv[2].replace(/\/$/, '')}/`) : new URL('../', import.meta.url);
const lire = (p, sorte) => readFileSync(new URL(p, racine), sorte);
const ok = (m) => console.log(`✓ ${m}`);
const VALIDES = Object.entries(JSON.parse(readFileSync(new URL('./sons-valides.json', import.meta.url), 'utf8'))).map(([id, [texte, empreinte]]) => ({ id, texte, empreinte }));
const index = JSON.parse(lire('voix/index.json', 'utf8'));
const memoire = new Map();
const empreinteDe = (id) => { if (!memoire.has(id)) memoire.set(id, createHash('sha256').update(lire(`voix/dr/${id}.mp3`)).digest('hex')); return memoire.get(id); };
// Même mot = mêmes lettres, sans les voyelles, la ponctuation ni les variantes du alif et du ya : la règle de speech.js (looseText).
const nu = (t) => String(t).replace(/[\u064B-\u0652\u0640]/g, '');
// Une syllabe courte écrite avec sa voyelle (« مَـ », « مِـ ») n'est que son propre son : ni celui de la lettre, ni celui d'une autre voyelle (Lot AJ).
const syllabe = (t) => nu(t).trim().length <= 2 && /[\u064B-\u0652]/.test(t);
const mot = (t) => (syllabe(t) ? String(t).replace(/\u0640/g, '').trim() : nu(t).replace(/[.,!?:;«»…،؛؟"]/g, ' ').replace(/\s+/g, ' ').trim()
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي'));

// 1) Chaque son accepté est le fichier accepté, avec son texte, et l'application le demande par sa bonne adresse.
assert.ok(VALIDES.length >= 1037, `${VALIDES.length} sons acceptés : la liste ne raccourcit jamais`);
const changes = VALIDES.filter(({ id, empreinte }) => empreinteDe(id) !== empreinte);
const textes = VALIDES.filter(({ id, texte }) => index.dr[id] !== texte);
const adresses = VALIDES.filter(({ id, empreinte }) => index.h[id] !== empreinte.slice(0, 8));

// 11.07 (Aziz, 23/12, mots 1 et 5) : deux mots s'écrivent pareil et se disent autrement. « Un son pour chaque carte : « jeddi » pour papi, « jdi »
// pour le chevreau » ; « « ch3er » pour les cheveux, « chi3r » pour la poésie ». Ces deux sons-là, sur ces deux cartes-là, et rien d'autre :
// ils ne sont jamais joués pour le mot seul (contrôlé plus bas), qui garde le son de Papi et celui des cheveux.
const SON_DE_SA_CARTE = { 'w-animaux-chevreau': 'جدي', 'w-ecole-poesie': 'شعر' };
const deSaCarte = ([id, texte]) => Object.hasOwn(SON_DE_SA_CARTE, id) && SON_DE_SA_CARTE[id] === texte;

// 2) Un mot accepté n'a jamais, ailleurs dans l'application, un autre son qui n'a pas été accepté.
const acceptes = new Map();
for (const { id, texte, empreinte } of VALIDES) if (!deSaCarte([id, texte])) acceptes.set(mot(texte), (acceptes.get(mot(texte)) || new Set()).add(empreinte));
const autres = Object.entries(index.dr).filter((son) => !deSaCarte(son)).filter(([id, texte]) => acceptes.has(mot(texte)) && !acceptes.get(mot(texte)).has(empreinteDe(id)));
console.log(`${changes.length} sons acceptés modifiés, ${textes.length} textes différents, ${adresses.length} adresses fausses, ${autres.length} mots acceptés avec un autre son`);
assert.deepEqual([changes, textes, autres].map((x) => x.slice(0, 5).map((y) => y.id || y[0])), [[], [], []], 'sons acceptés par Aziz : à remettre à l’octet près (copies : dossier voix-validees)');
assert.deepEqual(adresses.map((x) => x.id), [], 'node tools/empreintes-voix.mjs');
ok(`${VALIDES.length} sons acceptés par Aziz, livrés à l'octet près`);
ok(`${acceptes.size} mots acceptés : aucun autre son dans l'application`);

// 3) La vraie application, un mot après l'autre : par la carte, et par le texte seul (jeu, consigne, liste).
globalThis.window = globalThis; globalThis.addEventListener = () => {}; globalThis.dispatchEvent = () => {};
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', onLine: true } });
globalThis.document = { addEventListener() {}, dispatchEvent() {}, documentElement: { lang: 'ar', dataset: {} }, querySelectorAll: () => [] };
globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
const joues = []; const armoire = new Map(); let lecteurMarche = true;
globalThis.Audio = class {
  constructor(src) { this.src = src; this.currentTime = 0; }
  addEventListener() {} removeAttribute() {} load() {} pause() {}
  play() {
    if (this.src.startsWith('blob:')) { this.onplaying?.(); setTimeout(() => this.onended?.(), 0); return Promise.resolve(); }
    if (!lecteurMarche) return Promise.reject(Object.assign(new Error('x'), { name: 'NotSupportedError' }));
    joues.push(this.src); this.onplaying?.(); setTimeout(() => this.onended?.(), 0); return Promise.resolve();
  }
};
globalThis.fetch = async (url) => { if (/index\.json/.test(url)) return { ok: true, json: async () => index }; throw new TypeError('réseau'); };
const court = (x) => x.split('?')[0];
globalThis.caches = {
  has: async () => false,
  match: async (url, { ignoreSearch = false } = {}) => {
    const trouve = [...armoire].find(([cle]) => (ignoreSearch ? court(cle) === court(url) : cle === url));
    if (trouve) joues.push(trouve[1]);
    return trouve ? new Response(new Blob(['son'])) : undefined;
  },
};
const S = await import(new URL('speech.js', racine));
const { setActiveLang } = await import(new URL('modules/section-i18n.js', racine));
setActiveLang('dr'); await S.loadDefaultVoices();
const lu = (url) => { const m = /\/voix\/dr\/(.+)\.mp3\?h=(\w+)$/.exec(url || ''); return m && index.h[decodeURIComponent(m[1])] === m[2] ? empreinteDe(decodeURIComponent(m[1])) : null; };
// Quatre mots ont plusieurs cartes, et Aziz a accepté un son pour chacune : chaque carte garde le sien, le mot seul prend celui de la carte
// de départ. Liste fermée : tout autre mot a un seul son, partout.
const PLUSIEURS_CARTES = ['ننعس', 'شنو هادا', 'فين', 'گاطو'];
let demandes = 0;
for (const { id, texte, empreinte } of VALIDES) {
  const reserve = deSaCarte([id, texte]); // chevreau, poésie : accepté pour cette carte seulement
  const permis = reserve ? new Set([empreinte]) : acceptes.get(mot(texte)); const entendus = [];
  // La carte elle-même, une autre carte avec le même mot, et le mot seul (jeu, consigne, routine, phrase).
  const facons = [() => S.sayCard({ id, fr: 'x', ar: texte, audios: {} }, 'dr'), () => S.sayCard({ id: 'mot-ajoute', fr: 'x', ar: texte, audios: {} }, 'dr'), () => S.speak(texte, { lang: 'ar' })];
  for (const dire of reserve ? facons.slice(0, 1) : facons) {
    joues.length = 0; await dire(); demandes += 1;
    assert.equal(joues.length, 1, `« ${texte} » (${id}) : ${joues.length} sons joués`);
    entendus.push(lu(joues[0])); assert.ok(permis.has(entendus.at(-1)), `« ${texte} » (${id}) joue ${joues[0]}, jamais accepté`);
  }
  assert.equal(entendus[0], empreinte, `carte ${id} : le son accepté pour elle`);
  if (!PLUSIEURS_CARTES.includes(mot(texte))) assert.equal(new Set(entendus).size, 1, `« ${texte} » : un seul son, partout`);
}
ok(`${demandes} mots demandés à l'application (carte, autre carte, mot seul) : chaque fois un son accepté, le même partout (${PLUSIEURS_CARTES.length} mots ont un son accepté par carte)`);
const plusieurs = Object.entries(index.dr).filter(([id, texte]) => lu(S.defaultVoiceUrl({ id, ar: texte }, 'dr')) !== lu(S.defaultVoiceUrl({ id: 'mot-ajoute', ar: texte }, 'dr')));
assert.deepEqual(plusieurs.filter((son) => !PLUSIEURS_CARTES.includes(mot(son[1])) && !deSaCarte(son)), [], 'un mot écrit pareil a un seul son, sur sa carte et ailleurs');
// Le mot seul, et toute autre carte, ne jouent jamais le son du chevreau ni celui de la poésie.
for (const [id, texte] of Object.entries(SON_DE_SA_CARTE)) {
  const adresses = [{ id: 'mot-ajoute', ar: texte }, { id: 'c-personnes-papi', ar: texte }, { id: 'jeu-cheveux', ar: texte }].map((card) => S.defaultVoiceUrl(card, 'dr'));
  assert.ok(adresses.every((x) => x && !x.includes(id)), `« ${texte} » seul joue le son réservé à ${id}`);
}
// Une lettre seule ne prend jamais le son d'une syllabe, ni l'inverse (10e passage : « مَـ » et « مِـ » acceptées toutes les deux).
const syllabes = VALIDES.filter(({ texte }) => syllabe(texte)); assert.ok(syllabes.length >= 7, `${syllabes.length} syllabes acceptées`);
for (const { id, texte } of syllabes) {
  const [avec, sans] = [texte, nu(texte)].map((ar) => S.defaultVoiceUrl({ id: 'mot-ajoute', ar }, 'dr'));
  assert.ok(avec?.includes(id), `« ${texte} » joue ${avec}`); assert.ok(!sans?.includes(id), `« ${sans} » joue le son de la syllabe ${texte}`);
}
ok(`${syllabes.length} syllabes acceptées : jamais le son d'une autre voyelle, ni celui de la lettre seule`);
ok(`${Object.keys(index.dr).length} sons darija de l'application : aucun autre mot n'a deux sons`);

// 4) Après une mise à jour, l'ancien son du même mot peut rester un moment dans le téléphone. Il n'est jamais joué, même sans internet.
lecteurMarche = false;
const { id, texte } = VALIDES[0]; const adresse = S.defaultVoiceUrl({ id, ar: texte }, 'dr');
const rejouer = async (enLigne) => { joues.length = 0; navigator.onLine = enLigne; await S.sayCard({ id, fr: 'x', ar: texte, audios: {} }, 'dr'); return [...joues]; };
armoire.set(adresse.replace(/h=\w+/, 'h=00000000'), 'ancien');
assert.deepEqual([await rejouer(true), await rejouer(false)], [[], []], 'jamais l’ancien son');
armoire.set(adresse, 'bon');
assert.deepEqual([await rejouer(true), await rejouer(false)], [['bon'], ['bon']], 'le bon son, relu depuis le téléphone');
// La même règle dans sw.js, le fichier qui répond à la place du site : les deux réponses de secours passent par otherCopy.
const sw = lire('sw.js', 'utf8'); const secours = sw.slice(sw.indexOf('async function otherCopy('), sw.indexOf('async function rangeFromCache('));
const { otherCopy } = new Function('caches', `${secours}; return { otherCopy };`)({ match: async (url, { ignoreSearch }) => (ignoreSearch ? 'ancien' : undefined) });
assert.deepEqual([await otherCopy('https://x/voix/dr/a.mp3?h=12345678'), await otherCopy('https://x/icons/a.png?v=1')], [null, 'ancien']);
assert.equal(sw.split('ignoreSearch: true').length, 2, 'sw.js : une seule réponse de secours, dans otherCopy');
ok('un ancien son gardé dans le téléphone ne prend jamais la place du son accepté');
process.exit(0);
