// Fichier : modules/profile-journey.js
// Rôle : Lot U — un démarrage différent par profil (orthophoniste, pédopsychiatre/psy, AVS/école),
//        et un accueil adapté à chaque profil. Le parent garde exactement le démarrage du Lot 14 / Lot I.
// Version : v10.91 (Lot U).
// Dépendances : util.js, ui-icons.js, languages.js, error-log.js, profile-data.js, study-mode.js,
//   onboarding.js (clé ONBOARDING_KEY), db.js.
// API exportée : createProfileJourney(app) → { proRow, open, homeStrip, profileLine, openPicker },
//   installProfileJourney(app) (branche app.profileProRow, app.profileHomeStrip, app.profileLine, app.openProfileJourney).
// État partagé : lit state.lang, state.parent ; écrit state.parent (fin du démarrage pro, un adulte
//   est présent), state.space via app.openSpace.
// Journal erreurs : LOG_TYPES.JS_RUNTIME, sans donnée personnelle.
// Tests : tools/test-lot-u.mjs, tools/e2e/lot-u-profils.spec.mjs.
//
// Règles tenues : aucune requête réseau, aucun compte, aucune donnée d'enfant écrite ici.
// Changer de profil n'efface rien (cartes, voix, photos, essais restent en place).
import * as db from '../db.js';
import { h } from './util.js';
import { appIcon } from './ui-icons.js';
import { LANGS, htmlDirFor, ui } from './languages.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { arabicText } from './ecran-arabe.js';
import { ONBOARDING_KEY } from './onboarding.js';
import { setStudyMode, spaceVisibleInStudy, ETUDE_NON_GARDEE } from './study-mode.js';
import { appuiLong, feuilleAppui } from './parent-lock.js';
import {
  PROFILE_IDS, PROFILES, profileStrings, readUsageProfile, writeUsageProfile,
  profileDestinations, profileHomeDoors, isProfileId,
} from './profile-data.js';

const LANG_FLAGS = { fr: '🇫🇷', dr: '🇲🇦', ar: '🌙' };

function warn(code, error) {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'profile-journey.js', sev: 'warn' });
}

