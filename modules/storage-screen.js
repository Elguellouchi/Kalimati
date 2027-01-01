// storage-screen.js — écran « Stockage » (maquette X06).
// Rôle : montrer l'espace utilisé par type de média et proposer trois gestes de nettoyage.
// Aucun envoi réseau. Rien ne se supprime sans un second appui de confirmation.
// Dépendances : db.js, util.js, ui-icons.js, storage-warning.js, messages-adultes.js. « Sauvegarder avant de nettoyer » passe par backup-ui.js (événement « kalimati-sauvegarder »).
// API exportée : storageScreen(nav, state).
// État partagé : state.cards (les vidéos retirées disparaissent aussi de l'écran).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (storage_screen_failed, storage_clean_failed).
// Tests : tools/capture-lot-i.mjs (X06), tools/test-storage-warning.mjs, tools/test-lot-al-a02.mjs.
import * as db from '../db.js';
import { h } from './util.js';
import { appIcon } from './ui-icons.js';
import { collectMediaTotals, formatBytes, isStorageNearlyFull } from './storage-warning.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { msg } from './messages-adultes.js';
import { noteIllisibles } from './etapes-copie.js';

const MEDIA_WORDS = { video: 'Vidéos', voice: 'Voix', photo: 'Photos' };
const OLD_TRIAL_DAYS = 182;
const DOUBLE_TAP_MS = 600; // un double toucher involontaire ne vaut pas une confirmation
const CLEAN_FAILED = 'Le nettoyage n’a pas marché. Rien n’a été supprimé.';

// Lot AL (A02-19, A04-56) : un essai a « ts », jamais « at ». Avec « at », ce bouton ne trouvait jamais rien.
// Un essai sans date lisible n'est jamais considéré comme ancien.
export function oldTrialsOf(trials, now = Date.now()) {
  const cutoff = now - OLD_TRIAL_DAYS * 86400000;
  return trials.filter((trial) => { const at = Number(trial?.ts ?? trial?.at) || 0; return at > 0 && at < cutoff; });
}

const percentOf = (estimate) => {
  const usage = Number(estimate?.usage);
  const quota = Number(estimate?.quota);
  if (!Number.isFinite(usage) || !Number.isFinite(quota) || quota <= 0) return null;
  return Math.round((usage / quota) * 100);
};

function row({ icon, title, sub, onPress }) {
  return h('button', { type: 'button', class: 'pro-card storage-row', onclick: onPress },
    h('span', { class: 'storage-row-icon', 'aria-hidden': 'true' }, icon),
    h('span', { class: 'storage-row-text' }, h('strong', {}, title), h('span', { class: 'pro-sub' }, sub)),
    h('span', { class: 'storage-row-chevron', 'aria-hidden': 'true' }, appIcon('chevron', 18)));
}

