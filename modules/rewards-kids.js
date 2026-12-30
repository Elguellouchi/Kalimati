// rewards-kids.js — étoiles, autocollants, jardin et habits de Nour. Tout reste dans le téléphone (stockage local).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : util.js, deux-touchers.js, speech.js, media.js, section-i18n.js, textes-enfant-monde.js, child-profiles.js, wardrobe-data.js, study-mode.js, error-log.js.
// API exportée : addStar, rewardsForBackup, mergeRewards, growGardenOncePerDay, gardenIcon, starBar, openStickerPicker, openGarden, dressedNour, openWardrobe, FRIENDS, THEMES, rewardState.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME, LOG_TYPES.STORAGE_QUOTA.
// Tests : tools/test-lot-al-a20.mjs, tools/test-lot-al-a02.mjs, e2e généraux.
// v9.9 : récompenses pour l'enfant.
// - Une barre de 5 étoiles en haut des jeux ABA (une étoile par réussite).
// - Toutes les 5 étoiles : l'enfant choisit un autocollant animé (animaux, étoiles, dinosaures, trains).
// - Le Jardin de récompenses garde tous ses autocollants, avec Nour, Mchicha et Bouma.
// Tout reste dans le téléphone (stockage local). Aucune erreur n'enlève d'étoile.
import './storage.js';
import { sansDoubleToucher } from './deux-touchers.js';
import { h, btn } from './util.js';
import { speak, COUPE } from '../speech.js';
import { playClap } from '../media.js';
import { tx, themeText, getActiveLang } from './section-i18n.js';
import { enLangue } from './textes-enfant-monde.js';
import { perChildKey } from './child-profiles.js';
import { WARDROBE, ITEM_BY_ID, SLOTS, cleanWardrobe, coinsLeft, buyItem, toggleWear } from './wardrobe-data.js';
import { isStudyMode } from './study-mode.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const KEY = perChildKey('kalimati-rewards-v1'); // v10.36 : étoiles propres à chaque enfant
const GOAL = 5;
const EVENT = 'kalimati:stars';

export const FRIENDS = [
  { id: 'nour', name: 'Nour', src: './assets/amis/nour.svg' },
  { id: 'mchicha', name: 'Mchicha', src: './assets/amis/mchicha.svg' },
  { id: 'bouma', name: 'Bouma', src: './assets/amis/bouma.svg' },
];

// Autocollants libres (émojis du téléphone) : aucune marque, aucun personnage connu.
export const THEMES = [
  { id: 'animaux', label: 'Animaux', icon: '🐢', items: ['🐢', '🐰', '🦒', '🐘', '🐧', '🦋', '🐳', '🦔', '🐞', '🦉'] },
  { id: 'etoiles', label: 'Étoiles', icon: '⭐', items: ['⭐', '🌟', '🌙', '🌈', '☀️', '💫', '🪐', '☁️', '🌻', '❄️'] },
  { id: 'dinos', label: 'Dinosaures', icon: '🦕', items: ['🦕', '🦖', '🥚', '🌋', '🦴', '🌿', '🐊', '🦎', '🪨', '🌴'] },
  { id: 'trains', label: 'Trains', icon: '🚂', items: ['🚂', '🚃', '🚄', '🚅', '🚆', '🚇', '🚝', '🚞', '🚋', '🛤️'] },
];
const MOVES = ['float', 'sway', 'breathe'];

