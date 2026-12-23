// === [DEBUT MODIF v10.6 : P2.d — Test automatique Node anti-fuite réseau des photos et voix] ===
// Vérifie dans le texte du code, puis en faisant tourner la vraie synchro contre un faux serveur, qu'aucune requête
// ne sort avec une photo, une vidéo ou une voix de la famille tant que l'adulte n'a pas coché la case.
// Lecture T08 : l'ancien en-tête promettait aussi un contrôle du changement de langue, qui n'a jamais été ici.
//
// Usage : node tools/test-privacy-network.mjs

import { spawn } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { once } from 'node:events';
import net from 'node:net';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fauxServeur, fauxTelephone } from './sync-contexte.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

let failures = 0;
function assert(condition, message) {
  if (!condition) {
    console.error(`❌ ÉCHEC : ${message}`);
    failures += 1;
  } else {
    console.log(`✅ OK : ${message}`);
  }
}

async function listJsFiles(dir) {
  const out = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'tools' || e.name.startsWith('OLD-')) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      out.push(...(await listJsFiles(full)));
    } else if (e.isFile() && e.name.endsWith('.js')) {
      out.push(full);
    }
  }
  return out;
}

async function runStaticPrivacyAudit() {
  console.log('--- 1. Audit statique des fichiers JavaScript (0 fuite photo/voix & 0 clé secrète) ---');
  const files = await listJsFiles(ROOT);
  assert(files.length > 0, `${files.length} fichiers JS inspectés`);

  const forbiddenSecrets = [/sb_secret_[A-Za-z0-9_-]+/, /service_role/, /sk-proj-[A-Za-z0-9_-]+/];

  for (const file of files) {
    const content = await readFile(file, 'utf8');
    const rel = relative(ROOT, file).replaceAll('\\', '/');

    for (const rx of forbiddenSecrets) {
      assert(!rx.test(content), `[${rel}] Aucune clé secrète (${rx})`);
    }

    // Vérifier qu'aucun fetch() direct n'envoie audioFr, audioDr ou visual_overrides sans chiffrement et case cochée
    if (rel !== 'modules/cloud-sync.js' && rel !== 'backup.js') {
      // Lecture T08 : « fetch( » seul ne voyait pas fetchWithTimeout(, utilisé presque partout depuis le Lot AL.
      const hasRawMediaFetch = /\b(?:fetch\w*|supabaseFetch|sendBeacon|rpc)\s*\([^)]*(audios|audioFr|audioDr|visual_overrides|recordings|\.photo\b|\.video\b)/i.test(content);
      assert(!hasRawMediaFetch, `[${rel}] Aucun envoi réseau direct de photo ou de voix`);
    }
  }

  // Vérifier que backup.js et cloud-sync.js n'incluent jamais les médias par défaut
  // Lecture T08 : un fichier absent fait échouer ce contrôle. Avant, l'erreur était avalée et le contrôle sauté.
  const cloudSync = await readFile(join(ROOT, 'modules/cloud-sync.js'), 'utf8');
  assert(/export async function syncNowWithTeam\(\{ includeMedia = false \} = \{\}\)/.test(cloudSync), '[modules/cloud-sync.js] Photos et voix exclues par défaut de la synchro');
}

