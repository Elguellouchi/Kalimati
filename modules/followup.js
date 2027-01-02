// followup.js — Fiche de suivi pour le thérapeute : construite uniquement sur ce téléphone, sur toucher explicite.
// v10.62 : en-tête LCode-20 ajouté (Lot 17). v11.09 (Lot AM) : la famille choisit pour qui est la fiche ; chacun reçoit le détail utile à son métier.
// Dépendances : db.js, util.js, aba.js, progress.js, spaces.js, atec.js, backup.js, brief-data.js, followup-schema.js, essais-comptes.js, anciennes-notes.js, fiche-famille.js, mots-connus.js, error-log.js.
// API exportée : getFollowupCode, getTherapistCode, setTherapistCode, cardCode, buildFollowupCard, followupFileName, followupFile, readFollowupFile, codeProblem, CODE_INTERDIT, followupShareBox.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (un code par panne, jamais un code de dossier).
// Tests : tools/test-lot-al-a17.mjs, tools/test-cabinet.mjs.
// Fiche de suivi pour le thérapeute : construite uniquement sur ce téléphone, sur toucher explicite.
// La fiche contient des scores, des codes de rôle (psy, parents, teacher, avs), des dates de jour, et le résumé
// 60 secondes : comptes du carnet sur 28 jours, dates des changements, objectifs de la période, fiches conseils.
// Aucun prénom, aucune photo, aucune voix, aucun texte libre, aucune date de naissance.
import * as db from '../db.js';
import { h, btn, dayKey, addDays } from './util.js';
import { profile } from './aba.js';
import { evaluate } from './progress.js';
import { dansUnTaux } from './essais-comptes.js';
import { objectifsAnciens } from './anciennes-notes.js';
import { evaluateAll } from './spaces.js';
import { getAtecHistory } from './atec.js';
import { deliverBackup } from '../backup.js';
import { activityDaysOf as sharedActivityDaysOf, buildBrief } from './brief-data.js';
import { CARNET_KEY } from './carnet.js';
import { FOCUS_KEY, PINNED_KEY } from './focus-goals.js';
import {
  FOLLOWUP_KIND, FOLLOWUP_VERSION, CODE_RE, ageBandOf, normalizeFollowup, newFollowupCode, parseFollowupText, percentOf, echangesSeuls,
} from './followup-schema.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { texteEcran } from './ecran-arabe.js';
import { lignesDonne } from './fichier-donne.js'; // Lot 1 (1.f)
import { montrerLignes } from './fichier-recu.js';
import { FICHE_POUR_KEY, FICHE_MOTS_KEY, lirePourQui, detailsPourLaFiche } from './fiche-famille.js';
import { msg } from './messages-adultes.js'; // Lot 1 (1.a)
import { chargerMotsConnus, nomDuMot } from './mots-connus.js';

const warn = (code, error, sev = 'warn') => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'modules/followup.js', sev });

const CODE_KEY = 'followupCode';
const THERAPIST_CODE_KEY = 'followupTherapistCode';

export async function getFollowupCode() {
  const saved = await db.getSetting(CODE_KEY);
  if (CODE_RE.test(saved || '')) return saved;
  // Lot AL (A17-16) : le résumé et la fiche demandent le code en même temps. Lire et écrire d'un bloc : un seul code naît.
  let code = '';
  await db.updateSetting(CODE_KEY, (kept) => {
    if (CODE_RE.test(kept || '')) { code = kept; return undefined; }
    code = newFollowupCode();
    return code;
  });
  return code;
}

export async function getTherapistCode() {
  const saved = await db.getSetting(THERAPIST_CODE_KEY);
  return CODE_RE.test(saved || '') ? saved : '';
}

export async function setTherapistCode(value) {
  const code = String(value || '').trim().toUpperCase();
  if (!code) {
    await db.deleteSetting(THERAPIST_CODE_KEY);
    return '';
  }
  if (!CODE_RE.test(code)) throw new Error('Code invalide (exemple : KALI-7Q4M).');
  await db.setSetting(THERAPIST_CODE_KEY, code);
  return code;
}

// Lot AL (A17-15) : le code écrit sur la fiche ET sur la feuille imprimée : celui du thérapeute s'il en a donné un.
export async function cardCode() {
  return (await getTherapistCode()) || getFollowupCode();
}

