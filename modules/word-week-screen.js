// Fichier : modules/word-week-screen.js
// Rôle : « Mot de la semaine » (L7-01 à L7-09) et page « Vos questions ».
//   Lot design J : la fiche du mot devient une fiche visuelle (E15). Tout vient du contenu livré
//   (contenu/mot-semaine.json), de la carte réelle et du journal local : aucune durée, aucun
//   chiffre et aucune statistique inventée.
// Dépendances : db.js, net-fetch.js, speech.js, util.js, ui-icons.js, error-log.js,
//   word-of-week.js (contenu, compteur, questions, vidéo), utterance-log.js.
// API exportée : createWordWeekScreen(app, { getHomeScreen }).
// État partagé : state.cards, state.lang, state.parent (lecture seule) ; app.cardVisual, app.nav,
//   app.openSpace et app.label sont lus au moment de l'appel.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (Word-of-week : contenu, compteur, réglages, vidéo),
//   sans donnée personnelle.
// Tests : tools/test-word-of-week.mjs, tools/e2e/word-of-week.spec.mjs, tools/test-lot4-qualite.mjs.
// Code déplacé tel quel depuis modules/views.js (Lot design J, v10.79) : la logique ne change pas.

import * as db from '../db.js';
import { fetchWithTimeout } from './net-fetch.js';
import { sayCard, stopSpeaking, unlockAudio } from '../speech.js';
import { btn, h, svgNode } from './util.js';
import { isReducedMotion } from './widgets.js';
import { appIcon } from './ui-icons.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { flushUtteranceLogs } from './utterance-log.js';
import {
  CONTENT_URL, QUESTIONS, SHOW_UNREVIEWED_KEY, WEEK_VIDEO_KEY, WORD_OF_WEEK_KEY,
  countWeek, nextSheet, parseContent, pickSheet, videoProblemForWeek, visibleSheets, weekBounds, weekSummary,
} from './word-of-week.js';

// Dessin local du haut-parleur (même trait que les icônes Lucide déjà livrées) : le bouton
// « Écouter le mot » ne dépend d'aucun fichier d'image ni du réseau.
const SPEAKER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
const speakerIcon = () => svgNode(SPEAKER_SVG);

