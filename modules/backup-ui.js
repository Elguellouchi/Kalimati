// Fichier : modules/backup-ui.js
// Rôle : panneau adulte — sauvegarde, restauration, mot de passe, langue, taille des cartes, mode secours.
// Dépendances : backup.js, etapes-copie.js, deux-touchers.js, restauration.js, donnees-famille.js, db.js, languages.js, rewards-kids.js, child-profiles.js, nom-fichier.js, db-fallback.js,
//   grid-layout.js, error-log.js ; admin-files.js, dashboard.js et local-encryption.js à la demande.
// API exportée : createBackupUi, collectBackup, backupNotes.
// État partagé : state.parent, state.cards, state.strip (via l'objet app).
// Journal : LOG_TYPES.JS_RUNTIME (backup_build_failed, backup_save_failed, backup_date_failed, backup_pending_save_failed, backup_pending_clear_failed, cols_save_failed, relayout_save_failed…).
// Tests : tools/test-copie-claire.mjs, tools/test-backup-crypto.mjs, tools/test-lot-al-a02.mjs, tools/e2e/lot3-lexique.spec.mjs.
// Code déplacé depuis app.js (v10.42, Lot 4.1). Les fonctions encore dans app.js sont lues au moment de l’appel (app.<nom>).
import * as db from '../db.js';
import { BACKUP_PASSWORD_MIN, buildBackupFile, deliverBackup, encryptBackupFile, partageProuve } from '../backup.js';
import { flushUtteranceLogs } from './utterance-log.js';
import { speak, unlockAudio } from '../speech.js';
import { assignPositions, relayout } from './grid-layout.js';
import { LANGS, getLocalNumbers, htmlDirFor, htmlLangFor, isAmazighLang, langInfo, setLocalNumbers, spokenUi } from './languages.js';
import { backupReminderElement, joursDuCalendrier } from './backup-reminder.js';
import { contenuDuFichier, lireEtat, mediasDeLaFamille, noterCommencee, noterSauvegarde, oublierCommencee, phraseManque, phraseRappel, rappelDuMoment, remettreAPlusTard } from './etat-sauvegarde.js'; // Lot 1 (1.h)
import { NOTE_JAMAIS, etapeDateRatee, etapeDite, etapeFinie, etapeGarder, etapePhotos, etapeReprise, etapeTrouver, noteIllisibles } from './etapes-copie.js'; // 01/01/2027
import { activeChildId } from './child-profiles.js';
import { noteRepere, repereEnfant } from './nom-fichier.js'; // 11.07 (réponse 71)
import { fallbackBannerElement, getFallbackCards, isFallbackMode, rememberDisplay, rememberedDisplay, watchReturn } from './db-fallback.js';
import { exportedKeys } from './donnees-famille.js';
import { msg } from './messages-adultes.js';
import { proposerRestauration } from './restauration.js';
import { rewardsForBackup } from './rewards-kids.js';
import { cleanScenes, sceneImageKey } from './scenes.js';
import { setActiveLang } from './section-i18n.js';
import { syncArabicScreen } from './ecran-arabe.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { twinOf } from './twin-language.js';
import { jeuxEnPartie, noteDesJeux } from './langues-des-jeux.js';
import { sansDoubleToucher } from './deux-touchers.js';
import { h, mettreEnVue, svgNode } from './util.js';
import { uiIcon } from './ui-icons.js';
import { autoInstallAmazighVoicePack, loadAmazighVoices } from './voice-packs.js';

const DOUBLE_TAP_MS = 600; // un double toucher involontaire ne vaut pas une confirmation (A08-37)
const RELAYOUT_LABEL = 'Remettre en ordre automatique';
const reason = (error) => error?.message || 'erreur inconnue';
const failed = (code) => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/backup-ui.js', sev: 'error' });

// Tout ce que la famille a dans ce téléphone, lu dans la base et jamais à l'écran (Lot AL, A02-02 : l'écran peut montrer les cartes de
// secours). Sert à la sauvegarde simple et à la sauvegarde chiffrée (admin-files.js). `journal` : ajouter le journal des mots.
export async function collectBackup({ includeMedia = false, journal = false } = {}) {
  await db.writesDone();
  // Lot L (L4.3) : la fiche « Sur moi » voyage seulement avec les photos et les voix.
  const keys = [...exportedKeys(await db.getSettingKeys()), ...(includeMedia ? ['aboutMe'] : [])];
  const values = await db.getSettings(keys);
  const settings = Object.fromEntries(keys.map((key, i) => [key, values[i]]).filter(([, value]) => value !== undefined));
  const sceneImages = [];
  for (const scene of includeMedia ? cleanScenes(settings.visualScenes) : []) {
    const blob = await db.getSetting(sceneImageKey(scene.id));
    if (blob) sceneImages.push({ id: scene.id, blob });
  }
  const options = { cards: await db.getAllCards(), trials: await db.getAllTrials(), settings, sceneImages,
    visuals: includeMedia ? await db.getAllVisualOverrides() : [], abcLogs: await db.getAllAbcLogs(), orthoLogs: await db.getAllOrthoLogs(),
    scheduleConfigs: await db.getAllScheduleConfigs(), scheduleLogs: await db.getAllScheduleLogs(), followups: await db.getAllFollowups(),
    rewards: rewardsForBackup(), childId: activeChildId(), repere: repereEnfant(), includeMedia };
  if (journal) {
    options.motsEnRetard = (await flushUtteranceLogs()) === false; // Lot AL (A17) : des mots attendent encore d'être écrits, le fichier ne les a pas
    options.utteranceLogs = await db.getAllUtteranceLogs();
  }
  return options;
}