const groupByRole = (trials, key) => {
  const map = new Map();
  trials.forEach((t) => {
    const id = typeof t[key] === 'string' ? t[key] : null;
    if (!id || !/^[a-z][a-z0-9_-]{0,19}$/.test(id)) return;
    if (!map.has(id)) map.set(id, { id, trials: 0, plus: 0, days: new Set() });
    const row = map.get(id);
    row.trials += 1;
    if (t.result === 'plus') row.plus += 1;
    if (t.day) row.days.add(t.day);
  });
  return [...map.values()].map((row) => ({
    id: row.id, trials: row.trials, autonomy: percentOf(row.plus, row.trials), days: row.days.size,
  })).sort((a, b) => b.trials - a.trials);
};

// Regroupe les essais notés par jour sur les 28 derniers jours, avec autonomie par jour.
function autonomyDaysOf(scored, cutoff28) {
  const byDay = new Map();
  scored.forEach((t) => {
    if (!t.day || t.day < cutoff28) return;
    if (!byDay.has(t.day)) byDay.set(t.day, { day: t.day, trials: 0, plus: 0 });
    const entry = byDay.get(t.day);
    entry.trials += 1;
    if (t.result === 'plus') entry.plus += 1;
  });
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day))
    .map((entry) => ({ day: entry.day, trials: entry.trials, autonomy: percentOf(entry.plus, entry.trials) }));
}

// Jours distincts où une activité a eu lieu (essais, orthophonie, ABC, routines).
// Lot X (L X-09) : une seule définition, partagée avec brief-data.js.
export function activityDaysOf(all, orthoLogs, abcLogs, scheduleLogs) {
  return sharedActivityDaysOf(all, orthoLogs, abcLogs, scheduleLogs);
}

function promptsOf(scored) {
  const prompts = {};
  scored.forEach((t) => { if (t.prompt) prompts[t.prompt] = (prompts[t.prompt] || 0) + 1; });
  return prompts;
}

function goalsOf(evaluated) {
  const goals = [];
  const anciens = objectifsAnciens(evaluated?.all); // n° 707 : le professionnel lit la même phrase que la famille. Facultatif : une version d'avant l'ignore.
  for (const goal of evaluated?.results ? [...evaluated.results.entries()] : []) {
    const [id, result] = goal;
    if (!result || (result.count === 0 && result.status === 'todo')) continue;
    // 11.07 (réponse 48) : la date d'atteinte et « à consolider » vont aussi chez le thérapeute.
    goals.push({ id, status: result.status, pct: result.pct, count: result.count, ...(result.day ? { day: result.day } : {}), ...(result.aConsolider ? { consolider: true } : {}), ...(result.sansTaux ? { sansTaux: true } : {}), ...(anciens.has(id) ? { avant: true } : {}) });
  }
  return goals;
}

function routinesSummary(routines) {
  return {
    logs: routines.length,
    autonomous: routines.filter((l) => l.autonomy === 'seule').length,
    reminded: routines.filter((l) => l.autonomy === 'rappel').length,
    days: new Set(routines.map((l) => l.day)).size,
  };
}

function atecSummary(atecLatest, atecFirst) {
  return atecLatest && atecLatest.day ? {
    day: atecLatest.day,
    total: atecLatest.total,
    baseline: atecFirst ? atecFirst.total : null,
  } : null;
}

