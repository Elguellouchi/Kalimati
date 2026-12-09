// cabinet-charts.js — petits dessins du tableau de bord du cabinet (Lot K, extraction de cabinet.js).
// Courbe d'autonomie, anneau de pourcentage et case chiffrée. 100 % local, aucune donnée envoyée.
// Dépendances : util.js, followup-schema.js.
// API exportée : sparkline, ring, kpi.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-cabinet.mjs, tools/test-lot4-qualite.mjs (taille des fichiers).
import { h, svgNode } from './util.js';
import { sparklinePaths } from './followup-schema.js';

export function sparkline(values, { width = 150, height = 42 } = {}) {
  const paths = sparklinePaths(values, width, height);
  if (!paths.dots.length) return h('div', { class: 'cab-spark empty' }, h('span', {}, '—'));
  const lines = paths.segments.map((segment) => `<path d="${segment}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  const dot = paths.last ? `<circle cx="${paths.last.x.toFixed(1)}" cy="${paths.last.y.toFixed(1)}" r="3.6" fill="currentColor"/>` : '';
  return h('div', { class: 'cab-spark' }, h('div', {}, svgNode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Courbe d’autonomie">${lines}${dot}</svg>`)));
}

export function ring(value) {
  const pct = value === null || value === undefined ? 0 : Math.max(0, Math.min(100, value));
  return h('div', {
    class: 'cab-ring',
    style: { background: `conic-gradient(var(--brand) ${pct * 3.6}deg, var(--soft) 0deg)` },
    role: 'img',
    'aria-label': value === null || value === undefined ? 'Autonomie inconnue' : `Autonomie ${value} pour cent`,
  }, h('div', { class: 'cab-ring-in' }, h('strong', {}, value === null || value === undefined ? '—' : `${value}%`), h('small', {}, 'autonomie')));
}

export function kpi(emoji, value, label) {
  return h('div', { class: 'cab-kpi' }, h('span', { class: 'cab-kpi-emoji', 'aria-hidden': 'true' }, emoji), h('strong', {}, String(value)), h('small', {}, label));
}
