// test-lot-al-capteurs.mjs — Lot AL : micro et caméra toujours refermés, un seul à la fois ; réglage lu puis écrit d'un bloc.
import assert from 'node:assert/strict';
globalThis.window = globalThis; globalThis.document = { addEventListener() {}, documentElement: {} };
const { creerMicro, creerCamera, sonGarde } = await import('../modules/capteurs.js');

const attente = () => { let ouvre; const p = new Promise((r) => { ouvre = r; }); return { p, ouvre }; };
let arrets = 0;
{ // double toucher : un seul micro demandé
  let demandes = 0; const a = attente();
  const micro = creerMicro({ enregistreur: async () => { demandes += 1; await a.p; return async () => { arrets += 1; return new Blob(['x']); }; } });
  const un = micro.enregistrer(); const deux = micro.enregistrer();
  a.ouvre(); assert.equal(await un, true); assert.equal(await deux, false); assert.equal(demandes, 1);
  assert.equal((await micro.arreter()).size, 1); assert.equal(arrets, 1); assert.equal(await micro.arreter(), null);
}
{ // écran quitté pendant la demande : le micro obtenu est refermé
  arrets = 0; const a = attente();
  const micro = creerMicro({ enregistreur: async () => { await a.p; return async () => { arrets += 1; return null; }; } });
  const un = micro.enregistrer(); micro.fermer(); a.ouvre();
  assert.equal(await un, false); assert.equal(arrets, 1); assert.equal(micro.occupe, false);
}
{ // alive() est faux après fermeture, vrai avant
  const a = attente(); let vu = null;
  const micro = creerMicro({ ecouteur: async ({ alive }) => { await a.p; vu = alive(); return null; } });
  const un = micro.ecouter(); micro.fermer(); a.ouvre(); assert.equal(await un, false); assert.equal(vu, false);
}
{ // refus du micro : l'erreur remonte, et on peut réessayer
  let n = 0; const micro = creerMicro({ enregistreur: async () => { n += 1; if (n === 1) throw new Error('refus'); return async () => null; } });
  await assert.rejects(micro.enregistrer(), /refus/); assert.equal(await micro.enregistrer(), true);
}
{ // caméra : fermée pendant la demande, ou touchée deux fois
  let coupes = 0; const flux = () => ({ getTracks: () => [{ stop: () => { coupes += 1; } }] });
  const a = attente(); const cam = creerCamera({ demander: async () => { await a.p; return flux(); } });
  const un = cam.ouvrir({}); assert.equal(await cam.ouvrir({}), null); cam.fermer(); a.ouvre();
  assert.equal(await un, null); assert.equal(coupes, 1);
  const ok = creerCamera({ demander: async () => flux() }); assert.ok(await ok.ouvrir({})); ok.fermer(); assert.equal(coupes, 2); assert.equal(ok.ouverte, false);
}
assert.equal(sonGarde(new Blob([])), null); assert.equal(sonGarde(null), null); assert.equal(sonGarde(new Blob(['a'])).size, 1);
console.log('✅ Lot AL — micro et caméra : un seul à la fois, toujours refermés, jamais un son vide');
