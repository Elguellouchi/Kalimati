// cloud-cohort.js — Étude clinique pseudonymisée et boîte « Synchronisation Équipe & Étude Clinique ».
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, aba.js, network-policy.js, cloud-sync.js, sync-screen.js.
// API exportée : withdrawClinicalCohortData, deleteEncryptedRelayBundle, syncClinicalCohort, computeClinicalCohortMetrics, exportClinicalCohortReportJson, cloudSyncAndCohortBox.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
// Fichier : modules/cloud-cohort.js
// Rôle : protocole d'étude clinique longitudinale pseudonymisée (T0, T+90, T+180) et écran
//        « Synchronisation Équipe & Étude Clinique » (clé familiale, consentement, export JSON).
// Dépend de : cloud-sync.js (chiffrement, configuration, envoi), db.js, util.js, aba.js, network-policy.js.
// Aucune donnée nominative : identifiant tiré au hasard, tranche d'âge, scores. Version : v10.62 (Lot 17).

import * as db from '../db.js';
import { h, btn, dayKey, percent } from './util.js';
import { profile } from './aba.js';
import { isTeamMode, requireTeamMode } from './network-policy.js';
import { syncScreen, screenNavigator } from './sync-screen.js';
import { sha256Hex, getUnifiedAtecList, getCloudSyncConfig, saveCloudSyncConfig, syncNowWithTeam, DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_PUBLISHABLE_KEY, SYNC_KEY_MIN_LENGTH, COHORT_OPTIN_KEY, LAST_SYNC_KEY, TRIAL_CLOUD_MESSAGE, isTrial, cloudAllowed, cloudRefusal, supabaseFetch } from './cloud-sync.js';
import { appBaseUrl } from './app-address.js';

const COHORT_RANDOM_ID_KEY = 'clinicalCohortRandomId'; // v10.5 : identifiant tiré au hasard (plus dérivé du prénom)
const COHORT_OLD_ID_KEY = 'clinicalCohortOldIdCleaned';

// ---------- Protocole d'Étude Clinique Longitudinale Pseudonymisée (T0, T+90, T+180) ----------
// v10.5 (S10) : identifiant tiré au hasard une fois, gardé dans le téléphone. Avant, il venait du prénom (devinable).
async function getOrCreateRandomCohortId() {
  let id = await db.getSetting(COHORT_RANDOM_ID_KEY);
  if (typeof id === 'string' && /^KALI-C-[A-Z0-9-]{10,30}$/.test(id)) return id;
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = crypto.getRandomValues(new Uint8Array(12));
  const seg = (s) => Array.from(rand.slice(s, s + 4), (b) => chars[b % chars.length]).join('');
  id = `KALI-C-${seg(0)}-${seg(4)}-${seg(8)}`;
  await db.setSetting(COHORT_RANDOM_ID_KEY, id);
  return id;
}

// Ancien identifiant (v10.0 à v10.4), seulement pour effacer l'ancienne ligne du serveur.
async function legacyCohortId() {
  const activeInvite = await db.getSetting('activeInviteCode');
  return `KALI-STUDY-${(await sha256Hex(`kalimati-cohort:${activeInvite || profile?.name || 'anon'}`)).slice(0, 10).toUpperCase()}`;
}

function toAgeBracket(rawAge) {
  const n = Number((String(rawAge || '').match(/(\d+)/) || [])[1]);
  if (!Number.isFinite(n) || n <= 0) return 'Non renseigné';
  if (n < 4) return '< 4 ans';
  if (n <= 6) return '4-6 ans';
  if (n <= 9) return '7-9 ans';
  if (n <= 12) return '10-12 ans';
  return '13 ans et +';
}

// v10.5 (S12) : effacer du serveur. Seul un téléphone qui a la clé familiale peut le faire.
async function rpcDelete(fnName, params) {
  if (isTrial()) throw cloudRefusal();
  requireTeamMode('la suppression de données sur le serveur');
  const cfg = await getCloudSyncConfig();
  const baseUrl = cfg.supabaseUrl.replace(/\/$/, '');
  const res = await supabaseFetch(`${baseUrl}/rest/v1/rpc/${fnName}`, cfg.supabaseAnonKey, { method: 'POST', body: JSON.stringify(params) });
  if (res.status === 404) throw new Error('Le serveur n’a pas encore la mise à jour v10.5 (action du parent administrateur dans Supabase).');
  if (!res.ok) throw new Error(`Erreur serveur (${res.status})`);
  return (await res.json().catch(() => false)) === true;
}