// Ce que le fichier contient en plus des cartes, et ce qu'il ne contient pas : dit en clair, avant que le parent compte dessus (A02-08).
// `manque` : 'medias' si cette famille a des photos ou des voix à elle. Aux autres, dire qu'elles n'y sont pas faisait peur pour rien.
export function backupNotes({ includeMedia, followups = [], motsEnRetard = false }, unreadable = 0, manque = 'medias') {
  const n = followups.length;
  return [
    n ? `Dossiers du cabinet dans ce fichier : ${n}. Gardez-le en lieu sûr.` : '',
    includeMedia ? msg('sauv_note_avec') : manque === 'medias' ? msg('sauv_note_sans') : '',
    NOTE_JAMAIS,
    motsEnRetard ? 'Les derniers mots dits ne sont pas encore écrits dans le téléphone.' : '',
    includeMedia && unreadable ? noteIllisibles(unreadable) : '',
  ].filter(Boolean);
}

export function createBackupUi(app) {
  const $ = (...args) => app.$(...args);
  const saveLayoutFingerprint = (...args) => app.saveLayoutFingerprint(...args);
  const nav = app.nav;
  const renderAll = (...args) => app.renderAll(...args);
  const renderSpaces = (...args) => app.renderSpaces(...args);
  const renderView = (...args) => app.renderView(...args);
  const showBackupAge = (...args) => app.showBackupAge(...args);
  const state = app.state;

  // Bandeau pêche de l'écran P02 : la règle d'affichage (14 jours, mode parent) reste celle de
  // modules/backup-reminder.js ; seule la présentation change (icône dessinée, mot court, une action).
  function dressReminder(reminder) {
    reminder.classList.add('hub-reminder');
    reminder.classList.remove('note');
    reminder.prepend(svgNode(uiIcon('alert-triangle', 18)));
    const button = reminder.querySelector('button');
    if (button) {
      button.textContent = 'Sauvegarder';
      button.className = 'hub-reminder-btn';
    }
  }
  // Lot 1 (1.h) : les photos et les voix de la famille ne sont dans aucun fichier récent. Un geste les ajoute ; « Plus tard » laisse une semaine.
  let sauver = null; // posés par setupExport, comme les trois suivants
  let versLaFin = null;
  let reprendre = null;
  let repeindrePanneau = null;
  function rappelMedias(phrase) {
    const geste = (texte, faire) => h('button', { type: 'button', class: 'hub-reminder-btn', onclick: faire }, texte);
    const bandeau = h('div', { class: 'hub-reminder rappel-medias', id: 'backup-reminder', role: 'status' }, svgNode(uiIcon('alert-triangle', 18)),
      h('span', { class: 'rappel-texte' }, `${phrase}.`),
      h('span', { class: 'rappel-gestes' },
        geste(msg('sauv_ajouter'), () => sauver?.(true)),
        geste(msg('sauv_plus_tard'), () => { bandeau.remove(); remettreAPlusTard().catch(() => failed('backup_later_save_failed')); })));
    return bandeau;
  }
  // 01/01/2027 : une sauvegarde commencée, pas finie. Un seul geste : y revenir. Elle s'annule là-bas.
  const rappelAttente = () => h('div', { class: 'hub-reminder rappel-medias', id: 'backup-reminder', role: 'status' }, svgNode(uiIcon('alert-triangle', 18)),
    h('span', { class: 'rappel-texte' }, msg('copie_commencee')),
    h('span', { class: 'rappel-gestes' }, h('button', { type: 'button', class: 'hub-reminder-btn', onclick: () => versLaFin?.() }, msg('copie_finir'))));
  // L1-03 : rappel de sauvegarde en mode parent (jamais en mode enfant).
  // Lot I (P02) : même règle d'affichage (14 jours), présentation en bandeau pêche avec une seule action.
  // Le bandeau est distinct de #backup-age et se place en tête du hub, au-dessus des six sections.
  async function refreshBackupReminder() {
    const exportBtn = $('#export');
    if (!exportBtn) return;
    document.getElementById('backup-reminder')?.remove();
    if (!state.parent) return;
    const etat = await lireEtat().catch(() => ({ etat: 'jamais', days: null, late: true }));
    const quoi = rappelDuMoment(etat, state.parent);
    document.getElementById('backup-reminder')?.remove(); // deux lectures à la fois : un seul bandeau
    if (!state.parent) return; // le cadenas s'est refermé pendant la lecture
    if (etat.enAttente && !etat.enAttente.medias) etat.enAttente.manque = await mediasDeLaFamille(); // relu : une photo a pu être ajoutée depuis
    reprendre?.(etat.enAttente, etat.enAttente ? (await db.getSetting('profile').catch(() => null))?.name : '');
    if (!quoi) return;
    const reminder = quoi === 'attente' ? rappelAttente() : quoi === 'medias' ? rappelMedias(phraseManque(etat)) : backupReminderElement({
      days: etat.jours ?? etat.days,
      parent: true,
      phrase: phraseRappel(etat.jours ?? etat.days), // Lot 1 (1.h) : la même date, écrite pareil qu'aux autres endroits
      onBackup: () => exportBtn.click(),
    });
    if (quoi === 'date') dressReminder(reminder);
    const anchor = document.querySelector('#parent-bar .hub-section');
    if (anchor) anchor.before(reminder); else exportBtn.before(reminder);
  }

  // L1-07 : en mode secours, un message discret dit au parent que les cartes reviendront
  // au prochain démarrage. Jamais en mode enfant, jamais d'alerte rouge.
  function refreshFallbackBanner() {
    document.getElementById('fallback-banner')?.remove();
    if (!state.parent) return;
    // Le bandeau doux de l'écran Parler (maquette X03) dit déjà la même chose : pas de doublon.
    if (document.getElementById('fallback-notice')) return;
    const banner = fallbackBannerElement({ parent: true });
    const bar = document.getElementById('parent-bar');
    if (!banner || !bar) return;
    bar.after(banner);
  }

  // renderAll() prévient les modules du changement de mode parent (verrouillage/déverrouillage).
  let lastParentMode = null;
  document.addEventListener('kalimati-parent', (event) => {
    const parent = Boolean(event?.detail?.parent);
    if (parent === lastParentMode) return;
    lastParentMode = parent;
    if (parent) refreshBackupReminder().catch(() => {});
    else document.getElementById('backup-reminder')?.remove();
    refreshFallbackBanner();
  });
  // v10.11 : mot de passe de la sauvegarde chiffrée. Le dialogue rend la main (null) si le parent annule.
  // `message` : pourquoi on redemande (mot de passe faux). Un fichier ancien peut avoir un mot de passe plus court : rien n'est refusé ici.
  function askBackupPassword({ confirm = false, message = '' } = {}) {
    return new Promise((resolve) => {
      const dialog = h('dialog', { class: 'lang-dialog', 'aria-label': confirm ? 'Chiffrer la sauvegarde' : 'Mot de passe de la sauvegarde' });
      const first = h('input', { type: 'password', autocomplete: 'new-password', placeholder: confirm ? `Mot de passe (${BACKUP_PASSWORD_MIN} caractères minimum)` : 'Mot de passe', 'aria-label': 'Mot de passe' });
      const second = h('input', { type: 'password', autocomplete: 'new-password', placeholder: 'Recopier le mot de passe', 'aria-label': 'Recopier le mot de passe' });
      const err = h('p', { class: 'note err-text', role: 'alert' }, message);
      let done = false;
      const finish = (value) => {
        if (done) return;
        done = true;
        if (dialog.open) dialog.close();
        dialog.remove();
        resolve(value);
      };
      const submit = () => {
        const value = first.value.trim();
        if (!value) { first.focus(); return; }
        if (confirm && value.length < BACKUP_PASSWORD_MIN) { err.textContent = `Au moins ${BACKUP_PASSWORD_MIN} caractères.`; first.focus(); return; }
        if (confirm && value !== second.value.trim()) { err.textContent = 'Les deux mots de passe ne sont pas identiques.'; second.focus(); return; }
        finish(value);
      };
      dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish(null); });
      dialog.append(h('form', { class: 'stack pad', onsubmit: (e) => { e.preventDefault(); submit(); } },
        h('h3', {}, confirm ? '🔒 Chiffrer la sauvegarde' : '🔑 Sauvegarde chiffrée'),
        h('p', { class: 'note' }, confirm
          ? 'Sans ce mot de passe, le fichier reste illisible, même si quelqu’un le trouve. Kalimati ne peut pas le retrouver : notez-le en lieu sûr, séparément du fichier.'
          : 'Saisissez le mot de passe choisi au moment de la sauvegarde.'),
        first,
        confirm ? second : null,
        err,
        h('div', { class: 'row wrap' },
          h('button', { type: 'submit', class: 'btn primary' }, confirm ? '🔒 Chiffrer' : '🔓 Déverrouiller'),
          h('button', { type: 'button', class: 'btn ghost', onclick: () => finish(null) }, 'Annuler'))));
      document.body.appendChild(dialog);
      dialog.showModal();
      first.focus();
    });
  }

  // ---------- Choix de la langue ----------
  // v10.22 (Lot 2) : langue ET sens de lecture. L'arabe (et toute langue rtl des locales) bascule
  // la page entière en « de droite à gauche » : menus, grilles, bande de phrase. Aucun texte n'est
  // pivoté à la main, le navigateur s'en charge dès que <html dir="rtl"> est posé.
  function applyLangDir() {
    syncArabicScreen(state.lang); // Lot AE : textes en arabe (darija, arabe) ou d'origine (autres langues)
    // v10.70 (lot design A) : la langue du document suit l'écriture affichée.
    // En darija arabizi, on annonce « ar-Latn » et non « ar-MA ».
    document.documentElement.lang = htmlLangFor(state.lang);
    document.documentElement.dir = htmlDirFor(state.lang);
  }

  async function setLang(code) {
    const avant = state.lang;
    state.lang = langInfo(code).code;
    // Lot AG : la bande suit la langue choisie. Seul le binôme de langues garde chaque mot dans la sienne.
    if (twinOf(state.twin, avant) !== state.lang) for (const item of [...(state.strip || []), ...(state.model || [])]) if (item.lang === avant) item.lang = state.lang;
    setActiveLang(state.lang);
    applyLangDir();
    // v10.7 : voix amazighes de la variété choisie, gardées en mémoire (le son part tout de suite au toucher).
    loadAmazighVoices(state.lang).then(() => { if (isAmazighLang(state.lang) && state.parent) renderView(); }).catch(() => {});
    // v10.7.1 : le pack de voix d'essai de cette variété arrive tout seul, en arrière-plan (fichiers du site seulement).
    if (isAmazighLang(state.lang)) autoInstallAmazighVoicePack(state.lang);
    // v10.5.2 : l'écran change tout de suite ; l'enregistrement suit (avant, une écriture bloquée sur iPhone empêchait le changement).
    renderAll();
    repeindrePanneau?.();
    rememberDisplay({ lang: state.lang, cols: state.cols }); // Lot AL (A02-26)
    await db.setSetting('lang', state.lang).catch(() => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'lang_save_failed', { module: 'backup-ui.js:chooseLang', sev: 'warn' }));
  }

  function openLangPicker() {
    const opener = document.activeElement;
    const dialog = sansDoubleToucher(h('dialog', { class: 'lang-dialog', 'aria-label': 'Choisir la langue' })); // Lot 1 (T2)
    const close = () => { if (dialog.open) dialog.close(); dialog.remove(); try { opener?.focus?.(); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_rien', { module: 'modules/backup-ui.js', sev: 'warn' }); } };
    // v10.7 : bouton 🔊 pour les parents qui ne lisent pas : il dit l'aide, et le nom de chaque langue.
    const sayHello = (code, prefix = '') => { const said = spokenUi('hello', code); return speak(`${prefix}${said.text}`, { lang: said.lang, enFrancais: said.lang === 'fr' }); };
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); }); // Échap ou Retour d'Android : même fermeture que le bouton (A02-49)
    const helpBtn = h('button', {
      type: 'button', class: 'audio-help-btn', 'aria-label': 'Écouter l’aide pour choisir la langue',
      onclick: () => { unlockAudio(); speak('Touchez votre langue. Le petit haut-parleur dit le nom de chaque langue.'); },
    }, '🔊 Aide');
    dialog.append(h('div', { class: 'stack pad' },
      h('div', { class: 'row spread wrap' }, h('h3', {}, '🌍 Langue / اللغة / Language'), helpBtn),
      h('div', { class: 'lang-grid' }, LANGS.map((l) => h('div', { class: 'lang-choice-row' },
        h('button', {
          type: 'button', class: `lang-choice${l.code === state.lang ? ' active' : ''}`, lang: htmlLangFor(l.code), dir: htmlDirFor(l.code),
          onclick: () => { close(); setLang(l.code); sayHello(l.code); },
        }, h('span', { class: 'emoji' }, l.flag), h('span', { class: 'lang-names', translate: 'no' }, h('span', {}, l.name), l.sub || jeuxEnPartie(l.code) ? h('small', { class: 'lang-sub' }, l.sub || jeuxEnPartie(l.code)) : null)),
        h('button', {
          type: 'button', class: 'audio-help-btn tiny', 'aria-label': `Écouter : ${l.name}`,
          onclick: (e) => { e.stopPropagation(); unlockAudio(); sayHello(l.code, `${l.name}. `); },
        }, '🔊')))),
      h('p', { class: 'note jeux-langues-note' }, noteDesJeux(state.lang)), // 11.07 (réponse 74)
      h('p', { class: 'note' }, 'Français, darija, arabe, anglais et espagnol : votre voix, si vous l’enregistrez sur la carte. Autres langues : la voix du téléphone dit les mots traduits.'),
      h('p', { class: 'note' }, 'Amazigh (ⵣ) : la carte dit votre voix, enregistrée en mode parent. Sans voix enregistrée, elle reste muette. Mots amazighs à faire relire par un locuteur natif.'),
      h('button', { type: 'button', class: 'btn ghost', onclick: close }, 'Fermer')));
    document.body.append(dialog);
    dialog.showModal();
  }

  const refuseInFallback = () => window.alert('Mode secours : les cartes ne peuvent pas être changées maintenant. Rouvrez Kalimati, puis réessayez.');

  // Lot 2 (L2-02) : changer de taille NE DÉPLACE AUCUNE CARTE. Seule la place de la taille nouvellement affichée est calculée (une fois),
  // si elle n'existe pas encore. Lot AL (A02-35) : l'écran change tout de suite ; un échec d'écriture est dit et noté.
  async function changeCols(cols, select) {
    if (isFallbackMode()) { select.value = String(state.cols); refuseInFallback(); return; }
    const before = state.cards;
    state.cols = cols;
    state.cards = assignPositions(state.cards, state.cols);
    renderView();
    try {
      await db.setSetting('cols', cols);
      const changed = state.cards.filter((card, i) => card !== before[i]);
      if (changed.length) await db.putCards(changed);
      await saveLayoutFingerprint(state.cards); // Lot 2 (L2-10) : action adulte → nouvelle empreinte
      rememberDisplay({ lang: state.lang, cols });
    } catch {
      failed('cols_save_failed');
      window.alert('La taille n’a pas pu être enregistrée. Réessayez.');
    }
  }

  // Lot 2 (L2-08) : remise en ordre automatique, uniquement ici et seulement après 2 touchers.
  // Sans 2e toucher en 4 secondes, le bouton revient comme avant (mécanisme de stories.js).
  async function runRelayout(button) {
    const before = state.cards;
    state.cards = relayout(before, state.cols);
    button.disabled = true;
    try {
      const same = (card, old) => [old, old.positions?.[String(state.cols)]].every((place) => place
        && (place.gridRow ?? place.row) === card.gridRow && (place.gridCol ?? place.col) === card.gridCol);
      const moved = state.cards.filter((card, i) => !same(card, before[i]));
      if (moved.length) await db.putCards(moved);
      await saveLayoutFingerprint(state.cards); // Lot 2 (L2-10) : action adulte → nouvelle empreinte
      button.textContent = 'Cartes remises en ordre ✔';
    } catch {
      // Lot AL (A02-35) : rien n'est écrit, donc rien ne bouge à l'écran ; le bouton se libère.
      state.cards = before;
      failed('relayout_save_failed');
      button.textContent = 'Pas enregistré. Réessayez.';
    } finally { button.disabled = false; }
    renderView();
  }
  function setupRelayout(button) {
    let armedAt = 0;
    let timer = 0;
    const later = (ms) => { clearTimeout(timer); timer = setTimeout(() => { armedAt = 0; button.textContent = RELAYOUT_LABEL; }, ms); };
    button.onclick = async () => {
      if (isFallbackMode()) { refuseInFallback(); return; }
      if (!armedAt) { armedAt = Date.now(); button.textContent = 'Toucher encore pour confirmer'; later(4000); return; }
      if (Date.now() - armedAt < DOUBLE_TAP_MS) return;
      clearTimeout(timer);
      armedAt = 0;
      await runRelayout(button);
      later(3000);
    };
  }

  // v9.10 : sauvegarde en 2 temps. L'écran reste libre, le bouton montre où on en est, et un message dit clairement le résultat.
  // 01/01/2027 (« copie claire ») : les étapes sont dessinées par etapes-copie.js. Le ✅ vient seulement à la fin. Tant que ce n'est pas fini, la
  // fiche « commencée » reste écrite dans le téléphone (etat-sauvegarde.js) : en revenant, l'adulte retrouve ici le geste qui reste.
  function setupExport(journalChoice) {
    const exportBtn = $('#export');
    const panel = sansDoubleToucher($('#backup-panel')); // les boutons changent sous le doigt
    const coche = (id) => Boolean($(id)?.checked);
    const UNE_HEURE = 3600000;
    const DIX_MINUTES = 600000;
    const UNE_MINUTE = 60000;
    const SANS_REPONSE = 5000; // une feuille de partage qui ne répond jamais : le bouton remarche
    // Ce que montre le panneau : 'vide', 'question', 'vivante' (fabriquée ici), 'chiffree' (menée par admin-files.js), 'reprise' (retrouvée au
    // retour) ou 'dite' (une fin, une erreur). `ouverte` : la sauvegarde pas finie dont il parle.
    let phase = 'vide';
    let ouverte = null;
    let dessin = null;
    let poseeA = 0;
    let avantQuestion = null; // ce que montrait le panneau avant la question des photos
    let finieA = 0; // l'heure du dernier ✅ : une autre qui attend ne le remplace pas aussitôt
    let fermee = 0; // la dernière finie ou annulée : une lecture partie juste avant la montrerait encore « à finir »
    const poser = () => panel.replaceChildren(...dessin().filter(Boolean));
    const montrer = (nom, morceaux, copie = null) => { phase = nom; dessin = morceaux; ouverte = copie; poseeA = Date.now(); finieA = 0; poser(); panel.hidden = false; };
    const dire = (phrase) => montrer('dite', () => etapeDite(phrase));
    const cacher = () => { phase = 'vide'; dessin = null; ouverte = null; panel.replaceChildren(); panel.hidden = true; };
    repeindrePanneau = () => { if (dessin && !panel.hidden) poser(); };
    const unAutreJour = () => Boolean(ouverte && ['vivante', 'chiffree'].includes(phase) && !ouverte.enRoute && joursDuCalendrier(ouverte.at) > 0);
    const depassee = (copie) => () => copie.ecritures !== db.nombreEcritures(); // retrouvée au retour : on ne sait pas, donc oui
    const ecrireFiche = (copie, etape) => { copie.etape = etape; copie.ecriture = noterCommencee(copie).catch(() => failed('backup_pending_save_failed')); };
    // La section, et la barre qui la contient : depuis un rappel ou l'écran « Stockage », la suite se passait derrière.
    const ouvrirSection = () => {
      const barre = document.getElementById('pb-toggle');
      if (barre && barre.getAttribute('aria-expanded') !== 'true') barre.click();
      panel.closest('details')?.setAttribute('open', '');
    };
    const SECOURS = 'Mode secours : la mémoire du téléphone n’a pas répondu. Rouvrez Kalimati, puis sauvegardez.';
    const OCCUPE = '⏳ Préparation…';
    // Le rappel « pas finie », la pastille du haut : ce qui reste à faire vient sous les yeux.
    const relire = async () => {
      finieA = 0;
      if (!ouverte || unAutreJour()) await refreshBackupReminder().catch(() => {});
      else poser(); // déjà ouverte : redessinée, elle dit si quelque chose a été ajouté depuis
    };
    versLaFin = async () => { ouvrirSection(); await relire(); mettreEnVue(panel); };
    document.addEventListener('kalimati-voir-sauvegarde', async () => { if (!state.parent) return; await relire(); if (ouverte) mettreEnVue(panel); });
    // L'application revient à l'écran un autre jour, cadenas resté ouvert.
    document.addEventListener('visibilitychange', () => { if (!document.hidden && state.parent && unAutreJour()) void relire(); });
    // « Sauvegarder » retouché juste après ramène à l'étape qui reste : la refaire effaçait « Je l'ai trouvé ». Mais seulement si ce fichier a
    // encore tout : fabriqué ici, il y a moins de dix minutes, et rien n'a été écrit dans le téléphone depuis. Sinon on en fait un neuf : redonner
    // l'ancien ferait croire gardé ce que la famille vient d'ajouter. Une case cochée en plus demande aussi un autre fichier.
    const resteAFinir = ({ medias, motDePasse, journal }) => Boolean(ouverte && phase !== 'reprise' && !depassee(ouverte)() && Date.now() - ouverte.at < DIX_MINUTES && !(medias && !ouverte.medias) && !(motDePasse && !ouverte.motDePasse && !ouverte.chiffree) && !(journal && !ouverte.journal));

    exportBtn.onclick = async () => {
      if (exportBtn.disabled) return;
      ouvrirSection();
      if (isFallbackMode()) { dire(SECOURS); return; }
      const choix = { medias: coche('#backup-media'), motDePasse: coche('#backup-encrypt'), journal: Boolean(journalChoice?.checked) };
      if (resteAFinir(choix)) { mettreEnVue(panel); panel.querySelector('.btn.primary')?.focus({ preventScroll: true }); return; }
      if (choix.medias) { await preparer(choix); return; }
      await demander(choix);
    };
    // La case est vide. Si la famille a des photos ou des voix à elle, c'est elle qui choisit, avant que le fichier existe.
    async function demander(choix) {
      exportBtn.disabled = true;
      const aElle = await mediasDeLaFamille();
      exportBtn.disabled = false;
      if (aElle !== 'medias') { await preparer(choix); return; }
      const avant = phase === 'question' ? avantQuestion : [phase, dessin, ouverte]; // un autre fichier demandé avant la fin du premier : mot de passe annulé, l'étape revient
      avantQuestion = avant;
      montrer('question', () => etapePhotos({ onAvec: () => preparer({ ...choix, medias: true }, avant), onSans: () => preparer(choix, avant),
        // Quelque chose a été ajouté depuis celle qui attend : on ne la propose pas ici. La pastille et le rappel y mènent encore, et le disent.
        onFinir: avant[2] && !(avant[2].ecritures && depassee(avant[2])()) ? () => { montrer(...avant); mettreEnVue(panel); } : null }));
      mettreEnVue(panel);
    }
    // Depuis le rappel, ou l'écran « Stockage » : les photos et les voix y sont, sans toucher à la case. Le panneau s'ouvre et vient sous les yeux.
    // Toujours un fichier neuf : « Stockage » efface ensuite.
    sauver = async (medias) => {
      ouvrirSection();
      mettreEnVue(exportBtn);
      await preparer({ medias, motDePasse: coche('#backup-encrypt'), journal: Boolean(journalChoice?.checked) });
    };
    window.addEventListener?.('kalimati:stars', db.compterEcriture); // les étoiles sont dans la sauvegarde, pas dans la base
    document.addEventListener('kalimati-sauvegarder', (event) => { if (state.parent) void sauver(Boolean(event.detail?.medias)); });

    async function preparer({ medias, motDePasse, journal }, avant = phase === 'question' ? avantQuestion : [phase, dessin, ouverte]) {
      if (exportBtn.disabled) return;
      if (isFallbackMode()) { dire(SECOURS); return; }
      exportBtn.disabled = true;
      exportBtn.setAttribute('aria-busy', 'true');
      exportBtn.textContent = '⏳ Préparation… 0 %';
      panel.hidden = true;
      try {
        let passphrase = null;
        if (motDePasse) {
          exportBtn.textContent = '🔑 Mot de passe…';
          passphrase = await askBackupPassword({ confirm: true });
          if (!passphrase) { // rien n'a changé : ce qui était à l'écran revient (une autre sauvegarde à finir, par exemple)
            if (avant[1]) montrer(...avant); else cacher();
            return;
          }
          exportBtn.textContent = '⏳ Préparation… 0 %';
        }
        if (journal) exportBtn.textContent = '⏳ Lecture du journal…';
        const at = Date.now(); // la date de la sauvegarde : ce que la famille ajoute après cet instant n'est pas dedans
        const ecritures = db.nombreEcritures();
        const options = await collectBackup({ includeMedia: medias, journal });
        const manque = medias ? 'rien' : await mediasDeLaFamille();
        let fichier = await buildBackupFile(options, (pct) => { exportBtn.textContent = `⏳ Préparation… ${pct} %`; });
        if (passphrase) {
          exportBtn.textContent = '🔒 Chiffrement…';
          fichier = await encryptBackupFile(fichier, passphrase);
        }
        const dedans = await contenuDuFichier(options);
        const illisibles = db.unreadableCount();
        const repere = noteRepere(options.settings?.profile?.name);
        const copie = { fichier, nom: fichier.name, at, ecritures, medias, manque, dedans, illisibles, motDePasse: Boolean(passphrase), journal, repere, notes: () => [repere, ...backupNotes(options, illisibles, manque)] };
        copie.depasse = depassee(copie);
        ecrireFiche(copie, 'prete');
        aGarder(copie);
      } catch (error) {
        failed('backup_build_failed');
        dire(`⚠️ La sauvegarde n’a pas pu être préparée. Réessayez. (${reason(error)})`);
      } finally {
        exportBtn.disabled = false;
        exportBtn.removeAttribute('aria-busy');
        exportBtn.textContent = '💾 Sauvegarder';
        mettreEnVue(panel);
      }
    }

    function aGarder(copie, avis = () => '') {
      montrer('vivante', () => etapeGarder({ copie, notes: copie.notes(), avis: avis(), id: 'backup-save', onGarder: () => garder(copie), onAnnuler: () => annuler(copie) }), copie);
      mettreEnVue(panel);
    }
    async function garder(copie) {
      if (ouverte !== copie || (copie.enRoute && Date.now() - copie.enRoute < SANS_REPONSE)) return;
      // 02/01/2027 : un gros fichier s'écrit morceau par morceau avant la feuille de partage. Les cinq secondes partent du dernier signe de vie. Un essai
      // remplacé par un autre, annulé, ou dont le cadenas s'est refermé, n'ouvre plus sa feuille.
      const essai = {};
      copie.essai = essai;
      copie.enRoute = Date.now();
      const lePlusRecent = () => copie.essai === essai;
      let result;
      try {
        result = await deliverBackup(copie.fichier, { encore: () => ouverte === copie && lePlusRecent() && state.parent, onAvance: () => { if (lePlusRecent()) copie.enRoute = Date.now(); } });
      } catch (error) {
        failed('backup_save_failed');
        if (ouverte === copie && lePlusRecent()) aGarder(copie, () => `⚠️ L’enregistrement n’a pas marché. Réessayez. (${reason(error)})`);
        return;
      } finally { if (lePlusRecent()) copie.enRoute = 0; }
      if (ouverte !== copie) return; // annulée, ou refaite, pendant que la feuille était ouverte
      if (result === 'cancelled') { if (lePlusRecent()) aGarder(copie, () => msg('copie_annule_partage')); return; }
      copie.application = result === 'shared';
      ecrireFiche(copie, 'donnee'); // avant la date : si elle ne s'écrit pas, on saura au retour que le fichier est parti
      if (copie.application && partageProuve()) { await finir(copie); return; }
      // Lot 1 (1.f) : téléchargé, Kalimati ne sait pas où le téléphone a mis le fichier, ni s'il l'a gardé. Rien n'est daté avant « Je l'ai trouvé ».
      montrer('vivante', () => etapeTrouver({ copie, onTrouve: () => finir(copie), onEncore: () => garder(copie), onAnnuler: () => annuler(copie) }), copie);
      mettreEnVue(panel);
    }
    // `copie` : la sauvegarde fabriquée ici, ou la fiche retrouvée au retour.
    async function finir(copie) {
      if (copie.finie) return;
      copie.finie = true;
      await copie.ecriture;
      const manque = await mediasDeLaFamille();
      copie.manque = manque; // une photo ajoutée depuis : il faut le dire, même si la date ne s'écrit pas
      let datee = true;
      // Le fichier est parti : un échec de la date n'en fait pas un échec de sauvegarde. Mais il est dit.
      try { await noterSauvegarde(copie, copie.at); } catch { datee = false; failed('backup_date_failed'); }
      if (datee) fermee = copie.at;
      montrer('dite', () => (datee ? etapeFinie({ copie, manque }) : etapeDateRatee({ copie })));
      if (datee) finieA = Date.now();
      mettreEnVue(panel);
    }
    async function annuler(copie) {
      fermee = copie.at;
      montrer('dite', () => etapeDite(msg('copie_annulee')));
      await copie.ecriture;
      try { await oublierCommencee(copie.at); } catch { fermee = 0; failed('backup_pending_clear_failed'); } // pas effacée : elle se retrouve encore
    }

    // En revenant (cadenas rouvert, page rechargée, sauvegarde chiffrée commencée dans Progrès) : le geste qui reste.
    async function recommencer(fiche) {
      if (exportBtn.disabled) return;
      if (!fiche.chiffree) { await (fiche.medias ? preparer(fiche) : demander(fiche)); return; } // sans les photos : depuis, il y en a peut-être
      const avant = [phase, dessin, ouverte];
      exportBtn.disabled = true; // un seul fichier à la fois
      montrer('chiffree', () => etapeDite(OCCUPE), fiche);
      let faite = false;
      try {
        const { exportEncryptedBackup } = await import('./admin-files.js');
        faite = await exportEncryptedBackup({ montrer: (morceaux, { fini = false, copie = fiche } = {}) => { montrer(fini ? 'dite' : 'chiffree', morceaux, fini ? null : copie); if (fini || copie !== fiche) exportBtn.disabled = false; mettreEnVue(panel); } });
      } catch { failed('screen_load_failed'); } finally { exportBtn.disabled = false; }
      if (!faite && phase === 'chiffree') montrer(...avant); // mot de passe annulé
    }
    reprendre = (fiche, prenom = '') => {
      // Une application restée ouverte plusieurs jours : l'étape d'un autre jour se relit comme au retour, avec sa date, ou s'en va après 14 jours.
      const dAvant = unAutreJour();
      if ((['vivante', 'chiffree'].includes(phase) && !dAvant) || exportBtn.disabled || (fiche && fiche.at === fermee)) return;
      if (fiche && phase === 'dite' && !panel.hidden && Date.now() - finieA < UNE_MINUTE) return; // le ✅ se lit d'abord ; le rappel dit déjà qu'une autre attend
      if (fiche) fiche.depasse = depassee(fiche);
      if (fiche) fiche.repere = String(fiche.nom || '').includes(repereEnfant()) ? noteRepere(prenom) : ''; // un enfant ajouté ou retiré depuis : le numéro ne dit plus rien
      if (fiche) { montrer('reprise', () => etapeReprise({ fiche, onTrouve: () => finir(fiche), onRecommencer: () => recommencer(fiche), onAnnuler: () => annuler(fiche) }), fiche); return; }
      if (phase === 'reprise' || dAvant || (phase === 'dite' && Date.now() - poseeA > UNE_HEURE)) cacher(); // un vieux ✅ ne reste pas
    };
    // Commencée ou annulée. Ici, le bandeau attendrait : posé maintenant, il pousserait le bouton sous le doigt. Ailleurs (la chiffrée, dans
    // Progrès), l'étape qui reste doit se retrouver ici tout de suite.
    document.addEventListener('kalimati-sauvegarde-commencee', (event) => {
      showBackupAge();
      if (event.detail?.fiche && ['vivante', 'chiffree'].includes(phase)) return;
      refreshBackupReminder().catch(() => {});
    });
  }

  // Lot AL (A02-25, A02-26, A02-38) : en mode secours, la langue et la taille de la famille restent, puis on guette le retour de la base.
  function startInFallback() {
    const kept = rememberedDisplay();
    if (kept.lang) { state.lang = kept.lang; setActiveLang(state.lang); applyLangDir(); }
    if (kept.cols) state.cols = kept.cols;
    state.cards = getFallbackCards(state.cols);
    let touchedAt = 0;
    document.addEventListener('pointerdown', () => { touchedAt = Date.now(); }, true);
    watchReturn({
      calm: () => !state.strip.length && !document.querySelector('dialog[open]') && ['home', 'talk'].includes(state.space) && Date.now() - touchedAt > 5000,
      refresh: async () => {
        state.cols = Number(await db.getSetting('cols').catch(() => 0)) || state.cols;
        document.dispatchEvent(new CustomEvent('kalimati-data-updated')); // app.js relit cartes, langue, profil et niveaux
        refreshFallbackBanner();
      },
    });
  }
  function startNormally() {
    rememberDisplay({ lang: state.lang, cols: state.cols });
    // Lot AL (A02-23) : les photos et voix d'une ancienne version sont chiffrées même si personne n'ouvre « Progrès ». Ce module part 4 s
    // plus tard, loin du premier écran, et ne fait rien si c'est déjà fait.
    setTimeout(() => {
      if (!isFallbackMode()) import('./local-encryption.js').then((m) => m.encryptOldMedia()).catch(() => failed('idb_encryption_migration_failed'));
    }, 4000);
  }

  function setupParentBar() {
    const journalChoice = $('#backup-utterance');
    if (journalChoice) journalChoice.checked = false;
    // v10.61 (Lot 12, LI18n-11) : chiffres occidentaux par défaut, chiffres locaux sur demande.
    const localNumbersChoice = $('#local-numbers');
    if (localNumbersChoice) {
      localNumbersChoice.checked = getLocalNumbers();
      localNumbersChoice.onchange = async () => {
        const value = localNumbersChoice.checked;
        setLocalNumbers(value);
        renderAll();
        try {
          await db.setSetting('localNumbers', value);
        } catch {
          setLocalNumbers(!value);
          localNumbersChoice.checked = !value;
          renderAll();
          logDiagnostic(LOG_TYPES.JS_RUNTIME, 'local_numbers_save_failed', { module: 'backup-ui.js:localNumbersChoice', sev: 'warn' });
        }
      };
    }
    const langSeg = document.querySelector('[data-lang-choice]')?.parentElement;
    if (langSeg) langSeg.replaceChildren(...LANGS.map((l) => h('button', { type: 'button', dataset: { langChoice: l.code }, title: l.name }, `${l.flag} ${l.short}`)));
    document.querySelectorAll('[data-lang-choice]').forEach((button) => {
      button.onclick = () => setLang(button.dataset.langChoice);
    });
    $('#cols').onchange = (e) => changeCols(Number(e.target.value), e.target);
    setupRelayout($('#relayout'));
    $('#photos').onclick = () => { state.space = 'emotions'; renderSpaces(); nav.openGallery(); };
    const wizardBtn = document.getElementById('wizard-btn');
    if (wizardBtn) {
      // v10.68 : l'assistant de configuration charge admin-files.js (~60 Ko avec admin-beta.js)
      // seulement quand le parent l'ouvre. Le bouton garde sa taille (pas de saut) et dit qu'il prépare.
      wizardBtn.onclick = async () => {
        if (wizardBtn.getAttribute('aria-busy') === 'true') return;
        const label = wizardBtn.textContent;
        wizardBtn.disabled = true;
        wizardBtn.setAttribute('aria-busy', 'true');
        wizardBtn.textContent = '⏳ Préparation…';
        try {
          const { openSetupWizard } = await import('./admin-files.js');
          if (!wizardBtn.isConnected) return;
          await openSetupWizard({ permis: () => state.parent, onDone: () => app.refreshAfterDataUpdate({ entier: true }) }); // Lot AL (A01-05) : tout est relu, sens de lecture compris
        } catch {
          logDiagnostic(LOG_TYPES.JS_RUNTIME, 'screen_load_failed', { module: 'modules/backup-ui.js', sev: 'error' });
        } finally {
          if (wizardBtn.isConnected) {
            wizardBtn.disabled = false;
            wizardBtn.removeAttribute('aria-busy');
            wizardBtn.textContent = label;
          }
        }
      };
    }
    setupExport(journalChoice);
    // Lot AL : lecture, accord, fusion et écriture sont dans restauration.js, communs avec la sauvegarde chiffrée (admin-files.js).
    $('#import').onchange = async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (file) await proposerRestauration(file, { demander: (message) => askBackupPassword({ message }) });
    };
    document.addEventListener('kalimati-sauvegarde-faite', () => { showBackupAge(); refreshBackupReminder().catch(() => {}); }); // simple, ou chiffrée dans Progrès
    // Au chargement du panneau adulte : vérifie la date de la dernière sauvegarde.
    refreshBackupReminder().catch(() => {});
    refreshFallbackBanner();
    if (isFallbackMode()) startInFallback(); else startNormally();
  }

  return { applyLangDir, setupParentBar, setLang, openLangPicker };
}
