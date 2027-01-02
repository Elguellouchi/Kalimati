// Fenêtre du parent pour créer ou modifier une carte : photo, pictogramme ARASAAC, vidéo, mots, rôle, place, voix.
import { GRAMMAR, cardAudio, foldLegacyAudio } from './data.js';
import { allCategories } from './modules/lexique-rules.js';
import { preparePhoto, prepareVideo, canRecord } from './media.js';
import { searchPictograms, downloadPictogram, ARASAAC_CREDIT } from './modules/arasaac.js';
import { escapeHtml, h, htmlFragment, mettreEnVue } from './modules/util.js';
import { playBlob, sayDefault, stopSpeaking } from './speech.js';
import { creerMicro, sonGarde } from './modules/capteurs.js';
import { TROP_VITE_MS, deuxTouchers } from './modules/deux-touchers.js';
import { normWord } from './modules/word-key.js';
import { LOG_TYPES, logDiagnostic } from './modules/error-log.js';
import { isAmazighLang, langInfo } from './modules/languages.js';
import { moveNeedsConfirmation } from './modules/grid-layout.js';
import { conseilPhoto } from './modules/conseil-photo.js';
import { parentAmazighVoice, packAmazighVoice, saveParentAmazighVoice, removeParentAmazighVoice } from './modules/voice-packs.js';

// v10.7 : en amazigh, une ligne « Votre voix » enregistre le mot dans la variété choisie.
// Cette voix est gardée à part (jamais sur la carte : ni sauvegarde, ni synchro). Champ temporaire : draft.amzVoice.
// v10.21 (Lot 1) : les autres voix vont dans draft.audios[code], une par langue (fin des champs figés audioFr/audioDr).
let amzLang = null;
const draftVoice = (draft, lang) => (isAmazighLang(lang) ? draft.amzVoice || null : cardAudio(draft, lang));
function setDraftVoice(draft, lang, blob) {
  if (isAmazighLang(lang)) { draft.amzVoice = blob; return; }
  const audios = { ...(draft.audios || {}) };
  if (blob) audios[lang] = blob; else delete audios[lang];
  draft.audios = audios;
}
// 11.07 (réponse 54) : langues proposées à l'enregistrement. Français et darija toujours, la variété amazighe active, et l'arabe, l'anglais ou
// l'espagnol quand l'enfant parle cette langue (ou l'autre langue de ses deux langues). Une voix déjà enregistrée garde toujours sa ligne :
// le parent peut la réécouter et l'effacer, même s'il a changé de langue depuis.
const VOIX_EN_PLUS = ['ar', 'en', 'es'];
export const languesDeVoix = ({ lang = 'fr', autre = null, amazigh = null, card = null } = {}) => [
  'fr', 'dr', ...(amazigh ? [amazigh] : []),
  ...VOIX_EN_PLUS.filter((code) => code === lang || code === autre || Boolean(cardAudio(card, code))),
];
let langues = languesDeVoix();
const voiceLangs = () => langues;
import { suggestDarija } from './modules/darija-lexicon.js';

const dialog = document.getElementById('editor');
const MAX_LIGNE = 200;

// Lot AL (A08-64) : toute panne attrapée va au journal, sans mot, ni photo, ni voix.
const noter = (code, error, sev = 'warn') => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'editor.js', sev });
// Lot AL (A06-40) : nos messages sont des phrases françaises ; ceux du navigateur sont techniques et en anglais.
const phraseLisible = (error, secours) => (error?.name === 'Error' && /\S \S/.test(error.message || '') ? error.message : secours);
// Lot AL (A08-41) : un seul dessin, même s'il compte beaucoup de signes (famille de quatre, teintes de peau).
function premierDessin(text) {
  if (typeof Intl === 'undefined' || typeof Intl.Segmenter !== 'function') return text;
  const [premier] = new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(text);
  return premier ? premier.segment : text;
}

