// ortho-path.js — La voix (ou le souffle) de l'enfant gonfle un ballon à l'écran.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, speech.js, media.js, capteurs.js, contenu-arabe.js, word-lang.js, ortho-path-data.js, error-log.js.
// API exportée : orthoPathWorkshop, PATH_STEPS, cleanPath, isOpen, nextBalloon.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-ortho-path.mjs, tools/test-lot-al-a21.mjs.
// v10.38 (pépites « Parcours gamifié » Maharat Tifl et « Feedback gamifié » Stug) :
// un chemin en 5 étapes, du souffle aux mots : 1 souffle, 2 voix longue, 3 voyelles, 4 syllabes, 5 petits mots.
// La voix (ou le souffle) de l'enfant gonfle un ballon à l'écran. Le micro sert seulement à mesurer le volume
// pendant l'exercice : rien n'est enregistré, rien n'est envoyé. Sans micro, l'adulte gonfle le ballon d'un toucher.
// L'étape suivante s'ouvre quand l'adulte note « Réussi » 3 fois (rien n'est jamais bloqué pour l'adulte).
import { inArabic, pickContent, PATH_TARGETS_AR, SOUFFLE_AR } from './contenu-arabe.js';
import * as db from '../db.js';
import { h, btn, sleep } from './util.js';
import { speak, stopSpeaking } from '../speech.js';
import { playClap } from '../media.js';
import { creerMicro } from './capteurs.js';
import { spokenWord } from './word-lang.js';
import { PATH_SETTING_KEY, WINS_TO_OPEN, PATH_STEPS, IMAGE_MS, cleanPath, isOpen, nextBalloon } from './ortho-path-data.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

export { PATH_STEPS, cleanPath, isOpen, nextBalloon };

const ECOUTE_MS = 15000;
const SILENCE_MS = 200; // la voix du modèle finit de sortir avant que le micro écoute (A21-16)
const REPOS_NOTE_MS = 600; // un double toucher nerveux ne compte pas deux réussites (A21-27)
const noterPanne = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'modules/ortho-path.js', sev: 'warn' });

