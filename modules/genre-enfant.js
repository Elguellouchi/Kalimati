// genre-enfant.js — Lot AL (A19-14) : demander « fille ou garçon ? » tant que le parent n'a pas répondu.
// Avant, la question n'était posée nulle part au départ : un garçon entendait « Je suis contente », « أنا فرحانة ».
// Sans réponse, rien ne change pour les familles déjà installées (accords au féminin, comme avant).
// Dépendances : morphology.js, languages.js, util.js, error-log.js.
// API exportée : questionGenre (et childGenderKnown, getChildGender, setChildGender de morphology.js).
// État partagé : aucun ; réglage « childGender » écrit par setChildGender.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (child_gender_save_failed).
// Tests : tools/test-lot-al-a19.mjs.
import { childGenderKnown, getChildGender, setChildGender } from './morphology.js';
import { getDarijaScript } from './languages.js';
import { h } from './util.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
export { childGenderKnown, getChildGender, setChildGender };

const TEXTES = {
  fr: { question: 'Votre enfant est une fille ou un garçon ?', girl: 'Une fille', boy: 'Un garçon', note: 'Pour dire « contente » ou « content ».', fait: 'Accords mis à jour ✅', rate: 'Pas enregistré. Réessayez.' },
  dr: { question: 'بنت ولا ولد؟', girl: 'بنت', boy: 'ولد', note: 'باش نقولو « فرحانة » ولا « فرحان ».', fait: 'صافي ✅', rate: 'ما تسجلش. عاودو جربو.' },
  ar: { question: 'هل طفلكم بنت أم ولد؟', girl: 'بنت', boy: 'ولد', note: 'لنقول « سعيدة » أو « سعيد ».', fait: 'تم ✅', rate: 'لم يتم الحفظ. حاولوا مرة أخرى.' },
};

// null si le parent a déjà répondu. Deux boutons ; la réponse vaut tout de suite et se change dans Progrès, « Profil de l'enfant ».
export function questionGenre(lang = 'fr') {
  if (childGenderKnown()) return null;
  const t = TEXTES[lang === 'dr' && getDarijaScript() === 'latin' ? 'fr' : lang] || TEXTES.fr;
  const etat = h('p', { class: 'note', role: 'status' }, t.note);
  const boutons = ['girl', 'boy'].map((genre) => h('button', { type: 'button', class: 'pill-btn', 'aria-pressed': 'false', 'data-genre': genre }, t[genre]));
  for (const bouton of boutons) {
    bouton.onclick = async () => {
      try {
        await setChildGender(bouton.dataset.genre);
        etat.textContent = t.fait;
      } catch (error) {
        etat.textContent = t.rate;
        logDiagnostic(LOG_TYPES.JS_RUNTIME, `child_gender_save_failed:${error?.name || 'error'}`, { module: 'modules/genre-enfant.js', sev: 'warn' });
      }
      for (const b of boutons) {
        const choisi = childGenderKnown() && b.dataset.genre === getChildGender();
        b.classList.toggle('on', choisi);
        b.setAttribute('aria-pressed', String(choisi));
      }
    };
  }
  return h('section', { class: 'card-box question-genre' }, h('p', {}, t.question), h('div', { class: 'row wrap' }, boutons), etat);
}