export function createProfileJourney(app) {
  const state = app.state;

  // Ouvre une destination : un espace de l'application, ou l'écran « Séances de mesure ».
  async function goTo(dest) {
    try {
      if (dest.id === 'resume') {
        // Lot X (L X-08) : porte adulte « Résumé pour le rendez-vous » (profils psy et ortho).
        if (state.parent !== true) return;
        const { openBriefScreen } = await import('./brief-view.js');
        await openBriefScreen({ lang: state.lang });
        return;
      }
      if (dest.id === 'seance') {
        app.openSpace('progress');
        const { measureSessionScreen } = await import('./measure-session-view.js');
        if (state.parent === true && app.nav?.openScreen) app.nav.openScreen(() => measureSessionScreen(app.nav), app.homeScreen);
        return;
      }
      app.openSpace(dest.space);
    } catch (error) {
      warn('profile_open_failed', error);
    }
  }

  // ---------- Encart de première ouverture : la rangée « Vous êtes professionnel ? » ----------
  // Le bouton principal du parent ne change pas : une seule action principale (règle L6-e).
  function proRow() {
    const t = profileStrings(state.lang);
    return h('div', { class: 'profile-pro-row', role: 'group', 'aria-label': t.proQuestion },
      h('p', { class: 'profile-pro-question' }, t.proQuestion),
      h('div', { class: 'profile-pro-buttons' }, PROFILE_IDS.filter((id) => PROFILES[id].pro).map((id) => h('button', {
        type: 'button', class: 'btn ghost profile-pro-btn', 'data-profile': id,
        onclick: () => { void open(id); },
      }, h('span', { class: 'profile-pro-icon', 'aria-hidden': 'true' }, appIcon(PROFILES[id].icon, 16)), t[`name_${id}`]))));
  }

  // ---------- Démarrage professionnel en trois étapes : langue, départ, espace prêt ----------
  async function open(profileId) {
    if (!isProfileId(profileId) || profileId === 'parent') {
      app.openOnboarding?.();
      return;
    }
    let chosenLang = ['fr', 'dr', 'ar'].includes(state.lang) ? state.lang : 'fr';
    let step = 1;
    const destinations = profileDestinations(profileId);
    let start = destinations[0]?.id || 'grille';
    let hideGames = profileId === 'ecole';
    const mount = h('div', { class: 'onboarding-root profile-root', dir: htmlDirFor(chosenLang) });
    const languages = ['fr', 'dr', 'ar'].map((code) => LANGS.find((lang) => lang.code === code)).filter(Boolean);

    function langStep(t) {
      return h('div', { class: 'onboarding-steps' },
        h('h2', { class: 'onboarding-title' }, t.langTitle),
        h('div', { class: 'onboarding-langs' }, languages.map((lang) => {
          const active = lang.code === chosenLang;
          return h('button', {
            type: 'button', class: `btn ghost onboarding-lang${active ? ' active' : ''}`,
            'data-profile-lang': lang.code, dir: lang.rtl ? 'rtl' : 'ltr', 'aria-pressed': String(active),
            onclick: () => { chosenLang = lang.code; step = 2; render(); },
          },
          h('span', { class: 'onboarding-lang-flag', 'aria-hidden': 'true' }, LANG_FLAGS[lang.code] || lang.flag),
          h('span', { class: 'onboarding-lang-main' }, h('b', {}, lang.name)),
          h('span', { class: 'onboarding-lang-mark', 'aria-hidden': 'true' }, appIcon(active ? 'check' : 'chevron', 18)));
        })));
    }

    function startStep(t) {
      const studyBox = profileId === 'ecole' ? h('label', { class: 'profile-study' },
        h('input', {
          type: 'checkbox', id: 'profile-study', checked: hideGames ? true : null,
          onchange: (event) => { hideGames = Boolean(event.target.checked); },
        }),
        h('span', {}, h('b', {}, t.studyLabel), h('small', {}, t.studyNote))) : null;
      return h('div', { class: 'onboarding-block' },
        h('h2', { class: 'onboarding-title' }, t.startTitle),
        h('div', { class: 'profile-dests' }, destinations.map((dest) => {
          const on = dest.id === start;
          return h('button', {
            type: 'button', class: `profile-dest${on ? ' on' : ''}`, 'aria-pressed': String(on), 'data-dest': dest.id,
            onclick: () => { start = dest.id; render(); },
          },
          h('span', { class: 'profile-dest-icon', 'aria-hidden': 'true' }, appIcon(dest.icon, 20)),
          h('span', { class: 'profile-dest-text' }, h('b', {}, t[`dest_${dest.id}`]), h('small', {}, t[`destNote_${dest.id}`])),
          h('span', { class: 'onboarding-lang-mark', 'aria-hidden': 'true' }, appIcon(on ? 'check' : 'chevron', 18)));
        })),
        studyBox,
        h('div', { class: 'onboarding-nav' },
          h('button', { type: 'button', class: 'btn primary onboarding-next', id: 'profile-next', onclick: () => { step = 3; render(); } }, t.next)));
    }

    // Lot AL (A07-03) : un départ dans un espace adulte (cabinet, suivi) ouvre le mode adulte. Il demande donc le même geste que le
    // cadenas : garder le doigt 3 secondes, sur ce bouton. Un simple toucher (celui d'un enfant) dit seulement quoi faire.
    function finishButton(t) {
      const adult = !state.parent && destinations.find((item) => item.id === start)?.adult === true;
      const button = h('button', { type: 'button', class: 'btn primary onboarding-finish', id: 'profile-finish' }, t.open);
      if (!adult) { button.onclick = () => { void complete(); }; return [button]; }
      const hint = h('p', { class: 'note', role: 'status', id: 'profile-finish-hint' }, ui('holdAdult3s', chosenLang));
      button.style.touchAction = 'none';
      button.setAttribute('aria-describedby', 'profile-finish-hint');
      const sheet = feuilleAppui();
      appuiLong(button, { ouvrir: () => { void complete(); }, debut: () => sheet.montrer(chosenLang), fin: () => sheet.cacher() });
      return [button, hint];
    }

    function readyStep(t) {
      return h('div', { class: 'onboarding-block' },
        h('h2', { class: 'onboarding-title' }, t.readyTitle),
        h('p', { class: 'onboarding-subtitle' }, t.readyHome),
        h('ul', { class: 'profile-ready-list pro-card pro-card--soft' }, destinations.map((dest) => h('li', {},
          h('span', { class: 'profile-dest-icon', 'aria-hidden': 'true' }, appIcon(dest.icon, 16)),
          t[`dest_${dest.id}`]))),
        finishButton(t),
        h('div', { class: 'pro-banner pro-banner--ok onboarding-privacy', style: 'margin-top:10px' }, appIcon('shield', 16), t.privacy));
    }

    function render() {
      const t = profileStrings(chosenLang);
      const labels = { 1: t.stepLang, 2: t.stepStart, 3: t.stepReady };
      const action = step === 1
        ? h('button', { type: 'button', class: 'btn ghost onboarding-skip', onclick: () => { app.nav?.back?.(); } }, t.later)
        : h('button', { type: 'button', class: 'btn ghost onboarding-skip', id: 'profile-back', onclick: () => { step -= 1; render(); } }, t.back);
      const body = step === 1 ? langStep(t) : step === 2 ? startStep(t) : readyStep(t);
      mount.setAttribute('dir', htmlDirFor(chosenLang));
      mount.replaceChildren(h('div', { class: 'screen onboarding profile-journey', 'data-step': String(step), 'data-profile': profileId, dir: htmlDirFor(chosenLang) },
        h('div', { class: 'onboarding-steprow' },
          h('span', { class: 'onboarding-stepcount' }, labels[step]),
          action),
        h('div', { class: 'onboarding-progress', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': '3', 'aria-valuenow': String(step), 'aria-label': `${step} / 3` },
          h('i', { style: `width:${Math.round((step / 3) * 100)}%` })),
        h('p', { class: 'profile-who' }, appIcon(PROFILES[profileId].icon, 16), t[`name_${profileId}`]),
        body));
    }

    let finishing = false; // Lot AL (A20-06) : un double toucher ne termine pas le démarrage deux fois
    async function complete() {
      if (finishing) return;
      finishing = true;
      try {
        writeUsageProfile(profileId);
        // L'encart parent ne revient plus : ce téléphone a déjà son démarrage.
        await db.setSetting(ONBOARDING_KEY, true).catch((error) => warn('profile_onboarding_flag_failed', error));
        await app.onboardingDone?.(); // Lot AL (A20-04) : l'encart part aussi de l'accueil déjà ouvert
        if (profileId === 'ecole') {
          const { saved } = await setStudyMode(hideGames);
          if (hideGames && !saved) window.alert(arabicText(ETUDE_NON_GARDEE)); // Lot AL (A21-19) : les jeux reviendraient demain sans le dire
        }
        if (typeof app.setLang === 'function') await app.setLang(chosenLang);
        const dest = destinations.find((item) => item.id === start) || destinations[0];
        // Fin du démarrage : un adulte a gardé le doigt 3 secondes (finishButton), les espaces adultes s'ouvrent.
        // Il referme le cadenas d'un toucher, comme d'habitude.
        if (dest?.adult) state.parent = true;
        // Lot AL (A08-49) : tout redessiner d'abord, ouvrir l'écran choisi ensuite. Avant, le tableau de bord
        // redessiné recouvrait « Noter une séance » qui venait de s'ouvrir.
        if (typeof app.renderAll === 'function') app.renderAll();
        await goTo(dest);
      } catch (error) {
        warn('profile_finish_failed', error);
      } finally {
        finishing = false;
      }
    }

    render();
    app.nav.openScreen(() => mount, app.homeScreen);
  }

  // ---------- Accueil : les portes du profil professionnel ----------
  function homeStrip() {
    const profileId = readUsageProfile();
    if (!PROFILES[profileId].pro) return null;
    const t = profileStrings(state.lang);
    const doors = profileHomeDoors(profileId);
    return h('section', { class: 'profile-home', 'data-profile': profileId, 'aria-label': t[`homeTitle_${profileId}`] },
      h('h2', { class: 'profile-home-title' }, appIcon(PROFILES[profileId].icon, 18), t[`homeTitle_${profileId}`]),
      h('div', { class: 'profile-home-doors' }, doors.map((dest) => {
        // Lot AL (A21-21) : en mode étude, une porte vers un espace caché reste fermée pour l'enfant.
        const locked = (dest.adult || !spaceVisibleInStudy(dest.space)) && !state.parent;
        return h('button', {
          type: 'button', class: `profile-home-door${locked ? ' is-locked' : ''}`, 'data-dest': dest.id,
          'aria-disabled': locked ? 'true' : null,
          onclick: () => { if (!locked) void goTo(dest); },
        },
        h('span', { class: 'profile-dest-icon', 'aria-hidden': 'true' }, appIcon(dest.icon, 18)),
        h('span', {}, t[`dest_${dest.id}`]),
        locked ? h('span', { class: 'adult-door-lock', 'aria-hidden': 'true' }, appIcon('lock', 15)) : null);
      })),
      doors.some((dest) => dest.adult) && !state.parent ? h('p', { class: 'profile-home-note note' }, t.homeLocked) : null);
  }

  // ---------- Mode adulte : la ligne « Profil de cet appareil · Changer » ----------
  function profileLine() {
    if (!state.parent) return null;
    const t = profileStrings(state.lang);
    const profileId = readUsageProfile();
    return h('button', { type: 'button', class: 'home-adult profile-line', onclick: () => openPicker() },
      h('span', { class: 'adult-door-lock', 'aria-hidden': 'true' }, appIcon(PROFILES[profileId].icon, 17)),
      h('span', {}, t.profileLine, h('b', {}, t[`name_${profileId}`]), ' · ', t.change));
  }

  // Écran de choix du profil (mode adulte). Rien n'est effacé, seul l'accueil change.
  function openPicker() {
    const t = profileStrings(state.lang);
    const current = readUsageProfile();
    const status = h('p', { class: 'note', role: 'status' });
    const screen = h('div', { class: 'screen profile-picker', dir: htmlDirFor(state.lang) },
      h('h2', {}, t.changeTitle),
      h('p', { class: 'note' }, t.changeNote),
      h('div', { class: 'profile-dests' }, PROFILE_IDS.map((id) => h('button', {
        type: 'button', class: `profile-dest${id === current ? ' on' : ''}`, 'aria-pressed': String(id === current), 'data-profile': id,
        onclick: () => {
          if (!writeUsageProfile(id)) return;
          status.textContent = t.saved;
          screen.querySelectorAll('.profile-dest').forEach((node) => {
            const on = node.dataset.profile === id;
            node.classList.toggle('on', on);
            node.setAttribute('aria-pressed', String(on));
          });
        },
      },
      h('span', { class: 'profile-dest-icon', 'aria-hidden': 'true' }, appIcon(PROFILES[id].icon, 20)),
      h('span', { class: 'profile-dest-text' }, h('b', {}, t[`name_${id}`]), h('small', {}, t[`sub_${id}`]))))),
      status);
    try {
      app.nav.openScreen(() => screen, app.homeScreen);
    } catch (error) {
      warn('profile_picker_failed', error);
    }
  }

  return { proRow, open, homeStrip, profileLine, openPicker };
}

// Branché depuis views.js : app.js reste sous 700 lignes (règle LCode-01).
export function installProfileJourney(app) {
  const journey = createProfileJourney(app);
  app.profileProRow = () => journey.proRow();
  app.profileHomeStrip = () => journey.homeStrip();
  app.profileLine = () => journey.profileLine();
  app.openProfileJourney = (id) => journey.open(id);
  return journey;
}
