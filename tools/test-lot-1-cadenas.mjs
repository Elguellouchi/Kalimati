// test-lot-1-cadenas.mjs — Lot 1 (11.18), points 1.e, 1.d (« Nos vraies photos »), 1.c (la place du bouton) et 1.f (la question au retour).
// La vraie application est ouverte dans Node (page-factice.mjs) : le cadenas est vraiment touché, page par page et fenêtre par fenêtre.
// Usage : node tools/test-lot-1-cadenas.mjs. Chaque partie échoue sur la 11.15. Tout est inventé : aucun enfant réel.
import { dodo, ouvrirLApplication, partir } from './page-factice.mjs';

const erreurs = []; let controles = 0;
const vrai = (ok, message) => { controles += 1; if (!ok) erreurs.push(message); return Boolean(ok); };
const M = (f) => import(`../modules/${f}.js`);
const rangement = new Map([['kalimati-demander-genre', '1']]);
globalThis.localStorage = { getItem: (k) => rangement.get(k) ?? null, setItem: (k, v) => rangement.set(k, String(v)), removeItem: (k) => rangement.delete(k) };
const app = await ouvrirLApplication({ lang: 'fr', onboardingDone: true });
const { state } = app; const vue = document.getElementById('view'); const cadenas = document.getElementById('lock');
const texte = (n) => (n?.textContent || '').replace(/\s+/g, ' ').trim();
const jusque = async (test, ms = 4000) => { for (let i = 0; i < ms / 20; i += 1) { if (test()) return true; await dodo(20); } return false; };
const ouvrir = async (espace) => { state.parent = true; app.openSpace(espace); app.renderAll(); await dodo(60); await jusque(() => vue.firstChild && !vue.querySelector('.skeleton'), 3000); };
const fermer = async () => { cadenas.click(); await dodo(60); };
// Ce qu'un enfant ne doit jamais avoir devant lui.
const ADULTE = /réservés? (?:aux adultes|à l’adulte)|Restez appuyé 3 secondes|PEI|Console|dossiers?\b|Espace (?:Psy|orthophoniste)|thérapeute/;

// ---------- 1.f : la question au retour d'une sauvegarde ----------
const question = () => document.querySelectorAll('dialog').find((d) => /fille ou un garçon/.test(texte(d) + (d.getAttribute('aria-label') || '')));
vrai(await jusque(question, 1500), '1.f : à la réouverture après une restauration, Kalimati demande « fille ou garçon »');
vrai(!rangement.has('kalimati-demander-genre'), '1.f : la demande ne revient pas à chaque ouverture'); question()?.remove();

// ---------- 1.c : la place du bouton ----------
const section = (n) => { let x = n; while (x && !(x.attrs?.id || '').startsWith('hub-') && !x.dataset?.hub && !/hub-section/.test(x.className || '')) x = x.parentElement; return texte(x).slice(0, 60); };
const reglages = document.getElementById('setting-sheet-btn'); const lien = document.getElementById('share-grid-btn');
vrai(/Imprimer mes réglages/.test(texte(reglages)), '1.c : le bouton dit « Imprimer mes réglages »'); vrai(/^Grille et cartes/.test(section(reglages)), `1.c : il est rangé dans « Grille et cartes » (${section(reglages)})`); vrai(/^Partage/.test(section(lien)), '1.c : « Partager la grille » reste dans « Partage »');

