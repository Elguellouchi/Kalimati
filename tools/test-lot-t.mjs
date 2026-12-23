#!/usr/bin/env node
// test-lot-t.mjs — Tests Node du Lot T (v10.90) : compteur anonyme d'installations.
// Couvre L T-12 : plateforme, origine, paquet de 4 champs, garde-fous statiques du module,
// textes exacts (fr, ar, darija arabe/latine), page de vie privée, sauvegarde/synchro,
// SQL de la table (reporté s'il est absent) et branchements écran/application/précache.
// Aucune base réelle, aucun DOM : fonctions pures et contrats de source ciblés.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const ok = (message) => console.log(`✓ ${message}`);

const { platformOf, originOf, buildPing, INSTALL_COUNT_KEY, INSTALL_COUNT_MAX_DAYS } = await load('modules/install-count.js');
const { installCountTexts } = await load('modules/install-count-texts.js');

// ---------- 1. platformOf sur de vraies chaînes réalistes ----------
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1',
  ipadRecent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
  androidPhone: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  androidTablet: 'Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  windowsChrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  linuxFirefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0',
  unknown: 'ConsoleMaison/1.0 (inconnu)',
};
const PLATFORM_CASES = [
  ['iPhone', UA.iphone, 5, 'ios'],
  ['iPad classique', UA.ipad, 5, 'ios'],
  ['iPad récent (Macintosh + tactile)', UA.ipadRecent, 5, 'ios'],
  ['Mac Safari sans tactile', UA.macSafari, 0, 'ordinateur'],
  ['téléphone Android', UA.androidPhone, 5, 'android'],
  ['tablette Android', UA.androidTablet, 10, 'android'],
  ['Windows Chrome', UA.windowsChrome, 0, 'ordinateur'],
  ['Linux Firefox', UA.linuxFirefox, 0, 'ordinateur'],
  ['chaîne vide', '', 0, 'autre'],
  ['UA inconnu', UA.unknown, 0, 'autre'],
  ['UA absent (undefined)', undefined, 0, 'autre'],
];
for (const [label, ua, touch, expected] of PLATFORM_CASES) {
  assert.equal(platformOf(ua, touch), expected, `platformOf ${label} doit valoir ${expected}`);
}
// Un iPad récent sans tactile est un Mac : la valeur tactile compte vraiment.
assert.equal(platformOf(UA.ipadRecent, 0), 'ordinateur', 'Macintosh sans tactile = ordinateur');
ok(`platformOf : ${PLATFORM_CASES.length} chaînes réalistes vérifiées`);

// ---------- 2. originOf : domaines autorisés seulement ----------
assert.equal(originOf('app.kalimati.ma'), 'kalimati_ma');
assert.equal(originOf('elguellouchi.github.io'), 'github');
assert.equal(originOf('kalimati-xyz.vercel.app'), 'apercu');
assert.equal(originOf('localhost'), null);
assert.equal(originOf('127.0.0.1'), null);
assert.equal(originOf('kalimati.ma'), null, 'le domaine nu n’est pas l’adresse de l’application');
assert.equal(originOf('evil-app.kalimati.ma.example.com'), null, 'un sous-domaine déguisé est refusé');
// Casse, espaces et port : même origine, jamais un autre domaine.
assert.equal(originOf('APP.KALIMATI.MA'), 'kalimati_ma');
assert.equal(originOf('  app.kalimati.ma:8443  '), 'kalimati_ma');
assert.equal(originOf('Kalimati-XYZ.Vercel.App:443'), 'apercu');
assert.equal(originOf('github.io'), null, 'github.io nu n’est pas un sous-domaine GitHub Pages');
assert.equal(originOf('.github.io'), null, 'suffixe seul refusé');
assert.equal(originOf('.vercel.app'), null, 'suffixe seul refusé');
assert.equal(originOf('github.io.evil.com'), null);
assert.equal(originOf('notvercel.app'), null);
assert.equal(originOf(''), null);
assert.equal(originOf(null), null);
assert.equal(originOf(undefined), null);
ok('originOf : kalimati_ma, github, apercu acceptés ; localhost, IP, domaine nu et leurres refusés');