// `pour` : psy, ortho ou deux (Lot AM). Sans ce choix, la fiche ne porte que les chiffres généraux, comme avant la 11.09.
export async function buildFollowupCard({ pour = null, avecMots = true } = {}) {
  const [evaluated, abcLogs, orthoLogs, scheduleLogs, atecHistory, code, carnet, focus, pinned] = await Promise.all([
    evaluateAll(),
    db.getAllAbcLogs(),
    db.getAllOrthoLogs(),
    db.getAllScheduleLogs(),
    getAtecHistory(),
    cardCode(),
    // Lot AL (A17-33) : une lecture ratée arrête la préparation ; « 0 moment difficile » ne doit jamais être une panne.
    db.getSetting(CARNET_KEY),
    db.getSetting(FOCUS_KEY),
    db.getSetting(PINNED_KEY),
  ]);
  const day = dayKey();
  const cutoff30 = addDays(day, -29); // aujourd'hui compris : 30 jours
  const cutoff28 = addDays(day, -27);
  const all = evaluated?.all || [];
  const scored = all.filter(dansUnTaux).sort((a, b) => (a.ts || 0) - (b.ts || 0));
  const days = autonomyDaysOf(scored, cutoff28);
  const activityDays = activityDaysOf(all, orthoLogs, abcLogs, scheduleLogs);
  const lastDay = [...activityDays].sort().pop() || null;
  const prompts = promptsOf(scored);

  const routines = scheduleLogs.filter((l) => l.day >= cutoff28 && (l.autonomy === 'seule' || l.autonomy === 'rappel'));
  const mluLogs = orthoLogs.filter((l) => Number.isFinite(Number(l.mlu)) && Number(l.mlu) > 0).slice(-10);
  const atecLatest = atecHistory.length ? atecHistory[atecHistory.length - 1] : null;
  const atecFirst = atecHistory.length > 1 ? atecHistory[0] : null;
  const goals = goalsOf(evaluated);
  const detail = await detailsPourLaFiche({ pour, avecMots, abcLogs, orthoLogs, carnet, day });

  const card = {
    kind: FOLLOWUP_KIND,
    v: FOLLOWUP_VERSION,
    code,
    day,
    ageBand: ageBandOf(profile.age),
    totals: {
      trials: all.length,
      scored: scored.length,
      plus: scored.filter((t) => t.result === 'plus').length,
      prompt: scored.filter((t) => t.result === 'prompt').length,
      minus: scored.filter((t) => t.result === 'minus').length,
      activeDays: activityDays.size,
      lastDay,
      sansF3: true, // F.3 ne compte dans aucun taux de cette fiche (followup-schema.js, comparables)
    },
    autonomy: percentOf(scored.filter((t) => t.result === 'plus').length, scored.length),
    goals,
    days,
    intervenants: groupByRole(scored, 'intervenant'),
    environments: groupByRole(scored, 'environment'),
    prompts,
    routines: routinesSummary(routines),
    abc: { total: abcLogs.length, last30: abcLogs.filter((l) => l.day >= cutoff30).length, detail: detail.psy },
    ortho: {
      total: orthoLogs.length,
      last30: orthoLogs.filter((l) => l.day >= cutoff30).length,
      mlu: mluLogs.length ? mluLogs.reduce((sum, l) => sum + Number(l.mlu), 0) / mluLogs.length : null,
      detail: detail.ortho,
    },
    atec: atecSummary(atecLatest, atecFirst),
    // Lot X (L X-08, L X-16) : résumé 60 secondes joint à la fiche (comptes et repères seulement).
    brief: buildBrief({
      trials: all, abcLogs, carnet, focus, pinned,
      goalResults: evaluated?.results || null, day, orthoLogs, scheduleLogs, evaluate,
    }),
  };
  // La fiche est relue par le même validateur que celui du thérapeute.
  return normalizeFollowup(card);
}

export function followupFileName(card) {
  return `kalimati-fiche-${card.code}-${card.day}.json`;
}

export async function followupFile(choix = {}) {
  const card = await buildFollowupCard(choix);
  return { card, file: new File([JSON.stringify(card, null, 2)], followupFileName(card), { type: 'application/json;charset=utf-8' }) };
}

export async function readFollowupFile(file) {
  if (!file) throw new Error('Aucun fichier choisi.');
  return parseFollowupText(await file.text());
}

const CODE_STYLE = { fontFamily: 'ui-monospace, monospace', letterSpacing: '.12em', fontWeight: '800' };

// Lot AL (A17-17) : ce qui manque au code tapé. '' = code vide ou complet.
export function codeProblem(value) {
  if (!value || CODE_RE.test(value)) return '';
  return /^KALI-[A-Z0-9]{4}$/.test(value) ? 'interdit' : 'incomplet';
}
export const CODE_INTERDIT = 'Le code n’utilise jamais les lettres I et O, ni les chiffres 0 et 1. Relisez-le.';
const CODE_NOTES = {
  interdit: `⏳ ${CODE_INTERDIT}`,
  incomplet: '⏳ Code incomplet : KALI- suivi de 4 lettres ou chiffres.',
};

// Lot AM : à qui la fiche est destinée, et ce que ce choix ajoute. Un même code pour l'enfant, quel que soit le professionnel.
const POUR_QUI_TEXTES = [
  ['psy', '🧠 Psychologue', 'Ajoute : les comportements notés, ce qui se passe avant et après, le sommeil et la santé en nombres. Sans les mots de l’enfant.'],
  ['ortho', '🗣️ Orthophoniste', 'Ajoute : les messages de l’enfant et ceux de l’adulte, les mots de Kalimati les plus dits, les sons travaillés. Sans les comportements.'],
  ['deux', '👥 Les deux', 'Ajoute les deux détails. À choisir si la même personne suit le comportement et le langage.'],
];

