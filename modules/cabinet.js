// cabinet.js — Espace thérapeute (psychologue / orthophoniste).
// v10.62 : en-tête LCode-20 ajouté (Lot 17). v11.09 (Lot AM) : deux espaces, Psy et orthophoniste, sur les mêmes dossiers (cabinet-espaces.js).
// Lot Pro : le cabinet reste 100 % hors ligne ; l'Espace Pro Cloud n'agit que sur toucher explicite.
// Dépendances : db.js, util.js, goals.js, followup-schema.js, followup.js, meme-enfant.js, pro-auth.js, pro-cabinet.js, admin-dashboard.js, deux-touchers.js, cabinet-espaces.js, cabinet-psy.js, cabinet-ortho.js, cabinet-echelle.js, cabinet-feuille.js.
// API exportée : cabinetScreen.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME, sans code de dossier ni surnom (les modules pro journalisent leurs propres refus).
// Tests : tools/test-cabinet.mjs, tools/test-pro-backend.mjs, tools/test-lot-al-a07.mjs, tools/test-reponses-c.mjs.
// v10.16 : Espace thérapeute (psychologue / orthophoniste). Un cabinet local, plusieurs patients.
// Chaque patient arrive avec une fiche de suivi pseudonymisée (aucun prénom, photo ni voix).
// Le tableau de bord est collectif (météo, autonomie, chaleur des sections) et individuel (objectifs, AVS, langage).
// Tout reste dans cet appareil : aucun appel réseau, aucune donnée d'enfant dans le code.
import * as db from '../db.js';
import { h, btn, dayKey, mettreEnVue, retenir, svgNode } from './util.js';
import { GOALS, SECTIONS } from './goals.js';
import {
  summaryOf, echangesSeuls, weatherBetween, comparables, collectiveKpis, avsRows, seriesOf, shortDay, newFollowupCode, parseFollowupText, latestCard, previousCard, cardDeLEspace, completerDetails, isFutureDay, goalStateText, CODE_RE,
} from './followup-schema.js';
import { aUnTaux, nombreDit } from './essais-comptes.js';
import { ANCIENNES_NOTES } from './anciennes-notes.js'; // n° 707
import { CODE_INTERDIT, codeProblem, readFollowupFile } from './followup.js';
import { TYPES_ACCEPTES, expliquer, montrerLignes } from './fichier-recu.js'; // Lot 1 (1.b)
import { msg } from './messages-adultes.js';
import { loadProSession } from './pro-auth.js';
import { proCloudBox, proRightsBox } from './pro-cabinet.js';
import { nextChildNumber, isLocalNickname } from './pro-backend.js';
import { adminDashboardScreen } from './admin-dashboard.js';
import { appIcon } from './ui-icons.js';
import { apercuTab, monthOf } from './cabinet-patient.js';
import { sparkline } from './cabinet-charts.js';
import { heatmap, languageCabinetBox, languageBox, avsPatientBox, evolutionBox, roleName } from './cabinet-boites.js';
import { imprimerFeuille } from './impression.js'; import { arabicText, arabicTextDans, langueDans } from './ecran-arabe.js'; import { normalizeSearch } from './lexique-search.js';
import { deuxTouchers } from './deux-touchers.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { planPanel, forgetPlanDraft } from './cabinet-plan-picker.js'; // Lot AA : préparer le plan pour la famille.
import { choixDuDossier, dossiersDuCode, ecartEnfant, nouveauCode, questionMemeEnfant } from './meme-enfant.js'; // 11.07 (réponse 67)
import { hubActionsRow } from './cabinet-hub-actions.js'; // Lot AA : import, AVS et bilan depuis l'accueil.
import { ESPACES, bascule, espaceOuvert } from './cabinet-espaces.js'; // Lot AM : Espace Psy et Espace orthophoniste
import { bilanPsy, comportementsTab } from './cabinet-psy.js';
import { bilanOrtho, communicationTab, sonsTab } from './cabinet-ortho.js';
import { echelleBox } from './cabinet-echelle.js';
import { imprimerEspace } from './cabinet-feuille.js';

// Lot J : deux traits Lucide absents du jeu généré (plus et loupe), écrits ici pour ne pas
// toucher au fichier fabriqué par scripts/build_assets.py.
const ICON_PLUS = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>';
const ICON_SEARCH = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>';

const AVATARS = ['🦊', '🐨', '🦉', '🐬', '🦋', '🐢', '🐝', '🦄', '🐙', '🐳', '🦜', '🐼', '🦁', '🐰', '🐸', '🦕'];
const TONES = ['#E4F3EE', '#FFF1D8', '#EAE8FA', '#FBE7E1', '#E2EFF9', '#EDF5DE', '#F7E7F0', '#E8F1E1'];
const MAX_SNAPSHOTS = 12;

const hashText = (text) => [...String(text || '')].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 9973, 7);
const avatarFor = (code) => AVATARS[hashText(code) % AVATARS.length];
const toneFor = (code) => TONES[hashText(code) % TONES.length];
// Lot AL (A07-73) : « cooperation » trouve « Coopération ».
const plat = (text) => normalizeSearch(text || ''); // lot 1 (n° 11) : lettres arabes simplifiées aussi, comme dans le lexique
const noter = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'modules/cabinet.js', sev: 'warn' });
// Lot AL (A19-04) : un surnom tapé (« Rose ») n'est jamais traduit ; « Enfant 3 », donné par défaut, l'est.
const surnomTape = (label) => (/^Enfant \d+$/.test(label || '') ? null : 'no');
const cleanLabel = (value) => String(value || '').replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);

function mergeCard(record, card) {
  const kept = record.snapshots.filter((snap) => snap.day !== card.day);
  // Un dossier revenu d'une sauvegarde peut avoir plus de 12 fiches : en recevoir une de plus n'en efface pas vingt.
  const complete = completerDetails(card, record.snapshots.find((snap) => snap.day === card.day)); // Lot AM : fiche « psychologue » puis « orthophoniste » le même jour
  const snapshots = [...kept, complete].sort((a, b) => a.day.localeCompare(b.day)).slice(-Math.max(MAX_SNAPSHOTS, record.snapshots.length));
  return { ...record, snapshots, updatedDay: [record.updatedDay, card.day].filter(Boolean).sort().pop() || card.day };
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    noter('cabinet_copy_refused', error);
    return false;
  }
}

// v10.75 (lot design E) : le cabinet garde une structure stable pendant la lecture locale des fiches.
function cabinetSkeleton() {
  return h('div', { class: 'sk-stack', 'aria-busy': 'true', 'aria-label': 'Chargement du cabinet' },
    h('div', { class: 'sk-kpis' }, ...Array.from({ length: 4 }, () => h('div', { class: 'sk-card sk-pulse' },
      h('span', { class: 'sk-line sk-line-short' }), h('span', { class: 'sk-line' })))),
    h('div', { class: 'sk-card sk-pulse sk-card-tall' },
      h('span', { class: 'sk-line sk-line-short' }), h('span', { class: 'sk-line' }), h('span', { class: 'sk-line sk-line-half' })));
}

