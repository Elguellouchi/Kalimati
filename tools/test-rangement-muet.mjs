#!/usr/bin/env node
// test-rangement-muet.mjs — le rangement du téléphone ne répond plus, ou répond très tard (déjà vu sur iPhone). Le code de l'application a une limite
// d'attente depuis la 11.13 ; ses images, ses sons et ses listes doivent en avoir une aussi. Sinon l'enfant ouvre Parler devant des cartes sans image.
// Le vrai sw.js, dans un faux téléphone. Ce qui ne doit pas casser : un téléphone lent garde ses copies, jamais un autre son, pas de demande en double.
import assert from 'node:assert/strict';
import { attendre, petitSite, telephone } from './faux-telephone.mjs';

let count = 0; const rates = [];
async function check(name, fn) { try { await fn(); count += 1; console.log(`✅ ${name}`); } catch (erreur) { rates.push(name); console.log(`❌ ${name}\n   ${String(erreur.message).split('\n')[0]}`); } }
const A = petitSite({ version: 'v11-13' });
const B = petitSite({ version: 'v11-14', change: (f, poser) => { poser('app.js', 'app v11.14'); poser('voix/dr/c-s31.mp3', 'son 31 refait'); } });
const IMAGE = 'assets/mulberry/i3.svg'; const SON = `voix/dr/c-s31.mp3?h=${A.index.h['c-s31']}`;
const prete = async () => { const t = telephone(A); await t.verifier(); await t.fini(); await t.ouvrir(); await t.ouvrir(); return t; };
const avant = (promesse, ms = 1500) => Promise.race([promesse, attendre(ms).then(() => null)]);
const texte = async (t, nom, options, ms) => { const r = await avant(t.lire(nom, options), ms); return r ? `${r.status} ${await r.text()}` : 'aucune réponse'; };
const bon = (site, nom) => `200 ${site.fichiers.get(nom.split('?')[0])}`;

await check('Tout le rangement est muet : après la page, les images, les sons et les listes viennent du site', async () => {
  const t = await prete(); t.muet = true; t.arreter();
  assert.equal(await texte(t, '', { mode: 'navigate' }), bon(A, 'index.html')); assert.equal(await texte(t, 'app.js'), bon(A, 'app.js'));
  for (const nom of ['icons/icon-192.png', 'assets/manifest.json', IMAGE, SON]) assert.equal(await texte(t, nom), bon(A, nom), nom);
});
await check('Seule l’armoire des sons et des images est muette : une carte montre son image et dit son mot', async () => {
  const t = await prete(); t.muette = /medias/; t.arreter();
  assert.equal(await texte(t, '', { mode: 'navigate' }), bon(A, 'index.html'));
  for (const nom of [IMAGE, SON]) assert.equal(await texte(t, nom), bon(A, nom), nom);
  const morceau = await avant(t.lire(SON, { range: 'bytes=0-3' })); assert.equal(morceau?.status, 206, 'un son demandé par morceaux, comme sur iPhone'); assert.equal(await morceau.text(), 'son ');
});
await check('Le rangement devient muet pendant que l’application est ouverte : les images suivantes arrivent quand même', async () => {
  const t = await prete(); await t.texte(IMAGE); t.muet = true;
  assert.equal(await texte(t, 'assets/mulberry/i7.svg'), bon(A, 'assets/mulberry/i7.svg'));
});
await check('Rangement muet et réseau lent : l’application s’ouvre dès que le site répond', async () => {
  const t = await prete(); t.muet = true; t.arreter(); t.panne = async () => { await attendre(120); };
  assert.equal(await texte(t, '', { mode: 'navigate' }), bon(A, 'index.html')); assert.equal(await texte(t, 'app.js', {}, 2500), bon(A, 'app.js')); assert.equal(await texte(t, 'modules/m3.js'), bon(A, 'modules/m3.js'));
});
await check('Le site commence à répondre, puis traîne ou se coupe : la copie entière, jamais une moitié de fichier', async () => {
  for (const effet of ['traine', 'moitie']) {
    const t = await prete(); for (const [nom, a] of t.armoires) if (/^kalimati-v/.test(nom)) for (const cle of [...a.keys()]) if (cle.includes('paquets/confiance')) a.delete(cle);
    t.arreter(); t.panne = () => effet; assert.equal(await texte(t, 'modules/m3.js'), bon(A, 'modules/m3.js'), effet);
  }
});
await check('Téléphone très lent, sans internet : l’image et le son de la copie arrivent, même tard', async () => {
  const t = await prete(); t.reseau = false; t.reveil = 1100; t.arreter();
  const [image, son] = await Promise.all([texte(t, IMAGE, {}, 3000), texte(t, SON, {}, 3000)]);
  assert.equal(image, bon(A, IMAGE)); assert.equal(son, bon(A, SON));
});
await check('Téléphone lent, le site a refait ce mot : le son de la copie, jamais l’autre', async () => {
  const t = await prete(); t.site = B; t.reveil = 1100; t.arreter();
  assert.equal(await texte(t, SON, {}, 3000), bon(A, SON));
});
await check('Armoire muette, une borne wifi répond à la place du site : ni un autre son, ni une page à la place d’une image', async () => {
  const t = await prete(); t.muette = /medias/; t.arreter(); t.panne = () => Buffer.from('<html>portail wifi</html>');
  for (const nom of [SON, IMAGE]) assert.doesNotMatch(await texte(t, nom), /portail/, nom);
});
await check('Un son absent, réseau lent : une seule demande au site', async () => {
  const t = await prete(); for (const cle of [...t.armoires.get('kalimati-medias').keys()]) if (cle.includes('c-s31.mp3')) t.armoires.get('kalimati-medias').delete(cle);
  t.arreter(); await t.texte('app.js'); const debut = t.demandes.length; t.panne = async () => { await attendre(900); };
  assert.equal(await texte(t, SON, {}, 3000), bon(A, SON)); assert.deepEqual(t.demandes.slice(debut).filter((d) => d.includes('c-s31')).length, 1);
});
await check('Tout va bien : aucune demande au site pour une image ou un son gardés', async () => {
  const t = await prete(); t.arreter(); const debut = t.demandes.length;
  for (const nom of [IMAGE, SON, 'icons/icon-192.png']) assert.equal(await texte(t, nom), bon(A, nom), nom);
  assert.deepEqual(t.demandes.slice(debut), []);
});

if (rates.length) { console.log(`\n${rates.length} contrôles rouges sur ${count + rates.length}.`); process.exit(1); }
console.log(`\n🎉 test-rangement-muet : OK (${count} contrôles).`);
process.exit(0);
