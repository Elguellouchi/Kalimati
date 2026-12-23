// imported-grids.js — Lot AL (A18-14, A18-15, A18-16, A18-27, A18-32, A18-39) : une seule façon d'ajouter une grille reçue (fichier,
// QR, lien), de retrouver son dossier après un redémarrage, une restauration ou une synchro, et de la retirer.
// Dépendances : ../db.js, obf.js, carte-partagee.js, lexique-rules.js, db-fallback.js, deux-touchers.js, voice-packs.js, util.js, error-log.js.
// API exportée : grilleTexte, uniqueGridName, catalogueEnvoi, catalogueRecu, copierTexte, demander, addImportedGrids, proposerGrille,
//   refreshImportedGrids, importedGridBox.
// État partagé : allCategories (dossiers), réglages « obfGrids » et « syncDeleted » ; le dernier retrait, annulable 10 secondes.
// Journal erreurs : LOG_TYPES.JS_RUNTIME, LOG_TYPES.STORAGE_QUOTA (nom de l'erreur seulement).
// Tests : tools/test-lot-al-a18.mjs, tools/e2e/obf.spec.mjs, tools/e2e/qr.spec.mjs.
import * as db from '../db.js';
import { creerCatalogue, cut } from './carte-partagee.js';
import { isFallbackMode } from './db-fallback.js';
import { deuxTouchers } from './deux-touchers.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { allCategories, registerExtraCategory } from './lexique-rules.js';
import { ID_GRILLE, REGARDS, gridCategoriesForCards, savedGridEntries } from './obf.js';
import { h } from './util.js';

const MODULE = 'modules/imported-grids.js';
const NOMS_MAX = 200; // un nom est gardé par dossier ; avant, le 21e dossier faisait perdre son nom au premier (A18-32)
const ANNULER_MS = 10000;
const noter = (code, error, type = LOG_TYPES.JS_RUNTIME) => logDiagnostic(type, `${code}:${error?.name || 'error'}`, { module: MODULE, sev: 'warn' });

const FR = {
  memoire: 'La grille est lisible, mais le téléphone n’a pas pu l’enregistrer (mémoire pleine ?). Rien n’a été ajouté.',
  secours: 'Mode secours : rouvrez Kalimati, puis ajoutez la grille.',
  taille: 'Cette grille est prévue pour %c% colonnes. La taille de vos grilles ne change pas.',
  oubliees: 'Cartes non envoyées (sans mot ou sans place) : %n%.',
  retirer: '🗑️ Retirer cette grille',
  encore: 'Toucher encore pour confirmer',
  retirerQuoi: 'Cartes de cette grille qui seront retirées : %n%.',
  retirerPerso: 'Dont cartes avec une photo, une vidéo ou une voix : %p%.',
  retiree: 'Grille retirée.',
  restent: 'Les cartes que vous avez mises vous-même dans ce dossier restent.',
  annuler: 'Annuler',
  rate: 'La grille n’a pas pu être retirée. Réessayez.',
};
const AR = {
  memoire: 'الشبكة مقروءة، لكن الهاتف لم يتمكن من حفظها (الذاكرة ممتلئة؟). لم يُضف شيء.',
  secours: 'وضع الطوارئ: أعد فتح كليماتي ثم أضف الشبكة.',
  taille: 'هذه الشبكة مُعدّة لعدد أعمدة يساوي %c%. حجم شبكاتكم لا يتغيّر.',
  oubliees: 'بطاقات لم تُرسل (بلا كلمة أو بلا مكان): %n%.',
  retirer: '🗑️ إزالة هذه الشبكة',
  encore: 'اضغطوا مرة أخرى للتأكيد',
  retirerQuoi: 'عدد بطاقات هذه الشبكة التي ستُزال: %n%.',
  retirerPerso: 'منها بطاقات فيها صورة أو فيديو أو صوت: %p%.',
  retiree: 'أُزيلت الشبكة.',
  restent: 'البطاقات التي وضعتموها بأنفسكم في هذا المجلد تبقى.',
  annuler: 'تراجع',
  rate: 'تعذّرت إزالة الشبكة. أعد المحاولة.',
};
export function grilleTexte(cle, lang, valeurs = {}) {
  const table = lang === 'dr' || lang === 'ar' ? AR : FR;
  return table[cle].replace(/%([a-z])%/g, (tout, nom) => (nom in valeurs ? String(valeurs[nom]) : tout));
}