export function orthoPathWorkshop(ctx) {
  const lang = ctx.lang || 'fr';
  let path = cleanPath(null);
  let stepIndex = 0; let targetIndex = 0; let size = 0;
  // Lot AL (A21-04, A21-15) : un seul micro, et chaque écoute a son numéro. `couper` change le numéro : l'ancienne écoute,
  // sa minuterie et une demande de micro encore en attente ne peuvent plus rien faire.
  const micro = creerMicro();
  let tour = 0; let raf = 0; let limite = 0; let demande = false; let note = false; let ferme = false;
  const root = h('div', { class: 'stack ortho-path' });
  const couper = async () => {
    tour += 1;
    cancelAnimationFrame(raf);
    clearTimeout(limite);
    try { await micro.fermer(); } catch (error) { noterPanne('ortho_path_mic_close_failed', error); }
  };
  ctx.onCleanup(() => { ferme = true; couper(); stopSpeaking(); });

  function draw() {
    const step = PATH_STEPS[stepIndex];
    const targets = pickContent(step.targets, (lang === 'ar' && step.id === 'souffle' ? SOUFFLE_AR : PATH_TARGETS_AR[step.id]) || step.targets); // Lot AE
    const target = targets[targetIndex % targets.length];
    const map = h('div', { class: 'path-map', role: 'list', 'aria-label': 'Les 5 étapes' }, PATH_STEPS.map((s, i) => {
      const open = isOpen(path, i);
      const wins = path.wins[s.id] || 0;
      return h('button', { type: 'button', role: 'listitem', class: `path-stop${i === stepIndex ? ' here' : ''}${open ? '' : ' locked'}`, 'aria-label': `${s.title}${open ? '' : ' (pas encore ouverte)'} : ${Math.min(wins, WINS_TO_OPEN)} sur ${WINS_TO_OPEN}`,
        onclick: () => { stepIndex = i; targetIndex = 0; size = 0; couper(); draw(); } },
      h('span', { class: 'path-emoji', 'aria-hidden': 'true' }, open ? s.emoji : '🔒'), h('span', { class: 'path-name' }, s.title),
      h('span', { class: 'path-stars', 'aria-hidden': 'true' }, '⭐'.repeat(Math.min(wins, WINS_TO_OPEN)) || '·'));
    }));
    const balloon = h('div', { class: 'balloon-wrap', 'aria-hidden': 'true' },
      h('div', { class: 'balloon', style: { transform: `scale(${0.35 + size * 0.85})` } }, h('span', {}, target[2])), h('div', { class: 'balloon-string' }));
    const gauge = h('div', { class: 'balloon-gauge', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(size * 100)), 'aria-label': 'Ballon' },
      h('div', { style: { width: `${Math.round(size * 100)}%` } }));
    const status = h('p', { class: 'note', 'aria-live': 'polite' }, isOpen(path, stepIndex) ? step.hint : 'Cette étape s’ouvrira après 3 réussites à l’étape d’avant. L’adulte peut quand même l’essayer.');
    const setSize = (v) => {
      size = v;
      balloon.firstChild.style.transform = `scale(${0.35 + size * 0.85})`;
      gauge.firstChild.style.width = `${Math.round(size * 100)}%`;
      gauge.setAttribute('aria-valuenow', String(Math.round(size * 100)));
      if (size >= 1 && !balloon.classList.contains('full')) { balloon.classList.add('full'); status.textContent = '🎉 Le ballon est plein, bravo !'; couper(); playClap(); }
    };
    const listen = async () => {
      if (demande) return; // le téléphone n'a pas encore répondu au premier toucher
      demande = true;
      try {
        await couper();
        stopSpeaking();
        balloon.classList.remove('full');
        setSize(0);
        const moi = tour;
        await sleep(SILENCE_MS);
        let level = 0;
        if (moi !== tour || !await micro.ecouter({ onLevel: (l) => { level = l; } }) || moi !== tour) return;
        status.textContent = step.mode === 'breath' ? '🌬️ Souffle !' : '🗣️ À toi !';
        const seuil = step.mode === 'breath' ? 0.08 : 0.12;
        let avant = performance.now();
        const tick = () => {
          if (moi !== tour) return;
          const maintenant = performance.now();
          const dt = Math.min(4, Math.max(0, (maintenant - avant) / IMAGE_MS));
          avant = maintenant;
          setSize(nextBalloon(size, level, seuil, dt));
          if (moi === tour && size < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        limite = setTimeout(() => { couper(); if (size < 1) status.textContent = 'Le micro s’est arrêté. On réessaie ?'; }, ECOUTE_MS);
      } catch (error) {
        noterPanne('ortho_path_mic_failed', error);
        status.textContent = 'Micro non disponible : l’adulte touche « Gonfler » quand l’enfant souffle ou parle.';
      } finally { demande = false; }
    };
    // Lot AD : en darija, un mot du lexique (« pain » → « خبز ») est dit en darija par la voix arabe. Lot AE : en darija et en
    // arabe, les sons et les syllabes viennent de PATH_TARGETS_AR et sont dits par la voix arabe ; ailleurs, par la voix française.
    const model = async () => {
      await couper(); // sinon le micro entend le téléphone et le ballon grandit sans l'enfant (A21-16)
      if (ferme) return;
      status.textContent = step.hint;
      stopSpeaking();
      const said = lang === 'dr' ? spokenWord(target[0], 'dr') : null;
      if (said && said.translated) speak(said.text, { lang: 'ar', rate: 0.7 });
      else speak(target[1], { lang: inArabic() ? 'ar' : 'fr', rate: 0.7 });
    };
    // Lot AL (A21-05) : la réussite s'ajoute au parcours gardé dans le téléphone, relu dans la même écriture. Si la lecture ou
    // l'écriture rate, rien n'est changé et l'adulte le sait : les étapes ouvertes ne se referment plus.
    const compter = async () => {
      const garde = await db.updateSetting(PATH_SETTING_KEY, (ancien) => {
        const { wins } = cleanPath(ancien);
        return { ...(ancien && typeof ancien === 'object' ? ancien : {}), wins: { ...wins, [step.id]: Math.min(99, wins[step.id] + 1) } };
      });
      path = cleanPath(garde);
    };
    const rate = async (ok) => {
      if (note) return;
      note = true;
      try {
        await couper();
        if (ok) {
          try { await compter(); } catch (error) {
            noterPanne('ortho_path_save_failed', error);
            status.textContent = 'Pas enregistré. Réessayez.';
            return;
          }
          if (!ferme) playClap();
        }
        try {
          const { logOrtho } = await import('./ex-ortho.js');
          await logOrtho({ protocol: 'path', target: `${step.id}:${target[0]}`, result: ok ? 'exact' : 'fail', step: stepIndex + 1 });
        } catch (error) {
          noterPanne('ortho_path_log_failed', error);
          if (!ok) { status.textContent = 'Pas enregistré. Réessayez.'; return; }
        }
        targetIndex += 1; size = 0;
        const opened = ok && stepIndex + 1 < PATH_STEPS.length && (path.wins[step.id] === WINS_TO_OPEN);
        draw();
        if (opened) root.querySelector('.note[aria-live]').textContent = `🔓 L’étape « ${PATH_STEPS[stepIndex + 1].title} » est ouverte !`;
      } finally { setTimeout(() => { note = false; }, REPOS_NOTE_MS); }
    };
    root.replaceChildren(map,
      h('div', { class: 'path-target' }, h('span', { class: 'path-target-emoji', 'aria-hidden': 'true' }, target[2]), h('strong', {}, target[0])),
      balloon, gauge, status,
      h('div', { class: 'row wrap center' },
        step.mode === 'voice' ? btn('👂 Écouter le modèle', model, 'ghost') : null,
        btn(step.mode === 'breath' ? '🌬️ Souffler' : '🎤 À toi', listen, 'primary'),
        btn('🎈 Gonfler', () => setSize(Math.min(1, size + 0.25)), 'ghost')),
      h('div', { class: 'row wrap center' }, h('span', { class: 'note' }, 'L’adulte note :'),
        btn('✅ Réussi', () => rate(true), 'ghost'), btn('🌱 Pas encore', () => rate(false), 'ghost')));
  }

  draw();
  db.getSetting(PATH_SETTING_KEY).then((v) => {
    path = cleanPath(v);
    if (!demande && !micro.ouvert && !note) draw(); // une écoute déjà commencée n'est pas coupée ; le dessin suivant sera à jour
  }).catch((error) => {
    noterPanne('ortho_path_read_failed', error);
    root.querySelector('.note[aria-live]').textContent = 'Le parcours ne peut pas être lu pour le moment. Rouvrez l’écran dans un instant.';
  });
  return root;
}
