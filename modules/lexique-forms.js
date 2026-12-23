// lexique-forms.js — affiche les formes darija d'une carte (pluriel, passé) au parent seulement.
// v10.66 (Lot 16, L16-02) : bouton « Voir formes » sur la carte, jamais en mode enfant.
// Dépendances : ./util.js, ./section-i18n.js.
// API exportée : cardForms, openCardForms.
// État partagé : aucun.
// Journal erreurs : aucun (lecture seule, aucune donnée personnelle).
// Tests : tools/test-lexique.mjs, tools/e2e/lexique.spec.mjs.

import { h } from './util.js';
import { getActiveLang } from './section-i18n.js';

const TEXTS = {
  fr: { title: 'Formes du mot', plural: 'Pluriel', past: 'Passé', close: 'Fermer' },
  dr: { title: 'أشكال الكلمة', plural: 'الجمع', past: 'الماضي', close: 'سد' },
  ar: { title: 'أشكال الكلمة', plural: 'الجمع', past: 'الماضي', close: 'إغلاق' },
};

// Lot AL (A06-23) : la langue de l'enfant, pas celle de la page : en darija la page dit « ar-MA », et « سد » n'était jamais montré.
const labels = () => TEXTS[getActiveLang()] || TEXTS.fr;

const clean = (value) => (typeof value === 'string' ? value.trim() : '');

// Renvoie les formes réellement enregistrées, ou null si la carte n'en a aucune.
export function cardForms(card) {
  const forms = card?.lexicon?.forms;
  if (!forms || typeof forms !== 'object') return null;
  const result = {
    pluralLat: clean(forms.pluralLat),
    pastLat: clean(forms.pastLat),
    pluralAr: clean(forms.pluralAr),
    pastAr: clean(forms.pastAr),
  };
  return result.pluralLat || result.pastLat || result.pluralAr || result.pastAr ? result : null;
}

function line(label, latin, arabic) {
  if (!latin && !arabic) return null;
  const parts = [];
  if (latin) parts.push(h('span', {}, latin));
  if (arabic) parts.push(h('span', { dir: 'rtl', lang: 'ar' }, arabic));
  return h('p', { class: 'forms-line' }, h('strong', {}, `${label} : `), ...parts);
}

export function openCardForms(card) {
  const forms = cardForms(card);
  if (!forms) return false;
  const t = labels();
  const opener = document.activeElement;
  let closed = false;
  const onKey = (event) => {
    if (event.key === 'Escape') { event.preventDefault(); close(); }
  };
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    if (opener && typeof opener.focus === 'function') opener.focus();
  };
  const closeBtn = h('button', {
    type: 'button', class: 'btn primary forms-close', onclick: (event) => { event.stopPropagation(); close(); },
  }, `✕ ${t.close}`);
  const box = h('section', {
    class: 'forms-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': t.title,
    onclick: (event) => event.stopPropagation(),
  },
  h('h3', {}, t.title),
  h('p', { class: 'note' }, card?.fr || ''),
  line(t.plural, forms.pluralLat, forms.pluralAr),
  line(t.past, forms.pastLat, forms.pastAr),
  closeBtn);
  const overlay = h('div', { class: 'video-overlay forms-overlay', onclick: () => close() }, box);
  document.addEventListener('keydown', onKey);
  document.body.append(overlay);
  closeBtn.focus();
  return true;
}