function template(draft, cols) {
  const options = allCategories.map((c) => `<option value="${c.id}" ${c.id === draft.cat ? 'selected' : ''}>${escapeHtml(c.fr)}</option>`).join('');
  const grams = Object.entries(GRAMMAR).map(([id, g]) => `<option value="${id}" ${id === draft.gram ? 'selected' : ''}>${escapeHtml(g.label)}</option>`).join('');
  const recordHint = canRecord() ? '' : '<p class="hint">Ce navigateur ne permet pas d\'enregistrer la voix.</p>';
  return `
    <form method="dialog" class="editor">
      <h2>${draft.isNew ? 'Nouvelle carte' : 'Modifier la carte'}</h2>
      <!-- Lot C (v10.73) : zones lisibles + aperçu vivant de la carte, sans changer aucun champ. -->
      <fieldset class="ed-zone ed-zone-image">
        <legend>Aperçu et image</legend>
        <div class="ed-preview" id="ed-preview" aria-hidden="true">
          <div class="ed-photo" id="ed-photo"></div>
          <div class="ed-preview-text">
            <span class="ed-preview-word" id="ed-preview-word"></span>
            <span class="ed-preview-sub" id="ed-preview-sub" hidden></span>
          </div>
        </div>
        <div class="ed-row">
          <label class="btn primary">📷 Prendre une photo<input type="file" accept="image/*" capture="environment" id="ed-camera" hidden></label>
          <label class="btn">🤳 Visage<input type="file" accept="image/*" capture="user" id="ed-selfie" hidden></label>
          <label class="btn">🖼️ Galerie<input type="file" accept="image/*" id="ed-gallery" hidden></label>
          <button type="button" class="btn" id="ed-arasaac-open">🔍 Pictogramme (ARASAAC)</button>
          <button type="button" class="btn ghost" id="ed-nophoto" aria-label="Retirer l'image de la carte">Retirer l'image</button>
        </div>
        <div class="ed-arasaac" id="ed-arasaac" hidden>
          <div class="ed-row"><input id="ed-arasaac-q" aria-label="Mot à chercher dans ARASAAC" placeholder="Mot à chercher"><button type="button" class="btn primary" id="ed-arasaac-go">Chercher</button></div>
          <p class="hint-muted">Seul le mot est envoyé à ARASAAC. ${ARASAAC_CREDIT}</p>
          <div class="ed-picto-grid" id="ed-arasaac-results"></div>
        </div>
      </fieldset>
      <fieldset class="ed-zone">
        <legend>Mots et lecture</legend>
        <label>Mot en français<input id="ed-fr" required maxlength="40" value="${escapeHtml(draft.fr)}"></label>
        <label>Petit texte sous le mot (ex. « Ma sœur »)<input id="ed-sub" maxlength="30" value="${escapeHtml(draft.sub)}"></label>
        <label>Mot en darija (lettres latines)<input id="ed-dr" maxlength="40" value="${escapeHtml(draft.dr)}"></label>
        <label>Mot en darija (lettres arabes, pour la voix arabe)<input id="ed-ar" dir="rtl" maxlength="40" value="${escapeHtml(draft.ar)}"></label>
        <p class="hint-muted" id="ed-lexicon"></p>
        <label>Emoji (si pas d'image)<input id="ed-emoji" maxlength="24" value="${escapeHtml(draft.emoji)}"></label>
      </fieldset>
      <fieldset class="ed-zone">
        <legend>Place et couleur</legend>
        <div class="ed-row">
          <label>Catégorie<select id="ed-cat">${options}</select></label>
          <label>Couleur (rôle dans la phrase)<select id="ed-gram">${grams}</select></label>
        </div>
        <div class="ed-row">
          <label>Ligne<input id="ed-row" type="number" min="1" max="${MAX_LIGNE}" value="${draft.gridRow || ''}"></label>
          <label>Colonne<input id="ed-col" type="number" min="1" max="${cols}" value="${draft.gridCol || ''}"></label>
          <label class="check"><input type="checkbox" id="ed-hidden" ${draft.hidden ? 'checked' : ''}> Masquer (la place reste vide)</label>
        </div>
      </fieldset>
      <fieldset class="ed-zone">
        <legend>Vidéo courte (3 à 5 s, pour un verbe ou un geste)</legend>
        <div class="ed-row">
          <label class="btn">🎬 Filmer<input type="file" accept="video/*" capture="environment" id="ed-video-cam" hidden></label>
          <label class="btn">📁 Importer<input type="file" accept="video/mp4,video/webm,video/*" id="ed-video-file" hidden></label>
          <button type="button" class="btn ghost" id="ed-novideo" aria-label="Retirer la vidéo de la carte">Retirer</button>
          <span id="ed-video-state"></span>
        </div>
      </fieldset>
      <fieldset class="ed-zone"><legend>Votre voix</legend>${recordHint}
        ${voiceLangs().map((code) => `<div class="ed-voice" data-lang="${code}"></div>`).join('')}
        ${amzLang ? `<p class="hint-muted">Voix ${escapeHtml(langInfo(amzLang).name)} : gardée dans ce téléphone seulement (pas dans la sauvegarde). Sans elle, la carte reste muette en amazigh.</p>` : ''}
      </fieldset>
      <p class="hint" id="ed-error" role="alert"></p>
      <div class="ed-row end">
        ${draft.isNew ? '' : '<button type="button" class="btn danger" id="ed-delete">Supprimer</button>'}
        <button type="button" class="btn ghost" id="ed-cancel" aria-label="Annuler les modifications">Annuler</button>
        <button type="button" class="btn primary" id="ed-save" aria-label="Enregistrer la carte">Enregistrer</button>
      </div>
    </form>`;
}

const $ = (selector) => dialog.querySelector(selector);
const showError = (text) => { $('#ed-error').textContent = text; };

