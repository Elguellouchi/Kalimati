// schedule-changements.js — « Ma journée », côté parent : remplacer une étape, annoncer un imprévu.
// Lot AL : sorti de ex-schedule.js (plafond de 800 lignes). Un seul appelant : scheduleView.
// Dépendances : util.js, speech.js, schedule-day.js, schedule-langues.js.
// API exportée : STEP_REPLACEMENTS, creerChangements.
// État partagé : aucun.
// Journal erreurs : aucun ici (les écritures passent par scheduleView, qui les note).
// Tests : tools/test-lot-al-a13.mjs.
import { h, btn, uid } from './util.js';
import { speak, noterEtapesDuParent } from '../speech.js';
import { remplacerEtape, cleActivite, premierSigne } from './schedule-day.js';
import { phraseJournee, texteEtape } from './schedule-langues.js';

// Imprévus proposés par le bouton « 🔀 Changement / Surprise » (A.6 : flexibilité).
const SURPRISES = [
  ['🚗', 'Sortie en voiture', 'Nkhrjou f tomobil', 'نخرجو فالطوموبيل', 20], ['🧕', 'Visite à la famille', 'Nzouro l3a2ila', 'نزورو العائلة', 60],
  ['🩺', 'Rendez-vous chez le docteur', 'Nemchi l tbib', 'نمشي للطبيب', 45], ['🛒', 'Faire les courses', 'Ntqdaw', 'نتقداو', 30],
  ['🎉', 'Une fête', 'L 7efla', 'الحفلة', 60], ['📞', 'Appel vidéo', 'N3ayto f telephone', 'نعيطو فالتيليفون', 10],
];

// Catalogue de remplacement rapide d'une étape (ex. remplacer « Promenade au bord de la mer » s'il pleut ou si ce n'est pas prévu).
export const STEP_REPLACEMENTS = [
  ['🌳', 'Sortie au parc / jardin', 'Nemchiw l jarda', 'نمشيو للجردة', 45],
  ['🧩', 'Jeu calme / Puzzle à la maison', 'Nl3bou puzzle f dar', 'نلعبو البوزل فالدار', 30],
  ['🎨', 'Dessin, peinture et coloriage', 'Nresmou w nlewwnou', 'نرسمو ونلونو', 30],
  ['👩‍🍳', 'Faire un gâteau / pâtisserie en famille', 'Nsawbo l 7elwa', 'نصاوبو الحلوى', 45],
  ['🧕', 'Visite chez les grands-parents / famille', 'Nzouro l3a2ila', 'نزورو العائلة', 60],
  ['🛒', 'Courses au supermarché (Marjane)', 'Ntqdaw f Marjane', 'نتقداو فمرجان', 45],
  ['🎬', 'Regarder un dessin animé / cinéma', 'Ntferrej f rsoum', 'نتفرج فالرسوم', 45],
  ['🤸‍♀️', 'Sauter au trampoline / bouger', 'Nneqqez f trampoline', 'ننقز فالترامبولين', 25],
  ['🚿', 'Prendre une bonne douche tiède', 'Ndouwech b ma dafi', 'ندوش بما دافي', 15],
  ['💅', 'Couper ses ongles et prendre soin de soi', 'Nqette3 dfari', 'نقطع ضفاري', 10],
  ['🚗', 'Promenade en voiture', 'Ntsaraw f tomobil', 'نتساراو فالطوموبيل', 30],
  ['📖', 'Lire un livre calme sur le canapé', 'Nqra ktab f salon', 'نقرا كتاب فالصالون', 20],
];

const activite = ([emoji, fr, dr, ar, minutes]) => ({ emoji, fr, dr, ar, minutes });

