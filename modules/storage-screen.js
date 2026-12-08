// storage-screen.js — écran « Stockage » (maquette X06).
// Rôle : montrer l'espace utilisé par type de média et proposer trois gestes de nettoyage.
// Aucun envoi réseau. Rien ne se supprime sans un second appui de confirmation.
// Dépendances : db.js, util.js, ui-icons.js, storage-warning.js.
// API exportée : storageScreen(nav, state).
// État partagé : aucun (lecture/écriture locale sur action explicite de l'adulte).
// Journal erreurs : LOG_TYPES.JS_RUNTIME si une lecture échoue.
// Tests : tools/capture-lot-i.mjs (X06), tools/test-storage-warning.mjs.
import * as db from '../db.js';
import { h } from './util.js';
import { appIcon } from './ui-icons.js';
import { collectMediaTotals, formatBytes, isStorageNearlyFull } from './storage-warning.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const MEDIA_WORDS = { video: 'Vidéos', voice: 'Voix', photo: 'Photos' };
const OLD_TRIAL_DAYS = 182;
// Si le journal lui-même échoue (stockage saturé), on compte l'échec sans boucler.
let journalFailures = 0;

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
  void state;
  const body = h('div', { class: 'storage-body', 'aria-busy': 'true' });
  const screen = h('div', { class: 'screen storage-screen' },
    h('div', { class: 'pro-head storage-head' },
      h('button', { type: 'button', class: 'pro-round', 'aria-label': 'Retour', onclick: () => nav?.back?.() }, appIcon('arrow-left', 18)),
      h('div', { class: 'pro-titles' },
        h('h2', {}, 'Stockage'),
        h('p', { class: 'pro-sub' }, 'Ce téléphone · calcul en cours…'))),
    body);

  let armed = null; // action en attente d'un second appui
  const arm = (button, action, label) => {
    if (armed !== action) {
      armed = action;
      button.dataset.armed = 'true';
      button.querySelector('strong').textContent = 'Appuyer encore pour confirmer';
      button.querySelector('.pro-sub').textContent = label;
      setTimeout(() => {
        if (armed !== action) return;
        armed = null;
        delete button.dataset.armed;
        paint().catch(() => {});
      }, 6000);
      return true;
    }
    armed = null;
    delete button.dataset.armed;
    return false;
  };

  async function removeCardVideos() {
    const cards = await db.getAllCards();
    const withVideo = cards.filter((card) => card.video);
    const cleaned = withVideo.map((card) => { const copy = { ...card }; delete copy.video; return copy; });
    if (cleaned.length) await db.putCards(cleaned);
    document.dispatchEvent(new CustomEvent('kalimati-data-updated'));
    return cleaned.length;
  }

  async function clearOldTrials() {
    const cutoff = Date.now() - OLD_TRIAL_DAYS * 86400000;
    const trials = await db.getAllTrials();
    const old = trials.filter((trial) => Number(trial?.at || 0) > 0 && Number(trial.at) < cutoff);
    for (const trial of old) await db.deleteTrial(trial.id);
    return old.length;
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
    const cutoff = Date.now() - OLD_TRIAL_DAYS * 86400000;
    const oldTrials = trials.filter((trial) => Number(trial?.at || 0) > 0 && Number(trial.at) < cutoff).length;
    const note = h('p', { class: 'note storage-note', role: 'status' }, message || 'Rien ne se supprime sans un second appui de confirmation.');

    const videoRow = row({
      icon: '🎬', title: 'Retirer les vidéos des cartes', sub: videoCards ? `${videoCards} vidéo${videoCards > 1 ? 's' : ''} · les images et les voix restent` : 'Aucune vidéo sur les cartes',
      onPress: async () => {
        if (!videoCards) return;
        if (arm(videoRow, 'videos', `${videoCards} vidéo${videoCards > 1 ? 's' : ''} seront retirées. Les images et les voix restent.`)) return;
        const count = await removeCardVideos().catch(() => 0);
        await paint(`${count} vidéo${count > 1 ? 's' : ''} retirée${count > 1 ? 's' : ''}. Les images et les voix sont restées.`);
      },
    });
    videoRow.classList.toggle('is-empty', !videoCards);

    const backupRow = row({
      icon: '💾', title: 'Sauvegarder avant de nettoyer', sub: 'Petit fichier JSON recommandé',
      onPress: () => {
        const exportBtn = document.getElementById('export');
        if (exportBtn) exportBtn.click();
        else note.textContent = 'La sauvegarde se trouve dans la barre parent, section Sauvegarde.';
      },
    });

    const trialsRow = row({
      icon: '🗑️', title: 'Vider les anciens essais', sub: oldTrials ? `${oldTrials} essai${oldTrials > 1 ? 's' : ''} de plus de six mois · rien d’autre n’est touché` : 'Aucun essai de plus de six mois',
      onPress: async () => {
        if (!oldTrials) return;
        if (arm(trialsRow, 'trials', `${oldTrials} essai${oldTrials > 1 ? 's' : ''} seront supprimés définitivement.`)) return;
        const count = await clearOldTrials().catch(() => 0);
        await paint(`${count} ancien${count > 1 ? 's' : ''} essai${count > 1 ? 's' : ''} supprimé${count > 1 ? 's' : ''}.`);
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
            .map((kind) => h('span', {}, `${MEDIA_WORDS[kind]} : ${formatBytes(totals[kind])}`)))),
      h('p', { class: 'storage-section-label' }, 'Libérer de la place sans rien perdre'),
      videoRow, backupRow, trialsRow, note);
    body.removeAttribute('aria-busy');
    const sub = screen.querySelector('.pro-head .pro-sub');
    if (sub) sub.textContent = percent === null ? 'Ce téléphone · espace non mesurable' : `Ce téléphone · ${percent} % utilisé`;
  }

  paint().catch((error) => {
    body.removeAttribute('aria-busy');
    body.replaceChildren(h('p', { class: 'note' }, 'L’espace du téléphone ne peut pas être mesuré pour le moment.'));
    try { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'storage_screen_failed', { module: 'modules/storage-screen.js', detail: String(error?.name || 'error') }); } catch { journalFailures += 1; }
  });
  return screen;
}