let memory = { stars: 0, stickers: [], total: 0, wardrobe: cleanWardrobe(null), garden: { stage: 0, lastGrowDay: null } };
// Lot AL (A20-28) : téléphone plein, l'écriture est refusée. Les étoiles gagnées restent alors en mémoire jusqu'à la prochaine écriture
// réussie. Avant, la relecture remettait l'ancien compte : l'étoile disparaissait sous les yeux de l'enfant.
let unsaved = false;
function load() {
  if (unsaved) return memory;
  try {
    const raw = globalThis.KalimatiStorage.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw);
      memory = {
        stars: Math.max(0, Math.min(GOAL, data.stars | 0)),
        stickers: Array.isArray(data.stickers) ? data.stickers : [],
        total: data.total | 0,
        wardrobe: cleanWardrobe(data.wardrobe),
        // Lot L (L3-e) : le jardin ne fait que grandir, une étape par jour terminé.
        garden: {
          stage: Math.max(0, Math.min(4, data.garden?.stage | 0)),
          lastGrowDay: typeof data.garden?.lastGrowDay === 'string' ? data.garden.lastGrowDay : null,
        },
      };
    }
  } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_stockage_indisponible_on_garde_la_memoir', { module: 'modules/rewards-kids.js', sev: 'warn' }); }
  return memory;
}
function save() {
  // Lot AL (A02-29) : setItem ne lève pas d'erreur, il rend false quand le téléphone refuse.
  const kept = globalThis.KalimatiStorage.setItem(KEY, JSON.stringify(memory));
  if (!kept && !unsaved) logDiagnostic(LOG_TYPES.STORAGE_QUOTA, 'rewards_save_failed', { module: 'modules/rewards-kids.js', sev: 'warn' });
  unsaved = !kept;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { ...memory } }));
  return kept;
}
load();

export const rewardState = () => ({ ...load() });

// Lot AL (A20-02) : étoiles, autocollants, habits et jardin suivent la sauvegarde. Rien à garder → null.
export function rewardsForBackup() {
  const state = load();
  const empty = !state.total && !state.stickers.length && !state.wardrobe.owned.length && !(state.garden?.stage);
  return empty ? null : JSON.parse(JSON.stringify(state));
}
// Ajoute les récompenses d'une sauvegarde. L'enfant ne perd jamais rien : le plus grand total, tous les autocollants, tous les habits,
// le jardin le plus grand. Rend false si le téléphone n'a pas pu les écrire.
export function mergeRewards(incoming) {
  if (!incoming || typeof incoming !== 'object') return true;
  const mine = load();
  const stickers = new Map();
  for (const sticker of [...mine.stickers, ...(Array.isArray(incoming.stickers) ? incoming.stickers : [])]) {
    if (!sticker || typeof sticker.emoji !== 'string') continue;
    const key = `${sticker.at || ''}|${sticker.emoji}`;
    if (!stickers.has(key)) stickers.set(key, { emoji: sticker.emoji.slice(0, 16), theme: String(sticker.theme || ''), move: MOVES.includes(sticker.move) ? sticker.move : 'float', at: Number(sticker.at) || 0 });
  }
  const theirs = cleanWardrobe(incoming.wardrobe);
  const [here, there] = [mine.garden || {}, incoming.garden || {}];
  memory = {
    stars: Math.max(mine.stars, Math.max(0, Math.min(GOAL, incoming.stars | 0))),
    stickers: [...stickers.values()].sort((a, b) => a.at - b.at),
    total: Math.max(mine.total, incoming.total | 0),
    wardrobe: cleanWardrobe({ owned: [...mine.wardrobe.owned, ...theirs.owned], worn: { ...theirs.worn, ...mine.wardrobe.worn } }),
    garden: {
      stage: Math.max(here.stage | 0, Math.min(4, there.stage | 0)),
      lastGrowDay: [here.lastGrowDay, there.lastGrowDay].filter((day) => typeof day === 'string').sort().pop() || null,
    },
  };
  return save();
}

// Lot L (L3-e) : une journée terminée fait pousser le jardin d'une étape.
// Le même jour ne fait rien de plus ; le jardin ne recule jamais et ne s'efface jamais.
const GARDEN_STAGES = ['🌱', '🌿', '🌷', '🌻'];
// Lot AL (A20-27) : la plante change dès la première journée terminée. Avant, 0 et 1 jour donnaient la même image. Aucun jardin déjà
// poussé ne recule : à nombre de jours égal, l'image est la même ou plus grande.
export const gardenIcon = (stage) => GARDEN_STAGES[Math.max(0, Math.min(GARDEN_STAGES.length - 1, stage | 0))];
export function growGardenOncePerDay(day) {
  load();
  const garden = memory.garden || { stage: 0, lastGrowDay: null };
  if (!day || garden.lastGrowDay === day) return garden.stage;
  memory = { ...memory, garden: { stage: Math.min(GARDEN_STAGES.length, (garden.stage || 0) + 1), lastGrowDay: day } };
  save();
  return memory.garden.stage;
}

