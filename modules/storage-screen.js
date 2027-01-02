// storage-screen.js — écran « Stockage » (maquette X06).
// Rôle : montrer l'espace utilisé par type de média et proposer trois gestes de nettoyage.
// Aucun envoi réseau. Rien ne se supprime sans un second appui de confirmation.
// 02/01/2027 : le premier appui dit ce qui est déjà dans un fichier gardé, et ce qui n'y est pas. Les vidéos gardées partent d'abord, seules ; celles qui
// ne sont dans aucun fichier restent, et demandent un autre appui, avec leur propre avertissement. Avant, le même texte couvrait les deux.
// Dépendances : db.js, util.js, ui-icons.js, storage-warning.js, etat-sauvegarde.js, etapes-copie.js, messages-adultes.js. « Sauvegarder avant de nettoyer » passe par backup-ui.js (événement « kalimati-sauvegarder »).
// API exportée : storageScreen(nav, state).
// État partagé : state.cards (les vidéos retirées disparaissent aussi de l'écran).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (storage_screen_failed, storage_clean_failed).
// Tests : tools/capture-lot-i.mjs (X06), tools/test-storage-warning.mjs, tools/test-lot-al-a02.mjs, tools/test-copie-claire.mjs, tools/e2e/copie-claire.spec.mjs.
import * as db from '../db.js';
import { h, mettreEnVue } from './util.js';
import { appIcon } from './ui-icons.js';
import { collectMediaTotals, formatBytes, isStorageNearlyFull } from './storage-warning.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { msg } from './messages-adultes.js';
import { NOTE_MOT_DE_PASSE, noteIllisibles } from './etapes-copie.js';
import { ceQuiEstGarde, empreinteVideo, quand } from './etat-sauvegarde.js';
import { formatNumber } from './intl-format.js';
import { getActiveLang } from './section-i18n.js';

