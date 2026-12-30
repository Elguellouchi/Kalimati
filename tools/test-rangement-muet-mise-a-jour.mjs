#!/usr/bin/env node
// test-rangement-muet-mise-a-jour.mjs — 11.19 : deux règles ensemble. Une mise à jour ne demande que les sons nouveaux ou refaits (version légère) ;
// et un rangement qui se tait ne laisse jamais une carte sans image ni sans son (test-rangement-muet.mjs). Ici, il se tait PENDANT la mise à jour.
// Un son refait garde son nom (« triangle », refusé puis refait le 30/12/2026) : l'ancien ne doit jamais passer pour le nouveau, ni l'inverse.
// Le vrai sw.js, dans un faux téléphone. SW_AVANT=<fichier> part d'un autre sw.js, par exemple celui de la version en ligne.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { attendre, petitSite, telephone } from './faux-telephone.mjs';

let count = 0; const rates = [];
async function check(name, fn) { try { await fn(); count += 1; console.log(`✅ ${name}`); } catch (erreur) { rates.push(name); console.log(`❌ ${name}\n   ${String(erreur.message).split('\n').slice(0, 6).join('\n   ')}`); } }
const avantSw = process.env.SW_AVANT ? { sw: fs.readFileSync(process.env.SW_AVANT, 'utf8') } : {};
const A = petitSite({ version: 'v11-18', ...avantSw });
const B = petitSite({ version: 'v11-19', change: (f, poser) => { poser('app.js', 'app v11.19'); poser('modules/m3.js', 'm3 refait'); poser('voix/dr/c-s31.mp3', 'triangle refait'); poser('voix/dr/c-neuf.mp3', 'son neuf'); poser('voix/dr/c-neuf2.mp3', 'son neuf 2'); } });
const NOUVEAUX = ['voix/dr/c-neuf.mp3', 'voix/dr/c-neuf2.mp3', 'voix/dr/c-s31.mp3'];
const REFAIT = (site) => `voix/dr/c-s31.mp3?h=${site.index.h['c-s31']}`; const PAREIL = `voix/dr/c-s33.mp3?h=${A.index.h['c-s33']}`; const IMAGE = 'assets/mulberry/i3.svg';
const contenu = (site, nom) => String(site.fichiers.get(nom.split('?')[0]));
const lire = async (t, nom, options, ms = 2500) => { const r = await Promise.race([t.lire(nom, options), attendre(ms).then(() => null)]); return r ? { code: r.status, texte: await r.text() } : { code: 0, texte: 'aucune réponse' }; };
const medias = (demandes) => demandes.filter((d) => /^(voix\/(fr|dr)\/.*\.mp3|assets\/(mulberry|emoji)\/|paquets\/(sons|images))/.test(d)).sort();
const enA = async () => { const t = telephone(A); await t.ouvrir(); await t.fini(); await t.ouvrir(); return t; };
// La page ouverte et tout son code viennent d'une seule version. Rend cette version.
const uneVersion = async (t, quoi) => {
  const page = await lire(t, '', { mode: 'navigate' }); const site = [A, B].find((s) => contenu(s, 'index.html') === page.texte); assert.ok(site, `${quoi} : la page est entière (${page.code})`);
  for (const nom of ['app.js', 'modules/m3.js', 'modules/m7.js']) assert.equal((await lire(t, nom)).texte, contenu(site, nom), `${quoi} : ${nom}`);
  return site;
};
// Tant que l'ancien sw.js travaille encore (SW_AVANT, la 11.18 en ligne), un rangement muet peut laisser une carte vide : la réparation n'est pas
// encore là. Mais jamais un autre son, ni une autre image.
const cartes = async (t, site, quoi, videPermis = false) => { for (const nom of [IMAGE, PAREIL, REFAIT(site)]) { const r = await lire(t, nom, {}, videPermis ? 700 : 2500); if (videPermis && r.code !== 200) continue; assert.equal(r.texte, contenu(site, nom), `${quoi} : ${nom}`); } };

