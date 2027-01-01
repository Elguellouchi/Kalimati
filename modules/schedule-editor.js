// schedule-editor.js — « Ma journée », côté parent : éditeur des étapes, voix du parent, assistant étape par étape, feuille à imprimer.
// Lot AL : sorti de ex-schedule.js (plafond de 800 lignes). Un seul appelant : scheduleView.
// Dépendances : util.js, capteurs.js, media.js, speech.js, languages.js, section-i18n.js, schedule-day.js, ecran-arabe.js, impression.js, error-log.js.
// API exportée : creerEditeur, imprimerRoutines.
// État partagé : aucun (chaque écran crée le sien).
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a13.mjs.
import { h, btn } from './util.js';
import { creerMicro, sonGarde } from './capteurs.js';
import { canRecord } from '../media.js';
import { playBlob } from '../speech.js';
import { formatDarijaText } from './languages.js';
import { tx, getActiveLang } from './section-i18n.js';
import { premierSigne } from './schedule-day.js';
import { texteEcran } from './ecran-arabe.js';
import { imprimerFeuille } from './impression.js';
import { PAS_DE_VRAIE_PHOTO } from './sans-vraie-photo.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const TROP_VITE_MS = 600; // un double toucher nerveux ne confirme rien (A08-37)
const VALIDE_MS = 4000;