const MEDIA_WORDS = { video: 'Vidéos', voice: 'Voix', photo: 'Photos' };
const OLD_TRIAL_DAYS = 182;
const DOUBLE_TAP_MS = 600; // un double toucher involontaire ne vaut pas une confirmation
const LECTURE_MS = 8000; // le temps de lire l'avertissement ; passé ce temps, le second appui n'est plus attendu
const LECTURE_LONGUE_MS = 15000; // deux phrases ou trois
const CLEAN_FAILED = 'Le nettoyage n’a pas marché. Rien n’a été supprimé.';
const REPOS = 'Rien ne se supprime sans un second appui de confirmation.';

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

  // Une phrase par morceau : l'écran les traduit une par une.
  const phrases = (lignes) => [lignes].flat().filter(Boolean).map((phrase) => h('span', { class: 'storage-line' }, phrase));

  // Le message du bas. Il reste quand l'écran se redessine : la réponse finale (« ✅ Sauvegarde faite ») disparaissait si « Retirer les vidéos » avait
  // été touché avant.
  let dernier = REPOS;
  const dire = (lignes) => { dernier = lignes; body.querySelector('.storage-note')?.replaceChildren(...phrases(lignes)); };

  let armed = null; // action en attente d'un second appui
  let armedAt = 0;
  let desarmer = () => {};
  let menage = false; // un nettoyage est en cours : rien d'autre ne part
  const arm = (button, action, lignes) => {
    // L'écran s'est redessiné pendant qu'on lisait : cette ligne n'est plus visible. L'armer ferait du toucher suivant une confirmation, sans que
    // l'adulte ait rien lu.
    if (menage || !button.isConnected) return true;
    if (armed === action && Date.now() - armedAt < DOUBLE_TAP_MS) return true;
    if (armed === action) { desarmer(); return false; }
    desarmer();
    const titre = button.querySelector('strong');
    const sous = button.querySelector('.pro-sub');
    const avant = [[...titre.childNodes], [...sous.childNodes]];
    const minuteur = setTimeout(() => desarmer(), lignes.length > 1 ? LECTURE_LONGUE_MS : LECTURE_MS);
    // La ligne redevient comme avant. Le reste de l'écran ne bouge pas : ni le message du bas, ni ce que l'adulte lit ailleurs.
    desarmer = () => { clearTimeout(minuteur); armed = null; desarmer = () => {}; delete button.dataset.armed; titre.replaceChildren(...avant[0]); sous.replaceChildren(...avant[1]); };
    armed = action;
    armedAt = Date.now();
    button.dataset.armed = 'true';
    titre.textContent = 'Appuyer encore pour confirmer';
    sous.replaceChildren(...phrases(lignes));
    mettreEnVue(button); // plus haute qu'avant : sur un petit téléphone, la barre du bas cachait la fin de l'avertissement
    return true;
  };

  // Ce qui est dans un fichier gardé, et ce qui n'y est pas. Mémoire muette : on ne sait pas, et on le dit.
  const nombre = (n) => ({ n: formatNumber(n, getActiveLang()) });
  const garde = () => ceQuiEstGarde().catch(() => null);
  async function trierVideos(cards) {
    const tri = { garde: await garde(), dedans: new Map(), reste: new Map() };
    for (const card of cards) {
      if (!card.video) continue;
      const signe = await empreinteVideo(card.video);
      (tri.garde?.videos.a(card.id, signe) ? tri.dedans : tri.reste).set(card.id, signe);
    }
    return tri;
  }
  // Pourquoi on prévient : jamais sauvegardé, absent du dernier fichier (compté), ou on ne sait pas.
  const doute = (connu, quoi, n, illisible = false) => (connu?.jamais ? '⚠️ Jamais sauvegardé sur ce téléphone.' : msg(connu?.[quoi].sait && !illisible ? `stock_absent_${quoi}` : `stock_inconnu_${quoi}`, nombre(n)));

  // `annoncees` : carte → empreinte, exactement les vidéos que l'avertissement a comptées. Une vidéo remplacée ou arrivée depuis reste. Chaque carte est
  // relue dans la transaction qui l'écrit : changée au même moment, elle reste comme elle est.
  async function removeCardVideos(annoncees) {
    const lues = [];
    for (const card of await db.getAllCards()) if (card.video && annoncees.has(card.id) && await empreinteVideo(card.video) === annoncees.get(card.id)) lues.push(card);
    const ids = new Set();
    await db.syncWrite('cards', { puts: lues.map((card) => { const copy = { ...card }; delete copy.video; return copy; }) }, (gardee, nouvelle) => {
      const pareille = Boolean(gardee?.video) && (Number(gardee.updatedAt) || 0) === (Number(nouvelle.updatedAt) || 0);
      if (pareille) ids.add(nouvelle.id);
      return pareille;
    });
    // Lot AL (A02-21) : les cartes à l'écran suivent, sans prévenir toute l'application, ce qui fermait cette page avant qu'on lise le résultat.
    if (Array.isArray(state?.cards)) state.cards = state.cards.map((card) => (ids.has(card.id) ? { ...card, video: null } : card));
    return ids.size;
  }

  async function clearOldTrials(annonces) {
    const old = oldTrialsOf(await db.getAllTrials()).filter((trial) => annonces.has(trial.id));
    // Lot AL (A04-07) : la synchro ne les ramène plus d'un autre téléphone. C'est un rangement de ce téléphone : les autres gardent les leurs.
    const last = old.reduce((max, trial) => Math.max(max, Number(trial.ts ?? trial.at) || 0), 0);
    if (last) await db.updateSetting('syncTrialsFrom', (before) => Math.max(Number(before) || 0, last + 1));
    await db.deleteTrials(old.map((trial) => trial.id));
    return old.length;
  }

  // Un échec est dit et noté : jamais « 0 vidéo retirée » (A02-44).
  async function clean(button, work, done) {
    let count = 0;
    menage = true;
    dire('⏳');
    try { count = await lire(button, work()); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'storage_clean_failed', { module: 'modules/storage-screen.js', sev: 'error' }); }
    await paint().catch(() => {});
    menage = false;
    dire(count ? done(count) : CLEAN_FAILED);
    mettreEnVue(body.querySelector('.storage-note')); // le résultat est tout en bas
  }

  // « Sauvegarder avant de nettoyer » : touché à quelle heure ? Fini seulement si c'est une sauvegarde d'après ce toucher, avec les photos et les
  // vidéos : on va effacer ensuite. Toute sauvegarde finie, celle-là ou une autre, fait recompter ce qui est gardé.
  let attendue = 0;
  const finie = (event) => {
    if (!screen.isConnected) { document.removeEventListener('kalimati-sauvegarde-faite', finie); return; }
    const { at, medias, illisibles } = event.detail || {};
    if (attendue && at >= attendue && (medias || illisibles)) { attendue = 0; dire(medias ? msg('donne_fait') : noteIllisibles(illisibles)); } // des photos manquent : pas de ✅ avant d'effacer
    paint().catch(() => {});
  };
  document.addEventListener('kalimati-sauvegarde-faite', finie);

  // Le premier appui peut attendre la lecture des vidéos, et le second le nettoyage : la ligne touchée le montre.
  const lire = async (button, lecture) => { button.setAttribute('aria-busy', 'true'); try { return await lecture; } finally { button.removeAttribute('aria-busy'); } };

  let restantes = 0; // les vidéos que les cartes ont encore
  let tour = 0;

  async function paint() {
    tour += 1;
    const ici = tour;
    const [estimate, totals, cards, trials] = await Promise.all([
      db.storageEstimate().catch(() => null),
      collectMediaTotals().catch(() => ({ video: 0, voice: 0, photo: 0 })),
      db.getAllCards().catch(() => []),
      db.getAllTrials().catch(() => []),
    ]);
    restantes = cards.filter((card) => card.video).length;
    if (ici !== tour) return; // redessiné une autre fois pendant la lecture : la plus récente gagne
    desarmer();
    const percent = percentOf(estimate);
    const nearlyFull = isStorageNearlyFull(estimate);
    const videoCards = restantes;
    const anciens = oldTrialsOf(trials);
    const oldTrials = anciens.length;
    const note = h('p', { class: 'note storage-note', role: 'status' }, ...phrases(dernier));
    const tri = videoCards ? trierVideos(cards) : null; // commencé maintenant : au toucher, la réponse est prête
    tri?.catch(() => {});

    const videoRow = row({
      icon: '🎬', title: 'Retirer les vidéos des cartes', sub: videoCards ? `${videoCards} vidéo${videoCards > 1 ? 's' : ''} · les images et les voix restent` : 'Aucune vidéo sur les cartes',
      onPress: async () => {
        if (!videoCards) return;
        const { garde: connu, dedans, reste } = await lire(videoRow, tri);
        // D'abord celles qu'un fichier a déjà. Les autres restent : elles ne partent jamais dans le même geste.
        const partent = dedans.size ? dedans : reste;
        const n = partent.size;
        // Lot AL (A02-20) : la vidéo est supprimée pour toujours, il faut le savoir avant.
        const lignes = dedans.size
          ? [msg('stock_videos', { ...nombre(n), quand: quand(connu.jours()) }), reste.size ? msg('stock_restent', nombre(reste.size)) : '', connu.motDePasse ? NOTE_MOT_DE_PASSE : '']
          : [doute(connu, 'videos', n, [...reste.values()].includes(null)), n > 1
            ? `${n} vidéos seront retirées pour toujours. Sauvegardez-les d’abord. Les images et les voix restent.`
            : '1 vidéo sera retirée pour toujours. Sauvegardez-la d’abord. Les images et les voix restent.'];
        if (arm(videoRow, 'videos', lignes.filter(Boolean))) return;
        await clean(videoRow, () => removeCardVideos(partent), (count) => [`${count} vidéo${count > 1 ? 's' : ''} retirée${count > 1 ? 's' : ''}. Les images et les voix sont restées.`, dedans.size && restantes ? msg('stock_restent', nombre(restantes)) : '', dedans.size ? msg('stock_garder') : '']); // comptées après : une vidéo a pu arriver entre-temps
      },
    });
    videoRow.classList.toggle('is-empty', !videoCards);

    const backupRow = row({
      icon: '💾', title: 'Sauvegarder avant de nettoyer', sub: 'Avec les photos, les voix et les vidéos des cartes',
      onPress: () => {
        // Lot AL (A02-20) : avec les photos, les voix et les vidéos, sinon les vidéos ne seraient pas dans le fichier. Le titre du bouton le dit.
        // 01/01/2027 : la case des réglages ne reste plus cochée ensuite, et les Réglages parent s'ouvrent : avant, la suite se passait derrière.
        desarmer(); // un nettoyage attendait son second appui : on sauvegarde d'abord
        if (!document.getElementById('export')) { dire('La sauvegarde se trouve dans la barre parent, section Sauvegarde.'); return; }
        dire(msg('copie_stockage'));
        attendue = attendue || Date.now(); // touché deux fois : c'est toujours la même
        document.dispatchEvent(new CustomEvent('kalimati-sauvegarder', { detail: { medias: true } }));
      },
    });

    const trialsRow = row({
      icon: '🗑️', title: 'Vider les anciens essais', sub: oldTrials ? `${oldTrials} essai${oldTrials > 1 ? 's' : ''} de plus de six mois · rien d’autre n’est touché` : 'Aucun essai de plus de six mois',
      onPress: async () => {
        if (!oldTrials) return;
        const connu = await lire(trialsRow, garde());
        const absents = anciens.filter((trial) => !connu?.essais.a(trial.id)).length;
        const lignes = absents
          ? [doute(connu, 'essais', absents), oldTrials > 1
            ? `${oldTrials} essais seront supprimés pour toujours. Ils manqueront dans les courbes. Sauvegardez d’abord.`
            : '1 essai sera supprimé pour toujours. Il manquera dans les courbes. Sauvegardez d’abord.']
          : [msg('stock_essais', { ...nombre(oldTrials), quand: quand(connu.jours()) }), connu.motDePasse ? NOTE_MOT_DE_PASSE : ''];
        if (arm(trialsRow, 'trials', lignes.filter(Boolean))) return;
        const annonces = new Set(anciens.map((trial) => trial.id));
        await clean(trialsRow, () => clearOldTrials(annonces), (count) => [`${count} ancien${count > 1 ? 's' : ''} essai${count > 1 ? 's' : ''} supprimé${count > 1 ? 's' : ''}.`, absents < oldTrials ? msg('stock_garder') : '']);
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
