// widgets-jeux.js — Jetons, jeux de tri, compteur, vidéo modèle et onglets d'un jeu.
// Lot AL : sorti de widgets.js (plafond de 800 lignes), qui continue de les exporter : aucun appelant ne change.
// Dépendances : db.js, util.js, speech.js, media.js, drag.js, visuals.js, section-i18n.js, error-log.js.
// API exportée : tokenBoard, sorter, counter, videoModel, modeTabs.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-*.mjs et e2e généraux.
import * as db from '../db.js';
import { h, btn, shuffle, uid } from './util.js';
import { speak, stopSpeaking, sayWordIn } from '../speech.js';
import { prepareVideo } from '../media.js';
import { draggable, hitTest } from './drag.js';
import { renderVisual } from './visuals.js';
import { tx, getActiveLang } from './section-i18n.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

export function tokenBoard({ count = 5, onFull } = {}) {
  let filled = 0;
  const stars = h('div', { class: 'tokens' });
  const select = h('select', { 'aria-label': 'Nombre de jetons' },
    [3, 4, 5, 6, 7, 8, 9, 10].map((n) => h('option', { value: n, selected: n === count }, `${n} ⭐`)));
  const draw = () => {
    const total = Number(select.value);
    stars.replaceChildren(...Array.from({ length: total }, (_, i) => h('span', { class: `token${i < filled ? ' on' : ''}` }, '⭐')));
  };
  select.onchange = () => { filled = 0; draw(); };
  const give = () => {
    const total = Number(select.value);
    if (filled >= total) return;
    filled += 1; draw();
    if (filled === total) { speak(tx('won', getActiveLang())); if (onFull) onFull(); }
  };
  draw();
  return {
    element: h('div', { class: 'token-board' }, stars, h('div', { class: 'row center' }, btn(tx('giveStar', getActiveLang()), give, 'primary'), btn('↺', () => { filled = 0; draw(); }, 'ghost'), select)),
    reset: () => { filled = 0; draw(); },
  };
}

export function sorter({ bins, items, onPlace, onDone }) {
  let selected = null;
  let remaining = items.length;
  const binEls = bins.map((bin) => h('div', { class: 'bin', dataset: { id: bin.id } },
    renderVisual({ emoji: bin.emoji, vkey: `bin:${bin.id}`, label: bin.fr }), h('span', { class: 'label' }, bin.fr), h('div', { class: 'bin-content' })));
  const pile = h('div', { class: 'pile' });

  const place = (itemEl, item, binEl) => {
    const correct = binEl.dataset.id === item.bin;
    if (onPlace) onPlace(correct, item, binEl.dataset.id);
    if (!correct) { itemEl.classList.add('wiggle-soft'); setTimeout(() => itemEl.classList.remove('wiggle-soft'), 400); return false; }
    itemEl.style.transform = '';
    itemEl.classList.remove('selected');
    itemEl.onclick = null;
    binEl.querySelector('.bin-content').append(itemEl);
    sayWordIn(item.fr, getActiveLang()); // Lot AD : darija si le mot est au lexique, jamais avec la mauvaise voix
    remaining -= 1;
    if (remaining === 0 && onDone) onDone();
    return true;
  };

  shuffle(items).forEach((item) => {
    const el = h('button', { type: 'button', class: 'sort-item' }, (item.render ? item.render() : renderVisual({ emoji: item.emoji, fr: item.fr }, { button: false })));
    el.onclick = () => { pile.querySelectorAll('.selected').forEach((s) => s.classList.remove('selected')); selected = { el, item }; el.classList.add('selected'); };
    draggable(el, { onDrop: ({ x, y }) => { const target = hitTest(x, y, binEls); return target ? place(el, item, target) : false; } });
    pile.append(el);
  });
  binEls.forEach((binEl) => { binEl.onclick = () => { if (selected && selected.el.parentElement === pile) { place(selected.el, selected.item, binEl); selected = null; } }; });
  return h('div', { class: 'sorter' }, h('div', { class: 'bins', style: { '--cols': Math.min(bins.length, 5) } }, binEls), pile);
}

export function counter(label, { start = 0, onChange } = {}) {
  let value = start;
  const out = h('span', { class: 'counter-value' }, String(value));
  return h('div', { class: 'counter' }, h('span', {}, label), out,
    btn('＋', () => { value += 1; out.textContent = String(value); if (onChange) onChange(value); }, 'primary'));
}

export function videoModel(key, emoji, { canEdit = false } = {}) {
  const stage = h('div', { class: 'video-model' }, h('span', { class: 'emoji' }, emoji));
  let current = null;
  let rate = 1;
  const show = async () => {
    const [rec] = (await db.getRecordingsOf(`model:${key}`)).sort((a, b) => b.ts - a.ts);
    current = rec || null;
    if (!current) { stage.replaceChildren(h('span', { class: 'emoji' }, emoji)); return; }
    const url = URL.createObjectURL(current.blob);
    const video = h('video', { src: url, playsinline: true, muted: true, loop: true });
    video.playbackRate = rate;
    stage.replaceChildren(video);
  };
  const play = () => { const v = stage.querySelector('video'); if (v) { v.playbackRate = rate; v.currentTime = 0; v.play().catch(() => {}); } };
  const slow = btn('🐢 Ralenti 0,5x', () => { rate = rate === 1 ? 0.5 : 1; slow.classList.toggle('active', rate !== 1); play(); }, 'ghost');
  const controls = h('div', { class: 'row center' }, btn('▶ Voir le modèle', play, 'ghost'), slow);
  if (canEdit) {
    const input = h('input', { type: 'file', accept: 'video/*', capture: 'user', hidden: true });
    input.onchange = async () => {
      const file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      try {
        const blob = await prepareVideo(file);
        (await db.getRecordingsOf(`model:${key}`)).forEach((r) => db.deleteRecording(r.id));
        await db.putRecording({ id: uid('rec'), key: `model:${key}`, ts: Date.now(), kind: 'model', blob });
        show();
      } catch (error) { window.alert(error.message); }
    };
    controls.append(h('label', { class: 'btn ghost' }, '📹 Filmer le modèle', input));
  }
  show();
  return h('div', { class: 'video-model-box' }, stage, controls);
}

// Lot AL (A21-06) : chaque onglet a son propre nettoyage. Passer `ctx` en troisième : les onglets reçoivent un
// contexte dont onCleanup est appelé au changement d'onglet et à la fermeture du jeu (micro, caméra, minuteries, sons).
export function modeTabs(modes, start = 0, ctx = null) {
  const body = h('div');
  const tabs = h('div', { class: 'seg' });
  let nettoyages = [];
  const nettoyer = () => {
    const liste = nettoyages;
    nettoyages = [];
    liste.forEach((fn) => { try { fn(); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_deja_ferme', { module: 'modules/widgets-jeux.js', sev: 'warn' }); } });
  };
  let affiche = -1;
  const show = (i) => {
    if (affiche >= 0) { nettoyer(); stopSpeaking(); }
    affiche = i;
    tabs.replaceChildren(...modes.map(([label], j) => h('button', { type: 'button', class: j === i ? 'active' : '', onclick: () => show(j) }, label)));
    body.replaceChildren(modes[i][1](ctx ? { ...ctx, onCleanup: (fn) => nettoyages.push(fn) } : undefined));
  };
  ctx?.onCleanup?.(nettoyer);
  show(start);
  return h('div', { class: 'stack' }, tabs, body);
}