export function uniqueGridName(base, pris = []) {
  const names = new Set([...allCategories.flatMap((entry) => [entry.family, entry.fr]), ...pris]);
  let candidate = base;
  let index = 2;
  while (names.has(candidate)) { candidate = `${cut(base, 34)} (${index})`; index += 1; }
  return candidate;
}

// Mots connus de l'application : les cartes de départ, plus le grand lexique (480 Ko) seulement quand il sert.
let complet = null;
async function catalogueDesMots(lexique) {
  if (!lexique) return creerCatalogue();
  complet = complet || import('./lexique-data.js').then((m) => creerCatalogue(m.LEXIQUE.words));
  try {
    return await complet;
  } catch (error) {
    complet = null; // hors ligne une fois : on réessaiera à la prochaine grille
    noter('grid_words_unavailable', error);
    return creerCatalogue();
  }
}

// Pour envoyer des cartes, puis pour en recevoir (mots : [{ m: identifiant du mot, mot: texte }]).
export const catalogueEnvoi = (cards) => catalogueDesMots(cards.some((card) => /^w-/.test(String(card.id)) || /^w-/.test(String(card.wordId))));
export function catalogueRecu(mots) {
  const depart = creerCatalogue();
  return catalogueDesMots(!mots.every(({ m, mot }) => (m && depart.mot(m)) || depart.texte(mot)));
}

const erreur = (cle, lang) => Object.assign(new Error(grilleTexte(cle, lang)), { grille: true });

// Range les noms et le dessin des dossiers dans le réglage « obfGrids », sans jamais retirer ceux des autres dossiers.
const garderNoms = (entrees) => db.updateSetting('obfGrids', (avant) => {
  const ids = new Set(entrees.map((entree) => entree.id));
  return [...savedGridEntries(avant).filter((entree) => !ids.has(entree.id)), ...entrees].slice(-NOMS_MAX);
}).catch((error) => noter('grid_names_save_failed', error));

// grilles : [{ id: 'obf-…', name, cards }]. origine : 'obf', 'qr', 'share' ou 'onb' (dessin du dossier, REGARDS dans obf.js).
// Les cartes d'abord : si le téléphone refuse (mémoire pleine), rien n'est ajouté et l'erreur, prête à montrer, porte grille: true.
export async function addImportedGrids(app, grilles, origine = 'obf') {
  const { state } = app;
  if (isFallbackMode()) throw erreur('secours', state.lang);
  const cards = grilles.flatMap((grille) => grille.cards);
  try {
    await db.putCards(cards);
  } catch (error) {
    noter('grid_cards_save_failed', error, error?.name === 'QuotaExceededError' ? LOG_TYPES.STORAGE_QUOTA : LOG_TYPES.JS_RUNTIME);
    throw erreur('memoire', state.lang);
  }
  const entrees = grilles.map(({ id, name }) => ({ id, name, ...REGARDS[origine] }));
  await garderNoms(entrees);
  for (const dossier of gridCategoriesForCards(cards, entrees)) registerExtraCategory(dossier);
  state.cards = [...state.cards, ...cards];
  state.cat = grilles[0].id;
  state.space = 'talk';
  await redessiner(app);
}

// Copie le texte d'une zone. Rend false quand le téléphone a refusé : le texte est alors sélectionné, à copier à la main (A18-29).
export async function copierTexte(zone) {
  try {
    if (typeof navigator.clipboard?.writeText === 'function') { await navigator.clipboard.writeText(zone.value); return true; }
  } catch (error) { noter('grid_copy_failed', error); }
  zone.focus();
  zone.select();
  try { return document.execCommand?.('copy') === true; } catch (error) { noter('grid_copy_failed', error); return false; }
}

