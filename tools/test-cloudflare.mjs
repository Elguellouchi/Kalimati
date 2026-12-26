// test-cloudflare.mjs — le site préparé pour Cloudflare Pages (tools/build-cloudflare.mjs) : les mêmes fichiers que chez Vercel, à l'octet près, servis
// sans les pièges de Cloudflare. Tout se passe ici, avec tools/faux-cloudflare.mjs : aucun accès à internet.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fauxCloudflare, fichiersPublies, lireEntetes, lireRenvois } from './faux-cloudflare.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const faits = [];
const fabriquer = (outil, nom, env, ...args) => {
  const out = `.vercel-site-test-${nom}-${process.pid}`; faits.push(path.join(ROOT, out));
  const propre = Object.fromEntries(Object.entries(process.env).filter(([cle]) => !/^(?:CF_|VERCEL)/.test(cle)));
  const fait = spawnSync(process.execPath, [path.join(ROOT, 'tools', outil), '--out', out, ...args], { cwd: ROOT, encoding: 'utf8', env: { ...propre, ...env } });
  assert.equal(fait.status, 0, fait.stderr);
  return path.join(ROOT, out);
};
const lire = (dossier, nom) => fs.readFileSync(path.join(dossier, nom));

try {
  // 1. Qui part en ligne ? Seulement la branche choisie. Toute autre branche, ou un lancement à la main, donne un essai sous /essai/ (rien n'est écrit sur le serveur).
  const BRANCHE = /const BRANCHE_EN_LIGNE = '([^']+)';/.exec(fs.readFileSync(path.join(ROOT, 'tools/build-cloudflare.mjs'), 'utf8'))[1];
  assert.equal(BRANCHE, 'site-cloudflare');
  const site = fabriquer('build-cloudflare.mjs', 'cf', { CF_PAGES: '1', CF_PAGES_BRANCH: BRANCHE });
  assert.ok(fs.existsSync(path.join(site, 'sw.js')) && !fs.existsSync(path.join(site, 'essai')), 'en ligne : à la racine');
  for (const [nom, env] of [['cf-autre', { CF_PAGES: '1', CF_PAGES_BRANCH: `${BRANCHE}-2` }], ['cf-main', { CF_PAGES: '1', CF_PAGES_BRANCH: 'main' }], ['cf-main-seul', {}]]) {
    const essai = fabriquer('build-cloudflare.mjs', nom, env);
    assert.ok(fs.existsSync(path.join(essai, 'essai/sw.js')) && !fs.existsSync(path.join(essai, 'sw.js')), `${nom} : seulement sous /essai/`);
    const repondre = fauxCloudflare(essai);
    for (const adresse of ['/', '/essai/', '/essai/index.html', '/essai/sw.js', '/essai/decouvrir/index.html']) assert.equal(repondre(adresse).code, 200, `${nom} ${adresse}`);
    assert.equal(repondre('/essai').entetes.location, '/essai/');
    assert.equal(repondre('/essai/voix/fr/absent.mp3').code, 404);
  }

  // 2. Les fichiers de l'application sont ceux de Vercel, à l'octet près. Trois fichiers de plus : deux réglages et la page « introuvable ».
  const vercel = fabriquer('build-vercel.mjs', 'cf-vercel', { VERCEL_ENV: 'production' });
  const attendus = fichiersPublies(vercel).sort();
  assert.ok(attendus.length > 4900);
  assert.deepEqual(fichiersPublies(site).sort(), [...attendus, '404.html'].sort());
  for (const nom of attendus) assert.ok(lire(site, nom).equals(lire(vercel, nom)), `${nom} : différent de Vercel`);

  // 3. Limites de l'offre gratuite, et aucun programme chez eux (chaque demande serait alors comptée).
  assert.ok(attendus.length < 15000, 'loin des 20 000 fichiers');
  for (const nom of fichiersPublies(site)) assert.ok(fs.statSync(path.join(site, nom)).size < 20 * 1024 * 1024, `${nom} : loin des 25 Mo`);
  for (const nom of ['functions', '_worker.js', '_routes.json', 'wrangler.toml', 'wrangler.json', 'wrangler.jsonc']) assert.ok(!fs.existsSync(path.join(ROOT, nom)) && !fs.existsSync(path.join(site, nom)), `${nom} ne doit pas exister`);

  // 4. Chaque fichier arrive du premier coup, entier : aucun renvoi, même pour index.html. Un service worker garde ainsi des pages que le navigateur accepte d'ouvrir.
  const repondre = fauxCloudflare(site);
  for (const nom of attendus) {
    const reponse = repondre(`/${nom.split('/').map(encodeURIComponent).join('/')}`);
    assert.equal(reponse.code, 200, nom); assert.ok(reponse.corps.equals(lire(site, nom)), nom);
  }
  for (const [adresse, nom] of [['/', 'index.html'], ['/?invite=x', 'index.html'], ['/index.html?invite=x', 'index.html'], ['/decouvrir/', 'decouvrir/index.html'], ['/decouvrir/ar/', 'decouvrir/ar/index.html']]) {
    const reponse = repondre(adresse); assert.equal(reponse.code, 200, adresse); assert.ok(reponse.corps.equals(lire(site, nom)), adresse);
  }
  // Une page ajoutée plus tard aurait le même piège : elle doit entrer dans _redirects.
  const pages = attendus.filter((nom) => nom.endsWith('.html')); const renvois = lireRenvois(lire(site, '_redirects').toString('utf8'));
  for (const nom of pages) assert.equal(renvois.get(`/${nom}`)?.code, 200, `${nom} : à ajouter dans tools/cloudflare/_redirects`);
  for (const adresse of ['/decouvrir', '/decouvrir/ar']) assert.equal(repondre(adresse).entetes.location, `${adresse}/`, 'comme les renvois de vercel.json');

  // 5. Un fichier absent dit qu'il est absent. Sinon, la page d'accueil serait gardée à la place d'un son.
  for (const adresse of ['/voix/dr/absent.mp3?h=00000000', '/voix/fr/absent.mp3', '/assets/emoji/absent.svg', '/modules/absent.js', '/paquets/liste-absente.json', '/nimporte/quoi', '/essai/', '/_headers', '/_redirects']) {
    const reponse = repondre(adresse);
    assert.equal(reponse.code, 404, adresse); assert.equal(reponse.entetes['cache-control'], 'no-store', adresse);
  }
  const absente = lire(site, '404.html').toString('utf8');
  assert.match(absente, /href="\/"/); assert.doesNotMatch(absente, /<script|https?:/i); assert.match(absente, /default-src 'none'/);

  // 6. Les en-têtes sont ceux de vercel.json, adresse par adresse. Un seul écart voulu : ce que vercel.json fait garder un jour ou un an (depuis la 11.13,
  // parce que Vercel compte chaque demande) est revérifié à chaque fois. Cloudflare ne compte pas, et ne voit pas la marque d'un son (?h=…).
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const REVERIFIE = 'public, max-age=0, must-revalidate';
  const chezVercel = (adresse) => {
    const { pathname, searchParams } = new URL(adresse, 'https://site');
    return Object.fromEntries(config.headers.filter(({ source, has = [] }) => new RegExp(`^${source}$`).test(pathname) && has.every(({ key }) => searchParams.has(key))).flatMap(({ headers }) => headers.map(({ key, value }) => [key.toLowerCase(), value])));
  };
  for (const adresse of ['/', '/decouvrir/', '/absent', ...attendus.map((nom) => `/${nom}`)]) {
    const { code, entetes } = repondre(adresse);
    for (const [nom, prevue] of Object.entries({ 'cache-control': REVERIFIE, ...chezVercel(adresse) })) {
      const valeur = nom === 'cache-control' && /max-age=[1-9]/.test(prevue) ? REVERIFIE : prevue;
      if (code !== 404 || nom !== 'cache-control') assert.equal(entetes[nom], valeur, `${adresse} : ${nom}`);
    }
    assert.match(entetes['strict-transport-security'], /^max-age=\d{8}$/, 'Vercel l’ajoute seul ; ici, il faut l’écrire');
  }
  assert.equal(repondre('/voix/dr/c-1.mp3?h=00000000').code, 404);
  const [id] = Object.keys(JSON.parse(lire(site, 'voix/index.json')).h);
  for (const fin of ['', '?h=00000000']) assert.equal(repondre(`/voix/dr/${id}.mp3${fin}`).entetes['cache-control'], REVERIFIE);

  // 7. La deuxième adresse du projet (….pages.dev) n'entre pas dans les moteurs de recherche ; la vraie, si.
  assert.equal(fauxCloudflare(site, { hote: 'kalimati.pages.dev' })('/').entetes['x-robots-tag'], 'noindex');
  assert.equal(repondre('/').entetes['x-robots-tag'], undefined);

  // 8. L'imitation refuse les réglages que Cloudflare ignorerait en silence.
  for (const texte of ['/a', '/a /b 404', '/ /index.html 200', '/a /b 200\n/a /c 200']) assert.throws(() => lireRenvois(texte), /_redirects/, texte);
  for (const texte of ['X-A: b', '/a*b*\n  X-A: b', '/a\n  sans deux points']) assert.throws(() => lireEntetes(texte), /_headers/, texte);
} finally { for (const dossier of faits) fs.rmSync(dossier, { recursive: true, force: true }); }

console.log('Cloudflare : mêmes fichiers que Vercel, aucun renvoi, aucun faux fichier, mêmes protections ✓');
