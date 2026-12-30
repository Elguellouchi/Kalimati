// armoire-muette.spec.mjs — ESSAI, branche à part, jamais fusionnée. Et si le rangement du téléphone ne répondait plus, juste après le passage de la 11.12 à la
// nouvelle version ? Ce que voit la famille, et en combien de temps. On ne prouve pas que cela arrive : on regarde ce que Kalimati ferait. Site local, enfant inventé.
// REPARE=oui : le même essai avec la réparation proposée (sw.js de la branche reparation-rangement-muet, copié ici sous le nom sw-repare.js).
// CAS = rien | medias (l'armoire des sons et des images) | tout (tout le rangement) ; puis « ligne » ou « avion ».
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from '@playwright/test';
import { ancienneVersion, ouvrirSite, publier } from './site-compteur.mjs';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'muette-'));
const attendre = (ms) => new Promise((r) => { setTimeout(r, ms); });
const auPlus = (p, ms) => Promise.race([p.catch((e) => `erreur : ${String(e.message || e).split('\n')[0]}`), attendre(ms).then(() => 'pas de réponse')]);
// Placé avant le code de Kalimati : dès que la nouvelle version prend la place, les lectures choisies ne répondent plus jamais.
const MUET = (quoi) => `(() => { const jamais = () => new Promise(() => {}); let muet = false; const vise = (nom) => ${quoi === 'tout' ? 'true' : "/medias/.test(nom)"};
self.addEventListener('activate', () => { muet = true; }); setTimeout(() => { const r = self.registration; if (self.serviceWorker ? self.serviceWorker.state === 'activated' : r.active && !r.installing && !r.waiting) muet = true; }, 0);
const A = CacheStorage.prototype; const C = Cache.prototype; const noms = new WeakMap(); const ouvrir = A.open;
A.open = function (nom) { return muet && vise(nom) ? jamais() : ouvrir.call(this, nom).then((c) => { noms.set(c, nom); return c; }); };
for (const m of ${quoi === 'tout' ? "['match', 'keys', 'has', 'delete']" : "['match']"}) { const vrai = A[m]; A[m] = function (...a) { return muet ? jamais() : vrai.apply(this, a); }; }
for (const m of ['match', 'keys', 'put', 'delete']) { const vrai = C[m]; C[m] = function (...a) { return muet && vise(noms.get(this) || '') ? jamais() : vrai.apply(this, a); }; } })();
`;
for (const cas of (process.env.CAS || 'rien-ligne').split(',')) {
  test(`rangement qui ne répond plus : ${cas}`, async ({ playwright, browserName, contextOptions }) => {
    test.setTimeout(8 * 60_000); const [quoi, reseau] = cas.split('-');
    const ancienne = publier(`m12-${cas}`, { source: ancienneVersion('e14fbbb', path.join(TMP, `v12-${cas}`)) }); const nouvelle = publier(`m18-${cas}`);
    if (process.env.REPARE === 'oui') { const f = path.join(nouvelle, 'sw.js'); const vieux = fs.readFileSync(f, 'utf8'); const empreinte = /const EMPREINTE = [^\n]*/.exec(vieux)[0]; fs.writeFileSync(f, fs.readFileSync('tools/e2e/sw-repare.js', 'utf8').replace(/const EMPREINTE = [^\n]*/, () => empreinte)); }
    if (quoi !== 'rien') { const f = path.join(nouvelle, 'sw.js'); fs.writeFileSync(f, MUET(quoi) + fs.readFileSync(f, 'utf8')); }
    const site = await ouvrirSite(ancienne); const contexte = await playwright[browserName].launchPersistentContext(path.join(TMP, `mem-${cas}`), { ...contextOptions, baseURL: site.url });
    let page = await contexte.newPage(); await page.goto(site.url);
    for (let i = 0; i < 200 && !(await page.evaluate(async () => (await (await caches.open('kalimati-v11-12')).keys()).length > 4400).catch(() => false)); i += 1) await attendre(1000);
    await page.close(); await site.compte({ calme: 2000 }); site.dossier = nouvelle;
    page = await contexte.newPage(); await page.goto(site.url);
    const prete = () => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting)).catch(() => false);
    for (let i = 0; i < 120 && !(await prete()); i += 1) await attendre(500);
    await site.compte({ calme: 2000 }); console.log(`CAS ${cas} ${browserName} : nouvelle version prête ${await prete()}`); await page.close(); await attendre(1500);
    if (reseau === 'avion') await contexte.setOffline(true);
    for (const fois of [1, 2]) {
      page = await contexte.newPage(); const t0 = Date.now(); let chargee = 'jamais'; page.on('load', () => { chargee = `${Date.now() - t0} ms`; });
      page.goto(site.url, { timeout: 170_000 }).catch(() => {});
      const vue = await page.locator('.home-grid .tile-talk').waitFor({ state: 'visible', timeout: 60_000 }).then(() => `${Date.now() - t0} ms`, () => 'PAS VUE en 60 s');
      await attendre(5000);
      const dit = await auPlus(page.evaluate(() => ({ version: document.querySelector('meta[name="kalimati-version"]')?.content, lu: document.readyState, images: document.images.length, vides: [...document.images].filter((i) => !i.complete || !i.naturalWidth).length, corps: document.body?.innerText.replace(/\s+/g, ' ').slice(0, 90) })), 8000);
      console.log(`CAS ${cas} ${browserName} ouverture ${fois} : accueil vu en ${vue} ; page finie : ${chargee} ; ${JSON.stringify(dit)}`);
      if (!vue.startsWith('PAS')) {
        const t1 = Date.now(); await page.locator('.home-grid .tile-talk').click({ timeout: 10_000 }).catch(() => {}); await page.locator('.cards-grid img, .talk-grid img, .card img').first().waitFor({ state: 'attached', timeout: 15_000 }).catch(() => {}); await attendre(3000);
        const parler = await auPlus(page.evaluate(() => { const vues = [...document.images].filter((i) => i.getBoundingClientRect().width > 8); return { images: vues.length, vides: vues.filter((i) => !i.complete || !i.naturalWidth).length, texte: document.body.innerText.replace(/\s+/g, ' ').slice(0, 120) }; }), 8000);
        console.log(`CAS ${cas} ${browserName} ouverture ${fois}, Parler après ${Date.now() - t1} ms : ${JSON.stringify(parler)}`);
        await attendre(6000); fs.mkdirSync('images-essai', { recursive: true }); await page.screenshot({ path: `images-essai/${cas}-repare-${process.env.REPARE}-${fois}.png` }).catch(() => {}); console.log(`CAS ${cas} ${browserName} réparé ${process.env.REPARE} ouverture ${fois}, Parler après ${Date.now() - t1} ms : ${JSON.stringify(await auPlus(page.evaluate(() => { const vues = [...document.images].filter((i) => i.getBoundingClientRect().width > 8); return { images: vues.length, vides: vues.filter((i) => !i.complete || !i.naturalWidth).length }; }), 8000))}`);
      }
      await page.close(); await attendre(1000);
    }
    await contexte.close(); await site.fermer();
  });
}
