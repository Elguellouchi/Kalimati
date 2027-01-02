// bandeau-rappel.js — Le bandeau « C'est l'heure des toilettes », en haut de tous les écrans (01/01/2027, partie 2). La logique est dans rappel-toilettes.js.
// Cadenas fermé : trois cartes de Parler, « Fini », « Attends » et « Non ». Mêmes dessins, mêmes mots, mêmes sons. Aucune note, aucune étoile, aucun mot du jour :
//   « Non » gonflerait les refus, et « Attends » les messages. On n'affiche jamais un compte de « Non » : il servirait à gronder.
// Cadenas ouvert : la note de l'adulte, à l'heure ou plus tard si l'enfant a touché « Fini » ou « Non ».
// Dépendances : data.js, speech.js, util.js, languages.js, tap-engine.js, donnees-famille.js, db-fallback.js, rappel-toilettes.js, ex-social.js, error-log.js.
// API exportée : createBandeauRappel, carteOuOrigine.
// État partagé : aucun ; ce que le bandeau montre reste dans createBandeauRappel.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-partie-2-a.mjs.
import { defaultCards, TOILET_CARD_ID } from '../data.js';
import { sayCard, speak, stopSpeaking } from '../speech.js';
import { h } from './util.js';
import { getDarijaScript, spokenUi, ui } from './languages.js';
import { bindTap, tapFeedback } from './tap-engine.js';
import { TROP_VITE_MS } from './deux-touchers.js';
import { pareil } from './donnees-famille.js';
import { isFallbackMode } from './db-fallback.js';
import { ECRITURE_REFUSEE } from './ex-social.js';
import { annulerPassage, enAttente, identite, montrerRappel, neRienNoter, NOTE_VISIBLE_MS, noterPassage, PREMIERE_SECONDE_MS, RAPPEL_CHANGE, remettreADixMinutes, repondreAuRappel, sonne, toiletReminder, vueDuBandeau } from './rappel-toilettes.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const noter = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `caught_${code}:${error?.name || 'error'}`, { module: 'modules/bandeau-rappel.js', sev: 'warn' });

// La carte de la famille, avec sa photo, sa voix et son mot. Supprimée ou cachée dans Parler, l'enfant garde la réponse, avec le dessin et le mot d'origine.
let origine = null;
export function carteOuOrigine(cards, id) {
  const carte = cards.find((c) => c.id === id && !c.hidden);
  if (carte) return carte;
  origine ||= new Map(defaultCards().map((c) => [c.id, c]));
  return origine.get(id);
}
const REPONSES = ['c-base-fini', 'c-base-attends', 'c-base-non'];

