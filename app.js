// Kalimati v10.27 (darija en lettres arabes par défaut ; arabe standard sur les écrans enfant ; thèmes cahier d’école, simple, noir et blanc).
import './modules/vieux-iphone.js'; // en tout premier : ce qui manque à un iPhone resté à iOS 15.0-15.3
import { markStartupStart, recordFirstRender } from './modules/startup-timing.js'; // Lot 1, L1-04 : chronomètre de démarrage, le plus tôt possible
import './modules/util.js'; // en premier : garde-fou contre les textes « null »
import './modules/storage.js'; import { startInstallCount } from './modules/install-count.js'; // Lot T (v10.90) : compteur anonyme d'installations
import { GRAMMAR, visualKeyOf, TOILET_CARD_ID, cardAudio } from './data.js';
import * as db from './db.js';
import { sayCard, stopSpeaking, speak, unlockAudio, loadDefaultVoices, defaultVoiceUrl, setCloudSpeechAllowed, SPEECH_SETTING_KEY } from './speech.js';
import { unlockSounds } from './media.js';
import { h, btn, skeleton, sleep } from './modules/util.js';
import { loadContext, recordTrial, todayTrials, profile, saveProfile } from './modules/aba.js';
import { listChildren, activeChildId, MAIN_ID } from './modules/child-profiles.js';
import { createNavigator } from './modules/spaces.js';
import { toiletReminder, logToilet } from './modules/ex-autonomy.js';
import { loadLevels } from './modules/levels.js';
import { marquerDepart } from './modules/objectifs-atteints.js';
import { openCalm } from './modules/calm.js';
import { setupPause } from './modules/pause.js'; import { versLEnfant } from './modules/cadenas-referme.js'; import { startReadyServices } from './modules/boot-readiness.js';
import { paintBackupPill, setupShellPills, paintCalmLabel } from './modules/shell-pills.js'; // Lot I (v10.79) : pilules de la coque
import { setupParentHub } from './modules/parent-hub.js'; import { setupSwitchScan } from './modules/switch-scan-ui.js'; // Lot C (v10.73), Lot N2
import { langInfo, isAmazighLang, isAmazighScript, isDarijaScript, setDarijaScript, isExtraLang, cardWord, hasWord, cardSpeechText, ui, spokenUi } from './modules/languages.js';
import { loadAmazighVoices, amazighVoiceFor, autoInstallAmazighVoicePack, readAmazighPackState } from './modules/voice-packs.js';
import { loadAacPlus, learnTap } from './modules/aac-plus.js';
// v10.23 (Sprint 1) : un seul moteur tactile pour toute l'application (Sprint 1).
import { bindTap, tapFeedback } from './modules/tap-engine.js'; import { createEarlyVoice } from './modules/voice-early.js';
// v10.23 (pépite 1) : deux langues simultanées sur la même grille, sans déplacer une seule carte.
import { jumeauAffiche, motChoisi } from './modules/twin-language.js';
import { loadVisuals, renderVisual, photoVisual, hasPhoto } from './modules/visuals.js';
import { loadFriendsState } from './modules/friends.js';
import { loadMorphologyState } from './modules/morphology.js';
import { loadEyeTracking } from './modules/eye-and-packs.js';
import { initCloudSyncFromUrlAndAuto, captureMagicKeyFromUrl } from './modules/cloud-sync.js';
import { checkInviteEntry } from './modules/invite-boot.js';
import { APP_VERSION } from './modules/version.js';
import { initGlobalErrorLogger, LOG_TYPES, logDiagnostic, recordRejectedTap, setDiagnosticForbiddenNames } from './modules/error-log.js';
import { isFallbackMode, enableFallbackMode, getFallbackCards } from './modules/db-fallback.js';
import { loadOnlineLookupSetting } from './modules/online-bank.js';
import { loadNetworkMode } from './modules/network-policy.js';
import { loadStudyMode, spaceVisibleInStudy } from './modules/study-mode.js';
import { arabicScreenReady, arabicText, ditEnArabe } from './modules/ecran-arabe.js';
import { playableCards, setPlayableCards } from './modules/widgets.js';
import { startAppUpdateWatch } from './modules/app-update.js';
import { createCardLoader } from './modules/app-boot.js';
import { applySavedSettings, readSavedSettings, screenAtRest, textInProgress, watchScreen } from './modules/relecture.js'; // Lot AL (A01-05)
import { lireEtat, phraseBarre } from './modules/etat-sauvegarde.js'; // Lot 1 (1.h)
import { createTalkTools } from './modules/talk-tools.js';
import { playCardVideo } from './modules/carte-video.js';
import { createStripController } from './modules/strip-controller.js';
import { recordUtterance, purgeExpiredUtteranceLogs } from './modules/utterance-log.js';
import { initMeasureSession } from './modules/measure-session.js';
import { initMeasureSessionTimer } from './modules/measure-session-view.js';
import { createViews } from './modules/views.js';
import { createBackupUi } from './modules/backup-ui.js';
import { createObfUi } from './modules/obf-ui.js';
import { createOnboarding } from './modules/onboarding.js'; // Lot 14 : accueil guidé du premier lancement
import { createShareUi } from './modules/share-ui.js'; // Lot 14 : fiche de réglage et lien de partage
import { createQrUi } from './modules/qr-ui.js'; // Lot 15 : transfert de grille par QR, sans serveur
import { createParentLock } from './modules/parent-lock.js';
import { allCategories, cardPassesReviewFilter } from './modules/lexique-rules.js';
import { lexiconBadge } from './modules/lexicon-badge.js';
import { cardForms, openCardForms } from './modules/lexique-forms.js';
import { initLexiqueSettings } from './modules/lexique-init.js';
import { initReadingFilter } from './modules/reading-filter.js';

// Lot 1, L1-04 : départ du chronomètre au tout début du script (les imports ES sont déjà chargés ici).
markStartupStart();

