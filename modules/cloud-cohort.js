// cloud-cohort.js — Étude clinique pseudonymisée et boîte « Synchronisation Équipe & Étude Clinique ».
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, aba.js, network-policy.js, cloud-sync.js, sync-screen.js, sync-oubli.js, followup-schema.js, store-app.js, app-address.js, deux-touchers.js, error-log.js.
// API exportée : withdrawClinicalCohortData, deleteEncryptedRelayBundle, syncClinicalCohort, identiteEtude, computeClinicalCohortMetrics, exportClinicalCohortReportJson, cloudSyncAndCohortBox.
// État partagé : aucun ; réglages clinicalCohort… (numéro, jeton, accord, dernier envoi, lignes à retirer).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (envoi ou retrait refusé, choix non enregistré).
// Tests : tools/test-lot-al-a04.mjs, tools/test-trial-cloud.mjs.
// Fichier : modules/cloud-cohort.js
// Rôle : protocole d'étude clinique longitudinale pseudonymisée (T0, T+90, T+180) et écran
//        « Synchronisation Équipe & Étude Clinique » (clé familiale, consentement, export JSON).
// Dépend de : cloud-sync.js (chiffrement, configuration, envoi), db.js, util.js, aba.js, network-policy.js.
// Aucune donnée nominative : identifiant tiré au hasard, tranche d'âge, scores. Version : v10.62 (Lot 17).

import * as db from '../db.js';
import { h, btn, dayKey, percent } from './util.js';
import { profile } from './aba.js';
import { isTeamMode, requireTeamMode } from './network-policy.js';
import { nomDuRole, ouvrirPuisRevenir, syncScreen, screenNavigator } from './sync-screen.js';
import { sha256Hex, normaliserCle } from './sync-chiffre.js';
import { getUnifiedAtecList, getCloudSyncConfig, saveCloudSyncConfig, syncNowWithTeam, DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_PUBLISHABLE_KEY, SYNC_KEY_MIN_LENGTH, cleFacile, generateSyncPassphrase, salonExiste, COHORT_OPTIN_KEY, LAST_SYNC_KEY, TRIAL_CLOUD_MESSAGE, isTrial, cloudAllowed, cloudRefusal, supabaseFetch, phraseServeur, arreterSynchro } from './cloud-sync.js';
import { ACCORD_ETUDE, ACCORD_ETUDE_KEY, JETON_ETUDE_KEY, accordEtude, copieRetiree, jetonEtude, jetonFamilial, oublierSalon, salonsEnAttente } from './sync-oubli.js';
import { appBaseUrl } from './app-address.js';
import { ageYearsOf } from './followup-schema.js';
import { dansUnTaux } from './essais-comptes.js';
import { isStoreApp, storeTextsForPage } from './store-app.js';
import { deuxTouchers } from './deux-touchers.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const COHORT_RANDOM_ID_KEY = 'clinicalCohortRandomId'; // v10.5 : identifiant tiré au hasard (plus dérivé du prénom)
const COHORT_OLD_ID_KEY = 'clinicalCohortOldIdCleaned';
// Lot AL (A04) : date du premier accord (le plus ancien téléphone de la famille gagne), dernier envoi réussi, lignes à retirer du serveur.
const COHORT_SINCE_KEY = 'clinicalCohortSince';
const COHORT_SENT_KEY = 'clinicalCohortLastSent';
const COHORT_TO_REMOVE_KEY = 'clinicalCohortToRemove';
const COHORT_ID = /^KALI-C-[A-Z0-9-]{10,30}$/;
const noterEtude = (code, sev = 'warn') => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/cloud-cohort.js', sev });

