// Mesure seulement (jamais à fusionner) : passage 11.12 → 11.13 dans le Safari du simulateur, daté étape par étape.
import { execFileSync } from 'node:child_process';
import { ancienneVersion, ouvrirSite, publier, versionSuivante } from './site-compteur.mjs';
import { lignes, temoins } from './zz-passage.mjs';
const UDID = process.env.UDID; const SAFARI = 'com.apple.mobilesafari'; const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const simctl = (...args) => { try { return execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', timeout: 90000 }); } catch (e) { return `échec ${args[0]} ${String(e.message).slice(0, 80)}`; } };
const ouvrir = async (url) => { for (let i = 0; i < 6; i += 1) { if (!simctl('openurl', UDID, url).startsWith('échec')) return; await pause(8000); } };
const A = publier('a', { source: ancienneVersion('e14fbbb', '/tmp/v-e14fbbb') }); const B = versionSuivante(publier('b'), 'b2', '98.0', temoins);
await ouvrir('http://127.0.0.1:9/'); await pause(15000);
for (let essai = 1; essai <= 3; essai += 1) {
  const site = await ouvrirSite(A);
  for (const [quoi, dossier] of [['11.12, installée', A], ['11.12, rouverte', A], ['passage', B], ['ensuite', B], ['ensuite', B]]) {
    simctl('terminate', UDID, SAFARI); await pause(1500); site.dossier = dossier; site.zero(); const t = Date.now(); await ouvrir(`${site.url}/`); while (!site.demandes.length && Date.now() - t < 60000) await pause(200);
    const debut = site.demandes[0]?.quand || t; await pause(5000); await site.compte({ calme: dossier === B ? 20000 : 9000, max: 200000 });
    console.log(`PASSAGE simulateur ${essai} | ${quoi} | ${site.demandes.filter((d) => d.chemin !== 'zz-note').length} demandes | ${lignes(site, debut)}`.slice(0, 1500));
  }
  await site.fermer();
}
process.exit(0);