const MAX_STRIP = 8;
const CORE_CAT = 'base';
const REMINDER_CHECK_MS = 30000;
const SNOOZE_MS = 10 * 60000;
const TOILET_ASK_MS = 60000; // Lot AL (A01-11) : dix touchers de suite sur 🚽 sont une seule demande
// Lot AL (A01-10) : quatre colonnes (« Moyennes ») tant que le parent n'a rien choisi dans « Taille ». C'est la grille que les familles voient.
// Le dossier « Essentiel » ouvre Parler, comme « Mes mots » sur l'image E02.
const state = { cards: [], cat: 'base', lang: 'fr', twin: null, amazighScript: 'both', cols: 4, parent: false, strip: [], space: 'home', playing: -1, modeling: false, model: [], wordLit: null, place: null, placeBoards: [], scenes: [], videos: [], talkMode: 'coach', intent: null, onlyReviewed: false, emojiSkinTone: 'default' };
const photoUrls = new Map();
const $ = (selector) => document.querySelector(selector);
const nav = createNavigator({ container: null, state, renderAll: () => renderAll(), renderAllTalk: () => { if (state.space === 'talk') renderAll(); }, goHome: () => openSpace('home') });
const journalRenderFailure = (zone) => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'render_zone_failed', { module: `app.js:${zone}`, sev: 'error' });
const noter = (code) => (error) => { logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'app.js', sev: 'warn' }); };
// v10.42 (Lot 4.1) : le chef d'orchestre partage l'état et ses fonctions avec les modules découpés.
const app = { state, nav, photoUrls, CORE_CAT, renderAllTalk: () => { if (state.space === 'talk') renderAll(); } };

// ---------- Cartes ----------
// v10.7 : en amazigh, le mot s'affiche en tifinagh et/ou en lettres latines (réglage « Écriture amazighe » dans Progrès).
// Lot AL (A18-23) : en arabe, une carte sans traduction montre le mot que la voix dit (même règle que sayCard dans speech.js).
const label = (card, lang = state.lang) => {
  const word = cardWord(card, lang, { scriptMode: state.amazighScript });
  if (lang !== 'ar' || hasWord(card, lang)) return word;
  const traduit = word === card.fr ? arabicText(word, lang) : word; // un mot à moitié traduit (« Papa et Samira ») : cardWord rend déjà le mot arabe de la famille
  return traduit === card.fr ? card.ar || word : traduit;
};
// Voix du téléphone pour un texte de menu : la langue choisie, la darija toujours par la voix arabe
// (amazigh : le menu en français, car aucune voix du téléphone ne lit l'amazigh).
const sayMenu = (key, suffix = '') => { const said = spokenUi(key, state.lang); return speak(`${said.text}${suffix}`, { lang: said.lang }); };

function photoUrl(card) {
  const cached = photoUrls.get(card.id);
  if (cached && cached.blob === card.photo) return cached.url;
  if (cached) URL.revokeObjectURL(cached.url);
  if (!card.photo) { photoUrls.delete(card.id); return null; }
  const url = URL.createObjectURL(card.photo);
  photoUrls.set(card.id, { blob: card.photo, url });
  return url;
}

// Image d'une carte : photo mise dans la carte, sinon photo / illustration partagée (visualKey), sinon emoji.
function cardVisual(card) {
  const key = visualKeyOf(card);
  const item = { visualKey: key, emoji: card.emoji || '❔', label: card.fr, gram: card.gram, lexicon: card.lexicon };
  // Une photo partagée (éditeur, « Nos vraies photos », miroir magique) passe toujours en premier.
  const url = hasPhoto(key) ? null : photoUrl(card);
  // Maquette X05 : une image illisible ne casse jamais la carte (voir visuals.js).
  return url ? photoVisual(url, { key, item }) : renderVisual(item, { button: false });
}

// v10.7 : en amazigh « tifinagh + latin », le mot en lettres latines, puis le tifinagh en dessous (plus lisible sur petit écran).
function labelElement(text, lang) {
  const el = h('span', { class: `label${isAmazighLang(lang) ? ' amz' : ''}`, translate: motChoisi(state.twin, lang, state.lang) ? 'no' : null });
  fillLabel(el, text, lang);
  return el;
}
const LETTRES_LARGES = /[mwسشصضطظقى]/gi; // 11.19 : « Hammam » ou « طوموبيل » prennent la place d'un mot plus long ; ils débordaient des petites cartes
function fillLabel(el, text, lang) {
  const safeText = String(text || '').replace(/\s*([?!:])/g, '\u00A0$1'); // L2-b : insécable avant ? ! :
  const parts = isAmazighLang(lang) && state.amazighScript === 'both' ? safeText.split(' · ') : []; if (parts.length === 2) el.replaceChildren(parts[0], h('span', { class: 'label-tif' }, parts[1]));
  else { el.textContent = safeText; const mots = safeText.split(/[\s\u00A0-]/); const n = Math.max(...mots.map((mot) => mot.length + (mot.match(LETTRES_LARGES)?.length || 0) / 2)); el.classList.toggle('long', n > 7); el.classList.toggle('tres-long', n > 9); el.classList.toggle('deux', mots.length > 1 && safeText.length > 9); } // Lot AE : « Trampoline » entier
}

