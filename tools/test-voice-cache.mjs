import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

assert.ok(fs.existsSync(path.join(ROOT, 'modules/voice-cache.js')), 'modules/voice-cache.js doit exister');

const storageSource = read('modules/storage.js');
const voiceSource = read('modules/voice-cache.js');
const profilesSource = read('modules/child-profiles.js');
const voicePacks = read('modules/voice-packs.js');
const admin = read('modules/admin-beta.js');
const appAddress = read('modules/app-address.js');
const sw = read('sw.js');

function load(pathname, origin) {
  const memory = new Map();
  const context = {
    location: origin ? { pathname, origin } : { pathname },
    localStorage: {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => memory.set(key, String(value)),
      removeItem: (key) => memory.delete(key),
    },
  };
  context.globalThis = context;
  vm.runInNewContext(storageSource, context);
  vm.runInNewContext(`${voiceSource.replace(/^import .*$/gm, '').replace(/^export /gm, '')}\nglobalThis.voiceCachePrefix = voiceCachePrefix;`, context);
  vm.runInNewContext(`${profilesSource.replace(/^import .*$/gm, '').replace(/^export /gm, '')}\nglobalThis.testProfiles = { perChildKey };`, context);
  vm.runInNewContext(`${voicePacks.replace(/^import .*$/gm, '').replace(/^export /gm, '')}\nglobalThis.testVoices = { VOICE_CACHE_PREFIX, packCacheName, parentCacheName };`, context);
  vm.runInNewContext(appAddress.replace(/^export /gm, ''), context);
  vm.runInNewContext(`${admin.replace(/^import .*$/gm, '').replace(/^export \{.*\};\s*$/gm, '').replace(/^export /gm, '')}\nglobalThis.testAdmin = { BASE_APP_URL, buildInviteUrl, buildTeamUrl };`, context);
  return context;
}

const main = load('/Kalimati/');
const trial = load('/Kalimati/essai/');
const similarPath = load('/Kalimati/essai-copie/');
// Lot Vercel : sur une autre adresse, les liens renvoient vers cette même adresse.
const vercelMain = load('/', 'https://kalimati-app.vercel.app');
const vercelTrial = load('/essai/', 'https://kalimati-app.vercel.app');
const site = load('/', 'https://app.kalimati.ma'); // l'adresse des familles
const pagesWithOrigin = load('/Kalimati/essai/', 'https://elguellouchi.github.io');

assert.equal(main.voiceCachePrefix(), 'kalimati-amazigh-voices-');
assert.equal(trial.voiceCachePrefix(), 'kalimati-essai-amazigh-voices-');
assert.equal(similarPath.voiceCachePrefix(), 'kalimati-amazigh-voices-');
assert.equal(main.testVoices.VOICE_CACHE_PREFIX, 'kalimati-amazigh-voices-');
assert.equal(trial.testVoices.VOICE_CACHE_PREFIX, 'kalimati-essai-amazigh-voices-');
assert.equal(main.testVoices.packCacheName('shi'), 'kalimati-amazigh-voices-shi');
assert.equal(trial.testVoices.packCacheName('shi'), 'kalimati-essai-amazigh-voices-shi');
assert.equal(main.testVoices.parentCacheName('shi'), 'kalimati-amazigh-voices-parent-shi');
assert.equal(trial.testVoices.parentCacheName('shi'), 'kalimati-essai-amazigh-voices-parent-shi');

trial.KalimatiStorage.setItem('kalimati-children', JSON.stringify([
  { id: 'main', name: '', emoji: '🙂' },
  { id: 'c12345', name: 'Profil test', emoji: '○' },
]));
trial.KalimatiStorage.setItem('kalimati-active-child', 'c12345');
assert.equal(trial.testVoices.parentCacheName('shi'), 'kalimati-essai-amazigh-voices-parent-shi:c12345');

assert.equal(main.testAdmin.BASE_APP_URL, 'https://elguellouchi.github.io/Kalimati/');
assert.equal(trial.testAdmin.BASE_APP_URL, 'https://elguellouchi.github.io/Kalimati/essai/');
assert.equal(main.testAdmin.buildInviteUrl('KALI-TEST'), 'https://elguellouchi.github.io/Kalimati/?invite=KALI-TEST');
assert.equal(trial.testAdmin.buildInviteUrl('KALI-TEST'), 'https://elguellouchi.github.io/Kalimati/essai/?invite=KALI-TEST');
assert.equal(trial.testAdmin.buildTeamUrl('KALI-TEST-AVS'), 'https://elguellouchi.github.io/Kalimati/essai/?team=KALI-TEST-AVS');
assert.equal(pagesWithOrigin.testAdmin.BASE_APP_URL, 'https://elguellouchi.github.io/Kalimati/essai/');
assert.equal(vercelMain.testAdmin.buildInviteUrl('KALI-TEST'), 'https://kalimati-app.vercel.app/?invite=KALI-TEST');
assert.equal(vercelTrial.testAdmin.buildTeamUrl('KALI-TEST-AVS'), 'https://kalimati-app.vercel.app/essai/?team=KALI-TEST-AVS');
assert.equal(vercelTrial.appBaseUrl(), 'https://kalimati-app.vercel.app/');
assert.equal(site.testAdmin.buildInviteUrl('KALI-TEST'), 'https://app.kalimati.ma/?invite=KALI-TEST');
assert.equal(site.voiceCachePrefix(), 'kalimati-amazigh-voices-');

assert.match(voicePacks, /import \{ voiceCachePrefix \} from '\.\/voice-cache\.js'/);
assert.match(voicePacks, /export const VOICE_CACHE_PREFIX = voiceCachePrefix\(\)/);
assert.match(profilesSource, /const VOICE_PREFIX = \(\) => voiceCachePrefix\(\)/);
// LCode-18 : la Console Super-Admin ne garde aucun jeton de session dans le stockage du navigateur.
assert.match(admin, /let superAdminUnlocked = false;/);
assert.doesNotMatch(admin, /sessionStorage\./);
assert.doesNotMatch(admin, /localStorage\.(?:getItem|setItem|removeItem)\('kalimati_super_admin_unlocked'\)/);
// Lot Vercel : le lien d'essai suit isTrial() ; sur GitHub Pages l'adresse reste la même (vérifié plus haut).
assert.match(admin, /appBaseUrl\(\{ trial: isTrial\(\) \}\)/);
assert.match(appAddress, /'https:\/\/elguellouchi\.github\.io'/);
assert.match(sw, /'\.\/modules\/app-address\.js'/);
assert.match(sw, /'\.\/modules\/voice-cache\.js'/);

console.log('test-voice-cache : OK');