function renderPhoto(draft) {
  const box = $('#ed-photo');
  if (draft.photo) {
    const url = URL.createObjectURL(draft.photo);
    const img = h('img', { alt: '', src: url });
    img.onload = () => URL.revokeObjectURL(url);
    // Lot AL (A08-40) : une photo abîmée se dit, et l'émoji prend sa place, comme dans la grille.
    img.onerror = () => {
      URL.revokeObjectURL(url);
      noter('editor_photo_unreadable');
      if (!img.isConnected) return;
      box.replaceChildren(h('span', { class: 'emoji' }, draft.emoji || '🖼️'));
      showError('Cette photo ne peut pas être lue. Essayez-en une autre.');
    };
    box.replaceChildren(img);
  } else {
    box.replaceChildren(h('span', { class: 'emoji' }, draft.emoji || '🖼️'));
  }
  $('#ed-video-state').textContent = draft.video ? '✅ vidéo enregistrée' : '';
}

// Lot C (v10.73) : aperçu vivant. Il lit les champs déjà présents, ne les remplace pas.
// aria-hidden côté HTML : les champs restent la seule source lue par les lecteurs d'écran.
function renderPreview() {
  const root = $('#ed-preview');
  const word = $('#ed-preview-word');
  if (!root || !word) return;
  const fr = $('#ed-fr')?.value.trim() || '';
  const sub = $('#ed-sub')?.value.trim() || '';
  const gram = GRAMMAR[$('#ed-gram')?.value] || GRAMMAR.noun;
  word.textContent = fr || 'Nouveau mot';
  const subEl = $('#ed-preview-sub');
  subEl.textContent = sub;
  subEl.hidden = !sub;
  root.style.setProperty('--gram', gram.color || '#8A8175');
}

// 01/01/2027 (n° 703) : bain, douche, toilettes, habillage : un conseil en gris, sous l'image et au-dessus de « Prendre une photo ». Il suit le mot,
// dans toutes ses écritures, pendant qu'on l'écrit. L'émoji ne compte pas : dans le lexique, 🛁 est celui de « Faim » et de « Bisou ». Rien n'est bloqué.
function poserConseil() {
  const { ligne, suivre } = conseilPhoto();
  const relire = () => suivre(...['#ed-fr', '#ed-sub', '#ed-dr', '#ed-ar'].map((id) => $(id).value));
  $('#ed-preview').after(ligne);
  relire();
  return relire;
}

function renderVoice(draft, lang, state) {
  const box = dialog.querySelector(`.ed-voice[data-lang="${lang}"]`);
  if (!box) return;
  const amz = isAmazighLang(lang);
  const name = langInfo(lang).name;
  const voice = draftVoice(draft, lang);
  const has = Boolean(voice);
  const recording = state.recordingLang === lang;
  // Sans enregistrement, la carte parle avec la voix par défaut ; le parent choisit de la remplacer par sa voix.
  // v10.7 : en amazigh, la voix par défaut est celle du pack vocal installé ; sans pack, la carte reste muette.
  const packVoice = amz ? Boolean(packAmazighVoice(lang, draft.id)) : true;
  const status = has ? 'ma voix ✅' : (amz ? (packVoice ? 'voix du pack' : 'pas encore de voix') : 'voix par défaut');
  box.replaceChildren(
    h('span', { class: 'voice-name' }, `${name} : ${status}`),
    h('button', { type: 'button', class: 'btn ghost', dataset: { act: 'default' }, disabled: !packVoice }, amz ? '▶ Voix du pack' : '▶ Voix par défaut'),
    h('button', { type: 'button', class: `btn ${recording ? 'recording' : ''}`.trim(), dataset: { act: 'rec' }, disabled: !canRecord() }, recording ? '⏹ Arrêter' : (has ? '🎙️ Réenregistrer' : '🎙️ Remplacer par ma voix')),
    h('button', { type: 'button', class: 'btn ghost', dataset: { act: 'play' }, disabled: !has }, '▶ Ma voix'),
    h('button', { type: 'button', class: 'btn ghost', dataset: { act: 'clear' }, disabled: !has, title: 'Revenir à la voix par défaut' }, '✕'),
  );
  box.querySelector('[data-act="default"]').onclick = () => {
    stopSpeaking();
    // Lot AL (A08-35) : la phrase dite d'origine ne vaut que si le mot n'a pas changé dans la case.
    const fr = $('#ed-fr').value.trim() || draft.fr;
    const ar = $('#ed-ar').value.trim();
    sayDefault({ ...draft, fr, ar, sayFr: fr === draft.fr ? draft.sayFr : '', sayAr: ar === (draft.ar || '') ? draft.sayAr : '' }, lang);
  };
  // === [DEBUT MODIF v10.5 : 4.64 · F13 — Confirmation en 2 touchers avant de remplacer ou supprimer une voix enregistrée] ===
  const recBtn = box.querySelector('[data-act="rec"]');
  const gardeRec = deuxTouchers();
  recBtn.onclick = () => {
    if (has && !recording && !gardeRec.confirme({
      montrer: () => { recBtn.textContent = '🎙️ Remplacer la voix actuelle ?'; },
      cacher: () => { recBtn.textContent = '🎙️ Réenregistrer'; },
    })) return;
    void toggleRecording(draft, lang, state);
  };
  // Lot AL (A08-39, A03-40) : le lecteur commun. Une seule voix à la fois, coupée à la fermeture de la fenêtre.
  box.querySelector('[data-act="play"]').onclick = () => { stopSpeaking(); void playBlob(voice); };
  const clearVoiceBtn = box.querySelector('[data-act="clear"]');
  const gardeClear = deuxTouchers();
  clearVoiceBtn.onclick = () => {
    if (!gardeClear.confirme({
      montrer: () => { clearVoiceBtn.textContent = 'Confirmer ✕ ?'; },
      cacher: () => { clearVoiceBtn.textContent = '✕'; },
    })) return;
    setDraftVoice(draft, lang, null);
    state.modifie = true;
    renderVoice(draft, lang, state);
  };
  // === [FIN MODIF v10.5 : 4.64 · F13] ===
}