function cardElement(card, { small = false, lang = state.lang, className = '' } = {}) {
  const category = allCategories.find((c) => c.id === card.cat); const gram = GRAMMAR[card.gram] || GRAMMAR.noun;
  // v10.23 (pépite 1) : le mot de l'autre langue du binôme, sous le mot parlé. Rien ne se déplace :
  // la position vient de l'id de la carte, donc les deux langues partagent le même plan moteur.
  // Lot J (maquettes E02/E04) : en mode adulte sans binôme, et dans Parler en français,
  // le mot arabe s’affiche en petit sous le mot parlé. Aucune donnée nouvelle : cardWord
  // retombe sur le mot français quand la traduction manque, et l’écart est alors masqué.
  const other = small ? null : (jumeauAffiche(state.twin, lang) || (lang === 'fr' && (state.parent || state.space === 'talk') ? 'dr' : null));
  // 11.07 (réponse 55) : en arabe, un mot sans traduction dans la deuxième langue choisie n'est pas montré en français.
  const twinText = other && (other === 'fr' || !ditEnArabe(state.lang) || hasWord(card, other)) ? cardWord(card, other, { scriptMode: state.amazighScript }) : '';
  const main = label(card, lang);
  const showTwin = twinText && twinText !== main;
  const deuxLangues = showTwin && motChoisi(state.twin, other, state.lang); // le deuxième mot reste dans sa langue : l'écran arabe ne le traduit pas
  const ariaLabel = `${main}${showTwin && !(deuxLangues && ditEnArabe(state.lang)) ? ` · ${twinText}` : ''}${card.hidden && state.parent ? ' (carte masquée)' : ''}`;
  const button = h('button', { type: 'button', class: `card${small ? ' small' : ''}${className ? ` ${className}` : ''}${card.hidden ? ' is-hidden' : ''}`, 'aria-label': ariaLabel, translate: small && motChoisi(state.twin, lang, state.lang) ? 'no' : null },
    cardVisual(card), labelElement(main, lang),
    // v10.70 (lot design A) : le sous-libellé jumeau peut être en arabe même quand
    // langInfo(other).rtl est faux (darija arabizi). « auto » laisse le navigateur choisir.
    showTwin ? h('span', { class: 'twin-label', dir: 'auto', translate: deuxLangues ? 'no' : null }, twinText) : null,
    card.sub && !small && !showTwin ? h('span', { class: 'sub' }, card.sub) : null,
    card.video ? h('span', { class: 'badge video' }, '▶') : null);
  button.dataset.cardId = card.id;
  button.style.setProperty('--gram', gram.color);
  button.style.setProperty('--cat', category ? category.color : '#999');
  button.style.setProperty('--gram-soft', gram.colorSoft || '#8A8175');
  button.style.setProperty('--cat-soft', category?.colorSoft || '#8A8175');
  if (state.parent && !small) {
    if (card.lexicon?.owned) button.append(lexiconBadge(card));
    if (cardForms(card)) {
      const formsBadge = h('span', {
        class: 'forms-badge', role: 'button', tabindex: '0', title: 'Pluriel et passé en darija',
        onclick: (event) => { event.stopPropagation(); openCardForms(card); },
        onkeydown: (event) => {
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); openCardForms(card); }
        },
      }, '📝 Formes');
      button.append(formsBadge);
    }
    const needsPhoto = card.cat === 'personnes' && !card.photo && !button.querySelector('.has-photo');
    if (state.lang === 'dr' && !cardAudio(card, 'dr') && !defaultVoiceUrl(card, 'dr')) button.append(h('span', { class: 'badge dr' }, '🎙️ Voix Darija à enregistrer'));
    // v10.7 : en amazigh, une carte sans voix du parent ni voix du pack reste muette : on le montre au parent
    // (sauf si la carte attend d'abord sa photo : les deux pastilles se cacheraient).
    if (isAmazighLang(state.lang) && !needsPhoto && !amazighVoiceFor(state.lang, card.id)) button.append(h('span', { class: 'badge amz-voice', title: `Voix ${langInfo(state.lang).name} à enregistrer` }, `🎙️ ${langInfo(state.lang).short}`));
    if (card.hidden) button.append(h('span', { class: 'badge hidden-badge' }, '🙈 masquée'));
    if (needsPhoto) button.append(h('span', { class: 'badge add-photo' }, `📷 Ajouter la photo`));
  }
  return button;
}

// Les cartes extra du catalogue n'ont pas d'identifiant de carte locale : elles n'entrent pas au journal.
function stableJournalCard(card) {
  return card && !card.extra && typeof card.id === 'string' ? card : null;
}

function journalPage() {
  const place = String(state.place || '');
  if (place.startsWith('scene:') || place.startsWith('explore:')) return `scene:${place.slice(place.indexOf(':') + 1)}`;
  if (place && place !== 'pick' && place !== 'intent' && !place.startsWith('video:')) return `place:${place}`;
  return `base:${state.cat}`;
}

// v10.23 (Sprint 1) : appui trop court, doigt qui glisse, double toucher — tout est décidé une seule fois,
// dans modules/tap-engine.js, pour la grille, la barre de mots rapides et les suggestions.
// Mode « Je montre » : l'adulte montre les mots sans remplir la phrase de l'enfant.
const earlyVoice = createEarlyVoice({ sayCard: (card) => sayCard(card, state.lang), stopSpeaking, tapFeedback, passesFilter: (card) => cardPassesReviewFilter(card, { onlyReviewed: state.onlyReviewed }), isParent: () => state.parent });
function onCardTap(card, element) {
  // v10.15 : pendant « Explorer 30 s », le parent touche une carte pour la faire parler (pas d'éditeur).
  // L1-07 : en mode secours, la base ne répond pas : on parle la carte sans ouvrir l'éditeur (lecture seule).
  if (state.parent) { if (exploreActive() || isFallbackMode()) { stopSpeaking(); sayCard(card, state.lang); return; } editCard(card); return; }
  if (!cardPassesReviewFilter(card, { onlyReviewed: state.onlyReviewed })) return;
  earlyVoice.confirm(element, () => { tapFeedback(element); stopSpeaking(); sayCard(card, state.lang); });
  const journalCard = isFallbackMode() ? null : stableJournalCard(card);
  if (journalCard) recordUtterance({ cards: [journalCard], source: state.modeling ? 'modele' : 'enfant', mode: 'carte', lang: state.lang, page: journalPage() });
  if (state.modeling) {
    state.model = [...state.model, { card, lang: state.lang }].slice(-MAX_STRIP);
    element.classList.add('modeled');
    setTimeout(() => element.classList.remove('modeled'), 1200);
    renderModel();
    return;
  }
  if (card.video) playCardVideo(card);
  learnTap(state.strip.length ? state.strip[state.strip.length - 1].card.id : null, card);
  if (state.strip.length < MAX_STRIP) state.strip = [...state.strip, { card, lang: state.lang }];
  renderStrip();
}

// v10.23 (Sprint 1) : une seule fabrique de cartes touchables — la grille, les suggestions et la barre
// de mots rapides appliquent donc exactement le même toucher, au même endroit.
const tappableCard = (card, options = {}) => {
  const el = cardElement(card, options);
  return bindTap(el, () => onCardTap(card, el), {
    key: card && card.id != null ? card.id : el,
    skip: () => state.parent,
    onPress: () => earlyVoice.start(card, el), onCancel: () => earlyVoice.cancel(el),
    onRejected: (reason) => recordRejectedTap({ cardId: card?.id, space: state.space, reason }), // Lot AL (A17-42)
  });
};

const { loadCards, saveLayoutFingerprint } = createCardLoader(() => state.cols);
Object.assign(app, { $, label, sayMenu, cardElement, cardVisual, fillLabel, onCardTap, tappableCard, renderAll, renderView, loadCards, saveLayoutFingerprint, showBackupAge, refreshAfterDataUpdate });
// v10.42 (Lot 4.1) : Bande de phrase : cartes touchées, accords, temps, suggestions, lecture → modules/strip-controller.js
Object.assign(app, createStripController(app));
const { renderStrip, renderMorphSlot, renderModel, setupStrip } = app;
// v10.42 (Lot 4.1) : Vues : espace Parler, les 5 espaces et l’écran d’accueil → modules/views.js
Object.assign(app, createViews(app));
const { exploreActive, renderTalk, editCard, renderSpaces, openSpace, homeScreen, fillAmazighVoiceLine } = app;
// v10.69 : les écrans adultes lourds (progrès, clinique, cabinet) arrivent par import dynamique.
// Un squelette stable occupe la vue, puis l'écran réel le remplace si l'adulte est resté dessus.
function lazyView(view, name, load) {
  const pending = h('div', { class: 'screen' }, skeleton(6, 'Chargement'));
  view.replaceChildren(pending);
  load().then((node) => {
    if (!pending.isConnected) return;
    view.replaceChildren(node);
    ecranDeBase = node;
  }).catch(() => {
    if (pending.isConnected) pending.replaceChildren(h('p', { class: 'ask' }, 'Cet écran n’a pas pu s’ouvrir. Réessayez dans un instant.'));
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'screen_load_failed', { module: `app.js:${name}`, sev: 'error' });
  });
}