// Une réussite = une étoile. Deux signaux pour la même réussite (choix + note de l'adulte) ne comptent qu'une fois.
let lastStarAt = 0;
let picking = false;
export function addStar() {
  // Lot 8 (L8-02) : en mode étude, étoiles, jardin et habits sont cachés ; aucune récompense ne s'ouvre.
  if (isStudyMode()) return false;
  const now = Date.now();
  if (now - lastStarAt < 1500 || picking) return false;
  lastStarAt = now;
  load();
  memory.stars = Math.min(GOAL, memory.stars + 1);
  memory.total += 1;
  save();
  if (memory.stars >= GOAL) setTimeout(openStickerPicker, 700);
  return true;
}

// Barre des 5 étoiles (en haut des jeux).
// Lot I (I5, maquettes E05 et E08) : cinq pastilles rondes et un mot doux, sans cadre lourd.
const STAR_NOTE = { fr: 'bien joué !', dr: 'مبروك!', ar: 'أحسنت!' };
// Lot AG : la langue est lue au moment d'afficher. Avant, elle venait de la barre d'étoiles d'un jeu : une étoile gagnée
// ailleurs (routine, atelier) ouvrait les autocollants en français.
export function starBar(lang = getActiveLang()) {
  const slots = Array.from({ length: GOAL }, () => h('span', { class: 'kid-star', 'aria-hidden': 'true' }, '★'));
  const count = h('span', { class: 'sr-only' });
  const note = h('span', { class: 'star-note' });
  const garden = h('button', { type: 'button', class: 'garden-btn', onclick: () => openGarden(), 'aria-label': enLangue(lang, 'monJardin', 'Mon jardin de récompenses') },
    h('span', { class: 'garden-ico' }, '🌷'), h('span', { class: 'garden-num' }, ''));
  const bar = h('div', { class: 'star-bar', role: 'status' }, h('div', { class: 'kid-stars' }, slots), note, count, garden);
  let shown = -1;
  const paint = () => {
    const { stars, stickers } = load();
    slots.forEach((s, i) => {
      s.classList.toggle('on', i < stars);
      if (i === stars - 1 && stars > shown && shown >= 0) { s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); }
    });
    shown = stars;
    note.textContent = stars > 0 ? (STAR_NOTE[lang] || enLangue(lang, 'bienJoue', STAR_NOTE.fr)) : '';
    count.textContent = tx('starsOfFive', lang, { n: stars, s: stars > 1 && !['dr', 'ar'].includes(lang) ? 's' : '' });
    garden.querySelector('.garden-num').textContent = String(stickers.length);
    garden.querySelector('.garden-ico').textContent = gardenIcon(load().garden?.stage);
  };
  paint();
  const onChange = () => { if (bar.isConnected) paint(); else window.removeEventListener(EVENT, onChange); };
  window.addEventListener(EVENT, onChange);
  return bar;
}

const friendImg = (f, cls = 'friend') => h('img', { class: cls, src: f.src, alt: f.name, draggable: 'false' });

function overlay(content, onClose) {
  const close = () => { layer.remove(); if (onClose) onClose(); };
  const layer = sansDoubleToucher(h('div', { class: 'kid-overlay', onclick: (e) => { if (e.target === layer) close(); } },
    h('div', { class: 'kid-modal', role: 'dialog', 'aria-modal': 'true' }, content(close)))); // Lot 1 (T2)
  document.body.append(layer);
  const first = layer.querySelector('button');
  if (first) first.focus({ preventScroll: true });
  return close;
}

