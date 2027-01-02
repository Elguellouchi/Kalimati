// Fichier : modules/talk-tools.js
// Rôle : outils adulte de Parler — lieux, scènes, vidéos modèles, porte-clés, texte en images, modes.
// Version : v10.62 (Lot 17) — catch journalisés, en-tête documentaire LCode-20.
// Dépendances : modules cœur (place-boards, scenes, model-videos, text-to-picto, impression, garder-reglage, conseil-photo, error-log…).
// API exportée : createTalkTools.
// État partagé : state.* (placeBoards, scenes, videos, talkMode, twin) via l'objet app.
// Journal : LOG_TYPES.JS_RUNTIME. Tests : tools/test-lot-al-a09.mjs, tools/e2e/*.spec.mjs.
// Outils adulte de Parler : lieux, scènes, vidéos modèles, porte-clés, texte en images, modes
// Code déplacé tel quel depuis app.js (v10.42, Lot 4.1) : aucun comportement ne change.
// Les fonctions encore dans app.js sont lues au moment de l’appel (app.<nom>).
import * as db from '../db.js';
import { GRAMMAR } from '../data.js';
import { resizePhoto } from '../media.js';
import { COUPE, sayCard, speak, stopSpeaking, unlockAudio } from '../speech.js';
import { firstName } from './aba.js';
import { MOTOR_STAGES, applyProgressiveStage } from './core-vocabulary-plan.js';
import { deuxTouchers } from './deux-touchers.js';
import { arabicText, ditEnArabe, texteEcran } from './ecran-arabe.js';
import { garderReglage, PAS_ENREGISTRE } from './garder-reglage.js';
import { imprimerFeuille } from './impression.js';
import { LANGS, categoryName, formatDarijaText } from './languages.js';
import { allCategories, cardPassesReviewFilter } from './lexique-rules.js';
import { VIDEO_SETTING_KEY, VIDEO_WHO, cleanVideos, newVideoId, videoBlobKey, videoProblem } from './model-videos.js';
import { BOARD_MAX_ITEMS, BOARD_MAX_TEXT, PLACES, PLACE_SETTING_KEY, boardItems, cleanCustomBoards, newBoardId, passingCard } from './place-boards.js';
import { EXPLORE_SCENES, GRID_SIZES, SCENE_SETTING_KEY, cellBox, cleanScenes, deplacerMots, newSceneId, sceneImageKey } from './scenes.js';
import { TALK_MODES, TALK_MODE_KEY } from './talk-modes.js';
import { bindTap } from './tap-engine.js';
import { buildIndex, extraConcepts, matchPictos } from './text-to-picto.js';
import { saveTwin, suggestPartner } from './twin-language.js';
import { btn, h } from './util.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { conseilPhoto } from './conseil-photo.js';

