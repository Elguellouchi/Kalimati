// drag.js — Glisser-déposer au doigt (pointer events), utilisé par le PECS, le tri, le puzzle et les syllabes.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : error-log.js.
// API exportée : hitTest, draggable.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (capture du doigt refusée).
// Tests : tools/test-lot-al-a11.mjs et les e2e généraux.
// Glisser-déposer au doigt (pointer events), utilisé par le PECS, le tri, le puzzle et les syllabes.
import { LOG_TYPES, logDiagnostic } from './error-log.js';

// Lot AL (A11-12) : un doigt qui tremble de quelques pixels touche, il ne glisse pas.
const SEUIL_PX = 8;

export function hitTest(x, y, elements) {
  return elements.find((el) => {
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }) || null;
}

// Rend un élément déplaçable. onDrop({ x, y, moved }) renvoie true pour garder la position, sinon retour doux.
// `moved` : false pour un simple toucher. Rend une fonction qui retire les écouteurs.
export function draggable(el, { onStart, onMove, onDrop } = {}) {
  let start = null;
  el.style.touchAction = 'none';

  const down = (event) => {
    if (start || event.button > 0) return; // Lot AL (A11-35) : le bouton droit de la souris ne déplace rien
    start = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    try { el.setPointerCapture(event.pointerId); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_capture_doigt_refusee', { module: 'modules/drag.js', sev: 'warn' }); }
    el.classList.add('dragging');
    el.style.transition = 'none';
    if (onStart) onStart(event);
  };
  const move = (event) => {
    if (!start || event.pointerId !== start.id) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < SEUIL_PX) return;
    start.moved = true;
    el.style.transform = `translate(${dx}px, ${dy}px)`;
    if (onMove) onMove({ x: event.clientX, y: event.clientY, dx, dy });
  };
  const up = (event) => {
    if (!start || event.pointerId !== start.id) return;
    const { moved } = start;
    start = null;
    el.classList.remove('dragging');
    const keep = onDrop ? onDrop({ x: event.clientX, y: event.clientY, moved }) : false;
    el.style.transition = 'transform .35s ease';
    if (!keep) el.style.transform = '';
  };
  // Lot AL (A11-11) : une notification ou un geste du système coupe le glissement. Ce n'est pas une réponse :
  // l'image revient à sa place, rien n'est noté.
  const cancel = (event) => {
    if (!start || event.pointerId !== start.id) return;
    start = null;
    el.classList.remove('dragging');
    el.style.transition = 'transform .35s ease';
    el.style.transform = '';
  };

  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', cancel);
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', cancel);
  };
}
