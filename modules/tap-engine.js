// v10.23 (Sprint 1) : le moteur tactile central. Un seul endroit décide si un toucher est un vrai choix,
// pour que la grille de Parler, la barre des mots rapides, les suggestions (app.js) et les scènes (talk-tools.js)
// appliquent exactement les mêmes règles (appui suffisant, doigt qui ne glisse pas, pas de double toucher).
// Les jeux et le quadrillage des émotions n'utilisent pas ce moteur.
// Les règles viennent des réglages du parent (modules/aac-plus.js) : rien n'est imposé à l'enfant.
// tap-engine.js — décide si un toucher est un vrai choix (appui suffisant, pas de glissement, pas de double toucher).
// v10.62 : en-tête de documentation ajouté.
// Dépendances : ./aac-plus.js, ./native-bridge.js (Lot AB).
// API exportée : TAP_COOLDOWN_MS, resetTapMemory, acceptTap, tapFeedback, bindTap.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-pepites.mjs, tools/test-clinique.mjs, tools/test-lot-al-a08.mjs.
import { trackPress, touchAllowed, steadyHandEnabled, TREMOR_PX, appuiDemande, repriseDemandee } from './aac-plus.js';
import { nativeTapFeedback } from './native-bridge.js'; // Lot AB (v10.96) : retour au toucher dans l'appli des stores

// Deux touchers collés sur la même chose = un seul choix.
export const TAP_COOLDOWN_MS = 400;

let lastTap = { key: null, at: 0 };

export const resetTapMemory = () => { lastTap = { key: null, at: 0 }; };

const nomDe = (key) => (key === undefined || key === null ? 'default' : key);
// Le toucher qui commence sera-t-il refusé parce qu'il suit de trop près le dernier choix ? Ne retient rien.
const tropTot = (key, debounceMs) => {
  const depuis = performance.now() - lastTap.at;
  if (lastTap.key === null) return false;
  return (nomDe(key) === lastTap.key && depuis < debounceMs) || depuis < repriseDemandee();
};

// pressMs : durée de l'appui (Number.MAX_SAFE_INTEGER si on ne l'a pas mesuré, ex. balayage à la souris).
// movedPx : distance parcourue par le doigt entre l'appui et le relâchement.
// Rend '' si le toucher est un vrai choix, sinon la raison du refus : 'glisse', 'double' (touche répétée) ou 'court'
// (appui plus court que le réglage du parent). Ce sont les mots attendus par error-log.js (A17-42).
// Lot AL (A08-50) : touchAllowed() retient l'heure du toucher, il passe donc en dernier. Avant, un toucher
// tremblé et refusé comptait quand même, et le bon toucher qui suivait était refusé aussi.
function refusDe({ key, pressMs = Number.MAX_SAFE_INTEGER, movedPx = 0, debounceMs = TAP_COOLDOWN_MS } = {}) {
  if (steadyHandEnabled() && movedPx > TREMOR_PX) return 'glisse';
  const now = performance.now();
  const tapKey = nomDe(key);
  if (tapKey === lastTap.key && now - lastTap.at < debounceMs) return 'double';
  if (!touchAllowed(pressMs)) return pressMs < appuiDemande() ? 'court' : 'double';
  lastTap = { key: tapKey, at: now };
  return '';
}
export function acceptTap(toucher) { return refusDe(toucher) === ''; }

// Le retour visuel du toucher : la carte palpite, l'enfant voit que c'est bien lui qui a agi.
export function tapFeedback(el, ms = TAP_COOLDOWN_MS) {
  if (!el) return;
  el.classList.remove('pressed');
  void el.offsetWidth;
  el.classList.add('pressed', 'card-just-tapped');
  clearTimeout(el._tapFeedbackTimer);
  el._tapFeedbackTimer = setTimeout(() => el.classList.remove('card-just-tapped'), ms);
  nativeTapFeedback();
}

// Le même garde-fou branché sur n'importe quel élément : une carte, une vignette, un bouton de jeu.
// skip : fonction qui, quand elle répond vrai, laisse passer le toucher sans filtre (mode adulte).
// Lot K (K4) : onPress part au pointerdown (le son ne doit pas attendre le relâchement du doigt) ;
// onCancel part si le doigt glisse de plus de TREMOR_PX (l'enfant change de carte).
// Lot AL : onPress ne part pas quand le toucher sera refusé de toute façon : 2e toucher d'un double toucher
// (A08-07 : il coupait le mot en cours), ou réglage « Appui 0,3 / 0,6 s » (A08-51 : la voix part alors au choix
// accepté). onCancel n'arrive que si onPress est parti. onRejected reçoit la raison du refus.
const DEFILE_PX = 8; // le doigt a bougé : le téléphone a pris la main pour faire défiler la page
const CLIC_APRES_MS = 700; // le clic suit de près le doigt qui se lève
const DEFILE_MS = 350; // plus tard, sans bouger, c'est un appui long : le mot est dit jusqu'au bout
export function bindTap(el, onPick, { key = null, debounceMs = TAP_COOLDOWN_MS, onRejected = null, skip = null, onPress = null, onCancel = null } = {}) {
  const press = trackPress(el);
  const cle = () => key ?? el.dataset.cardId ?? el;
  let parti = 0; // heure du onPress en cours, 0 si aucun
  // Le clic vient-il du doigt posé ici ? Sinon (contacteur, clavier, balayage), l'ancien appui ne compte pas.
  let pose = false;
  let leve = 0;
  const annuler = () => {
    if (!parti) return;
    parti = 0;
    if (typeof onCancel === 'function') onCancel();
  };
  el.addEventListener('pointerdown', (event) => {
    if (typeof event.button === 'number' && event.button > 0) return;
    parti = 0;
    pose = true;
    leve = 0;
    if (typeof onPress !== 'function' || appuiDemande() > 0 || tropTot(cle(), debounceMs)) return;
    parti = performance.now();
    onPress();
  });
  el.addEventListener('pointermove', () => { if ((el._movedPx || 0) > TREMOR_PX) annuler(); });
  el.addEventListener('pointerup', () => { leve = performance.now(); });
  // Lot AL (A08-08) : la page défile sous le doigt, le navigateur annule le toucher. Rien n'a été choisi :
  // la voix s'arrête. Aucune attente n'est ajoutée avant la voix d'un vrai toucher.
  el.addEventListener('pointercancel', () => {
    if (parti && ((el._movedPx || 0) > DEFILE_PX || performance.now() - parti < DEFILE_MS)) annuler();
    parti = 0;
    pose = false;
  });
  el.addEventListener('click', () => {
    const duDoigt = pose && (!leve || performance.now() - leve < CLIC_APRES_MS);
    const pressMs = duDoigt ? press() : Number.MAX_SAFE_INTEGER;
    const movedPx = duDoigt ? el._movedPx || 0 : 0;
    pose = false;
    if (typeof skip === 'function' && skip()) return onPick(pressMs);
    const refus = refusDe({ key: cle(), pressMs, movedPx, debounceMs });
    if (!refus) { parti = 0; return onPick(pressMs); }
    annuler();
    if (typeof onRejected === 'function') onRejected(refus);
  });
  return el;
}
