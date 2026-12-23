// team-mode.js — réglage parent « Socle Clinique strict / Mode équipe » et retour au silence réseau.
// v10.62 : les catchs vides du mode clinique sont journalisés (JS_RUNTIME).
// Dépendances : ../db.js, ./util.js, ./network-policy.js, ./online-bank.js, ../speech.js, ./cloud-sync.js, ./sync-screen.js, ./error-log.js, ./store-app.js (Lot AB).
// API exportée : applyStrictClinicalMode, networkModeBox.
// État partagé : aucun.
// Journal erreurs : JS_RUNTIME.
// Tests : tools/test-clinical-mode.mjs, tools/test-lot-al-a05.mjs.
import * as db from '../db.js';
import { h } from './util.js';
import { isTeamMode, setTeamMode, isForcedOffline, NETWORK_MODE_KEY, NETWORK_MODE_TEAM } from './network-policy.js';
import { setOnlineLookupAllowed } from './online-bank.js';
import { setCloudSpeechAllowed, SPEECH_SETTING_KEY } from '../speech.js';
import { saveCloudSyncConfig, isTrial, COHORT_OPTIN_KEY } from './cloud-sync.js';
import { rememberScreenNavigator } from './sync-screen.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { isStoreApp, storeTextsForPage } from './store-app.js'; // Lot AB (v10.96)

// Le choix est-il vraiment gardé dans le téléphone ? setTeamMode ne dit pas si son écriture a échoué : on relit.
async function modeIsSaved(team) {
  return ((await db.getSetting(NETWORK_MODE_KEY)) === NETWORK_MODE_TEAM) === team;
}

// Repasse toutes les fonctions réseau à l'arrêt. Le mode clinique reste le défaut.
// Rend false si une écriture a raté (A05-26) : le réseau est coupé maintenant, mais il se rallumerait au prochain
// démarrage. L'appelant doit le dire. Une écriture ratée n'empêche plus les suivantes.
export async function applyStrictClinicalMode() {
  let saved = true;
  const keep = async (code, write) => {
    try {
      if ((await write()) === false) throw new Error('not_saved');
    } catch {
      saved = false;
      logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'team-mode.js:applyStrictClinicalMode', sev: 'error' });
    }
  };
  setCloudSpeechAllowed(false); // d'abord en mémoire : la voix en ligne s'arrête même si rien ne peut s'écrire
  await keep('strict_clinical_mode_failed', async () => { await setTeamMode(false); return modeIsSaved(false); });
  await keep('strict_clinical_images_failed', () => setOnlineLookupAllowed(false));
  await keep('strict_clinical_save_failed', () => db.setSetting(SPEECH_SETTING_KEY, false));
  await keep('strict_clinical_cohort_failed', () => db.setSetting(COHORT_OPTIN_KEY, false));
  // La version d'essai n'a pas de synchro : saveCloudSyncConfig y refuse toujours, ce n'est pas une panne (A05-46).
  if (!isTrial()) await keep('strict_clinical_sync_failed', () => saveCloudSyncConfig({ autoSyncWifi: false }));
  return saved;
}

