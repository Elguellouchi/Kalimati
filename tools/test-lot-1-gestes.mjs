// test-lot-1-gestes.mjs — Lot 1 (11.18), les quatre réparations choisies par Aziz le 30/12/2026 (« Oui, les quatre ») :
//   T3 ▶ garde sa place dans la barre de phrase ; T1 la page de l'adulte défile où que le doigt se pose ;
//   T2 un double toucher n'écrit et n'efface rien ; T11 un écran s'ouvre en haut. Puis le point 1.m : rien ne bouge au premier mot.
// Ici : le code et les feuilles de style, et la vraie application ouverte dans Node (page-factice.mjs). Les vrais doigts et les vraies places
// sont mesurés dans des navigateurs : tools/e2e/lot-1-gestes.spec.mjs. Chaque partie échoue sur la 11.15. Tout est inventé : aucun enfant réel.
// Usage : node tools/test-lot-1-gestes.mjs
import { existsSync, readdirSync } from 'node:fs';
import { dodo, lire, ouvrirLApplication, partir } from './page-factice.mjs';

const erreurs = []; let controles = 0;
const vrai = (ok, message) => { controles += 1; if (!ok) erreurs.push(message); return Boolean(ok); };
const M = (f) => import(`../modules/${f}.js`);
const jusque = async (test, ms = 4000) => { for (let i = 0; i < ms / 20; i += 1) { if (await test()) return true; await dodo(20); } return false; };
const texte = (n) => (n?.textContent || '').replace(/\s+/g, ' ').trim();

// ---------- Les feuilles de style, règle par règle ----------
const FEUILLES = ['style.css', ...readdirSync(new URL('../css/', import.meta.url)).filter((f) => f.endsWith('.css')).map((f) => `css/${f}`)];
const REGLES = FEUILLES.flatMap((f) => [...lire(f).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ f, sel: m[1].trim().replace(/\s+/g, ' '), corps: m[2] })));
vrai(REGLES.length > 2000, `les feuilles de style sont lues (${REGLES.length} règles)`);