export function demander(message) {
  try { return window.confirm(message); } catch (error) { noter('grid_confirm_failed', error); return false; }
}

// Grille reçue par QR ou par lien. fabriquer({ cat, cols, now, catalogue, locales }) rend { cards } ; question(nombre) rend la phrase
// à poser. Lot AL (A18-03) : la grille prend place dans la taille de CE téléphone ; la taille choisie par la famille ne change jamais.
// Rend l'identifiant du dossier, ou null si l'adulte refuse.
export async function proposerGrille(app, { nom, origine, colonnes, mots, fabriquer, question }) {
  const { state } = app;
  if (isFallbackMode()) throw erreur('secours', state.lang);
  const cols = Number(state.cols) || 4;
  const now = Date.now();
  const id = `obf-${now.toString(36)}`;
  const { cards } = fabriquer({ cat: id, cols, now, catalogue: await catalogueRecu(mots), locales: state.cards });
  const taille = colonnes === cols ? '' : `\n\n${grilleTexte('taille', state.lang, { c: colonnes })}`;
  if (!demander(`${question(cards.length)}${taille}`)) return null;
  await addImportedGrids(app, [{ id, name: uniqueGridName(nom), cards }], origine);
  return id;
}

async function redessiner(app) {
  app.renderSpaces?.();
  app.renderAll?.();
  try { await app.saveLayoutFingerprint?.(app.state.cards); } catch (error) { noter('grid_fingerprint_failed', error); }
}

// Remet les dossiers des grilles déjà dans le téléphone. Appelée au démarrage, et dès que des cartes arrivent sans leur dossier
// (restauration, synchro). Rend le nombre de dossiers ajoutés ou renommés.
export async function refreshImportedGrids(cards) {
  let change = 0;
  try {
    for (const dossier of gridCategoriesForCards(cards, await db.getSetting('obfGrids'))) {
      if (registerExtraCategory(dossier)) { change += 1; continue; }
      const connu = allCategories.find((entry) => entry.id === dossier.id);
      // Le nom est arrivé après les cartes : le dossier « Grille importée » le prend. Un dossier déjà nommé garde le sien.
      if (connu.fr === 'Grille importée' && dossier.fr !== connu.fr) { Object.assign(connu, dossier); change += 1; }
    }
  } catch (error) { noter('obf_grids_restore_failed', error); }
  return change;
}

// ---------- Retirer une grille ajoutée (A18-16) ----------
const recue = (card) => /^(?:obf|qr|share|onb)-/.test(String(card.id));
const aPerso = (card) => Boolean(card.photo || card.video || Object.keys(card.audios || {}).length);
let retrait = null; // { cards, dossier, minuteur }

const marquer = (cards, retirees) => db.updateSetting('syncDeleted', (avant) => {
  const marques = { ...(avant || {}) };
  for (const { id } of cards) { if (retirees) marques[`cards:${id}`] = Date.now(); else delete marques[`cards:${id}`]; }
  return marques;
}).catch((error) => noter('grid_delete_marks_failed', error));

// Après le délai d'annulation : les photos partagées et les voix amazighes de ces cartes partent aussi, comme dans l'éditeur (A08-28).
async function oublier(cards, app) {
  try {
    const { removeParentAmazighVoicesOfCard } = await import('./voice-packs.js');
    for (const { id } of cards.filter((card) => !app.state.cards.some((autre) => autre.id === card.id))) {
      await removeParentAmazighVoicesOfCard(id);
      await db.deleteVisualOverride(`card:${id}`);
    }
  } catch (error) { noter('grid_forget_failed', error); }
}

function finirRetrait(app) {
  if (!retrait) return;
  const { cards, minuteur } = retrait;
  clearTimeout(minuteur);
  retrait = null;
  document.querySelector('.imported-grid-box[data-retrait]')?.remove();
  void oublier(cards, app);
}

