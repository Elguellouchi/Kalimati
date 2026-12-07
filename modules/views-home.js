// views-home.js — écran d'accueil et état des voix amazighes.
// v10.62 : section déplacée telle quelle depuis modules/views.js (Lot 17, LCode-03).
// Dépendances : util, speech, clinic-i18n, nour, languages, section-i18n, version,
//   study-mode, voice-packs, aba.
// API exportée : createHomeViews(app, { openSpace, wordOfWeekBox }).
// État partagé : state.lang, state.parent (lecture seule).
// Journal erreurs : aucun type émis ici (lecture seule des statuts des voix).
// Tests : tools/e2e/ (accueil, mot de la semaine) ; tools/test-lot4-qualite.mjs.
import { h } from './util.js';
import * as db from '../db.js';
import { backupAgeDays, backupReminderNeeded } from './backup-reminder.js';
import { lastAmazighPlay, speak } from '../speech.js';
import { clinicT } from './clinic-i18n.js';
import { nour } from './nour.js';
import { LANGS, isAmazighLang, langInfo, ui } from './languages.js';
import { tx } from './section-i18n.js';
import { APP_VERSION } from './version.js';
import { isStudyMode, tileVisibleInStudy } from './study-mode.js';
import { amazighAutoStep, amazighVoiceStatus, autoInstallAmazighVoicePack, retryAmazighVoicePack } from './voice-packs.js';
import { firstName } from './aba.js';
import { appIcon } from './ui-icons.js';
import { homeNowCard } from './home-now.js';

