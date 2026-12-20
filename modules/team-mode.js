// 🔒 Réglage parent « Socle Clinique / Mode équipe » et retour au silence réseau.
// team-mode.js — réglage parent « Socle Clinique strict / Mode équipe » et retour au silence réseau.
// v10.62 : les catchs vides du mode clinique sont journalisés (JS_RUNTIME).
// Dépendances : ../db.js, ./util.js, ./network-policy.js, ./online-bank.js, ../speech.js, ./cloud-sync.js, ./sync-screen.js, ./error-log.js, ./store-app.js (Lot AB).
// API exportée : applyStrictClinicalMode, networkModeBox.
// État partagé : aucun.
// Journal erreurs : JS_RUNTIME.
// Tests : tools/test-clinical-mode.mjs.
import * as db from '../db.js';
import { h } from './util.js';
import { isTeamMode, setTeamMode } from './network-policy.js';
import { setOnlineLookupAllowed } from './online-bank.js';
import { setCloudSpeechAllowed, SPEECH_SETTING_KEY } from '../speech.js';
import { saveCloudSyncConfig, COHORT_OPTIN_KEY } from './cloud-sync.js';
import { rememberScreenNavigator } from './sync-screen.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { isStoreApp, storeTextsForPage } from './store-app.js'; // Lot AB (v10.96)

// Repasse toutes les fonctions réseau à l'arrêt. Le mode clinique reste le défaut.
export async function applyStrictClinicalMode() {
  await setTeamMode(false);
  await setOnlineLookupAllowed(false);
  setCloudSpeechAllowed(false);
  try {
    await db.setSetting(SPEECH_SETTING_KEY, false);
    await db.setSetting(COHORT_OPTIN_KEY, false);
  } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'strict_clinical_save_failed', { module: 'team-mode.js:applyStrictClinicalMode', sev: 'error' }); }
  try {
    await saveCloudSyncConfig({ autoSyncWifi: false });
  } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'strict_clinical_sync_failed', { module: 'team-mode.js:applyStrictClinicalMode', sev: 'error' }); }
}

export function networkModeBox(nav = null) {
  // Le tableau de bord affiche d'abord cette boîte, puis celle de synchro : on lui
  // transmet le navigateur pour que l'écran Synchronisation puisse revenir ici.
  if (nav) rememberScreenNavigator(nav);
  const status = h('p', { class: 'note' });
  const teamChk = h('input', {
    type: 'checkbox',
    checked: isTeamMode() ? 'checked' : null,
    onchange: async (e) => {
      if (e.target.checked) await setTeamMode(true);
      else await applyStrictClinicalMode();
      render();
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
    status.textContent = on
      ? '🟠 Mode équipe activé. Les fonctions réseau restent ensuite allumées une par une : synchro Supabase, cohorte d’étude, images ARASAAC/Wikipédia et reconnaissance vocale Google. Rien ne part tant que la fonction concernée n’est pas aussi cochée.'
      : '🟢 Mode Socle Clinique strict (par défaut) : Kalimati fonctionne hors ligne. Seule exception : le compteur anonyme d’installations, avec son propre interrupteur dans Progrès → Réseau. Aucune synchro ni envoi vers ARASAAC, Wikipédia ou Google. Les images et voix déjà gardées dans le téléphone restent disponibles.';
  }
  render();

  return h('details', { class: 'card-box' },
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
            .then(({ networkScreen }) => nav.openScreen(() => networkScreen(nav), () => networkModeBox(nav)))
            .catch(() => {
              // Le module n'a pas pu être chargé : on le note sans donnée personnelle.
              logDiagnostic(LOG_TYPES.JS_RUNTIME, 'network_screen_open_failed', { module: 'team-mode.js:networkModeBox', sev: 'error' });
            }),
        }, 'Ouvrir l’écran Réseau'),
        // Maquette X08 : le détail du Socle clinique vit sur son propre écran, sans requête.
        h('button', {
          type: 'button', class: 'btn ghost tiny', id: 'socle-open',
          onclick: () => import('./socle-clinic-screen.js')
            .then(({ socleClinicScreen }) => nav.openScreen(() => socleClinicScreen(nav), () => networkModeBox(nav)))
            .catch(() => {}),
        }, 'Ouvrir le Socle clinique')) : null));
}
