#!/usr/bin/env node
// test-cabinet-un-arabe.mjs — 11.19 (retour d'une orthophoniste, 30/12/2026) : l'espace d'un professionnel n'a qu'un seul arabe, celui de l'école.
// Une famille qui a choisi la darija et une famille qui a choisi l'arabe donnent exactement le même écran au professionnel, onglet par onglet.
// Avant : le résumé, le plan, les boutons d'accueil et deux messages suivaient la famille ; de la darija arrivait au milieu de l'arabe.
// Seuls les mots de l'enfant (data-arabe="enfant") gardent sa langue. Dossiers inventés. Node seul, sans dépendance, dans une petite page.
import assert from 'node:assert/strict';
import { Faux, bouton, jusque } from './fausse-page.mjs';

const mod = (p) => import(new URL(`../${p}`, import.meta.url));
document.body.className = 'parent'; Faux.prototype.scrollIntoView = () => {};
await mod('modules/storage.js'); const db = await mod('db.js'); const { dayKey } = await mod('modules/util.js'); const { setActiveLang } = await mod('modules/section-i18n.js');
const { setDarijaScript } = await mod('modules/languages.js'); const { loadArabicTexts, toArabic } = await mod('modules/texte-arabe.js'); const { syncArabicScreen } = await mod('modules/ecran-arabe.js');
const S = await mod('modules/followup-schema.js'); const { GOALS } = await mod('modules/goals.js'); const { FOCUS_FREQ } = await mod('modules/focus-goals.js'); const { decaler } = await mod('modules/fiche-detail.js'); const { cabinetScreen } = await mod('modules/cabinet.js'); const { ouvrirEspace } = await mod('modules/cabinet-espaces.js');
const AUJ = dayKey(); const G = GOALS.map((goal) => goal.id); const vue = new Faux('main'); document.body.append(vue);
const carte = (jour, ...rangs) => S.normalizeFollowup({ kind: 'kalimati-followup', v: 1, code: 'KALI-7Q4M', day: jour, ageBand: '4 à 6 ans', autonomy: 50, totals: { trials: 20, scored: 20, plus: 10, prompt: 5, minus: 5, activeDays: 5, lastDay: jour },
  days: [{ day: jour, trials: 4, plus: 2, prompt: 1, minus: 1 }], goals: rangs.map((i) => ({ id: G[i], status: 'progress', trials: 4, plus: 2, prompt: 1, minus: 1 })), brief: { focus: rangs.map((i) => ({ goalId: G[i], freq: FOCUS_FREQ[0], place: 'maison', since: jour })) } });
await db.putFollowup({ code: 'KALI-7Q4M', label: 'Lune', createdDay: decaler(AUJ, -60), updatedAt: Date.now(), snapshots: [carte(decaler(AUJ, -9), 0), carte(AUJ, 0, 1)] });

// Ce que l'écran montre, dans l'arabe de la page : le français qui reste est traduit en arabe de l'école par ecran-arabe.js (test-page-partagee.mjs).
const morceaux = (el, out = []) => {
  for (const n of el.childNodes || []) {
    if (n.nodeType === 3 || n.tagName === '#TEXT') { const t = String(n.textContent).trim(); if (t) out.push(/[\u0600-\u06FF]/.test(t) ? t : toArabic(t, 'ar')); } else if (n.getAttribute?.('data-arabe') !== 'enfant' && !n.hidden) morceaux(n, out);
  }
  return out;
};
async function visite(lang) {
  setDarijaScript('arabe'); setActiveLang(lang); syncArabicScreen(lang); await loadArabicTexts(); ouvrirEspace('psy'); const vus = {};
  const ecran = cabinetScreen({ parent: true, onClose() {} }); vue.replaceChildren(ecran); assert.ok(await jusque(() => ecran.querySelector('.cab-patient'))); const noter = (nom) => { vus[nom] = morceaux(ecran); };
  noter('accueil'); ecran.querySelector('.cab-patient').click(); await jusque(() => ecran.querySelector('.esp-bascule-btn'));
  for (const espace of ['psy', 'ortho']) {
    ecran.querySelectorAll('.esp-bascule-btn').find((b) => b.getAttribute('data-espace') === espace).click(); await jusque(() => ecran.querySelector('.cab-plan-body'), 300);
    const onglets = ecran.querySelectorAll('[role="tab"]').length || ecran.querySelectorAll('.cab-tab').length; assert.ok(onglets >= 4, `${onglets} onglets`);
    for (let i = 0; i < onglets; i += 1) { const tous = ecran.querySelectorAll('[role="tab"]'); (tous.length ? tous : ecran.querySelectorAll('.cab-tab'))[i].click(); await new Promise((r) => { setTimeout(r, 30); }); ecran.querySelector('.cab-plan-toggle')?.click(); await new Promise((r) => { setTimeout(r, 10); }); noter(`${espace} ${i + 1}`); }
  }
  return vus;
}
const [arabe, darija] = [await visite('ar'), await visite('dr')]; let textes = 0;
for (const [nom, liste] of Object.entries(arabe)) { textes += liste.length; const [a, b] = [new Set(liste), new Set(darija[nom])]; assert.deepEqual([...b].filter((t) => !a.has(t)), [], `${nom} : darija dans l’espace du professionnel`); }
assert.ok(textes > 300, `${textes} textes lus`);
console.log(`✅ ${Object.keys(arabe).length} écrans du professionnel, ${textes} textes : le même arabe, que la famille ait choisi la darija ou l’arabe.`);
process.exit(0);