// 5 étoiles : l'enfant choisit un thème, puis son autocollant.
export function openStickerPicker() {
  if (picking || document.querySelector('.kid-overlay')) return;
  picking = true;
  const lang = getActiveLang();
  const friend = FRIENDS[load().stickers.length % FRIENDS.length];
  try { playClap(); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_pas_de_son', { module: 'modules/rewards-kids.js', sev: 'warn' }); }
  // Lot AL (A20-29, A03-07) : fenêtre refermée ou autocollant déjà en route, la consigne n'est plus dite par-dessus le jeu.
  let asking = true;
  speak('Bravo !', { bravo: false }).then((fin) => (fin !== COUPE && asking ? speak(tx('pickSay', lang)) : null))
    .catch(() => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'sticker_ask_failed', { module: 'modules/rewards-kids.js', sev: 'warn' }));
  overlay((close) => {
    const body = h('div', { class: 'picker-body' });
    const themeLabel = (t) => themeText(lang, t.label);
    const themes = () => body.replaceChildren(
      h('div', { class: 'theme-grid' }, THEMES.map((t) => h('button', { type: 'button', class: 'theme-tile', onclick: () => items(t) },
        h('span', { class: 'theme-ico' }, t.icon), h('span', {}, themeLabel(t))))));
    const items = (theme) => {
      asking = false;
      speak(themeLabel(theme));
      body.replaceChildren(
        h('div', { class: 'sticker-grid' }, theme.items.map((emoji) => h('button', { type: 'button', class: 'sticker-pick', 'aria-label': emoji, onclick: () => choose(theme, emoji) }, emoji))),
        btn(enLangue(lang, 'autresThemes', '← Autres thèmes'), themes, 'ghost'));
    };
    const choose = (theme, emoji) => {
      load();
      memory.stickers.push({ emoji, theme: theme.id, move: MOVES[memory.stickers.length % MOVES.length], at: Date.now() });
      memory.stars = 0;
      save();
      speak(tx('stickerGoes', lang));
      body.replaceChildren(h('div', { class: 'sticker-new' }, h('span', { class: `sticker big move-${memory.stickers.at(-1).move}` }, emoji)),
        h('p', { class: 'picker-say' }, tx('stickerGoes', lang)),
        h('div', { class: 'row center' }, btn(`🌷 ${tx('gardenSee', lang)}`, () => { close(); openGarden(); }, 'primary'), btn(`🎮 ${tx('continue', lang)}`, close, 'ghost')));
    };
    themes();
    return [h('div', { class: 'picker-head' }, friendImg(friend, 'friend hop'), h('div', {}, h('h2', {}, tx('fiveStars', lang)), h('p', { class: 'note' }, tx('friendOffer', lang, { name: friend.name })))), body];
  }, () => { picking = false; asking = false; });
}

// Le jardin : tous les autocollants gagnés, avec les trois amis.
export function openGarden() {
  const lang = getActiveLang();
  const { stickers, total } = load();
  overlay((close) => [
    h('div', { class: 'garden-head' }, h('h2', {}, `🌷 ${tx('gardenTitle', lang)}`), btn(tx('close', lang), close, 'ghost')),
    h('div', { class: 'garden-friends' }, FRIENDS.map((f) => h('figure', {}, f.id === 'nour' ? dressedNour(load().wardrobe) : friendImg(f), h('figcaption', {}, f.name)))),
    h('div', { class: 'row center' }, btn(`👕 ${enLangue(lang, 'habiller', 'Habiller Nour')} (${coinsLeft(total, load().wardrobe)} ⭐)`, () => { close(); openWardrobe(); }, 'primary')),
    stickers.length
      ? h('div', { class: 'garden' }, stickers.map((s, i) => h('span', { class: `sticker move-${s.move || 'float'}`, style: { animationDelay: `${(i % 5) * 0.4}s` } }, s.emoji)))
      : h('p', { class: 'note center' }, tx('gardenEmpty', lang)),
    h('p', { class: 'note center' }, tx('gardenStats', lang, { total, s: total > 1 && !['dr', 'ar'].includes(lang) ? 's' : '' })),
  ]);
}