async function freePort() {
  const probe = net.createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

async function runDynamicServerTest() {
  console.log('--- 2. Serveur local de test ---');
  // Lecture T08 : port libre et attente du vrai départ. Avant, port 5199 et 600 ms fixes : si le serveur n'était pas prêt, le contrôle était sauté sans le dire.
  const port = await freePort();
  const serverProc = spawn(process.execPath, [join(ROOT, 'tools/serve.mjs')], {
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    await new Promise((resolve, reject) => {
      let output = '';
      const timer = setTimeout(() => reject(new Error(`serveur de test non prêt : ${output}`)), 15000);
      serverProc.stdout.on('data', (chunk) => { output += chunk; if (output.includes('serveur de test :')) { clearTimeout(timer); resolve(); } });
      serverProc.stderr.on('data', (chunk) => { output += chunk; });
      serverProc.once('exit', (code) => { clearTimeout(timer); reject(new Error(`serveur de test arrêté (${code}) : ${output}`)); });
    });
    const res = await fetch(`http://127.0.0.1:${port}/app.js`);
    assert(res.ok, 'Serveur local tools/serve.mjs répond');
    assert((await res.text()).includes('createBackupUi'), 'Serveur local tools/serve.mjs sert bien app.js'); // v10.42 : setLang vit dans modules/backup-ui.js
  } finally {
    serverProc.kill();
  }
}

// Lecture T08 : avant, la « sonde » n'examinait que deux textes écrits dans ce fichier. Maintenant, la vraie synchro de l'application tourne avec
// des cartes qui portent photo, vidéo et voix, et tout ce qui arrive au faux serveur est fouillé. Le chiffrement est remplacé par du JSON clair,
// pour pouvoir lire ce qui part ; le vrai chiffrement est contrôlé par test-sync-zero-knowledge.mjs.
async function runRealSyncProbe() {
  console.log('--- 3. Vraie synchro contre un faux serveur : ce qui part du téléphone ---');
  const octets = (nom) => new TextEncoder().encode(`${nom}-DE-LA-FAMILLE-0123456789`);
  const medias = { photo: 'PHOTO', video: 'VIDEO', voix: 'VOIX', 'ancienne voix': 'ANCIENNE', 'photo partagée': 'PARTAGEE' };
  const blob = (nom, type) => new Blob([octets(medias[nom])], { type });
  const serveur = fauxServeur();
  const telephone = await fauxTelephone(serveur);
  const { tables } = telephone.db;
  tables.cards.set('c-essai', {
    id: 'c-essai', wordId: 'c-essai', cat: 'base', fr: 'Zouzou', positions: { 4: { row: 1, col: 1 } }, updatedAt: 1,
    photo: blob('photo', 'image/jpeg'), video: blob('video', 'video/webm'), audios: { fr: blob('voix', 'audio/webm') }, audioDr: blob('ancienne voix', 'audio/mp4'),
  });
  tables.visual_overrides.set('mot:essai', { key: 'mot:essai', meta: { source: 'camera' }, ts: 1, blob: blob('photo partagée', 'image/jpeg') });

  const trouves = () => {
    const envoye = JSON.stringify(serveur.requetes);
    return Object.keys(medias).filter((nom) => {
      const code = Buffer.from(octets(medias[nom])).toString('base64').slice(0, 24);
      return envoye.includes(code) || envoye.includes(`${medias[nom]}-DE-LA-FAMILLE`);
    });
  };

  await telephone.syncNowWithTeam();
  const envois = serveur.requetes.filter((requete) => requete.nom === 'kalimati_relay_put');
  assert(envois.length === 1 && JSON.stringify(envois).includes('c-essai'), 'La synchro est bien partie, avec la carte');
  assert(trouves().length === 0, `Case « photos et voix » non cochée : aucun média envoyé${trouves().length ? ` (vu : ${trouves().join(', ')})` : ''}`);

  // La même fouille doit voir les médias quand l'adulte coche la case : sinon le contrôle du dessus ne prouverait rien.
  serveur.requetes.length = 0;
  await telephone.syncNowWithTeam({ includeMedia: true });
  assert(trouves().length === Object.keys(medias).length, `Case cochée : la fouille retrouve bien les ${Object.keys(medias).length} médias (${trouves().join(', ')})`);
}

async function main() {
  await runStaticPrivacyAudit();
  await runDynamicServerTest();
  await runRealSyncProbe();
  if (failures > 0) {
    console.error(`\n❌ ${failures} test(s) ont échoué.`);
    process.exit(1);
  }
  console.log('\n🎉 Tous les tests de confidentialité réseau (P2.d) sont réussis (0 fuite de photo ou voix).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
// === [FIN MODIF v10.6 : P2.d] ===