// closeClinic n'existe qu'une fois l'atelier clinique chargé : rien à fermer sinon.
let closeClinicRef = null;

// Lot AL (A01-05, A08-54) : après une synchro, une photo ou une voix arrivée, l'écran se redessine seulement si rien n'est perdu :
// aucun texte en train d'être écrit, et aucun autre écran (journal ABC, bilan, carnet…) ouvert par-dessus celui de l'onglet.
let ecranDeBase = null;
const peutRepeindre = () => {
  const now = $('#view').firstElementChild;
  return !textInProgress() && (!now || now === ecranDeBase || now.className === ecranDeBase?.className);
};
const repeindre = () => { if (peutRepeindre()) renderView(); };

let ecranMontre = ''; // Lot 1 (T11) : un autre écran s'ouvre en haut ; le même, repeint après une photo ou une note, ne bouge pas
function renderView() {
  const view = $('#view'); paintView(view); ecranDeBase = view.firstElementChild;
  const ecran = `${state.space} ${state.parent}`; if (ecran !== ecranMontre) { ecranMontre = ecran; view.scrollTop = 0; }
}
function paintView(view) {
  nav.leave();
  renderMorphSlot();
  // Lot I (P01) : sur l'accueil parent, la barre de phrase s'efface. Elle revient ailleurs.
  document.body.classList.toggle('screen-home', state.space === 'home');
  if (state.space !== 'clinique' && closeClinicRef) closeClinicRef();
  if (state.space === 'home') { view.replaceChildren(homeScreen()); recordFirstRender(); return; }
  if (state.space === 'clinique') {
    lazyView(view, 'clinique', () => import('./modules/clinique.js').then(({ clinicHome, closeClinic }) => {
      closeClinicRef = closeClinic;
      return clinicHome({ lang: state.lang, cards: state.cards, parent: state.parent, onlyReviewed: state.onlyReviewed });
    }));
    return;
  }
  if (state.space === 'cabinet') {
    lazyView(view, 'cabinet', () => import('./modules/cabinet.js').then(({ cabinetScreen }) => cabinetScreen({ parent: state.parent, onClose: () => openSpace('home') })));
    return;
  }
  if (state.space === 'talk') { view.replaceChildren(renderTalk()); recordFirstRender(); return; }
  if (state.space === 'session') { nav.openSession(); return; }
  if (state.space === 'routines') { nav.openRoutines(); return; }
  if (state.space === 'emotions') { nav.openEmotions(); return; }
  if (state.space === 'progress' && state.parent) {
    lazyView(view, 'progress', () => import('./modules/dashboard.js').then(({ dashboardScreen }) => dashboardScreen(nav)));
    return;
  }
  view.replaceChildren(h('div', { class: 'screen locked' },
    h('p', { class: 'ask' }, '🔒 Le suivi du PEI, le partage équipe et la Console Bêta sont réservés aux adultes.'),
    h('p', { class: 'note' }, 'Restez appuyé 3 secondes sur le cadenas en haut à droite.')));
}

// v9.7 : rappel discret dans le mode parent. Photos et voix ne vivent que dans ce téléphone :
// si le téléphone est perdu ou le navigateur vidé, seule une sauvegarde les garde.
async function showBackupAge() {
  const span = document.getElementById('backup-age');
  if (!span) return;
  const etat = await lireEtat().catch(() => ({ etat: 'jamais', days: null, late: true, mediasDays: null })); // base muette : jamais « c'est fait »
  span.textContent = phraseBarre(etat);
  span.classList.toggle('late', etat.late || etat.etat === 'sans');
  paintBackupPill(etat, state.parent); // Lot I (v10.79) : même état, en trois mots, dans la rangée d'outils
}

// v10.42 (Lot 4.1) : Outils adulte de Parler : lieux, scènes, vidéos modèles, porte-clés, texte en images, modes → modules/talk-tools.js
Object.assign(app, createTalkTools(app));

// Lot AL (A09-29) : écrans d'adulte des espaces Jeux, Ma journée et Émotions (photos de la famille, atelier noté, soins). Refermer le cadenas
// les remplace par l'écran de l'enfant. Un exercice ouvert et le planning restent : ils se gèrent eux-mêmes.
const ECRANS_ADULTE = '.gallery, .parent-emotions, .screen:not(.screen-day) > .clinic-bar';
let etaitParent = false;
const ecranAdulteOuvert = () => { const view = $('#view'); return Boolean(view.querySelector(ECRANS_ADULTE)) && !view.querySelector('.exercise-body'); };

// doux : après une relecture des données, l'écran affiché n'est redessiné que si rien n'est perdu (voir peutRepeindre).
function renderAll({ doux = false } = {}) {
  const cadenasReferme = etaitParent && !state.parent;
  etaitParent = state.parent;
  if (cadenasReferme) versLEnfant(state); // Lot 1 (1.e) : jamais l'enfant devant un écran d'adulte
  document.body.classList.toggle('parent', state.parent);
  // v10.5 (A06) : le cadenas dit son état aux lecteurs d'écran.
  const lockEl = $('#lock');
  if (lockEl) {
    lockEl.setAttribute('aria-pressed', String(state.parent));
    lockEl.setAttribute('aria-label', state.parent ? 'Mode parent ouvert : toucher pour verrouiller' : 'Mode parent verrouillé : rester appuyé 3 secondes pour ouvrir');
  }
  if (state.parent) showBackupAge();
  document.querySelectorAll('[data-lang-choice]').forEach((b) => b.classList.toggle('active', b.dataset.langChoice === state.lang));
  // v10.6 : chaque zone est protégée ; une erreur dans l'une ne bloque plus les autres (bouton de langue, onglets, écran).
  const langBtn = $('#btn-lang');
  if (langBtn) langBtn.textContent = langInfo(state.lang).short;
  paintCalmLabel(state.lang); // X09 : le bouton calme suit la langue choisie, comme le bouton toilettes.
  const colsEl = $('#cols');
  if (colsEl) colsEl.value = String(state.cols);
  try { renderStrip(); } catch { journalRenderFailure('renderStrip'); }
  try { renderSpaces(); } catch { journalRenderFailure('renderSpaces'); }
  document.dispatchEvent(new CustomEvent('kalimati-parent', { detail: { parent: state.parent, lang: state.lang } }));
  // On ne coupe pas un exercice en cours quand le parent verrouille ou déverrouille.
  try {
    if (['home', 'talk', 'progress', 'cabinet'].includes(state.space) || !$('#view').firstChild || (cadenasReferme && ecranAdulteOuvert())) {
      if (doux) repeindre(); else renderView();
    }
  } catch { journalRenderFailure('renderView'); }
  renderToiletCount();
}