// Lot AL (A08-04, A08-06) : arrête l'enregistrement en cours, ou la demande de micro en attente. La voix n'est
// remplacée que si le micro a vraiment gardé un son : un enregistrement vide laisse l'ancienne voix.
// Rend la langue qui était en cours d'enregistrement, ou null ; state.vide dit si le son était vide.
async function finirVoix(draft, state) {
  const lang = state.recordingLang;
  state.recordingLang = null;
  state.vide = false;
  const blob = sonGarde(await state.micro.fermer());
  if (!lang) return null;
  if (blob) {
    setDraftVoice(draft, lang, blob);
    state.modifie = true;
  } else {
    state.vide = true;
    showError('Rien n’a été enregistré. Laissez le micro allumé pendant que vous parlez, puis touchez « Arrêter ».');
  }
  return lang;
}

const dessinerVoix = (draft, state) => voiceLangs().forEach((l) => renderVoice(draft, l, state));

async function toggleRecording(draft, lang, state) {
  if (state.attendMicro) return; // le téléphone demande encore l'accès au micro
  if (state.recordingLang === lang && performance.now() - state.debut < TROP_VITE_MS) return; // double toucher nerveux : on continue d'enregistrer
  state.attendMicro = true;
  try {
    stopSpeaking();
    if (await finirVoix(draft, state) === lang) return;
    if (await state.micro.enregistrer()) {
      state.recordingLang = lang;
      state.debut = performance.now();
      if (!state.vide) showError('');
    }
  } catch (error) {
    noter('editor_mic_failed', error);
    showError(error?.name === 'NotAllowedError'
      ? 'Le micro est refusé. Autorisez-le dans les réglages du téléphone.'
      : 'Le micro ne répond pas. Fermez les autres applications qui l’utilisent, puis réessayez.');
  } finally {
    state.attendMicro = false;
    if (!state.ferme) dessinerVoix(draft, state);
  }
}

// Lot AL (A08-33) : photo, vidéo et pictogramme passent tous par ici. « Enregistrer » attend qu'ils soient prêts,
// et seul le dernier choix compte, même si le téléphone finit le premier après lui.
function suivreMedia(state, champ, preparer, { reussi, rate }) {
  state.choix[champ] += 1;
  const moi = state.choix[champ];
  const actuel = () => !state.ferme && moi === state.choix[champ];
  const travail = preparer().then(
    (blob) => { if (actuel()) { state.modifie = true; showError(''); reussi(blob); } return true; },
    (error) => {
      noter(`editor_${champ}_failed`, error);
      if (!actuel()) return true;
      showError(rate(error));
      return false;
    },
  );
  state.travaux.add(travail);
  void travail.finally(() => state.travaux.delete(travail));
}

function onPhotoChosen(input, draft, state, source) {
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  suivreMedia(state, 'photo', () => preparePhoto(file), {
    reussi: (blob) => { draft.photo = blob; state.photoSource = source; renderPhoto(draft); },
    rate: () => 'Cette photo ne peut pas être lue. Essayez-en une autre.',
  });
}

function onVideoChosen(input, draft, state) {
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  suivreMedia(state, 'video', () => prepareVideo(file), {
    reussi: (blob) => { draft.video = blob; renderPhoto(draft); },
    rate: (error) => phraseLisible(error, 'Choisissez une vidéo (mp4 ou webm).'),
  });
}

