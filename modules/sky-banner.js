// sky-banner.js — Lot L (L3-d) : le ciel de l'Accueil suit l'heure du téléphone.
// Aucun réseau, aucune animation : un dessin SVG et un mot doux.
// En thème Contraste, le bandeau devient un simple soleil / lune sur fond uni.
// API exportée : skyMoment, skyWord, skyBanner. Tests : tools/test-design-l.mjs, tools/test-lot-al-a21.mjs.
import { h, svgNode } from './util.js';

// Lot AL (A21-24) : dans les langues de l'application. L'amazigh n'a pas de mot relu : le ciel se montre alors sans texte.
const SKY_TEXT = {
  matin: { fr: 'Bonjour', dr: 'صباح الخير', ar: 'صباح الخير', en: 'Good morning', es: 'Buenos días', de: 'Guten Morgen', it: 'Buongiorno', pt: 'Bom dia', nl: 'Goedemorgen', tr: 'Günaydın', zh: '早上好' },
  'apres-midi': { fr: 'Bon après-midi', dr: 'مسا الخير', ar: 'طاب مساؤك', en: 'Good afternoon', es: 'Buenas tardes', de: 'Guten Tag', it: 'Buon pomeriggio', pt: 'Boa tarde', nl: 'Goedemiddag', tr: 'İyi günler', zh: '下午好' },
  soir: { fr: 'Bonsoir', dr: 'مسا الخير', ar: 'مساء الخير', en: 'Good evening', es: 'Buenas noches', de: 'Guten Abend', it: 'Buonasera', pt: 'Boa noite', nl: 'Goedenavond', tr: 'İyi akşamlar', zh: '晚上好' },
  nuit: { fr: 'Bonne nuit', dr: 'تصبح على خير', ar: 'تصبح على خير', en: 'Good night', es: 'Buenas noches', de: 'Gute Nacht', it: 'Buonanotte', pt: 'Boa noite', nl: 'Goedenacht', tr: 'İyi geceler', zh: '晚安' },
};

const SKY_SVG = {
  matin: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
  'apres-midi': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="16" cy="9" r="4"/><path d="M16 2v2"/><path d="M16 14v2"/><path d="m21.2 3.8-1.4 1.4"/><path d="m10.8 12.8-1.4 1.4"/><path d="M23 9h-2"/><path d="M11 9H9"/><path d="M3 19h18"/><path d="M5 16c1.5-1 3-1 4.5 0"/></svg>',
  soir: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 18a6 6 0 0 1-6-6c0-1.5.6-2.9 1.5-4A6 6 0 1 0 17 18Z"/><path d="M3 21h18"/><path d="M6 16h.01"/><path d="M4 12h.01"/></svg>',
  nuit: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/><path d="M17 4h.01"/><path d="M20 7h.01"/></svg>',
};

// 6 h–12 h : matin ; 12 h–18 h : après-midi ; 18 h–21 h : soir ; sinon nuit.
export function skyMoment(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 6 && hour < 12) return 'matin';
  if (hour >= 12 && hour < 18) return 'apres-midi';
  if (hour >= 18 && hour < 21) return 'soir';
  return 'nuit';
}

// Le mot du moment, ou null quand la langue n'en a pas de relu (amazigh).
export const skyWord = (moment, lang = 'fr') => SKY_TEXT[moment]?.[lang] ?? null;

// Lot AL (A21-35) : le ciel affiché suit l'heure tout seul, et au retour dans l'application. Un seul ciel est à l'écran.
let shown = null;
let watching = false;
function follow() {
  if (shown?.node.isConnected && shown.node.dataset.moment !== skyMoment()) paint(shown.node, shown.lang);
}
function watch() {
  if (watching) return;
  watching = true;
  document.addEventListener?.('visibilitychange', () => { if (!document.hidden) follow(); });
  setInterval(follow, 60000).unref?.(); // unref : seulement sous Node, pour les tests
}

function paint(node, lang) {
  const moment = skyMoment();
  const text = skyWord(moment, lang);
  node.className = `sky-banner sky-${moment}`;
  node.dataset.moment = moment;
  if (text) { node.setAttribute('role', 'img'); node.setAttribute('aria-label', text); } else node.setAttribute('aria-hidden', 'true');
  node.replaceChildren(h('span', { class: 'sky-icon', 'aria-hidden': 'true' }, svgNode(SKY_SVG[moment])), ...(text ? [h('span', { class: 'sky-word' }, text)] : []));
}

export function skyBanner(lang = 'fr') {
  const node = h('div', {});
  paint(node, lang);
  shown = { node, lang };
  watch();
  return node;
}