// ---------- 3. buildPing : exactement 4 clés, jour local, null si interdit ----------
const PING_KEYS = ['p_day', 'p_kind', 'p_origin', 'p_platform'];
const ALLOWED = {
  p_kind: ['ouverture', 'ecran_accueil'],
  p_platform: ['ios', 'android', 'ordinateur', 'autre'],
  p_origin: ['kalimati_ma', 'github', 'apercu'],
};
const baseEnv = () => ({
  hostname: 'app.kalimati.ma',
  userAgent: UA.iphone,
  maxTouchPoints: 5,
  now: new Date(2026, 11, 17, 23, 30),
});
const localDayString = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const pingOuverture = buildPing('ouverture', {}, baseEnv());
assert.deepEqual(Object.keys(pingOuverture).sort(), PING_KEYS, 'le ping doit avoir exactement les 4 clés prévues');
assert.deepEqual(pingOuverture, {
  p_kind: 'ouverture', p_platform: 'ios', p_origin: 'kalimati_ma', p_day: '2026-12-17',
});
assert.equal(pingOuverture.p_day, '2026-12-17', 'le jour est le jour local (23 h 30 reste le 17)');
// Un envoi plus tard garde le jour de l'événement (stocké dans l'état), pas le jour de l'essai.
const pingDiffere = buildPing('ouverture', {
  ouverture: { status: 'a_envoyer', day: '2026-12-17' }, refused: false,
}, { ...baseEnv(), now: new Date(2026, 11, 19, 8, 0) });
assert.equal(pingDiffere.p_day, '2026-12-17', 'p_day garde le jour local de l’événement lors d’un envoi différé');
const pingDiffereAccueil = buildPing('ecranAccueil', {
  ecranAccueil: { status: 'a_envoyer', day: '2026-12-17' }, refused: false,
}, { ...baseEnv(), now: new Date(2026, 11, 19, 8, 0) });
assert.equal(pingDiffereAccueil.p_day, '2026-12-17', 'ecran_accueil garde aussi le jour stocké lors d’un envoi différé');

// Alias acceptés pour l'écran d'accueil : ecran_accueil et ecranAccueil.
for (const kind of ['ecran_accueil', 'ecranAccueil']) {
  const ping = buildPing(kind, {}, baseEnv());
  assert.equal(ping.p_kind, 'ecran_accueil', `${kind} doit devenir ecran_accueil`);
  assert.deepEqual(Object.keys(ping).sort(), PING_KEYS);
}

// Jour local, jamais UTC : on vérifie plusieurs heures limites, y compris quand UTC change de jour.
// Le serveur qui lance les tests est à l'heure UTC : sans fuseau choisi ici, les deux jours étaient toujours les mêmes et rien n'était prouvé.
const dayTimes = [
  [2026, 11, 17, 0, 5],
  [2026, 11, 17, 12, 0],
  [2026, 11, 17, 23, 55],
  [2026, 0, 1, 0, 1],
  [2026, 11, 31, 23, 59],
];
const fuseauDeDepart = process.env.TZ;
try {
  for (const zone of ['Africa/Casablanca', 'America/Los_Angeles', 'Pacific/Auckland']) {
    process.env.TZ = zone;
    let joursDifferents = 0;
    for (const heure of dayTimes) {
      const when = new Date(...heure);
      const ping = buildPing('ouverture', {}, { ...baseEnv(), now: when });
      const expected = localDayString(when);
      assert.equal(ping.p_day, expected, `${zone} : p_day doit suivre le jour local de ${when.toString()}`);
      assert.match(ping.p_day, /^\d{4}-\d{2}-\d{2}$/, 'p_day au format AAAA-MM-JJ');
      if (when.toISOString().slice(0, 10) !== expected) joursDifferents += 1;
    }
    if (zone !== 'Africa/Casablanca') assert.ok(joursDifferents >= 2, `${zone} : le jour UTC est bien différent dans au moins 2 cas`);
  }
} finally {
  if (fuseauDeDepart === undefined) delete process.env.TZ; else process.env.TZ = fuseauDeDepart;
}