const ARASAAC_MUET = 'ARASAAC ne répond pas. Réessayez plus tard.';
function setupArasaac(draft, state) {
  $('#ed-arasaac-open').onclick = () => {
    const panel = $('#ed-arasaac');
    panel.hidden = !panel.hidden;
    if (!$('#ed-arasaac-q').value) $('#ed-arasaac-q').value = $('#ed-fr').value;
  };
  $('#ed-arasaac-go').onclick = async () => {
    const results = $('#ed-arasaac-results');
    results.textContent = 'Recherche…';
    try {
      const pictos = await searchPictograms($('#ed-arasaac-q').value);
      results.replaceChildren();
      if (!pictos.length) results.textContent = 'Aucun pictogramme trouvé.';
      pictos.forEach((p) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'ed-picto';
        button.append(h('img', { alt: '', src: p.url, loading: 'lazy' }));
        button.onclick = () => suivreMedia(state, 'photo', () => downloadPictogram(p.id), {
          reussi: (blob) => { draft.photo = blob; state.photoSource = 'arasaac'; renderPhoto(draft); $('#ed-arasaac').hidden = true; },
          rate: (error) => phraseLisible(error, ARASAAC_MUET),
        });
        results.append(button);
      });
    } catch (error) {
      noter('editor_arasaac_failed', error);
      results.textContent = phraseLisible(error, ARASAAC_MUET);
    }
  };
}

// Darija proposée par le lexique ouvert, seulement dans les cases vides : le parent vérifie et corrige.
// Lot AL (A08-34) : la recherche est gardée dans state.lexique. « Enregistrer » l'attend : avant, une carte écrite
// puis enregistrée tout de suite partait sans mot arabe. state.proposeA = heure où une case vient d'être remplie.
// Lot AL (A08-35) : après un changement de mot, une case qui porte encore l'ancien mot arabe compte comme vide.
function setupLexicon(card, state) {
  const aRemplir = (champ, nouveau) => {
    const valeur = $(`#ed-${champ}`).value.trim();
    return Boolean(nouveau) && (!valeur || (card && !memeMot(card) && valeur === (card[champ] || '').trim() && valeur !== nouveau));
  };
  const chercher = async () => {
    const mot = $('#ed-fr').value;
    const found = await suggestDarija(mot);
    if (!found || state.ferme || $('#ed-fr').value !== mot) return;
    const filled = [];
    if (aRemplir('dr', found.lat)) { $('#ed-dr').value = found.lat; filled.push('lettres latines'); }
    if (aRemplir('ar', found.ar)) { $('#ed-ar').value = found.ar; filled.push('lettres arabes'); }
    if (!filled.length) return;
    state.proposeA = performance.now();
    $('#ed-lexicon').textContent = `Darija proposée (${filled.join(' et ')}) par un lexique ouvert : vérifiez et corrigez si besoin.`;
  };
  // Sur iPhone, toucher un bouton ne quitte pas la case : « change » n'arrive pas. « Enregistrer » relance donc la recherche.
  let cherche = $('#ed-fr').value;
  state.chercherDarija = () => {
    if ($('#ed-fr').value === cherche) return;
    cherche = $('#ed-fr').value;
    state.lexique = chercher().catch((error) => noter('editor_lexicon_failed', error));
  };
  $('#ed-fr').addEventListener('change', state.chercherDarija);
}
const memeMot = (card) => normWord($('#ed-fr').value) === normWord(card.fr);

// Lot C (v10.73) : après une suppression confirmée, une petite barre permet d'annuler.
// Elle ne contient pas de rouge et disparaît d'elle-même. La carte restaurée est celle du dernier
// enregistrement : aucune modification non enregistrée n'est inventée.
// Lot AL (A08-30, A08-28) : onForget(id) efface ce qui restait de la carte (voix amazighes du parent, photo) seulement
// quand la barre a disparu sans « Annuler ». Avant, les voix étaient effacées tout de suite et « Annuler » ne les rendait pas.
const DELAI_ANNULER_MS = 9000;
let oublierPrecedente = null;
function showDeleteUndo(card, onRestore, onForget) {
  oublierPrecedente?.(); // une seule barre à la fois : la carte d'avant est oubliée maintenant
  let timer = 0;
  const closeUndo = () => { clearTimeout(timer); toast.remove(); oublierPrecedente = null; };
  const oublier = () => {
    closeUndo();
    Promise.resolve(onForget?.(card.id)).catch((error) => noter('card_forget_failed', error));
  };
  const texte = h('span', { class: 'ed-undo-text' }, `Carte « ${card.fr || 'sans nom'} » supprimée.`);
  const rendre = async () => {
    clearTimeout(timer);
    bouton.disabled = true;
    try {
      await onRestore(card);
      closeUndo();
    } catch (error) {
      noter('card_restore_failed', error, 'error');
      texte.textContent = 'La carte n’a pas pu être remise. Touchez encore « Annuler ».';
      bouton.disabled = false;
      timer = setTimeout(oublier, 3 * DELAI_ANNULER_MS);
    }
  };
  const bouton = h('button', { type: 'button', class: 'btn ghost', onclick: () => { void rendre(); } }, 'Annuler');
  const toast = h('div', { class: 'ed-undo', id: 'ed-undo', role: 'status' }, texte, bouton,
    h('button', { type: 'button', class: 'ed-undo-close', 'aria-label': 'Fermer ce message', onclick: oublier }, '✕'));
  timer = setTimeout(oublier, DELAI_ANNULER_MS);
  oublierPrecedente = oublier;
  document.body.append(toast);
}