function choixDuDestinataire(onChange) {
  const etat = { pour: null, avecMots: true };
  const note = h('p', { class: 'note', id: 'fiche-pour-note' });
  const motsBox = h('input', { type: 'checkbox', class: 'fiche-mots', onchange: () => { etat.avecMots = motsBox.checked; void garder(FICHE_MOTS_KEY, etat.avecMots); onChange(); } });
  motsBox.checked = true;
  const mots = h('label', { class: 'check fiche-mots-choix' }, motsBox, h('span', {}, 'Joindre la liste des mots les plus dits'));
  const garder = (cle, valeur) => db.setSetting(cle, valeur).catch((error) => warn('followup_choice_not_saved', error));
  const boutons = POUR_QUI_TEXTES.map(([id, label]) => h('button', { type: 'button', class: 'fiche-pour-btn', 'data-pour': id, onclick: () => { choisir(id); void garder(FICHE_POUR_KEY, id); onChange(); } }, label));
  function choisir(id) {
    etat.pour = id;
    for (const bouton of boutons) bouton.setAttribute('aria-pressed', String(bouton.dataset.pour === id));
    note.textContent = POUR_QUI_TEXTES.find(([un]) => un === id)?.[2] || 'Choisissez une personne : la fiche ne porte que ce qui lui est utile.';
    mots.hidden = !id || id === 'psy';
  }
  choisir(null);
  db.getSettings([FICHE_POUR_KEY, FICHE_MOTS_KEY]).then(([pour, avecMots]) => {
    motsBox.checked = avecMots !== false;
    etat.avecMots = motsBox.checked;
    if (!etat.pour && lirePourQui(pour)) choisir(pour);
  }).catch((error) => warn('followup_choice_read_failed', error));
  const box = h('div', { class: 'fiche-pour', role: 'group', 'aria-label': 'Pour qui est cette fiche ?', 'aria-describedby': 'fiche-pour-note' },
    h('p', { class: 'fiche-pour-titre' }, 'Pour qui est cette fiche ?'), h('div', { class: 'fiche-pour-choix' }, boutons), note, mots);
  return { box, etat, viser: () => boutons[0].focus() };
}

// Les mots joints à la fiche, montrés à la famille avant l'envoi.
async function motsEnvoyes(card) {
  const mots = card.ortho.detail?.mots;
  if (!mots) return null;
  const connus = mots.top.length ? await chargerMotsConnus() : null;
  const noms = mots.top.map(({ id, n }) => { const nom = nomDuMot(connus, id); return nom ? `${nom} (${n})` : null; }).filter(Boolean);
  return h('details', { class: 'fiche-mots-vus' }, h('summary', {}, '👀 Voir les mots envoyés'),
    noms.length ? h('p', {}, noms.join(' · ')) : h('p', {}, 'Aucun mot n’est nommé dans cette fiche.'),
    mots.famille ? h('p', { class: 'note' }, `Mots ajoutés par votre famille : ${mots.famille}. Ils sont comptés, jamais nommés.`) : null);
}

