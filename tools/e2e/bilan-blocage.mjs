// bilan-blocage.mjs — MESURE, branche à part, jamais fusionnée. Dans les deux essais qui se sont arrêtés une fois : si une page ne finit pas de s'ouvrir
// en 40 s, dire tout ce que le navigateur sait, puis essayer une autre page, attendre, recharger, fermer et rouvrir le navigateur. Rien d'autre ne change.
const attendre = (ms) => new Promise((r) => { setTimeout(r, ms); });
const auPlus = (promesse, ms, sinon = 'pas de réponse') => Promise.race([promesse.catch((e) => `erreur : ${String(e.message || e).split('\n')[0]}`), attendre(ms).then(() => sinon)]);
const etat = (page) => auPlus(page.evaluate(async () => {
  const vite = (p) => Promise.race([Promise.resolve(p).catch((e) => String(e)), new Promise((r) => { setTimeout(() => r('muet'), 2500); })]);
  const r = await vite(navigator.serviceWorker.getRegistration()); const tuile = document.querySelector('.home-grid .tile-talk');
  return { lu: document.readyState, version: document.querySelector('meta[name="kalimati-version"]')?.content, accueilVisible: Boolean(tuile?.getBoundingClientRect().width), tenue: navigator.serviceWorker.controller?.state,
    installe: r?.installing?.state, attend: r?.waiting?.state, actif: r?.active?.state, armoires: await vite(caches.keys()), uneReponse: await vite(caches.match('/app.js').then((x) => Boolean(x))),
    recus: performance.getEntriesByType('resource').length, imagesPasFinies: [...document.images].filter((i) => !i.complete).map((i) => i.src).slice(0, 5), corps: document.body?.innerText.slice(0, 80) };
}), 9000);
export async function allerOuDire(contexte, page, url, demandes = () => []) {
  const enCours = new Map(); const journal = []; const t0 = Date.now(); const noter = (q) => journal.push(`${Date.now() - t0} ${q}`);
  page.on('request', (r) => enCours.set(r, Date.now())); page.on('requestfinished', (r) => enCours.delete(r)); page.on('requestfailed', (r) => { enCours.delete(r); noter(`ratée ${r.url()} ${r.failure()?.errorText}`); });
  page.on('framenavigated', (f) => noter(`arrivée ${f.url()}`)); page.on('domcontentloaded', () => noter('lue')); page.on('load', () => noter('chargée')); page.on('crash', () => noter('PLANTÉE'));
  const avant = demandes().length; const dit = await page.goto(url, { timeout: 40_000 }).then(() => '', (e) => String(e.message).split('\n')[0]); globalThis.__ouvertures = (globalThis.__ouvertures || 0) + 1;
  if (!dit) return;
  console.log(`BLOQUÉE ${url} : ${dit} (ouverture n° ${globalThis.__ouvertures} de cette machine)`); console.log('BLOQUÉE journal :', journal.join(' | '));
  console.log('BLOQUÉE en cours :', [...enCours].slice(0, 12).map(([r, q]) => `${r.resourceType()} ${r.url()} depuis ${Date.now() - q} ms`).join(' ; ')); console.log('BLOQUÉE état :', JSON.stringify(await etat(page)));
  console.log('BLOQUÉE demandes au site :', JSON.stringify(demandes().slice(avant).slice(-30).map((d) => `${d.chemin ?? d.adresse ?? d.url} ${d.code ?? ''}`)));
  const autre = await contexte.newPage(); const q = Date.now(); const ditAutre = await autre.goto(url, { timeout: 20_000 }).then(() => `ouverte en ${Date.now() - q} ms`, (e) => String(e.message).split('\n')[0]); console.log('BLOQUÉE autre page :', ditAutre, JSON.stringify(await etat(autre)));
  await attendre(45_000); console.log('BLOQUÉE plus tard :', journal.slice(-3).join(' | '), JSON.stringify(await etat(page)));
  console.log('BLOQUÉE rechargée :', await page.reload({ timeout: 20_000 }).then(() => 'oui', (e) => String(e.message).split('\n')[0]), JSON.stringify(await etat(page)));
  throw new Error('page bloquée');
}