async function cohortToken(familyKey) {
  return sha256Hex(`kalimati-cohort-write-v1:${String(familyKey || '').trim()}`);
}

export async function withdrawClinicalCohortData() {
  if (isTrial()) throw cloudRefusal();
  const cfg = await getCloudSyncConfig();
  await db.setSetting(COHORT_OPTIN_KEY, false);
  const token = await cohortToken(cfg.familyKey);
  const ids = [await db.getSetting(COHORT_RANDOM_ID_KEY), await legacyCohortId()].filter(Boolean);
  let removed = false;
  for (const id of ids) removed = (await rpcDelete('kalimati_cohort_delete', { p_cohort_id: id, p_write_token: token })) || removed;
  return removed;
}

// Efface la copie chiffrée de la famille sur le serveur (porte SQL v10.5).
// familyKey peut venir de l’écran Réseau : on n’en génère jamais une nouvelle pour « effacer »
// un salon qui n’existe pas. Une clé absente est une erreur claire, pas un faux succès.
export async function deleteEncryptedRelayBundle({ familyKey = '' } = {}) {
  if (isTrial()) throw cloudRefusal();
  const cfg = await getCloudSyncConfig();
  const key = String(familyKey || cfg.familyKey || '').trim();
  if (!key) throw new Error('Aucune clé familiale à effacer sur le serveur.');
  const removed = await rpcDelete('kalimati_relay_delete', {
    p_room_hash: await sha256Hex(`kalimati-room-v1:${key}`),
    p_write_token: await sha256Hex(`kalimati-relay-write-v1:${key}`),
  });
  return removed;
}
// Appelé par syncNowWithTeam (cloud-sync.js) après l'envoi du paquet, seulement si le parent a consenti.
export async function syncClinicalCohort({ baseUrl, cfg, rpcReady }) {
  const metrics = await computeClinicalCohortMetrics();
  const cohortToken = await sha256Hex(`kalimati-cohort-write-v1:${cfg.familyKey.trim()}`);
  await (rpcReady
    ? supabaseFetch(`${baseUrl}/rest/v1/rpc/kalimati_cohort_put`, cfg.supabaseAnonKey, {
      method: 'POST',
      body: JSON.stringify({ p_cohort_id: metrics.cohortId, p_metrics: metrics, p_write_token: cohortToken }),
    })
    : supabaseFetch(
      `${baseUrl}/rest/v1/kalimati_clinical_cohort`,
      cfg.supabaseAnonKey,
      {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify({
          cohort_id: metrics.cohortId,
          metrics,
          updated_at: new Date().toISOString(),
        }),
      },
    )
  ).catch(() => {});
  // v10.5 : la ligne de l'ancien identifiant (tiré du prénom) est effacée une fois.
  if (rpcReady && !(await db.getSetting(COHORT_OLD_ID_KEY))) {
    const done = await supabaseFetch(`${baseUrl}/rest/v1/rpc/kalimati_cohort_delete`, cfg.supabaseAnonKey, {
      method: 'POST',
      body: JSON.stringify({ p_cohort_id: await legacyCohortId(), p_write_token: cohortToken }),
    }).then((r) => r.ok).catch(() => false);
    if (done) await db.setSetting(COHORT_OLD_ID_KEY, true);
  }
}

// Deux repères de langage (début / récent), calculés sur les journaux MLU valides.
function clinicalMluBaselines(orthoLogs) {
  const mluLogs = orthoLogs.filter((l) => typeof l.mlu === 'number' && l.mlu > 0).sort((a, b) => (a.ts || 0) - (b.ts || 0));
  const avg = (arr) => (arr.length ? Number((arr.reduce((s, x) => s + x, 0) / arr.length).toFixed(2)) : null);
  return {
    earlyMlu: avg(mluLogs.slice(0, Math.min(20, Math.ceil(mluLogs.length / 2))).map((l) => l.mlu)),
    recentMlu: avg(mluLogs.slice(-20).map((l) => l.mlu)),
  };
}