// ---------- Bouton permanent 🚽 Toilettes (X.1) ----------
async function renderToiletCount() {
  // L1-07 : en mode secours, on n'interroge pas une base qui ne répond pas.
  const count = isFallbackMode() ? 0 : (await todayTrials('X.1')).filter((t) => t.result === 'plus').length;
  // Lot I (E01) : la pilule montre « Toilettes 0/4 » pour l'enfant comme pour l'adulte.
  $('#toilet-count').textContent = `${count}/4`;
  // v10.24 : l'étiquette était écrite en dur « Toilettes / Twalit » : elle ne suivait jamais la langue.
  // Elle prend maintenant le mot de la carte dans la langue choisie — en darija, en lettres arabes.
  const card = state.cards.find((c) => c.id === TOILET_CARD_ID);
  const word = card ? label(card) : ui('toiletTime', state.lang);
  const span = $('#toilet span');
  // Lot I (E01) : une seule ligne, comme la maquette. Le mot darija n'est plus empilé dessous.
  if (span) span.textContent = word;
  $('#toilet').setAttribute('aria-label', `${word}, ${count} sur 4`);
}

function setupToilet() {
  let demandeA = 0;
  $('#toilet').onclick = async () => {
    stopSpeaking();
    const card = state.cards.find((c) => c.id === TOILET_CARD_ID);
    // v10.42 (Lot 4.2) : sans carte Toilettes, le mot est dit dans la langue choisie (plus jamais la darija pour l'espagnol).
    if (card) {
      sayCard(card, state.lang);
      if (!state.parent && !isFallbackMode()) recordUtterance({ cards: [card], source: 'enfant', mode: 'carte', lang: state.lang, page: 'toilet' });
    } else if (isExtraLang(state.lang)) speak(cardSpeechText({ id: 'c-besoins-toilettes', fr: 'Toilettes', gram: 'social' }, state.lang), { lang: state.lang });
    else speak(state.lang === 'dr' ? 'طواليط' : 'Toilettes', { lang: state.lang === 'dr' ? 'ar' : 'fr' });
    $('#toilet').classList.add('pressed');
    setTimeout(() => $('#toilet').classList.remove('pressed'), 600);
    // Lot AL (A01-11) : le mot est dit à chaque toucher ; une seule demande par minute est comptée.
    if (isFallbackMode() || Date.now() - demandeA < TOILET_ASK_MS) return;
    demandeA = Date.now();
    try { await recordTrial('X.1', 'plus', { item: 'spontanee', meta: { source: 'bouton' } }); } catch (error) { demandeA = 0; noter('toilet_request_save_failed')(error); }
    renderToiletCount();
  };
}

// Rappel planifié X.3 : bandeau doux, sans son agressif.
let reminderShown = false;
async function checkReminder() {
  if (isFallbackMode()) return; // L1-07 : base indisponible, on n'essaie pas de lire le rappel
  const reminder = await toiletReminder.get();
  const banner = $('#reminder');
  if (!reminder.next || Date.now() < reminder.next) { banner.hidden = true; reminderShown = false; return; }
  if (!reminderShown) {
    reminderShown = true;
    const said = spokenUi('toiletTime', state.lang);
    speak(said.text, { lang: said.lang });
  }
  const done = async (kind) => { await logToilet(kind); banner.hidden = true; reminderShown = false; renderToiletCount(); };
  banner.replaceChildren(h('strong', {}, `🚽 ${ui('toiletTime', state.lang)}`),
    h('button', { type: 'button', class: 'btn rate-plus', onclick: () => done('dry') }, `${ui('toiletDry', state.lang)} ✅`),
    h('button', { type: 'button', class: 'btn rate-minus', onclick: () => done('accident') }, `${ui('toiletAccident', state.lang)} ⚠️`),
    h('button', { type: 'button', class: 'btn ghost', onclick: async () => { await db.setSetting('toiletReminder', { ...reminder, next: Date.now() + SNOOZE_MS }); banner.hidden = true; reminderShown = false; } }, ui('toiletSnooze', state.lang)));
  banner.hidden = false;
}