// Le paquet ne contient jamais l'agent utilisateur fourni ni une clé en plus.
for (const [label, ua, touch, expectedPlatform] of PLATFORM_CASES.slice(0, 8)) {
  const env = { ...baseEnv(), userAgent: ua, maxTouchPoints: touch };
  const ping = buildPing('ouverture', {}, env);
  assert.equal(ping.p_platform, expectedPlatform, `p_platform pour ${label}`);
  assert.deepEqual(Object.keys(ping).sort(), PING_KEYS);
  const serialized = JSON.stringify(ping);
  if (ua) assert.equal(serialized.includes(ua), false, 'le ping ne contient jamais l’agent utilisateur');
  assert.equal(/Mozilla|AppleWebKit|Chrome|Safari|Firefox/.test(serialized), false, 'aucun fragment d’UA dans le ping');
  assert.ok(ALLOWED.p_kind.includes(ping.p_kind));
  assert.ok(ALLOWED.p_platform.includes(ping.p_platform));
  assert.ok(ALLOWED.p_origin.includes(ping.p_origin));
}

// Cas interdits : le paquet est nul, rien n’est construit.
assert.equal(buildPing('ouverture', {}, { ...baseEnv(), trial: true }), null, 'mode essai');
assert.equal(buildPing('ouverture', {}, { ...baseEnv(), forcedOffline: true }), null, 'mode étude (hors ligne forcé)');
assert.equal(buildPing('ouverture', {}, { ...baseEnv(), study: true }), null, 'mode étude');
assert.equal(buildPing('ouverture', {}, { ...baseEnv(), fallback: true }), null, 'mode secours');
assert.equal(buildPing('ouverture', { refused: true }, baseEnv()), null, 'refus dans l’état');
assert.equal(buildPing('ouverture', {}, { ...baseEnv(), refused: true }), null, 'refus dans le contexte');
assert.equal(buildPing('ouverture', {}, { ...baseEnv(), hostname: 'localhost' }), null, 'origine inconnue');
assert.equal(buildPing('ouverture', {}, { ...baseEnv(), hostname: 'example.com' }), null, 'domaine inconnu');
assert.equal(buildPing('autre', {}, baseEnv()), null, 'type inconnu');
ok('buildPing : 4 clés, alias ecranAccueil, jour local, null pour essai/étude/secours/refus/origine inconnue');