await check('Quand tout va bien : la mise à jour demande les trois sons nouveaux ou refaits, une fois chacun, puis plus rien', async () => {
  const t = await enA(); t.site = B; const debut = t.demandes.length;
  await t.ouvrir(); assert.equal(await t.fermer(), true); await t.ouvrir();
  assert.deepEqual(medias(t.demandes.slice(debut)), NOUVEAUX); assert.equal(await uneVersion(t, 'après'), B);
  const ensuite = t.demandes.length; await cartes(t, B, 'après'); assert.equal((await lire(t, 'voix/dr/c-neuf.mp3?h=' + B.index.h['c-neuf'])).texte, 'son neuf'); assert.deepEqual(t.demandes.slice(ensuite), [], 'aucune demande pour ce qui est gardé');
  t.reseau = false; t.arreter(); await cartes(t, B, 'sans internet');
});
await check('Le rangement se tait à n’importe quel moment de la mise à jour : l’application s’ouvre, une seule version, les bons sons', async () => {
  const vues = new Set();
  for (let moment = 1; moment <= 9; moment += 1) {
    const t = await enA(); t.site = B; const debut = t.demandes.length;
    t.panne = () => { if (t.demandes.length - debut >= moment) t.muet = true; }; await Promise.race([t.ouvrir({ fond: false }), attendre(900)]); t.muet = true; t.panne = null;
    if (moment % 2) t.arreter(); if (moment % 3 === 0 && t.attente) await Promise.race([t.fermer(), attendre(300)]);
    const site = await uneVersion(t, `moment ${moment}, muet`); vues.add(site.version); await cartes(t, site, `moment ${moment}, muet`, Boolean(avantSw.sw) && t.actif.source.includes("'v11-18'"));
    // Le téléphone est redémarré : le rangement répond de nouveau, la mise à jour finit.
    t.muet = false; t.arreter(); for (let i = 0; i < 4; i += 1) { await t.ouvrir(); await t.fermer(); }
    assert.equal(await uneVersion(t, `moment ${moment}, après`), B); await cartes(t, B, `moment ${moment}, après`);
    const ensuite = t.demandes.length; await cartes(t, B, 'encore'); assert.deepEqual(t.demandes.slice(ensuite), []);
    t.reseau = false; t.arreter(); await cartes(t, B, `moment ${moment}, sans internet`);
  }
  assert.ok(vues.has('v11-19'), [...vues].join());
});
await check('Nouvelle version en place, armoire des sons muette : le son refait, jamais l’ancien ; une page restée ouverte n’entend jamais un autre son à la place du sien', async () => {
  const t = await enA(); t.site = B; await t.ouvrir(); await t.fermer(); await t.ouvrir(); t.muette = /medias/; t.arreter();
  assert.equal(await uneVersion(t, 'muette'), B); await cartes(t, B, 'muette');
  const vieux = await lire(t, REFAIT(A)); assert.ok(vieux.code !== 200 || vieux.texte === contenu(A, REFAIT(A)), JSON.stringify(vieux)); assert.notEqual(vieux.texte, 'triangle refait');
});
await check('Le site rend encore l’ancien son (copie en retard) : silence, jamais l’ancien à la place du nouveau', async () => {
  const t = await enA(); t.site = B; await t.ouvrir(); await t.fermer(); await t.ouvrir(); t.muette = /medias/; t.arreter(); await uneVersion(t, 'muette');
  t.panne = (chemin) => (chemin === 'voix/dr/c-s31.mp3' ? A.fichiers.get(chemin) : null);
  const r = await lire(t, REFAIT(B)); assert.notEqual(r.texte, contenu(A, REFAIT(A))); assert.notEqual(r.code, 200, JSON.stringify(r));
});
await check('Mise à jour finie, armoire muette puis réveillée : la copie reprend la main, sans demande de plus', async () => {
  const t = await enA(); t.site = B; await t.ouvrir(); await t.fermer(); await t.ouvrir(); t.muette = /medias/; t.arreter(); await uneVersion(t, 'muette'); await cartes(t, B, 'muette');
  t.muette = null; t.arreter(); await uneVersion(t, 'réveillée'); const debut = t.demandes.length; await cartes(t, B, 'réveillée'); assert.deepEqual(t.demandes.slice(debut), []);
});

if (rates.length) { console.log(`\n${rates.length} contrôles rouges sur ${count + rates.length}.`); process.exit(1); }
console.log(`\n🎉 test-rangement-muet-mise-a-jour : OK (${count} contrôles).`);
process.exit(0);