// ---------- 1.e : chaque page, puis chaque fenêtre ----------
for (const espace of ['progress', 'cabinet']) {
  await ouvrir(espace); const ouverte = () => state.space === espace && ADULTE.test(texte(vue)) || texte(vue).length > 40; vrai(await jusque(ouverte, 4000), `1.e : la page « ${espace} » s’ouvre pour l’adulte`);
  await fermer(); vrai(state.parent === false, `1.e, ${espace} : le cadenas est fermé`); vrai(state.space === 'home', `1.e, ${espace} : l’enfant revient à l’accueil (il est sur « ${state.space} »)`); vrai(!ADULTE.test(texte(vue)), `1.e, ${espace} : aucun texte pour adulte devant lui (${texte(vue).slice(0, 80)})`);
  // Le cadenas se ferme pendant que la page arrive encore.
  state.parent = true; app.openSpace(espace); app.renderAll(); cadenas.click(); await dodo(500); vrai(state.space === 'home' && !ADULTE.test(texte(vue)), `1.e, ${espace} : fermé pendant l’ouverture, l’enfant est aussi à l’accueil (${texte(vue).slice(0, 80)})`);
}
// Les pages de l'enfant : il reste où il est.
for (const espace of ['home', 'talk', 'session', 'routines', 'emotions', 'clinique']) { await ouvrir(espace); await fermer(); await dodo(200); vrai(state.space === espace, `1.e, ${espace} : l’enfant garde sa page`); vrai(!/réservés aux adultes|Restez appuyé/.test(texte(vue)), `1.e, ${espace} : sans phrase pour adulte`); }

// Les fenêtres d'adulte posées sur la page.
const fenetres = () => document.body.children.filter((n) => /overlay|lotx|carnet|about-me/.test(n.className || '') && !n.hidden);
const { openAboutMeEditor, openAboutMeSheet } = await M('about-me'); const { openCarnetScreen, openCarnetChooser } = await M('carnet-ui'); const { openBriefScreen } = await M('brief-view'); const { openPeriodScreen, openTipsScreen } = await M('focus-goals-ui');
const aEssayer = [['« Sur moi », côté adulte', () => openAboutMeEditor('fr')], ['carnet du jour', () => openCarnetScreen({ lang: 'fr' })], ['« ＋ Noter »', () => openCarnetChooser({ lang: 'fr' })], ['résumé pour le rendez-vous', () => openBriefScreen({ lang: 'fr' })],
  ['objectifs de la période', () => openPeriodScreen({ lang: 'fr' })], ['fiches conseils', () => openTipsScreen({ lang: 'fr' })]];
for (const [nom, faire] of aEssayer) {
  await ouvrir('home'); for (const f of fenetres()) f.remove(); void faire(); vrai(await jusque(() => fenetres().length, 2000), `1.e, ${nom} : la fenêtre s’ouvre`); await dodo(80);
  await fermer(); vrai(!fenetres().length, `1.e, ${nom} : elle se ferme avec le cadenas`); vrai(state.space === 'home', `1.e, ${nom} : l’enfant voit son accueil`);
  // Et si elle met du temps à arriver.
  await ouvrir('home'); void faire(); cadenas.click(); await dodo(400); vrai(!fenetres().length, `1.e, ${nom} : fermée aussi quand elle arrive après le cadenas`); for (const f of fenetres()) f.remove();
}
await ouvrir('home'); void openAboutMeSheet('fr'); await jusque(() => fenetres().length, 1500); await fermer(); vrai(fenetres().length, '1.e : la fiche « Sur moi », lue avec l’enfant, reste ouverte'); for (const f of fenetres()) f.remove();

// ---------- 1.d : « Nos vraies photos » ----------
await ouvrir('home'); const barre = document.getElementById('parent-bar'); const bascule = document.getElementById('pb-toggle');
if (!barre.classList.contains('open')) bascule.click(); await dodo(20); vrai(barre.classList.contains('open'), '1.d : les réglages sont ouverts');
partir(document.getElementById('photos'), 'click'); await dodo(200); vrai(!barre.classList.contains('open'), '1.d : toucher « Nos vraies photos » referme les réglages, la page se voit');

if (erreurs.length) { console.error(`❌ ${erreurs.length} défaut(s) sur ${controles} contrôles :\n   ${erreurs.join('\n   ')}`); process.exit(1); }
console.log(`✅ Lot 1, cadenas : ${controles} contrôles (pages, fenêtres, ouverture lente, photos, question au retour).`);
process.exit(0);