// Lot AL (A01-03) : sur iPhone, une page mise en réserve puis rouverte ne redémarre pas. Le rappel repart à son retour ; avant, il restait
// arrêté jusqu'au prochain démarrage. Au retour au premier plan, l'heure est vérifiée tout de suite.
let reminderTimer = 0;
const verifierRappel = () => checkReminder().catch(noter('toilet_reminder_failed'));
function relancerRappel() {
  verifierRappel();
  if (!reminderTimer) reminderTimer = setInterval(verifierRappel, REMINDER_CHECK_MS);
}
function setupReminder() {
  relancerRappel();
  window.addEventListener('pagehide', () => { clearInterval(reminderTimer); reminderTimer = 0; });
  window.addEventListener('pageshow', (event) => { if (event.persisted) relancerRappel(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') relancerRappel(); });
}

// ---------- Mode parent (appui long de 3 secondes sur le cadenas) ----------
// v9.10 : panneau « Réglages parent » repliable (fermé par défaut, choix gardé sur ce téléphone).
function setupParentPanel() {
  const bar = $('#parent-bar');
  const toggle = $('#pb-toggle');
  if (!bar || !toggle) return;
  let open = globalThis.KalimatiStorage.getItem('kalimati-pb-open') === '1';
  const apply = () => { bar.classList.toggle('open', open); toggle.setAttribute('aria-expanded', String(open)); };
  toggle.onclick = () => { open = !open; apply(); if (!globalThis.KalimatiStorage.setItem('kalimati-pb-open', open ? '1' : '0')) noter('panel_state_save_failed')(); };
  document.addEventListener('click', (event) => { if (open && event.target?.closest?.('#spaces .space-btn, #photos')) toggle.click(); }, true); // Lot AE : un onglet du bas montre son écran, plus caché par les réglages ; lot 1 (1.d) : « Nos vraies photos » aussi
  apply();
}

const { setupLock } = createParentLock({ state, renderAll });

// v10.42 (Lot 4.1) : Panneau adulte : sauvegarde et restauration par fusion, mot de passe, choix de la langue → modules/backup-ui.js
Object.assign(app, createBackupUi(app));
const obfUi = createObfUi(app); // Lot 13 : grilles au format ouvert OBF (.obf / .obz)
const onboarding = createOnboarding(app); // Lot 14 : accueil guidé (3 étapes, sans compte)
const shareUi = createShareUi(app); // Lot 14 : fiche de réglage PDF + lien de partage (structure seule)
const qrUi = createQrUi(app); // Lot 15 : envoyer / recevoir une grille par QR (aucun serveur)
app.onboardingCallout = () => onboarding.callout();
app.openOnboarding = () => onboarding.open(); app.onboardingDone = () => onboarding.markDone();
const { applyLangDir, setupParentBar } = app;
// ---------- Démarrage et passages v1 → v2 → v3 (aucune carte ni photo existante n'est perdue) ----------
// Le chargement et les migrations vivent dans modules/app-boot.js (v10.62, Lot 17).

// Lot 1, L1-07 : la voix de l'enfant ne doit jamais tomber en panne. Si la base du téléphone ne répond pas
// en 6 s (Safari iPhone qui endort IndexedDB, verrou de fichier), on bascule en mode secours : cartes de
// départ et voix intactes, jamais un écran vide.
const DB_STARTUP_TIMEOUT_MS = 6000;

function withinStartupBudget(promise, ms) {
  let timer = 0;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('idb_startup_timeout')), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

// Écouteurs posés au démarrage : changement d'écriture/longue, voix amazighes, amis, mode étude.
function bindStartupListeners() {
  document.addEventListener('kalimati-darija-script', (e) => {
    setDarijaScript(isDarijaScript(e?.detail) ? e.detail : 'arabe'); applyLangDir();
    renderAll();
  });
  document.addEventListener('kalimati-amazigh-voices-progress', () => fillAmazighVoiceLine(document.getElementById('amz-status')));
  document.addEventListener('kalimati-amazigh-script', (e) => {
    state.amazighScript = isAmazighScript(e?.detail) ? e.detail : 'both';
    if (!isAmazighLang(state.lang)) return;
    // Choisi dans Progrès : la page reste ouverte (seule la phrase change) ; Parler suivra à l'ouverture.
    if (state.space === 'progress') { try { renderStrip(); } catch { journalRenderFailure('renderStrip'); } } else renderAll();
  });
  document.addEventListener('kalimati-amazigh-voices-changed', () => {
    loadAmazighVoices(state.lang).then(() => { if (isAmazighLang(state.lang) && ['talk', 'home'].includes(state.space)) repeindre(); }).catch(noter('amazigh_voices_reload_failed'));
  });
  document.addEventListener('kalimati-friends-changed', () => { if (state.space === 'talk') repeindre(); });
  // Lot 8 : le réglage parent « Mode étude » change la barre d'espaces sans recharger.
  window.addEventListener('kalimati-study-mode', () => { renderSpaces(); if (!spaceVisibleInStudy(state.space)) return openSpace('home'); if (['home', 'talk', 'routines', 'emotions'].includes(state.space)) renderView(); });
}

// v10.69 : les visuels (photos et pictogrammes) ne retiennent plus le premier écran. L'Accueil
// n'en utilise aucun ; en mode Parler, une carte sans visuel montre son émoji, puis la vue est
// reposée quand les visuels sont là. Avant, on attendait jusqu'à 2,5 s sur réseau lent.
function warmVisuals() {
  loadVisuals().then(() => {
    if (state.space === 'talk') { repeindre(); renderStrip(); }
  }).catch(noter('visuals_load_failed'));
}

// Lot 8 : le mode étude est lu avant le réseau, pour que les options en ligne restent éteintes.
async function lireChoixReseau() {
  await loadStudyMode().catch(noter('study_mode_load_failed'));
  await loadNetworkMode().catch(noter('network_mode_load_failed'));
  setCloudSpeechAllowed((await db.getSetting(SPEECH_SETTING_KEY)) === true);
  await loadOnlineLookupSetting().catch(noter('online_images_load_failed'));
}

async function loadInitialState() {
  // Lot AL (A01-16) : ces trois-là n'attendent pas la base : en mode secours aussi, l'enfant a les voix enregistrées et le coin calme.
  $('#calm').onclick = () => openCalm(state.lang);
  bindStartupListeners();
  loadDefaultVoices().catch(noter('default_voices_failed'));
  await globalThis.KalimatiThemeBoot.resolve(db);
  initReadingFilter();
  // v10.68 : les réglages du premier écran sont lus dans UNE transaction, en parallèle de l'initialisation du lexique (voir relecture.js).
  const [lexiqueSettings, saved] = await Promise.all([
    initLexiqueSettings({ db, localStorage: globalThis.KalimatiStorage, rawChildren: globalThis.KalimatiStorage.getItem('kalimati-children') }),
    readSavedSettings(),
  ]);
  // Lot AL (A01-16) : la base a répondu après le passage en mode secours. L'écran affiché garde sa langue et sa taille : rien ne change sous les
  // yeux de l'enfant. Tout est relu quand le mode secours se termine (watchReturn dans db-fallback.js).
  if (!isFallbackMode()) applySavedSettings(app, { ...saved, ...lexiqueSettings });
  const arabicReady = arabicScreenReady(state.lang); // Lot AE : textes arabes prêts avant le premier écran

  // v10.68 : tous les chargements indépendants démarrent ensemble. Les dépendances restent
  // respectées : profil avant les cartes, mode étude avant le réseau, et les visuels terminés
  // avant le premier rendu (sinon les pictogrammes seraient remplacés par des émojis).
  loadAmazighVoices(state.lang).catch(noter('amazigh_voices_load_failed'));
  readAmazighPackState(); // v10.7.2 : pour la ligne « voix » de l'Accueil (ne bloque pas l'ouverture)
  const contextReady = loadContext();
  warmVisuals(); // v10.69 : en arrière-plan, ne retarde plus le premier écran
  const aacReady = loadAacPlus();
  const friendsReady = loadFriendsState().catch(noter('friends_load_failed'));
  const morphologyReady = loadMorphologyState().catch(noter('morphology_load_failed'));
  const eyeReady = loadEyeTracking().catch(noter('eye_tracking_load_failed')); // v10.1 : mode regard (désactivé par défaut)
  const levelsReady = loadLevels();
  marquerDepart(); // 11.07 (réponse 48) : avant tout nouvel essai, pour qu'un objectif déjà « Atteint » le reste
  // Lot 14 (L14-01) : lu avant le semis pour savoir si c'est vraiment un premier lancement.
  const onboardingReady = onboarding.load();

  await contextReady;
  // v10.36 : un nouvel enfant ouvert pour la première fois reçoit le prénom écrit dans « Enfants sur ce téléphone ».
  try {
    const child = listChildren().find((c) => c.id === activeChildId());
    if (child && child.id !== MAIN_ID && child.name && !profile.name) await saveProfile({ name: child.name });
  } catch (error) { noter('child_name_restore_failed')(error); }
  setDiagnosticForbiddenNames(listChildren().map((c) => c.name)); // v10.8, Lot AL (A17-01) : les prénoms de tous les enfants du téléphone (ceux du profil ouvert : aba.js)

  await lireChoixReseau();
  await aacReady;
  await Promise.all([friendsReady, morphologyReady, eyeReady, levelsReady, onboardingReady]);
  await arabicReady; const cards = await loadCards();
  // Le délai de 6 s a pu déjà basculer en mode secours : les cartes du téléphone ne remplacent alors pas les cartes de secours.
  if (!isFallbackMode()) state.cards = cards;
  try { app.startIdleVoiceScan(); } catch (error) { noter('voice_idle_scan_failed')(error); } // Lot K bis (KB2) : prépare les voix pendant l'accueil ; une touche de clavier arrête ce travail (voir views.js).
}

// Relecture complète après un pack de cartes, une synchro, une invitation ou la fin du mode secours (sans recharger la page).
// Lot AL (A01-05) : les mêmes réglages qu'à l'ouverture (applySavedSettings), les mots proposés et les grilles importées. Une relecture à la fois.
// entier : l'adulte vient de finir un réglage, l'écran se redessine tout de suite. Sinon on attend que l'enfant ait fini son geste ou sa phrase.
let relecture = Promise.resolve();
function refreshAfterDataUpdate({ entier = false } = {}) {
  relecture = relecture.then(() => relireTout(entier)).catch(noter('data_refresh_failed'));
  return relecture;
}
async function relireTout(entier) {
  if (isFallbackMode()) return;
  try {
    const saved = await readSavedSettings();
    await loadContext();
    await loadFriendsState().catch(noter('friends_reload_failed'));
    await loadMorphologyState().catch(noter('morphology_reload_failed'));
    await loadVisuals().catch(noter('visuals_reload_failed'));
    await loadLevels();
    await loadAacPlus();
    await lireChoixReseau();
    applySavedSettings(app, saved);
    loadAmazighVoices(state.lang).catch(noter('amazigh_voices_load_failed'));
    if (isAmazighLang(state.lang)) autoInstallAmazighVoicePack(state.lang);
    const avant = new Set(state.cards.map((c) => c.id));
    state.cards = await loadCards();
    await obfUi.registerSavedGrids(state.cards); // A18-15 : le dossier d'une grille reçue apparaît tout de suite
    // Un mot de la phrase ne disparaît que si sa carte vient d'être supprimée : un mot pris dans un lieu ou une scène n'est pas dans state.cards.
    const ids = new Set(state.cards.map((c) => c.id));
    const garde = state.strip.filter((item) => ids.has(item.card.id) || !avant.has(item.card.id));
    if (garde.length !== state.strip.length) state.strip = garde;
  } catch (error) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, `data_update_failed:${error?.name || 'error'}`, { module: 'app.js:relireTout', sev: 'error' });
  }
  if (!entier) for (let essai = 0; !screenAtRest(state) && essai < 60; essai += 1) await sleep(1000);
  renderAll({ doux: !entier });
}

// Point d'entrée par l'adresse : ?admin=1 montre la clé maître, ?invite=/?team= ouvre l'assistant.
async function handleUrlEntry() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('admin') === '1') {
    // v9.8 : ?admin=1 n'ouvre plus le mode parent. Il montre seulement la demande de clé maître (ou sa création).
    window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
    state.space = 'progress';
    renderSpaces();
    nav.openScreen(() => import('./modules/admin-beta.js').then((m) => m.superAdminScreen(nav)));
  } else if (!isFallbackMode()) {
    // L1-07 : en mode secours, la base ne répond pas : on n'ouvre pas l'assistant d'invitation
    // (il lirait la base) et l'écran de secours reste affiché.
    await checkInviteEntry({ onConfigured: () => refreshAfterDataUpdate({ entier: true }) });
  }
}

