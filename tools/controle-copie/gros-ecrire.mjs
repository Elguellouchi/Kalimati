// gros-ecrire.mjs <nombre de vidéos> <fichier> : fabrique une vraie sauvegarde avec le code de l'application, et la pose sur le disque avec ses empreintes.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const racine = fileURLToPath(new URL('../../', import.meta.url)); await import(`${racine}tools/page-factice.mjs`); const B = await import(`${racine}backup.js`);
const alea = (n) => { const o = new Uint8Array(n); for (let i = 0; i < n; i += 65536) crypto.getRandomValues(o.subarray(i, Math.min(n, i + 65536))); return o; };
const sha = async (b) => Buffer.from(await crypto.subtle.digest('SHA-256', await b.arrayBuffer())).toString('hex');
const [combien, ou] = [Number(process.argv[2]), process.argv[3]]; const cartes = []; const sommes = {};
for (let i = 0; i < combien; i += 1) { const video = new Blob([alea(15 * 1024 * 1024)], { type: 'video/mp4' }); sommes[`c-film-${i}`] = await sha(video); cartes.push({ id: `c-film-${i}`, cat: 'jouer', fr: `Mot ${i} é`, dr: `كلمة ${i} 😀`, ar: 'كَلِمَة', emoji: '🛝', order: 900 + i, video, photo: null, audios: {} }); }
const f = await B.buildBackupFile({ cards: cartes, includeMedia: true }); const w = fs.createWriteStream(ou); for await (const c of f.stream()) if (!w.write(c)) await new Promise((r) => { w.once('drain', r); });
w.end(); await new Promise((r) => { w.once('close', r); }); fs.writeFileSync(`${ou}.sommes`, JSON.stringify(sommes)); console.log(ou, f.size); process.exit(0);