// env, donné par scheduleView : routine() (celle affichée, à jour), changer(change, { redessiner }) (écrit les étapes),
// ajouter(), remettre(), gestes(id) (petites étapes d'origine), remplacer(step), onglets(avant), redessiner(), terminer(), stepVisual.
export function creerEditeur(env) {
  const micro = creerMicro(); // Lot AL (A13-13) : un seul micro pour tout l'écran
  let voix = null; // { id, key, rec } : l'étape dont la voix est en cours d'enregistrement
  let wizard = null; // v10.38 : { lang, i } pendant l'enregistrement de la voix étape par étape
  // Lot AL (A13-11) : ce qui est tapé est gardé à chaque lettre. Sur iPhone, toucher un bouton ne « valide » pas le champ.
  const tapes = new Map(); // id → { champ: valeur }
  const aVerifier = new Set(); // étapes dont le français vient de changer : la darija et la voix disent peut-être l'ancien texte

  const valider = () => {
    if (!tapes.size) return Promise.resolve();
    const garde = new Map(tapes);
    tapes.clear();
    return env.changer((steps) => steps.map((s) => (garde.has(s.id) ? { ...s, ...garde.get(s.id) } : s)), { redessiner: false });
  };
  const garderVoix = async () => {
    const fin = voix;
    voix = null;
    const blob = sonGarde(await micro.fermer());
    if (!fin) return;
    // Lot AL (A13-14) : un enregistrement vide ne remplace jamais une bonne voix.
    if (!blob) { fin.rec.textContent = 'Rien entendu : recommencez'; fin.rec.classList.remove('recording'); return; }
    aVerifier.delete(fin.id);
    await patch(fin.id, { [fin.key]: blob });
  };
  // Avant toute action : la voix en cours et le texte tapé sont enregistrés d'abord.
  const agir = (action) => async () => { await garderVoix(); await valider(); return action(); };
  const patch = (id, values) => { valider(); return env.changer((steps) => steps.map((s) => (s.id === id ? { ...s, ...values } : s))); };

  // v10.6 (C11) : 2 touchers au lieu d'une boîte système bloquante.
  const enDeuxTouchers = (texte, question, action, cls) => {
    let depuis = 0;
    const b = btn(texte, () => {
      const t = Date.now();
      if (!depuis || t - depuis > VALIDE_MS) {
        depuis = t; b.textContent = question;
        setTimeout(() => { if (depuis === t) { depuis = 0; b.textContent = texte; } }, VALIDE_MS);
        return;
      }
      if (t - depuis < TROP_VITE_MS) return;
      depuis = 0;
      action();
    }, cls);
    return b;
  };

  // Un toucher : le micro s'ouvre. Un autre : la voix est gardée. Un toucher pendant l'ouverture du micro ne fait rien.
  const boutonVoix = (texte, step, key, cls) => {
    const rec = btn(texte, async () => {
      if (micro.ouvert) { await garderVoix(); return; }
      if (micro.occupe) return;
      voix = { id: step.id, key, rec };
      try {
        if (!(await micro.enregistrer())) return;
        rec.textContent = '⏹ Arrêter';
        rec.classList.add('recording');
      } catch (error) {
        voix = null;
        logDiagnostic(LOG_TYPES.JS_RUNTIME, `caught_micro_routine:${error?.name || 'error'}`, { module: 'modules/schedule-editor.js', sev: 'warn' });
        rec.textContent = 'Micro refusé';
      }
    }, cls);
    return rec;
  };

  function voiceButtons(step, lang) {
    const key = lang === 'dr' ? 'audioDr' : 'audioFr';
    const name = lang === 'dr' ? 'Darija' : 'FR';
    if (!canRecord()) return h('span', { class: 'note' }, 'Micro indisponible');
    return h('span', { class: 'voice-btns' }, boutonVoix(`🎙️ Voix ${name}`, step, key, 'ghost tiny'),
      step[key] ? btn('▶', () => playBlob(step[key]), 'ghost tiny') : null,
      // Lot AL (A13-41) : effacer une voix demande deux touchers, comme supprimer une étape.
      step[key] ? enDeuxTouchers('✖', 'Confirmer 🗑 ?', () => patch(step.id, { [key]: null }), 'ghost tiny') : null);
  }

  function stepEditor(step, i) {
    const visuel = h('span', {}, env.stepVisual(step));
    let vue = step; // l'image suit le texte à chaque lettre : son bouton 📷 dépend des mots de l'étape (sans-vraie-photo.js)
    const montrer = (key, v) => { if (vue[key] === v) return; vue = { ...vue, [key]: v }; visuel.replaceChildren(env.stepVisual(vue)); }; // rien de neuf : le bouton reste sous le doigt qui quitte le champ
    const verif = h('p', { class: 'note', role: 'status' }, 'La darija et votre voix disent peut-être encore l’ancien texte : vérifiez-les.');
    const revoir = () => { verif.hidden = !aVerifier.has(step.id); };
    revoir();
    const valeur = (key, v) => (key === 'minutes' ? Math.max(1, Number(v) || 1) : key === 'emoji' ? premierSigne(v) || '⭐' : v);
    const field = (key, label, attrs = {}) => {
      const taper = (e) => tapes.set(step.id, { ...tapes.get(step.id), [key]: valeur(key, e.target.value) });
      return h('label', { class: 'ed-field' }, h('span', {}, label), h('input', { value: step[key] ?? '', ...attrs, oninput: (e) => { taper(e); if (['fr', 'dr', 'ar'].includes(key)) montrer(key, e.target.value); }, onchange: (e) => {
        taper(e);
        // Lot AL (A13-04, A13-33) : le français a changé, la darija et la voix enregistrée non : l'adulte est prévenu.
        if (key === 'fr' && (step.dr || step.ar || step.audioFr || step.audioDr)) aVerifier.add(step.id);
        if (key === 'dr' || key === 'ar') aVerifier.delete(step.id);
        if (key !== 'minutes') montrer(key, valeur(key, e.target.value));
        revoir();
        valider(); // sans redessiner : le clavier reste ouvert et le champ suivant garde son texte
      } }));
    };
    const fraiche = () => env.routine().steps.find((s) => s.id === step.id) || step;
    const gestes = Boolean(step.sub && step.sub.length);
    const origine = step.sub === null ? null : env.gestes(step.id); // null : activité remplacée, les gestes de l'ancienne ne reviennent pas
    return h('div', { class: `ed-step${step.hidden ? ' is-hidden' : ''}` },
      h('div', { class: 'ed-step-head' }, h('span', { class: 'ed-num' }, String(i + 1)), visuel,
        h('div', { class: 'row' },
          btn('🔄 Remplacer par…', agir(() => env.remplacer(fraiche())), 'ghost tiny'),
          btn('↑', agir(() => deplacer(step.id, -1)), 'ghost tiny'), btn('↓', agir(() => deplacer(step.id, 1)), 'ghost tiny'),
          btn(step.hidden ? '🙈 Masquée' : '👁 Visible', agir(() => patch(step.id, { hidden: !step.hidden })), 'ghost tiny'),
          enDeuxTouchers('🗑', 'Confirmer 🗑 ?', agir(() => env.changer((steps) => steps.filter((s) => s.id !== step.id))), 'ghost tiny'))),
      h('div', { class: 'ed-grid' }, field('emoji', 'Image', { maxlength: 24 }), field('fr', 'Français'), field('dr', 'Darija (lettres latines)'),
        field('ar', 'Darija (lettres arabes)', { dir: 'rtl' }), field('minutes', 'Durée (min)', { type: 'number', min: 1, max: 600 })),
      verif,
      // Lot AL (A13-03) : une étape renommée peut garder ou enlever ses petites étapes.
      gestes || origine ? h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: gestes,
        onchange: agir(() => patch(step.id, { sub: gestes ? [] : origine })) }), ` ${tx('smallSteps', getActiveLang())}`) : null,
      h('div', { class: 'row' }, voiceButtons(step, 'fr'), voiceButtons(step, 'dr')));
  }

  const deplacer = (id, d) => env.changer((steps) => {
    const i = steps.findIndex((s) => s.id === id);
    const j = i + d;
    if (i < 0 || j < 0 || j >= steps.length) return steps;
    const copie = [...steps];
    [copie[i], copie[j]] = [copie[j], copie[i]];
    return copie;
  });

  // v10.38 (pépite « Séquences avec voix sécurisante », First Then) : la voix du parent sur chaque étape,
  // enregistrée à la suite, étape par étape. Les voix restent dans le téléphone.
  function voiceWizard(routine) {
    const { steps } = routine;
    const count = (key) => steps.filter((s) => s[key]).length;
    const summary = h('p', { class: 'note voice-summary' }, `🎙️ Votre voix : français ${count('audioFr')}/${steps.length} étapes · darija ${count('audioDr')}/${steps.length} étapes.`);
    if (!canRecord()) return summary;
    const ouvrir = (lang) => agir(() => { wizard = { lang, i: 0 }; env.redessiner(); });
    if (!wizard) {
      return h('div', { class: 'voice-wizard-start' }, summary,
        h('div', { class: 'row wrap' },
          btn('🎙️ Ma voix étape par étape (FR)', ouvrir('fr'), 'ghost tiny'),
          btn('🎙️ Étape par étape (darija)', ouvrir('dr'), 'ghost tiny')));
    }
    const i = Math.min(wizard.i, steps.length - 1);
    const step = steps[i];
    if (!step) { wizard = null; return summary; }
    const key = wizard.lang === 'dr' ? 'audioDr' : 'audioFr';
    const text = wizard.lang === 'dr' ? (formatDarijaText(step) || step.fr) : step.fr;
    // Lot AL (A13-13) : « Suivante » pendant l'enregistrement garde la voix au lieu de la perdre.
    const go = (d) => agir(() => { wizard = { ...wizard, i: Math.max(0, Math.min(steps.length - 1, i + d)) }; env.redessiner(); });
    return h('div', { class: 'voice-wizard card-box' },
      h('p', { class: 'note' }, `Étape ${i + 1} sur ${steps.length} · ${wizard.lang === 'dr' ? 'darija' : 'français'}. Dites la phrase calmement, comme à la maison.`),
      h('div', { class: 'voice-wizard-step' }, env.stepVisual(step, false), h('strong', {}, text), step[key] ? h('span', { class: 'voice-ok' }, '✔ voix enregistrée') : null),
      h('div', { class: 'row wrap center' },
        btn('←', go(-1), 'ghost tiny'), boutonVoix(step[key] ? '🎙️ Refaire' : '🎙️ Enregistrer', step, key, 'primary'),
        step[key] ? btn('▶ Écouter', () => playBlob(step[key]), 'ghost tiny') : null,
        i < steps.length - 1 ? btn('Suivante →', go(1), 'ghost') : btn('✔ Fini', agir(() => { wizard = null; env.redessiner(); }), 'ghost')),
      summary);
  }

  return {
    valider,
    // Le micro s'éteint (la voix d'avant reste), le texte tapé est gardé.
    couper() { voix = null; valider(); return micro.fermer(); },
    // Écran quitté ou cadenas refermé.
    fermer() { this.couper(); wizard = null; aVerifier.clear(); },
    vue() {
      const routine = env.routine();
      return h('div', { class: 'sched-wrap editor' },
        h('div', { class: 'row' }, btn('✔ Terminé', agir(() => { wizard = null; aVerifier.clear(); env.terminer(); }), 'primary'),
          enDeuxTouchers('↺ Remettre le tableau d’origine', 'Toucher encore : cette routine reprend ses étapes d’origine (vos voix et vos photos restent)', agir(env.remettre), 'ghost tiny')),
        env.onglets(agir),
        voiceWizard(routine),
        h('p', { class: 'note' }, '📷 sur l’image : mettre une vraie photo (son lit, son tapis de prière, sa brosse à dents). 🎙️ : enregistrer votre voix.'),
        h('p', { class: 'note' }, PAS_DE_VRAIE_PHOTO),
        h('div', { class: 'ed-steps' }, routine.steps.map(stepEditor)),
        btn('➕ Ajouter une étape', agir(env.ajouter), 'primary'));
    },
  };
}