// ---------- 4. Garde-fous statiques de modules/install-count.js ----------
const countSrc = read('modules/install-count.js');
for (const forbidden of ['Authorization', 'localStorage', 'deviceId', 'uuid', 'crypto.randomUUID', 'navigator.language']) {
  assert.equal(countSrc.includes(forbidden), false, `install-count.js ne doit pas contenir « ${forbidden} »`);
}
assert.doesNotMatch(countSrc, /authorization/i, 'install-count.js ne doit pas citer Authorization');
assert.doesNotMatch(countSrc, /Intl\.DateTimeFormat\(\)\s*\.resolvedOptions/, 'pas de lecture de la locale système');
// L'agent utilisateur peut être lu pour classer la plateforme, jamais mis dans un corps ou un en-tête.
assert.doesNotMatch(countSrc, /JSON\.stringify\([^)]*userAgent/, 'l’UA ne doit jamais entrer dans un JSON envoyé');
assert.doesNotMatch(countSrc, /\bbody\s*:[^\n]*userAgent/, 'l’UA ne doit jamais être dans le corps');
assert.doesNotMatch(countSrc, /\bheaders\s*:[^\n}]*userAgent/, 'l’UA ne doit jamais être dans les en-têtes');
assert.match(countSrc, /body:\s*JSON\.stringify\(reserved\.ping\)/, 'le corps est exactement le ping de buildPing');
// Aucun fetch brut : seulement l'enveloppe commune.
assert.doesNotMatch(countSrc, /\bfetch\s*\(/, 'install-count.js ne doit pas appeler fetch() directement');
assert.match(countSrc, /import\s*\{[^}]*\bfetchWithTimeout\b[^}]*\}\s*from\s*'\.\/net-fetch\.js'/, 'fetchWithTimeout importé de net-fetch.js');
// Une seule destination : le RPC kalimati_install_ping sur l'adresse Supabase par défaut, jamais en dur.
assert.match(countSrc, /import\s*\{[^}]*DEFAULT_SUPABASE_URL[^}]*\}\s*from\s*'\.\/cloud-sync\.js'/, 'DEFAULT_SUPABASE_URL importé');
assert.match(countSrc, /const RPC_PATH = '\/rest\/v1\/rpc\/kalimati_install_ping';/, 'unique chemin RPC');
assert.match(countSrc, /`\$\{DEFAULT_SUPABASE_URL\}\$\{RPC_PATH\}`/, 'URL construite avec DEFAULT_SUPABASE_URL');
assert.equal(/https?:\/\//.test(countSrc), false, 'aucune URL en dur dans install-count.js');
assert.equal((countSrc.match(/fetchWithTimeout\s*\(/g) || []).length, 1, 'un seul appel réseau dans install-count.js');
assert.equal((countSrc.match(/\/rest\/v1\/rpc\//g) || []).length, 1, 'un seul chemin RPC');
assert.match(countSrc, /credentials:\s*'omit'/, 'credentials omit');
assert.match(countSrc, /referrerPolicy:\s*'no-referrer'/, 'referrerPolicy no-referrer');
assert.match(countSrc, /cache:\s*'no-store'/, 'cache no-store');
assert.equal(INSTALL_COUNT_KEY, 'installCount');
ok('install-count.js : aucun identifiant, pas de fetch brut, un seul RPC, options anonymes');

// Sauvegarde : installCount retiré à l'export et à la restauration (statique + exécution réelle).
const backupSrc = read('backup.js');
assert.match(backupSrc, /\[[^\]]*'supabaseConfig'[^\]]*'installCount'[^\]]*\]/, 'installCount dans la liste de suppression de buildBackupFile');
assert.match(backupSrc, /delete settings\.installCount;/, 'installCount supprimé aussi à la restauration');
const backup = await load('backup.js');
const exported = await backup.buildBackupFile({
  cards: [],
  settings: { lang: 'fr', installCount: { refused: false, ouverture: { status: 'envoye' } } },
  includeMedia: false,
});
const exportedText = await exported.text();
assert.equal('installCount' in (JSON.parse(exportedText).settings || {}), false, 'la sauvegarde exportée ne contient pas installCount');
assert.equal(JSON.parse(exportedText).settings.lang, 'fr', 'les autres réglages restent dans la sauvegarde');
const plainBackup = JSON.stringify({
  format: 'kalimati-backup-v4', exportedAt: new Date().toISOString(), includesMedia: false,
  trials: [], settings: { lang: 'fr', installCount: { refused: true, ouverture: { status: 'envoye' } } },
  cards: [], visuals: [], abcLogs: [], orthoLogs: [],
});
const restored = await backup.readBackup({ text: async () => plainBackup });
assert.equal('installCount' in restored.settings, false, 'la restauration ignore installCount');
assert.equal(restored.settings.lang, 'fr', 'les autres réglages reviennent à la restauration');
// Synchro partagée : installCount n'est jamais exporté.
const syncSrc = read('modules/cloud-sync.js');
const sharedBlock = /const SHARED_SETTING_KEYS = \[([\s\S]*?)\];/.exec(syncSrc);
assert.ok(sharedBlock, 'SHARED_SETTING_KEYS introuvable dans cloud-sync.js');
assert.equal(/installCount/.test(sharedBlock[1]), false, 'installCount ne doit pas être dans SHARED_SETTING_KEYS');
assert.equal(/installCount/.test(syncSrc), false, 'cloud-sync.js ne touche jamais installCount');
ok('sauvegarde et synchro : installCount reste propre au téléphone (export, restauration, synchro)');

// ---------- 5. Textes exacts (7 clés, 4 langues/écritures, repli français) ----------
const TEXT_KEYS = ['label', 'note', 'pending', 'sent', 'socle', 'stopped', 'title'];
const FR_EXPECTED = {
  title: 'Compteur d\'installations',
  label: 'Compter cette installation (anonyme)',
  note: 'Une seule fois, Kalimati envoie un « +1 » : le jour, le type d\'appareil et l\'adresse utilisée. Jamais de prénom, de photo, de voix ni de donnée de l\'enfant. Aucun identifiant de l\'appareil.',
  sent: 'Déjà compté. Merci.',
  pending: 'En attente d\'Internet.',
  stopped: 'Arrêté. Rien ne part.',
  socle: 'Une seule exception : le compteur anonyme ci-dessous.',
};
const AR_EXPECTED = {
  title: 'عدّاد التثبيتات',
  label: 'احتساب هذا التثبيت (دون هوية)',
  note: 'مرة واحدة فقط، يرسل كلماتي «+1»: اليوم ونوع الجهاز والعنوان المستعمل. لا يُرسَل أبدًا اسم الطفل ولا صورته ولا صوته ولا أي معطى عنه، ولا أي معرّف للجهاز.',
  sent: 'تم الاحتساب. شكرًا.',
  pending: 'في انتظار الإنترنت.',
  stopped: 'متوقف. لا يُرسَل شيء.',
  socle: 'استثناء واحد فقط: العدّاد المجهول أدناه.',
};
const DR_AR_EXPECTED = {
  title: 'عداد ديال التثبيت',
  label: 'حسب هاد التثبيت (بلا سمية)',
  note: 'مرة وحدة برك، كلماتي كتصيفط «+1»: النهار، نوع الجهاز والعنوان. عمرها ما كتصيفط سمية الطفل، ولا تصويرتو، ولا صوتو، ولا شي حاجة عليه. حتى شي رقم ديال الجهاز ما كيتصيفط.',
  sent: 'تّحسب. شكرا.',
  pending: 'كيتسنى الإنترنت.',
  stopped: 'موقف. والو ما كيخرج.',
  socle: 'غير استثنا واحد: العداد بلا سمية لتحت.',
};
const DR_LATIN_EXPECTED = {
  title: '3eddad dial tatbit',
  label: '7seb had tatbit (bla smiya)',
  note: 'Merra wa7da bark, Kalimati katsifet « +1 » : nhar, no3 dial l\'appareil w l3onwan. 3omrha ma katsifet smiyt ttfel, wla tswirto, wla sowto, wla chi 7aja 3lih. 7ta chi ra9m dial l\'appareil ma kaytsifet.',
  sent: 'Tt7seb. Choukran.',
  pending: 'Kayt-sena l\'internet.',
  stopped: 'Mw9ef. Walou ma kaykhrej.',
  socle: 'Ghir stitna wa7d : l3eddad bla smiya lta7t.',
};
const frTexts = installCountTexts('fr');
const arTexts = installCountTexts('ar');
const drArTexts = installCountTexts('dr', 'arabe');
const drLatinTexts = installCountTexts('dr', 'latin');
assert.deepEqual(Object.keys(frTexts).sort(), TEXT_KEYS, '7 clés exactes attendues');
assert.deepEqual(frTexts, FR_EXPECTED, 'français exact');
assert.deepEqual(arTexts, AR_EXPECTED, 'arabe exact');
assert.deepEqual(drArTexts, DR_AR_EXPECTED, 'darija en lettres arabes exacte');
assert.deepEqual(drLatinTexts, DR_LATIN_EXPECTED, 'darija en lettres latines exacte');
assert.deepEqual(installCountTexts('en'), FR_EXPECTED, 'repli français pour l’anglais');
assert.deepEqual(installCountTexts('es'), FR_EXPECTED, 'repli français pour une langue non gérée');
for (const [name, texts] of [['fr', frTexts], ['ar', arTexts], ['dr-ar', drArTexts], ['dr-latin', drLatinTexts]]) {
  assert.deepEqual(Object.keys(texts).sort(), TEXT_KEYS, `les 7 clés exactes pour ${name}`);
  const all = JSON.stringify(texts);
  assert.equal(all.includes('{name}'), false, `pas de modèle {name} dans ${name}`);
  assert.equal(/lwld/i.test(all), false, `pas de « lwld » dans ${name}`);
  assert.equal(all.includes('الولد'), false, `pas de « الولد » dans ${name}`);
}
// Chaînes clés du §5.2.
for (const key of [
  'Compteur d\'installations',
  'Compter cette installation (anonyme)',
  'Déjà compté. Merci.',
  'En attente d\'Internet.',
  'Arrêté. Rien ne part.',
  'Une seule exception : le compteur anonyme ci-dessous.',
]) {
  assert.ok(Object.values(frTexts).includes(key), `texte français obligatoire manquant : ${key}`);
}
ok('textes : 7 clés exactes en fr/ar/darija arabe/darija latine, repli français, aucun prénom');

// Faute darija corrigée : l'ancienne graphie fautive (deux waw) n'existe plus, la bonne est là.
// Les chaînes sont écrites en échappements Unicode pour que le test ne contienne pas la faute.
const DR_TYPO = '\u0627\u0644\u0648\u0648';
const DR_RIGHT = '\u0648\u0627\u0644\u0648';
const textsSrc = read('modules/install-count-texts.js');
assert.equal(textsSrc.includes(DR_TYPO), false, 'la faute darija corrigée ne doit plus être dans install-count-texts.js');
assert.ok(textsSrc.includes(DR_RIGHT), 'la graphie darija corrigée doit être dans install-count-texts.js');
assert.equal(drArTexts.stopped.includes(DR_RIGHT), true, 'le statut darija utilise la graphie corrigée');
assert.equal(read('tools/test-lot-t.mjs').includes(DR_TYPO), false, 'la faute darija ne doit pas être recopiée dans le test');
ok('darija : graphie corrigée (sans l’ancienne faute) dans le module et dans le test');

// ---------- 6. Page de vie privée ----------
const privacy = read('docs/SECURITE-VIE-PRIVEE.md');
assert.ok(privacy.includes('Compteur d\'installations'), 'la page doit citer « Compteur d’installations »');
assert.ok(privacy.includes('Exception : le compteur d\'installations part par défaut ; un adulte peut l\'arrêter.'),
  'phrase d’exception exacte attendue');
assert.ok(privacy.includes('Ce qui peut sortir, seulement si un adulte l\'active'), 'titre exact attendu');
for (const needle of [
  'Compteur d\'installations (anonyme, actif par défaut)',
  'app.kalimati.ma ou l\'ancienne adresse',
  'Progrès → Réseau → décocher « Compter cette installation »',
]) {
  assert.ok(privacy.includes(needle), `ligne §5.1 incomplète : ${needle}`);
}
assert.equal(/aucune requête réseau ne part/i.test(privacy), false, 'la page ne doit plus dire « aucune requête réseau ne part »');
ok('docs/SECURITE-VIE-PRIVEE.md : compteur, exception, ligne §5.1 et ancienne phrase corrigée');

// ---------- 7. SQL de la table (copiée telle quelle, jamais exécutée par Qoder) ----------
const walkFiles = (dir) => {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`;
    return entry.isDirectory() ? walkFiles(rel) : [rel];
  });
};
const SQL_T = 'supabase/migrations/20261217090000_lot_t_compteur_installations.sql';
const sqlFiles = walkFiles('supabase').filter((file) => file.endsWith('.sql'));
const lotTSql = sqlFiles.filter((file) => /lot[-_ ]?t(?![a-z0-9])|compteur|install[-_]?count/i.test(path.basename(file)));
assert.ok(fs.existsSync(path.join(ROOT, SQL_T)), `migration SQL Lot T attendue : ${SQL_T}`);
assert.deepEqual(lotTSql, [SQL_T], `seul le fichier SQL Lot T prévu doit exister : ${lotTSql.join(', ')}`);
const sqlRaw = read(SQL_T);
const sqlLower = sqlRaw.toLowerCase();
const sqlFlat = sqlLower.replace(/\s+/g, ' ');
assert.ok(sqlFlat.includes('alter table public.kalimati_install_counts enable row level security'), 'RLS obligatoire (enable row level security)');
assert.ok(sqlFlat.includes('revoke all on public.kalimati_install_counts from public, anon, authenticated'),
  'accès direct révoqué pour public, anon et authenticated');
assert.ok(sqlFlat.includes('security_invoker = true'), 'vue ou fonction en security_invoker = true');
const tableBlock = (/create table[^;]*kalimati_install_counts[^;]*;/i.exec(sqlRaw.replace(/--[^\n]*/g, '')) || [''])[0].toLowerCase();
assert.ok(tableBlock.length > 0, 'définition de table kalimati_install_counts introuvable');
for (const column of ['ip', 'user_agent', 'device']) {
  assert.equal(new RegExp(`(^|[\\s,(])${column}([\\s,]|$)`).test(tableBlock), false,
    `la table ne doit pas contenir de colonne ${column}`);
}
// La liste complète des colonnes, pour refuser aussi « device_id », « ip_address » ou toute autre colonne ajoutée plus tard.
const colonnes = [...tableBlock.matchAll(/^\s+([a-z_]+)\s+(?:date|text|integer|bigint|uuid|inet|jsonb?|timestamptz?|boolean)\b/gm)].map((m) => m[1]);
assert.deepEqual(colonnes, ['day', 'kind', 'platform', 'origin', 'total'], 'la table a exactement 5 colonnes, sans identifiant');
assert.equal(sqlFiles.some((file) => /alter table[^;]*kalimati_install_counts[^;]*add column/i.test(read(file))), false, 'aucun fichier SQL n’ajoute de colonne au compteur');
ok('SQL Lot T : RLS, revoke, security_invoker et colonnes sans IP/UA/appareil vérifiés');

// ---------- 8. Garde-fous de branchement (écran, application, précache) ----------
const screenSrc = read('modules/network-screen.js');
assert.match(screenSrc, /from\s*'\.\/install-count-texts\.js'/, 'network-screen.js doit importer install-count-texts.js');
assert.match(screenSrc, /from\s*'\.\/install-count\.js'/, 'network-screen.js doit importer install-count.js');
assert.ok(screenSrc.includes('install-count-toggle'), 'case à cocher install-count-toggle attendue');
assert.ok(screenSrc.includes('net-install-count'), 'carte .net-install-count attendue');
assert.ok(screenSrc.includes('installCountStatus'), 'statut du compteur attendu');
for (const key of ['texts.sent', 'texts.pending', 'texts.stopped', 'texts.socle']) {
  assert.ok(screenSrc.includes(key), `statut/texte ${key} attendu dans network-screen.js`);
}
const teamModeSrc = read('modules/team-mode.js');
assert.equal(/installCount|install-count/i.test(teamModeSrc), false, 'applyStrictClinicalMode ne touche pas au compteur');

// Textes vrais des écrans corrigés : les affirmations fausses d'avant le compteur ont disparu,
// et le compteur anonyme est cité quand c'est pertinent.
const correctedScreens = {
  'modules/team-mode.js': teamModeSrc,
  'modules/sync-screen.js': read('modules/sync-screen.js'),
  'modules/relay-erase.js': read('modules/relay-erase.js'),
  'modules/socle-clinic-screen.js': read('modules/socle-clinic-screen.js'),
};
const FALSE_CLAIMS = [
  'Aucune synchro, aucun envoi à Supabase',
  'Aucune donnée ne sort du téléphone',
  'rien ne peut sortir',
  'Rien n’est sorti',
  'Aucun envoi pour le moment. Kalimati n’envoie que lorsque',
];
for (const [file, src] of Object.entries(correctedScreens)) {
  for (const claim of FALSE_CLAIMS) {
    assert.equal(src.includes(claim), false, `${file} ne doit plus affirmer « ${claim} »`);
  }
  assert.ok(/compteur anonyme/i.test(src), `${file} doit citer le compteur anonyme`);
}
assert.ok(correctedScreens['modules/team-mode.js'].includes('le compteur anonyme d’installations'),
  'team-mode.js cite le compteur anonyme d’installations');
assert.ok(correctedScreens['modules/sync-screen.js'].includes('À part le compteur anonyme d’installations, Kalimati n’envoie que lorsque'),
  'sync-screen.js nuance l’envoi par le compteur anonyme');
assert.ok(correctedScreens['modules/relay-erase.js'].includes('seul le compteur anonyme d’installations peut encore partir'),
  'relay-erase.js cite le compteur anonyme dans le message Socle clinique');
assert.ok(correctedScreens['modules/socle-clinic-screen.js'].includes('Une seule exception : le compteur anonyme'),
  'socle-clinic-screen.js annonce l’exception du compteur anonyme');
ok('textes des écrans : affirmations fausses retirées, compteur anonyme cité (team-mode, sync-screen, relay-erase, socle-clinic-screen)');

// audit-global : contrôle ciblé du compteur, sans ajouter install-count.js à NETWORK_ALLOWED
// (ce fichier ne doit jamais appeler fetch() brut, il passe par fetchWithTimeout).
const auditSrc = read('tools/audit-global.mjs');
assert.ok(auditSrc.includes('kalimati_install_ping'), 'audit-global doit vérifier le RPC kalimati_install_ping');
assert.ok(/Compteur d.installations/.test(auditSrc), 'audit-global doit nommer le compteur d’installations');
const allowedBlock = /const NETWORK_ALLOWED = new Set\(\[([\s\S]*?)\]\);/.exec(auditSrc);
assert.ok(allowedBlock, 'NETWORK_ALLOWED introuvable dans tools/audit-global.mjs');
assert.equal(/install-count/.test(allowedBlock[1]), false, 'install-count.js ne doit pas être ajouté à NETWORK_ALLOWED');
assert.equal(/\bfetch\s*\(/.test(countSrc), false, 'install-count.js ne doit pas appeler fetch() brut');
ok('audit-global : contrôle ciblé install-count.js présent, NETWORK_ALLOWED inchangé, aucun fetch() brut');

// Base locale : aucune nouvelle table pour le compteur, DB_VERSION reste 13.
const dbSrc = read('db.js');
assert.match(dbSrc, /const DB_VERSION = 13;/, 'DB_VERSION doit rester 13 (réglage installCount, aucune nouvelle table)');

const appRaw = read('app.js');
assert.ok(appRaw.includes('startInstallCount'), 'app.js doit appeler startInstallCount');
const appLines = appRaw.split('\n').length - (appRaw.endsWith('\n') ? 1 : 0);
assert.ok(appLines < 700, `app.js doit rester sous 700 lignes (actuellement ${appLines})`);

const swSrc = read('sw.js');
const filesLiteral = /const FILES = (\[[\s\S]*?\]);/.exec(swSrc);
assert.ok(filesLiteral, 'liste FILES introuvable dans sw.js');
const precacheFiles = Function(`return ${filesLiteral[1]}`)();
for (const file of ['./modules/install-count.js', './modules/install-count-texts.js']) {
  const count = precacheFiles.filter((entry) => entry === file).length;
  assert.equal(count, 1, `${file} doit être précaché exactement une fois (trouvé ${count})`);
}
const doubles = [...new Set(precacheFiles.filter((file, index) => precacheFiles.indexOf(file) !== index))];
assert.deepEqual(doubles, [], `sw.js : fichiers précachés en double : ${doubles.join(', ')}`);
ok(`branchements : écran Réseau, team-mode intact, app.js (${appLines} lignes), précache sans doublon`);

// Le téléphone abandonne avant que le serveur ne refuse le jour : sinon un « +1 » en retard serait rangé au mauvais jour.
assert.equal(INSTALL_COUNT_MAX_DAYS, 30, 'durée de relance bornée à 30 jours');
const joursServeur = Number(/v_day < current_date - (\d+)/.exec(sqlRaw)[1]);
assert.ok(joursServeur > INSTALL_COUNT_MAX_DAYS, `le serveur accepte ${joursServeur} jours, plus que le téléphone`);
console.log('✅ Lot T : compteur anonyme d’installations vérifié (plateforme, origine, ping 4 champs, textes, vie privée, garde-fous).');
