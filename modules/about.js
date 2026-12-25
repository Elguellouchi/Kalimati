// about.js — Choix du style d'images et « À propos » avec les crédits des ressources libres.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : util.js, reading-filter.js, theme-history.js, visuals.js, arasaac.js, ui-icons.js, db.js, speech.js, ce-qui-part.js, enregistrer.js…
// API exportée : speechCloudBox, onlineImagesBox, visualStyleBox, applyUppercase, currentTheme, applyTheme, textDisplayBox, aboutBox, UPPERCASE_SETTING_KEY, THEMES.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME, par enregistrer.js.
// Tests : tools/test-lot-al-a20.mjs, tools/test-theme.mjs, e2e généraux.
// v9.1 : choix du style des images (espace adulte) et « À propos » avec les crédits des ressources libres.
import './storage.js';
import { h, btn, svgNode } from './util.js';
import { READING_FILTERS, applyReadingFilter, currentReadingFilter, readingFilterVisible } from './reading-filter.js';
import { dismissDouxNotice, recordDisplayChange, shouldShowDouxNotice } from './theme-history.js';
import { VISUAL_STYLES, getVisualStyle, setVisualStyle } from './visuals.js';
import { ARASAAC_CREDIT } from './arasaac.js';
import { uiIcon } from './ui-icons.js';
import * as db from '../db.js';
import { SPEECH_SETTING_KEY, isCloudSpeechAllowed, setCloudSpeechAllowed, browserCanRecognizeSpeech } from '../speech.js';
import { isOnlineLookupAllowed, setOnlineLookupAllowed } from './online-bank.js';
import { isTeamMode } from './network-policy.js';
import { isStoreApp } from './store-app.js';
import { ceQuiPart } from './ce-qui-part.js';
import { NON_ENREGISTRE, enregistrer } from './enregistrer.js';

const MODULE = 'modules/about.js';
// Lot AL (A21-31) : le mode étude éteint les fonctions en ligne. Une boîte déjà ouverte se remet à jour tout de suite.
function suivreModeEtude(node, repaint) {
  const onStudy = () => { if (node.isConnected) repaint(); else window.removeEventListener('kalimati-study-mode', onStudy); };
  window.addEventListener('kalimati-study-mode', onStudy);
  return node;
}

// v9.8 : interrupteur parent pour la reconnaissance de la voix par Google. Éteint par défaut.
export function speechCloudBox() {
  const status = h('p', { class: 'note' });
  const box = h('input', { type: 'checkbox' });
  const show = () => {
    const team = isTeamMode();
    box.checked = team && isCloudSpeechAllowed();
    box.disabled = !team || !browserCanRecognizeSpeech();
    if (!team) {
      status.textContent = '🔒 Mode Socle Clinique strict : la reconnaissance vocale Google est bloquée. Activez le « Mode équipe » dans « Réseau » pour la proposer.';
      return;
    }
    status.textContent = isCloudSpeechAllowed()
      ? '🟢 Allumée. Les boutons « Parler (auto) » envoient la voix à Google le temps de la comprendre.'
      : '⚪ Éteinte. Aucun son ne part vers Google. L’adulte note lui-même les réponses.';
  };
  // La case dit toujours l'état réel. Un refus du téléphone se voit : le choix vaut alors jusqu'à la fermeture (A20-24).
  box.onchange = async () => {
    const wanted = box.checked;
    setCloudSpeechAllowed(wanted);
    show();
    await enregistrer(() => db.setSetting(SPEECH_SETTING_KEY, wanted), { note: status, code: 'cloud_speech', module: MODULE });
  };
  show();
  return suivreModeEtude(h('details', { class: 'card-box' },
    h('summary', {}, '🎙️ Reconnaissance automatique de la voix (Google)'),
    h('div', { class: 'stack' },
      h('label', { class: 'check' }, box, ' Autoriser la reconnaissance par Google'),
      status,
      browserCanRecognizeSpeech() ? null : h('p', { class: 'note' }, 'Ce navigateur ne propose pas cette fonction.'),
      h('p', { class: 'note' }, 'Les enregistrements faits avec 🎙️ « Enregistrer » restent toujours dans le téléphone.'))), show);
}