// home : l'écran où « Retour » doit ramener depuis Réseau ou Socle clinique. Par défaut, la page Progrès entière.
export function networkModeBox(nav = null, home = null) {
  // Le tableau de bord affiche d'abord cette boîte, puis celle de synchro : on lui
  // transmet le navigateur pour que l'écran Synchronisation puisse revenir ici.
  if (nav) rememberScreenNavigator(nav);
  // A05-27 : avant, « Retour » redessinait cette boîte seule, sans page autour ni bouton pour sortir.
  const backHome = home || (() => import('./dashboard.js').then((m) => m.dashboardScreen(nav)));
  const status = h('p', { class: 'note' });
  const pasOuvert = () => { status.textContent = 'Cet écran n’a pas pu s’ouvrir. Réessayez dans un instant.'; }; // Lot AL (A05-46) : dit aussi au parent
  const teamChk = h('input', {
    type: 'checkbox',
    checked: isTeamMode() ? 'checked' : null,
    onchange: async (e) => {
      let ok;
      try {
        if (e.target.checked) {
          await setTeamMode(true);
          ok = await modeIsSaved(true);
        } else ok = await applyStrictClinicalMode();
      } catch {
        ok = false;
        logDiagnostic(LOG_TYPES.JS_RUNTIME, 'network_mode_change_failed', { module: 'team-mode.js:networkModeBox', sev: 'warn' });
      }
      render();
      if (!ok && !teamChk.disabled) status.textContent = '⚠️ Ce choix vaut pour cette fois seulement : il n’a pas pu être gardé. La mémoire du téléphone est peut-être pleine. Libérez de la place, puis recommencez.';
    },
  });

  function render() {
    const on = isTeamMode();
    teamChk.checked = on;
    // Lot AB : dans l'appli des stores, la case reste fermée et le texte dit où trouver le Mode équipe.
    if (isStoreApp()) {
      teamChk.disabled = true;
      status.textContent = storeTextsForPage().team;
      return;
    }
    // A05-45 : en mode étude, le réseau est verrouillé. La case se décochait seule, sans dire pourquoi.
    teamChk.disabled = isForcedOffline();
    if (teamChk.disabled) {
      status.textContent = 'Mode étude en cours : le réseau reste coupé. Votre choix reviendra à la fin du mode étude.';
      return;
    }
    status.textContent = on
      ? '🟠 Mode équipe activé. Les fonctions réseau restent ensuite allumées une par une : synchro Supabase, cohorte d’étude, images ARASAAC/Wikipédia et reconnaissance vocale Google. Rien ne part tant que la fonction concernée n’est pas aussi cochée.'
      : '🟢 Mode Socle Clinique strict (par défaut) : Kalimati fonctionne hors ligne. Seule exception : le compteur anonyme d’installations, avec son propre interrupteur dans Progrès → Réseau. Aucune synchro ni envoi vers ARASAAC, Wikipédia ou Google. Les images et voix déjà gardées dans le téléphone restent disponibles.';
  }
  render();

  const box = h('details', { class: 'card-box' },
    h('summary', {}, '🔒 Réseau : Socle Clinique strict / Mode équipe'),
    h('div', { class: 'stack' },
      status,
      h('label', { class: 'check' }, teamChk, ' J’active le « Mode équipe » (facultatif, réversible à tout moment)'),
      h('p', { class: 'note' },
        'Le Mode équipe autorise seulement l’accès aux fonctions réseau ci-dessous, chacune restant éteinte par défaut. En revenant au mode strict, la synchro automatique, la cohorte, les images en ligne et la voix Google sont éteintes. Les fonctions cloud restent indisponibles dans la version d’essai. Une copie déjà envoyée au serveur doit être supprimée avant de quitter le Mode équipe (boutons dans « Synchronisation »).'),
      // Maquette T07 : l'écran « Réseau » reprend ce réglage en pleine page.
      nav ? h('div', { class: 'stack' },
        h('button', {
          type: 'button', class: 'btn ghost tiny', id: 'network-open',
          onclick: () => import('./network-screen.js')
            .then(({ networkScreen }) => nav.openScreen(() => networkScreen(nav), backHome))
            .catch(() => {
              // Le module n'a pas pu être chargé : on le note sans donnée personnelle.
              logDiagnostic(LOG_TYPES.JS_RUNTIME, 'network_screen_open_failed', { module: 'team-mode.js:networkModeBox', sev: 'error' });
              pasOuvert();
            }),
        }, 'Ouvrir l’écran Réseau'),
        // Maquette X08 : le détail du Socle clinique vit sur son propre écran, sans requête.
        h('button', {
          type: 'button', class: 'btn ghost tiny', id: 'socle-open',
          onclick: () => import('./socle-clinic-screen.js')
            .then(({ socleClinicScreen }) => nav.openScreen(() => socleClinicScreen(nav), backHome))
            .catch(() => {
              logDiagnostic(LOG_TYPES.JS_RUNTIME, 'socle_screen_open_failed', { module: 'team-mode.js:networkModeBox', sev: 'error' });
              pasOuvert();
            }),
        }, 'Ouvrir le Socle clinique')) : null));

  // Le mode étude s'allume dans la même page : la case suit tout de suite. L'écoute s'arrête avec la boîte (A21-31).
  const onStudy = () => {
    if (!box.isConnected) { window.removeEventListener('kalimati-study-mode', onStudy); return; }
    render();
  };
  if (typeof window !== 'undefined') window.addEventListener?.('kalimati-study-mode', onStudy);
  return box;
}
