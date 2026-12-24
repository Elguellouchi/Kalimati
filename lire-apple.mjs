// lire-apple.mjs <dossier de l'application> : chaque son darija passe par le décodeur d'Apple (le même que sur iPhone), puis on compare aux mesures.
import { execFile } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const APP = path.resolve(process.argv[2]);
const { mesurerPcm } = await import(pathToFileURL(path.join(APP, 'tools/mesurer-voix.mjs')).href);
const lire = (f) => JSON.parse(readFileSync(path.join(APP, f), 'utf8'));
const mesures = lire('tools/mesures-voix.json'); const ids = Object.keys(lire('voix/index.json').dr);
const T = mkdtempSync(path.join(tmpdir(), 'sons-')); const fautes = []; let k = 0; let pire = 0;
const convertir = (id) => new Promise((ok) => { execFile('afconvert', ['-f', 'WAVE', '-d', 'LEI16@24000', '-c', '1', path.join(APP, `voix/dr/${id}.mp3`), path.join(T, `${id}.wav`)], (e, o, err) => ok(e ? String(err || e.message).trim() : '')); });
await Promise.all(Array.from({ length: 4 }, async () => {
  while (k < ids.length) {
    const id = ids[k]; k += 1; const mal = await convertir(id);
    if (mal) { fautes.push(`${id} : illisible (${mal})`); continue; }
    const b = readFileSync(path.join(T, `${id}.wav`)); let p = 12;
    while (b.toString('latin1', p, p + 4) !== 'data') p += 8 + b.readUInt32LE(p + 4) + (b.readUInt32LE(p + 4) & 1);
    const pcm = b.subarray(p + 8, p + 8 + b.readUInt32LE(p + 4)); const [parle, , trou] = mesurerPcm(pcm); const [, vParle, , vTrou] = mesures[id];
    // même découpage que dans tools/e2e/voix-lisibles.spec.mjs : le décodeur peut commencer quelques millisecondes ailleurs
    let ecart = 9; for (let d = 0; d < 240 && ecart > 0.03; d += 8) { const [q, , t] = mesurerPcm(pcm.subarray(d * 2)); ecart = Math.min(ecart, Math.max(Math.abs(q - vParle), Math.abs(t - vTrou))); }
    pire = Math.max(pire, ecart);
    if (ecart > 0.08) fautes.push(`${id} : ${parle} s parlées au lieu de ${vParle}, silence ${trou} s au lieu de ${vTrou}`);
    rmSync(path.join(T, `${id}.wav`));
  }
}));
console.log(`Décodeur d'Apple : ${ids.length} sons, ${fautes.length} faute(s), plus grand écart ${pire.toFixed(2)} s`);
fautes.slice(0, 60).forEach((f) => console.log(f)); process.exit(fautes.length ? 1 : 0);