// ---------- T3 : ▶ ne change pas de place ----------
for (const r of REGLES.filter((x) => /\.strip\.empty/.test(x.sel) && /btn-clear|\.clear/.test(x.sel))) {
  vrai(!/display:\s*none/.test(r.corps), `T3 : la croix d’une phrase vide garde sa place, elle ne sort pas de la ligne (${r.f} : ${r.sel})`);
}
vrai(REGLES.some((r) => /\.strip\.empty #btn-clear:not\(\.undo\)/.test(r.sel) && /visibility:\s*hidden/.test(r.corps)), 'T3 : phrase vide, la croix est invisible et ne se touche pas');
const barre = lire('index.html'); const rang = (id) => barre.indexOf(`id="${id}"`);
vrai(rang('strip-cards') < rang('btn-play') && ['btn-back', 'btn-lang', 'btn-twin', 'btn-clear'].every((id) => rang(id) > rang('btn-play')), 'T3 : ▶ reste juste après les mots, tout le reste vient après lui');

// ---------- T1 : la page de l'adulte ----------
const zones = REGLES.filter((r) => /\.board-scroll$/.test(r.sel) && !/grid/.test(r.sel));
vrai(zones.length >= 3, `T1 : les règles de la zone des cartes sont lues (${zones.length})`);
for (const r of zones.filter((x) => /overscroll-behavior|overflow(-y)?:[^;]*auto/.test(x.corps))) {
  vrai(/^body:not\(\.parent\)/.test(r.sel) && /\.talk:not\(\.modeling\)/.test(r.sel), `T1 : la zone des cartes ne garde le doigt que pour l’enfant, jamais cadenas ouvert ni dans « Je montre » (${r.f} : ${r.sel})`);
}
vrai(zones.some((r) => /^body:not\(\.parent\)/.test(r.sel) && /overflow:\s*hidden auto/.test(r.corps) && /contain/.test(r.corps)), 'T1 : pour l’enfant, rien ne change : la grille défile seule');
vrai(zones.some((r) => !/parent/.test(r.sel) && /overflow-x:\s*clip/.test(r.corps)), 'T1 : rien ne déborde de côté, sans refaire une zone qui retient le doigt');

// ---------- T2 : la garde, seule ----------
const deux = await M('deux-touchers');
const garde = deux.sansDoubleToucher;
vrai(typeof garde === 'function', 'T2 : la garde contre le double toucher d’une fenêtre existe');
let horloge = 10_000;
const doigt = (cible, { apres = 0, x = 100, y = 100, ...plus } = {}) => { horloge += apres; return partir(cible, 'click', { isTrusted: true, detail: 1, clientX: x, clientY: y, timeStamp: horloge, ...plus }); };
if (garde) {
  const { h } = await M('util'); const compte = {}; const bouton = (nom) => h('button', { onclick: () => { compte[nom] = (compte[nom] || 0) + 1; } }, nom);
  const ouvre = bouton('ouvre'); const a = bouton('choix'); const b = bouton('autre'); const zone = garde(h('div', {}, a, b)); document.body.append(ouvre, zone);
  const essai = (nom, attendu, message) => { const vu = compte[nom] || 0; compte[nom] = 0; vrai(vu === attendu, `T2 : ${message} (${vu} au lieu de ${attendu})`); };
  doigt(ouvre, { apres: 5000 }); doigt(a, { apres: 120 }); essai('choix', 0, 'le 2e toucher, au même endroit, ne choisit rien');
  doigt(a, { apres: 250 }); essai('choix', 0, 'un 3e toucher nerveux non plus');
  doigt(a, { apres: 700 }); essai('choix', 1, 'un vrai choix, un instant plus tard, marche du premier coup');
  doigt(ouvre, { apres: 5000 }); doigt(a, { apres: 150, x: 100, y: 180 }); essai('choix', 1, 'un choix rapide mais ailleurs marche du premier coup');
  doigt(a, { apres: 5000 }); doigt(a, { apres: 150 }); essai('choix', 2, 'deux touchers sur le même bouton comptent tous les deux');
  doigt(ouvre, { apres: 5000 }); doigt(a, { apres: 100, detail: 0 }); essai('choix', 1, 'le clavier et le contacteur ne sont jamais retenus');
  doigt(ouvre, { apres: 5000 }); partir(a, 'click', { isTrusted: false, detail: 1, clientX: 100, clientY: 100, timeStamp: horloge + 50 }); essai('choix', 1, 'un geste fait par l’application n’est pas un doigt');
  const liste = h('select', {}); zone.append(liste); doigt(ouvre, { apres: 5000 }); partir(liste, 'change', {}); doigt(a, { apres: 200 }); essai('choix', 1, 'une liste changée entre-temps : le toucher suivant est voulu');
  document.elementFromPoint = () => b; doigt(b, { apres: 5000 }); doigt(a, { apres: 200, x: 125 }); essai('choix', 1, 'deux boutons voisins déjà là : les deux comptent'); delete document.elementFromPoint;
  ouvre.remove(); zone.remove();
}
// Chaque fenêtre qui s'ouvre sous le doigt, et où un choix agit tout de suite.
const GARDEES = { 'carnet-ui': /sansDoubleToucher\(overlay\)/, 'backup-ui': /sansDoubleToucher\(h\('dialog', \{ class: 'lang-dialog'/, 'ex-schedule': /sansDoubleToucher\(h\('dialog', \{ class: 'sched-dialog'/, visuals: /sansDoubleToucher\(h\('dialog', \{ id: 'photo-picker'/,
  'rewards-kids': /sansDoubleToucher\(h\('div', \{ class: 'kid-overlay'/, 'fichier-donne': /return sansDoubleToucher\(/, 'plan-famille': /const choix = sansDoubleToucher\(/, onboarding: /const mount = sansDoubleToucher\(/, 'profile-journey': /const mount = sansDoubleToucher\(/, 'admin-files': /sansDoubleToucher\(h\('dialog', \{ class: 'wizard-dialog'/ };
for (const [f, motif] of Object.entries(GARDEES)) vrai(existsSync(new URL(`../modules/${f}.js`, import.meta.url)) && motif.test(lire(`modules/${f}.js`)), `T2 : la fenêtre de ${f}.js est gardée`);

// ---------- La vraie application ----------
const rangement = new Map();
globalThis.localStorage = { getItem: (k) => rangement.get(k) ?? null, setItem: (k, v) => rangement.set(k, String(v)), removeItem: (k) => rangement.delete(k) };
const app = await ouvrirLApplication({ lang: 'fr', onboardingDone: true });
const { state } = app; const vue = document.getElementById('view'); const cadenas = document.getElementById('lock');
const db = await import('../db.js'); const { CARNET_KEY, normalizeCarnet } = await M('carnet');
const notes = async () => normalizeCarnet(await db.getSetting(CARNET_KEY, [])).length;
const espace = async (id, parent) => { state.parent = parent; app.renderAll(); app.openSpace(id); await dodo(60); await jusque(() => vue.firstChild && !vue.querySelector('.skeleton'), 3000); };

// T2, en vrai : « ＋ Noter » touché deux fois.
await espace('home', true); await jusque(() => vue.querySelector('.carnet-quick-btn'), 3000); // machine chargée : l'accueil arrive en deux temps
const plus = vue.querySelector('.carnet-quick-btn'); vrai(plus, 'T2 : « ＋ Noter » est sur l’accueil de l’adulte');
const fenetre = () => document.querySelectorAll('[data-fenetre="carnet-choix"]').at(-1);
const choixDe = (motif) => fenetre()?.querySelectorAll('button').find((b) => motif.test(texte(b)));
if (plus) {
  const avant = await notes();
  doigt(plus, { apres: 5000 }); await jusque(() => choixDe(/Moment difficile/)); vrai(choixDe(/Moment difficile/), 'T2 : la liste s’ouvre au premier toucher');
  doigt(choixDe(/Moment difficile/), { apres: 180 }); await dodo(150);
  vrai(await notes() === avant, 'T2 : un double toucher sur « ＋ Noter » n’écrit aucune note'); vrai(choixDe(/Moment difficile/), 'T2 : la liste reste ouverte, l’adulte choisit');
  if (choixDe(/Moment difficile/)) doigt(choixDe(/Moment difficile/), { apres: 900 });
  vrai(await jusque(async () => await notes() === avant + 1, 1500), 'T2 : un vrai choix écrit sa note du premier coup'); fenetre()?.remove();
}

// T3, en vrai : « ↩ » prend la largeur de la croix.
const croix = document.getElementById('btn-clear'); await espace('talk', false);
state.strip = [{ card: state.cards[0], lang: 'fr' }]; app.renderStrip(); croix.getBoundingClientRect = () => ({ left: 0, top: 0, width: 104, height: 44 });
croix.click(); vrai(texte(croix) === '↩', 'T3 : effacer propose « ↩ »'); vrai(croix.style.minWidth === '104px', `T3 : « ↩ » garde la largeur de « Effacer », ▶ ne glisse pas vers lui (${croix.style.minWidth || 'rien'})`);
croix.click(); vrai(state.strip.length === 1 && !croix.style.minWidth, 'T3 : la phrase revient, et la croix reprend sa largeur'); state.strip = []; app.renderStrip();

// T11 : un autre écran s'ouvre en haut ; le même écran, repeint, ne bouge pas.
for (const [de, vers, parent] of [['progress', 'home', true], ['home', 'talk', true], ['talk', 'home', true], ['cabinet', 'home', true], ['home', 'talk', false], ['session', 'home', false], ['home', 'home', true]]) {
  await espace(de, parent); vue.scrollTop = 640; app.openSpace(vers); vrai(vue.scrollTop === 0, `T11 : de « ${de} » à « ${vers} » (cadenas ${parent ? 'ouvert' : 'fermé'}), la page s’ouvre en haut (${vue.scrollTop})`); await dodo(60);
}
await espace('home', true); vue.scrollTop = 640; cadenas.click(); await dodo(60); vrai(state.parent === false && vue.scrollTop === 0, `T11 : le cadenas se ferme, l’enfant voit le haut de son accueil (${vue.scrollTop})`);
for (const [id, parent] of [['home', true], ['talk', true], ['home', false], ['talk', false]]) {
  await espace(id, parent); vue.scrollTop = 640; app.renderView(); vrai(vue.scrollTop === 640, `T11, ${id} : la même page, repeinte, ne bouge pas (${vue.scrollTop})`);
  document.dispatchEvent(new CustomEvent('kalimati-data-updated')); await dodo(200); vrai(vue.scrollTop === 640, `T11, ${id} : une relecture des données ne remonte pas la page (${vue.scrollTop})`);
  document.dispatchEvent(new CustomEvent('visual-changed', { detail: {} })); await dodo(40); vrai(vue.scrollTop === 640, `T11, ${id} : une photo reçue ne remonte pas la page (${vue.scrollTop})`);
}

// ---------- 1.m (« Oui, ajoute-la », 30/12/2026) : le premier mot n'ajoute et n'enlève aucun bloc sur l'écran de l'enfant ----------
// Les places, au point près, sont mesurées dans de vrais navigateurs : tools/e2e/lot-1-tablette.spec.mjs.
for (const r of REGLES) vrai(!/\.has-phrase/.test(r.sel), `1.m : une règle de style dépend encore de la phrase (${r.f} : ${r.sel})`);
{
  const barreDesTemps = document.getElementById('morph-slot'); const carte = (id) => state.cards.find((c) => c.id === id); const phrase = (...ids) => { state.strip = ids.map((id) => ({ card: carte(id), lang: 'fr' })); app.renderStrip(); };
  // Les blocs de Parler, dans l'ordre, les cartes de la barre des mots rapides, et la place de la barre des temps.
  const blocs = () => JSON.stringify([[...vue.querySelector('.talk').children].map((n) => n.className), [...vue.querySelector('.board-scroll').children].map((n) => `${n.className} ${n.hidden}`), [...vue.querySelectorAll('.quick-card')].map((n) => n.dataset.cardId), barreDesTemps.hidden, barreDesTemps.classList.contains('tient')]);
  state.talkMode = 'coach'; await espace('talk', false); phrase(); app.renderView(); await dodo(30); const vide = blocs(); vrai(/quick-card/.test(vue.innerHTML || '') || vue.querySelectorAll('.quick-card').length >= 6, '1.m : la barre des mots rapides est là, phrase vide');
  vrai(vue.querySelector('.quick-card')?.dataset.cardId === 'c-base-je-veux', '1.m : « Je veux » y est aussi, en premier'); vrai(!vue.querySelector('.talk-start') && !vue.querySelector('.friend-banner'), '1.m : plus de rangée « Pour commencer » ni de Nour au-dessus de la grille');
  vrai(barreDesTemps.hidden === false && Boolean(barreDesTemps.querySelector('.friend-banner')), '1.m : phrase vide, Nour garde la place de la barre des temps');
  for (const [nom, ids] of [['premier mot', ['c-base-je-veux']], ['trois mots', ['c-base-je-veux', 'c-manger-pain', 'c-base-encore']], ['un mot de moins', ['c-base-je-veux', 'c-manger-pain']], ['phrase effacée', []]]) {
    phrase(...ids); await dodo(20); vrai(blocs() === vide, `1.m, ${nom} : les mêmes blocs qu'au départ`); vrai(Boolean(barreDesTemps.querySelector(ids.length ? '.coach-sentence' : '.friend-banner')), `1.m, ${nom} : la barre des temps ou Nour, à la même place`);
    app.renderView(); await dodo(20); vrai(blocs() === vide, `1.m, ${nom}, page repeinte : les mêmes blocs`);
  }
  for (const mode of ['simple', 'aide']) { state.talkMode = mode; phrase(); app.renderView(); await dodo(20); const sans = blocs(); phrase('c-base-je-veux'); await dodo(20); vrai(blocs() === sans && barreDesTemps.hidden, `1.m, façon « ${mode} » : pas de barre des temps, et rien ne change au premier mot`); }
  state.talkMode = 'coach'; phrase('c-base-je-veux'); app.openSpace('home'); await dodo(30); vrai(!barreDesTemps.hidden, '1.m : sur l’accueil, la barre des temps suit la phrase'); phrase(); vrai(!barreDesTemps.hidden && !barreDesTemps.children.length, '1.m : phrase effacée sur l’accueil, la place reste, les tuiles ne montent pas');
  app.openSpace('home'); await dodo(20); vrai(barreDesTemps.hidden, '1.m : l’accueil ouvert de nouveau rend cette place');
}

if (erreurs.length) { console.error(`❌ ${erreurs.length} défaut(s) sur ${controles} contrôles :\n   ${erreurs.join('\n   ')}`); process.exit(1); }
console.log(`✅ Lot 1, gestes : ${controles} contrôles (▶, page de l’adulte, double toucher, haut de page, rien ne bouge au premier mot).`);
process.exit(0);
