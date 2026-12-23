// network-screen.js — écran « Réseau — mode équipe » (maquette T07).
// Rôle : montrer le Socle clinique actif, le vrai interrupteur du Mode équipe, le compteur
// anonyme d'installations (seule exception réseau par défaut, interruptible), ce qui sort
// du téléphone et ce qui y reste, et revenir au silence réseau d'un seul geste.
// Une seule requête est possible depuis cet écran : après deux touchers, effacer la copie chiffrée
// du serveur quand le Mode équipe est actif et qu'Internet répond. Sans Internet, rien ne sort.
// Le compteur d'installations n'envoie rien depuis cet écran : la case à cocher écrit seulement
// le refus (install-count.js fait le reste, une seule fois).
// Dépendances : db.js, util.js, ui-icons.js, network-policy.js, team-mode.js, cloud-sync.js, cloud-cohort.js, sync-oubli.js, relay-erase.js, error-log.js, languages.js, install-count.js, install-count-texts.js, store-app.js (Lot AB), ce-qui-part.js.
// API exportée : networkScreen(nav).
// État partagé : aucun (le mode réseau vit dans network-policy.js ; l'armement de l'effacement est local à l'écran).
// Journal erreurs : LOG_TYPES.JS_RUNTIME si le changement de mode, l'effacement ou l'interrupteur du compteur échoue.
// Tests : tools/test-clinical-mode.mjs, tools/test-lot4-qualite.mjs, tools/test-lot-n5.mjs, tools/capture-lot-i.mjs (X08), tests du Lot T.
import * as db from '../db.js';
import { h, skeleton } from './util.js';
import { appIcon } from './ui-icons.js';
import { NETWORK_MODE_KEY, NETWORK_MODE_TEAM, isForcedOffline, isTeamMode, setTeamMode } from './network-policy.js';
import { applyStrictClinicalMode } from './team-mode.js';
import { LAST_SYNC_KEY, getCloudSyncConfig, isTrial } from './cloud-sync.js';
import { deleteEncryptedRelayBundle } from './cloud-cohort.js';
import { avantOubli } from './sync-oubli.js';
import { RELAY_ARM_WINDOW_MS, eraseOutcomeMessage, eraseServerRelay, relayEraseConfirmation } from './relay-erase.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { installCountTexts } from './install-count-texts.js';
import { compteurPossible, readInstallCountState, setInstallCountRefused } from './install-count.js';
import { getDarijaScript, isDarijaScript, htmlDirFor, htmlLangFor } from './languages.js';
import { isStoreApp, storeAppTexts } from './store-app.js'; // Lot AB (v10.96)
import { ceQuiPart } from './ce-qui-part.js';

const noterEcran = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'modules/network-screen.js' });

// Le salon est l'empreinte réelle de la clé familiale, écrite après un envoi (cloud-sync.js).
async function readRoom() {
  try {
    const lastSync = await db.getSetting(LAST_SYNC_KEY);
    return lastSync && typeof lastSync === 'object' ? lastSync : null;
  } catch (error) {
    noterEcran('network_room_read_failed', error);
    return null;
  }
}

const lastSyncText = (lastSync) => {
  if (!lastSync?.lastSyncAt) return '';
  const day = new Date(lastSync.lastSyncAt);
  const heure = day.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return `Dernier envoi : ${day.toLocaleDateString('fr-FR')} à ${heure}`;
};

// Statut affiché sous la case du compteur : toujours l'état réel, jamais une promesse.
// Version d'essai ou refus : arrêté. Un envoi encore dû : en attente d'Internet.
// Sinon, un « +1 » déjà parti : déjà compté. Sinon : arrêté.
function installCountStatus(installState, trial, texts) {
  const ouverture = installState?.ouverture || {};
  const accueil = installState?.ecranAccueil || {};
  // Lot AL (A04-29) : mode étude ou adresse inconnue, aucun « +1 » ne peut partir d'ici.
  if (trial || installState?.refused || isForcedOffline() || !compteurPossible()) return texts.stopped;
  if (ouverture.status === 'a_envoyer' || accueil.status === 'a_envoyer') return texts.pending;
  if (ouverture.status === 'envoye' || accueil.status === 'envoye') return texts.sent;
  return texts.stopped;
}