// Fiche imprimable fidèle au tableau plastifié : deux colonnes, ronds vides à cocher au feutre.
// Lot AL (A13-39) : la feuille montre la routine choisie, avec la darija dans l'écriture choisie par le parent.
// Lot AL (A09-36, A08-61) : l'outil commun attend les images, retire la feuille après coup, et la partage en fichier dans l'application des stores.
// `envoi` : titre du partage (objet d'un e-mail) ; sans prénom, comme un nom de fichier (11.07, réponse 71).
export function imprimerRoutines(routines, titre, stepVisual, envoi = titre) {
  const colonne = (routine) => h('div', { class: 'ps-col' }, h('h2', {}, `${routine.emoji} ${routine.title.toUpperCase()}`),
    routine.steps.filter((s) => !s.hidden).map((s, i) => h('div', { class: 'ps-row' }, h('span', { class: 'ps-num' }, String(i + 1)),
      stepVisual(s, false), h('span', { class: 'ps-label' }, s.fr, h('small', {}, formatDarijaText(s))), h('span', { class: 'ps-circle' }))));
  const area = h('div', { class: 'print-area routine-print' }, h('div', { class: 'print-sheet routine-sheet' },
    h('h1', {}, titre), h('div', { class: 'ps-cols' }, routines.map(colonne))));
  return imprimerFeuille(area, { titre: texteEcran(envoi) });
}