// La case Ligne / Colonne du formulaire. Rend { place, erreur } : place vaut null si le parent n'a rien changé.
// Lot AL (A08-01) : une place non modifiée n'est plus renvoyée comme un déplacement. Changer seulement la catégorie
// chassait la carte qui était à la même ligne et colonne dans l'autre dossier.
// Lot AL (A08-36) : une ligne ou une colonne impossible est refusée avec un message, au lieu d'être ignorée.
export function placeDemandee(rowText, colText, draft, cols) {
  const row = Number(rowText);
  const col = Number(colText);
  if ((!rowText && !colText) || (row === Number(draft.gridRow) && col === Number(draft.gridCol))) return { place: null, erreur: '' };
  const juste = (value, max) => Number.isInteger(value) && value >= 1 && value <= max;
  if (juste(row, MAX_LIGNE) && juste(col, cols)) return { place: { row, col }, erreur: '' };
  return { place: null, erreur: `Choisissez une ligne de 1 à ${MAX_LIGNE} et une colonne de 1 à ${cols}.` };
}

// Lot AL (A08-02, A08-35) : tout ce que le parent doit savoir avant d'enregistrer, en une seule question.
function questionsAvant(draft, card, { place, autre, cols, amzBefore }) {
  const questions = [];
  if (place && moveNeedsConfirmation(draft, place.row, place.col, cols, Boolean(autre))) {
    questions.push(autre
      ? `Cette case est prise par « ${autre.fr || 'sans nom'} ». Les deux cartes échangent leur place. Continuer ?`
      : 'Déplacer change le geste appris par l’enfant. Continuer ?');
  }
  if (card && !memeMot(card)) {
    const voix = voiceLangs().some((code) => {
      const avant = isAmazighLang(code) ? amzBefore : draftVoice(card, code);
      return avant && avant === draftVoice(draft, code);
    });
    if (voix) questions.push('Votre voix dit encore l’ancien mot. La garder ?');
    if (card.ar && $('#ed-ar').value.trim() === card.ar.trim()) questions.push('Le mot arabe est encore l’ancien. Le garder ?');
  }
  return questions;
}

