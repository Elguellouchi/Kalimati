// Fichier : modules/obf-ui.js
// Rôle : branchement dans le panneau parent — boutons Exporter (.obf / .obz) et Importer une grille (format ouvert).
// Version : v10.63 (Lot 13) — images libres seulement, aucun envoi réseau, erreurs calmes écrites au journal.
// Dépendances : ../db.js, ../backup.js, ../data.js, ../media.js, obf.js, carte-partagee.js, imported-grids.js, aba.js, error-log.js,
//   lexique-rules.js, languages.js, db-fallback.js, ecran-arabe.js, images-mots.js, util.js.
// API exportée : createObfUi (setupObfBar, registerSavedGrids) ; pose app.registerSavedGrids et app.importedGridBox.
// État partagé : state.parent, state.cards, state.cat, state.cols, state.lang (via l'objet app).
// Journal erreurs : LOG_TYPES.JS_RUNTIME. Tests : tools/test-lot-al-a18.mjs, tools/test-lot-an.mjs, tools/e2e/obf.spec.mjs.
import * as db from '../db.js';
import { deliverBackup } from '../backup.js';
import { visualKeyOf } from '../data.js';
import { resizePhoto } from '../media.js';
import { profile } from './aba.js';
import { nomsPrives, sansPrenom } from './carte-partagee.js';
import { isFallbackMode } from './db-fallback.js';
import { arabicText } from './ecran-arabe.js';
import { cleDuLexique, dessinDuMot } from './images-mots.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import {
  addImportedGrids, catalogueEnvoi, catalogueRecu, demander, grilleTexte, importedGridBox, refreshImportedGrids, uniqueGridName,
} from './imported-grids.js';
import { LANGS, categoryName } from './languages.js';
import { allCategories } from './lexique-rules.js';
import {
  ARASAAC_LICENSE, ID_GRILLE, KALIMATI_LICENSE, MULBERRY_LICENSE, OPENMOJI_LICENSE, OBF_MAX_FILE_BYTES,
  buildObfBoard, buildObzBytes, cardsFromBoard, imageDuBouton, isExportableImageSource, langueDesCartes, langueDuFichier, obfText, readObfFile,
  serializeObf, slugKey,
} from './obf.js';
import { dayKey } from './util.js';

const MOTS_INDEX = './assets/images-mots.json'; // Lot AN : un dessin par mot du lexique
const MULBERRY_INDEX = './assets/mulberry/index.json';
const EMOJI_INDEX = './assets/emoji/index.json';
const licenceDuDessin = (fichier) => (fichier.startsWith('kalimati/') ? KALIMATI_LICENSE : fichier.startsWith('emoji/') ? OPENMOJI_LICENSE : MULBERRY_LICENSE);
const PAGES_MAX = 30; // un classeur de 200 pages ferait 200 onglets
const CARTES_MAX = 2000;
const compte = (n) => `${n} carte${n > 1 ? 's' : ''}`;