export function cabinetScreen({ parent = false, onClose = null } = {}) {
  const root = h('div', { class: 'screen cabinet', 'data-arabe': 'ecole' });
  if (!parent) {
    root.append(h('div', { class: 'screen locked' },
      h('p', { class: 'ask' }, '🔒 L’espace thérapeute est réservé aux adultes.'),
      h('p', { class: 'note' }, 'Restez appuyé 3 secondes sur le cadenas en haut à droite, puis rouvrez l’espace thérapeute depuis l’accueil.')));
    return root;
  }

  // 11.19 : ces textes ont leur propre table de langues. Sans la langue de la page, ils suivaient la famille : de la darija au milieu de l'arabe.
  const langueDeLaPage = () => (langueDans(root) === 'ar' ? 'ar' : 'fr');
  let patients = [];
  let view = { name: 'hub' };
  let loaded = false;
  let loadError = '';
  let newFormOpen = false;
  const saisie = {}; let renommage = {}; // lot 1 (n° 18) : changer d'espace redessine l'écran ; ce qui est tapé revient
  let showAllGoals = false;
  let sharedStatus = '';
  // v10.75 (lot design E) : recherche et tri restent locaux, sur les dossiers déjà chargés.
  // Lot J (maquettes T01/T02) : un filtre « Tous / À revoir / À jour », calculé en mémoire.
  let hubQuery = '';
  let hubSort = 'recent';
  let hubFilter = 'all';
  // Lot K (K3.6) : au-delà de 50 dossiers, « Voir plus » évite une liste déroulée sans fin.
  let hubVisible = 50;
  // Maquette T03 : quatre onglets dans la fiche, un seul affiché à la fois.
  let patientTab = 'apercu';
  let patientSettings = false;
  // Lot Pro : état local de l'Espace Pro Cloud. Aucune requête au chargement de l'écran.
  const pro = { session: null, email: '', children: [], message: '', warning: '' };
  // Contexte transmis aux vues pro (pro-cabinet.js) : elles ne connaissent pas ce module.
  const proUi = () => ({
    pro, draw, reload, copyText, shortDay, recordOf,
    notify: (message) => { sharedStatus = message; draw(); },
    openAdmin: () => {
      root.replaceChildren(adminDashboardScreen({ onBack: () => { view = { name: 'hub' }; draw(); } }));
    },
  });

  // Lot AL (A07-06) : un message appartient à la page qu'il décrit. Changer de page l'efface ; celui qui doit suivre est passé ici.
  const go = (next, message = '') => {
    view = next;
    sharedStatus = message;
    showAllGoals = false; renommage = {};
    patientTab = 'apercu';
    patientSettings = false;
    draw();
    root.scrollTop = 0;
    if (message) mettreEnVue(root.querySelector('.cab-message')); // lot 1 (1.d) : le résultat ne reste pas hors de l'écran
  };

  // Session pro relue localement (IndexedDB) : aucun réseau au chargement du cabinet.
  loadProSession().then((session) => {
    if (!session?.accessToken) return;
    pro.session = session;
    pro.email = session.email || '';
    if (loaded && view.name === 'hub') draw();
  }).catch((error) => noter('cabinet_session_read_failed', error));

  async function reload() {
    patients = (await db.getAllFollowups()).sort((a, b) => a.label.localeCompare(b.label));
    loaded = true;
    draw();
  }

  const messageLine = () => (sharedStatus ? h('p', { class: 'note cab-message', role: 'status' }, sharedStatus) : null);

  // Lot AL (A07-10) : le plan en préparation reste le même d'un toucher à l'autre, jusqu'à ce qu'une nouvelle fiche arrive.
  const plans = new Map(); // code du dossier → { cle, panneau }
  const planOf = (record, latest) => {
    const langue = cardDeLEspace(record, 'ortho')?.ortho.detail.langue || null; // 11.11 : la toute dernière fiche peut être pour le psychologue
    const cle = JSON.stringify([latest, langue, langueDeLaPage()]);
    if (plans.get(record.code)?.cle !== cle) plans.set(record.code, { cle, panneau: planPanel({ code: record.code, latest, langue, lang: langueDeLaPage() }) });
    return plans.get(record.code).panneau;
  };

  // Lot AM : l'espace ouvert. En changer garde le dossier, et l'onglet s'il existe des deux côtés.
  const changerEspace = () => {
    if (['comportements', 'communication', 'sons'].includes(patientTab)) patientTab = espaceOuvert() === 'psy' ? 'comportements' : 'communication';
    for (const { panneau } of plans.values()) panneau.dispatchEvent(new CustomEvent('espace-change'));
    draw();
  };
  const barreEspaces = () => bascule(espaceOuvert(), changerEspace);
  // Ce que le professionnel note lui-même (lecture, échelle) : dans le dossier, jamais dans une fiche ni vers le serveur.
  const garderPro = (record) => async (change) => {
    const avant = record.pro;
    record.pro = change(record.pro || {});
    try { await db.putFollowup(record); } catch (error) { record.pro = avant; throw error; }
  };

  function recordOf(code) {
    return patients.find((record) => record.code === code) || null;
  }

  function draw() {
    if (!loaded) {
      root.replaceChildren(loadError ? h('p', { class: 'note' }, loadError) : cabinetSkeleton());
      return;
    }
    if (view.name === 'patient') {
      const record = recordOf(view.code);
      if (!record) { view = { name: 'hub' }; draw(); return; }
      root.replaceChildren(...patientView(record));
      return;
    }
    if (view.name === 'avs') { root.replaceChildren(...avsView()); return; }
    if (view.name === 'import') { root.replaceChildren(...importView()); return; }
    root.replaceChildren(...hubView());
  }

  // ---------- Accueil du cabinet ----------
  // Maquettes T01/T02 : un en-tête simple, une recherche, trois pastilles de filtre,
  // puis des dossiers lisibles d'un coup d'œil. Tout se calcule dans le téléphone.
  const isToReview = (weather) => ['new', 'wait', 'watch'].includes(weather.id);
  const hubHead = (title, sub, actions = null) => h('div', { class: 'pro-head' },
    h('div', { class: 'pro-titles' }, h('h2', {}, title), h('p', { class: 'pro-sub' }, sub)),
    actions ? h('div', { class: 'pro-head-actions' }, actions) : null);

  function hubView() {
    const closeBtn = onClose
      ? h('button', { type: 'button', class: 'pro-round', 'aria-label': 'Fermer l’espace clinique', onclick: () => onClose() }, appIcon('x', 18))
      : null;
    if (!patients.length) return [
      hubHead(ESPACES[espaceOuvert()].nom, 'Sur ce téléphone · pseudonymisé', closeBtn),
      barreEspaces(),
      messageLine(),
      newFormOpen ? newPatientForm() : null,
      h('section', { class: 'pro-card pro-card--center cab-empty' },
        h('div', { class: 'cab-empty-emoji', 'aria-hidden': 'true' }, '🗂️'),
        h('h3', {}, 'Aucun dossier pour l’instant'),
        h('p', { class: 'note' }, 'Créez un dossier pseudonymisé pour suivre les objectifs et les séances. Aucun nom complet n’est demandé.')),
      h('button', { type: 'button', class: 'pro-btn pro-btn--primary', onclick: () => { newFormOpen = true; draw(); } }, '+ Créer un dossier KALI-…'),
      h('button', { type: 'button', class: 'pro-btn pro-btn--ghost', onclick: () => go({ name: 'import' }) }, 'Importer une fiche Kalimati'),
      h('div', { class: 'pro-banner pro-banner--info' }, appIcon('shield', 16), h('span', {}, 'Les dossiers restent dans ce téléphone. Rien ne part sans votre accord explicite.')),
      h('div', { class: 'pro-banner pro-banner--soft' }, h('span', {}, 'Vous suivez un enfant à plusieurs ? Le mode équipe s’active dans Réseau, jamais par défaut.')),
      proCloudBox(proUi()), // Lot AL (A07-21) : sur un téléphone neuf, c'est ici qu'on retrouve ses dossiers en ligne
    ];

    const decorated = () => patients.map((record) => {
      const latest = latestCard(record);
      return { record, latest, summary: summaryOf(latest), weather: weatherBetween(latest, previousCard(record)) };
    });
    const allRows = decorated();
    const reviewCount = allRows.filter((row) => isToReview(row.weather)).length;
    const okCount = allRows.length - reviewCount;
    const goalTitles = new Map(GOALS.map((goal) => [goal.id, plat(`${goal.title} ${arabicText(goal.title)} ${arabicTextDans(root, goal.title)}`)])); // lot 1 (n° 11) : aussi le titre montré en arabe ; 11.19 : l'arabe de cette page
    // v10.75 (lot design E) : recherche et tri sur les dossiers déjà en mémoire, sans nouvelle requête.
    const hubRows = () => {
      const query = plat(hubQuery.trim());
      const filtered = allRows.filter((row) => {
        if (hubFilter === 'review' && !isToReview(row.weather)) return false;
        if (hubFilter === 'ok' && isToReview(row.weather)) return false;
        if (!query) return true;
        if (plat(row.record.code).includes(query) || plat(row.record.label).includes(query)) return true;
        const goals = row.latest?.goals || [];
        return goals.some((goal) => plat(goal.id).includes(query) || (goalTitles.get(goal.id) || '').includes(query));
      });
      return filtered.sort((a, b) => {
        if (hubSort === 'code') return a.record.code.localeCompare(b.record.code);
        if (hubSort === 'name') return a.record.label.localeCompare(b.record.label);
        if (hubSort === 'review') {
          return Number(isToReview(b.weather)) - Number(isToReview(a.weather)) // A07-13 : la pastille d'abord, l'ancienneté ensuite
            || (b.summary.daysSince ?? 9999) - (a.summary.daysSince ?? 9999)
            || a.record.code.localeCompare(b.record.code);
        }
        return (b.latest?.day || '').localeCompare(a.latest?.day || '')
          || a.record.label.localeCompare(b.record.label);
      });
    };
    const listBox = h('div', { class: 'cab-grid' });
    const countNote = h('p', { class: 'note cab-search-count' });
    const chips = h('div', { class: 'cab-filters' });
    const paintChips = () => {
      const chip = (id, label) => h('button', {
        type: 'button',
        class: `pro-chip ${hubFilter === id ? 'pro-chip--info' : 'pro-chip--ghost'}`,
        'aria-pressed': String(hubFilter === id),
        onclick: () => { hubFilter = id; hubVisible = 50; paintChips(); paintList(); },
      }, label);
      chips.replaceChildren(
        chip('all', 'Tous'),
        chip('review', `⏱ À revoir · ${reviewCount}`),
        chip('ok', `✓ À jour · ${okCount}`));
    };
    const paintList = () => {
      const rows = hubRows();
      const visible = rows.slice(0, hubVisible);
      countNote.textContent = `${rows.length} dossier${rows.length > 1 ? 's' : ''} trouvé${rows.length > 1 ? 's' : ''} sur ${patients.length}.`;
      listBox.replaceChildren(...(visible.length
        ? visible.map((row) => patientCard(row))
        : [h('p', { class: 'note cab-search-empty' }, 'Aucun dossier ne correspond à cette recherche.')]));
      if (rows.length > visible.length) {
        listBox.append(btn(`Voir plus (${rows.length - visible.length})`, () => { hubVisible += 50; paintList(); }, 'ghost cab-more'));
      }
    };
    const search = h('input', { type: 'search', class: 'cab-search', autocomplete: 'off', spellcheck: 'false',
      placeholder: 'Chercher un code, un objectif…', 'aria-label': 'Chercher un dossier du cabinet' });
    search.value = hubQuery; // Lot AL (A07-05) : la recherche gardée se voit
    let searchTimer = 0;
    search.oninput = () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { hubQuery = search.value; hubVisible = 50; paintList(); }, 120);
    };
    // Lot J bis : le tri local revient à côté des pastilles Tous / À revoir / À jour.
    const sort = h('select', { 'aria-label': 'Trier les dossiers' },
      h('option', { value: 'recent' }, 'Dernière fiche'), h('option', { value: 'review' }, 'À revoir d’abord'), h('option', { value: 'code' }, 'Code du dossier'), h('option', { value: 'name' }, 'Surnom local'));
    sort.value = hubSort; sort.onchange = () => { hubSort = sort.value; hubVisible = 50; paintList(); };
    paintChips(); paintList();
    return [
      hubHead(ESPACES[espaceOuvert()].nom, `${patients.length} dossier${patients.length > 1 ? 's' : ''} · ${reviewCount} à revoir`,
        closeBtn ? [h('button', { type: 'button', class: 'pro-round', 'aria-label': 'Créer un dossier', onclick: () => { newFormOpen = !newFormOpen; draw(); } }, svgNode(ICON_PLUS)), closeBtn] : null),
      barreEspaces(),
      newFormOpen ? newPatientForm() : null,
      h('div', { class: 'pro-search cab-search-box' }, svgNode(ICON_SEARCH), search),
      h('div', { class: 'cab-tools-row cab-filters-row' }, chips, h('label', { class: 'cab-sort' }, h('span', {}, 'Trier'), sort)),
      hubActionsRow({ lang: langueDeLaPage(), onImport: () => go({ name: 'import' }), onAvs: () => go({ name: 'avs' }), onBilan: () => printReport(patients) }),
      listBox,
      countNote,
      messageLine(),
      h('p', { class: 'note cab-privacy-note' }, 'Le code KALI-XXXX est créé ici et ne contient aucun nom. Vous seul savez à qui il correspond.'),
      h('details', { class: 'card-box cab-heat-box' },
        h('summary', {}, '🌡️ Chaleur des sections (moyenne du cabinet)'),
        h('p', { class: 'note' }, 'Chaque ligne regroupe les objectifs ABLLS-R de la section. Les fiches les plus récentes de chaque enfant sont utilisées.'),
        heatmap(patients)),
      // Lot Pro : file active + langage collectif + Espace Pro Cloud (réseau seulement sur toucher).
      activeQueueBox(),
      languageCabinetBox(patients),
      proCloudBox(proUi()),
      h('p', { class: 'note cab-privacy-note' }, '🔒 Aucun envoi sur internet. Les dossiers restent dans cet appareil, et dans la sauvegarde que vous faites vous-même. Le surnom que vous notez ici n’est jamais envoyé au serveur.'),
    ];
  }

  function patientCard(row) {
    const { record, latest, summary, weather } = row;
    const review = isToReview(weather);
    const age = latest?.ageBand ? ` · ${latest.ageBand}` : '';
    const when = summary.daysSince === null ? 'Aucune fiche'
      : summary.daysSince <= 0 ? 'aujourd’hui'
        : summary.daysSince === 1 ? 'hier' : `il y a ${summary.daysSince} j`;
    return h('button', { type: 'button', class: 'cab-patient pro-row', onclick: () => go({ name: 'patient', code: record.code }) },
      h('span', { class: 'pro-lead cab-avatar', style: { background: toneFor(record.code), color: '#1D2421' }, 'aria-hidden': 'true' }, record.code.replace(/^KALI-/, '')),
      h('div', { class: 'pro-row-main' },
        h('b', {}, `${record.code}${age}`),
        h('small', { class: 'cab-nick', translate: surnomTape(record.label) }, record.label), // 11.07 (réponse 68) : jamais imprimé ni exporté
        h('small', {}, when, ' · ', `${summary.goalsWorked} objectif${summary.goalsWorked > 1 ? 's' : ''}`)), // lot 1 (n° 22) : chaque morceau se traduit seul
      h('span', { class: `pro-row-side cab-weather ${review ? 'pro-chip pro-chip--progress' : 'pro-chip pro-chip--done'}` },
        review ? '⏱ À revoir' : '✓ À jour'));
  }

  function newPatientForm() {
    const input = retenir(h('input', { maxlength: 40, placeholder: 'Surnom local (facultatif)', 'aria-label': 'Surnom local de l’enfant' }), saisie, 'surnom');
    // Lot AM : un seul code par enfant. Le deuxième professionnel reprend celui que la famille a déjà.
    const codeInput = retenir(h('input', { maxlength: 9, placeholder: 'KALI-XXXX (facultatif)', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Code déjà utilisé par la famille' }), saisie, 'code');
    const note = h('p', { class: 'note', role: 'status' });
    const create = async () => {
      createBtn.disabled = true;
      try {
        const donne = codeInput.value.trim().toUpperCase();
        // Lot 1 (n° 21) : complet, mais avec un signe qu'un code n'a jamais : on dit lequel relire, pas « incomplet ».
        if (codeProblem(donne) === 'interdit') throw new Error(CODE_INTERDIT);
        if (donne && !CODE_RE.test(donne)) throw new Error('Ce code n’est pas complet. Il s’écrit KALI- puis 4 lettres ou chiffres.');
        if (donne && recordOf(donne)) throw new Error('Ce code a déjà un dossier ici.');
        let code = donne || newFollowupCode();
        while (patients.some((record) => record.code === code)) code = newFollowupCode();
        const today = dayKey();
        const record = {
          code,
          label: cleanLabel(input.value) || `Enfant ${nextChildNumber(patients)}`,
          labelIsPlaceholder: !cleanLabel(input.value),
          emoji: avatarFor(code),
          createdDay: today,
          updatedDay: null,
          snapshots: [],
        };
        await db.putFollowup(record);
        newFormOpen = false;
        delete saisie.surnom; delete saisie.code;
        await reload();
        go({ name: 'patient', code }, `✅ Dossier créé. Donnez le code ${code} à la famille : Progrès › Partage avec le thérapeute.`);
      } catch (err) {
        noter('cabinet_create_failed', err);
        note.textContent = `⚠️ ${err?.message || err}`;
      } finally {
        createBtn.disabled = false;
      }
    };
    const createBtn = btn('Créer le dossier', create, 'primary');
    return h('section', { class: 'card-box cab-new' },
      h('h3', {}, '➕ Nouveau dossier'),
      h('p', { class: 'note' }, 'Un code KALI-XXXX est créé pour relier la fiche de la famille à ce cabinet. Le surnom reste uniquement ici.'),
      h('p', { class: 'note' }, 'La famille a déjà un code, donné par un autre professionnel ? Écrivez le même : un seul code par enfant.'),
      h('div', { class: 'row wrap' }, input, codeInput, createBtn),
      note);
  }

  // ---------- Lot Pro : file active, langage collectif, Espace Pro Cloud ----------
  function activeQueueBox() {
    const rows = patients.map((record) => {
      const latest = latestCard(record);
      return { record, summary: summaryOf(latest), weather: weatherBetween(latest, previousCard(record)) };
    }).filter((row) => row.weather.id !== 'ok' && row.weather.id !== 'great')
      .sort((a, b) => (b.summary.daysSince ?? 999) - (a.summary.daysSince ?? 999));
    return h('details', { class: 'card-box', open: rows.length > 0 },
      h('summary', {}, `📋 File active (${rows.length})`),
      h('p', { class: 'note' }, 'Enfants sans fiche récente, à relancer ou à surveiller (repère doux, jamais une note).'),
      rows.length
        ? h('div', { class: 'cab-history' }, rows.map((row) => h('button', {
          type: 'button',
          class: 'cab-history-row',
          onclick: () => go({ name: 'patient', code: row.record.code }),
        },
        h('strong', { translate: surnomTape(row.record.label) }, `${row.record.emoji} ${row.record.label} `, h('small', { class: 'cab-code' }, row.record.code)),
        h('span', {}, row.summary.daysSince === null ? 'Aucune fiche' : `Il y a ${row.summary.daysSince} j`),
        h('span', { class: `cab-weather ${row.weather.tone}` }, `${row.weather.emoji} ${row.weather.label}`))))
        : h('p', { class: 'note' }, 'Tous les dossiers ont une fiche récente. 🌤️'));
  }

  function downloadText(name, text, mime = 'text/csv;charset=utf-8') {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = h('a', { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 120000); // l'adulte peut mettre du temps à répondre au téléphone (A04-40)
  }

  // Export local d'un patient (CSV, aucune donnée nominative) : code, jour, essais, autonomie, objectifs.
  function exportCsv(record) {
    // Lot AL (A07-53) : deux colonnes. « 3/12 » dans une seule case devenait « 03-déc » dans Excel.
    const lines = ['code;jour;essais_notés;autonomie_pourcent;objectifs_atteints;objectifs_travaillés'];
    for (const snap of record.snapshots) {
      const summary = summaryOf(snap);
      lines.push([
        record.code,
        snap.day,
        summary.trials,
        summary.autonomy === null ? '' : summary.autonomy,
        summary.goalsDone,
        summary.goalsWorked,
      ].join(';'));
    }
    downloadText(`kalimati-cabinet-${record.code}.csv`, `\uFEFF${lines.join('\n')}`);
    sharedStatus = `✅ Export CSV préparé pour ${record.code} (rien n’est envoyé sur internet).`;
    draw();
  }

  // ---------- Fiche individuelle ----------
  // Maquette T03 : en-tête (retour, code, tranche d’âge, réglages), quatre onglets
  // Aperçu / Objectifs / Séances / Notes. Chaque chiffre vient des fiches reçues ; rien n’est simulé.
  function patientView(record) {
    const latest = latestCard(record);
    if (!latest) {
      return [
        head(record.label, `Code ${record.code} · aucune fiche reçue`, surnomTape(record.label)),
        messageLine(),
        h('section', { class: 'card-box cab-empty' },
          h('span', { class: 'cab-avatar big', style: { background: toneFor(record.code) }, 'aria-hidden': 'true' }, record.emoji),
          h('h3', {}, 'En attente de la première fiche'),
          h('p', {}, 'Sur le téléphone de la famille : Progrès › Partage avec le thérapeute. Il suffit de saisir ce code, puis d’envoyer la fiche.'),
          h('div', { class: 'cab-code-big' }, record.code),
          h('p', { class: 'note' }, 'Un code par enfant : ne donnez celui-ci qu’à une seule famille.'),
          h('div', { class: 'row wrap' },
            btn('📋 Copier le code', async () => { sharedStatus = (await copyText(record.code)) ? '✅ Code copié.' : 'Copiez le code affiché ci-dessus.'; draw(); }, 'primary'),
            btn('📥 J’ai reçu la fiche', () => go({ name: 'import', code: record.code }), 'ghost'))),
        renameBox(record),
        removeBox(record),
      ];
    }
    const summary = summaryOf(latest);
    const weather = weatherBetween(latest, previousCard(record));
    const codeShort = record.code.replace(/^KALI-/, '');
    const ageLine = latest.ageBand ? `${latest.ageBand}` : 'Tranche d’âge non renseignée';
    const since = monthOf(record.createdDay) ? ` · suivi depuis ${monthOf(record.createdDay)}` : '';
    const espace = espaceOuvert();
    const detaillee = cardDeLEspace(record, espace) || latest; // la dernière fiche faite pour ce métier
    const tabs = [
      ['apercu', 'Aperçu'],
      ...(espace === 'psy' ? [['comportements', 'Comportements']] : [['communication', 'Communication'], ['sons', 'Sons']]),
      ['objectifs', 'Objectifs'],
      ['seances', 'Séances'],
      ['notes', 'Notes'],
    ];
    const tabBar = h('div', { class: 'cab-tabs', role: 'tablist', 'aria-label': 'Sections de la fiche' },
      tabs.map(([id, label]) => h('button', {
        type: 'button',
        role: 'tab',
        class: `cab-tab${patientTab === id ? ' active' : ''}`,
        'aria-selected': String(patientTab === id),
        onclick: () => { patientTab = id; patientSettings = false; draw(); },
      }, label)));
    return [
      h('div', { class: 'cab-head cab-head--patient' },
        h('button', { type: 'button', class: 'pro-round', 'aria-label': 'Retour au cabinet', onclick: () => go({ name: 'hub' }) }, appIcon('arrow-left', 18)),
        h('div', { class: 'cab-title cab-id cab-id-sticky' },
          h('div', {},
            h('h2', {}, codeShort),
            h('p', { class: 'cab-nick', translate: surnomTape(record.label) }, record.label), // 11.07 (réponse 68)
            h('p', { class: 'note' }, `${ageLine}${since}`))),
        h('button', {
          type: 'button', class: 'pro-round', 'aria-label': 'Réglages du dossier',
          'aria-expanded': String(patientSettings),
          onclick: () => { patientSettings = !patientSettings; draw(); },
        }, appIcon('settings', 18))),
      barreEspaces(),
      tabBar,
      messageLine(),
      detaillee.day !== latest.day ? h('p', { class: 'note' }, `Le détail de cet espace vient de la fiche du ${shortDay(detaillee.day)}. La dernière fiche, du ${shortDay(latest.day)}, ne le porte pas.`) : null,
      record.codeRecu ? h('p', { class: 'note' }, `Dossier séparé de ${record.codeRecu}. Donnez le code ${record.code} à la famille : ses prochaines fiches arriveront ici.`) : null,
      ...(patientTab === 'apercu' ? [bilanBox(espace, record, detaillee), ...apercuTab({ record, summary, weather, lang: langueDeLaPage(), onExport: () => exportCsv(record) }), planOf(record, latest)] : []),
      ...(patientTab === 'comportements' ? comportementsTab({ record: () => record, card: detaillee, garderPro: garderPro(record) }) : []),
      ...(patientTab === 'communication' ? communicationTab({ card: detaillee }) : []),
      ...(patientTab === 'sons' ? sonsTab({ card: detaillee }) : []),
      ...(patientTab === 'objectifs' ? [echelleBox({ record: () => record, card: latest, garderPro: garderPro(record) }), goalsBox(latest)] : []),
      ...(patientTab === 'seances' ? [seancesTab(record, latest, summary, weather)] : []),
      ...(patientTab === 'notes' ? [languageBox(latest), proRightsBox(proUi(), record)] : []),
      patientSettings ? h('section', { class: 'cab-settings' }, renameBox(record), removeBox(record)) : null,
      h('p', { class: 'note cab-privacy-note' }, '🔒 Fiche pseudonymisée : aucun prénom, photo, voix ni date de naissance.'),
    ];
  }

  // Lot AM : « En bref », la première chose lue dans chaque espace, avec sa page à imprimer.
  function bilanBox(espace, record, latest) {
    const bilan = espace === 'psy' ? bilanPsy(latest) : bilanOrtho(latest);
    if (!bilan) return h('p', { class: 'note' }, `Pour voir le détail de cet espace, la famille choisit ${ESPACES[espace].qui} avant de préparer la fiche.`);
    return h('section', { class: 'pro-card esp-bref', 'data-espace': espace },
      h('h3', {}, 'En bref, sur 28 jours'), bilan,
      h('button', { type: 'button', class: 'pro-btn pro-btn--ghost esp-imprimer', onclick: () => imprimerEspace(espace, record, latest) }, '🖨️ Page à imprimer'));
  }

  function seancesTab(record, latest, summary, weather) {
    const series = seriesOf(latest, 28);
    const daysText = summary.daysSince === null ? '' : `Dernière activité il y a ${summary.daysSince} jour${summary.daysSince > 1 ? 's' : ''}.`;
    return h('div', { class: 'cab-stack' },
      h('section', { class: 'card-box' },
        h('div', { class: 'row spread' }, h('h3', {}, '📈 Autonomie sur 28 jours'), h('span', { class: `cab-weather ${weather.tone}` }, `${weather.emoji} ${weather.label}`)),
        sparkline(series.map((entry) => entry.autonomy), { width: 520, height: 120 }),
        daysText ? h('p', { class: 'note' }, daysText) : null),
      h('div', { class: 'row wrap cab-actions' },
        btn('🧾 Export CSV', () => exportCsv(record), 'ghost tiny'),
        h('button', { type: 'button', class: 'btn ghost tiny', 'data-lotaa': 'fiche-import', onclick: () => go({ name: 'import', code: record.code }) }, '📥 Nouvelle fiche reçue'),
        btn('🖨️ Fiche de suivi', () => printReport([record], record.code), 'ghost tiny')),
      historyBox(record),
      evolutionBox(record),
      avsPatientBox(latest));
  }

  function head(title, sub, translate = null) {
    return h('div', { class: 'cab-head' },
      h('button', { type: 'button', class: 'btn ghost tiny', onclick: () => go({ name: 'hub' }) }, '← Cabinet'),
      h('h2', { translate }, title),
      sub ? h('p', { class: 'note' }, sub) : null);
  }

  function renameBox(record) {
    const input = retenir(h('input', { value: record.label, maxlength: 40, 'aria-label': 'Surnom local de l’enfant' }), renommage, 'surnom');
    const note = h('p', { class: 'note', role: 'status' });
    const save = async () => {
      const label = cleanLabel(input.value) || record.label;
      try {
        // Lot AL (A07-18) : un surnom choisi par l'adulte n'est plus « automatique » : une synchro ne le remplace pas.
        await db.putFollowup({ ...record, label, labelIsPlaceholder: !isLocalNickname({ label }) });
        renommage = {};
        await reload();
      } catch (error) {
        noter('cabinet_rename_failed', error);
        note.textContent = '⚠️ Le changement n’a pas été enregistré. Réessayez.';
      }
    };
    return h('details', { class: 'card-box' },
      h('summary', {}, '✏️ Surnom local'),
      h('p', { class: 'note' }, 'Le surnom vous aide à reconnaître l’enfant. Il n’est jamais inclus dans une fiche. Il reste dans cet appareil, et dans la sauvegarde que vous faites vous-même.'),
      h('div', { class: 'row wrap' }, input, btn('Enregistrer', save)),
      note);
  }

  function removeBox(record) {
    const garde = deuxTouchers({ delai: 5000 }); // Relecture R4 : un double toucher involontaire effaçait tout le dossier
    const removeBtn = h('button', { type: 'button', class: 'btn ghost tiny' }, '🗑️ Retirer du cabinet');
    const note = h('p', { class: 'note', role: 'status' });
    removeBtn.onclick = async () => {
      if (!garde.confirme({
        montrer: () => { removeBtn.textContent = 'Confirmer le retrait ?'; removeBtn.classList.add('cab-danger-soft'); },
        cacher: () => { removeBtn.textContent = '🗑️ Retirer du cabinet'; removeBtn.classList.remove('cab-danger-soft'); },
      })) return;
      try {
        await db.deleteFollowup(record.code);
      } catch (error) {
        noter('cabinet_remove_failed', error);
        note.textContent = '⚠️ Le changement n’a pas été enregistré. Réessayez.';
        return;
      }
      await forgetPlanDraft(record.code);
      plans.delete(record.code);
      patients = patients.filter((other) => other.code !== record.code);
      go({ name: 'hub' }, 'Dossier retiré du cabinet. La famille garde ses données sur son téléphone.');
    };
    return h('div', { class: 'row cab-remove' }, removeBtn, note);
  }

  function historyBox(record) {
    const snaps = [...record.snapshots].reverse(); // toutes les fiches gardées (A07-54)
    return h('details', { class: 'card-box' },
      h('summary', {}, `📬 Fiches reçues (${record.snapshots.length})`),
      h('div', { class: 'cab-history' }, snaps.map((snap, index) => {
        const summary = summaryOf(snap);
        const before = snaps[index + 1] ? summaryOf(snaps[index + 1]).autonomy : null;
        const delta = summary.autonomy !== null && before !== null && comparables(snap, snaps[index + 1]) ? summary.autonomy - before : null;
        return h('div', { class: 'cab-history-row' },
          h('strong', {}, shortDay(snap.day)),
          h('span', {}, echangesSeuls(snap) ? nombreDit('F.3', echangesSeuls(snap)) : `${summary.trials} essais`),
          h('span', {}, summary.autonomy === null ? '—' : `${summary.autonomy}%`),
          delta === null ? h('span', { class: 'note' }, '') : h('span', { class: `cab-delta ${delta >= 0 ? 'up' : 'down'}` }, delta >= 0 ? `+${delta}` : String(delta)));
      })),
      h('p', { class: 'note' }, 'Un envoi le même jour remplace la fiche du jour ; les 12 dernières fiches sont gardées.'));
  }

  function goalsBox(card) {
    const workedOf = (sectionId) => card.goals.filter((goal) => goal.id.startsWith(`${sectionId}.`));
    const sectionList = SECTIONS.map((section) => {
      const all = GOALS.filter((goal) => goal.section === section.id);
      const cardsById = new Map(workedOf(section.id).map((goal) => [goal.id, goal]));
      const shown = all.filter((goal) => cardsById.has(goal.id) || showAllGoals);
      if (!shown.length) return null;
      const done = [...cardsById.values()].filter((goal) => goal.status === 'done').length;
      return h('details', { class: 'card-box cab-section', open: Boolean(cardsById.size) },
        h('summary', {}, `${section.emoji} ${section.id}. ${section.name}`, h('small', {}, ` · ${cardsById.size} travaillé${cardsById.size > 1 ? 's' : ''}, ${done} atteint${done > 1 ? 's' : ''}`)),
        shown.map((goal) => {
          const result = cardsById.get(goal.id) || { status: 'todo', pct: 0, count: 0 };
          const taux = aUnTaux(goal.id) && !result.sansTaux; // F.3, ou X.3 avec trop peu de notes : ni pourcentage, ni barre
          const label = goalStateText(result, taux ? `${result.pct} %` : undefined);
          return h('div', { class: 'cab-goal-row' },
            h('strong', {}, goal.id),
            h('span', { class: 'cab-goal-title' }, goal.title, result.avant ? h('small', { class: 'note' }, ANCIENNES_NOTES) : null),
            h('span', { class: `chip ${result.status}` }, label),
            taux ? h('div', { class: 'progress-bar' }, h('span', { style: { width: `${result.pct}%` } })) : null);
        }));
    }).filter(Boolean);
    const toggle = btn(showAllGoals ? 'Voir seulement les objectifs travaillés' : 'Voir aussi les objectifs non commencés', () => {
      showAllGoals = !showAllGoals;
      draw();
    }, 'ghost tiny');
    return h('section', {}, h('div', { class: 'row spread' }, h('h3', {}, '🎯 Objectifs ABLLS-R'), toggle),
      sectionList.length ? sectionList : h('p', { class: 'note' }, 'Aucun objectif travaillé dans les fiches reçues.'));
  }

  // ---------- Suivi collectif AVS ----------
  // « 60% · 12 essais ». Sans essai noté : « — », jamais « —% ».
  const essaisDe = (group, unit) => (!group ? '—' : `${group.autonomy === null ? '—' : `${group.autonomy}${unit}`} · ${group.trials} essais`);

  function avsView() {
    const rows = avsRows(patients);
    const table = h('table', { class: 'cab-table' },
      h('thead', {}, h('tr', {},
        h('th', {}, 'Enfant'), h('th', {}, 'Fiche'), h('th', {}, '🤝 AVS / enseignant'), h('th', {}, '🏠 Maison'), h('th', {}, '📅 Routines sans aide'), h('th', {}, '🧭 Aides'), h('th', {}, 'Météo'))),
      h('tbody', {}, rows.map((row) => h('tr', {},
        h('td', {}, h('strong', { translate: surnomTape(row.label) }, `${row.emoji} ${row.label}`), h('small', { class: 'cab-code' }, row.code)),
        h('td', {}, row.card ? shortDay(row.card.day) : '—'),
        h('td', {}, essaisDe(row.teacher, '%')),
        h('td', {}, essaisDe(row.home, '%')),
        h('td', {}, row.routines.logs ? `${row.routines.autonomous}/${row.routines.logs}` : '—'),
        h('td', {}, String(row.prompts)),
        h('td', {}, `${row.weather.emoji}`)))));
    return [
      head('🤝 Accompagnement AVS', 'Le travail de l’équipe, enfant par enfant.'),
      h('p', { class: 'note' }, '« AVS / enseignant » compte les essais notés par cette personne, à l’école comme à la maison. « Maison » compte tous les essais faits à la maison. « Routines sans aide » compare les étapes réussies sans aide aux étapes avec rappel.'),
      patients.length ? h('div', { class: 'cab-table-scroll' }, table) : h('p', { class: 'note' }, 'Aucun dossier dans le cabinet pour le moment.'),
      patients.length ? h('div', { class: 'row' }, btn('🖨️ Imprimer ce tableau', () => printReport(patients), 'ghost')) : null,
      h('p', { class: 'note cab-privacy-note' }, '🔒 Ces chiffres restent sur cet appareil.'),
    ];
  }

  // ---------- Import d'une fiche ----------
  function importView() {
    const status = h('p', { class: 'note', role: 'status' });
    const input = h('input', { type: 'file', accept: TYPES_ACCEPTES, hidden: true });
    const textarea = h('textarea', { rows: 6, placeholder: 'Coller ici le texte reçu…', 'aria-label': 'Texte de la fiche reçue' });
    const choice = h('div', { class: 'row wrap' });
    // `existing` : le dossier choisi, ou null pour un nouveau. `code` : celui du dossier, qui peut différer de celui que porte la fiche.
    const importCard = async (recue, existing, code = existing?.code || recue.code) => {
      const card = code === recue.code ? recue : { ...recue, code };
      const record = existing
        ? mergeCard(existing, card)
        : { code, label: `Enfant ${nextChildNumber(patients)}`, labelIsPlaceholder: true, emoji: avatarFor(code), createdDay: dayKey(), updatedDay: card.day, snapshots: [card], ...(code === recue.code ? {} : { codeRecu: recue.code }) };
      if (existing?.codeRecu && recue.code === code) delete record.codeRecu; // la famille utilise maintenant le nouveau code
      if (!record.snapshots.some((snap) => snap.day === card.day)) throw new Error('Cette fiche est plus ancienne que toutes celles du dossier, déjà complet : elle n’a pas été ajoutée.');
      await db.putFollowup(record);
      await reload();
      go({ name: 'patient', code }, `✅ Fiche du ${shortDay(card.day)} importée pour ${record.label} (${code}).`);
    };
    const annuler = () => { choice.replaceChildren(); status.textContent = 'La fiche n’a pas été ajoutée.'; };
    const aPart = (card) => attempt(() => importCard(card, null, nouveauCode(patients)));
    // 11.07 (réponse 67) : quelque chose ne colle pas, ou deux enfants ont reçu ce code : on demande avant de ranger.
    const ranger = async (card, cible = null) => {
      if (isFutureDay(card.day)) throw new Error(`Cette fiche est datée du ${shortDay(card.day)}, un jour qui n’est pas encore arrivé. La famille doit régler la date de son téléphone, puis refaire la fiche.`);
      status.textContent = '';
      const partages = dossiersDuCode(patients, card.code);
      const demander = (records) => choice.replaceChildren(choixDuDossier({ records, onChoix: (record) => attempt(() => importCard(card, record)), onAutre: () => aPart(card), onAnnuler: annuler }));
      const possibles = cible ? [cible] : partages;
      if (possibles.length > 1) { demander(possibles); return; }
      const [record = null] = possibles;
      const ecarts = record ? ecartEnfant(record, card) : [];
      if (!ecarts.length) { await importCard(card, record); return; }
      choice.replaceChildren(questionMemeEnfant({ record, ecarts, onOui: () => attempt(() => importCard(card, record)), onAnnuler: annuler,
        onNon: () => { // un dossier déjà séparé de celui-ci est proposé d'abord : sinon chaque fiche en créerait un nouveau
          const autres = partages.filter((other) => other.code !== record.code);
          if (autres.length) demander(autres); else aPart(card);
        } }));
    };
    const attempt = async (work) => {
      try { await work(); } catch (err) {
        noter('cabinet_import_failed', err);
        montrerLignes(status, err?.lignes || [`⚠️ ${err?.message || err}`]);
      }
    };
    // Lot 1 (1.b) : une fiche illisible est regardée, puis expliquée : ce qui a été reçu, et quoi faire.
    const lire = async ({ fichier = null, texte = null }) => {
      choice.replaceChildren();
      try { return fichier ? await readFollowupFile(fichier) : parseFollowupText(texte); } catch (erreur) {
        throw Object.assign(erreur, { lignes: await expliquer({ fichier, texte, lieu: 'cabinet', erreur }) });
      }
    };
    // Lot AL (A07-08) : importée depuis un dossier, une fiche qui porte un autre code n'ouvre plus un autre dossier sans le dire.
    const receive = async (card) => {
      choice.replaceChildren();
      const ici = view.code ? recordOf(view.code) : null;
      if (!ici || card.code === ici.code || card.code === ici.codeRecu) { await ranger(card, ici); return; }
      status.textContent = `Cette fiche porte le code ${card.code}, pas ${view.code}. Elle vient peut-être d’un autre enfant, ou la famille n’a pas saisi votre code.`;
      choice.replaceChildren(
        btn(recordOf(card.code) ? `Ranger dans le dossier ${card.code}` : `Créer le dossier ${card.code}`, () => attempt(() => ranger(card))),
        btn('Annuler', annuler, 'ghost'));
    };
    const handle = (file) => {
      status.textContent = 'Lecture de la fiche…';
      return attempt(async () => receive(await lire({ fichier: file })));
    };
    input.onchange = () => {
      const file = input.files && input.files[0];
      input.value = '';
      if (file) handle(file);
    };
    return [
      head('📥 Importer une fiche', 'La fiche arrive du téléphone de la famille.'),
      h('section', { class: 'card-box stack' },
        h('p', {}, msg('importer_aide', {}, langueDans(root))),
        h('div', { class: 'row wrap' }, btn('📂 Choisir un fichier', () => input.click(), 'primary'), input),
        textarea,
        h('div', { class: 'row' }, btn('Importer le texte collé', () => attempt(async () => receive(await lire({ texte: textarea.value }))), 'ghost')),
        status,
        choice,
        h('details', { class: 'cab-privacy' },
          h('summary', {}, '🔒 Ce que vérifie l’import'),
          h('p', { class: 'note' }, 'Le fichier doit être une fiche Kalimati version 1 avec un code KALI-XXXX. Tout champ inconnu est écarté ; aucun texte libre, prénom, photo ni voix n’est accepté.'))),
    ];
  }

  // ---------- Bilan imprimé ----------
  function printReport(list, onlyCode = null) {
    const records = onlyCode ? list.filter((record) => record.code === onlyCode) : list;
    const single = onlyCode && records.length === 1 ? records[0] : null;

    const collectiveTable = h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Dossier'), h('th', {}, 'Fiche'), h('th', {}, 'Autonomie'), h('th', {}, 'Objectifs atteints'), h('th', {}, 'AVS / enseignant'), h('th', {}, 'Routines sans aide'))),
      h('tbody', {}, avsRows(records).map((row) => h('tr', {},
        // v10.75 (lot design E) : l'impression ne porte que le code pseudonymisé, jamais le surnom local.
        h('td', {}, row.code),
        h('td', {}, row.card?.day || '—'),
        h('td', {}, row.summary.autonomy === null ? '—' : `${row.summary.autonomy} %`),
        h('td', {}, `${row.summary.goalsDone}/${row.summary.goalsWorked || 0}`),
        h('td', {}, essaisDe(row.teacher, ' %')),
        h('td', {}, row.routines.logs ? `${row.routines.autonomous}/${row.routines.logs}` : '—')))));

    const patientSheet = single ? (() => {
      const latest = latestCard(single);
      const summary = summaryOf(latest);
      const goals = latest ? latest.goals.slice().sort((a, b) => a.id.localeCompare(b.id)) : [];
      return [
        h('p', {}, `Fiche de suivi · code ${single.code} · tranche d’âge ${latest?.ageBand || 'non renseignée'} · fiche du ${latest?.day || '—'}`),
        h('p', {}, `Autonomie : ${summary.autonomy === null ? '—' : `${summary.autonomy} %`} · Essais notés : ${summary.trials} · Objectifs atteints : ${summary.goalsDone}/${summary.goalsWorked || 0}`),
        h('h2', {}, 'Objectifs travaillés'),
        goals.length ? h('table', {},
          h('thead', {}, h('tr', {}, h('th', {}, 'Code'), h('th', {}, 'Statut'), h('th', {}, 'Progression'), h('th', {}, 'Essais'))),
          h('tbody', {}, goals.map((goal) => {
            const title = GOALS.find((entry) => entry.id === goal.id)?.title || '';
            return h('tr', {}, h('td', {}, goal.id), h('td', {}, `${title} — ${goalStateText(goal)}`, goal.avant ? ` · ${ANCIENNES_NOTES}` : null), h('td', {}, aUnTaux(goal.id) && !goal.sansTaux ? `${goal.pct} %` : '—'), h('td', {}, aUnTaux(goal.id) ? String(goal.count) : nombreDit(goal.id, goal.count)));
          }))) : h('p', {}, 'Aucun objectif travaillé.'),
        latest ? h('p', { class: 'print-note' }, `Accompagnement : ${latest.intervenants.map((row) => `${roleName(row.id)} ${row.autonomy === null ? '—' : `${row.autonomy} %`}`).join(' · ') || '—'}. Routines : ${latest.routines.autonomous}/${latest.routines.logs} réussies sans aide.`) : null,
      ];
    })() : null;

    const area = h('div', { class: 'print-area cabinet-print', 'data-arabe': 'ecole' },
      h('div', { class: 'print-sheet' },
        h('h1', {}, single ? `Fiche de suivi · ${single.code}` : `Bilan collectif du cabinet · ${dayKey()}`),
        single ? null : h('p', {}, `${records.length} dossier(s) · moyenne d’autonomie ${collectiveKpis(records).autonomy ?? '—'} % · objectifs atteints ${collectiveKpis(records).goalsDone}`),
        single ? patientSheet : collectiveTable,
        h('p', { class: 'print-note' }, 'Rapport créé sur l’appareil avec Kalimati. Données pseudonymisées, rien n’a été envoyé sur internet.')));
    // Lot AL (A07-19, A07-20) : aucune autre feuille restée dans la page ne sort avec celle-ci ; dans l'application des stores,
    // où rien ne s'imprime, la feuille est partagée en fichier.
    void imprimerFeuille(area, { titre: single ? `Fiche de suivi · ${single.code}` : 'Bilan collectif du cabinet' });
  }

  reload().catch((err) => { noter('cabinet_open_failed', err); loadError = `⚠️ Le cabinet n’a pas pu s’ouvrir (${String(err?.message || err).slice(0, 80)}).`; draw(); });
  root.append(cabinetSkeleton());
  return root;
}