export function openEditor(card, { defaultCat, onSave, onDelete, onRestore, onForget = null, occupiedBy = null, amazighLang = null, lang = 'fr', autreLang = null, cols = 4 }) {
  if (dialog.open) return; // Lot AL (A08-42) : un double toucher sur la carte n'ouvre qu'une fenêtre
  amzLang = isAmazighLang(amazighLang) ? amazighLang : null;
  langues = languesDeVoix({ lang, autre: autreLang, amazigh: amzLang, card });
  const newId = `u-${Date.now()}`;
  // Lot 2 (L2-09) : wordId = identifiant stable de la carte, indépendant des langues. Il ne change jamais.
  const blank = { id: newId, wordId: newId, cat: defaultCat, fr: '', sub: '', dr: '', ar: '', emoji: '', gram: 'noun', visualKey: null, sayFr: '', sayAr: '', photo: null, video: null, audios: {}, order: Date.now(), gridRow: null, gridCol: null, hidden: false };
  const draft = card ? { sub: '', ...foldLegacyAudio(card), isNew: false } : { ...blank, isNew: true };
  const amzBefore = amzLang ? parentAmazighVoice(amzLang, draft.id) : null;
  draft.amzVoice = amzBefore;
  // Lot AL : ferme = fenêtre fermée ; modifie = du travail serait perdu ; travaux = photo ou vidéo en préparation ;
  // choix = numéro du dernier choix ; lexique = recherche du mot darija en cours ; ecrit = la carte est en train d'être écrite.
  const state = { micro: creerMicro(), recordingLang: null, attendMicro: false, vide: false, ferme: false, modifie: false, occupe: false, travaux: new Set(), choix: { photo: 0, video: 0 }, lexique: Promise.resolve(), proposeA: 0, photoSource: null, amzEcrite: false, ecrit: false };
  dialog.replaceChildren(htmlFragment(template(draft, cols)));
  renderPhoto(draft);
  renderPreview();
  const relireConseil = poserConseil();
  dessinerVoix(draft, state);
  setupArasaac(draft, state);
  setupLexicon(card, state);

  // === [DEBUT MODIF v10.5 : 4.40 · A10 — Restauration du focus clavier à la fermeture de la modale] ===
  const triggerEl = document.activeElement;
  // Lot AL (A08-42) : après « Enregistrer », la grille est redessinée et la carte touchée n'est plus dans la page.
  const rendreFocus = () => {
    const el = triggerEl?.isConnected && triggerEl !== document.body ? triggerEl
      : document.querySelector(`.talk .grid .card[data-card-id="${CSS.escape(draft.id)}"]`);
    try { el?.focus?.(); } catch (error) { noter('editor_focus_failed', error); }
  };
  // Lot AL (A08-04, A08-05) : quelle que soit la façon de fermer, le micro et la voix s'arrêtent. Une seule fois.
  const nettoyer = () => {
    if (state.ferme) return;
    state.ferme = true;
    state.micro.fermer().catch((error) => noter('editor_mic_close_failed', error));
    stopSpeaking();
  };
  const close = () => {
    nettoyer();
    if (dialog.open) dialog.close();
    rendreFocus();
  };
  // Fermer sans enregistrer. Si la voix amazighe venait d'être écrite mais pas la carte, l'ancienne est remise.
  const abandonner = async () => {
    close();
    if (!state.amzEcrite || state.ecrit) return;
    try {
      if (amzBefore) await saveParentAmazighVoice(amzLang, draft.id, amzBefore);
      else await removeParentAmazighVoice(amzLang, draft.id);
    } catch (error) { noter('editor_amazigh_undo_failed', error); }
  };
  // === [FIN MODIF v10.5 : 4.40 · A10] ===
  // Lot AL (A08-05) : touche Échap, ou bouton retour d'Android. Si une voix est en cours ou si du travail serait perdu,
  // le premier appui arrête le micro, garde la voix dans la fiche et prévient ; le deuxième ferme comme « Annuler ».
  let prevenu = false;
  dialog.oncancel = (event) => {
    if (event.target !== dialog) return; // le choix d'un fichier annulé envoie aussi « cancel »
    event.preventDefault();
    if (prevenu || !(state.recordingLang || state.attendMicro || state.modifie)) { void abandonner(); return; }
    prevenu = true;
    setTimeout(() => { prevenu = false; }, 6000);
    void finirVoix(draft, state).then(() => {
      if (state.ferme) return;
      dessinerVoix(draft, state);
      if (!state.vide) showError('Rien n’est encore enregistré. Touchez « Enregistrer », ou appuyez encore sur retour pour fermer sans garder.');
    });
  };
  // Certains navigateurs ferment d'eux-mêmes au deuxième appui, sans repasser par « cancel ».
  dialog.onclose = () => { if (!state.ferme) void abandonner(); };
  dialog.oninput = () => { state.modifie = true; relireConseil(); };
  for (const [id, source] of [['#ed-camera', 'camera'], ['#ed-selfie', 'camera'], ['#ed-gallery', 'gallery']]) $(id).onchange = (e) => onPhotoChosen(e.target, draft, state, source);
  ['#ed-video-cam', '#ed-video-file'].forEach((id) => { $(id).onchange = (e) => onVideoChosen(e.target, draft, state); });
  const retirer = (champ) => { state.choix[champ] += 1; state.modifie = true; draft[champ] = null; renderPhoto(draft); };
  $('#ed-nophoto').onclick = () => retirer('photo');
  $('#ed-novideo').onclick = () => retirer('video');
  $('#ed-emoji').oninput = (e) => { draft.emoji = premierDessin(e.target.value.trim()); if (!draft.photo) renderPhoto(draft); };
  ['#ed-fr', '#ed-sub'].forEach((id) => $(id).addEventListener('input', renderPreview));
  $('#ed-gram').addEventListener('change', renderPreview);
  $('#ed-cancel').onclick = () => { void abandonner(); };
  const deleteButton = $('#ed-delete');
  if (deleteButton) {
    const gardeSuppr = deuxTouchers();
    deleteButton.setAttribute('aria-label', 'Supprimer cette carte');
    deleteButton.onclick = async () => {
      if (state.occupe || !gardeSuppr.confirme({
        montrer: () => { deleteButton.textContent = 'Confirmer la suppression ?'; deleteButton.classList.add('danger'); },
        cacher: () => { deleteButton.textContent = 'Supprimer'; deleteButton.classList.remove('danger'); },
      })) return;
      // Lot AL (A08-03) : la carte n'est dite « supprimée » que si elle l'est vraiment.
      state.occupe = true;
      try { await onDelete(draft.id); } catch (error) {
        noter('card_delete_failed', error, 'error');
        showError('La carte n’a pas pu être supprimée. Réessayez dans un instant.');
        return;
      } finally { state.occupe = false; }
      close();
      if (card && typeof onRestore === 'function') showDeleteUndo({ ...card }, onRestore, onForget);
    };
  }
  // Lot 2 (L2-07) : déplacer une carte change le geste appris par l'enfant. Avant d'enregistrer une
  // nouvelle Ligne/Colonne, le parent confirme en 2 touchers (mécanisme de « Remettre en ordre automatique »).
  const saveBtn = $('#ed-save');
  const gardeSave = deuxTouchers({ delai: 8000 });
  // v10.7 : la voix amazighe ne va jamais sur la carte ; elle est gardée à part, dans ce téléphone.
  // Lot AL (A08-03) : si le téléphone la refuse, la fenêtre reste ouverte ; « Enregistrer » une 2e fois garde le reste.
  let amzRefusee = null;
  const garderVoixAmazighe = async (voix) => {
    if (!amzLang || voix === amzBefore || (amzRefusee && amzRefusee === voix)) return true;
    try {
      if (voix) await saveParentAmazighVoice(amzLang, draft.id, voix);
      else await removeParentAmazighVoice(amzLang, draft.id);
      state.amzEcrite = true;
      return true;
    } catch (error) {
      noter('editor_amazigh_save_failed', error);
      amzRefusee = voix;
      showError(`La voix ${langInfo(amzLang).name} n’a pas pu être gardée. Touchez encore « Enregistrer » pour garder le reste.`);
      return false;
    }
  };
  const ficheRemplie = (rest, isNew, fr, cat) => {
    // Si le parent change le mot, la phrase dite d'origine (ex. « Ma sœur ») ne s'applique plus.
    const renamed = !isNew && fr !== card.fr;
    const ar = $('#ed-ar').value.trim();
    const emoji = $('#ed-emoji').value.trim();
    const saved = {
      ...rest,
      fr,
      sub: $('#ed-sub').value.trim(),
      dr: $('#ed-dr').value.trim(),
      ar,
      emoji: emoji === (card?.emoji || '') ? emoji : premierDessin(emoji),
      cat,
      gram: $('#ed-gram').value,
      hidden: $('#ed-hidden').checked,
      sayFr: renamed ? '' : (rest.sayFr || ''),
      sayAr: renamed || ar !== (card?.ar || '').trim() ? '' : (rest.sayAr || ''), // Lot AL (A08-35)
    };
    if (!isNew && saved.lexicon?.owned && ['fr', 'dr', 'ar', 'emoji', 'gram', 'cat', 'sub', 'sayFr', 'sayAr']
      .some((field) => String(saved[field] ?? '') !== String(card[field] ?? ''))) {
      saved.lexicon = { ...saved.lexicon, customized: true };
    }
    return saved;
  };
  // Tout ce qui peut encore arriver avant d'écrire : voix en cours, photo en préparation, mot darija. Rend false
  // si le parent doit d'abord lire un message.
  const toutEstPret = async () => {
    const parlait = await finirVoix(draft, state);
    if (parlait) dessinerVoix(draft, state);
    if (state.vide) return false;
    if (state.travaux.size) {
      showError('Un instant : l’image ou la vidéo se prépare.');
      if ((await Promise.all([...state.travaux])).includes(false)) return false;
      showError('');
    }
    state.chercherDarija();
    await Promise.race([state.lexique, new Promise((resolve) => { setTimeout(resolve, 3000); })]);
    if (state.proposeA && performance.now() - state.proposeA < 1500) { // le parent n'a pas eu le temps de le voir
      state.proposeA = 0;
      mettreEnVue($('#ed-lexicon'));
      showError('Un mot darija vient d’être proposé. Vérifiez-le, puis touchez encore « Enregistrer ».');
      return false;
    }
    return true;
  };
  const enregistrer = async () => {
    const fr = $('#ed-fr').value.trim();
    if (!fr) { showError('Écrivez au moins le mot en français.'); return; }
    const { place, erreur } = placeDemandee($('#ed-row').value.trim(), $('#ed-col').value.trim(), draft, cols);
    if (erreur) { showError(erreur); return; }
    if (!await toutEstPret() || state.ferme) return;
    const cat = $('#ed-cat').value;
    const autre = place && occupiedBy ? occupiedBy(cat, place.row, place.col, draft.id) : null;
    const questions = questionsAvant(draft, card, { place, autre, cols, amzBefore });
    if (questions.length && !gardeSave.confirme({
      question: questions.join('|'),
      montrer: () => saveBtn.replaceChildren(...questions.map((texte) => h('span', {}, `${texte} `))),
      cacher: () => { saveBtn.textContent = 'Enregistrer'; },
    })) return;
    const { isNew, amzVoice, ...rest } = draft;
    if (!await garderVoixAmazighe(amzVoice) || state.ferme) return;
    // Lot 11 : on attend la fin de l'écriture (désormais chiffrée) avant de fermer la fenêtre.
    // Lot AL (A08-03) : si l'écriture échoue, la fenêtre reste ouverte avec tout le travail du parent.
    state.ecrit = true;
    try {
      await onSave(ficheRemplie(rest, isNew, fr, cat), { slot: place, catChanged: !isNew && card.cat !== cat, photoSource: state.photoSource });
    } catch (error) {
      noter('card_save_failed', error, 'error');
      showError('La carte n’a pas pu être enregistrée. Libérez de la place dans le téléphone, puis réessayez.');
      return;
    } finally { state.ecrit = false; }
    state.amzEcrite = false;
    close();
  };
  saveBtn.onclick = async () => {
    if (state.occupe) return;
    state.occupe = true;
    try { await enregistrer(); } finally { state.occupe = false; }
  };
  dialog.showModal();
}