// v10.7.1 : en amazigh, le pack de voix d'essai arrive tout seul après l'ouverture (fichiers du site seulement).
function enableAmazighPackSoon() {
  const soon = () => { if (isAmazighLang(state.lang)) autoInstallAmazighVoicePack(state.lang); };
  setTimeout(soon, 1500);
  window.addEventListener('online', soon);
  // v10.7.2 : un téléchargement coupé (appli mise en arrière-plan) reprend au retour dans l'appli.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') soon(); });
}

async function init() {
  captureMagicKeyFromUrl(); // v10.5 : la clé du lien #key= quitte l'adresse avant toute autre chose
  // v10.8 : journal d'erreurs local (dans le téléphone, anonyme : ni prénom, ni voix, ni photo, ni phrase, ni clé).
  initGlobalErrorLogger({
    getContext: () => ({ v: APP_VERSION, lang: state.lang || 'fr', space: state.space || 'home', online: typeof navigator !== 'undefined' ? Boolean(navigator.onLine) : true }),
  });
  // Lot AL (A17-43) : preventDefault dit à boot-guard.js que le message est au journal ; un retard noté avant l'arrivée d'app.js est relu ici.
  window.addEventListener('kalimati-diagnostic', (e) => { if (e?.detail?.type) { e.preventDefault(); logDiagnostic(e.detail.type, e.detail.detail, e.detail); } });
  const retard = globalThis.KalimatiStorage.getItem('kalimati-boot-retard');
  if (retard) { logDiagnostic(LOG_TYPES.JS_RUNTIME, `boot_slow_${retard}`, { module: 'boot-guard.js', sev: 'warn' }); globalThis.KalimatiStorage.removeItem('kalimati-boot-retard'); }
  watchScreen();
  nav.attach($('#view'));
  try {
    await withinStartupBudget(loadInitialState(), DB_STARTUP_TIMEOUT_MS);
  } catch (err) {
    enableFallbackMode(err);
    state.cards = getFallbackCards();
  }
  // L1-07 : le mode secours n'interrompt jamais l'interface : l'enfant garde ses cartes et sa voix.
  // R2 (Lot 5) : en mode secours, la base ne répond pas : on n'appelle pas la reprise de séance.
  // Sinon elle part sans await : elle ne retarde plus l'écran de l'enfant (~2 s sur iPhone).
  if (!isFallbackMode()) initMeasureSession().catch(noter('measure_session_init_failed'));
  initMeasureSessionTimer();
  setupLock(); setupParentBar(); setupParentPanel(); setupStrip(); setupToilet();
  await startReadyServices(app); // Lot L (L8) : journal + raccourcis, sans attendre la base en secours
  obfUi.setupObfBar(); // Lot 13 : boutons Exporter / Importer du panneau parent
  shareUi.setupShareBar(); // Lot 14 : fiche de réglage et lien de partage du panneau parent
  qrUi.setupQrBar(); // Lot 15 : transfert de grille par QR (envoi et réception)
  setupPause(); // Lot 10 (L10-04) : bouton « ⏸ Pause » du panneau parent
  setupShellPills(); // Lot I (v10.79) : pilules « Sauvegarde » et « Hors-ligne » de la coque
  // Lot C (v10.73) : après TOUS les branchements de la barre, on range les mêmes nœuds
  // dans six sections repliables. Les identifiants et les écouteurs restent intacts.
  setupParentHub(); setupSwitchScan(app); // Lot N2 : défilement pour contacteurs, coupé par défaut, réglé dans « Grille »
  // Safari (iPhone) ne compte comme « geste » que la fin du toucher ou le clic, pas le début.
  ['touchend', 'click'].forEach((type) => { document.addEventListener(type, unlockAudio); document.addEventListener(type, unlockSounds); });
  // Une photo changée dans un exercice se met aussi à jour sur les cartes de l'espace Parler.
  // v10.4 : après un pack de cartes ou une synchro, on relit les données sans recharger la page
  // (la phrase en cours et le son ne sont pas coupés).
  document.addEventListener('kalimati-data-updated', () => { void refreshAfterDataUpdate(); }); window.addEventListener('kalimati-open-abc', async () => { if (state.parent !== true) return; try { const { abcScreen } = await import('./modules/ex-abc.js'); if (state.parent === true) nav.openScreen(() => abcScreen(nav)); } catch (error) { noter('lot_x_abc_ouverture')(error); } }); window.addEventListener('kalimati-period-changed', () => { if (state.space === 'home') repeindre(); }); // Lot X : lien ABC depuis le carnet, et carte « Pour cette période »
  document.addEventListener('visual-changed', () => { if (['talk', 'home'].includes(state.space)) repeindre(); renderStrip(); });
  renderAll();
  // Lot 13 (C1) : les grilles importées reviennent au démarrage, sans retenir le premier écran.
  // En mode secours la base ne répond pas : la reprise se fera au prochain démarrage où elle répond.
  // La lecture démarre après le rendu ; si elle ajoute des dossiers, seule la vue Parler est reposée.
  if (!isFallbackMode()) {
    obfUi.registerSavedGrids(state.cards).then((added) => {
      if (added && state.space === 'talk') { repeindre(); renderStrip(); }
    }).catch(noter('saved_grids_failed'));
  }
  void purgeExpiredUtteranceLogs();
  // v10.7.3 : l'arrivée des voix amazighes part dès que l'écran est affiché (avant, elle attendait la fin
  // du démarrage, qui pouvait rester bloquée sur iPhone : « elles arrivent dans un instant » sans fin).
  setTimeout(() => { if (isAmazighLang(state.lang)) autoInstallAmazighVoicePack(state.lang); }, 800);
  // Détection automatique de ?invite=KALI-XXX, ?team=KALI-XXX ou ?admin=1
  await handleUrlEntry().catch(noter('url_entry_failed')); // Lot AL (A05-06) : une invitation illisible n'arrête jamais l'ouverture
  // Lot 14 (L14-05) : un lien #grille=… propose une NOUVELLE grille, sans rien effacer.
  await shareUi.handleShareLink();
  if (globalThis.KalimatiStorage.getItem('kalimati-demander-genre')) import('./modules/genre-enfant.js').then((m) => m.questionAuRetour(state.lang)).catch(noter('genre_apres_retour')); // Lot 1 (1.f)
  window.addEventListener('hashchange', () => { void shareUi.handleShareLink(); }); // Lot AL (A18-36) : lien collé quand Kalimati est déjà ouvert
  setupReminder();
  // v10.1 : lien #key=KALI-SYNC-… (clé gardée dans le téléphone) + synchro auto si le parent l'a activée. Ne bloque jamais l'ouverture.
  if (!globalThis.KalimatiStorage.isTrial()) initCloudSyncFromUrlAndAuto().catch(noter('cloud_sync_start_failed')); // Lot AL (A04-24)
  enableAmazighPackSoon();
  // L1-08 : la nouvelle version s'applique seulement quand l'application passe en arrière-plan.
  startAppUpdateWatch();
}

