// session-plan.js — Séance courte et prévisible (Lot R, L R-21, R-22).
// 12 essais par défaut, 8 en mode court, 20 en mode long, ou sans limite (0).
// Annonce de fin 2 essais avant, bouton « Fini » toujours accessible en fin de séance, « Encore » pour continuer.
// Dépendances : util.js (h, btn), section-i18n.js, choice-trial.js, error-log.js.
// API exportée : SESSION_LENGTHS, sessionLength, sessionInfo, sessionEndCard, remainingText, maybeSessionUI, finDeSeanceBientot,
//   retirerFinDeSeance.
// État partagé : closDuJour, les jeux où « Fini » a été touché aujourd'hui (en mémoire). « Fini » envoie « kalimati-session-fini » :
//   spaces.js revient alors à la liste des jeux.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a18.mjs, tools/e2e/lot-r-essais-etudes.spec.mjs, tools/e2e/lot-s-essais-branches.spec.mjs.
import { h, btn, dayKey } from './util.js';
import { tx, langueEcran } from './section-i18n.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { currentSessionCount, sessionLengthFor, restartSession, getTrialState } from './choice-trial.js';

export const SESSION_LENGTHS = [8, 12, 20, 0];

export function sessionLength(profile = {}) {
  const brut = profile && profile.sessionLength;
  const n = brut === null || brut === undefined || brut === '' ? 12 : Number(brut); // Lot AL (A10-27) : une valeur vide n'est pas « sans limite »
  return SESSION_LENGTHS.includes(n) ? n : 12;
}

// count : nombre d'essais déjà faits dans la séance du jour (état trial-engine).
export function sessionInfo(count, length = 12) {
  const done = Math.max(0, Math.round(Number(count) || 0));
  const len = Math.max(0, Math.round(Number(length) || 0));
  if (!len) return { count: done, length: 0, remaining: null, announceEnd: false, finished: false };
  const remaining = Math.max(0, len - done);
  return {
    count: done,
    length: len,
    remaining,
    announceEnd: remaining > 0 && remaining <= 2,
    finished: done >= len,
  };
}

// Carte de fin de séance : « Encore » (relance) ou « Fini » (retour). Aucune couleur rouge, aucun son d'échec.
export function sessionEndCard({ length = 12, onEncore, onFini, lang = 'fr' } = {}) {
  const text = tx('sessionEnd', lang);
  const card = h('div', { class: 'session-end-card', role: 'dialog', 'aria-label': text },
    h('p', { class: 'session-end-title' }, `🌙 ${text}`),
    h('p', { class: 'note' }, tx('sessionDoneNote', lang, { n: length })),
    h('div', { class: 'row center' },
      btn(tx('sessionEncore', lang), () => { try { if (onEncore) onEncore(); } catch (e) { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_session_encore', { module: 'modules/session-plan.js', sev: 'warn' }); } }, 'primary'),
      btn(tx('sessionFini', lang), () => { try { if (onFini) onFini(); } catch (e) { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_session_fini', { module: 'modules/session-plan.js', sev: 'warn' }); } }, 'ghost')));
  return card;
}

// Lot AL (A18-17) : jeu → jour où « Fini » a été touché. La carte ne revient plus après chaque réponse ce jour-là ; une séance relancée
// (« Encore ») ou rallongée par l'adulte rouvre la règle.
const closDuJour = new Map();
// Lot AL (A19-43, A18-34) : « Encore un essai », jamais « Encore 1 essais » ; l'arabe a aussi un mot pour deux.
export function remainingText(n, lang = 'fr') {
  const cle = n === 1 ? 'sessionRemainingOne' : (n === 2 && langueEcran(lang) === 'ar' ? 'sessionRemainingTwo' : 'sessionRemaining');
  return tx(cle, lang, { n });
}

// Vérifie la séance après un essai : annonce discrète 2 essais avant la fin, carte de fin avec Encore / Fini.
export function maybeSessionUI(goalId, lang = 'fr') {
  try {
    if (typeof document === 'undefined' || !document.body) return null;
    const length = sessionLengthFor();
    if (!length) return null;
    const state = getTrialState(goalId);
    const same = state.session && state.session.day === dayKey();
    const count = same ? state.session.n : currentSessionCount(goalId);
    const info = sessionInfo(count, length);
    if (info.announceEnd) {
      const prev = document.querySelector('.session-announce');
      if (prev) prev.remove();
      const t = document.createElement('div');
      t.className = 'session-announce';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      t.textContent = remainingText(info.remaining, lang);
      document.body.append(t);
      setTimeout(() => t.remove(), 3500);
    }
    if (!info.finished) closDuJour.delete(goalId);
    if (info.finished && closDuJour.get(goalId) !== dayKey() && !document.querySelector('.session-end-card')) {
      const card = sessionEndCard({
        length,
        lang,
        onEncore: () => { restartSession(goalId); card.remove(); },
        onFini: () => {
          closDuJour.set(goalId, dayKey());
          card.remove();
          document.dispatchEvent(new CustomEvent('kalimati-session-fini', { detail: { goalId } }));
        },
      });
      document.body.append(card);
    }
    return info;
  } catch (e) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_seance_fin_affichage', { module: 'modules/session-plan.js', sev: 'warn' });
    return null;
  }
}

// Lot AL (A18-17) : la séance est vérifiée un instant après la réponse ; si l'écran du jeu est quitté entre-temps, rien ne s'affiche.
let attente = 0;
export function finDeSeanceBientot(goalId, lang, ms = 450) {
  clearTimeout(attente);
  attente = setTimeout(() => maybeSessionUI(goalId, lang), ms);
}

// Appelée quand un écran est quitté : la carte de fin et l'annonce ne restent jamais collées par-dessus Parler ou un autre jeu.
export function retirerFinDeSeance() {
  clearTimeout(attente);
  if (typeof document === 'undefined') return;
  document.querySelectorAll('.session-end-card, .session-announce:not([data-grille])').forEach((node) => node.remove());
}