const ETUDE_EN_COURS = 'Mode étude en cours : le réseau reste coupé. Votre choix reviendra à la fin du mode étude.';

export function networkScreen(nav) {
  const body = h('div', { class: 'pro-stack net-body', 'aria-busy': 'true' }, skeleton(3, 'Chargement du réseau'));
  const subtitle = h('p', { class: 'pro-sub' }, 'Lecture en cours');
  const screen = h('div', { class: 'screen net-screen' },
    h('div', { class: 'pro-head net-head' },
      h('button', { type: 'button', class: 'pro-round', 'aria-label': 'Retour', onclick: () => nav?.back?.() }, appIcon('arrow-left', 18)),
      h('div', { class: 'pro-titles' }, h('h2', {}, 'Réseau'), subtitle)),
    body);

  let busy = false;
  async function switchMode(enabled, message) {
    if (busy) return;
    busy = true;
    let garde = false;
    try {
      if (enabled) {
        await setTeamMode(true);
        garde = (await db.getSetting(NETWORK_MODE_KEY)) === NETWORK_MODE_TEAM; // relu : setTeamMode ne dit pas si l'écriture a échoué
      } else garde = (await applyStrictClinicalMode()) !== false;
    } catch (error) {
      noterEcran('network_mode_switch_failed', error);
    }
    busy = false;
    // Lot AL (A04-42, A05-26) : le message suit le résultat, pas le geste. Mêmes phrases que la boîte Réseau (team-mode.js).
    if (enabled && isForcedOffline()) await paint(ETUDE_EN_COURS);
    else await paint(garde ? message : '⚠️ Ce choix vaut pour cette fois seulement : il n’a pas pu être gardé. La mémoire du téléphone est peut-être pleine. Libérez de la place, puis recommencez.');
  }

  // Effacement du relais : un premier toucher arme, un second confirme. En Mode équipe avec
  // Internet, la copie serveur part d'abord ; la clé familiale n'est oubliée qu'après.
  // Aucune donnée de l'enfant touchée (relay-erase.js n'écrit que des réglages de relais).
  async function eraseRelay() {
    if (busy) return;
    busy = true;
    let report = null;
    try {
      report = await eraseServerRelay({
        store: db,
        applyStrictClinicalMode,
        deleteServerCopy: deleteEncryptedRelayBundle,
        avantOubli: async () => avantOubli(await getCloudSyncConfig({ creer: false })),
        teamMode: isTeamMode(),
        online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
        trial: isTrial(),
      });
    } catch (error) {
      noterEcran('relay_erase_screen_failed', error);
    }
    busy = false;
    await paint(eraseOutcomeMessage(report));
  }

  function socleCard(cut, texts) {
    return h('section', { class: `pro-card net-socle${cut ? ' is-cut' : ''}` },
      h('div', { class: 'pro-rowline' },
        h('div', { class: 'pro-grow' },
          h('strong', { class: 'net-card-title' }, 'Socle clinique'),
          h('p', { class: 'pro-note' }, cut ? texts.socle : 'Réseau autorisé fonction par fonction')),
        h('span', { class: `pro-chip pro-chip--${cut ? 'done' : 'todo'}` },
          appIcon(cut ? 'check' : 'x', 13), cut ? 'actif' : 'désactivé')),
      h('p', { class: 'pro-note net-sub' },
        cut
          ? 'Tout fonctionne sans Internet : cartes, voix, essais, sauvegardes.'
          : 'La synchro et les images en ligne restent éteintes une par une : chaque fonction garde son propre réglage.'));
  }

  // Carte « Compteur d'installations » : un seul interrupteur, un texte vrai, aucun rouge ni alerte.
  // La case n'envoie rien elle-même : elle enregistre seulement le refus (ou l'accord) dans
  // install-count.js, puis l'écran se redessine avec le statut réel. Désactivée dans /essai/.
  // Lot AB (v10.96) : textes de l'application des stores, posés à chaque dessin de l'écran.
  let storeTexts = storeAppTexts('fr');
  let storeDir = 'ltr';
  let storeLang = 'fr';

  function installCountCard(installState, texts, dir, langAttr, trial) {
    // Lot AB : dans l'appli des stores, aucun compteur ne part ; on le dit sans case à cocher.
    if (isStoreApp()) {
      return h('section', { class: 'pro-card net-install-count net-store-app', dir, lang: langAttr },
        h('h3', { class: 'net-card-title' }, texts.title),
        h('p', { class: 'pro-note' }, storeTexts.counter));
    }
    const checked = !trial && !installState?.refused;
    const toggle = h('input', {
      type: 'checkbox', class: 'install-count-toggle',
      checked: checked ? true : null, disabled: trial ? true : null,
    });
    toggle.onchange = async () => {
      let ecrit = false;
      try {
        ecrit = (await setInstallCountRefused(!toggle.checked))?.ecrit !== false;
      } catch (error) {
        noterEcran('network_install_count_toggle_failed', error);
      }
      await paint(ecrit ? '' : '⚠️ Le choix n’a pas pu être enregistré. Réessayez.');
    };
    return h('section', { class: 'pro-card net-install-count', dir, lang: langAttr },
      h('h3', { class: 'net-card-title' }, texts.title),
      h('label', { class: 'check' }, toggle, ' ', texts.label),
      h('p', { class: 'pro-note' }, texts.note),
      // Sans role="status" : le statut doux de l'écran (role="status") reste unique pour les tests.
      h('p', { class: 'pro-note net-install-status' }, installCountStatus(installState, trial, texts)));
  }

  function teamCard(team) {
    // Lot AB : dans l'appli des stores, le Mode équipe reste sur la version web (pas d'interrupteur).
    if (isStoreApp()) {
      return h('section', { class: 'pro-card net-store-app', dir: storeDir, lang: storeLang },
        h('p', { class: 'pro-note net-store-note' }, storeTexts.team));
    }
    const etude = isForcedOffline(); // A05-45 : le mode étude verrouille le réseau ; la case est grisée et on dit pourquoi
    const toggle = h('input', { type: 'checkbox', class: 'pro-switch', checked: team ? 'checked' : null, disabled: etude ? true : null });
    toggle.onchange = () => switchMode(toggle.checked, toggle.checked
      ? 'Mode équipe activé. Les fonctions réseau restent éteintes une par une.'
      : 'Retour au Socle clinique : la synchro, la cohorte, les images en ligne et la voix Google sont éteintes.');
    return h('section', { class: 'pro-card' },
      h('label', { class: 'pro-switch-row' },
        h('span', { class: 'pro-switch-text' }, 'Partager les dossiers avec l’équipe',
          h('span', { class: 'pro-switch-note' }, 'Facultatif et réversible à tout moment')),
        h('span', { class: 'net-switch-label' }, toggle)),
      etude ? h('p', { class: 'pro-note' }, ETUDE_EN_COURS) : null,
      h('div', { class: 'net-chips' },
        h('span', { class: 'pro-chip pro-chip--done' }, appIcon('lock', 13), 'paquet chiffré'),
        h('span', { class: 'pro-chip pro-chip--info' }, appIcon('x', 13), 'jamais dans /essai/')));
  }

  // Lot AL (A04-35, A04-43, A20-23) : la vraie liste, avec l'envoi automatique s'il est activé, et rien sur le compteur dans l'appli des stores.
  function whatLeavesCard(auto) {
    const { intro, suite, liste } = ceQuiPart({ store: isStoreApp() }); // une seule liste pour tous les écrans
    const sorties = isStoreApp() ? [h('p', { class: 'pro-note' }, intro)] : [
      h('p', { class: 'pro-note' }, intro),
      h('p', { class: 'pro-note' }, suite),
      h('ul', { class: 'pro-note' }, liste.map((ligne) => h('li', {}, ligne))),
      h('p', { class: 'pro-note' }, 'Dans la synchro : les cartes sans image, les essais, les notes ABA, ABC et orthophonie, les bilans, le carnet du jour et ses notes, les histoires, les routines, les objectifs et les réglages partagés. Le prénom du profil en fait partie.'),
      auto ? h('p', { class: 'pro-note' }, 'L’envoi automatique est activé : Kalimati envoie aussi à chaque ouverture.') : null,
      h('p', { class: 'pro-note net-sub' }, 'Les photos et les voix ne partent que si la case « inclure les photos et les voix » est cochée. Les enregistrements de la voix de l’enfant ne partent jamais.')];
    return h('section', { class: 'pro-card' },
      h('h3', { class: 'net-card-title' }, 'Ce qui peut sortir'),
      ...sorties,
      h('h3', { class: 'net-card-title net-card-title--gap' }, 'Ce qui reste ici'),
      h('p', { class: 'pro-note' }, 'La base du téléphone garde tout. Les photos, les voix, les journaux et les sauvegardes restent lisibles hors ligne.'));
  }

  // Carte « Relais serveur » : deux temps, sans rouge, avec annulation.
  // Le premier toucher arme (confirmation affichée), le second efface.
  // « Annuler » ou 8 secondes de silence désarment : un toucher isolé n'efface jamais rien.
  function relayCard(lastSync, team) {
    let armedAt = 0;
    let disarmTimer = 0;

    const armBtn = h('button', {
      type: 'button', class: 'pro-btn pro-btn--ghost net-relay-arm', 'aria-describedby': 'relay-erase-note',
      onclick: () => onEraseTap(),
    }, appIcon('wifi-off', 18), 'Effacer le relais serveur');

    const confirmBtn = h('button', {
      type: 'button', class: 'pro-btn pro-btn--ghost net-relay-confirm',
      onclick: () => onEraseTap(),
    }, appIcon('check', 18), 'Oui, effacer le relais');

    const cancelBtn = h('button', {
      type: 'button', class: 'pro-btn pro-btn--quiet net-relay-cancel',
      onclick: () => desarmer(true),
    }, 'Annuler');

    const armedBox = h('div', { class: 'net-relay-step', hidden: true },
      h('div', { class: 'pro-banner pro-banner--warn' }, appIcon('shield', 16),
        h('span', {}, `Encore un toucher : la copie du serveur est effacée d’abord (Mode équipe + Internet), puis ce téléphone oublie la clé familiale, le salon et le dernier envoi. Annuler reste possible pendant ${Math.round(RELAY_ARM_WINDOW_MS / 1000)} secondes.`)),
      confirmBtn,
      cancelBtn);

    function clearTimer() {
      if (disarmTimer) { clearTimeout(disarmTimer); disarmTimer = 0; }
    }

    function desarmer(rendreLeFocus = false) {
      armedAt = 0;
      clearTimer();
      armedBox.hidden = true;
      armBtn.hidden = false;
      if (rendreLeFocus && armBtn.isConnected) armBtn.focus();
    }

    function armer(at) {
      armedAt = at;
      armBtn.hidden = true;
      armedBox.hidden = false;
      clearTimer();
      disarmTimer = setTimeout(() => { if (armedBox.isConnected) desarmer(); }, RELAY_ARM_WINDOW_MS);
      if (confirmBtn.isConnected) confirmBtn.focus();
    }

    // Un seul gestionnaire pour les deux temps : la décision pure dit s'il faut armer ou effacer.
    function onEraseTap() {
      const decision = relayEraseConfirmation({ armedAt });
      if (!decision.confirm) { armer(decision.armedAt); return; }
      armedAt = 0;
      clearTimer();
      eraseRelay();
    }

    return h('section', { class: 'pro-card net-relay' },
      h('h3', { class: 'net-card-title' }, 'Relais serveur'),
      h('p', { class: 'pro-note', id: 'relay-erase-note' },
        'Effacer oublie sur ce téléphone la clé familiale, le salon et le dernier envoi. Les cartes, les essais, les photos et les voix restent ici.'),
      h('p', { class: 'pro-note net-sub' },
        team
          ? 'La copie chiffrée déposée sur le serveur est effacée d’abord. Sans Internet, elle reste : « Synchronisation » permet de la retirer plus tard.'
          : 'Le relais n’est pas joint depuis le Socle clinique : la copie qui y reste se retire dans « Synchronisation », avant de quitter l’équipe.'),
      lastSync?.roomHash ? h('p', { class: 'pro-note net-sub' }, 'Un autre téléphone qui garde la clé peut redéposer une copie.') : null,
      h('div', { class: 'net-chips' },
        lastSync?.roomHash
          ? h('span', { class: 'pro-chip pro-chip--info' }, `Salon #${lastSync.roomHash}`)
          : h('span', { class: 'pro-chip pro-chip--ghost' }, appIcon('x', 13), 'aucun salon gardé ici')),
      armBtn,
      armedBox);
  }

  async function paint(message = '') {
    const lastSync = await readRoom();
    const trial = isTrial();
    const team = isTeamMode();
    const cut = !team;
    const [lang, darijaRaw, installState, cfg] = await Promise.all([
      db.getSetting('lang').catch(() => null),
      db.getSetting('darijaScript').catch(() => null),
      readInstallCountState(),
      getCloudSyncConfig({ creer: false }).catch((error) => { noterEcran('network_sync_config_unread', error); return null; }),
    ]);
    const script = isDarijaScript(darijaRaw) ? darijaRaw : getDarijaScript();
    const texts = installCountTexts(lang || 'fr', script);
    const dir = htmlDirFor(lang || 'fr', script);
    const langAttr = htmlLangFor(lang || 'fr', script);
    storeTexts = storeAppTexts(lang || 'fr', script);
    storeDir = dir;
    storeLang = langAttr;
    subtitle.textContent = team ? 'Mode équipe · réversible' : 'Socle clinique · une seule exception';

    const roomNote = h('p', { class: 'pro-note net-sub' },
      lastSync?.roomHash
        ? 'Le salon est l’empreinte de la clé familiale. Il ne contient ni prénom ni donnée de l’enfant.'
        : 'Le salon apparaît après le premier envoi. Pour rejoindre l’équipe, on partage la clé familiale depuis Synchronisation, jamais dans un groupe.');
    const roomBadge = lastSync?.roomHash
      ? h('span', { class: 'pro-chip pro-chip--info' }, `Salon #${lastSync.roomHash}`)
      : h('span', { class: 'pro-chip pro-chip--ghost' }, appIcon('x', 13), 'aucun code de salle configuré');
    const roomCard = h('section', { class: 'pro-card' },
      h('strong', { class: 'net-card-title' }, 'Code de salle'),
      h('p', { class: 'pro-note' }, lastSyncText(lastSync) || 'Aucun envoi pour le moment'),
      h('div', { class: 'net-chips' }, roomBadge),
      roomNote);

    const status = h('p', { class: 'pro-note net-status', role: 'status', 'aria-live': 'polite' }, message);

    body.replaceChildren(
      socleCard(cut, texts),
      installCountCard(installState, texts, dir, langAttr, trial),
      h('p', { class: 'pro-section' }, 'Mode équipe'),
      teamCard(team),
      h('div', { class: 'pro-banner pro-banner--warn' }, appIcon('shield', 16),
        h('span', {}, 'Activer le Mode équipe ouvre la porte aux fonctions réseau. Chacune reste éteinte jusqu’à son propre réglage, et un coup de « Revenir au Socle clinique » referme ces fonctions ; le compteur anonyme garde son propre interrupteur.')),
      whatLeavesCard(team && !trial && cfg?.autoSyncWifi === true),
      h('p', { class: 'pro-section' }, 'Salon de l’équipe'),
      roomCard,
      h('p', { class: 'pro-section' }, 'Relais serveur'),
      relayCard(lastSync, team),
      trial ? h('div', { class: 'pro-banner pro-banner--info' }, appIcon('shield', 16),
        h('span', {}, 'Version d’essai : la synchro et l’étude clinique restent indisponibles. Le choix du Mode équipe, lui, se règle normalement.')) : null,
      team
        ? h('button', { type: 'button', class: 'pro-btn pro-btn--primary net-cut', onclick: () => switchMode(false, 'Retour au Socle clinique effectué.') }, appIcon('wifi-off', 18), 'Revenir au Socle clinique')
        : (isStoreApp() ? null : h('p', { class: 'pro-note net-status' }, 'Seul le compteur anonyme peut sortir du téléphone, et rien d’autre.')),
      status);
    body.removeAttribute('aria-busy');
  }

  paint().catch((error) => {
    body.removeAttribute('aria-busy');
    body.replaceChildren(h('p', { class: 'note' }, 'Le réglage réseau ne peut pas être lu pour le moment.'));
    noterEcran('network_screen_failed', error);
  });
  return screen;
}