// v10.11 : recherches d'images automatiques éteintes par défaut. Le parent choisit explicitement.
export function onlineImagesBox() {
  const status = h('p', { class: 'note' });
  const box = h('input', { type: 'checkbox' });
  const show = () => {
    const team = isTeamMode();
    box.checked = team && isOnlineLookupAllowed();
    box.disabled = !team;
    if (!team) {
      status.textContent = '🔒 Mode Socle Clinique strict : aucune recherche d’image ne peut partir. Activez le « Mode équipe » dans « Réseau » pour proposer cette option.';
      return;
    }
    status.textContent = isOnlineLookupAllowed()
      ? '🟢 Allumées. En arrière-plan, Kalimati peut envoyer le mot affiché (jamais la photo, la voix ni le prénom) à ARASAAC et à Wikipédia pour trouver une image, puis la garde dans le téléphone.'
      : '⚪ Éteintes. Aucune recherche automatique : Kalimati utilise les images déjà gardées, sinon un dessin. La recherche ARASAAC lancée à la main dans l’éditeur envoie le mot cherché.';
  };
  box.onchange = async () => {
    const kept = await enregistrer(() => setOnlineLookupAllowed(box.checked), { code: 'online_images', module: MODULE });
    show();
    if (!kept) status.textContent = NON_ENREGISTRE;
  };
  show();
  return suivreModeEtude(h('details', { class: 'card-box' },
    h('summary', {}, '🌐 Images en ligne (ARASAAC et Wikipédia)'),
    h('div', { class: 'stack' },
      h('label', { class: 'check' }, box, ' Autoriser les recherches automatiques d’images'),
      status,
      h('p', { class: 'note' }, 'Rien ne part si cette case est décochée. Les photos personnelles et les voix ne partent jamais.'))), show);
}

export function visualStyleBox() {
  const note = h('p', { class: 'note' }, 'Les vraies photos et les images ARASAAC choisies passent toujours en premier. Les visages des émotions et les portraits restent dessinés.');
  const choices = VISUAL_STYLES.map((style) => h('label', { class: 'check' },
    h('input', { type: 'radio', name: 'visual-style', value: style.id, checked: getVisualStyle() === style.id,
      onchange: () => enregistrer(() => setVisualStyle(style.id), { note, ok: 'Style changé ✔ Les images des cartes sont mises à jour.', code: 'visual_style', module: MODULE }) }),
    ` ${style.label}`));
  return h('details', { class: 'card-box' },
    h('summary', {}, '🖼️ Style visuel des cartes'),
    h('div', { class: 'stack' }, ...choices, note));
}

