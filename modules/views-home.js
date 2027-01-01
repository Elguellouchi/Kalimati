// views-home.js — écran d'accueil et état des voix amazighes.
// v10.62 : section déplacée telle quelle depuis modules/views.js (Lot 17, LCode-03).
// Dépendances : util, speech, clinic-i18n, languages, parler-textes, version, study-mode, voice-packs, aba, error-log.
// API exportée : createHomeViews(app, { openSpace, wordOfWeekBox }).
// État partagé : state.lang, state.parent (lecture seule).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (date de la sauvegarde illisible).
// Tests : tools/e2e/ (accueil, mot de la semaine) ; tools/test-lot4-qualite.mjs.
import { h, svgNode } from './util.js';
import { aRefaire, lireEtat, phraseAccueil } from './etat-sauvegarde.js'; // Lot 1 (1.h)
import { lastAmazighPlay, speak } from '../speech.js';
import { clinicT } from './clinic-i18n.js';
import { isAmazighLang, langInfo, ui } from './languages.js';
import { texteParler } from './parler-textes.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { APP_VERSION } from './version.js';
import { isStudyMode, tileVisibleInStudy } from './study-mode.js';
import { amazighAutoStep, amazighVoiceStatus, autoInstallAmazighVoicePack, retryAmazighVoicePack } from './voice-packs.js';
import { firstName } from './aba.js';
import { appIcon } from './ui-icons.js';
import { homeNowCard } from './home-now.js';
import { listChildren } from './child-profiles.js';
import { amazighVoicesScreen } from './amazigh-voices-screen.js';
import { skyBanner } from './sky-banner.js';
import { periodHomeCard } from './focus-goals-ui.js';