// v10.39 (pépite « Étoiles pour habiller le compagnon ») : Nour porte les habits choisis par l'enfant.
export function dressedNour(wardrobe, cls = 'friend') {
  const w = cleanWardrobe(wardrobe);
  return h('span', { class: 'nour-dressed' }, friendImg(FRIENDS[0], cls),
    SLOTS.filter((slot) => w.worn[slot]).map((slot) => h('span', { class: `wear wear-${slot}`, 'aria-hidden': 'true' }, ITEM_BY_ID.get(w.worn[slot]).emoji)));
}

// Lot AL (A20-26) : après un achat, un deuxième toucher au même endroit enlevait l'habit payé. Il ne compte plus pendant 0,8 s.
const AFTER_BUY_MS = 800;
let boughtAt = -Infinity;
function wardrobeItemButton(item, { lang, coins, wardrobe, total, redraw }) {
  const owned = wardrobe.owned.includes(item.id);
  const worn = wardrobe.worn[item.slot] === item.id;
  const short = !owned && coins < item.price;
  const nom = enLangue(lang, `habit-${item.id}`, item.name);
  const buyOrWear = () => {
    if (Date.now() - boughtAt < AFTER_BUY_MS && Date.now() >= boughtAt) return;
    if (owned) { memory.wardrobe = toggleWear(wardrobe, item.id); save(); speak(nom); redraw(); return; }
    const res = buyItem(wardrobe, item.id, total);
    if (!res.ok) { speak(enLangue(lang, 'encoreEtoiles', 'Encore quelques étoiles')); redraw(enLangue(lang, 'manque', 'Encore {n} ⭐ pour {nom}. Continue à jouer !', { n: item.price - coins, nom })); return; }
    boughtAt = Date.now();
    memory.wardrobe = res.wardrobe; save();
    try { playClap(); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_pas_de_son', { module: 'modules/rewards-kids.js', sev: 'warn' }); }
    speak(nom); speak('Bravo !'); redraw(enLangue(lang, 'achete', '🎉 {nom} pour Nour !', { nom }));
  };
  const said = owned ? (worn ? enLangue(lang, 'habitPorte', '{nom}, porté', { nom }) : nom) : enLangue(lang, 'habitPrix', '{nom}, {n} étoiles', { nom, n: item.price });
  return h('button', { type: 'button', class: `wardrobe-item${owned ? ' owned' : ''}${worn ? ' worn' : ''}${short ? ' short' : ''}`,
    'aria-pressed': owned ? String(worn) : null, 'aria-label': said, onclick: buyOrWear },
  h('span', { class: 'wardrobe-emoji', 'aria-hidden': 'true' }, item.emoji),
  h('span', { class: 'wardrobe-price' }, owned ? (worn ? enLangue(lang, 'mis', '✔ mis') : enLangue(lang, 'mettre', 'mettre')) : `${item.price} ⭐`));
}

export function openWardrobe() {
  const lang = getActiveLang();
  overlay((close) => {
    const body = h('div', { class: 'wardrobe' });
    const draw = (said = '') => {
      const { total, wardrobe } = load();
      const coins = coinsLeft(total, wardrobe);
      body.replaceChildren(
        h('div', { class: 'wardrobe-stage' }, dressedNour(wardrobe, 'friend big')),
        h('p', { class: 'wardrobe-coins', 'aria-live': 'polite' }, said || enLangue(lang, 'aDepenser', 'Tu as {n} ⭐ à dépenser.', { n: coins })),
        h('div', { class: 'wardrobe-grid' }, WARDROBE.map((item) => wardrobeItemButton(item, { lang, coins, wardrobe, total, redraw: draw }))));
    };
    draw();
    return [h('div', { class: 'garden-head' }, h('h2', {}, `👕 ${enLangue(lang, 'habiller', 'Habiller Nour')}`), btn(tx('close', lang), close, 'ghost')),
      h('p', { class: 'note' }, enLangue(lang, 'sansPerte', 'Chaque étoile gagnée compte. Acheter un habit ne retire ni étoile du jeu ni autocollant.')), body];
  });
}
