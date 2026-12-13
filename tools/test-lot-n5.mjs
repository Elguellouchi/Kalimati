#!/usr/bin/env node
/**
 * Lot N5 (Mode Équipe) — preuves automatiques côté Node.
 *
 * (a) « Effacer le relais serveur » remet la configuration de relais à vide et le mode réseau
 *     à « clinic », sans jamais lire ni écrire une carte, un essai, une photo ou une voix.
 * (b) La clé familiale ne sort jamais : ni dans le paquet clair de synchro, ni dans une URL ou
 *     un corps HTTP, ni dans un OBF, un lien de partage, un QR, une sauvegarde ou le journal.
 * (c) L'effacement demande deux touchers : un toucher seul n'efface rien.
 * (d) Le module est précaché (hors ligne) et ce test est branché sur « npm test ».
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const ok = (message) => console.log(`✓ ${message}`);

// Une clé qui ne ressemble à rien d'autre : si elle apparaît, c'est une fuite.
const FAMILY_KEY = 'KALI-SYNC-N5TEST-FUITE-9876';

// util.js et error-log.js protègent les prototypes DOM au chargement : bases minimales sous Node.
for (const name of ['Element', 'DocumentFragment', 'Document']) if (!globalThis[name]) globalThis[name] = class {};
if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {},
    removeEventListener() {},
  };
}
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(new Uint8Array(buffer)).toString('base64')}`;
        if (this.onload) this.onload();
      }).catch((error) => { this.error = error; if (this.onerror) this.onerror(); });
    }
  };
}

// ---------- (c) Deux touchers, jamais un seul ----------
const { RELAY_ARM_WINDOW_MS, RELAY_SETTING_KEYS, eraseServerRelay, relayEraseConfirmation, relayResetPatch } = await load('modules/relay-erase.js');

assert.ok(RELAY_ARM_WINDOW_MS >= 3000 && RELAY_ARM_WINDOW_MS <= 15000,
  `fenêtre d'armement courte et utilisable (${RELAY_ARM_WINDOW_MS} ms)`);

const premierToucher = relayEraseConfirmation({}, { now: 1000 });
assert.equal(premierToucher.confirm, false, 'le premier toucher n’efface rien : il arme');
assert.equal(premierToucher.armedAt, 1000, 'le premier toucher retient l’heure d’armement');

const deuxiemeToucher = relayEraseConfirmation({ armedAt: premierToucher.armedAt }, { now: 3200 });
assert.equal(deuxiemeToucher.confirm, true, 'le deuxième toucher, dans la fenêtre, confirme');
assert.equal(deuxiemeToucher.armedAt, 0, 'après confirmation, l’armement retombe');

const tropTard = relayEraseConfirmation({ armedAt: 1000 }, { now: 1000 + RELAY_ARM_WINDOW_MS + 1 });
assert.equal(tropTard.confirm, false, 'un toucher trop tardif réarme au lieu d’effacer');
assert.equal(tropTard.armedAt, 1000 + RELAY_ARM_WINDOW_MS + 1);

const horlogeQuiRecule = relayEraseConfirmation({ armedAt: 1000 }, { now: 400 });
assert.equal(horlogeQuiRecule.confirm, false, 'une horloge qui recule ne confirme jamais');

const justeALaFin = relayEraseConfirmation({ armedAt: 1000 }, { now: 1000 + RELAY_ARM_WINDOW_MS });
assert.equal(justeALaFin.confirm, true, 'la fin de fenêtre reste acceptée');
ok('deux touchers : le premier arme, le second confirme, un toucher seul n’efface rien');

// ---------- (a) Effacement : réglages de relais à vide, mode clinique ----------
function makeStore(initial = {}) {
  const data = new Map(Object.entries(initial));
  const order = [];
  const interdits = [];
  const store = {
    getSetting: async (key) => data.get(key),
    setSetting: async (key, value) => { data.set(key, value); order.push(`set:${key}`); },
  };
  // Aucun store de données de l'enfant ne doit être appelé pendant l'effacement.
  for (const name of ['getAllCards', 'putCards', 'putCard', 'getAllTrials', 'putTrials', 'getAllVisualOverrides', 'getAllRecordings', 'getRecordingsOf']) {
    store[name] = async () => { interdits.push(name); throw new Error(`appel interdit pendant l’effacement : ${name}`); };
  }
  return { store, data, order, interdits };
}

const rempli = makeStore({
  cloudSyncConfig: { supabaseUrl: 'https://relais.exemple', supabaseAnonKey: 'sb_publishable_x', familyKey: FAMILY_KEY, autoSyncWifi: true, includeMedia: true },
  cloudSyncLastState: { lastSyncAt: 1700000000000, roomHash: 'abc123def456', authorRole: 'Parent', trialsAdded: 3 },
  familyAesKey: FAMILY_KEY,
  supabaseConfig: { url: 'https://relais.exemple', anonKey: 'sb_publishable_x' },
  networkMode: 'team',
});

const rapport = await eraseServerRelay({
  store: rempli.store,
  applyStrictClinicalMode: async () => { rempli.order.push('strict'); },
  now: 2000,
});

assert.equal(rapport.ok, true, 'l’effacement se termine sans échec');
assert.equal(rapport.strictMode, 'applied', 'le retour au Socle clinique est bien demandé');
assert.equal(rapport.networkMode, 'clinic', 'l’effacement annonce le mode clinique');
assert.equal(rempli.order[0], 'strict', 'le mode strict passe avant la remise à zéro des réglages');
assert.deepEqual(rempli.interdits, [], 'aucune carte, aucun essai, aucune photo, aucune voix n’est touché');

const configApres = rempli.data.get(RELAY_SETTING_KEYS.config);
assert.equal(String(configApres.familyKey), '', 'la clé familiale enregistrée dans la configuration est vidée');
assert.equal(String(configApres.supabaseUrl), '', 'l’adresse du relais est vidée');
assert.equal(String(configApres.supabaseAnonKey), '', 'la clé publique du relais est vidée');
assert.equal(configApres.autoSyncWifi, false, 'la synchro automatique reste coupée');
assert.equal(rempli.data.get(RELAY_SETTING_KEYS.lastState), null, 'le dernier envoi et le salon sont effacés');
assert.equal(rempli.data.get(RELAY_SETTING_KEYS.familyKey), '', 'la clé familiale gardée à part est oubliée');
assert.equal(rempli.data.get(RELAY_SETTING_KEYS.relayServer), null, 'le serveur de relais enregistré est effacé');
assert.equal(rempli.data.get(RELAY_SETTING_KEYS.networkMode), 'clinic', 'networkMode revient à clinic');
assert.deepEqual([...rapport.cleared].sort(), Object.keys(RELAY_SETTING_KEYS).map((k) => RELAY_SETTING_KEYS[k]).sort(),
  'les cinq réglages de relais sont traités');
assert.equal(JSON.stringify([...rempli.data.values()]).includes(FAMILY_KEY), false,
  'après effacement, l’ancienne clé familiale n’existe plus nulle part dans les réglages');
assert.equal(relayResetPatch()[RELAY_SETTING_KEYS.familyKey], '', 'la remise à zéro ne réinjecte jamais de clé');
ok('effacement : relais vidé, mode clinique, salon oublié, aucune donnée de l’enfant touchée');

// Un réglage qui refuse de s'écrire ne bloque pas les autres, et l'échec est signalé.
const resistant = makeStore({ familyAesKey: FAMILY_KEY, networkMode: 'team' });
const setOriginal = resistant.store.setSetting;
resistant.store.setSetting = async (key, value) => {
  if (key === RELAY_SETTING_KEYS.familyKey) throw Object.assign(new Error('refus'), { name: 'QuotaExceededError' });
  return setOriginal(key, value);
};
const rapportPartiel = await eraseServerRelay({ store: resistant.store, applyStrictClinicalMode: async () => {}, now: 3000 });
assert.equal(rapportPartiel.ok, false, 'un réglage refusé rend l’effacement incomplet');
assert.deepEqual(rapportPartiel.failed, [RELAY_SETTING_KEYS.familyKey], 'le réglage refusé est nommé');
assert.equal(resistant.data.get(RELAY_SETTING_KEYS.networkMode), 'clinic', 'les autres réglages sont quand même effacés');
ok('un réglage qui refuse de s’écrire n’empêche pas le retour au Socle clinique');

// ---------- (b1) La clé familiale n'est jamais dans le paquet clair ----------
const cloudSource = read('modules/cloud-sync.js');
assert.match(cloudSource, /const SYNC_SETTINGS_KEY = 'cloudSyncConfig';/, 'la clé de réglage de la synchro n’a pas changé');
assert.match(cloudSource, /export const LAST_SYNC_KEY = 'cloudSyncLastState';/, 'la clé du dernier envoi n’a pas changé');
const partages = /const SHARED_SETTING_KEYS = \[([\s\S]*?)\];/.exec(cloudSource);
assert.ok(partages, 'la liste des réglages partagés est lisible');
for (const interdit of ['familyAesKey', 'cloudSyncConfig', 'cloudSyncLastState', 'supabaseConfig', 'familyKey']) {
  assert.equal(partages[1].includes(interdit), false, `la synchro ne partage jamais « ${interdit} »`);
}
assert.match(cloudSource, /const roomHash = await sha256Hex\(`kalimati-room-v1:\$\{cfg\.familyKey\.trim\(\)\}`\)/,
  'le salon reste une empreinte SHA-256 de la clé, jamais la clé');
assert.match(cloudSource, /const writeToken = await sha256Hex\(`kalimati-relay-write-v1:\$\{cfg\.familyKey\.trim\(\)\}`\)/,
  'le jeton d’écriture reste une empreinte SHA-256 de la clé');

// Chargement de cloud-sync.js sous Node avec un faux téléphone et un faux serveur :
// tout ce qui part réellement sur le réseau est inspecté.
const photo = new Blob([new Uint8Array([0xFF, 0xD8, 0xFF, 7, 7, 7])], { type: 'image/jpeg' });
const settings = new Map([
  ['familyAesKey', FAMILY_KEY],
  ['cloudSyncConfig', { supabaseUrl: 'https://relais.exemple', supabaseAnonKey: 'sb_publishable_x', familyKey: FAMILY_KEY, autoSyncWifi: true, includeMedia: false }],
  ['supabaseConfig', { url: 'https://relais.exemple', anonKey: 'sb_publishable_x' }],
]);
const fakeDb = {
  getSetting: async (key) => (settings.has(key) ? settings.get(key) : undefined),
  setSetting: async (key, value) => { settings.set(key, value); },
  getAllCards: async () => [{ id: 'c-n5-1', wordId: 'w-n5-1', cat: 'base', fr: 'Bonjour', positions: { 3: { row: 1, col: 1 } }, photo }],
  getAllTrials: async () => [],
  getAllAbcLogs: async () => [],
  getAllOrthoLogs: async () => [],
  getAllScheduleLogs: async () => [],
  getAllVisualOverrides: async () => [],
  getScheduleConfig: async () => null,
};
const requests = [];
const jsonResponse = (data, status = 200) => ({ ok: status < 400, status, json: async () => data, text: async () => JSON.stringify(data) });
async function fakeFetch(url, options = {}) {
  requests.push({ url: String(url), options });
  if (String(url).includes('kalimati_relay_put')) return jsonResponse(null);
  return jsonResponse([]);
}
const context = {
  db: fakeDb,
  KalimatiStorage: { isTrial: () => false },
  isTeamMode: () => true,
  requireTeamMode: () => {},
  logDiagnostic: () => {},
  profile: {},
  clinic: { intervenant: 'Parent' },
  navigator: { onLine: true },
  location: { pathname: '/', search: '', hash: '', origin: 'http://127.0.0.1' },
  fetch: fakeFetch,
  AbortController: globalThis.AbortController,
  crypto: globalThis.crypto,
  TextEncoder,
  TextDecoder,
  Uint8Array,
  Blob,
  URL,
  btoa,
  atob,
  setTimeout,
  clearTimeout,
  h: () => null,
  btn: () => null,
  dayKey: () => '2026-12-03',
  percent: () => 0,
  isNewer: () => false,
  mergeCardLayout: (local) => local,
  mergeLexicalCard: () => null,
  sanitizeLexiconMetadata: () => null,
  blobToDataUrl: async (blob) => `data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`,
  dataUrlToBlob: async () => photo,
};
context.window = context;
vm.createContext(context);
vm.runInContext(cloudSource.replace(/^import .*;$/gm, '').replace(/^export /gm, ''), context);

const paquetClair = await context.buildLocalSyncPayload({ includeMedia: false });
assert.equal(JSON.stringify(paquetClair).includes(FAMILY_KEY), false,
  'le paquet clair de synchro ne contient jamais la clé familiale');
assert.equal(Object.hasOwn(paquetClair, 'familyKey'), false, 'aucun champ familyKey dans le paquet clair');
assert.equal(Object.hasOwn(paquetClair.settings || {}, 'familyAesKey'), false, 'les réglages partagés excluent familyAesKey');

await context.syncNowWithTeam({ includeMedia: false });
assert.ok(requests.length >= 2, 'au moins une lecture et une écriture sont passées par fetch');
for (const request of requests) {
  assert.equal(request.url.includes(FAMILY_KEY), false, `aucune URL ne contient la clé familiale (${request.url})`);
  assert.equal(String(request.options && request.options.body || '').includes(FAMILY_KEY), false,
    'aucun corps HTTP ne contient la clé familiale');
  assert.equal(String(JSON.stringify(request.options && request.options.headers || {})).includes(FAMILY_KEY), false,
    'aucun en-tête HTTP ne contient la clé familiale');
}
const envoi = requests.find((request) => request.url.includes('kalimati_relay_put'));
const corps = JSON.parse(envoi.options.body);
assert.ok(corps.p_bundle && corps.p_bundle.ciphertext, 'seul un paquet chiffré part');
const dechiffre = await context.decryptSyncBundle(corps.p_bundle, FAMILY_KEY);
assert.equal(Object.hasOwn(dechiffre, 'familyKey'), false, 'le paquet chiffré ne embarque pas la clé');
ok('synchro : la clé familiale reste sur le téléphone (empreinte de salon et jeton seulement)');

// ---------- (b2) Ni dans un OBF, un lien de partage ni un QR ----------
const { buildObfBoard, serializeObf } = await load('modules/obf.js');
const { buildShareLink, shareableStructure } = await load('modules/share-link.js');
const { buildQrParts } = await load('modules/qr-transfer.js');

for (const rel of ['modules/obf.js', 'modules/share-link.js', 'modules/qr-transfer.js']) {
  const source = read(rel);
  for (const interdit of ['familyAesKey', 'cloudSyncConfig', 'cloudSyncLastState', 'cloud-sync.js', 'fetch(']) {
    assert.equal(source.includes(interdit), false, `${rel} ne touche jamais à « ${interdit} »`);
  }
}

// Les cartes portent volontairement un champ famille : aucun export ne doit le lire.
const cartes = [{
  id: 'c-n5-2', wordId: 'w-n5-2', cat: 'base', fr: 'Manger', gridRow: 1, gridCol: 1,
  positions: { 2: { row: 1, col: 1 }, 3: { row: 1, col: 1 }, 4: { row: 1, col: 1 } },
  visualKey: 'mulberry:manger',
  familyKey: FAMILY_KEY, familyAesKey: FAMILY_KEY, cloudSyncConfig: { familyKey: FAMILY_KEY },
  photo: 'data:image/jpeg;base64,AAAA', audios: { fr: 'data:audio/mpeg;base64,BBBB' },
}];

const board = await buildObfBoard({ id: 'n5', name: 'Manger', cards: cartes, imageFor: async () => null });
const obf = serializeObf(board.board, board.images, { embedImages: false });
assert.equal(obf.includes(FAMILY_KEY), false, 'un OBF ne contient jamais la clé familiale');

const lien = buildShareLink(shareableStructure({ cols: 3, cards: cartes }));
assert.equal(lien.includes(FAMILY_KEY), false, 'un lien de partage ne contient jamais la clé familiale');

const qr = await buildQrParts({ cols: 3, cards: cartes });
assert.equal([...qr.parts].join('').includes(FAMILY_KEY), false, 'un transfert QR ne contient jamais la clé familiale');
ok('OBF, lien de partage et QR : la clé familiale n’y entre jamais');

// ---------- (b3) Ni dans une sauvegarde ----------
const { buildBackupFile } = await load('backup.js');
// Les cartes réelles ne portent aucun champ de relais : on n'en met pas ici.
const cartesSimples = [{ id: 'c-n5-3', wordId: 'w-n5-3', cat: 'base', fr: 'Manger', gridRow: 1, gridCol: 1 }];
const fichier = await buildBackupFile({
  cards: cartesSimples,
  includeMedia: false,
  settings: {
    lang: 'fr',
    familyAesKey: FAMILY_KEY,
    cloudSyncConfig: { familyKey: FAMILY_KEY, supabaseUrl: 'https://relais.exemple' },
    cloudSyncLastState: { roomHash: 'abc123def456' },
    supabaseConfig: { url: 'https://relais.exemple', anonKey: 'sb_publishable_x' },
  },
});
const texteSauvegarde = await fichier.text();
assert.equal(texteSauvegarde.includes(FAMILY_KEY), false, 'une sauvegarde ne contient jamais la clé familiale');
assert.equal(texteSauvegarde.includes('abc123def456'), false, 'une sauvegarde ne contient jamais le salon');
ok('sauvegarde : ni clé familiale, ni salon dans le fichier exporté');

// ---------- (b4) Ni dans le journal d'erreurs ----------
const { sanitizeLogEntry, sanitizeText } = await load('modules/error-log.js');
assert.equal(sanitizeText(`échec de synchro avec ${FAMILY_KEY}`).includes(FAMILY_KEY), false,
  'le journal efface une clé familiale recopiée dans un message');
const entree = sanitizeLogEntry({ type: 'JS_RUNTIME', detail: `refus ${FAMILY_KEY}`, module: `modules/${FAMILY_KEY}/x.js` });
assert.equal(JSON.stringify(entree).includes(FAMILY_KEY), false, 'aucune entrée de journal ne garde la clé familiale');
ok('journal d’erreurs : une clé familiale est remplacée, jamais conservée');

// ---------- (d) Précache, câblage de l'écran et npm test ----------
const sw = read('sw.js');
const filesLiteral = /const FILES = (\[[\s\S]*?\]);/.exec(sw);
assert.ok(filesLiteral, 'liste FILES introuvable dans sw.js');
const precache = Function(`return ${filesLiteral[1]}`)();
assert.equal(precache.filter((file) => file === './modules/relay-erase.js').length, 1,
  'modules/relay-erase.js est précaché une seule fois (zéro doublon)');

const ecran = read('modules/network-screen.js');
assert.match(ecran, /import \{ RELAY_ARM_WINDOW_MS, eraseServerRelay, relayEraseConfirmation \} from '\.\/relay-erase\.js';/,
  'l’écran Réseau importe la logique testable de relay-erase.js');
assert.match(ecran, /const decision = relayEraseConfirmation\(\{ armedAt \}\);/, 'l’écran passe par la machine à deux temps');
assert.match(ecran, /if \(!decision\.confirm\) \{ armer\(decision\.armedAt\); return; \}/,
  'l’écran n’efface que si la décision pure confirme');
// Les deux boutons passent par le même gestionnaire : aucun bouton n'appelle l'effacement directement.
assert.equal((ecran.match(/onclick: \(\) => onEraseTap\(\)/g) || []).length, 2,
  'le bouton d’armement et le bouton de confirmation passent par les deux temps');
assert.equal(ecran.includes('onclick: () => eraseRelay()'), false, 'aucun bouton n’efface au premier toucher');
const debutDeclaration = ecran.indexOf('function onEraseTap()');
const finDeclaration = ecran.indexOf("return h('section', { class: 'pro-card net-relay' }", debutDeclaration);
assert.ok(debutDeclaration > 0 && finDeclaration > debutDeclaration, 'le gestionnaire des deux touchers est lisible');
const corpsGestionnaire = ecran.slice(debutDeclaration, finDeclaration);
assert.ok(corpsGestionnaire.indexOf('decision.confirm') < corpsGestionnaire.indexOf('eraseRelay()'),
  'la confirmation est vérifiée avant tout effacement');
for (const libelle of ['Effacer le relais serveur', 'Oui, effacer le relais', 'Annuler']) {
  assert.ok(ecran.includes(libelle), `l’écran Réseau affiche « ${libelle} »`);
}
assert.match(ecran, /role: 'status', 'aria-live': 'polite'/, 'le message de l’effacement reste annoncé aux lecteurs d’écran');
assert.equal(ecran.includes('fetch('), false, 'l’écran Réseau n’émet aucune requête');
assert.equal(read('modules/relay-erase.js').includes('fetch('), false, 'l’effacement n’émet aucune requête');

const pkg = JSON.parse(read('package.json'));
assert.ok(String(pkg.scripts.test).includes('tools/test-lot-n5.mjs'), 'npm test lance tools/test-lot-n5.mjs');
ok('précache, câblage de l’écran et branchement npm test vérifiés');

console.log('✅ Lot N5 : effacement du relais en deux touchers, clé familiale gardée dans le téléphone.');