// v10.13 (Pépite 22) : option AA « texte en majuscules », mémorisée sur le téléphone.
export const UPPERCASE_SETTING_KEY = 'uppercaseText';
export function applyUppercase(value) {
  document.body.classList.toggle('uppercase', value === true);
}
// v10.25 : thème d'affichage.
// v10.79 (Lot I) : « Doux » (Papier & Jardin) est le thème par défaut. « scolaire » (cahier, post-it,
// ardoise) reste disponible par un lien discret, « simple » sans décor, « contraste » noir et blanc
// (sensibilité visuelle, troubles de la vision d'origine cérébrale).
// Le choix reste dans ce téléphone (localStorage) et s'applique avant l'affichage (theme-boot.js).
export const THEMES = [
  { id: 'doux', label: 'Doux (couleurs calmes)' },
  { id: 'scolaire', label: "Couleurs vives (pour l'enfant qui cherche les couleurs)" },
  { id: 'simple', label: '⬜ Simple, sans décor' },
  { id: 'contraste', label: '⬛ Noir et blanc, fort contraste' },
];
// Les trois tuiles de l'écran Apparence (P18). Le thème « scolaire » sort de ces tuiles : lien discret.
export const THEME_TILES = [
  { id: 'doux', name: 'Papier', sub: 'Couleurs calmes', swatch: 'papier' },
  { id: 'simple', name: 'Simple', sub: 'Fond blanc, sans décor', swatch: 'simple' },
  { id: 'contraste', name: 'Contraste', sub: 'Noir et blanc', swatch: 'contraste' },
];
// Réglages d'affichage appliqués avant le premier pixel par theme-boot.js. Rendent false si le téléphone ne les a pas gardés (A20-24, A20-28).
export const LARGE_TEXT_KEY = 'kalimati-large-text';
export const MOTION_SETTING_KEY = 'kalimati-motion-reduced';
export function applyLargeText(value) {
  document.documentElement.classList.toggle('large-text', value === true);
  return globalThis.KalimatiStorage.setItem(LARGE_TEXT_KEY, value === true ? '1' : '0');
}
export function applyMotionReduced(value) {
  document.documentElement.classList.toggle('motion-reduced', value === true);
  return globalThis.KalimatiStorage.setItem(MOTION_SETTING_KEY, value === true ? '1' : '0');
}
const THEME_KEY = 'kalimati-theme';
const THEME_MIGRATION_KEY = 'kalimati-theme-migrated';
export function currentTheme() {
  const t = document.documentElement.getAttribute('data-theme');
  return THEMES.some((x) => x.id === t) ? t : 'doux';
}
export function applyTheme(id) {
  const previous = currentTheme();
  const theme = THEMES.some((x) => x.id === id) ? id : 'doux';
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'contraste' ? '#000000' : theme === 'doux' ? '#F4F1EA' : '#1F6F5C');
  globalThis.KalimatiStorage.setItem(THEME_KEY, theme);
  // Un choix fait par le parent vaut pour de bon : la migration « i1 » ne doit plus le défaire.
  globalThis.KalimatiStorage.setItem(THEME_MIGRATION_KEY, 'i1');
  if (previous !== theme) recordDisplayChange('theme', theme);
  return theme;
}