export function createTalkTools(app) {
  const cardElement = (...args) => app.cardElement(...args);
  const cardVisual = (...args) => app.cardVisual(...args);
  const label = (...args) => app.label(...args);
  const onCardTap = (...args) => app.onCardTap(...args);
  const renderAll = (...args) => app.renderAll(...args);
  const renderMorphSlot = (...args) => app.renderMorphSlot(...args);
  const renderView = (...args) => app.renderView(...args);
  const saveCards = (...args) => app.saveCards(...args);
  const state = app.state;
  const noter = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'modules/talk-tools.js', sev: 'warn' });
  // Après une écriture, l'adulte a pu changer d'écran : on ne redessine que Parler.
  const redessiner = () => { if (state.space === 'talk') renderView(); };

  // Lot AL (A09-04, A09-09, A09-10) : tableaux, scènes et vidéos. On ajoute ou on retire dans la liste gardée par le téléphone (pas
  // dans celle de l'écran, peut-être plus ancienne) ; l'écran ne change qu'une fois l'écriture réussie.
  const LISTES = {
    placeBoards: { cle: PLACE_SETTING_KEY, nettoyer: cleanCustomBoards },
    scenes: { cle: SCENE_SETTING_KEY, nettoyer: cleanScenes },
    videos: { cle: VIDEO_SETTING_KEY, nettoyer: cleanVideos },
  };
  // Le nettoyage coupe les listes trop longues : un élément qui n'en ressort pas ne tient pas.
  const tient = (nom, gardes, element) => LISTES[nom].nettoyer([...gardes, element]).some((x) => x.id === element.id);
  async function changerListe(nom, changer) {
    const { cle, nettoyer } = LISTES[nom];
    try {
      let avant = []; let apres = null;
      await db.updateSetting(cle, (garde) => {
        avant = Array.isArray(garde) ? garde : [];
        apres = changer(avant);
        return apres === null ? undefined : apres; // undefined : rien n'est écrit
      });
      state[nom] = nettoyer(apres || avant);
      return apres ? 'ok' : 'plein';
    } catch (error) { noter(`${nom}_save_failed`, error); return 'refus'; }
  }
  const ajouterA = (nom, element) => changerListe(nom, (gardes) => (tient(nom, gardes, element) ? [...gardes, element] : null));
  const retirerDe = async (nom, id) => (await changerListe(nom, (gardes) => gardes.filter((x) => x?.id !== id))) === 'ok';

  // Lot AL (A09-16) : pendant un enregistrement, un deuxième toucher ne fait rien, même si l'écran s'est redessiné entre-temps.
  const gestesEnCours = new Set();
  function boutonUnSeulGeste(texte, faire, cls) {
    const bouton = btn(texte, async () => {
      if (gestesEnCours.has(texte)) return;
      gestesEnCours.add(texte);
      bouton.disabled = true;
      try { await faire(); } finally { gestesEnCours.delete(texte); bouton.disabled = false; }
    }, cls);
    return bouton;
  }
  // Lot AL (A08-37) : deux touchers séparés pour supprimer ; un double toucher nerveux ne suffit plus.
  function boutonSupprimer(titre, faire) {
    const garde = deuxTouchers({ delai: 3000 });
    let occupe = false;
    const bouton = btn('🗑️', async () => {
      if (occupe || !garde.confirme({ montrer: () => { bouton.textContent = 'Supprimer ?'; }, cacher: () => { bouton.textContent = '🗑️'; } })) return;
      occupe = true;
      try { await faire(); } finally { occupe = false; }
    }, 'ghost tiny');
    bouton.setAttribute('aria-label', `Supprimer ${titre}`);
    return bouton;
  }
  // L'adresse d'une photo de scène ou d'une vidéo : lue une seule fois, rendue à la mémoire quand elle est supprimée (A09-40).
  function adresses(cleDe) {
    const urls = new Map();
    return {
      poser: (id, url) => urls.set(id, url),
      liberer: (id) => { if (urls.has(id)) URL.revokeObjectURL(urls.get(id)); urls.delete(id); },
      async lire(id) {
        if (urls.has(id)) return urls.get(id);
        const blob = await db.getSetting(cleDe(id)).catch((error) => { noter('family_file_unreadable', error); return null; });
        if (!urls.has(id) && blob instanceof Blob) urls.set(id, URL.createObjectURL(blob));
        return urls.get(id) || null;
      },
    };
  }

  const childCards = () => state.cards.filter((card) => cardPassesReviewFilter(card, { parent: false, onlyReviewed: state.onlyReviewed }));
  // 11.07 (réponse 63) : seul ce que le parent a masqué retire un dessin. Une carte du lexique pas encore relue reste cachée,
  // mais le dessin d'avant (ciseaux, douche, savon…) reste dans les lieux, les scènes et le porte-clés.
  const excludedCardWords = () => state.cards
    .filter((card) => card.hidden === true)
    .flatMap((card) => [label(card), card.fr, card.dr, card.ar]);
  const toolCards = () => state.parent ? state.cards.filter((card) => !card.hidden) : childCards();
  const toolExcludedWords = () => state.parent ? [] : excludedCardWords();
  // v10.6 (P3.f) : vocabulaire de base dévoilé par paliers. Seulement sur demande de l'adulte.
  // Les cartes gardent leur place ; on masque ou montre seulement les 21 mots du plan.
  let motorPlanNote = '';
  // v10.32 (pépite DictaPicto) : l'adulte écrit une phrase, l'enfant la voit en images et l'entend
  // avec les voix des cartes (fichiers sons : marche aussi quand l'iPhone est en mode silencieux).
  // Rien n'est envoyé ni gardé : la phrase reste seulement à l'écran.
  let pictoDraft = '';
  // v10.35 (pépite « Porte-clés », Tawasol) : mini-cartes de 4 cm à imprimer, plastifier et accrocher
  // à un anneau (cartable, sac, ceinture). Le rond en haut à gauche indique où percer.
  const KEYRING_CORE = ['Je veux', 'Aide-moi', 'Encore', 'Fini', 'Oui', 'Non', 'Attends', "J'ai mal", 'Toilettes', 'Eau', 'Manger', 'Calme'];
  function keyringItems(setId) {
    const usable = childCards();
    const excludedWords = excludedCardWords();
    const toCards = (items) => items.filter((i) => i.card).map((i) => (i.card.extra ? passingCard(i) : i.card));
    if (setId === 'core') return toCards(boardItems({ words: KEYRING_CORE }, usable, (c) => [label(c), c.fr], { excludedWords }));
    if (setId.startsWith('cat:')) return usable.filter((c) => c.cat === setId.slice(4));
    const board = allPlaceBoards().find((b) => b.id === setId);
    return board ? toCards(boardItems(board, usable, (c) => [label(c), c.fr, c.dr], { excludedWords })) : [];
  }
  const MAX_PORTE_CLES = 24; // cartes sur la feuille, en plus de la carte « Je m'appelle »
  function printKeyring(setId, title, note) {
    const toutes = keyringItems(setId);
    const cards = toutes.slice(0, MAX_PORTE_CLES);
    // Lot AL (A09-44) : une feuille vide ou incomplète se dit.
    note.textContent = !cards.length ? 'Aucune carte à imprimer ici.' : (toutes.length > cards.length ? `Cartes imprimées : ${cards.length} sur ${toutes.length}.` : '');
    if (!cards.length) return;
    const name = /^(mon enfant|l’enfant|l'enfant)$/i.test(String(firstName() || '').trim()) ? '' : firstName();
    const badge = h('div', { class: 'keyring-card keyring-badge', style: { '--cat-soft': '#D8D1C5', '--gram-soft': '#8A8175' } }, h('span', { class: 'keyring-hole', 'aria-hidden': 'true' }),
      h('strong', {}, name ? `Je m’appelle ${name}` : 'Bonjour'), h('small', {}, 'Je parle avec des images. Montrez-moi les cartes, attendez ma réponse.'));
    const area = h('div', { class: 'print-area' },
      h('div', { class: 'print-sheet keyring-sheet' },
        h('h1', {}, `Porte-clés de communication · ${title}`),
        h('p', { class: 'note' }, 'Découpez, plastifiez, percez le rond et accrochez à un anneau.'),
        h('div', { class: 'keyring-grid' }, badge, ...cards.map((c) => {
          const category = allCategories.find((entry) => entry.id === c.cat);
          const grammar = GRAMMAR[c.gram];
          return h('div', { class: 'keyring-card', style: {
            '--cat-soft': category?.colorSoft || '#8A8175',
            '--gram-soft': grammar?.colorSoft || '#8A8175',
          } }, h('span', { class: 'keyring-hole', 'aria-hidden': 'true' }),
          c.extra ? h('span', { class: 'keyring-emoji' }, c.emoji) : cardVisual(c),
          // Lot AL (A09-45) : les deux langues restent sur la feuille ; la darija suit l'écriture choisie, comme à l'écran.
          h('strong', { translate: 'no' }, label(c, 'fr')),
          (c.dr || c.ar) && !c.extra ? h('small', { dir: 'auto', translate: 'no' }, formatDarijaText({ dr: c.dr, ar: c.ar })) : null);
        }))));
    void imprimerFeuille(area, { titre: texteEcran(`Porte-clés de communication · ${title}`) }); // A09-36 : aussi dans l'application des stores
  }
  function keyringBox() {
    const options = [['core', 'Mots essentiels (12)'], ...allCategories.map((c) => [`cat:${c.id}`, `Dossier : ${categoryName(c, 'fr')}`]),
      ...allPlaceBoards().map((b) => [b.id, `Lieu : ${b.title}`])];
    const pick = h('select', { 'aria-label': 'Cartes du porte-clés' }, options.map(([v, t]) => h('option', { value: v }, t)));
    const note = h('p', { class: 'note', role: 'status' });
    return h('details', { class: 'card-box keyring-box' }, h('summary', {}, '🔑 Porte-clés à imprimer'),
      h('p', { class: 'note' }, 'Des cartes de 4 cm avec un rond à percer, pour sortir sans téléphone. Choisissez puis « Imprimer » (ou « Enregistrer en PDF »).'),
      h('div', { class: 'row wrap' }, pick, btn('🖨️ Imprimer', () => printKeyring(pick.value, pick.selectedOptions[0].textContent, note), 'primary tiny')), note);
  }

  // v10.33 (pépites « Pages par lieu » et « Tableau express ») : le choix d'un lieu remplit la grille avec
  // les mots de ce lieu. La ligne de mots de base reste en haut ; « ↩ » rend la grille habituelle.
  const placeBtn = (icon, name, onclick) => h('button', { type: 'button', class: 'btn ghost place-btn', 'aria-label': name, title: name, onclick }, icon);
  const allPlaceBoards = () => [...PLACES, ...state.placeBoards];
  // Lot N2 : pour l'enfant au contacteur, « autre lieu » et « mes mots » passent après les images (voir switch-scan.js).
  const placeHead = (...children) => h('div', { class: 'place-head', 'data-scan-scope': 'place', 'data-scan-last': '1' }, ...children);
  function lieuExiste() {
    const place = String(state.place);
    if (place === 'pick') return true;
    if (place === 'intent') return Boolean(state.intent);
    const parmi = (liste) => liste.some((x) => x.id === place.slice(place.indexOf(':') + 1));
    if (place.startsWith('explore:')) return parmi(EXPLORE_SCENES);
    if (place.startsWith('scene:')) return parmi(state.scenes);
    if (place.startsWith('video:')) return parmi(state.videos);
    return allPlaceBoards().some((b) => b.id === place);
  }
  function placeBoardView(grid, tappable) {
    // Lot AL (A09-13) : un lieu, une scène ou une vidéo supprimés entre-temps laissent la place à la liste des lieux. Avant, la grille
    // habituelle s'affichait dans une mise en page de lieu : les cartes n'étaient plus à leur place.
    if (!lieuExiste()) state.place = state.place === 'intent' ? null : 'pick';
    if (!state.place) return null;
    grid.classList.add('place-grid');
    if (state.place === 'pick') {
      grid.style.setProperty('--cat-board', '#5E60CE');
      grid.style.setProperty('--cat-soft', '#74B4AE');
      for (const board of allPlaceBoards()) {
        grid.append(h('button', { type: 'button', class: 'card place-tile', 'aria-label': board.title,
          // Lot AL (A09-12) : redessiner coupe la voix ; le nom du lieu est dit après. Un titre tapé par le parent est dit tel quel.
          onclick: () => { state.place = board.id; stopSpeaking(); renderView(); speak(board.title, { duParent: Boolean(board.text) }); } },
        h('span', { class: 'place-emoji', 'aria-hidden': 'true' }, board.emoji), h('span', { class: 'label', translate: board.text ? 'no' : null }, board.title)));
      }
      // v10.34 : les scènes (photo du parent, puis grandes scènes dessinées) se choisissent au même endroit.
      for (const scene of state.scenes) {
        const tile = h('button', { type: 'button', class: 'card place-tile scene-tile', 'aria-label': scene.title,
          onclick: () => { state.place = `scene:${scene.id}`; renderView(); } },
        h('span', { class: 'place-emoji', 'aria-hidden': 'true' }, '🖼️'), h('span', { class: 'label', translate: 'no' }, scene.title));
        photosDesScenes.lire(scene.id).then((url) => { if (url) tile.querySelector('.place-emoji').replaceWith(h('img', { class: 'scene-thumb', src: url, alt: '' })); });
        grid.append(tile);
      }
      // v10.39 : vidéos modèles filmées par la famille.
      for (const v of state.videos) {
        grid.append(h('button', { type: 'button', class: 'card place-tile video-tile', 'aria-label': `Vidéo : ${v.title}`,
          onclick: () => { state.place = `video:${v.id}`; renderView(); } },
        h('span', { class: 'place-emoji', 'aria-hidden': 'true' }, '🎬'), h('span', { class: 'label', translate: 'no' }, v.title)));
      }
      for (const scene of EXPLORE_SCENES) {
        grid.append(h('button', { type: 'button', class: 'card place-tile explore-tile', 'aria-label': scene.title,
          onclick: () => { state.place = `explore:${scene.id}`; renderView(); } },
        h('span', { class: 'place-emoji', 'aria-hidden': 'true' }, scene.emoji), h('span', { class: 'label' }, scene.title)));
      }
      return placeHead(h('strong', {}, '📍 Où allons-nous ?'),
        placeBtn('↩', 'Revenir à mes mots', () => { state.place = null; renderView(); }));
    }
    if (String(state.place).startsWith('explore:') || String(state.place).startsWith('scene:')) return sceneView(grid);
    if (String(state.place).startsWith('video:')) return videoView(grid, tappable);
    if (state.place === 'intent') {
      state.intent.cards.forEach((card) => {
        if (state.parent || cardPassesReviewFilter(card, { onlyReviewed: state.onlyReviewed })) grid.append(tappable(card));
      });
      return placeHead(h('strong', {}, `💡 ${state.intent.title}`),
        placeBtn('↩', 'Revenir à mes mots', () => { state.place = null; state.intent = null; renderView(); }));
    }
    const board = allPlaceBoards().find((b) => b.id === state.place);
    const tape = board.text ? 'no' : null; // mots tapés par le parent : l'écran arabe les laisse tels quels
    const items = boardItems(board, toolCards(), (c) => [label(c), c.fr, c.dr, c.ar], { excludedWords: toolExcludedWords() });
    for (const item of items) {
      if (!item.card) { grid.append(h('span', { class: 'card place-word', role: 'note' }, h('span', { class: 'label', translate: tape }, item.text))); continue; }
      grid.append(tappable(item.card.extra ? passingCard(item) : item.card));
    }
    return placeHead(h('strong', { translate: tape }, `${board.emoji} ${board.title}`),
      placeBtn('📍', 'Choisir un autre lieu', () => { state.place = 'pick'; renderView(); }),
      placeBtn('↩', 'Revenir à mes mots', () => { state.place = null; renderView(); }));
  }

  // Le parent écrit un tableau express : un nom et des mots (virgules ou retours à la ligne).
  // Lot AL (A09-41) : ce que l'adulte prépare (tableau, scène, vidéo) est gardé ici. Avant, tout était à refaire dès que Parler se redessinait.
  const tableauVide = () => ({ title: '', emoji: '📌', text: '' });
  let tableau = tableauVide();
  let placeEditorMsg = '';
  let placeEditorLimit = ''; // Lot AL (A21-23) : ce que l'enfant ne verra pas, dit avant et après l'enregistrement
  function placeEditorBox() {
    const title = h('input', { type: 'text', maxlength: 40, placeholder: 'Ex. : Chez Mamie', 'aria-label': 'Nom du tableau', value: tableau.title, oninput: () => { tableau.title = title.value; } });
    const emoji = h('select', { 'aria-label': 'Dessin du tableau', value: tableau.emoji, onchange: () => { tableau.emoji = emoji.value; } },
      ['📌', '🏠', '👵', '🏥', '🏖️', '✈️', '🎂', '🛁', '🚌', '🍽️'].map((e) => h('option', { value: e }, e)));
    const words = h('textarea', { rows: 3, maxlength: BOARD_MAX_TEXT, class: 'picto-input', placeholder: 'Ex. : Bonjour, Mamie, gâteau, jouer, câlin, au revoir', 'aria-label': 'Mots du tableau', value: tableau.text });
    const preview = h('p', { class: 'note', 'aria-live': 'polite' }, placeEditorMsg);
    const limit = h('p', { class: 'note', 'aria-live': 'polite' }, placeEditorLimit);
    placeEditorMsg = ''; placeEditorLimit = '';
    // Lot AL (A09-38) : l'aperçu cherche les images comme la vue de l'enfant : une carte masquée n'y est pas.
    const cases = (options = {}) => boardItems({ text: words.value.slice(0, BOARD_MAX_TEXT) }, childCards(), (c) => [label(c), c.fr, c.dr, c.ar], { excludedWords: excludedCardWords(), ...options });
    const enTrop = () => {
      const n = cases({ limit: Infinity }).length - BOARD_MAX_ITEMS;
      if (n > 0) return `${BOARD_MAX_ITEMS} mots au plus : ${n} ne seront pas montrés.`;
      return words.value.length >= BOARD_MAX_TEXT ? `${BOARD_MAX_TEXT} lettres au plus : la suite n’est pas gardée.` : '';
    };
    const count = () => {
      const items = cases();
      const sans = items.filter((i) => !i.card).map((i) => i.text).join(', ');
      const n = items.filter((i) => i.card).length;
      limit.textContent = enTrop();
      preview.textContent = !words.value.trim() ? '' : (sans ? `Images trouvées : ${n}. Sans image : ${sans}.` : `Images trouvées : ${n}.`);
    };
    words.addEventListener('input', () => { tableau.text = words.value; count(); });
    if (tableau.text && !preview.textContent) count();
    const add = async () => {
      if (!title.value.trim() || !cases().length) { preview.textContent = 'Écrivez un nom et au moins un mot.'; return; }
      const trop = enTrop();
      const fait = await ajouterA('placeBoards', { id: newBoardId(), title: title.value, emoji: emoji.value, text: words.value });
      if (fait !== 'ok') { preview.textContent = fait === 'plein' ? `Déjà ${state.placeBoards.length} tableaux : supprimez-en un d’abord.` : PAS_ENREGISTRE; return; }
      tableau = tableauVide();
      placeEditorMsg = 'Tableau enregistré ✔ (onglet 📍 Lieux)';
      placeEditorLimit = trop;
      redessiner();
    };
    const list = state.placeBoards.map((b) => h('li', { class: 'row' }, h('span', { translate: 'no' }, `${b.emoji} ${b.title}`), boutonSupprimer(b.title, async () => {
      placeEditorMsg = await retirerDe('placeBoards', b.id) ? 'Tableau supprimé' : PAS_ENREGISTRE;
      redessiner();
    })));
    return h('details', { class: 'card-box place-editor', open: preview.textContent || tableau.title ? true : null }, h('summary', {}, '📍 Tableau express (un lieu, une sortie)'),
      h('p', { class: 'note' }, `Il s’ajoute à l’onglet 📍 Lieux de l’enfant, à côté des ${PLACES.length} lieux prêts (dentiste, médecin, école…). Les cartes de base ne bougent pas.`),
      h('div', { class: 'row wrap' }, emoji, title), words, preview, limit, boutonUnSeulGeste('Enregistrer le tableau', add, 'primary tiny'),
      list.length ? h('ul', { class: 'place-list' }, list) : null);
  }

  // ---------- v10.34 : scènes (photo du parent et grandes scènes dessinées) ----------
  const photosDesScenes = adresses(sceneImageKey);
  let sceneIndexCache = null;
  // Le mot d'une scène ou d'une vidéo, avec l'image que l'enfant verra (Lot AL, A09-38 : aussi pendant que l'adulte prépare).
  function sceneWordCard(word) {
    if (!sceneIndexCache || sceneIndexCache.cards !== state.cards || sceneIndexCache.lang !== state.lang || sceneIndexCache.onlyReviewed !== state.onlyReviewed) {
      sceneIndexCache = {
        cards: state.cards, lang: state.lang, onlyReviewed: state.onlyReviewed,
        index: buildIndex([...childCards(), ...extraConcepts({ excludedWords: excludedCardWords() })], (c) => (c.extra ? [c.fr, ...c.alt] : [label(c), c.fr, c.dr, c.ar])),
      };
    }
    const item = matchPictos(word, sceneIndexCache.index, { skipSmallWords: false }).find((it) => it.card);
    if (!item) return null;
    return item.card.extra ? passingCard(item) : item.card;
  }
  // Un objet de scène : le dessin de la carte (ou son petit dessin) et son mot. Toucher = parler + phrase.
  function sceneTarget(card, cls, style) {
    const visual = cardVisual(card); // Lot AL (A21-34) : l'image de l'application aussi pour les mots dessinés
    const el = h('button', { type: 'button', class: `scene-target ${cls}`, style, 'aria-label': label(card) }, visual, h('span', { class: 'scene-label' }, label(card)));
    return bindTap(el, () => onCardTap(card, el), { key: `scene:${card.id}`, skip: () => state.parent });
  }
  function sceneView(grid) {
    grid.classList.add('scene-host');
    const [kind, id] = String(state.place).split(':');
    const tete = (titre) => placeHead(titre,
      placeBtn('📍', 'Choisir un autre lieu', () => { state.place = 'pick'; renderView(); }),
      placeBtn('↩', 'Revenir à mes mots', () => { state.place = null; renderView(); }));
    if (kind === 'explore') {
      const scene = EXPLORE_SCENES.find((s) => s.id === id);
      const stage = h('div', { class: `explore-stage bg-${scene.bg}`, role: 'group', 'aria-label': scene.title });
      for (const item of scene.items) {
        const card = sceneWordCard(item.word);
        if (card) stage.append(sceneTarget(card, 'explore-item', { left: `${item.x}%`, top: `${item.y}%` }));
      }
      grid.append(stage);
      return tete(h('strong', {}, `${scene.emoji} ${scene.title}`));
    }
    const scene = state.scenes.find((s) => s.id === id);
    const photo = h('div', { class: 'scene-photo', role: 'group', 'aria-label': scene.title });
    grid.append(photo);
    photosDesScenes.lire(scene.id).then((url) => {
      if (!url) { photo.append(h('p', { class: 'note' }, 'La photo de cette scène n’est pas dans ce téléphone.')); return; }
      const img = h('img', { src: url, alt: '' });
      img.onload = () => {
        // La photo garde ses proportions : le quadrillage est posé exactement dessus.
        const host = grid.getBoundingClientRect();
        const maxW = Math.max(120, host.width - 16); const maxH = Math.max(120, host.height - 16);
        const k = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
        photo.style.width = `${Math.round(img.naturalWidth * k)}px`;
        photo.style.height = `${Math.round(img.naturalHeight * k)}px`;
      };
      photo.append(img);
      for (const [i, word] of Object.entries(scene.cells)) {
        const card = sceneWordCard(word);
        if (!card) continue;
        const b = cellBox(scene.size, Number(i));
        photo.append(sceneTarget(card, 'photo-cell', { left: `${b.left}%`, top: `${b.top}%`, width: `${b.width}%`, height: `${b.height}%` }));
      }
    });
    return tete(h('strong', { translate: 'no' }, `🖼️ ${scene.title}`));
  }

  // Le parent prépare une scène : une photo, un quadrillage, un mot par case utile. « scene » = le brouillon (A09-41).
  const SCENE_AIDE = 'Choisissez une photo, puis touchez une case et écrivez son mot.';
  const sceneVide = () => ({ title: '', size: 9, photo: null, url: null, selected: -1, cells: {}, mot: '' });
  let scene = sceneVide();
  let sceneEditorMsg = '';
  function sceneEditorBox() {
    const title = h('input', { type: 'text', maxlength: 40, placeholder: 'Ex. : Notre cuisine', 'aria-label': 'Nom de la scène', value: scene.title, oninput: () => { scene.title = title.value; relireConseil(); } });
    const size = h('select', { 'aria-label': 'Nombre de cases', value: scene.size }, Object.keys(GRID_SIZES).map((n) => h('option', { value: n }, `${n} cases`)));
    const file = h('input', { type: 'file', accept: 'image/*', 'aria-label': 'Choisir ou prendre la photo' });
    const word = h('input', { type: 'text', maxlength: 40, placeholder: 'Mot de la case', 'aria-label': 'Mot de la case choisie', disabled: scene.selected < 0, value: scene.mot, oninput: () => { scene.mot = word.value; relireConseil(); } });
    const conseil = conseilPhoto(); const relireConseil = () => conseil.suivre(scene.title, scene.mot, ...Object.values(scene.cells)); relireConseil(); // n° 703
    const msg = h('p', { class: 'note', 'aria-live': 'polite' }, sceneEditorMsg || SCENE_AIDE);
    const ouverte = Boolean(sceneEditorMsg || scene.title || scene.photo);
    sceneEditorMsg = '';
    const stage = h('div', { class: 'scene-photo editor', hidden: !scene.photo });
    const choisir = (i) => { scene.selected = i; scene.mot = scene.cells[i] || ''; word.disabled = i < 0; word.value = scene.mot; draw(); };
    const draw = () => {
      relireConseil(); // un mot posé, changé ou retiré
      stage.replaceChildren(...(scene.url ? [h('img', { src: scene.url, alt: '' })] : []));
      for (let i = 0; i < scene.size; i += 1) {
        const b = cellBox(scene.size, i);
        const mot = scene.cells[i] || '';
        stage.append(h('button', { type: 'button', class: `scene-edit-cell${i === scene.selected ? ' selected' : ''}${mot ? ' filled' : ''}`,
          style: { left: `${b.left}%`, top: `${b.top}%`, width: `${b.width}%`, height: `${b.height}%` }, 'aria-label': `Case ${i + 1}${mot ? ` : ${mot}` : ''}`,
          onclick: () => { choisir(i); word.focus(); } }, mot || String(i + 1)));
      }
    };
    file.onchange = async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      let photo;
      try { photo = await resizePhoto(f, 1280); } catch (error) { noter('scene_photo_unreadable', error); msg.textContent = 'Photo illisible. Essayez une autre photo.'; return; }
      if (scene.url) URL.revokeObjectURL(scene.url);
      scene.photo = photo; scene.url = URL.createObjectURL(photo);
      stage.hidden = false; draw();
    };
    // Lot AL (A09-39) : chaque mot reste sur le même endroit de la photo. Avant, il gardait son numéro de case et changeait de place.
    size.onchange = () => {
      const { cells, retires } = deplacerMots(scene.cells, scene.size, Number(size.value));
      if (retires.length) msg.textContent = `Mots retirés : ${retires.join(', ')}. Replacez-les.`;
      else if (Object.keys(cells).length) msg.textContent = 'Vérifiez la place des mots sur la photo.';
      scene.size = Number(size.value); scene.cells = cells;
      choisir(-1);
    };
    const putWord = () => {
      if (scene.selected < 0) { msg.textContent = scene.photo ? 'Touchez d’abord une case de la photo, puis écrivez son mot.' : SCENE_AIDE; return; }
      const w = word.value.trim();
      const card = w ? sceneWordCard(w) : null;
      if (w) msg.textContent = card ? `Case ${scene.selected + 1} : « ${w} » ✔` : `« ${w} » n’a pas encore d’image : la case reste vide.`;
      if (card) scene.cells[scene.selected] = w; else delete scene.cells[scene.selected];
      draw();
    };
    word.addEventListener('keydown', (e) => { if (e.key === 'Enter') putWord(); });
    const save = async () => {
      const { photo, url, cells } = scene;
      if (!photo || !title.value.trim() || !Object.keys(cells).length) { msg.textContent = 'Il faut une photo, un nom et au moins une case avec un mot.'; return; }
      const id = newSceneId();
      const element = { id, title: title.value, size: scene.size, cells };
      let fait = tient('scenes', state.scenes, element) ? 'refus' : 'plein';
      if (fait !== 'plein') {
        // La photo d'abord, la liste ensuite. Si la liste est refusée, la photo ne reste pas pour rien dans le téléphone.
        try {
          await db.setSetting(sceneImageKey(id), photo);
          fait = await ajouterA('scenes', element);
          if (fait !== 'ok') await db.setSetting(sceneImageKey(id), null);
        } catch (error) { noter('scene_save_failed', error); }
      }
      // Lot AL (A09-11) : en cas d'échec, la boîte reste ouverte avec la photo, le nom et les mots, et le message se voit.
      if (fait !== 'ok') { msg.textContent = fait === 'plein' ? `Déjà ${state.scenes.length} scènes : supprimez-en une d’abord.` : 'La scène n’a pas pu être enregistrée.'; return; }
      photosDesScenes.poser(id, url);
      scene = sceneVide();
      sceneEditorMsg = 'Scène enregistrée ✔ (onglet 📍 Lieux)';
      redessiner();
    };
    const list = state.scenes.map((sc) => h('li', { class: 'row' }, h('span', {}, h('span', { translate: 'no' }, `🖼️ ${sc.title}`), ` (${sc.size} cases)`), boutonSupprimer(sc.title, async () => {
      const fait = await retirerDe('scenes', sc.id);
      if (fait) {
        photosDesScenes.liberer(sc.id);
        try { await db.setSetting(sceneImageKey(sc.id), null); } catch (error) { noter('scene_photo_delete_failed', error); }
      }
      sceneEditorMsg = fait ? 'Scène supprimée' : PAS_ENREGISTRE;
      redessiner();
    })));
    if (scene.photo) draw();
    return h('details', { class: 'card-box scene-editor', open: ouverte ? true : null }, h('summary', {}, '🖼️ Scène sur une vraie photo'),
      h('p', { class: 'note' }, 'La photo reste dans ce téléphone : elle ne part ni dans la sauvegarde ni dans la synchro.'),
      h('div', { class: 'row wrap' }, title, size), conseil.ligne, file, stage,
      h('div', { class: 'row wrap' }, word, btn('Mettre ce mot', putWord, 'ghost tiny')), msg,
      boutonUnSeulGeste('Enregistrer la scène', save, 'primary tiny'),
      list.length ? h('ul', { class: 'place-list' }, list) : null);
  }

  // v10.39 (pépite « Vidéos d'autres enfants », version vie privée) : la famille filme le modèle.
  // La vidéo reste dans ce téléphone (base locale) : jamais dans la sauvegarde, la synchro ou le code.
  const fichiersVideo = adresses(videoBlobKey);
  function videoView(grid, tappable) {
    const id = String(state.place).slice(6);
    const v = state.videos.find((x) => x.id === id);
    grid.classList.add('video-host');
    const player = h('video', { class: 'model-video', controls: 'controls', playsinline: 'playsinline', preload: 'metadata', 'aria-label': v.title });
    // Lecture refusée sans toucher, ou vidéo quittée : les commandes et « Revoir » restent là, ce n'est pas une panne.
    const lire = () => { player.play().catch((error) => { if (!['NotAllowedError', 'AbortError'].includes(error?.name)) noter('model_video_play_failed', error); }); };
    const box = h('div', { class: 'model-video-box' }, player);
    grid.append(box);
    fichiersVideo.lire(v.id).then((url) => {
      if (!player.isConnected) return; // Lot AL (A09-15) : l'enfant est déjà parti. Avant, le son démarrait dans la grille, sans rien pour l'arrêter.
      if (!url) { box.replaceChildren(h('p', { class: 'note' }, 'Cette vidéo n’est pas dans ce téléphone.')); return; }
      player.src = url;
      lire();
    });
    // La carte liée et « Revoir » passent au-dessus de la vidéo : visibles même sur un petit écran.
    const card = v.word ? sceneWordCard(v.word) : null;
    box.prepend(h('div', { class: 'model-video-card' }, card ? h('span', { class: 'note' }, 'À toi :') : null, card ? tappable(card) : null,
      btn('🔁 Revoir', () => { player.currentTime = 0; lire(); }, 'ghost')));
    return placeHead(h('strong', { translate: 'no' }, `🎬 ${v.title}`),
      placeBtn('📍', 'Choisir un autre lieu', () => { player.pause(); state.place = 'pick'; renderView(); }),
      placeBtn('↩', 'Revenir à mes mots', () => { player.pause(); state.place = null; renderView(); }));
  }
  const videoVide = () => ({ title: '', word: '', who: VIDEO_WHO[0][0], fichier: null });
  let video = videoVide(); // le brouillon (A09-41)
  let videoEditorMsg = '';
  let videoEditorNote = '';
  function videoEditorBox() {
    const title = h('input', { type: 'text', maxlength: 40, placeholder: 'Ex. : Se laver les mains', 'aria-label': 'Nom de la vidéo', value: video.title, oninput: () => { video.title = title.value; } });
    const word = h('input', { type: 'text', maxlength: 30, placeholder: 'Carte liée (facultatif), ex. : Laver', 'aria-label': 'Carte liée à la vidéo', value: video.word, oninput: () => { video.word = word.value; } });
    const who = h('select', { 'aria-label': 'Qui est filmé', value: video.who, onchange: () => { video.who = who.value; } }, VIDEO_WHO.map(([k, t]) => h('option', { value: k }, t)));
    const file = h('input', { type: 'file', accept: 'video/*', 'aria-label': 'Filmer ou choisir une vidéo', onchange: () => { if (file.files && file.files[0]) video.fichier = file.files[0]; } });
    // La case du fichier revient vide quand l'écran se redessine : le nom de la vidéo déjà choisie reste écrit.
    const msg = h('p', { class: 'note', 'aria-live': 'polite' }, videoEditorMsg || (video.fichier ? `Vidéo choisie : ${video.fichier.name || '🎬'}` : ''));
    const note = h('p', { class: 'note', 'aria-live': 'polite' }, videoEditorNote);
    videoEditorMsg = ''; videoEditorNote = '';
    const save = async () => {
      const f = (file.files && file.files[0]) || video.fichier;
      const problem = !title.value.trim() ? 'Écrivez un nom.' : videoProblem(f);
      if (problem) { msg.textContent = problem; return; }
      const mot = word.value.trim();
      const avecCarte = Boolean(mot && sceneWordCard(mot));
      const id = newVideoId();
      const element = { id, title: title.value, word: avecCarte ? mot : '', who: who.value };
      if (!tient('videos', state.videos, element)) { msg.textContent = `Déjà ${state.videos.length} vidéos : supprimez-en une d’abord.`; return; }
      note.textContent = mot && !avecCarte ? `« ${mot} » n’a pas d’image : la vidéo sera enregistrée sans carte.` : '';
      msg.textContent = 'Enregistrement…';
      let fait = 'refus';
      try {
        await db.setSetting(videoBlobKey(id), f);
        fait = await ajouterA('videos', element);
        if (fait !== 'ok') await db.setSetting(videoBlobKey(id), null);
      } catch (error) { noter('video_save_failed', error); }
      if (fait !== 'ok') {
        msg.textContent = fait === 'plein' ? `Déjà ${state.videos.length} vidéos : supprimez-en une d’abord.` : 'La vidéo n’a pas pu être enregistrée (place du téléphone ?).';
        if (!msg.isConnected) { videoEditorMsg = msg.textContent; redessiner(); } // une grosse vidéo est longue : l'écran a pu être redessiné
        return;
      }
      video = videoVide();
      videoEditorMsg = 'Vidéo enregistrée ✔ (onglet 📍 Lieux)';
      videoEditorNote = note.textContent;
      redessiner();
    };
    const list = state.videos.map((v) => h('li', { class: 'row' }, h('span', { translate: 'no' }, `🎬 ${v.title}${v.word ? ` → ${v.word}` : ''}`), boutonSupprimer(v.title, async () => {
      const fait = await retirerDe('videos', v.id);
      if (fait) {
        fichiersVideo.liberer(v.id);
        try { await db.setSetting(videoBlobKey(v.id), null); } catch (error) { noter('video_file_delete_failed', error); }
      }
      videoEditorMsg = fait ? 'Vidéo supprimée' : PAS_ENREGISTRE;
      redessiner();
    })));
    return h('details', { class: 'card-box video-editor', open: msg.textContent || video.title || video.word ? true : null }, h('summary', {}, '🎬 Vidéo modèle (un proche montre l’action)'),
      h('p', { class: 'note' }, 'Filmez un frère, une sœur, un cousin ou vous-même qui fait l’action. La vidéo reste dans ce téléphone : ni sauvegarde, ni synchro, ni envoi.'),
      h('div', { class: 'row wrap' }, title, who), word, file, note, msg,
      boutonUnSeulGeste('Enregistrer la vidéo', save, 'primary tiny'),
      list.length ? h('ul', { class: 'place-list' }, list) : null);
  }

  // v10.37 : choix Simple / Aide / Coach (gardé dans le téléphone, et dans la sauvegarde).
  let talkModeMsg = '';
  function talkModeBox() {
    const alerte = talkModeMsg ? h('p', { class: 'note', role: 'status' }, talkModeMsg) : null;
    talkModeMsg = '';
    return h('div', { class: 'talk-mode-box', role: 'radiogroup', 'aria-label': 'Façon de parler' },
      h('strong', {}, 'Façon de parler : '),
      TALK_MODES.map((m) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(state.talkMode === m.id), class: `talk-mode-btn${state.talkMode === m.id ? ' on' : ''}`, title: m.desc,
        onclick: async () => {
          state.talkMode = m.id;
          renderMorphSlot(); renderView();
          if (await garderReglage(TALK_MODE_KEY, m.id, { module: 'modules/talk-tools.js' })) return;
          talkModeMsg = PAS_ENREGISTRE; redessiner();
        } }, `${m.emoji} ${m.title}`)),
      h('p', { class: 'note' }, (TALK_MODES.find((m) => m.id === state.talkMode) || TALK_MODES[2]).desc), alerte);
  }

  function textToPictoBox() {
    const input = h('textarea', { rows: 2, class: 'picto-input', placeholder: 'Ex. : On va à l’école en voiture', 'aria-label': 'Phrase à montrer en images', value: pictoDraft });
    input.value = pictoDraft;
    const line = h('div', { class: 'picto-line', 'aria-live': 'polite' });
    let items = [];
    let playing = 0;
    // Lot AL (A09-42) : toucher une image, changer la phrase ou fermer arrête la lecture en cours ; avant, elle reprenait toute seule.
    const arreterLecture = () => { playing += 1; stopSpeaking(); document.querySelectorAll('.picto-line .speaking, .picto-big-line .speaking').forEach((e) => e.classList.remove('speaking')); };
    // Mot de secours : écrit et dit comme l'adulte l'a tapé. En darija et en arabe, son mot arabe, au besoin par le nom du
    // catalogue (« va » → aller) : l'enfant ne voit et n'entend pas de français (A09-61).
    const motDeSecours = (item) => [item.text, item.card.fr].map((mot) => [mot, arabicText(mot, state.lang)]).find(([mot, arabe]) => arabe !== mot)?.[1] || item.text;
    // Carte de Kalimati : sa voix (parent, livrée ou téléphone). Mot de secours : un mot français, dit par la voix française (A09-17).
    const sayPicto = (item) => (item.card.extra ? speak(motDeSecours(item), { lang: ditEnArabe(state.lang) ? undefined : 'fr', duParent: true }) : sayCard(item.card, state.lang));
    const toucher = (item) => { unlockAudio(); arreterLecture(); sayPicto(item); };
    const pictoEl = (item, big) => {
      if (!item.card) return h('span', { class: `picto-word${big ? ' big' : ''}`, translate: 'no' }, item.text); // Lot AL (A19-04) : mot tapé
      if (item.card.extra) {
        return h('button', { type: 'button', class: `card small picto-card picto-extra${big ? ' big' : ''}`, 'aria-label': motDeSecours(item), onclick: () => toucher(item) },
          h('span', { class: 'picto-emoji', 'aria-hidden': 'true' }, item.card.emoji), h('span', { class: 'label', translate: 'no' }, motDeSecours(item)));
      }
      const el = cardElement(item.card, { small: !big, className: `picto-card${big ? ' big' : ''}` });
      el.onclick = () => toucher(item);
      return el;
    };
    const playAll = async (holder) => {
      unlockAudio(); arreterLecture();
      const token = playing;
      const liste = items;
      const els = [...holder.children];
      for (let i = 0; i < liste.length; i += 1) {
        if (!liste[i].card) continue;
        els.forEach((e, j) => e.classList.toggle('speaking', j === i));
        const dit = await sayPicto(liste[i]);
        if (dit === COUPE || token !== playing || !holder.isConnected) break; // écran quitté, ou autre chose touché
      }
      if (token === playing) els.forEach((e) => e.classList.remove('speaking'));
    };
    const playBtn = btn('▶ Écouter', () => playAll(line), 'primary tiny');
    const bigBtn = btn('🔍 Montrer en grand', () => {
      const big = h('div', { class: 'picto-big-line' }, items.map((it) => pictoEl(it, true)));
      const close = () => { arreterLecture(); overlay.remove(); document.removeEventListener('keydown', onKey); };
      const onKey = (e) => { if (e.key === 'Escape') close(); };
      const overlay = h('div', { class: 'picto-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Phrase en images' },
        big, h('div', { class: 'row center' }, btn('▶ Écouter', () => playAll(big), 'primary'), btn('✕ Fermer', close, 'ghost')));
      document.addEventListener('keydown', onKey);
      document.body.append(overlay);
      playAll(big);
    }, 'ghost tiny');
    const note = h('p', { class: 'note' }, '');
    const draw = () => {
      pictoDraft = input.value;
      const index = buildIndex([...toolCards(), ...extraConcepts({ excludedWords: toolExcludedWords() })], (c) => (c.extra ? [c.fr, ...c.alt] : [label(c), c.fr, c.dr, c.ar]));
      items = matchPictos(input.value, index);
      line.replaceChildren(...items.map((it) => pictoEl(it, false)));
      const found = items.filter((it) => it.card).length;
      playBtn.disabled = !found; bigBtn.disabled = !found;
      const missing = items.filter((it) => !it.card).map((it) => it.text);
      note.textContent = !input.value.trim() ? 'Écrivez une phrase : chaque mot connu devient une image.'
        : (missing.length ? `Sans image : ${missing.join(', ')}. Vous pouvez créer ces cartes en mode parent (＋ Ajouter).` : 'Tous les mots ont une image ✔');
    };
    let timer = 0;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { if (input.isConnected) arreterLecture(); draw(); }, 150); });
    draw();
    return h('details', { class: 'card-box picto-box', open: pictoDraft ? true : null }, h('summary', {}, '🔤 Écrire une phrase en images'),
      input, line, h('div', { class: 'row wrap' }, playBtn, bigBtn, btn('Effacer', () => { arreterLecture(); input.value = ''; draw(); input.focus(); }, 'ghost tiny')), note);
  }

  function motorPlanBox() {
    const status = h('p', { class: 'note', role: 'status' }, motorPlanNote);
    return h('details', { class: 'card-box touch-box', open: motorPlanNote ? true : null },
      h('summary', {}, '🧭 Mots de base par paliers (places fixes)'),
      h('p', { class: 'note' }, 'Chaque mot garde sa place. Un palier masque les mots pas encore travaillés, sans bouger les autres.'),
      ...MOTOR_STAGES.map((st) => h('div', { class: 'row spread wrap' },
        h('div', {}, h('strong', {}, st.label), h('br'), h('small', { class: 'note' }, st.description)),
        boutonUnSeulGeste(`Palier ${st.stage}`, async () => {
          const before = new Map(state.cards.map((c) => [c.id, c]));
          const changed = applyProgressiveStage(state.cards, st.stage).filter((c) => before.get(c.id) !== c && Boolean(before.get(c.id).hidden) !== Boolean(c.hidden));
          try {
            if (changed.length) await saveCards(changed);
            motorPlanNote = changed.length ? `✅ Palier ${st.stage} appliqué (${changed.length} carte(s) changée(s)).` : `Palier ${st.stage} déjà en place.`;
          } catch (error) { noter('stage_save_failed', error); motorPlanNote = PAS_ENREGISTRE; } // A09-62
          redessiner();
        }, 'ghost tiny'))),
      status);
  }

  // v10.23 (pépite 1) : le parent choisit les deux langues de l'enfant (maison + école). Le choix ne déplace
  // aucune carte — le plan moteur reste le seul repère de l'enfant.
  function twinBox() {
    const home = state.twin ? state.twin.a : state.lang;
    const school = state.twin ? state.twin.b : suggestPartner(state.lang);
    const pickA = h('select', { 'aria-label': 'Première langue' },
      LANGS.map((l) => h('option', { value: l.code, selected: l.code === home }, `${l.flag} ${l.name}`)));
    const pickB = h('select', { 'aria-label': 'Deuxième langue' },
      LANGS.map((l) => h('option', { value: l.code, selected: l.code === school }, `${l.flag} ${l.name}`)));
    const alerte = h('p', { class: 'note', role: 'status' });
    const coche = h('input', { type: 'checkbox', checked: state.twin ? 'checked' : null, onchange: () => apply(coche.checked) });
    const apply = async (on) => {
      const a = pickA.value;
      const b = on && a === pickB.value ? LANGS.find((l) => l.code !== a).code : pickB.value;
      const choix = on ? { a, b } : null;
      try { await saveTwin(choix); } catch (error) {
        noter('twin_lang_save_failed', error);
        alerte.textContent = PAS_ENREGISTRE;
        coche.checked = Boolean(state.twin);
        return;
      }
      state.twin = choix;
      renderAll();
    };
    return h('details', { class: 'card-box twin-box' }, h('summary', {}, '🗣️ Deux langues sur la même grille'),
      h('p', { class: 'note' }, 'L’enfant voit les deux mots sur chaque carte et change de langue d’un seul toucher (bouton à côté de celle qu’il parle). Les cartes ne bougent pas : c’est toujours la même place pour le même mot.'),
      h('label', { class: 'check' }, 'Parler dans deux langues : ',
        coche),
      h('div', { class: 'row wrap' },
        h('label', { class: 'check' }, 'Langue 1 : ', pickA),
        h('label', { class: 'check' }, 'Langue 2 : ', pickB),
        btn('Changer les deux langues', () => apply(true), 'ghost tiny')), alerte, // A09-43 : le bouton allume aussi les deux langues
      h('p', { class: 'note' }, 'Dans une même phrase, chaque mot garde la langue avec laquelle il a été touché.'));
  }

  return { keyringBox, placeBoardView, placeEditorBox, sceneEditorBox, videoEditorBox, talkModeBox, textToPictoBox, motorPlanBox, twinBox };
}