export function storageScreen(nav, state = {}) {
  const body = h('div', { class: 'storage-body', 'aria-busy': 'true' });
  const screen = h('div', { class: 'screen storage-screen' },
    h('div', { class: 'pro-head storage-head' },
      h('button', { type: 'button', class: 'pro-round', 'aria-label': 'Retour', onclick: () => nav?.back?.() }, appIcon('arrow-left', 18)),
      h('div', { class: 'pro-titles' },
        h('h2', {}, 'Stockage'),
        h('p', { class: 'pro-sub' }, 'Ce téléphone · calcul en cours…'))),
    body);

  let armed = null; // action en attente d'un second appui
  let armedAt = 0;
  const arm = (button, action, label) => {
    if (armed === action && Date.now() - armedAt < DOUBLE_TAP_MS) return true;
    if (armed !== action) {
      armed = action;
      armedAt = Date.now();
      button.dataset.armed = 'true';
      button.querySelector('strong').textContent = 'Appuyer encore pour confirmer';
      button.querySelector('.pro-sub').textContent = label;
      setTimeout(() => {
        if (armed !== action) return;
        armed = null;
        delete button.dataset.armed;
        paint().catch(() => {});
      }, 8000);
      return true;
    }
    armed = null;
    delete button.dataset.armed;
    return false;
  };

  // Écriture d'un seul bloc : toutes les cartes, ou aucune.
  async function removeCardVideos() {
    const cards = await db.getAllCards();
    const withVideo = cards.filter((card) => card.video);
    const cleaned = withVideo.map((card) => { const copy = { ...card }; delete copy.video; return copy; });
    if (cleaned.length) await db.putCards(cleaned);
    // Lot AL (A02-21) : les cartes à l'écran suivent, sans prévenir toute l'application, ce qui fermait cette page avant qu'on lise le résultat.
    const ids = new Set(cleaned.map((card) => card.id));
    if (Array.isArray(state?.cards)) state.cards = state.cards.map((card) => (ids.has(card.id) ? { ...card, video: null } : card));
    return cleaned.length;
  }

  async function clearOldTrials() {
    const old = oldTrialsOf(await db.getAllTrials());
    // Lot AL (A04-07) : la synchro ne les ramène plus d'un autre téléphone. C'est un rangement de ce téléphone : les autres gardent les leurs.
    const last = old.reduce((max, trial) => Math.max(max, Number(trial.ts ?? trial.at) || 0), 0);
    if (last) await db.updateSetting('syncTrialsFrom', (before) => Math.max(Number(before) || 0, last + 1));
    await db.deleteTrials(old.map((trial) => trial.id));
    return old.length;
  }

  // Un échec est dit et noté : jamais « 0 vidéo retirée » (A02-44).
  async function clean(work, done) {
    let count;
    try { count = await work(); } catch {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'storage_clean_failed', { module: 'modules/storage-screen.js', sev: 'error' });
      await paint(CLEAN_FAILED);
      return;
    }
    await paint(done(count));
  }

  async function paint(message = '') {
    const [estimate, totals, cards, trials] = await Promise.all([
      db.storageEstimate().catch(() => null),
      collectMediaTotals().catch(() => ({ video: 0, voice: 0, photo: 0 })),
      db.getAllCards().catch(() => []),
      db.getAllTrials().catch(() => []),
    ]);
    const percent = percentOf(estimate);
    const nearlyFull = isStorageNearlyFull(estimate);
    const videoCards = cards.filter((card) => card.video).length;
    const oldTrials = oldTrialsOf(trials).length;
    const note = h('p', { class: 'note storage-note', role: 'status' }, message || 'Rien ne se supprime sans un second appui de confirmation.');

    const videoRow = row({
      icon: '🎬', title: 'Retirer les vidéos des cartes', sub: videoCards ? `${videoCards} vidéo${videoCards > 1 ? 's' : ''} · les images et les voix restent` : 'Aucune vidéo sur les cartes',
      onPress: async () => {
        if (!videoCards) return;
        // Lot AL (A02-20) : la vidéo est supprimée pour toujours, il faut le savoir avant.
        const warning = videoCards > 1
          ? `${videoCards} vidéos seront retirées pour toujours. Sauvegardez-les d’abord. Les images et les voix restent.`
          : '1 vidéo sera retirée pour toujours. Sauvegardez-la d’abord. Les images et les voix restent.';
        if (arm(videoRow, 'videos', warning)) return;
        await clean(removeCardVideos, (count) => `${count} vidéo${count > 1 ? 's' : ''} retirée${count > 1 ? 's' : ''}. Les images et les voix sont restées.`);
      },
    });
    videoRow.classList.toggle('is-empty', !videoCards);

    const backupRow = row({
      icon: '💾', title: 'Sauvegarder avant de nettoyer', sub: 'Avec les photos, les voix et les vidéos des cartes',
      onPress: () => {
        // Lot AL (A02-20) : avec les photos, les voix et les vidéos, sinon les vidéos ne seraient pas dans le fichier. Le titre du bouton le dit.
        // 01/01/2027 : la case des réglages ne reste plus cochée ensuite, et les Réglages parent s'ouvrent : avant, la suite se passait derrière.
        if (document.getElementById('export')) {
          note.textContent = msg('copie_stockage');
          // Fini seulement si c'est une sauvegarde d'après ce toucher, avec les photos et les vidéos : on va effacer ensuite.
          const depuis = Date.now();
          const finie = (event) => {
            const { at, medias, illisibles } = event.detail || {};
            if (!(at >= depuis && (medias || illisibles))) return;
            document.removeEventListener('kalimati-sauvegarde-faite', finie);
            if (note.isConnected) note.textContent = medias ? msg('donne_fait') : noteIllisibles(illisibles); // des photos manquent : pas de ✅ avant d'effacer
          };
          document.addEventListener('kalimati-sauvegarde-faite', finie);
          document.dispatchEvent(new CustomEvent('kalimati-sauvegarder', { detail: { medias: true } }));
        } else note.textContent = 'La sauvegarde se trouve dans la barre parent, section Sauvegarde.';
      },
    });

    const trialsRow = row({
      icon: '🗑️', title: 'Vider les anciens essais', sub: oldTrials ? `${oldTrials} essai${oldTrials > 1 ? 's' : ''} de plus de six mois · rien d’autre n’est touché` : 'Aucun essai de plus de six mois',
      onPress: async () => {
        if (!oldTrials) return;
        const warning = oldTrials > 1
          ? `${oldTrials} essais seront supprimés pour toujours. Ils manqueront dans les courbes. Sauvegardez d’abord.`
          : '1 essai sera supprimé pour toujours. Il manquera dans les courbes. Sauvegardez d’abord.';
        if (arm(trialsRow, 'trials', warning)) return;
        await clean(clearOldTrials, (count) => `${count} ancien${count > 1 ? 's' : ''} essai${count > 1 ? 's' : ''} supprimé${count > 1 ? 's' : ''}.`);
      },
    });
    trialsRow.classList.toggle('is-empty', !oldTrials);

    body.replaceChildren(
      h('section', { class: `pro-card storage-gauge${nearlyFull ? ' is-full' : ''}` },
        h('div', { class: 'storage-gauge-head' },
          h('h3', {}, 'Espace utilisé'),
          percent === null ? null : h('span', { class: `pro-chip ${nearlyFull ? 'pro-chip--warn' : 'pro-chip--info'}` }, `⚠ ${percent} %`)),
        h('div', { class: 'storage-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(percent ?? 0) },
          h('span', { style: { width: `${Math.min(100, Math.max(0, percent ?? 0))}%` } })),
        h('div', { class: 'storage-legend' },
          ...['video', 'voice', 'photo'].filter((kind) => totals[kind] > 0)
            .map((kind) => h('span', {}, `${MEDIA_WORDS[kind]} : ${formatBytes(totals[kind])}`))),
        // 11.07 (réponse 51) : le cahier de vie garde des photos chaque jour. L'adulte voit sa place, et où effacer une page.
        totals.cahier > 0 ? h('p', { class: 'note storage-book' }, `Dont le cahier de vie : ${formatBytes(totals.cahier)}. Pour effacer une page, ouvrez « Mon cahier de vie ».`) : null),
      h('p', { class: 'storage-section-label' }, 'Libérer de la place'),
      videoRow, backupRow, trialsRow, note);
    body.removeAttribute('aria-busy');
    const sub = screen.querySelector('.pro-head .pro-sub');
    if (sub) sub.textContent = percent === null ? 'Ce téléphone · espace non mesurable' : `Ce téléphone · ${percent} % utilisé`;
  }

  paint().catch((error) => {
    body.removeAttribute('aria-busy');
    body.replaceChildren(h('p', { class: 'note' }, 'L’espace du téléphone ne peut pas être mesuré pour le moment.'));
    logDiagnostic(LOG_TYPES.JS_RUNTIME, `storage_screen_failed:${error?.name || 'error'}`, { module: 'modules/storage-screen.js' });
  });
  return screen;
}
