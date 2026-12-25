// Mesure seulement (branche de contrôle, jamais à fusionner) : combien de temps la copie met à répondre quand Safari se réveille, et ce que coûte chaque ouverture.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ancienneVersion, ouvrirSite, publier } from './site-compteur.mjs';
const UDID = process.env.UDID; const SAFARI = 'com.apple.mobilesafari'; const FOIS = Number(process.env.FOIS || 10);
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const simctl = (...args) => { try { return execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', timeout: 90000 }); } catch (e) { return `échec ${args[0]} ${String(e.message).slice(0, 80)}`; } };
const ouvrir = async (url) => { for (let i = 0; i < 6; i += 1) { if (!simctl('openurl', UDID, url).startsWith('échec')) return; await pause(8000); } };
const commit = process.env.COMMIT; const source = ancienneVersion(commit, `/tmp/v-${commit}`); const B = publier('b', { source });
// Des chronomètres dans le sw.js servi, sans rien changer à ce qu'il décide.
const sw = path.join(B, 'sw.js'); let texte = fs.readFileSync(sw, 'utf8');
const mettre = (avant, apres) => { if (!texte.includes(avant)) throw new Error(`chronomètre impossible : ${avant.slice(0, 50)}`); texte = texte.replace(avant, () => apres); };
mettre("self.addEventListener('install'", "const zzNe = Date.now(); const zzNote = (quoi) => { fetch(`zz-note?${encodeURIComponent(`${Date.now() - zzNe} ms ${quoi}`)}`).catch(() => {}); };\nself.addEventListener('install'");
mettre("self.addEventListener('fetch', (event) => {\n  const { request } = event;", `self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.mode === 'navigate') { const zzT = Date.now(); const zz = (n) => () => zzNote(n + ' après ' + (Date.now() - zzT)); zzNote('page demandée');
    lireListe().then(zz('liste lue')); copieUtilisable().then((x) => zz('copie utilisable ' + JSON.stringify(x))()); setTimeout(() => zzNote('à 5 s, muette=' + muette), 5000); }`);
fs.writeFileSync(sw, texte);
const site = await ouvrirSite(B); const notes = [];
const ajouter = Array.prototype.push;
const surveiller = () => { site.demandes.push = function push(d) { if (d.chemin === 'zz-note') { notes.push(decodeURIComponent(d.recherche.slice(1))); return this.length; } d.apres = Date.now(); return ajouter.call(this, d); }; };
await ouvrir('http://127.0.0.1:9/'); await pause(15000);
const occupes = [];
for (let n = 0; n <= FOIS; n += 1) {
  // Les dernières ouvertures se font sur une machine très occupée, comme un vieux téléphone.
  if (n === FOIS - 3) for (let i = 0; i < 8; i += 1) occupes.push(spawn('sh', ['-c', 'while :; do :; done'], { stdio: 'ignore' }));
  simctl('terminate', UDID, SAFARI); await pause(1200); site.zero(); surveiller(); notes.length = 0;
  const t = Date.now(); await ouvrir(`${site.url}/`); while (!site.demandes.length && Date.now() - t < 60000) await pause(200);
  const c = await site.compte({ calme: n ? 6000 : 9000, max: 200000 });
  console.log(`RÉVEIL ${commit} | ${n ? `réouverture ${n}` : 'première ouverture'}${occupes.length ? ' (machine occupée)' : ''} | ${c.total} demandes | ${notes.join(' ; ')}`);
}
occupes.forEach((p) => p.kill('SIGKILL'));
process.exit(0);