export function createObfUi(app) {
  const state = app.state;
  const $ = (selector) => document.querySelector(selector);
  let assetsPromise = null;
  let pret = null; // fichier préparé qui attend un toucher : { kind, etat, file }

  function refreshLabels() {
    const text = obfText(state.lang);
    const exportJson = $('#obf-export-json');
    const exportZip = $('#obf-export-zip');
    const importText = $('#obf-import-text');
    if (pret && pret.etat !== etatDuDossier()) pret = null; // dossier changé, ou carte modifiée : le fichier préparé n'est plus le bon
    if (exportJson) exportJson.textContent = pret?.kind === 'obf' ? text.envoyer : text.exportJson;
    if (exportZip) exportZip.textContent = pret?.kind === 'obz' ? text.envoyer : text.exportZip;
    if (importText) importText.textContent = text.importLabel;
  }

  function setStatus(element, message) {
    if (!element) return;
    element.textContent = message || '';
  }

  function setupObfBar() {
    const exportJson = $('#obf-export-json');
    const exportZip = $('#obf-export-zip');
    const importInput = $('#obf-import');
    const status = $('#obf-status');
    if (!exportJson || !exportZip || !importInput) return;
    refreshLabels();
    exportJson.onclick = () => runExport('obf', status);
    exportZip.onclick = () => runExport('obz', status);
    importInput.onchange = (event) => runImport(event, status);
    document.addEventListener('kalimati-parent', refreshLabels);
    // Lot AL (A18-15) : après une restauration ou une synchro, des cartes arrivent sans leur dossier. L'écran est redessiné une fois
    // que le dossier est revenu, avec son nom.
    let relire = false;
    document.addEventListener('kalimati-data-updated', () => { relire = true; });
    document.addEventListener('kalimati-parent', () => {
      const connus = new Set(allCategories.map((entry) => entry.id));
      if (isFallbackMode() || !(relire || state.cards.some((card) => ID_GRILLE.test(String(card.cat)) && !connus.has(card.cat)))) return;
      relire = false;
      refreshImportedGrids(state.cards).then((change) => {
        if (change && state.space === 'talk') { app.renderView?.(); app.renderStrip?.(); }
      });
    });
    document.addEventListener('click', (event) => {
      if (event.target?.closest?.('[data-lang-choice]')) refreshLabels();
    });
    return { exportJson, exportZip, importInput, status };
  }

  // ---------- Images exportables : pictogrammes libres de la base, jamais une photo de la famille ----------
  async function loadAssets() {
    if (!assetsPromise) {
      assetsPromise = (async () => {
        const [mulberry, emoji, mots] = await Promise.all([loadJson(MULBERRY_INDEX), loadJson(EMOJI_INDEX), loadJson(MOTS_INDEX)]);
        if (!mulberry || !emoji || !mots) assetsPromise = null; // Lot AL (A18-30) : l'export suivant réessaie
        return { mulberry: mulberry || { words: {}, emoji: {} }, emoji: emoji || {}, mots: mots || {} };
      })();
    }
    return assetsPromise;
  }

  async function loadJson(url) {
    try {
      const response = await fetch(url, { cache: 'no-cache' });
      if (!response.ok) throw Object.assign(new Error('http'), { name: `http_${response.status}` });
      return await response.json();
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `obf_assets_unavailable:${error?.name || 'error'}`, { module: 'obf-ui.js', sev: 'warn' });
      return null;
    }
  }

  async function fetchAsset(url) {
    try {
      const response = await fetch(url, { cache: 'no-cache' });
      if (!response.ok) throw Object.assign(new Error('http'), { name: `http_${response.status}` });
      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `obf_image_unavailable:${error?.name || 'error'}`, { module: 'obf-ui.js', sev: 'warn' });
      return null;
    }
  }

  function imageResolver(assets, overrides) {
    const byKey = new Map((overrides || []).map((override) => [override.key, override]));
    return async (card) => {
      const key = visualKeyOf(card); // Lot AL (A18-08) : la même clé que la grille ; avant, 77 cartes sur 93 avaient une autre clé
      const override = byKey.get(key);
      // Un pictogramme ARASAAC choisi par le parent est libre (CC BY-NC-SA). Une photo perso, non.
      if (override && override.blob && isExportableImageSource(override.meta?.source)) {
        return { key, mime: override.blob.type || 'image/png', bytes: new Uint8Array(await override.blob.arrayBuffer()), license: ARASAAC_LICENSE };
      }
      const mot = slugKey(card.fr); // même ordre que visuals.js (libreSources) : le fichier montre le dessin que l'enfant voit
      const nu = String(card.emoji || '').replace(/\uFE0F/g, '');
      const { words = {}, emoji = {} } = assets.mulberry;
      const cle = cleDuLexique(card, mot);
      const duMot = dessinDuMot(assets.mots, cle, card.emoji); // Lot AN : le dessin du mot d'abord
      if (duMot) {
        const bytes = await fetchAsset(`./assets/${duMot.fichier}`);
        if (bytes) return { key: `mot:${duMot.fichier}`, mime: 'image/svg+xml', bytes, license: licenceDuDessin(duMot.fichier) };
      }
      const choixFamille = !duMot && Boolean(cle) && Object.hasOwn(assets.mots || {}, cle); // l'emoji choisi par la famille passe avant (réponse 61 d'Aziz)
      const mulberryFile = (!choixFamille && (words[`${mot}|${card.emoji}`] || words[mot])) || emoji[card.emoji] || emoji[nu];
      if (mulberryFile) {
        const bytes = await fetchAsset(`./assets/mulberry/${mulberryFile}`);
        // Lot AN : « ../kalimati/… » et « ../emoji/… » sortaient avec le nom de l'auteur de Mulberry.
        if (bytes) return { key: `mulberry:${mulberryFile}`, mime: 'image/svg+xml', bytes, license: licenceDuDessin(mulberryFile.startsWith('../') ? mulberryFile.slice(3) : `mulberry/${mulberryFile}`) };
      }
      const emojiFile = assets.emoji?.[card.emoji] || assets.emoji?.[nu];
      if (emojiFile) {
        const bytes = await fetchAsset(`./assets/emoji/${emojiFile}`);
        if (bytes) return { key: `openmoji:${emojiFile}`, mime: 'image/svg+xml', bytes, license: OPENMOJI_LICENSE };
      }
      return null;
    };
  }

  // ---------- Export ----------
  function activeCards() {
    return state.cards.filter((card) => card.cat === state.cat && !card.hidden);
  }

  const etatDuDossier = () => `${state.cat}|${state.cols}|${activeCards().map((card) => `${card.id}:${card.updatedAt || 0}:${card.fr}`).join('|')}`;

  async function preparer(kind, cards) {
    const prenoms = nomsPrives(profile);
    const { cat } = state;
    const etat = etatDuDossier();
    const category = allCategories.find((entry) => entry.id === cat) || allCategories[0];
    const name = sansPrenom(categoryName(category, 'fr'), prenoms) || 'Grille';
    const [assets, catalogue, overrides] = await Promise.all([loadAssets(), catalogueEnvoi(cards), db.getAllVisualOverrides().catch((error) => {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `obf_overrides_unavailable:${error?.name || 'error'}`, { module: 'obf-ui.js', sev: 'warn' });
      return [];
    })]);
    const { board, images } = await buildObfBoard({
      id: `kalimati-${cat}-${dayKey()}`,
      name,
      locale: langueDesCartes(cards), // Lot AL (A18-25) : la langue des mots du fichier, pas celle de l'écran
      cols: Number(state.cols) || 4,
      cards,
      prenoms,
      catalogue,
      imageFor: imageResolver(assets, overrides),
    });
    const bytes = kind === 'obz'
      ? buildObzBytes(board, images)
      : new TextEncoder().encode(serializeObf(board, images, { embedImages: true }));
    const file = new File([bytes], `${slugKey(name) || 'grille'}-${dayKey()}.${kind}`, {
      type: kind === 'obz' ? 'application/zip' : 'application/json',
    });
    return {
      kind, etat, file,
      oubliees: cards.length - board.buttons.length,
      sansImage: board.buttons.filter((button) => !button.image_id).length,
    };
  }

  // Lot AL (A18-45, A18-30) : dit où le fichier est allé, et ce qu'il ne contient pas.
  async function envoyer(fichier, status) {
    const text = obfText(state.lang);
    const result = await deliverBackup(fichier.file, { title: arabicText('Grille Kalimati') });
    if (result === 'cancelled') { setStatus(status, ''); return; }
    setStatus(status, [
      result === 'shared' ? text.shared : text.exported,
      fichier.sansImage ? text.sansImage.replace('%n%', () => String(fichier.sansImage)) : '',
      fichier.oubliees ? grilleTexte('oubliees', state.lang, { n: fichier.oubliees }) : '',
    ].filter(Boolean).join(' '));
  }

  async function runExport(kind, status) {
    if (!state.parent) return;
    const buttons = [$('#obf-export-json'), $('#obf-export-zip')].filter(Boolean);
    const text = obfText(state.lang);
    buttons.forEach((button) => { button.disabled = true; });
    try {
      const garde = pret && pret.kind === kind && pret.etat === etatDuDossier() ? pret : null;
      pret = null;
      if (garde) { await envoyer(garde, status); return; }
      const cards = activeCards();
      if (!cards.length) { setStatus(status, text.exportEmpty); return; }
      setStatus(status, text.preparing);
      const debut = Date.now();
      const fichier = await preparer(kind, cards);
      // Lot AL (A18-44) : Safari n'ouvre le partage que juste après un toucher. Si la préparation a été longue, le bouton devient
      // « Envoyer le fichier » et le deuxième toucher ouvre le partage.
      const geste = navigator.userActivation ? navigator.userActivation.isActive : Date.now() - debut < 800;
      if (geste) { await envoyer(fichier, status); return; }
      pret = fichier;
      setStatus(status, text.pret);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `obf_export_failed:${error?.name || 'error'}`, { module: 'obf-ui.js:export', sev: 'warn' });
      setStatus(status, text.exportError);
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
      refreshLabels();
    }
  }

  // ---------- Import ----------
  // Pages à ajouter : toutes celles du classeur si l'adulte le veut, sinon la première (Lot AL, A18-26).
  function pagesChoisies(boards, text) {
    const pleines = boards.filter((board) => board.buttons.length);
    let total = 0;
    const lisibles = pleines.slice(0, PAGES_MAX).filter((board) => { total += board.buttons.length; return total <= CARTES_MAX; });
    if (lisibles.length < 2) return { pages: lisibles, laissees: pleines.length - lisibles.length };
    const toutes = demander(text.pages.replace('%n%', () => String(pleines.length)).replace('%m%', () => String(lisibles.length)));
    const pages = toutes ? lisibles : lisibles.slice(0, 1);
    return { pages, laissees: pleines.length - pages.length };
  }

  function questionAjout(text, { noms, nombre, pages, cols }) {
    const langue = langueDuFichier(pages[0].locale);
    const autreLangue = langue && !(langue === 'ar' && !pages[0].buttons.some((button) => /[\u0600-\u06FF]/.test(button.label)));
    const nomLangue = LANGS.find((entry) => entry.code === langue)?.name || pages[0].locale;
    return [
      text.confirm.replace('%name%', () => (noms.length > 1 ? `${noms[0]} … (${noms.length})` : noms[0]))
        .replace('%cartes%', () => compte(nombre)).replace('%count%', () => String(nombre)),
      autreLangue ? text.langue.replace('%l%', () => nomLangue) : '',
      pages[0].columns !== cols && pages.every((board) => board.columns === pages[0].columns) ? grilleTexte('taille', state.lang, { c: pages[0].columns }) : '',
    ].filter(Boolean).join('\n\n');
  }

  // Lot AL (A18-06) : les images du fichier deviennent la photo des NOUVELLES cartes. Rend le nombre d'images perdues.
  async function poserImages(cards, board, lu) {
    const faites = new Map();
    let perdues = 0;
    for (const card of cards) {
      const button = board.buttons[card.order];
      if (!button.imageId) continue;
      if (!faites.has(button.imageId)) {
        const image = imageDuBouton(board, button, lu.images, lu.manifest);
        faites.set(button.imageId, image ? await resizePhoto(new Blob([image.bytes], { type: image.mime })).catch((error) => {
          logDiagnostic(LOG_TYPES.JS_RUNTIME, `obf_image_unreadable:${error?.name || 'error'}`, { module: 'obf-ui.js:import', sev: 'warn' });
          return null;
        }) : null);
      }
      card.photo = faites.get(button.imageId);
      if (!card.photo && !card.emoji && !card.visualKey) perdues += 1;
    }
    return perdues;
  }

  async function applyImport(lu, status) {
    const text = obfText(state.lang);
    if (isFallbackMode()) throw Object.assign(new Error(grilleTexte('secours', state.lang)), { obf: true }); // Lot AL (A02-01)
    const { pages, laissees } = pagesChoisies(lu.boards, text);
    if (!pages.length) throw Object.assign(new Error(text.noCards), { obf: true });
    const cols = Number(state.cols) || 4;
    const catalogue = await catalogueRecu(pages.flatMap((board) => board.buttons.map((button) => ({ m: button.fiche.m, mot: button.label }))));
    const now = Date.now();
    const pris = [];
    const grilles = pages.map((board, index) => {
      const id = `obf-${(now + index).toString(36)}`;
      const name = uniqueGridName(board.name, pris);
      pris.push(name);
      return { id, name, board, cards: cardsFromBoard(board, { cat: id, cols, now: now + index, catalogue, locales: state.cards }).cards };
    });
    const nombre = grilles.reduce((total, grille) => total + grille.cards.length, 0);
    if (!demander(questionAjout(text, { noms: pris, nombre, pages, cols }))) return false;
    setStatus(status, text.preparing);
    let perdues = 0;
    for (const grille of grilles) perdues += await poserImages(grille.cards, grille.board, lu);
    await addImportedGrids(app, grilles, 'obf');
    const ignores = pages.reduce((total, board) => total + board.ignored, 0);
    setStatus(status, [
      text.imported,
      laissees + lu.illisibles ? text.pagesLaissees.replace('%n%', () => String(laissees + lu.illisibles)) : '',
      ignores ? text.boutonsLaisses.replace('%n%', () => String(ignores)) : '',
      perdues ? text.imagesPerdues.replace('%n%', () => String(perdues)) : '',
    ].filter(Boolean).join(' '));
    return true;
  }

  async function runImport(event, status) {
    const input = event.target;
    const file = input.files && input.files[0];
    input.value = '';
    if (!file || !state.parent) return;
    const text = obfText(state.lang);
    try {
      if (file.size > OBF_MAX_FILE_BYTES) throw Object.assign(new Error(text.tooBig), { obf: true });
      const bytes = new Uint8Array(await file.arrayBuffer());
      await applyImport(await readObfFile({ bytes, fileName: file.name }), status);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `obf_import_failed:${error?.name || 'error'}`, { module: 'obf-ui.js:import', sev: 'warn' });
      setStatus(status, error?.obf || error?.grille ? error.message : text.importError);
    }
  }

  // Grilles importées retrouvées au démarrage (leurs cartes sont déjà dans le téléphone).
  // v10.68 : renvoie le nombre de dossiers ajoutés ; l'appelant décide de reposer la vue Parler.
  app.registerSavedGrids = refreshImportedGrids;
  app.importedGridBox = () => importedGridBox(app);
  return { setupObfBar, registerSavedGrids: refreshImportedGrids };
}