// Premier et dernier ATEC, leur écart et le délai depuis le dernier.
function clinicalAtecSummary(atecList) {
  const firstAtec = atecList[0] || null;
  const latestAtec = atecList.length ? atecList[atecList.length - 1] : null;
  const atecDelta = (firstAtec && latestAtec && firstAtec !== latestAtec) ? (latestAtec.total - firstAtec.total) : null;
  const daysSinceLastAtec = latestAtec?.ts ? Math.floor((Date.now() - latestAtec.ts) / 86400000) : null;
  return { firstAtec, latestAtec, atecDelta, daysSinceLastAtec };
}

export async function computeClinicalCohortMetrics() {
  const [trials, orthoLogs, abcLogs, atecList, cohortId] = await Promise.all([
    db.getAllTrials(),
    db.getAllOrthoLogs(),
    db.getAllAbcLogs(),
    getUnifiedAtecList(),
    getOrCreateRandomCohortId(),
  ]);

  const { firstAtec, latestAtec, atecDelta, daysSinceLastAtec } = clinicalAtecSummary(atecList);
  const { earlyMlu, recentMlu } = clinicalMluBaselines(orthoLogs);

  const scoredTrials = trials.filter((t) => ['plus', 'prompt', 'minus'].includes(t.result)).sort((a, b) => (a.ts || 0) - (b.ts || 0));
  const autonomyRate = scoredTrials.length
    ? percent(scoredTrials.filter((t) => t.result === 'plus').length, scoredTrials.length)
    : null;

  const activeDays = new Set([
    ...trials.map((t) => t.day),
    ...orthoLogs.map((l) => l.day),
    ...abcLogs.map((a) => a.day),
  ].filter(Boolean)).size;

  return {
    cohortId,
    generatedAt: new Date().toISOString().slice(0, 10), // v10.5 : le jour seulement
    ageGroup: toAgeBracket(profile?.age), // v10.5 : tranche d'âge (plus l'âge exact)
    activeDays,
    totalAbaTrials: scoredTrials.length,
    autonomyRatePct: autonomyRate,
    mluBaseline: earlyMlu,
    mluCurrent: recentMlu,
    mluGain: (earlyMlu !== null && recentMlu !== null) ? Number((recentMlu - earlyMlu).toFixed(2)) : null,
    atecBaseline: firstAtec ? { date: firstAtec.day, total: firstAtec.total, scores: firstAtec.scores } : null,
    atecLatest: latestAtec ? { date: latestAtec.day, total: latestAtec.total, scores: latestAtec.scores } : null,
    atecDeltaPoints: atecDelta,
    daysSinceLastAtec,
    atecDue90Days: daysSinceLastAtec === null || daysSinceLastAtec >= 90,
    abcTotalEpisodes: abcLogs.length,
  };
}