export function textDisplayBox() {
  const themeNote = h('p', { class: 'note' }, 'Le thème change seulement l’habillage. Les cartes, leurs images, leurs voix et leur place ne bougent pas.');
  // Le texte « ✔ » seulement si le téléphone a gardé le choix.
  const themeKept = (id, text) => { themeNote.textContent = globalThis.KalimatiStorage.getItem(THEME_KEY) === id ? text : NON_ENREGISTRE; };
  function paintThemeChoices() {
    const selected = currentTheme();
    themeChoices.forEach((choice) => { choice.querySelector('input').checked = choice.querySelector('input').value === selected; });
    ancientLink.classList.toggle('on', selected === 'scolaire');
    paintFilter();
  }
  // P18 : trois tuiles cliquables, chacune gardant son bouton radio « ui-theme ».
  const themeChoices = THEME_TILES.map((theme) => h('label', { class: `theme-tile tile-${theme.swatch}` },
    h('input', { type: 'radio', name: 'ui-theme', value: theme.id, checked: currentTheme() === theme.id,
      onchange: () => { applyTheme(theme.id); paintThemeChoices(); themeKept(theme.id, 'Thème changé ✔'); } }),
    h('span', { class: 'theme-swatch', 'aria-hidden': 'true' }),
    h('span', { class: 'theme-name' }, theme.name),
    h('span', { class: 'theme-sub' }, theme.sub)));
  const ancientLink = h('button', { type: 'button', class: 'theme-ancient', onclick: () => {
    applyTheme('scolaire'); paintThemeChoices(); themeKept('scolaire', 'Ancien thème « cahier d’école » activé ✔');
  } }, 'Ancien thème : cahier d’école');
  // « Texte plus grand » et « Mouvement réduit » : deux réglages propres à ce téléphone.
  const largeTextBox = h('input', { type: 'checkbox', class: 'switch-input',
    checked: document.documentElement.classList.contains('large-text'),
    onchange: (e) => { largeTextNote.textContent = !applyLargeText(e.target.checked) ? NON_ENREGISTRE : e.target.checked ? 'Textes plus grands ✔' : 'Textes à taille normale ✔'; } });
  const largeTextNote = h('span', { class: 'switch-note' }, 'Les mots des cartes et des boutons grossissent.');
  const motionBox = h('input', { type: 'checkbox', class: 'switch-input',
    checked: document.documentElement.classList.contains('motion-reduced'),
    onchange: (e) => { motionNote.textContent = !applyMotionReduced(e.target.checked) ? NON_ENREGISTRE : e.target.checked ? 'Mouvements supprimés ✔' : 'Mouvements doux rétablis ✔'; } });
  const motionNote = h('span', { class: 'switch-note' }, 'Aucun mouvement à l’écran.');
  const notice = h('div', { id: 'doux-notice', class: 'doux-notice', role: 'status' },
    h('p', {}, 'Nouveau : thème Doux, plus calme pour les yeux. Essayer ?'),
    h('div', { class: 'doux-notice-actions' },
      btn('Essayer', () => { applyTheme('doux'); paintThemeChoices(); dismissDouxNotice('tried'); notice.hidden = true; }, 'primary'),
      btn('Plus tard', () => { dismissDouxNotice('later'); notice.hidden = true; })));
  if (!shouldShowDouxNotice({ theme: currentTheme() })) notice.hidden = true;
  const FILTER_NOTE = 'Le voile reste au-dessus des images sans recevoir les touchers. Il ne change aucune carte et reste dans ce téléphone.';
  const filterNote = h('p', { class: 'note' }, FILTER_NOTE);
  // Lot AL (A19-41) : le voile n'existe que dans le thème « Papier » (style.css). Ailleurs, le choix disait « changé ✔ » sans rien changer.
  function paintFilter() {
    const usable = readingFilterVisible();
    filterChoices.forEach((choice) => { choice.querySelector('input').disabled = !usable; });
    filterNote.textContent = usable ? FILTER_NOTE : 'Le filtre de lecture marche seulement avec le thème « Papier ».';
  }
  const filterChoices = READING_FILTERS.map((filter) => h('label', { class: 'check' },
    h('input', { type: 'radio', name: 'reading-filter', id: `reading-filter-choice-${filter.id}`, value: filter.id,
      checked: currentReadingFilter() === filter.id,
      onchange: () => {
        const result = applyReadingFilter(filter.id);
        if (result.changed) recordDisplayChange('filter', filter.id);
        filterNote.textContent = currentReadingFilter() !== filter.id ? NON_ENREGISTRE
          : result.changed ? 'Filtre de lecture changé ✔' : 'Filtre de lecture déjà actif.';
      } }),
    ` ${filter.label}`));
  paintFilter();
  const note = h('p', { class: 'note' }, 'Certains enfants reconnaissent mieux les mots en capitales. Seuls les mots des cartes et des boutons changent ; les réglages adultes restent en minuscules.');
  // La case montre ce qui est à l'écran : le réglage est déjà appliqué au démarrage (app.js).
  const box = h('input', { type: 'checkbox', checked: document.body.classList.contains('uppercase'), onchange: () => {
    const wanted = box.checked;
    applyUppercase(wanted);
    return enregistrer(() => db.setSetting(UPPERCASE_SETTING_KEY, wanted), {
      note, ok: wanted ? 'Mots affichés en MAJUSCULES ✔' : 'Mots affichés en minuscules ✔', code: 'uppercase', module: MODULE,
      annuler: () => { applyUppercase(!wanted); box.checked = !wanted; },
    });
  } });
  return h('details', { class: 'card-box appearance' },
    h('summary', {}, '🎨 Thème et texte'),
    h('div', { class: 'stack' },
      h('strong', {}, 'Apparence'),
      h('div', { class: 'theme-tiles', role: 'radiogroup', 'aria-label': 'Thème d’affichage' }, ...themeChoices),
      themeNote,
      ancientLink,
      notice,
      h('strong', {}, 'Confort'),
      h('label', { class: 'switch-row' },
        largeTextBox,
        h('span', { class: 'switch-text' }, h('span', { class: 'switch-label' }, 'Texte plus grand'), largeTextNote)),
      h('label', { class: 'switch-row' },
        motionBox,
        h('span', { class: 'switch-text' }, h('span', { class: 'switch-label' }, 'Mouvement réduit'), motionNote)),
      h('strong', {}, 'Filtre de lecture'),
      ...filterChoices,
      filterNote,
      h('strong', {}, 'Texte'),
      h('label', { class: 'check' }, box, ' TEXTE EN MAJUSCULES (AA)'),
      note,
      h('p', { class: 'theme-credits' }, 'Polices, images et icônes sous licence libre : les crédits complets sont dans « À propos et crédits » plus bas.')));
}