// env, donné par scheduleView : journee() (routine et étapes du jour), faites(routineId), imprevus(), rangerImprevus(liste),
// changerEtapes(change), changerJour(routineId, stepId, patch | null), detacherCoche(routine, step), dialogue, jourPasse, voix.
export function creerChangements(ctx, env) {
  function remplacer(step, onPermanent = null) {
    const { routine } = env.journee();
    let close = () => {};
    let scope = onPermanent ? 'perm' : 'today';
    let fait = false;
    // Lot AL (A13-33) : champs vides, l'ancien texte en gris. Avant, la darija de l'ancienne activité restait sur la nouvelle.
    const customEmoji = h('input', { placeholder: '⭐', maxlength: 24, style: { width: '64px' } });
    const customFr = h('input', { placeholder: step.fr || 'Activité en français (ex. Jeux de société)' });
    const customDr = h('input', { placeholder: step.dr || 'Darija en lettres latines (ex. Nl3eb f dar)' });
    const customAr = h('input', { placeholder: step.ar || 'بالدارجة', dir: 'rtl' });
    const customMin = h('input', { type: 'number', value: String(step.minutes || 30), min: 1, max: 300, style: { width: '80px' } });

    const applyReplacement = async (nouvelle) => {
      if (fait) return; // un double toucher ne remplace pas deux fois
      fait = true;
      close();
      if (env.jourPasse()) return;
      noterEtapesDuParent([nouvelle.fr]);
      const nom = texteEtape(nouvelle, ctx.lang());
      const ailleurs = phraseJournee('remplace', ctx.lang(), { etape: nom });
      if (ailleurs) speak(ailleurs, { lang: ctx.lang() });
      else speak(ctx.lang() === 'ar' ? `اليوم سنفعل: ${nom}` : ctx.lang() === 'dr' && nouvelle.ar ? `اليوم غانديرو: ${nouvelle.ar}` : `Aujourd’hui, on remplace par : ${nouvelle.fr}`, { lang: env.voix() });
      await env.detacherCoche(routine, step);
      if (scope === 'perm') {
        await env.changerEtapes((steps) => steps.map((s) => (s.id === step.id ? remplacerEtape(s, nouvelle) : s)));
        await env.changerJour(routine.id, step.id, null); // le remplacement du jour, s'il y en avait un, laisse la place
      } else await env.changerJour(routine.id, step.id, { step: nouvelle });
    };

    const scopeBar = onPermanent ? null : h('div', { class: 'seg' },
      btn('📅 Juste pour aujourd’hui', () => { scope = 'today'; scopeBar.children[0].classList.add('active'); scopeBar.children[1].classList.remove('active'); }, 'active'),
      btn('📌 Toujours dans cette routine', () => { scope = 'perm'; scopeBar.children[1].classList.add('active'); scopeBar.children[0].classList.remove('active'); }, ''));

    close = env.dialogue(`🔄 Remplacer « ${texteEtape(step, ctx.lang())} »`,
      h('p', { class: 'note' }, 'Si une activité n’est pas possible (ex. météo, imprévu), remplacez-la à l’avance pour éviter toute frustration à l’enfant.'),
      scopeBar,
      h('h4', {}, '1. Choisir une activité prête en 1 clic :'),
      h('div', { class: 'choices', style: { '--cols': 2 } }, STEP_REPLACEMENTS.map(activite).map((one) =>
        h('button', { type: 'button', class: 'choice', onclick: () => applyReplacement(one) },
          h('span', { class: 'emoji' }, one.emoji), h('span', { class: 'label' }, texteEtape(one, ctx.lang()))))),
      h('h4', {}, '2. Ou écrire votre propre activité :'),
      h('div', { class: 'ed-grid' },
        h('label', { class: 'ed-field' }, h('span', {}, 'Émoji'), customEmoji),
        h('label', { class: 'ed-field' }, h('span', {}, 'Français'), customFr),
        h('label', { class: 'ed-field' }, h('span', {}, 'Darija (latin)'), customDr),
        h('label', { class: 'ed-field' }, h('span', {}, 'Darija (arabe)'), customAr),
        h('label', { class: 'ed-field' }, h('span', {}, 'Durée (min)'), customMin)),
      btn('✅ Valider cette activité personnalisée', () => {
        const [dr, ar] = [customDr.value.trim(), customAr.value.trim()];
        const fr = customFr.value.trim() || ar || dr;
        if (!fr) return;
        const meme = fr === step.fr; // seule la durée ou l'image change : la darija reste
        applyReplacement({ emoji: premierSigne(customEmoji.value) || (meme && step.emoji) || '⭐', fr, dr: dr || (meme ? step.dr : ''), ar: ar || (meme ? step.ar : ''), minutes: Math.max(1, Number(customMin.value) || 20) });
      }, 'primary'));
  }

  // Lot AL (A13-36) : chaque imprévu s'ajoute aux précédents. Lot AL (A13-34) : le bouton porte le mot de la carte, qui est aussi le mot dit.
  function imprevu() {
    const { routine } = env.journee();
    let close = () => {};
    let fait = false;
    const choose = async (one) => {
      if (fait) return;
      fait = true;
      close();
      if (env.jourPasse()) return;
      const nom = texteEtape(one, ctx.lang());
      const ailleurs = phraseJournee('changement', ctx.lang(), { etape: nom });
      if (ailleurs) speak(ailleurs, { lang: ctx.lang() });
      else speak(ctx.lang() === 'ar' ? `تغيير! الآن: ${nom}` : ctx.lang() === 'dr' ? `تبديل! دابا ${one.ar}` : `Changement ! Maintenant : ${one.fr}`, { lang: env.voix() });
      const { steps } = env.journee();
      const done = env.faites(routine.id);
      const open = steps.findIndex((s) => !s.annulled && !done.has(s.id));
      const step = { id: uid('surprise'), ...one, hidden: false, surprise: true, photo: cleActivite(one.fr) };
      await env.rangerImprevus([...env.imprevus(), { routineId: routine.id, at: open < 0 ? steps.length : open, step }]);
    };
    close = env.dialogue('🔀 Un changement aujourd’hui',
      h('p', { class: 'note' }, 'L’imprévu s’ajoute avant la prochaine étape. Montrez-le à l’enfant pour la préparer.'),
      h('div', { class: 'choices', style: { '--cols': 2 } }, SURPRISES.map(activite).map((one) => h('button', { type: 'button', class: 'choice', onclick: () => choose(one) },
        h('span', { class: 'emoji' }, one.emoji), h('span', { class: 'label' }, texteEtape(one, ctx.lang()))))),
      env.imprevus().map((x) => h('div', { class: 'row' }, h('span', {}, `${x.step.emoji} ${texteEtape(x.step, ctx.lang())}`),
        btn('Retirer le changement du jour', () => { close(); if (!env.jourPasse()) env.rangerImprevus(env.imprevus().filter((y) => y !== x)); }, 'ghost'))));
  }

  return { remplacer, imprevu };
}