export function createHomeViews(app, deps) {
  const { openSpace, wordOfWeekBox = () => null } = deps;
  const state = app.state;
  const sayMenu = (...args) => app.sayMenu(...args);
  const openLangPicker = (...args) => app.openLangPicker(...args);

  // ---------- Écran d'accueil : grandes tuiles colorées, une par espace ----------
  const HOME_TILES = [
    ['talk', '🗣️', 'tTalk', 'sTalk', 'tile-talk'],
    ['session', '🎮', 'tPlay', 'sPlay', 'tile-play'],
    ['routines', '📅', 'tDay', 'sDay', 'tile-day'],
    ['emotions', '😊', 'tFeel', 'sFeel', 'tile-feel'],
  ];

  // Lot design B : un seul bandeau quand le mode parent est ouvert, au-dessus du flux enfant.
  function parentModeBanner() {
    if (!state.parent) return null;
    return h('p', { class: 'parent-mode-banner', role: 'status' },
      h('span', { class: 'parent-mode-banner-icon', 'aria-hidden': 'true' }, appIcon('unlock', 17)),
      h('span', {}, 'Mode parent ouvert · l’enfant peut voir cet écran'));
  }

  // Lot design B : une seule porte adulte. Fermée, elle annonce le cadenas ;
  // ouverte, elle mène aux réglages et rappelle l’âge de la sauvegarde.
  function adultDoor() {
    const text = state.parent ? 'Réglages et suivi' : 'Espace adulte';
    const sub = state.parent ? '' : 'progrès · réglages · sauvegarde';
    const note = h('small', { class: 'adult-door-note' }, sub);
    if (state.parent) fillBackupNote(note);
    return h('button', {
      type: 'button', class: 'home-adult adult-door', 'aria-pressed': String(state.parent),
      onclick: () => openSpace('progress'),
    },
    h('span', { class: 'adult-door-icon', 'aria-hidden': 'true' }, state.parent ? '🔓' : '🔒'),
    h('span', { class: 'adult-door-text' }, h('strong', {}, text), note),
    h('span', { class: 'adult-door-chevron', 'aria-hidden': 'true' }, '›'));
  }

  // La sauvegarde se lit dans le téléphone, sans réseau. Le texte se remplit dès que la base répond.
  function fillBackupNote(node) {
    if (!node) return;
    db.getSetting('lastBackupAt').then((at) => {
      if (!node.isConnected) return;
      const days = backupAgeDays(at);
      const text = days === null ? 'Jamais sauvegardé · pensez à sauvegarder'
        : days === 0 ? 'Sauvegardé aujourd’hui'
          : `Sauvegarde il y a ${days} jour${days > 1 ? 's' : ''}`;
      node.textContent = text;
      node.classList.toggle('late', backupReminderNeeded(days));
    }).catch(() => {
      if (node.isConnected) node.textContent = 'Sauvegarde : voir les réglages';
    });
  }

  function homeScreen() {
    const kidName = firstName(state.lang);
    const hello = `${ui('hello', state.lang)} ${kidName} !`;
    return h('div', { class: 'screen home' },
      parentModeBanner(),
      // Lot design B : la première ouverture est un encart à part, au-dessus du flux enfant.
      app.onboardingCallout?.() || null,
      // Lot I (E01) : un seul bloc de bienvenue, comme la référence.
      h('button', { type: 'button', class: 'home-hello', onclick: () => sayMenu('hello', ` ${kidName} !`) },
        h('span', { class: 'home-nour', 'aria-hidden': 'true' }, nour({ pose: 'wave', size: 72 })),
        h('span', { class: 'home-hello-text' }, h('strong', {}, hello), h('span', {}, ui('ask', state.lang)))),
      h('div', { class: 'home-grid' }, HOME_TILES.filter(([id]) => tileVisibleInStudy(id)).map(([id, emoji, titleKey, subKey, cls]) => h('button', {
        type: 'button', class: `home-tile ${cls}`, onclick: () => { sayMenu(titleKey); openSpace(id); },
      }, h('span', { class: 'home-emoji', 'aria-hidden': 'true' }, emoji), h('strong', {}, ui(titleKey, state.lang)), h('small', {}, ui(subKey, state.lang)))),
      // v10.15 : les ateliers cliniques ont une grande tuile à part (séance guidée, matrices, cahier de vie…).
      // Lot 8 (L8-02) : en mode étude, ils contiennent le ballon et le masque : la tuile est cachée.
      !isStudyMode() ? h('button', {
        type: 'button', class: 'home-tile tile-clinic',
        onclick: () => { speak(clinicT('clinic', 'fr'), { lang: 'fr' }); openSpace('clinique'); },
      }, h('span', { class: 'home-emoji' }, '🧩'), h('strong', {}, clinicT('tClinic', state.lang)), h('small', {}, clinicT('sClinic', state.lang))) : null),
      // L7-03 : l'encart « Mot de la semaine » ne s'affiche qu'en mode parent.
      state.parent ? wordOfWeekBox() : null,
      // Lot I (E01) : la carte « Maintenant » lit la routine du jour dans le téléphone.
      homeNowCard(() => openSpace('routines')),
      h('div', { class: 'home-adults' },
        adultDoor(),
        // v10.16 : cabinet multi-patients du psychologue / orthophoniste (fiches pseudonymisées).
        // Lot design B : visible seulement une fois le mode parent ouvert (une seule porte pour l'enfant).
        state.parent ? h('button', { type: 'button', class: 'home-adult home-therapist', onclick: () => openSpace('cabinet') }, '🩺 Espace thérapeute · cabinet multi-patients') : null),
      amazighVoiceLine(),
      // Le choix de la langue reste accessible : une ligne discrète, pas une pastille de plus.
      h('button', { type: 'button', class: 'home-lang', onclick: openLangPicker }, `${langInfo(state.lang).flag} ${langInfo(state.lang).name} · 🌍 ${tx('languagesCount', state.lang, { n: LANGS.length })}`),
      // v9.16.2 : numéro de version visible, pour vérifier que le téléphone a bien la dernière mise à jour.
      h('p', { class: 'app-version' }, `Kalimati ${APP_VERSION} · tout reste dans ce téléphone`));
  }

  // ---------- v10.7.2 : état des voix amazighes, en petit sur l'Accueil ----------
  // Dit au parent si les voix sont en train d'arriver, prêtes, ou pas arrivées (et pourquoi),
  // et ce qui s'est passé au dernier toucher d'une carte. Rien n'est envoyé : tout est lu dans le téléphone.
  function amazighVoiceLine() {
    if (!isAmazighLang(state.lang)) return null;
    const line = h('div', { class: 'amz-status', id: 'amz-status', role: 'status' });
    autoInstallAmazighVoicePack(state.lang); // v10.7.3 : aussi à chaque Accueil (sans effet si déjà fait ou en cours)
    fillAmazighVoiceLine(line);
    return line;
  }

  function amazighPlayNote() {
    const last = lastAmazighPlay;
    if (!last.at || last.lang !== state.lang) return null;
    if (last.ok) return '🔈 Dernier toucher : le son est parti.';
    if (last.why === 'sans voix') return '🔈 Dernier toucher : cette carte n’a pas encore de voix.';
    if (last.why === 'NotAllowedError') return '🔈 Dernier toucher : le téléphone a bloqué le son (NotAllowedError).';
    return `🔈 Dernier toucher : le son n’est pas parti (${last.why || 'raison inconnue'}).`;
  }

  let amazighLineTimer = null;
  function fillAmazighVoiceLine(line) {
    if (!line || !isAmazighLang(state.lang)) return;
    const s = amazighVoiceStatus(state.lang);
    const name = langInfo(state.lang).name;
    const kind = `${s.trial ? ' (voix d’essai)' : ''}${s.memoryOnly ? ', gardées pour cette ouverture (ce navigateur ne peut pas les garder : Safari le peut)' : ''}`;
    let text;
    let retry = false;
    if (s.downloading) text = `⏳ Voix ${name} : ${s.done} sur ${s.total} arrivées…`;
    else if (!s.loaded) text = `⏳ Voix ${name} : lecture dans le téléphone…`;
    else if (s.expected && s.pack && s.pack < s.expected) { text = `🔊 Voix ${name} : ${s.pack} cartes sur ${s.expected}${kind}.`; retry = !s.declined; }
    else if (s.ready) text = `🔊 Voix ${name} prêtes : ${s.ready} cartes${kind}.`;
    else if (s.declined) text = `🔇 Voix ${name} : pack supprimé. Pour le remettre : Progrès › Voix amazighes.`;
    else if (s.waiting) {
      // v10.7.3 : si l'attente dure, on dit à quelle étape (pour comprendre un blocage) et on propose Réessayer.
      const auto = amazighAutoStep(state.lang);
      const waited = auto ? Math.round((Date.now() - auto.since) / 1000) : 0;
      text = waited >= 10 ? `⏳ Voix ${name} : en attente depuis ${waited} s (étape : ${auto.step || '?'}).` : `⏳ Voix ${name} : elles arrivent dans un instant…`;
      retry = waited >= 20;
      if (!amazighLineTimer) amazighLineTimer = setTimeout(() => { amazighLineTimer = null; fillAmazighVoiceLine(document.getElementById('amz-status')); }, 3000);
    }
    else if (s.failed) { text = `⚠️ Voix ${name} pas encore arrivées : ${s.failed}.`; retry = true; }
    else { text = `🔇 Voix ${name} pas encore dans le téléphone.`; retry = true; }
    const note = amazighPlayNote();
    line.replaceChildren(
      h('p', {}, text, retry ? h('button', {
        type: 'button', class: 'btn ghost amz-retry',
        onclick: () => { retryAmazighVoicePack(state.lang); fillAmazighVoiceLine(line); },
      }, '🔄 Réessayer') : null),
      note ? h('p', {}, note) : null);
  }

  return { homeScreen, fillAmazighVoiceLine };
}