const CREDITS = [
  ['Police Atkinson Hyperlegible Next', 'Braille Institute, projet Atkinson Hyperlegible Next', 'SIL Open Font License 1.1', 'https://github.com/googlefonts/atkinson-hyperlegible-next'],
  ['Pictogrammes Mulberry Symbols', 'Steve Lee', 'CC BY-SA 4.0', 'https://mulberrysymbols.org'],
  ['Émojis OpenMoji', 'HfG Schwäbisch Gmünd et contributeurs', 'CC BY-SA 4.0', 'https://openmoji.org'],
  ['Dessins de Kalimati', 'Kalimati, d’après Mulberry Symbols et OpenMoji', 'CC BY-SA 4.0', ''], // Lot AN
  ['Icônes Lucide', 'Lucide Icons et contributeurs', 'ISC', 'https://lucide.dev'],
  ['Lexique darija (DODa)', 'Aissam Outchakoucht et Hamza Es-Samaali', 'CC BY-NC 4.0 (usage non commercial)', 'https://github.com/darija-open-dataset/dataset'],
  ['Pictogrammes ARASAAC (en ligne, au choix)', 'Sergio Palao, Gouvernement d’Aragon', 'CC BY-NC-SA 4.0', 'https://arasaac.org'],
  ['Voix livrées des cartes', 'voix de synthèse Éloïse (français) et Achird (darija), fabriquées une fois sur le PC et rangées dans l’app', '', ''],
];

export function aboutBox() {
  const part = ceQuiPart({ store: isStoreApp() });
  return h('details', { class: 'card-box about' },
    h('summary', {}, h('span', { class: 'ui-icon-wrap' }, svgNode(uiIcon('info'))), ' À propos et crédits'),
    h('div', { class: 'stack' },
      h('p', {}, 'Kalimati est gratuite et sans publicité. Sans votre accord, les photos, les voix enregistrées et les essais restent dans ce téléphone.'),
      // 11.07 (réponse 72) : la même phrase que docs/stores/confidentialite.md et la page Découvrir.
      h('p', { class: 'note' }, 'Sur iPhone, vos données, photos et voix comprises, suivent la sauvegarde iCloud du téléphone, si elle est allumée.'),
      h('p', { class: 'note' }, part.intro),
      part.suite ? h('p', { class: 'note' }, part.suite) : null,
      part.liste.length ? h('ul', { class: 'credits' }, part.liste.map((ligne) => h('li', {}, ligne))) : null,
      h('p', { class: 'note' }, 'Les images et la police sont rangées dans l’application : elles marchent sans internet.'),
      h('ul', { class: 'credits' }, CREDITS.map(([what, who, licence, url]) => h('li', {},
        h('strong', {}, what), ' : ', who, '. ', licence ? ['Licence :', ' ', licence, '.'] : null, url ? [' ', h('a', { href: url, target: '_blank', rel: 'noopener' }, 'Site')] : null))),
      h('p', { class: 'note' }, 'Modifications : pictogrammes et émojis seulement choisis et affichés dans les cartes, sauf le « robinet fermé » de Mulberry, modifié (gouttes d’eau retirées), et les dessins de Kalimati : beaucoup assemblent ou recolorent des images de Mulberry et d’OpenMoji (« chaton », « marché », « stade »…). Les images sous CC BY-SA restent partageables aux mêmes conditions.'),
      h('p', { class: 'note' }, 'Le lexique darija vient d’un jeu de données ouvert. Faites-le relire par une personne qui parle darija.'),
      h('p', { class: 'note' }, ARASAAC_CREDIT)));
}