async function retirer(app, id) {
  const { state } = app;
  finirRetrait(app);
  const cards = state.cards.filter((card) => card.cat === id && recue(card));
  const ids = new Set(cards.map((card) => card.id));
  const faites = [];
  try {
    for (const card of cards) { await db.deleteCard(card.id); faites.push(card); }
  } catch (error) {
    if (faites.length) await db.putCards(faites).catch((err) => noter('grid_restore_failed', err)); // jamais une grille à moitié retirée
    throw error;
  }
  await marquer(cards, true);
  state.cards = state.cards.filter((card) => !ids.has(card.id));
  state.strip = (state.strip || []).filter((item) => !ids.has(item.card.id));
  // Un dossier où l'adulte a mis d'autres cartes reste, avec elles.
  const rang = allCategories.findIndex((entry) => entry.id === id);
  const garde = state.cards.some((card) => card.cat === id);
  const dossier = !garde && rang >= 0 ? allCategories.splice(rang, 1)[0] : null;
  if (!garde) state.cat = allCategories[0].id;
  retrait = { cards, dossier, garde, minuteur: setTimeout(() => finirRetrait(app), ANNULER_MS) };
  await redessiner(app);
}

async function annuler(app) {
  if (!retrait) return;
  const { cards, dossier, minuteur } = retrait;
  clearTimeout(minuteur);
  const maintenant = Date.now();
  const retour = cards.map((card) => ({ ...card, updatedAt: maintenant }));
  await db.putCards(retour);
  retrait = null;
  await marquer(cards, false);
  if (dossier) registerExtraCategory(dossier);
  app.state.cards = [...app.state.cards, ...retour];
  app.state.cat = cards[0].cat;
  await redessiner(app);
}

// Bloc des options adultes de Parler : « Retirer cette grille » dans le dossier d'une grille ajoutée, ou « Annuler » juste après.
// Rend null pour un dossier d'origine : il ne peut pas être retiré.
export function importedGridBox(app) {
  const { state } = app;
  if (!state.parent || isFallbackMode()) return null;
  const t = (cle, valeurs) => grilleTexte(cle, state.lang, valeurs);
  const note = h('span', { class: 'pb-hint', role: 'status', 'aria-live': 'polite' });
  if (retrait) {
    const undo = h('button', {
      type: 'button', class: 'btn primary',
      onclick: async () => {
        undo.disabled = true;
        try { await annuler(app); } catch (error) { noter('grid_undo_failed', error); undo.disabled = false; note.textContent = t('memoire'); }
      },
    }, t('annuler'));
    note.textContent = `${t('retiree')}${retrait.garde ? ` ${t('restent')}` : ''}`;
    return h('div', { class: 'row wrap imported-grid-box', 'data-retrait': '1' }, note, undo);
  }
  if (!ID_GRILLE.test(String(state.cat))) return null;
  const cartes = state.cards.filter((card) => card.cat === state.cat && recue(card));
  if (!cartes.length) return null;
  const garde = deuxTouchers({ delai: 6000 });
  const bouton = h('button', {
    type: 'button', class: 'btn ghost',
    onclick: async () => {
      const perso = cartes.filter(aPerso).length;
      const oui = garde.confirme({
        montrer: () => {
          bouton.textContent = t('encore');
          note.textContent = `${t('retirerQuoi', { n: cartes.length })}${perso ? ` ${t('retirerPerso', { p: perso })}` : ''}`;
        },
        cacher: () => { bouton.textContent = t('retirer'); note.textContent = ''; },
      });
      if (!oui) return;
      bouton.disabled = true;
      try {
        await retirer(app, cartes[0].cat);
      } catch (error) {
        noter('grid_remove_failed', error);
        bouton.disabled = false;
        note.textContent = t('rate');
      }
    },
  }, t('retirer'));
  return h('div', { class: 'row wrap imported-grid-box' }, bouton, note);
}