export function createWordWeekScreen(app, deps = {}) {
  const { getHomeScreen = () => null } = deps;
  const state = app.state;
  const cardVisual = (...args) => app.cardVisual(...args);
  const label = (...args) => app.label(...args);
  const openSpace = (...args) => app.openSpace(...args);
  const nav = app.nav;

  // Toute erreur attrapée va au journal local, sans donnée personnelle (AGENTS §4).
  const wowDiagnostic = (detail) => {
    try {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, detail, { module: 'word-week-screen', sev: 'warn' });
    } catch {
      // Le journal lui-même ne répond pas (stockage saturé) : on n'insiste pas, rien à afficher.
      wowDiagnosticFailures += 1;
    }
  };
  let wowDiagnosticFailures = 0;

  // Le contenu livré donne un identifiant ; une carte importée peut n'avoir que son mot.
  const wordCardFor = (sheet) => state.cards.find((c) => c.id === sheet.wordId || c.wordId === sheet.wordId || c.fr === sheet.titre) || null;

  // L7-04 : active « Je montre » et éclaire la case du mot sans clignoter.
  function showWordOfWeek(sheet) {
    const card = wordCardFor(sheet);
    state.modeling = true;
    state.model = [];
    state.wordLit = card ? card.id : null;
    state.place = null;
    if (card) state.cat = card.cat;
    openSpace('talk');
    if (!card) return;
    requestAnimationFrame(() => {
      const el = document.querySelector(`.card[data-card-id="${CSS.escape(card.id)}"]`);
      if (!el) return;
      const reduce = isReducedMotion(); // A20-22
      el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    });
  }

  // L7-02 : ce réglage vaut pour les fiches et pour la page « Vos questions ».
  const unreviewedToggle = (checked, onChange) => {
    const box = h('input', { type: 'checkbox', checked });
    box.onchange = () => onChange(box.checked);
    return h('label', { class: 'check wow-unreviewed' }, box, ' Afficher les contenus non relus');
  };

  async function fillWeekCounter(node, wordId) {
    try {
      await flushUtteranceLogs();
      const entries = await db.getAllUtteranceLogs();
      if (node.isConnected) node.textContent = weekSummary(countWeek(entries, wordId, weekBounds()));
    } catch {
      wowDiagnostic('word_of_week_counter_failed');
      if (node.isConnected) node.textContent = 'Compteur indisponible pour le moment.';
    }
  }

  function weekVideoBox() {
    const status = h('p', { class: 'note', role: 'status' });
    const file = h('input', { type: 'file', accept: 'video/*', capture: 'environment', 'aria-label': 'Filmer 5 minutes de jeu' });
    const play = btn('▶️ Lire la vidéo', null, 'ghost tiny');
    const del = btn('🗑️ Supprimer', null, 'ghost tiny');
    let armedUntil = 0;
    let playingUrl = null;
    const refresh = async () => {
      const saved = await db.getSetting(WEEK_VIDEO_KEY).catch(() => null);
      const has = Boolean(saved && saved.blob);
      play.hidden = !has;
      del.hidden = !has;
    };
    play.onclick = async () => {
      const saved = await db.getSetting(WEEK_VIDEO_KEY).catch(() => null);
      if (!saved?.blob) return;
      if (playingUrl) URL.revokeObjectURL(playingUrl);
      playingUrl = URL.createObjectURL(saved.blob);
      const video = h('video', { src: playingUrl, controls: true, autoplay: true, playsinline: true });
      const closeVideo = () => {
        overlay.remove();
        if (playingUrl) { URL.revokeObjectURL(playingUrl); playingUrl = null; }
      };
      const close = h('button', { type: 'button', class: 'btn primary video-close-btn', 'aria-label': 'Fermer la vidéo', onclick: closeVideo }, '✕ Fermer');
      const overlay = h('div', { class: 'video-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Vidéo de jeu', onclick: closeVideo }, video, close);
      video.onended = closeVideo;
      video.onerror = closeVideo;
      document.body.append(overlay);
      close.focus();
    };
    del.onclick = async () => {
      if (Date.now() > armedUntil) {
        armedUntil = Date.now() + 5000;
        del.textContent = 'Confirmer';
        setTimeout(() => { del.textContent = '🗑️ Supprimer'; }, 5000);
        return;
      }
      armedUntil = 0;
      del.textContent = '🗑️ Supprimer';
      try {
        await db.setSetting(WEEK_VIDEO_KEY, null);
        status.textContent = 'Vidéo supprimée.';
      } catch {
        wowDiagnostic('word_of_week_video_delete_failed');
        status.textContent = 'Vidéo non supprimée.';
      }
      await refresh();
    };
    const save = async () => {
      const video = file.files && file.files[0];
      const problem = videoProblemForWeek(video);
      if (problem) { status.textContent = problem; return; }
      status.textContent = 'Enregistrement…';
      try {
        await db.setSetting(WEEK_VIDEO_KEY, { blob: video, at: Date.now() });
        status.textContent = 'Vidéo gardée dans ce téléphone. Jamais envoyée, jamais dans la sauvegarde.';
        await refresh();
      } catch {
        wowDiagnostic('word_of_week_video_failed');
        status.textContent = 'La vidéo n’a pas pu être gardée (place du téléphone ?).';
      }
    };
    void refresh().catch(() => wowDiagnostic('word_of_week_video_read_failed'));
    return h('details', { class: 'wow-video' },
      h('summary', {}, '🎥 Filmer 5 minutes de jeu'),
      h('p', { class: 'note' }, 'La vidéo reste dans ce téléphone, pour la montrer à l’orthophoniste pendant la séance. Jamais envoyée, jamais dans la sauvegarde.'),
      file,
      h('div', { class: 'row wrap' }, btn('Enregistrer la vidéo', save, 'primary tiny'), play, del),
      status);
  }

  // E15 : la fiche visuelle du mot. Le visuel, le mot, la phrase modèle et le bouton d'écoute
  // viennent des données réelles ; la phrase modèle est la première du contenu livré.
  function wordFiche(sheet, card) {
    const phrase = sheet.phrasesModele[0];
    const listen = card
      ? h('button', {
        type: 'button', class: 'pro-btn pro-btn--primary wow-listen',
        // Même chemin que le toucher d'une carte : la voix du parent, puis le mp3 livré, puis le téléphone.
        onclick: () => { unlockAudio(); stopSpeaking(); sayCard(card, state.lang); },
      }, speakerIcon(), 'Écouter le mot')
      : null;
    return h('div', { class: 'wow-fiche' },
      h('span', { class: 'pro-chip pro-chip--info wow-chip' }, appIcon('sparkle', 14), 'cette semaine'),
      card ? h('div', { class: 'wow-visual wow-visual--hero' }, cardVisual(card)) : null,
      h('h4', { class: 'wow-word' }, sheet.titre),
      phrase ? h('p', { class: 'wow-phrase', dir: 'auto' }, `« ${phrase} »`) : null,
      listen,
      sheet.relecteur ? null : h('span', { class: 'wow-pending' }, 'En attente de relecture'));
  }

  // E15 : deux lignes d'information, vraies toutes les deux.
  //   1) le compteur de la semaine, lu dans le journal du téléphone ;
  //   2) le rappel que la fiche ne sort jamais du téléphone.
  const wordInfoLines = (counter, card) => h('div', { class: 'wow-info' },
    h('div', { class: 'wow-info-line' },
      h('span', { class: 'wow-info-icon', 'aria-hidden': 'true' }, appIcon('chart', 17)),
      h('span', { class: 'wow-info-text' },
        h('b', {}, 'Cette semaine, sur ce téléphone'),
        // Le compteur est créé par paint() : c'est ce nœud-là qui reçoit le vrai chiffre.
        counter)),
    h('div', { class: 'wow-info-line' },
      h('span', { class: 'wow-info-icon', 'aria-hidden': 'true' }, appIcon('shield', 17)),
      h('span', { class: 'wow-info-text' },
        h('b', {}, 'Cette fiche reste dans le téléphone'),
        h('small', {}, card
          ? `Mot de la grille : ${label(card, state.lang)} · aucune donnée envoyée`
          : 'Aucune donnée envoyée'))));

  function wordOfWeekBox() {
    const body = h('div', { class: 'wow-body stack' }, h('p', { class: 'note' }, 'Chargement du mot de la semaine…'));
    const root = h('section', { class: 'card-box wow-box', id: 'word-of-week' }, h('h3', {}, '⭐ Mot de la semaine'), body);
    let sheets = [];
    let showUnreviewed = false;
    let selected = null;

    const saveSetting = (key, value) => db.setSetting(key, value).catch(() => wowDiagnostic('word_of_week_setting_failed'));

    const paint = () => {
      const visible = visibleSheets(sheets, { showUnreviewed });
      if (!visible.length) {
        body.replaceChildren(
          h('p', { class: 'note' }, sheets.length
            ? 'Cette fiche d’exemple attend la relecture d’un orthophoniste. Elle reste cachée par défaut.'
            : 'Aucun mot de la semaine n’est disponible dans ce téléphone.'),
          unreviewedToggle(showUnreviewed, (checked) => { showUnreviewed = checked; void saveSetting(SHOW_UNREVIEWED_KEY, checked); paint(); }));
        return;
      }
      selected = pickSheet(visible, selected?.wordId);
      const sheet = selected;
      const card = wordCardFor(sheet);
      const counter = h('small', { class: 'wow-counter', role: 'status' }, 'Compteur de la semaine…');
      const choose = h('select', { id: 'wow-word-choice', 'aria-label': 'Choisir le mot de la semaine', onchange: () => { void selectSheet(choose.value); } },
        visible.map((item) => h('option', { value: item.wordId, selected: item.wordId === sheet.wordId }, item.titre)));
      body.replaceChildren(
        wordFiche(sheet, card),
        wordInfoLines(counter, card),
        h('ul', { class: 'wow-games' }, sheet.jeux.map((jeu) => h('li', {}, jeu))),
        h('details', { class: 'wow-phrases' }, h('summary', {}, 'Phrases à montrer'),
          h('ul', {}, sheet.phrasesModele.map((phrase) => h('li', {}, phrase)))),
        h('div', { class: 'row wrap' },
          btn('👀 Je montre ce mot', () => showWordOfWeek(sheet), 'primary'),
          btn('⏭️ Mot suivant', () => { void selectSheet(nextSheet(visible, sheet.wordId)?.wordId); }, 'ghost tiny')),
        h('div', { class: 'row wrap wow-choose' }, h('label', { class: 'note', for: 'wow-word-choice' }, 'Choisir :'), choose),
        unreviewedToggle(showUnreviewed, (checked) => { showUnreviewed = checked; void saveSetting(SHOW_UNREVIEWED_KEY, checked); paint(); }),
        h('div', { class: 'row wrap wow-links' },
          btn('❓ Vos questions', openQuestions, 'ghost tiny'),
          // Accès adulte discret : les réglages existent déjà dans Progrès (aucun nouvel écran).
          btn('Réglages et suivi', () => openSpace('progress'), 'ghost tiny wow-adult-link')),
        weekVideoBox());
      void fillWeekCounter(counter, sheet.wordId);
    };

    const selectSheet = async (wordId) => {
      const visible = visibleSheets(sheets, { showUnreviewed });
      selected = pickSheet(visible, wordId);
      if (!selected) return;
      await saveSetting(WORD_OF_WEEK_KEY, selected.wordId);
      paint();
    };

    (async () => {
      let raw = null;
      try {
        const response = await fetchWithTimeout(CONTENT_URL, { cache: 'no-cache' });
        if (response.ok) raw = await response.json();
      } catch {
        wowDiagnostic('word_of_week_content_failed');
      }
      sheets = parseContent(raw);
      showUnreviewed = (await db.getSetting(SHOW_UNREVIEWED_KEY).catch(() => false)) === true;
      selected = pickSheet(visibleSheets(sheets, { showUnreviewed }), await db.getSetting(WORD_OF_WEEK_KEY).catch(() => null));
      if (root.isConnected) paint();
    })();
    return root;
  }

  // LClin-15 : une source scientifique est cliquable quand un lien PubMed/DOI existe.
  const sourceLine = (item) => (item.sourceUrl
    ? h('p', { class: 'note wow-source' }, 'Source : ',
      h('a', { href: item.sourceUrl, target: '_blank', rel: 'noopener noreferrer' }, item.source),
      item.sourceKind ? ` (${item.sourceKind}).` : '')
    : h('p', { class: 'note wow-source' }, `Source : ${item.source}`));

  function questionsScreen() {
    const list = h('div', { class: 'stack' }, h('p', { class: 'note' }, 'Chargement…'));
    let showUnreviewed = false;
    const toggle = (checked) => unreviewedToggle(checked, (value) => {
      showUnreviewed = value;
      void db.setSetting(SHOW_UNREVIEWED_KEY, value).catch(() => wowDiagnostic('word_of_week_setting_failed'));
      paint();
    });
    const paint = () => {
      list.replaceChildren(...(showUnreviewed
        ? [
          ...QUESTIONS.map((item) => h('article', { class: 'card-box wow-q' },
            h('h3', {}, item.question),
            h('p', {}, item.answer),
            sourceLine(item),
            h('span', { class: 'wow-pending' }, 'En attente de relecture'))),
          toggle(true),
        ]
        : [
          h('p', { class: 'note' }, 'Ces réponses attendent la relecture d’un orthophoniste. Elles restent cachées par défaut.'),
          toggle(false),
        ]));
    };
    (async () => {
      showUnreviewed = (await db.getSetting(SHOW_UNREVIEWED_KEY).catch(() => false)) === true;
      if (list.isConnected) paint();
    })();
    return h('div', { class: 'screen wow-questions' },
      h('div', { class: 'screen-head' },
        h('div', { class: 'nav-btns' }, btn('← Retour', () => nav.back(), 'back-btn')),
        h('h2', {}, '❓ Vos questions'),
        h('p', { class: 'note' }, 'Quatre réponses courtes, chacune avec sa source.')),
      list);
  }

  function openQuestions() {
    nav.openScreen(() => questionsScreen(), getHomeScreen());
  }

  // `wordOfWeekBox` porte l'encart ; la page « Vos questions » s'ouvre depuis l'encart.
  return { wordOfWeekBox, questionsScreen, openQuestions };
}