export async function exportClinicalCohortReportJson() {
  const report = await computeClinicalCohortMetrics();
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: `kalimati-etude-clinique-pseudonymisee-${report.cohortId}-${dayKey()}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return report;
}

export function cloudSyncAndCohortBox(options = {}) {
  const { onMerged } = options;
  const wrap = h('details', { class: 'card-box' },
    h('summary', {}, '☁️ Synchronisation Équipe Zero-Knowledge (Papa · Maman · AVS · Psychologue) & Étude Clinique'));

  const body = h('div', { class: 'stack' });
  wrap.append(body);

  async function render() {
    try { await renderInner(); } catch (err) {
      body.replaceChildren(h('p', { class: 'note' }, `⚠️ Réglages de synchro indisponibles : ${String(err?.message || err).slice(0, 100)}`));
    }
  }

  // Bouton en 2 touchers (pas de fenêtre du téléphone) : le 1er demande confirmation pendant 4 s.
  const confirmBtn = (label, action) => {
    let armed = null;
    const b = btn(label, async () => {
      if (!armed) {
        b.textContent = 'Toucher encore pour confirmer';
        armed = setTimeout(() => { armed = null; b.textContent = label; }, 4000);
        return;
      }
      clearTimeout(armed); armed = null; b.textContent = label;
      try { await action(); } catch (err) { body.querySelector('.sync-status')?.replaceChildren(`⚠️ ${err.message || err}`); }
    }, 'ghost tiny');
    return b;
  };

  async function renderInner() {
    const [cfg, lastSync, metrics, cohortOptIn] = await Promise.all([
      getCloudSyncConfig(),
      db.getSetting(LAST_SYNC_KEY),
      computeClinicalCohortMetrics(),
      db.getSetting(COHORT_OPTIN_KEY),
    ]);
    const team = isTeamMode();

    const statusMsg = h('p', { class: 'note sync-status', role: 'status', 'aria-live': 'polite' },
      isTrial()
        ? TRIAL_CLOUD_MESSAGE
        : team
          ? (lastSync?.lastSyncAt
            ? `✅ Dernière synchro chiffrée : ${new Date(lastSync.lastSyncAt).toLocaleString('fr-FR')} par ${lastSync.authorRole || 'Parent'} (Salon #${lastSync.roomHash})`
            : '🔒 Serveur relai Supabase Kalimati pré-configuré et chiffrement AES-256 actif. Touchez simplement « Synchroniser maintenant » !')
          : '🔒 Mode Socle Clinique strict : la synchronisation est désactivée. Ouvrez « Réseau » ci-dessus et activez le « Mode équipe » pour synchroniser.');

    const keyInput = h('input', {
      value: cfg.familyKey,
      placeholder: 'Clé familiale secrète (ex. KALI-SYNC-XXXX-XXXX-XXXX)',
      autocomplete: 'off',
      spellcheck: 'false',
      style: { fontFamily: 'monospace', fontWeight: '700' },
    });
    keyInput.disabled = isTrial();
    const urlInput = h('input', {
      value: cfg.supabaseUrl,
      placeholder: DEFAULT_SUPABASE_URL,
    });
    urlInput.disabled = isTrial();
    const anonInput = h('input', {
      type: 'password',
      value: cfg.supabaseAnonKey,
      placeholder: 'Clé publique Supabase (sb_publishable_...)',
    });
    anonInput.disabled = isTrial();
    const mediaChk = h('input', { type: 'checkbox', disabled: !team });
    mediaChk.disabled = !cloudAllowed();
    const autoWifiChk = h('input', {
      type: 'checkbox',
      checked: cfg.autoSyncWifi ? 'checked' : null,
      disabled: !team,
      onchange: async (e) => {
        await saveCloudSyncConfig({ autoSyncWifi: e.target.checked });
      },
    });
    autoWifiChk.disabled = !cloudAllowed();

    const doSync = async () => {
      if (!cloudAllowed()) {
        statusMsg.textContent = isTrial()
          ? TRIAL_CLOUD_MESSAGE
          : '🔒 Mode Socle Clinique strict : activez d’abord le « Mode équipe » dans la section Réseau.';
        return;
      }
      try {
        statusMsg.textContent = '🔄 Chiffrement AES-256 et synchronisation avec l’équipe en cours…';
        await saveCloudSyncConfig({
          familyKey: keyInput.value.trim(),
          supabaseUrl: urlInput.value.trim() || DEFAULT_SUPABASE_URL,
          supabaseAnonKey: anonInput.value.trim() || DEFAULT_SUPABASE_PUBLISHABLE_KEY,
          autoSyncWifi: autoWifiChk.checked,
        }, { enforceKey: true });
        const res = await syncNowWithTeam({ includeMedia: mediaChk.checked });
        statusMsg.textContent = `✅ Synchronisé à ${new Date(res.lastSyncAt).toLocaleTimeString('fr-FR')} ! Nouveaux éléments fusionnés : +${res.trialsAdded} essais ABA, +${res.orthoAdded} notes ortho, +${res.abcAdded} notes ABC, ${res.cardsChanged} cartes mises à jour.`;
        if (typeof onMerged === 'function') onMerged(res);
      } catch (err) {
        statusMsg.textContent = `⚠️ ${err.message || err}`;
      }
    };

    const copyKeyOnly = async () => {
      const k = keyInput.value.trim() || cfg.familyKey;
      try {
        await navigator.clipboard.writeText(k);
        statusMsg.textContent = '📋 Clé AES-256 copiée dans le presse-papiers.';
      } catch {
        statusMsg.textContent = `🔑 Clé à copier : ${k}`;
      }
    };

    const copyMagicHashLink = async () => {
      const k = keyInput.value.trim() || cfg.familyKey;
      const magicUrl = `${appBaseUrl()}#key=${encodeURIComponent(k)}`;
      try {
        await navigator.clipboard.writeText(magicUrl);
        statusMsg.textContent = '🔗 Lien magique copié. ⚠️ Il contient la clé secrète : envoyez-le en privé seulement, jamais dans un groupe.';
      } catch {
        statusMsg.textContent = `🔗 Lien magique : ${magicUrl}`;
      }
    };

    const shareTeamInstructionsWhatsApp = () => {
      const text = [
        // v10.5 (S7) : message neutre, sans prénom ni mot médical.
        'Bonjour,',
        'Pour partager notre espace dans l’application Kalimati :',
        '1. Ouvrez Kalimati -> Mode Parent -> Progrès -> Synchronisation Équipe.',
        '2. Saisissez la clé familiale (envoyée à part, en privé) puis touchez « Synchroniser maintenant ».',
      ].join('\n');
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    };

    const cohortChk = h('input', {
      type: 'checkbox',
      checked: team && cohortOptIn ? 'checked' : null,
      disabled: !team,
      onchange: async (e) => {
        await db.setSetting(COHORT_OPTIN_KEY, e.target.checked);
      },
    });
    cohortChk.checked = cloudAllowed() && cohortOptIn ? true : false;
    cohortChk.disabled = !cloudAllowed();

    const atecReminderBanner = metrics.atecDue90Days
      ? h('p', { class: 'note note-warn' },
        metrics.daysSinceLastAtec === null
          ? '⏰ Protocole clinique J0 : pensez à remplir le 1er bilan ATEC initial dans Progrès pour établir le point de départ T0.'
          : `⏰ Protocole clinique J+90 (${metrics.daysSinceLastAtec} jours depuis le dernier bilan) : il est temps de remplir le nouveau bilan ATEC trimestriel !`)
      : null;

    const legacyKeyWarning = !isTrial() && cfg.familyKey.trim().length < SYNC_KEY_MIN_LENGTH
      ? h('p', { class: 'note note-warn' },
        `⚠️ Cette clé familiale est ancienne et courte (${cfg.familyKey.trim().length}/${SYNC_KEY_MIN_LENGTH} caractères). Remplacez-la par une clé KALI-SYNC complète ci-dessous, puis envoyez la nouvelle clé à chaque téléphone de l’équipe.`)
      : null;

    const syncBtn = btn('🔄 Synchroniser maintenant avec l’équipe', doSync, 'primary');
    syncBtn.disabled = !cloudAllowed();
    const withdrawBtn = confirmBtn('🗑 Retirer mes scores de l’étude', async () => {
      const ok = await withdrawClinicalCohortData();
      cohortChk.checked = false;
      statusMsg.textContent = ok ? '✅ Scores retirés du serveur. La participation est arrêtée.' : '✅ Participation arrêtée. Rien à effacer sur le serveur.';
    });
    withdrawBtn.disabled = !cloudAllowed();
    const deleteRelayBtn = confirmBtn('🗑 Effacer notre paquet chiffré du serveur', async () => {
      const ok = await deleteEncryptedRelayBundle();
      statusMsg.textContent = ok ? '✅ Paquet chiffré effacé du serveur. Les données du téléphone restent.' : 'Rien à effacer sur le serveur.';
    });
    deleteRelayBtn.disabled = !cloudAllowed();
    const copyMagicBtn = btn('🔗 Copier le lien magique #key=', copyMagicHashLink, 'ghost tiny');
    copyMagicBtn.disabled = isTrial();
    const copyKeyBtn = btn('📋 Copier la clé seule', copyKeyOnly, 'ghost tiny');
    copyKeyBtn.disabled = isTrial();
    const whatsappBtn = btn('💬 Consigne WhatsApp (sans clé)', shareTeamInstructionsWhatsApp, 'ghost tiny');
    whatsappBtn.disabled = isTrial();
    const saveCloudBtn = btn('Enregistrer la configuration Cloud', async () => {
      try {
        await saveCloudSyncConfig({
          familyKey: keyInput.value.trim(),
          supabaseUrl: urlInput.value.trim() || DEFAULT_SUPABASE_URL,
          supabaseAnonKey: anonInput.value.trim() || DEFAULT_SUPABASE_PUBLISHABLE_KEY,
          autoSyncWifi: autoWifiChk.checked,
        }, { enforceKey: true });
        statusMsg.textContent = 'Configuration Cloud enregistrée ✅';
      } catch (err) {
        statusMsg.textContent = `⚠️ ${err.message || err}`;
      }
    }, 'ghost tiny');
    saveCloudBtn.disabled = isTrial();

    // Maquette T08 : l’état réel et la file d’envoi ont leur propre écran.
    // Le tableau de bord ne passe pas de navigateur ici : on récupère celui de la boîte Réseau.
    const openSyncBtn = btn('📊 Voir l’état et la file d’envoi', () => {
      const nav = options.nav || screenNavigator();
      if (!nav || typeof nav.openScreen !== 'function') {
        statusMsg.textContent = '⚠️ Cet écran s’ouvre depuis Progrès, avec la boîte « Réseau » juste au-dessus.';
        return;
      }
      nav.openScreen(() => syncScreen(nav), () => cloudSyncAndCohortBox({ ...options, nav }));
    }, 'ghost tiny');

    body.replaceChildren(
      statusMsg,
      legacyKeyWarning,
      h('div', { class: 'row wrap' },
        syncBtn,
        openSyncBtn,
        copyMagicBtn,
        copyKeyBtn,
        whatsappBtn),
      h('p', { class: 'note note-warn' },
        '⚠️ Le lien magique contient la clé secrète de la famille. Envoyez-le seulement en privé, à une personne de confiance. Jamais dans un groupe ni sur un réseau social.'),
      h('label', { class: 'check' }, autoWifiChk, ' Synchroniser automatiquement en arrière-plan à l’ouverture quand le Wi-Fi est actif'),
      h('label', { class: 'check' }, mediaChk, ' Inclure exceptionnellement les photos et voix parentales chiffrées dans cet envoi (par défaut : textes et journaux uniquement)'),
      h('details', {},
        h('summary', {}, '⚙️ Paramètres de connexion Cloud Zero-Knowledge ( Clé AES-256 & Supabase pré-rempli )'),
        h('div', { class: 'stack' },
          h('label', { class: 'field' }, '🔑 Clé secrète familiale AES-256 (identique sur le téléphone de chaque adulte de l’équipe)', keyInput),
          h('p', { class: 'note' }, `Clé créée par Kalimati : 24 caractères (KALI-SYNC-XXXX-XXXX-XXXX). Kalimati refuse maintenant les clés de moins de ${SYNC_KEY_MIN_LENGTH} caractères.`),
          h('label', { class: 'field' }, '🌐 URL du projet Supabase (pré-configurée)', urlInput),
          h('label', { class: 'field' }, '🛡️ Clé publique Supabase (publishable key pré-configurée)', anonInput),
          h('div', { class: 'row' }, saveCloudBtn))),
      h('div', { class: 'card-box', style: { background: 'var(--soft, #E3F4EF)' } },
        h('h3', {}, `📊 Suivi Clinique Longitudinal Pseudonymisé T0 → T+90 → T+180 (${metrics.cohortId})`),
        atecReminderBanner,
        h('p', { class: 'note' },
          `Jours actifs : ${metrics.activeDays} j · Essais ABA : ${metrics.totalAbaTrials} (${metrics.autonomyRatePct ?? '—'} % en autonomie) · `,
          `LME / MLU : ${metrics.mluBaseline ?? '—'} → ${metrics.mluCurrent ?? '—'} mots/phrase · `,
          `ATEC : ${metrics.atecBaseline?.total ?? '—'} → ${metrics.atecLatest?.total ?? '—'}${metrics.atecDeltaPoints !== null ? ` (${metrics.atecDeltaPoints > 0 ? '+' : ''}${metrics.atecDeltaPoints} pts)` : ''}`),
        h('label', { class: 'check' }, cohortChk, ' Je consens à participer à l’étude clinique Kalimati (facultatif, consentement libre et révocable à tout moment). Envoyé : un numéro tiré au hasard, une tranche d’âge, des scores ATEC/LME et le nombre d’essais. Jamais de prénom, de date de naissance, de photo ni de voix.'),
        h('p', { class: 'note' }, 'Ces scores ne contiennent ni prénom ni date de naissance : les données sont pseudonymisées, pas totalement anonymes. Elles restent des données de santé : la loi 09-08 (CNDP) s’applique. Vous pouvez retirer les scores du serveur avec le bouton ci-dessous.'),
        h('div', { class: 'row wrap' },
          btn('📥 Exporter le rapport clinique pseudonymisé (JSON)', () => exportClinicalCohortReportJson(), 'ghost tiny'),
          withdrawBtn)),
      h('div', { class: 'row wrap' },
        deleteRelayBtn),
    );
  }

  wrap.addEventListener('toggle', () => {
    if (wrap.open) render();
  });
  render();
  return wrap;
}
