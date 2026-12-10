// sky-banner.js — Lot L (L3-d) : le ciel de l'Accueil suit l'heure du téléphone.
// Aucun réseau, aucune animation : un dessin SVG et un mot doux.
// En thème Contraste, le bandeau devient un simple soleil / lune sur fond uni.
import { h, svgNode } from './util.js';

const SKY_TEXT = {
  matin: { fr: 'Bonjour', dr: 'صباح الخير', ar: 'صباح الخير', en: 'Good morning' },
  'apres-midi': { fr: 'Bon après-midi', dr: 'مسا الخير', ar: 'طاب مساؤك', en: 'Good afternoon' },
  soir: { fr: 'Bonsoir', dr: 'مسا الخير', ar: 'مساء الخير', en: 'Good evening' },
  nuit: { fr: 'Bonne nuit', dr: 'تصبح على خير', ar: 'تصبح على خير', en: 'Good night' },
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

export function skyBanner(lang = 'fr') {
  const moment = skyMoment();
  const text = SKY_TEXT[moment][lang] || SKY_TEXT[moment].fr;
  return h('div', {
    class: `sky-banner sky-${moment}`,
    'data-moment': moment,
    role: 'img',
    'aria-label': text,
  }, h('span', { class: 'sky-icon', 'aria-hidden': 'true' }, svgNode(SKY_SVG[moment])), h('span', { class: 'sky-word' }, text));
}