init().then(() => { startInstallCount(); document.documentElement.dataset.kalimatiStarted = '1'; document.getElementById('boot-help')?.remove(); }).catch((error) => {
  document.documentElement.dataset.kalimatiStarted = '1'; // le message d'erreur ci-dessous remplace le filet de démarrage
  document.documentElement.classList.remove('theme-pending');
  document.getElementById('boot-help')?.remove();
  logDiagnostic(LOG_TYPES.JS_RUNTIME, `app_init_failed:${error?.name || 'error'}`, { module: 'app.js:init', sev: 'error' });
  // Lot F (v10.76) : l'écran fatal reste DANS la coque (fond, carte, bouton), jamais une page nue.
  // Les commandes mortes sont masquées par la classe is-fatal ; aucune donnée n'est effacée.
  document.body.classList.add('is-fatal');
  // v10.5.3 : un bouton pour réessayer, au lieu d'un écran sans issue.
  const retry = btn('🔄 Réessayer', () => window.location.reload(), 'primary');
  retry.id = 'fatal-retry';
  const panel = h('div', { class: 'fatal-screen', role: 'alert' },
    h('span', { class: 'fatal-emoji', 'aria-hidden': 'true' }, '🌿'),
    h('h2', {}, 'Kalimati n’a pas pu s’ouvrir'),
    h('p', {}, 'Ce n’est pas grave : vos cartes et vos photos restent dans le téléphone.'),
    h('p', { class: 'note' }, 'Touchez « Réessayer ». Si cela revient, fermez complètement l’application puis rouvrez-la.'),
    retry);
  const view = document.getElementById('view');
  if (view) view.replaceChildren(panel); else document.body.append(panel);
});