export function createHomeViews(app, deps) {
  const { openSpace, wordOfWeekBox = () => null } = deps;
  const state = app.state;
  const sayMenu = (...args) => app.sayMenu(...args);

  // ---------- Écran d'accueil : quatre tuiles pastel, une par espace (E01) ----------
  // Le nom de l'icône au trait voyage avec la tuile : les commandes de l'enfant ne sont jamais
  // des emoji (règle du Lot I). Le nom affiché vient des fichiers de langue, jamais du code.
  const HOME_TILES = [
    ['talk', 'chat', 'sTalk', 'tile-talk'],
    ['session', 'gamepad', 'sPlay', 'tile-play'],
    ['routines', 'calendar', 'sDay', 'tile-day'],
    ['emotions', 'smile', 'sFeel', 'tile-feel'],
  ];

  // Le plant de la pastille : dessiné localement, même forme que la maquette E01.
  // Important : le SVG passe par svgNode(), qui crée un vrai élément SVG.
  // Avec h('svg', …), le navigateur fabriquait une balise HTML inconnue : la pousse
  // n'était jamais dessinée (constaté sur E01 avant correction).
  // xmlns est obligatoire : sans lui, le SVG analysé n'appartient à aucun espace de noms
  // et le navigateur le traite comme une balise HTML inconnue (donc invisible).
  const SPROUT_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21v-8"/><path d="M12 13.5c0-4.1 2.7-7 7-7 0 4.1-3 7-7 7Z"/><path d="M12 15.5c0-3.1-2.2-5.5-5.6-5.5 0 3.2 2.3 5.5 5.6 5.5Z"/></svg>';
  const sproutIcon = () => svgNode(SPROUT_SVG);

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
    if (state.parent) {
      const note = h('span', { class: 'adult-door-note' });
      fillBackupNote(note);
      return h('button', {
        type: 'button', class: 'home-adult adult-door is-parent', 'aria-pressed': String(state.parent),
        onclick: () => openSpace('progress'),
      },
      h('span', { class: 'adult-door-text' },
        h('strong', {}, 'Réglages et suivi'),
        h('span', { class: 'adult-door-mid', 'aria-hidden': 'true' }, ' · '),
        note),
      h('span', { class: 'adult-door-chevron', 'aria-hidden': 'true' }, appIcon('chevron', 17)));
    }
    return h('button', {
      type: 'button', class: 'home-adult adult-door', 'aria-pressed': String(state.parent),
      onclick: () => openSpace('progress'),
    },
    h('span', { class: 'adult-door-text' }, 'Espace adulte · progrès et réglages'),
    h('span', { class: 'adult-door-lock', 'aria-hidden': 'true' }, appIcon('lock', 17)));
  }

  // La sauvegarde se lit dans le téléphone, sans réseau. Le texte se remplit dès que la base répond.
  function fillBackupNote(node) {
    if (!node) return;
    lireEtat().then((etat) => {
      if (!node.isConnected) return;
      node.textContent = phraseAccueil(etat);
      node.classList.toggle('late', aRefaire(etat));
    }).catch(() => {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'backup_age_read_failed', { module: 'modules/views-home.js', sev: 'warn' });
      if (node.isConnected) node.textContent = 'Sauvegarde : voir les réglages';
    });
  }

  // Lot 1 (1.h) : une sauvegarde faite dans les réglages, l'accueil encore dessous, se lit tout de suite.
  // Commencée et pas finie : pareil (01/01/2027).
  for (const nouvelle of ['kalimati-sauvegarde-faite', 'kalimati-sauvegarde-commencee']) document.addEventListener(nouvelle, () => fillBackupNote(document.querySelector('.adult-door-note')));

  // P01 : la ligne du bas dit la version, l’essai et le nombre d’enfants sur ce téléphone.
  function parentVersionLine() {
    const parts = [`Kalimati ${APP_VERSION}`];
    if (globalThis.KalimatiStorage?.isTrial?.()) parts.push('essai');
    const kids = listChildren().length || 1;
    parts.push(kids > 1 ? `${kids} enfants sur ce téléphone` : '1 enfant sur ce téléphone');
    return parts.join(' · ');
  }

  function plansProBox() {
    const box = h('div', { class: 'plans-pro' });
    import('./plan-famille.js').then(({ remplirPlansPro }) => remplirPlansPro(box, { lang: state.lang }))
      .catch((error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `plans_pro_load_failed:${error?.name || 'error'}`, { module: 'views-home.js', sev: 'warn' }));
    return box;
  }

  const spokenLang = () => (isAmazighLang(state.lang) ? 'fr' : state.lang); // aucune voix du téléphone ne lit l'amazigh
  function homeScreen() {
    const kidName = firstName(state.lang);
    const hello = `${ui('hello', state.lang)} ${kidName} !`;
    // Lot design B : l’encart de première ouverture est construit avant la grille,
    // pour rester hors du flux enfant même si le code de la grille est lu d’abord.
    const firstRunCallout = app.onboardingCallout?.() || null;
    // Quatre tuiles pastel, une par espace (E01/P01).
    const tiles = h('div', { class: 'home-grid' }, HOME_TILES.filter(([id]) => tileVisibleInStudy(id)).map(([id, icon, subKey, cls]) => h('button', {
      // Lot AL (A08-11) : l'écran d'abord, la voix ensuite, dans le même toucher. Changer d'écran coupe la voix en cours.
      type: 'button', class: `home-tile ${cls}`, onclick: () => { openSpace(id); sayMenu(id); },
    }, h('span', { class: 'ht-icon', 'aria-hidden': 'true' }, appIcon(icon, 24)), h('strong', {}, ui(id, state.lang)), h('small', {}, ui(subKey, state.lang)))));
    // v10.15 : les ateliers cliniques ont une grande tuile à part (séance guidée, matrices, cahier de vie…).
    // Lot 8 (L8-02) : en mode étude, ils contiennent le ballon et le masque : la tuile est cachée.
    const clinicTile = !isStudyMode() ? h('button', {
      type: 'button', class: 'home-tile tile-clinic',
      onclick: () => { openSpace('clinique'); speak(clinicT('clinic', spokenLang()), { lang: spokenLang() }); },
    }, h('span', { class: 'ht-icon', 'aria-hidden': 'true' }, appIcon('sparkle', 24)), h('strong', {}, clinicT('tClinic', state.lang)), h('small', {}, clinicT('sClinic', state.lang))) : null;
    // E16 : en mode étude, l’atelier reste visible mais derrière un cadenas : jamais les jeux seuls.
    const studyAtelier = isStudyMode() ? h('button', {
      type: 'button', class: 'home-tile tile-atelier',
      onclick: () => { if (state.parent) openSpace('clinique'); },
    },
    h('span', { class: 'ht-icon', 'aria-hidden': 'true' }, appIcon('sparkle', 24)),
    h('strong', {}, clinicT('tClinic', state.lang)),
    h('small', { class: 'ht-note' }, `${texteParler('avecAdulte', state.lang)} `, appIcon('lock', 13))) : null;
    return h('div', { class: 'screen home' },
      parentModeBanner(),
      // Lot L (L3-d) : le ciel du moment, sans animation, lisible dans les trois thèmes.
      skyBanner(state.lang),
      // E16 : le mode étude se dit en une ligne douce, au-dessus de l’accueil.
      isStudyMode() ? h('p', { class: 'ds-banner ds-banner--info study-banner', role: 'status' },
        h('span', { class: 'ds-banner-icon', 'aria-hidden': 'true' }, appIcon('book', 18)),
        h('span', {}, texteParler('modeEtude', state.lang))) : null,
      // Lot design B : la première ouverture est un encart à part, au-dessus du flux enfant.
      firstRunCallout,
      // Lot X (L X-15) : carte « Pour cette période » en mode adulte seulement.
      state.parent ? periodHomeCard({ lang: state.lang }) : null,
      // Lot AM : le plan du psychologue et celui de l'orthophoniste. Boîte vide (donc invisible) tant qu'aucun plan n'est reçu.
      state.parent ? plansProBox() : null,
      // Lot U : un profil professionnel voit d'abord ses propres portes (cabinet, ateliers, école), cadenas ouvert seulement (11.10).
      app.profileHomeStrip?.() || null,
      // Lot I (E01) : une seule ligne de bienvenue — la pastille verte, le prénom, la question.
      h('button', { type: 'button', class: 'home-hello hello', onclick: () => sayMenu('hello', ` ${kidName} !`) },
        h('span', { class: 'hello-avatar avatar', 'aria-hidden': 'true' }, sproutIcon()),
        h('span', { class: 'hello-text' },
          h('strong', { class: 'hello-name' }, hello),
          h('span', { class: 'hello-sub' }, ui('ask', state.lang)))),
      tiles,
      // Lot I (E01/P01) : la carte « Maintenant » lit la routine du jour dans le téléphone.
      // En mode parent, la maquette P01 montre directement la ligne « Réglages et suivi ».
      state.parent ? null : homeNowCard(() => openSpace('routines')),
      h('div', { class: 'home-adults' },
        adultDoor(),
        // v10.16 : cabinet multi-patients du psychologue / orthophoniste (fiches pseudonymisées).
        // Lot design B : visible seulement une fois le mode parent ouvert (une seule porte pour l'enfant).
        state.parent ? h('button', { type: 'button', class: 'home-adult home-therapist', onclick: () => openSpace('cabinet') },
          h('span', { class: 'adult-door-lock', 'aria-hidden': 'true' }, appIcon('stethoscope', 17)),
          h('span', {}, 'Espace thérapeute · cabinet de plusieurs enfants')) : null,
        // Lot U : en mode adulte, le profil de l'appareil se lit et se change ici.
        app.profileLine?.() || null),
      // P01 : en mode parent, la même ligne dit aussi l’essai et le nombre d’enfants.
      h('p', { class: 'app-version' }, state.parent ? parentVersionLine() : texteParler('version', state.lang, { v: APP_VERSION })),
      // Les ateliers cliniques restent accessibles, sous la ligne de version :
      // les maquettes E01 et P01 montrent d'abord les quatre espaces et la porte adulte.
      clinicTile,
      studyAtelier,
      // L7-03 : l'encart « Mot de la semaine » ne s'affiche qu'en mode parent, sous le pli.
      state.parent ? wordOfWeekBox() : null,
      amazighVoiceBox());
  }

  // ---------- Lot design J (E17) : la porte discrète vers la fiche « Voix amazighes » ----------
  // La ligne d'état garde son identifiant #amz-status et son bouton .amz-retry ;
  // la fiche, elle, montre une carte par variété avec le vrai nombre de cartes prêtes.
  function amazighVoiceBox() {
    const line = amazighVoiceLine();
    if (!line) return null;
    return h('div', { class: 'amz-home' },
      line,
      h('button', {
        type: 'button',
        id: 'amz-open',
        class: 'amz-open',
        onclick: () => app.nav?.openScreen?.(() => amazighVoicesScreen(app.nav, state, homeScreen), homeScreen),
      }, appIcon('mic', 16), 'Voir les voix amazighes'));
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
    // Lot AL (A08-47) : s.ready compte aussi les voix enregistrées par le parent. Une seule voix à lui faisait dire
    // « Voix prêtes » alors que le pack n'était pas arrivé, et cachait « Réessayer ».
    else if (s.pack) text = `🔊 Voix ${name} prêtes : ${s.pack} cartes${kind}.`;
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
    const own = s.loaded && !s.downloading ? s.ready - s.pack : 0;
    const note = amazighPlayNote();
    line.replaceChildren(
      h('p', {}, text, retry ? h('button', {
        type: 'button', class: 'btn ghost amz-retry',
        onclick: () => { retryAmazighVoicePack(state.lang); fillAmazighVoiceLine(line); },
      }, '🔄 Réessayer') : null),
      own > 0 ? h('p', {}, own > 1 ? `🎙️ ${own} cartes enregistrées par vous.` : '🎙️ 1 carte enregistrée par vous.') : null,
      note ? h('p', {}, note) : null);
  }

  return { homeScreen, fillAmazighVoiceLine };
}
