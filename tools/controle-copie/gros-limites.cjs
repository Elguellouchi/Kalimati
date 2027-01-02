// gros-limites.cjs <adresse avant> <adresse après> <moteur> <fichier de sortie> : ce que rend le navigateur au-delà de sa limite, sans rien supposer ;
// puis une sauvegarde de 27 vidéos avec mot de passe, fabriquée et relue par l'ancien et le nouveau code.
const pw = require('playwright'); const fs = require('fs');
(async () => {
  const [avant, apres, moteur, sortie] = process.argv.slice(2); const R = { moteur, limites: {} }; const garder = () => fs.writeFileSync(sortie, JSON.stringify(R, null, 1));
  const surPage = async (adresse, faire, arg) => { const nav = await pw[moteur].launchPersistentContext(fs.mkdtempSync('/tmp/tel-')); const page = await nav.newPage(); let tombee = null; const chute = new Promise((r) => { page.on('crash', () => { tombee = 'LA PAGE EST TOMBÉE'; r(tombee); }); });
    try { await page.goto(adresse); await page.waitForTimeout(2500); return await Promise.race([page.evaluate(faire, arg).catch((e) => `erreur : ${String(e.message).slice(0, 160)}`), chute, new Promise((r) => { setTimeout(r, 170000, 'trop long'); })]); } finally { await nav.close().catch(() => {}); } };
  for (const taille of [3e8, 4.2e8]) {
    R.limites[`lire ${taille / 1e6} Mo en base64 (FileReader)`] = await surPage(apres, async (n) => { const b = new Blob([new Uint8Array(n)]); return new Promise((r) => { const f = new FileReader(); f.onload = () => r(`${typeof f.result} de ${String(f.result).length} lettres, sans erreur`); f.onerror = () => r(`erreur dite : ${f.error?.name}`); f.readAsDataURL(b); }); }, taille); garder();
    R.limites[`btoa de ${taille / 1e6} Mo`] = await surPage(apres, (n) => { try { return `${btoa('a'.repeat(n)).length} lettres, sans erreur`; } catch (e) { return `erreur dite : ${e.name} ${e.message}`; } }, taille); garder();
  }
  for (const [nom, adresse] of [['avant', avant], ['apres', apres]]) for (const combien of [10, 22, 27]) {
    R[`${nom}, mot de passe, ${combien} vidéos`] = await surPage(adresse, async (n) => {
      const B = await import('/backup.js'); const hex = async (b) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))).join('.'); const cards = []; const sommes = {}; const r = {};
      for (let i = 0; i < n; i += 1) { const o = new Uint8Array(15 * 1024 * 1024); for (let k = 0; k < o.length; k += 65536) crypto.getRandomValues(o.subarray(k, k + 65536)); const video = new Blob([o], { type: 'video/mp4' }); sommes[`c-${i}`] = await hex(video); cards.push({ id: `c-${i}`, cat: 'jouer', fr: 'é', dr: '😀', video, photo: null, audios: {} }); }
      try { const clair = await B.buildBackupFile({ cards, includeMedia: true }); r.clair = clair.size; const f = await B.encryptBackupFile(clair, 'balancoire-verte-2026'); r.chiffre = f.size; const lu = await B.readBackup(f, 'balancoire-verte-2026'); let bons = 0; for (const c of lu.cards) if (c.video && await hex(c.video) === sommes[c.id]) bons += 1; r.revenues = `${bons} sur ${n}`; } catch (e) { r.erreur = `${e.name} : ${e.message}`.slice(0, 160); }
      return r;
    }, combien); garder();
  }
  console.log(JSON.stringify(R, null, 1)); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
