// voix-lisibles.spec.mjs — 24/12 : 770 anciennes phrases darija ont été raccourcies trame par trame (tools/raccourcir-silences.py).
// Le vrai navigateur lit-il chaque son livré en entier ? Il le décode comme l'application (decodeAudioData, voir modules/voice-audio.js),
// puis on compare la durée parlée et le plus long silence à tools/mesures-voix.json. Un son illisible, coupé ou décalé se voit ici.
// Ensuite, quelques sons de chaque débit vont jusqu'au bout dans le lecteur ordinaire (new Audio), l'autre chemin de l'application.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mesurerPcm } from '../mesurer-voix.mjs';

const lire = (chemin) => JSON.parse(readFileSync(new URL(`../../${chemin}`, import.meta.url), 'utf8'));
const NAVIGATEURS = ['iphone-13-webkit', 'pixel-5-chromium'];
const LOT = 120; const ECART = 0.08; // secondes : les décodeurs n'arrondissent pas tous pareil

// Safari commence un fichier quelques millisecondes plus tôt ou plus tard que l'outil de mesure. Un souffle à la limite du seuil tombe alors dans une autre
// tranche de 10 ms, et le silence compté passe de 0,20 à 0,40 s pour le même son (19 sons sur 3 353 le 24/12). On compare donc au même découpage :
// un des décalages de moins de 10 ms doit retrouver ET la durée parlée ET le silence. Un son coupé ou abîmé n'en retrouve aucun.
const memeSon = (pcm, [, parle, , trou]) => {
  for (let d = 0; d < 240; d += 8) { const [p, , t] = mesurerPcm(pcm.subarray(d * 2)); if (Math.abs(p - parle) <= ECART && Math.abs(t - trou) <= ECART) return true; }
  return false;
};

// Lit les trames du fichier (MPEG 2, couche 3, 24 kHz) : débit et nombre d'échantillons à entendre. L'étiquette du début ne contient pas de son.
const DEBITS = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const trames = (id) => {
  const b = readFileSync(new URL(`../../voix/dr/${id}.mp3`, import.meta.url)); let nombre = 0; let debit = 0;
  let i = b.toString('latin1', 0, 3) === 'ID3' ? 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) : 0;
  while (i + 4 <= b.length && b[i] === 0xFF) {
    const etiquette = /^(Xing|Info)$/.test(b.toString('latin1', i + 13, i + 17));
    if (!etiquette) { nombre += 1; debit = DEBITS[b[i + 2] >> 4]; }
    i += (3 * DEBITS[b[i + 2] >> 4]) + ((b[i + 2] >> 1) & 1);
  }
  return { debit, taille: nombre * 576 };
};
const MARGE = 2400; // 0,1 s : ce qu'un lecteur saute au début et à la fin, écrit dans l'étiquette

test('chaque son darija livré est lu en entier par ce navigateur', async ({ page }, testInfo) => {
  test.skip(!NAVIGATEURS.includes(testInfo.project.name), 'un seul passage par moteur');
  test.setTimeout(600_000);
  const mesures = lire('tools/mesures-voix.json'); const ids = Object.keys(lire('voix/index.json').dr);
  expect(ids.length).toBeGreaterThan(3000);
  await page.goto('/voix/index.json'); // une page de l'adresse du site, sans l'application : rien d'autre ne lit de son
  const fautes = [];
  for (let k = 0; k < ids.length; k += LOT) {
    const lot = ids.slice(k, k + LOT);
    const lus = await page.evaluate(async (noms) => {
      const contexte = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 24000);
      const un = async (id) => {
        try {
          const octets = await (await fetch(`/voix/dr/${id}.mp3`)).arrayBuffer();
          const son = (await contexte.decodeAudioData(octets)).getChannelData(0);
          const pcm = new Int16Array(son.length); for (let i = 0; i < son.length; i += 1) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(son[i] * 32768)));
          const brut = new Uint8Array(pcm.buffer); let texte = '';
          for (let i = 0; i < brut.length; i += 32768) texte += String.fromCharCode(...brut.subarray(i, i + 32768));
          return btoa(texte);
        } catch (err) { return `!${err?.name || err}`; }
      };
      const out = []; for (let i = 0; i < noms.length; i += 8) out.push(...await Promise.all(noms.slice(i, i + 8).map(un)));
      return out;
    }, lot);
    lot.forEach((id, i) => {
      if (lus[i][0] === '!') { fautes.push(`${id} : illisible (${lus[i].slice(1)})`); return; }
      const pcm = Buffer.from(lus[i], 'base64'); const { taille } = trames(id);
      if (Math.abs(pcm.length / 2 - taille) > MARGE) { fautes.push(`${id} : ${pcm.length / 2} échantillons lus sur ${taille}`); return; }
      if (memeSon(pcm, mesures[id])) return;
      const [parle, , trou] = mesurerPcm(pcm); fautes.push(`${id} : ${parle} s parlées au lieu de ${mesures[id][1]}, silence ${trou} s au lieu de ${mesures[id][3]}`);
    });
  }
  console.log(`${testInfo.project.name} : ${ids.length} sons décodés, ${fautes.length} faute(s)`);
  expect.soft(fautes).toEqual([]); // la suite tourne quand même : les deux chemins sont jugés à chaque passage

  // Le lecteur ordinaire : trois sons de chaque débit, joués sans volume jusqu'à la fin.
  const parDebit = {}; for (const id of ids) (parDebit[trames(id).debit] ||= []).push(id);
  const choisis = Object.values(parDebit).flatMap((l) => [l[0], l[l.length >> 1], l.at(-1)]);
  const joues = await page.evaluate((noms) => Promise.all(noms.map((id) => new Promise((fin) => {
    const a = new Audio(`/voix/dr/${id}.mp3`); a.muted = true;
    const garde = setTimeout(() => fin(`${id} : pas fini, arrêté à ${a.currentTime} s sur ${a.duration}`), 30_000);
    a.onended = () => { clearTimeout(garde); fin(a.currentTime > 0.3 ? '' : `${id} : fini à ${a.currentTime} s`); };
    a.onerror = () => { clearTimeout(garde); fin(`${id} : erreur ${a.error?.code}`); };
    a.play().catch((e) => { clearTimeout(garde); fin(`${id} : ${e.name}`); });
  }))), choisis);
  console.log(`${testInfo.project.name} : ${choisis.length} sons joués jusqu’au bout, débits ${Object.keys(parDebit).join(', ')} kbit/s`);
  expect(joues.filter(Boolean)).toEqual([]);
});
