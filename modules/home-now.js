// home-now.js — Lot I (E01) : la carte « Maintenant » de l'Accueil.
// Elle lit la routine choisie et les coches du jour dans le téléphone, puis montre la prochaine
// étape à faire. Rien ne part sur le réseau ; si la routine n'a pas d'étape à venir, la carte reste absente.
// Dépendances : util, ex-schedule (la journée du jour), languages, section-i18n, ecran-arabe, parler-textes, error-log.
// État partagé : aucun (lecture seule).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (lecture ratée : la carte reste absente).
// Tests : tools/test-lot-al-a08.mjs.
import { h, svgNode } from './util.js';
import { loadToday } from './ex-schedule.js';
import { formatDarijaText, isDarijaArabicScript } from './languages.js';
import { getActiveLang } from './section-i18n.js';
import { arabicText } from './ecran-arabe.js';
import { texteParler } from './parler-textes.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

// Lot AL (A08-43, A08-44) : une seule règle, celle de « Ma journée ». Avant, l'accueil relisait la base à sa façon :
// il ignorait les étapes annulées ou remplacées et l'imprévu, et comptait les coches d'une routine supprimée.
export function nextStep({ steps, doneIds }) {
  const index = steps.findIndex((step) => !doneIds.has(step.id));
  if (index < 0) return null;
  return { step: steps[index], rest: steps.length - index, after: steps[index + 1] || null };
}

// Lot AE : en darija, l'étape porte le même nom que dans Ma journée (« نمشي للطواليط »).
function nowTexts({ step, rest, after }) {
  if (getActiveLang() === 'dr') {
    const name = (one) => formatDarijaText(one) || one.fr;
    if (isDarijaArabicScript()) return [`دابا: ${name(step)}`, `${rest === 1 ? 'مرحلة وحدة' : `${rest} ديال المراحل`}${after ? ` · ومن بعد ${name(after)}` : ''}`];
    return [`Daba : ${name(step)}`, `${rest === 1 ? 'mer7ala we7da' : `${rest} dyal l-mara7il`}${after ? ` · w mn be3d ${name(after)}` : ''}`]; // 11.21 : les mêmes mots qu'en lettres arabes
  }
  const lang = getActiveLang();
  // En arabe classique, une étape écrite par le parent garde son mot arabe, comme dans « Ma journée ».
  const name = (one) => { const traduit = arabicText(one.fr, 'ar'); return lang === 'ar' && traduit === one.fr && one.ar ? one.ar : one.fr; };
  const cle = rest > 1 ? (after ? 'desEtapesPuis' : 'desEtapes') : (after ? 'uneEtapePuis' : 'uneEtape');
  return [texteParler('maintenant', lang, { etape: name(step) }), texteParler(cle, lang, { n: rest, etape: after ? name(after).toLowerCase() : '' })];
}

function paint(card, found) {
  if (!card || !card.isConnected) return;
  if (!found) { card.hidden = true; return; }
  const [title, detail] = nowTexts(found);
  card.hidden = false;
  card.replaceChildren(
    // v10.80 (lot J) : un vrai nœud SVG. h('svg') créait un élément HTML vide, sans tracé.
    h('span', { class: 'home-now-icon', 'aria-hidden': 'true' },
      svgNode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>')),
    h('span', { class: 'home-now-text' },
      h('strong', {}, title),
      h('small', {}, detail)),
    h('span', { class: 'home-now-chevron', 'aria-hidden': 'true' }, '›'));
}

// La carte est d'abord posée vide et masquée : l'Accueil ne bloque jamais sur IndexedDB.
export function homeNowCard(open) {
  const card = h('button', { type: 'button', class: 'home-now', hidden: true, onclick: () => open() });
  loadToday().then((today) => paint(card, nextStep(today))).catch(() => {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'home_now_read_failed', { module: 'modules/home-now.js', sev: 'warn' });
    card.hidden = true;
  });
  return card;
}