// ---------- Protocole d'Étude Clinique Longitudinale Pseudonymisée (T0, T+90, T+180) ----------
// v10.5 (S10) : identifiant tiré au hasard une fois, gardé dans le téléphone. Avant, il venait du prénom (devinable).
async function getOrCreateRandomCohortId() {
  let id = await db.getSetting(COHORT_RANDOM_ID_KEY);
  if (typeof id === 'string' && COHORT_ID.test(id)) return id;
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

// Lot AL (A04-37, A17-21) : « 30 mois » et « 2018 » étaient rangés dans « 13 ans et + ». Même lecture de l'âge que la fiche de suivi.
function toAgeBracket(rawAge) {
  const n = ageYearsOf(rawAge);
  if (n === null) return 'Non renseigné';
  if (n < 4) return '< 4 ans';
  if (n < 7) return '4-6 ans';
  if (n < 10) return '7-9 ans';
  if (n < 13) return '10-12 ans';
  return '13 ans et +';
}

// v10.5 (S12) : effacer du serveur. Seul un téléphone qui a la clé familiale, ou le jeton gardé (sync-oubli.js), peut le faire.
// Vrai : effacé. Faux : il n'y avait rien. Erreur avec `refuse` : la copie existe encore, le serveur ne reconnaît pas ce jeton (A22-23).
async function rpcDelete(fnName, params, salon = null) {
  if (isTrial()) throw cloudRefusal();
  requireTeamMode('la suppression de données sur le serveur');
  const cfg = await getCloudSyncConfig({ creer: false });
  const baseUrl = (salon?.url || cfg.supabaseUrl).replace(/\/$/, '');
  const res = await supabaseFetch(`${baseUrl}/rest/v1/rpc/${fnName}`, salon?.anonKey || cfg.supabaseAnonKey, { method: 'POST', body: JSON.stringify(params) });
  if (!res.ok) throw Object.assign(new Error(await phraseServeur(res, fnName)), { refuse: res.status === 401 || res.status === 403 });
  return (await res.json().catch(() => false)) === true;
}

// ---------- Numéro et jeton de l'étude ----------
// Lot AL (A04-38) : deux téléphones de la même famille envoyaient deux dossiers pour un seul enfant. Le numéro et son jeton voyagent dans le paquet
// chiffré, seulement si l'adulte de CE téléphone a donné son accord ; le plus ancien des deux gagne, l'autre ligne est retirée.
export async function identiteEtude(familyKey, autre = null) {
  let depuis = Number(await db.getSetting(COHORT_SINCE_KEY)) || 0;
  if (!depuis) { depuis = Date.now(); await db.setSetting(COHORT_SINCE_KEY, depuis); }
  const mienne = { id: await getOrCreateRandomCohortId(), jeton: await jetonEtude(familyKey), depuis };
  const lisible = autre && COHORT_ID.test(String(autre.id)) && /^[0-9a-f]{64}$/.test(String(autre.jeton)) && Number(autre.depuis) > 0;
  if (!lisible || autre.id === mienne.id) return mienne;
  if (Number(autre.depuis) > depuis || (Number(autre.depuis) === depuis && autre.id > mienne.id)) return mienne;
  await db.updateSetting(COHORT_TO_REMOVE_KEY, (lignes) => [...(Array.isArray(lignes) ? lignes : []), { id: mienne.id, jeton: mienne.jeton, essais: 0 }].slice(-10));
  await db.setSetting(COHORT_RANDOM_ID_KEY, autre.id);
  await db.setSetting(JETON_ETUDE_KEY, autre.jeton);
  await db.setSetting(COHORT_SINCE_KEY, Number(autre.depuis));
  return { id: autre.id, jeton: autre.jeton, depuis: Number(autre.depuis) };
}

// Rend { retire, reste, dejaEnvoye }. Lot AL (A04-09) : « Rien à effacer » n'est dit que si rien n'a jamais été envoyé. `reste` : le serveur a refusé
// d'effacer une ligne, elle existe encore ; ce refus n'annule pas ce qui a été retiré à côté.
export async function withdrawClinicalCohortData() {
  if (isTrial()) throw cloudRefusal();
  const cfg = await getCloudSyncConfig({ creer: false });
  await db.setSetting(COHORT_OPTIN_KEY, false);
  const [id, envoi, ancienne, lignes] = await Promise.all([COHORT_RANDOM_ID_KEY, COHORT_SENT_KEY, COHORT_OLD_ID_KEY, COHORT_TO_REMOVE_KEY].map((cle) => db.getSetting(cle)));
  const [jeton, familial] = [await jetonEtude(cfg.familyKey), await jetonFamilial(cfg.familyKey)];
  const aRetirer = [{ id, jeton }, { id, jeton: familial }, { id: await legacyCohortId(), jeton: familial }, ...(Array.isArray(lignes) ? lignes : [])].filter((ligne) => ligne.id);
  const retires = new Set();
  const refuses = new Set();
  for (const ligne of aRetirer) {
    try {
      if (await rpcDelete('kalimati_cohort_delete', { p_cohort_id: ligne.id, p_write_token: ligne.jeton })) retires.add(ligne.id);
    } catch (error) {
      if (!error.refuse) throw error; // serveur injoignable : l'écran propose de réessayer
      refuses.add(ligne.id);
    }
  }
  const reste = [...refuses].some((refuse) => !retires.has(refuse)); // un même numéro est essayé avec deux jetons
  if (retires.size && !reste) for (const cle of [COHORT_SENT_KEY, COHORT_TO_REMOVE_KEY]) await db.setSetting(cle, null);
  return { retire: retires.size > 0, reste, dejaEnvoye: Boolean(envoi) || ancienne === true };
}

// Efface la copie chiffrée de la famille sur le serveur (porte SQL v10.5).
// familyKey peut venir de l’écran Réseau : on n’en génère jamais une nouvelle pour « effacer »
// un salon qui n’existe pas. Une clé absente est une erreur claire, pas un faux succès.
// Lot AL (A04-05) : les anciens salons (clé changée, ou oubliée sans Internet) sont effacés d'abord, avec le jeton gardé.
export async function deleteEncryptedRelayBundle({ familyKey = '' } = {}) {
  if (isTrial()) throw cloudRefusal();
  const cfg = await getCloudSyncConfig({ creer: false });
  const key = String(familyKey || cfg.familyKey || '').trim();
  const salons = await salonsEnAttente();
  if (!key && !salons.length) throw new Error('Aucune clé familiale à effacer sur le serveur.');
  await arreterSynchro(); // A04-33 : la synchro en route redéposerait la copie juste après
  let removed = false;
  let refus = null; // un ancien salon refusé n'empêche pas d'effacer les autres ; il reste noté, et on le dit à la fin
  for (const salon of salons) {
    try {
      removed = (await rpcDelete('kalimati_relay_delete', { p_room_hash: salon.roomHash, p_write_token: salon.writeToken }, salon)) || removed;
      await oublierSalon(salon.roomHash);
    } catch (error) {
      if (!error.refuse) throw error;
      refus = error;
    }
  }
  if (key) {
    removed = (await rpcDelete('kalimati_relay_delete', {
      p_room_hash: await sha256Hex(`kalimati-room-v1:${key}`),
      p_write_token: await sha256Hex(`kalimati-relay-write-v1:${key}`),
    })) || removed;
  }
  await copieRetiree();
  if (refus) throw refus;
  return removed;
}

// Appelé par syncNowWithTeam (cloud-sync.js) après l'envoi du paquet, seulement si le parent a consenti.
// Rend 'ok', 'refuse' ou 'echec'. Un échec est noté et dit à l'écran ; il ne bloque pas la synchro de la famille.
export async function syncClinicalCohort({ baseUrl, cfg }) {
  const poster = (nom, corps) => supabaseFetch(`${baseUrl}/rest/v1/rpc/${nom}`, cfg.supabaseAnonKey, { method: 'POST', body: JSON.stringify(corps) });
  let etat = 'ok';
  try {
    const metrics = await computeClinicalCohortMetrics();
    const envoyer = (jeton) => poster('kalimati_cohort_put', { p_cohort_id: metrics.cohortId, p_metrics: metrics, p_write_token: jeton });
    const jeton = await jetonEtude(cfg.familyKey);
    let res = await envoyer(jeton);
    if (res.status === 401 || res.status === 403) { // ligne envoyée par une version d'avant, signée avec la clé familiale
      const familial = await jetonFamilial(cfg.familyKey);
      if (familial !== jeton) { res = await envoyer(familial); if (res.ok) await db.setSetting(JETON_ETUDE_KEY, familial); }
    }
    if (res.ok) await db.setSetting(COHORT_SENT_KEY, Date.now());
    else { etat = 'refuse'; noterEtude(`cohort_put_${res.status}`); }
  } catch (error) { etat = 'echec'; noterEtude(`cohort_put_failed:${error?.name || 'error'}`); }

  // Lignes à retirer : celle d'un autre numéro de la famille (A04-38) et, une fois, celle dont le numéro venait du prénom (v10.0 à v10.4).
  // Lot AL (A04-39) : retirée veut dire que le serveur a répondu vrai. Sinon nouvel essai, trois fois au plus.
  try {
    const garde = await db.getSetting(COHORT_TO_REMOVE_KEY);
    const lignes = Array.isArray(garde) ? garde : [];
    if (!(await db.getSetting(COHORT_OLD_ID_KEY)) && !lignes.some((ligne) => ligne.ancienne)) lignes.push({ id: await legacyCohortId(), jeton: await jetonFamilial(cfg.familyKey), essais: 0, ancienne: true });
    const restent = [];
    for (const ligne of lignes) {
      // null : pas de réseau ou serveur en panne. Cet essai ne compte pas, la ligne reste à retirer.
      const retiree = await poster('kalimati_cohort_delete', { p_cohort_id: ligne.id, p_write_token: ligne.jeton }).then(async (r) => (r.ok ? (await r.json()) === true : r.status >= 500 || r.status === 429 ? null : false)).catch(() => null);
      if (retiree === null) { restent.push(ligne); continue; }
      const finie = retiree || ligne.essais >= 2;
      if (finie && ligne.ancienne) await db.setSetting(COHORT_OLD_ID_KEY, true);
      if (!finie) restent.push({ ...ligne, essais: ligne.essais + 1 });
      else if (!retiree) noterEtude('cohort_row_not_found', 'info');
    }
    await db.setSetting(COHORT_TO_REMOVE_KEY, restent);
  } catch (error) { noterEtude(`cohort_cleanup_failed:${error?.name || 'error'}`); }
  return etat;
}

// Deux repères de langage (début / récent), calculés sur les journaux MLU valides.
function clinicalMluBaselines(orthoLogs) {
  const mluLogs = orthoLogs.filter((l) => typeof l.mlu === 'number' && l.mlu > 0).sort((a, b) => (a.ts || 0) - (b.ts || 0));
  const avg = (arr) => (arr.length ? Number((arr.reduce((s, x) => s + x.mlu, 0) / arr.length).toFixed(2)) : null);
  // Lot AL (A04-30) : le début et le récent ne partagent jamais une note. Avec une seule note, il n'y a pas encore de récent.
  const n = Math.min(20, Math.floor(mluLogs.length / 2));
  return { earlyMlu: avg(n ? mluLogs.slice(0, n) : mluLogs), recentMlu: n ? avg(mluLogs.slice(-n)) : null };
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

  const scoredTrials = trials.filter(dansUnTaux).sort((a, b) => (a.ts || 0) - (b.ts || 0));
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
    generatedAt: dayKey(), // v10.5 : le jour seulement ; Lot AL (A11-36) : celui du téléphone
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
  setTimeout(() => URL.revokeObjectURL(url), 120000); // Lot AL (A04-40) : l'iPhone demande « Télécharger ? », le parent peut prendre son temps
  return report;
}

// Les chiffres de l'étude, calculés dans le téléphone. `suite` : l'accord et les boutons.
function cohortBox(metrics, suite) {
  const atecReminderBanner = metrics.atecDue90Days
    ? h('p', { class: 'note note-warn' },
      metrics.daysSinceLastAtec === null
        ? '⏰ Étude : pensez à remplir le premier bilan inspiré de l’ATEC, dans Progrès. Il sert de point de départ (T0).'
        : `⏰ Étude : ${metrics.daysSinceLastAtec} jours depuis le dernier bilan. Il est temps de remplir le nouveau bilan inspiré de l’ATEC.`)
    : null;
  return h('div', { class: 'card-box', style: { background: 'var(--soft, #E3F4EF)' } },
    h('h3', {}, `📊 Suivi Clinique Longitudinal Pseudonymisé T0 → T+90 → T+180 (${metrics.cohortId})`),
    atecReminderBanner,
    h('p', { class: 'note' },
      `Jours actifs : ${metrics.activeDays} j · Essais ABA : ${metrics.totalAbaTrials} (${metrics.autonomyRatePct ?? '—'} % en autonomie) · `,
      `LME / MLU : ${metrics.mluBaseline ?? '—'} → ${metrics.mluCurrent ?? '—'} mots/phrase · `,
      `Bilan inspiré de l’ATEC : ${metrics.atecBaseline?.total ?? '—'} → ${metrics.atecLatest?.total ?? '—'}${metrics.atecDeltaPoints !== null ? ` (${metrics.atecDeltaPoints > 0 ? '+' : ''}${metrics.atecDeltaPoints} pts)` : ''}`),
    ...suite);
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
    const garde = deuxTouchers(); // Relecture R4 : un double toucher involontaire ne confirme pas
    const b = btn(label, async () => {
      if (!garde.confirme({ montrer: () => { b.textContent = 'Toucher encore pour confirmer'; }, cacher: () => { b.textContent = label; } })) return;
      try { await action(); } catch (err) { body.querySelector('.sync-status')?.replaceChildren(`⚠️ ${err.message || err}`); }
    }, 'ghost tiny');
    return b;
  };

  async function renderInner() {
    const [cfg, lastSync, metrics, accord] = await Promise.all([
      getCloudSyncConfig(),
      db.getSetting(LAST_SYNC_KEY),
      computeClinicalCohortMetrics(),
      accordEtude(),
    ]);
    const team = isTeamMode();
    const exportBtn = btn('📥 Exporter le rapport clinique pseudonymisé (fichier de données)', () => exportClinicalCohortReportJson().catch((error) => {
      noterEtude(`cohort_export_failed:${error?.name || 'error'}`);
      body.querySelector('.sync-status')?.replaceChildren('⚠️ Le fichier n’a pas pu être créé. Réessayez.');
    }), 'ghost tiny');
    // Lot AL (A04-43) : dans l'appli des stores, la synchro est fermée. On garde les chiffres et l'export, et on dit où elle se trouve.
    if (isStoreApp()) {
      body.replaceChildren(h('p', { class: 'note' }, storeTextsForPage().team), h('p', { class: 'note sync-status', role: 'status', 'aria-live': 'polite' }),
        cohortBox(metrics, [h('div', { class: 'row wrap' }, exportBtn)]));
      return;
    }

    const statusMsg = h('p', { class: 'note sync-status', role: 'status', 'aria-live': 'polite' },
      isTrial()
        ? TRIAL_CLOUD_MESSAGE
        : team
          ? (lastSync?.lastSyncAt
            ? `✅ Dernière synchro chiffrée : ${new Date(lastSync.lastSyncAt).toLocaleString('fr-FR')} par ${nomDuRole(lastSync.authorRole)} (Salon #${lastSync.roomHash})`
            : '🔒 Serveur relai Supabase Kalimati pré-configuré et chiffrement AES-256 actif. Touchez simplement « Synchroniser maintenant » !')
          : '🔒 Mode Socle Clinique strict : la synchronisation est désactivée. Ouvrez « Réseau » ci-dessus et activez le « Mode équipe » pour synchroniser.');

    const keyInput = h('input', {
      value: cfg.familyKey,
      placeholder: 'Clé familiale secrète (ex. KALI-SYNC-XXXX-XXXX-XXXX)',
      autocomplete: 'off',
      autocapitalize: 'off', // une clé KALI-SYNC tapée en minuscules est comprise ; une clé choisie reste comme elle est écrite (A04-22)
      autocorrect: 'off',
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
    // Lot AL (A04-47) : si le téléphone ne peut pas écrire, la case revient à sa place et on le dit.
    const choisir = async (chk, ecrire) => {
      try { await ecrire(); } catch (error) {
        chk.checked = !chk.checked;
        noterEtude(`sync_choice_not_saved:${error?.name || 'error'}`);
        statusMsg.textContent = '⚠️ Le choix n’a pas pu être enregistré. Réessayez.';
      }
    };
    const mediaChk = h('input', { type: 'checkbox', disabled: !team });
    mediaChk.disabled = !cloudAllowed();
    const autoWifiChk = h('input', {
      type: 'checkbox',
      checked: cfg.autoSyncWifi ? 'checked' : null,
      disabled: !team,
      onchange: (e) => choisir(e.target, () => saveCloudSyncConfig({ autoSyncWifi: e.target.checked })),
    });
    autoWifiChk.disabled = !cloudAllowed();

    const doSync = async () => {
      if (!cloudAllowed()) {
        statusMsg.textContent = isTrial()
          ? TRIAL_CLOUD_MESSAGE
          : '🔒 Mode Socle Clinique strict : activez d’abord le « Mode équipe » dans la section Réseau.';
        return;
      }
      syncBtn.disabled = true; // un deuxième toucher ne relance rien (A04-48)
      try {
        statusMsg.textContent = '🔄 Chiffrement AES-256 et synchronisation avec l’équipe en cours…';
        // 11.07 (réponse 66) : une famille qui garde une clé facile peut toujours ajouter un téléphone. Son salon existe déjà : elle le rejoint.
        const serveur = { supabaseUrl: urlInput.value.trim() || DEFAULT_SUPABASE_URL, supabaseAnonKey: anonInput.value.trim() || DEFAULT_SUPABASE_PUBLISHABLE_KEY };
        const dejaUtilisee = async (cle) => await salonExiste(cle, serveur)
          && window.confirm('Un partage existe déjà avec cette clé. Est-ce bien celui de votre famille ? Si oui, ce téléphone le rejoint.');
        await saveCloudSyncConfig({
          familyKey: keyInput.value.trim(),
          supabaseUrl: urlInput.value.trim() || DEFAULT_SUPABASE_URL,
          supabaseAnonKey: anonInput.value.trim() || DEFAULT_SUPABASE_PUBLISHABLE_KEY,
          autoSyncWifi: autoWifiChk.checked,
        }, { enforceKey: true, dejaUtilisee });
        const res = await syncNowWithTeam({ includeMedia: mediaChk.checked });
        keyInput.value = (await getCloudSyncConfig()).familyKey;
        statusMsg.replaceChildren(...[
          `✅ Synchronisé à ${new Date(res.lastSyncAt).toLocaleTimeString('fr-FR')} ! Nouveaux éléments fusionnés : +${res.trialsAdded} essais ABA, +${res.orthoAdded} notes ortho, +${res.abcAdded} notes ABC, ${res.cardsChanged} cartes mises à jour.`,
          res.scheduleAdded ? `+${res.scheduleAdded} étapes de routine.` : '',
          res.premierEnvoi ? 'Premier envoi avec cette clé. Si l’autre téléphone a déjà synchronisé, vérifiez que la clé est la même.' : '',
          res.photosRetirees ? 'Trop de photos et de voix : elles ne sont pas parties. Tout le reste est parti.' : '',
          res.essaisRetires ? `Le dossier est très gros : ${res.essaisRetires} anciens essais ne sont pas partis. Ils restent dans ce téléphone.` : '',
          res.etude && res.etude !== 'ok' ? 'Les scores de l’étude n’ont pas pu partir. Kalimati réessaiera à la prochaine synchronisation.' : '',
        ].filter(Boolean).map((phrase) => h('span', { style: { display: 'block' } }, phrase)));
        // Rien de nouveau : la page n'est pas redessinée, le message reste lisible.
        if (typeof onMerged === 'function' && res.changements) onMerged(res);
      } catch (err) {
        statusMsg.textContent = `⚠️ ${err.message || err}`;
      } finally { syncBtn.disabled = !cloudAllowed(); }
    };

    // Lot AL (A04-41) : on partage la clé vraiment utilisée, jamais ce qui est seulement tapé dans la case.
    const cleAPartager = async () => {
      const cle = (await getCloudSyncConfig({ creer: true })).familyKey;
      const tapee = keyInput.value.trim();
      if (tapee && tapee !== cle && normaliserCle(tapee) !== cle) { statusMsg.textContent = '⚠️ Enregistrez d’abord la nouvelle clé.'; return ''; }
      keyInput.value = cle;
      return cle;
    };

    const copyKeyOnly = async () => {
      const k = await cleAPartager();
      if (!k) return;
      try {
        await navigator.clipboard.writeText(k);
        statusMsg.textContent = '📋 Clé AES-256 copiée dans le presse-papiers.';
      } catch {
        statusMsg.textContent = `🔑 Clé à copier : ${k}`;
      }
    };

    const copyMagicHashLink = async () => {
      const k = await cleAPartager();
      if (!k) return;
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
      checked: team && accord.oui ? 'checked' : null,
      disabled: !team,
      onchange: (e) => choisir(e.target, async () => {
        if (e.target.checked) await db.setSetting(ACCORD_ETUDE_KEY, ACCORD_ETUDE);
        await db.setSetting(COHORT_OPTIN_KEY, e.target.checked);
      }),
    });
    cohortChk.checked = cloudAllowed() && accord.oui;
    cohortChk.disabled = !cloudAllowed();

    // 11.07 (réponse 66) : la clé créée par Kalimati est proposée, jamais imposée. Rien ne change tant que l'adulte n'enregistre pas.
    const proposerCle = () => {
      keyInput.value = generateSyncPassphrase();
      reglages.open = true;
      statusMsg.textContent = '🔑 Nouvelle clé prête, pas encore enregistrée. Touchez « Enregistrer la configuration Cloud », puis copiez-la sur chaque téléphone de la famille. Un téléphone qui garde l’ancienne clé ne recevra plus rien.';
    };
    const boutonCle = () => { const b = btn('🔑 Créer une clé sûre', proposerCle, 'ghost tiny cle-sure'); b.disabled = isTrial(); return b; };
    const legacyKeyWarning = !isTrial() && cfg.familyKey && cleFacile(cfg.familyKey)
      ? h('div', { class: 'cle-conseil' },
        h('p', { class: 'note' }, 'Votre clé familiale marche toujours : rien n’est perdu. Mais elle est facile à deviner. Quand vous avez un moment, créez une clé sûre, puis donnez-la à chaque téléphone de la famille.'),
        boutonCle())
      : null;

    const syncBtn = btn('🔄 Synchroniser maintenant avec l’équipe', doSync, 'primary');
    syncBtn.disabled = !cloudAllowed();
    const withdrawBtn = confirmBtn('🗑 Retirer mes scores de l’étude', async () => {
      cohortChk.checked = false; // l'accord est retiré tout de suite, même sans Internet
      let bilan = null;
      try { bilan = await withdrawClinicalCohortData(); } catch (error) { noterEtude(`cohort_withdraw_failed:${error?.name || 'error'}`); }
      if (bilan?.reste) statusMsg.textContent = '⚠️ Participation arrêtée : plus rien ne partira. Mais une ancienne copie des scores existe encore sur le serveur : utilisez la clé d’origine.';
      else if (bilan?.retire) statusMsg.textContent = '✅ Scores retirés du serveur. La participation est arrêtée sur ce téléphone. Si un autre téléphone de la famille participe, arrêtez-la aussi là-bas.';
      else if (bilan && !bilan.dejaEnvoye) statusMsg.textContent = '✅ Participation arrêtée. Rien à effacer sur le serveur.';
      else statusMsg.textContent = '⚠️ Participation arrêtée : plus rien ne partira. Mais les scores déjà envoyés n’ont pas pu être retirés. Réessayez avec Internet.';
    });
    withdrawBtn.disabled = !cloudAllowed();
    const deleteRelayBtn = confirmBtn('🗑 Effacer notre paquet chiffré du serveur', async () => {
      const ok = await deleteEncryptedRelayBundle({ familyKey: cfg.familyKey });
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
        statusMsg.replaceChildren(...[`⚠️ ${err.message || err}`, err.cleRefusee ? 'Votre famille utilise déjà cette clé sur un autre téléphone ? Touchez « Synchroniser maintenant ».' : '']
          .filter(Boolean).map((phrase) => h('span', { style: { display: 'block' } }, phrase)));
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
      ouvrirPuisRevenir(nav, () => syncScreen(nav)); // Lot AL (A04-28) : Retour ramène à la page Progrès entière
    }, 'ghost tiny');

    const reglages = h('details', {},
      h('summary', {}, '⚙️ Paramètres de connexion Cloud Zero-Knowledge ( Clé AES-256 & Supabase pré-rempli )'),
      h('div', { class: 'stack' },
        h('label', { class: 'field' }, '🔑 Clé secrète familiale AES-256 (identique sur le téléphone de chaque adulte de l’équipe)', keyInput),
        h('div', { class: 'row' }, boutonCle()),
        h('p', { class: 'note' }, `Clé créée par Kalimati : 24 caractères (KALI-SYNC-XXXX-XXXX-XXXX). Kalimati refuse les nouvelles clés de moins de ${SYNC_KEY_MIN_LENGTH} caractères, ou faciles à deviner.`),
        h('label', { class: 'field' }, '🌐 URL du projet Supabase (pré-configurée)', urlInput),
        h('label', { class: 'field' }, '🛡️ Clé publique Supabase (publishable key pré-configurée)', anonInput),
        h('div', { class: 'row' }, saveCloudBtn)));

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
      h('label', { class: 'check' }, autoWifiChk, ' Synchroniser automatiquement à l’ouverture quand Internet est actif. Sur iPhone, cela peut aussi utiliser les données mobiles.'),
      h('label', { class: 'check' }, mediaChk, ' Inclure exceptionnellement les photos et voix parentales chiffrées dans cet envoi (par défaut : textes et journaux uniquement)'),
      reglages,
      cohortBox(metrics, [
        accord.aRedemander ? h('p', { class: 'note note-warn' }, 'La liste de ce qui part a été complétée. Vos scores ne partent plus : cochez de nouveau si vous êtes toujours d’accord.') : null,
        h('label', { class: 'check' }, cohortChk, ' Je consens à participer à l’étude clinique Kalimati (facultatif, consentement libre et révocable à tout moment). Envoyé : un numéro tiré au hasard, une tranche d’âge, les scores ATEC (total et 4 parties) avec la date des bilans, la longueur des phrases (LME), le nombre d’essais, le taux d’autonomie, le nombre de moments difficiles notés et le nombre de jours d’utilisation. Jamais de prénom, de date de naissance, de photo ni de voix.'),
        h('p', { class: 'note' }, 'Ces scores ne contiennent ni prénom ni date de naissance : les données sont pseudonymisées, pas totalement anonymes. Elles restent des données de santé : la loi 09-08 (CNDP) s’applique. Vous pouvez retirer les scores du serveur avec le bouton ci-dessous.'),
        h('div', { class: 'row wrap' }, exportBtn, withdrawBtn)]),
      h('div', { class: 'row wrap' },
        deleteRelayBtn),
    );
  }

  wrap.addEventListener('toggle', () => {
    if (wrap.open) render();
  });
  render();
  // Lot AL (A21-31) : le mode étude s'allume dans la même page, les boutons suivent. L'écoute s'arrête avec la boîte.
  const onStudy = () => { if (wrap.isConnected) render(); else window.removeEventListener('kalimati-study-mode', onStudy); };
  if (typeof window !== 'undefined') window.addEventListener?.('kalimati-study-mode', onStudy);
  return wrap;
}
