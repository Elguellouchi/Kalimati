// build-cloudflare.mjs — prépare le dossier publié par Cloudflare Pages. Lancé par Cloudflare, sans aucune dépendance ni demande à internet.
//
// Les fichiers de l'application sont ceux de Vercel, fabriqués par le même outil (build-vercel.mjs). S'ajoutent seulement trois fichiers de
// tools/cloudflare/ : _redirects et _headers (réglages lus par Cloudflare, jamais servis) et 404.html (un fichier absent doit se dire absent).
//
// En ligne : seulement la branche écrite ci-dessous, à choisir comme « Production branch » chez Cloudflare. Toute autre branche, ou un lancement à la
// main, donne un essai rangé sous /essai/ : il ne peut rien écrire sur le serveur des familles. Une erreur de réglage ne publie donc jamais par accident.
//
// Réglages à saisir chez Cloudflare : docs/cloudflare-pages.md. Contrôle : tools/test-cloudflare.mjs.
// Usage : node tools/build-cloudflare.mjs [--out .vercel-site-cloudflare]
import { spawnSync } from 'node:child_process';
import { cpSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const BRANCHE_EN_LIGNE = 'site-cloudflare';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const place = process.argv.indexOf('--out');
const out = place > 0 ? process.argv[place + 1] : '.vercel-site-cloudflare';
const mode = process.env.CF_PAGES_BRANCH === BRANCHE_EN_LIGNE ? 'production' : 'preview';

// build-vercel.mjs refuse une sortie hors du dépôt, et s'arrête s'il manque un seul fichier : la publication s'arrête alors aussi.
const fait = spawnSync(process.execPath, [resolve(ROOT, 'tools/build-vercel.mjs'), '--out', out, '--mode', mode], { cwd: ROOT, stdio: 'inherit' });
if (fait.status !== 0) process.exit(fait.status || 1);
cpSync(resolve(ROOT, 'tools/cloudflare'), resolve(ROOT, out), { recursive: true });
console.log(`Cloudflare Pages : ${mode === 'production' ? 'site en ligne, à la racine' : `essai, sous /essai/ (branche ${process.env.CF_PAGES_BRANCH || 'inconnue'})`}`);
