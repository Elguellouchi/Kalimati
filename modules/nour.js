// nour.js — construit le compagnon de l'écran enfant : photo de l'enfant ou image choisie par le parent, avec les bulles de voix.
// v10.62 : en-tête de documentation ajouté.
// Dépendances : ./visuals.js, ./aba.js.
// API exportée : COMPANION_KEY, nour, setBubbleLevel.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : aucun test dédié.

import { renderVisual, hasPhoto } from './visuals.js';
import { firstName } from './aba.js';

// Image du compagnon choisie par le parent : elle reste dans le téléphone (jamais dans le code publié).
export const COMPANION_KEY = 'compagnon';

const bubbles = `<g class="nour-bubbles">
  <circle cx="86" cy="50" r="5" fill="none" stroke="#7FC8E8" stroke-width="2"/>
  <circle cx="98" cy="38" r="7" fill="none" stroke="#7FC8E8" stroke-width="2"/>
  <circle cx="108" cy="22" r="9" fill="none" stroke="#7FC8E8" stroke-width="2"/>
</g>`;

// Bulles seules (écho vocal) : posées à côté de la photo de l'enfant.
const bubblesOnly = `<svg class="bubbles-overlay" viewBox="76 10 44 50" aria-hidden="true">${bubbles}</svg>`;

// Le compagnon de l'app = l'enfant lui-même (demande du parent, 12/11) : sa vraie photo si le parent l'a mise
// (carte « Moi », 📷 ou « Nos vraies photos »), sinon son portrait dessiné. La photo reste dans le téléphone.
// pose : seule « bubbles » change l'image (bulles de l'écho vocal) ; les autres noms sont acceptés et ne changent rien.
export function nour({ pose = 'stand', size = 120, says = '' } = {}) {
  const box = document.createElement('div');
  // v9.9 : petite apparition douce (< 350 ms) quand le compagnon parle.
  box.className = says ? 'nour-box nour-pop' : 'nour-box';
  // Le parent peut choisir l'image du compagnon (« Nos vraies photos ➜ Le compagnon ») ; sinon, la photo ou le portrait de l'enfant.
  const key = hasPhoto(COMPANION_KEY) ? COMPANION_KEY : 'person:child';
  const picture = renderVisual({ vkey: key, label: key === COMPANION_KEY ? 'Le compagnon' : firstName() }, { cls: 'buddy', button: false });
  picture.style.setProperty('--vs', `${size}px`);
  box.append(picture);
  if (pose === 'bubbles') picture.insertAdjacentHTML('beforeend', bubblesOnly);
  if (says) {
    const bubble = document.createElement('p');
    bubble.className = 'nour-says';
    bubble.textContent = says;
    box.append(bubble);
  }
  return box;
}

// Pour l'écho vocal : la taille des bulles suit le volume de la voix de l'enfant (0..1).
export function setBubbleLevel(box, level) {
  const group = box.querySelector('.nour-bubbles');
  if (!group) return;
  const value = Math.max(0.15, Math.min(1, level * 1.6));
  group.style.opacity = String(value);
  group.style.transform = `scale(${0.7 + value * 0.5})`;
}