// app : { state, cardElement, cardVisual } (app.js).
export function createBandeauRappel(app) {
  const { state } = app;
  let lu = null; // le rappel, lu la dernière fois
  let note = null; // ce qui vient d'être noté : « Noté ✔ » et « Annuler »
  let refus = false; // le téléphone n'a pas pu écrire la note
  let peint = []; // ce qui est à l'écran : rien n'est redessiné sous le doigt si rien n'a changé
  let montreA = 0; // heure où les cartes de l'enfant sont apparues
  let annonce = ''; // la dernière sonnerie dite à voix haute
  let occupe = false; // un toucher à la fois
  let choisie = ''; // la carte que l'enfant vient de toucher : elle reste un court instant, entourée
  let tenirJusqua = 0;
  let lecture = 0;

  const carteDe = (id) => carteOuOrigine(state.cards, id);
  const unir = (texte) => texte.replace(/« /g, '«\u00a0').replace(/ (?=[»:?!]|h\b)/g, '\u00a0').replace(/(\d\u00a0h) /, '$1\u00a0'); // un guillemet ne passe pas seul à la ligne
  const entete = (texte, suite = null) => h('div', { class: 'reminder-tete' }, h('span', { class: 'reminder-dessin', 'aria-hidden': 'true' }, app.cardVisual(carteDe(TOILET_CARD_ID))), h('strong', {}, unir(texte)), suite);
  const titre = () => ui('toiletTime', state.lang);

  // ---------- Ce que fait chaque bouton ----------
  async function agir(action) {
    if (occupe) return;
    occupe = true;
    refus = false;
    try { await action(); } catch (error) { noter('rappel_reponse_non_gardee', error); refus = true; }
    lu = await toiletReminder.get().catch(() => lu);
    occupe = false; // le bouton touché reste à l'écran jusqu'à ce dessin : avant lui, un deuxième toucher écrivait la même note deux fois
    peindre();
    relire();
  }
  // Un toucher parti juste avant la fermeture du cadenas n'écrit rien.
  const adulte = (action) => () => { if (state.parent) void agir(action); };
  const bouton = (texte, cls, action) => h('button', { type: 'button', class: `btn ${cls}`, onclick: adulte(action) }, texte);
  const resultats = (tard) => [['dry', 'toiletDry'], ['accident', 'toiletAccident']].map(([kind, mot]) => bouton(ui(mot, state.lang), 'note-egale', async () => {
    const fait = await noterPassage(kind, { tard });
    if (!fait) return;
    note = { ...fait, fin: Date.now() + NOTE_VISIBLE_MS };
    setTimeout(peindre, NOTE_VISIBLE_MS + 50);
  }));
  const tenue = () => { const reste = tenirJusqua - Date.now(); if (!choisie || reste <= 0 || reste > TROP_VITE_MS || state.parent) choisie = ''; return Boolean(choisie); };
  const carteReponse = (id) => {
    const carte = carteDe(id);
    const el = app.cardElement(carte, { small: true, className: 'reminder-carte' });
    return bindTap(el, () => {
      tapFeedback(el); stopSpeaking(); sayCard(carte, state.lang);
      const depuis = Date.now() - montreA;
      if (state.parent || tenue() || (depuis >= 0 && depuis < PREMIERE_SECONDE_MS)) return;
      // Le bandeau partait au premier toucher : le deuxième, d'un doigt nerveux, tombait sur ce qui était dessous (une carte de Parler, un jeu). La carte touchée reste
      // donc un instant, entourée ; l'enfant voit aussi que sa réponse est prise.
      choisie = id; tenirJusqua = Date.now() + TROP_VITE_MS;
      for (const c of document.querySelectorAll('#reminder .reminder-carte')) c.classList.toggle('choisie', c === el);
      setTimeout(() => { el.classList.remove('choisie'); peindre(); }, TROP_VITE_MS + 20);
      void agir(() => (id === 'c-base-attends' ? remettreADixMinutes(lu) : repondreAuRappel(lu, id === 'c-base-fini' ? 'fini' : 'non')));
    }, { key: `rappel-${id}` });
  };

  // ---------- Les quatre visages du bandeau ----------
  const pourAdulte = (...contenu) => [h('div', { class: 'reminder-adulte rating-adult' }, ...contenu)];
  const rangee = (...boutons) => h('div', { class: 'reminder-boutons' }, ...boutons);
  const vueEnfant = () => [entete(titre()), h('div', { class: 'reminder-cartes', 'data-scan-scope': 'rappel', 'data-scan-last': '1' }, REPONSES.map(carteReponse))];
  const vueAdulte = () => pourAdulte(entete(titre()), rangee(resultats(false), bouton(ui('toiletSnooze', state.lang), 'ghost', () => remettreADixMinutes(lu))));
  const vueAttente = () => {
    const { heure, mot } = enAttente(lu, Date.now());
    const passage = new Date(heure);
    const [h24, minutes] = [passage.getHours(), String(passage.getMinutes()).padStart(2, '0')];
    return pourAdulte(entete(mot === 'non' ? `${h24} h ${minutes}, l'enfant a touché « Non ». À noter :` : `${h24} h ${minutes}, l'enfant a touché « Fini ». À noter :`),
      rangee(resultats(true), bouton('Ne rien noter', 'ghost', () => neRienNoter(lu))));
  };
  const vueNotee = () => pourAdulte(entete('Noté ✔', bouton('Annuler', 'ghost reminder-annuler', async () => { const fait = note; if (fait) await annulerPassage(fait); note = null; })));
  const VUES = { enfant: vueEnfant, adulte: vueAdulte, attente: vueAttente, note: vueNotee };

  function peindre() {
    const bandeau = document.getElementById('reminder');
    if (!bandeau || (tenue() && !bandeau.hidden)) return;
    if (!state.parent) refus = false;
    const maintenant = Date.now();
    const vue = lu ? vueDuBandeau(lu, { parent: state.parent === true, maintenant, note }) : '';
    if (note && maintenant >= note.fin) note = null;
    const attente = vue === 'attente' ? enAttente(lu, maintenant) : null;
    const neuf = vue ? [vue, identite(lu), attente?.id, attente?.heure, note, refus, state.lang, getDarijaScript(), state.amazighScript, ...[TOILET_CARD_ID, ...REPONSES].map(carteDe)] : [''];
    if (neuf.length === peint.length && neuf.every((x, i) => pareil(x, peint[i]))) return; // une synchro relit toutes les cartes : mêmes cartes, rien à redessiner
    peint = neuf;
    bandeau.hidden = !vue;
    bandeau.replaceChildren(...(vue ? VUES[vue]() : []), refus ? h('p', { class: 'note rating-adult' }, ECRITURE_REFUSEE) : null);
    if (vue === 'enfant') montreA = maintenant;
  }

  // Lit le rappel et l'heure. Bandeau doux, sans son agressif : la phrase est dite une fois par sonnerie.
  async function verifier() {
    if (occupe) return;
    lecture += 1;
    const tour = lecture;
    if (isFallbackMode()) { lu = null; peindre(); return; } // L1-07 : base indisponible, on n'essaie pas de lire le rappel
    const r = await toiletReminder.get();
    if (tour !== lecture || occupe) return; // une lecture plus récente est partie
    lu = r;
    const sonnerie = sonne(r, Date.now()) ? `${identite(r)}|${r.next}` : '';
    peindre();
    if (!sonnerie || sonnerie === annonce) return;
    annonce = sonnerie;
    const said = spokenUi('toiletTime', state.lang);
    speak(said.text, { lang: said.lang });
    await montrerRappel(r);
  }
  const relire = () => { verifier().catch((error) => { noter('rappel_illisible', error); peindre(); }); };

  // Le cadenas et la langue changent le bandeau tout de suite (renderAll), sans attendre les trente secondes.
  document.addEventListener('kalimati-parent', peindre);
  document.addEventListener(RAPPEL_CHANGE, relire);
  document.addEventListener('kalimati-data-updated', relire);
  // « Noté ✔ » s'en va au toucher suivant.
  document.addEventListener('click', (event) => { if (note && !occupe && !event.target?.closest?.('.reminder-annuler')) { note = null; peindre(); } }, true);

  return { verifier, redessiner: () => { peint = []; peindre(); } };
}