export function followupShareBox() {
  const body = h('div', { class: 'stack' });
  const status = h('p', { class: 'note', role: 'status' });
  const summary = h('p', { class: 'note' });
  const codeInput = h('input', { readonly: true, 'aria-label': 'Code de la fiche', style: CODE_STYLE });
  const copyBtn = h('button', { type: 'button', class: 'btn ghost tiny' }, '📋 Copier');
  const therapistInput = h('input', {
    placeholder: 'KALI-XXXX', maxlength: 9, autocomplete: 'off', spellcheck: 'false',
    'aria-label': 'Code du dossier donné par le thérapeute (facultatif)', style: CODE_STYLE,
  });
  const therapistNote = h('p', { class: 'note' });
  // Lot 1 (1.a) : l'assistant demandait un « code d'invitation Bêta ». Le code d'un thérapeute pouvait y être écrit par erreur : il est proposé ici.
  const dejaLa = h('div', { class: 'code-deja-la' });
  const proposerCode = async () => {
    const code = String((await db.getSetting('activeInviteCode')) || '').toUpperCase();
    if (!CODE_RE.test(code) || code === 'KALI-BETA' || therapistInput.value) return; // « KALI-BETA » : posé par l'assistant quand la case restait vide
    dejaLa.replaceChildren(h('p', { class: 'note' }, msg('code_deja_la', { code })),
      btn(msg('code_utiliser'), () => { therapistInput.value = code; codeTape(); }, 'ghost'));
  };
  const prepareBtn = btn('📦 Préparer la fiche', async () => prepare(), 'primary');
  const sendBtn = btn('📤 Envoyer au thérapeute', async () => send(), 'primary');
  const saveBtn = btn('💾 Enregistrer le fichier', async () => save());
  sendBtn.hidden = true;
  saveBtn.hidden = true;
  let prepared = null;
  let busy = false;
  let codeRead = false; // tant que le code gardé n'est pas relu, une case vide ne veut pas dire « aucun code »

  const vus = h('div', {});
  const invalidate = () => {
    prepared = null;
    vus.replaceChildren();
    sendBtn.hidden = true;
    saveBtn.hidden = true;
    summary.textContent = '';
  };

  const destinataire = choixDuDestinataire(() => { invalidate(); status.textContent = ''; });

  copyBtn.onclick = async () => {
    const code = codeInput.value;
    try {
      await navigator.clipboard.writeText(code);
      status.textContent = '✅ Code copié.';
    } catch (error) {
      warn('followup_copy_refused', error, 'info');
      codeInput.select();
      status.textContent = 'Sélectionnez le code ci-dessus, puis Copier.';
    }
  };

  // La case du haut montre toujours le code que portera la fiche ; rien à copier tant que le code tapé est incomplet.
  const showCode = (code) => { codeInput.value = code; copyBtn.disabled = !code; };
  const refreshCode = async () => {
    try {
      const code = await cardCode();
      if (!codeProblem(therapistInput.value)) showCode(code);
    } catch (error) { warn('followup_code_read_failed', error); }
  };
  const keepCode = async (value) => {
    try {
      await setTherapistCode(value);
      await refreshCode();
    } catch (error) {
      warn('followup_code_not_saved', error);
      therapistNote.textContent = '⚠️ Le code n’a pas pu être gardé dans le téléphone.';
    }
  };

  const codeTape = () => {
    dejaLa.replaceChildren();
    therapistInput.value = therapistInput.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
    invalidate();
    const problem = codeProblem(therapistInput.value);
    if (problem) {
      therapistNote.textContent = CODE_NOTES[problem];
      showCode('');
      return;
    }
    therapistNote.textContent = therapistInput.value
      ? '✅ La fiche utilisera le code donné par le thérapeute.'
      : 'Sans code du thérapeute, la fiche utilise le code de cette famille.';
    void keepCode(therapistInput.value);
  };
  therapistInput.addEventListener('input', codeTape);

  async function prepare() {
    if (busy) return;
    if (codeProblem(therapistInput.value)) { // jamais une fiche sous l'ancien code sans le dire
      status.textContent = 'Le code du thérapeute n’est pas complet : terminez-le ou effacez-le.';
      therapistInput.focus();
      return;
    }
    if (!destinataire.etat.pour) { // Lot AM : la fiche ne part jamais avec un détail que la famille n'a pas choisi
      status.textContent = 'Choisissez d’abord pour qui est la fiche.';
      destinataire.viser();
      return;
    }
    busy = true;
    prepareBtn.disabled = true;
    status.textContent = 'Préparation…';
    try {
      if ((codeRead || therapistInput.value) && therapistInput.value !== await getTherapistCode()) await setTherapistCode(therapistInput.value);
      prepared = await followupFile({ ...destinataire.etat });
      const { card } = prepared;
      vus.replaceChildren(await motsEnvoyes(card) || '');
      const echanges = echangesSeuls(card);
      summary.textContent = echanges ? `✅ Fiche prête : ${card.goals.length} objectif(s), ${echanges} échange${echanges > 1 ? 's' : ''}, tranche d’âge ${card.ageBand || 'non renseignée'}.`
        : `✅ Fiche prête : ${card.goals.length} objectif(s), ${card.totals.scored} essai(s) noté(s), tranche d’âge ${card.ageBand || 'non renseignée'}.`;
      showCode(card.code);
      sendBtn.hidden = false;
      saveBtn.hidden = false;
      status.textContent = 'Touchez « Envoyer au thérapeute » (ou enregistrez le fichier).';
    } catch (err) {
      warn('followup_prepare_failed', err);
      status.textContent = `⚠️ ${err?.message || err}`;
      prepared = null;
    } finally {
      busy = false;
      prepareBtn.disabled = false;
    }
  }

  // Lot AL (A17-18) : dire ce qui s'est vraiment passé : partagée, rangée dans le téléphone, ou annulée.
  async function deliver(button, messages) {
    if (!prepared) return;
    button.disabled = true;
    try {
      const result = await deliverBackup(prepared.file, { title: texteEcran('Fiche Kalimati') });
      // Lot 1 (1.f) : téléchargé, on donne le nom du fichier et où le chercher ; Kalimati ne sait pas où le téléphone l'a mis.
      if (messages[result]) status.textContent = messages[result]; else montrerLignes(status, lignesDonne(prepared.file.name, 'donne_envoyer'));
    } catch (err) {
      warn('followup_deliver_failed', err);
      status.textContent = `⚠️ ${err?.message || err}`;
    } finally {
      button.disabled = false;
    }
  }
  const send = () => deliver(sendBtn, {
    shared: '✅ Fiche partagée.',
    cancelled: 'Envoi annulé. La fiche reste prête.',
  });
  const save = () => deliver(saveBtn, {
    shared: '✅ Fiche partagée.',
    cancelled: 'Enregistrement annulé.',
  });

  body.append(
    h('p', { class: 'note' }, 'Une fiche de suivi pseudonymisée, préparée sur ce téléphone. Le thérapeute la reçoit par fichier ou par le partage du téléphone.'),
    destinataire.box,
    h('div', { class: 'cab-code-row' }, h('div', { class: 'grow' }, h('small', {}, 'Code de la fiche'), codeInput), copyBtn),
    h('p', { class: 'note' }, 'Un seul code pour votre enfant : donnez le même au psychologue et à l’orthophoniste.'),
    h('label', { class: 'field' }, 'Code du dossier de votre enfant (donné par le thérapeute)', therapistInput),
    therapistNote,
    dejaLa,
    h('details', { class: 'cab-privacy' }, h('summary', {}, '🔒 Ce que contient la fiche — et ce qui ne part jamais'),
      h('div', { class: 'stack' },
        h('p', {}, '✅ Contient : tranche d’âge, scores d’autonomie, objectifs travaillés, essais par rôle (psychologue, famille, école/AVS), routines sans aide ou avec rappel, activité orthophonie, journal ABC, dernier score du bilan inspiré de l’ATEC, comptes du carnet des 28 derniers jours (sommeil, santé, repas, école, moments difficiles…), dates des changements notés (santé, école, maison, vacances), objectifs de la période et fiches conseils.'),
        h('p', {}, '🧠 Pour le psychologue, en plus : les comportements du journal ABC en nombres par semaine, ce qui se passe avant et après, et vos réponses sur son plan.'),
        h('p', {}, '🗣️ Pour l’orthophoniste, en plus : le nombre de messages par semaine, les mots de Kalimati les plus dits, les sons travaillés, les mesures de quelques minutes, et vos réponses sur son plan.'),
        h('p', {}, '🚫 Ne contient jamais : prénom, nom, ville, photo, voix, date de naissance, texte libre, cahier de vie. Les notes écrites dans le carnet ne partent pas.'),
        h('p', {}, '🚫 Jamais non plus : l’heure d’un message, une phrase entière, ou un mot que votre famille a ajouté.'),
        h('p', { class: 'note' }, 'La fiche reste un fichier : elle ne part sur internet que si vous choisissez vous-même de l’envoyer. Le code ne révèle aucune identité.'))),
    h('div', { class: 'row wrap' }, prepareBtn, sendBtn, saveBtn),
    summary,
    vus,
    status);

  void refreshCode();
  getTherapistCode().then((code) => {
    codeRead = true;
    if (therapistInput.value) return undefined;
    if (!code) return proposerCode();
    therapistInput.value = code;
    therapistNote.textContent = '✅ La fiche utilisera le code donné par le thérapeute.';
    return undefined;
  }).catch((error) => warn('followup_code_read_failed', error));

  return h('section', { class: 'card-box' },
    h('h3', {}, '🩺 Partage avec le thérapeute (fiche pseudonymisée)'),
    body);
}
