// cabinet-plan-ajout.js — Lot AM (v11.08) : dans le plan pour la famille, ce que le psychologue ou l'orthophoniste ajoute aux objectifs et aux fiches conseils.
// Dépendances : util.js, plan-pro.js, fiche-detail.js, mots-connus.js, error-log.js.
// API exportée : ajoutDuPlan.
// État partagé : aucun (le panneau du plan garde les choix, plan-draft.js les range).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (table des mots illisible).
// Tests : tools/test-lot-am.mjs, tools/e2e/lot-am-espaces.spec.mjs.
// Aucun champ libre envoyé : des choix dans des listes fermées. La case de recherche sert à trouver un mot, son texte ne part pas.
import { h, dayKey } from './util.js';
import { AIDES_APRES, AIDES_AVANT, FOIS, JOURS_OBSERVES, MAX_AIDES, MAX_MOTS, MESSAGES, MINUTES, REVOIR_SEMAINES, planProT } from './plan-pro.js';
import { COMPORTEMENTS, PLACES_SON, SONS, decaler } from './fiche-detail.js';
import { chargerMotsConnus, nomDuMot } from './mots-connus.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const texte = (cle) => planProT(cle);
const majuscule = (phrase) => phrase.charAt(0).toUpperCase() + phrase.slice(1);
const plat = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
// Premiers mots proposés : ceux qui servent partout, avant toute recherche.
const MOTS_UTILES = ['c-base-encore', 'c-base-fini', 'c-base-aide-moi', 'c-base-je-veux', 'c-base-non', 'c-actions-regarder', 'c-actions-ouvrir', 'c-actions-donner', 'c-decrire-grand', 'c-decrire-dans'];

function liste(label, options, valeur, choisir) {
  const select = h('select', { onchange: () => choisir(select.value) }, options.map(([id, nom]) => h('option', { value: String(id) }, nom)));
  select.value = String(valeur ?? '');
  return h('label', { class: 'field' }, h('span', {}, label), select);
}

function cases(titre, ids, prefixe, choisies, changer) {
  const plein = choisies.length >= MAX_AIDES;
  return h('div', { class: 'esp-cases', role: 'group', 'aria-label': titre },
    h('p', { class: 'esp-cases-titre' }, titre),
    h('div', { class: 'row wrap' }, ids.map((id) => {
      const oui = choisies.includes(id);
      return h('button', {
        type: 'button', class: 'esp-case', 'data-id': id, 'aria-pressed': String(oui), disabled: plein && !oui,
        onclick: () => changer(oui ? choisies.filter((un) => un !== id) : [...choisies, id]),
      }, majuscule(texte(`${prefixe}_${id}`)));
    })));
}

const choixRevoir = (pro, changer) => {
  const options = [['', 'Sans date'], ...REVOIR_SEMAINES.map((n) => [n, `Dans ${n} semaines`])];
  const jour = pro.revoir;
  if (jour) options.splice(1, 0, ['garde', `Fixé au ${jour.slice(8)}/${jour.slice(5, 7)}`]);
  return liste('Refaire le point', options, jour ? 'garde' : '', (value) => {
    if (value !== 'garde') changer({ revoir: value ? decaler(dayKey(), 7 * Number(value)) : undefined });
  });
};

function ajoutPsy(pro, changer) {
  return [
    h('h4', {}, '🧠 Soutien à la maison'),
    liste('Message à apprendre à la place', [['', 'Aucun'], ...MESSAGES.map((id) => [id, texte(`msg_${id}`)])], pro.message, (message) => changer({ message: message || undefined })),
    h('p', { class: 'note' }, 'Deux aides au plus avant, deux au plus pendant : un plan court se fait mieux.'),
    cases('Avant', AIDES_AVANT, 'av', pro.avant || [], (avant) => changer({ avant })),
    cases('Pendant et après', AIDES_APRES, 'ap', pro.apres || [], (apres) => changer({ apres })),
    liste('À noter dans le journal pendant 14 jours', [['', 'Rien de particulier'], ...COMPORTEMENTS.map((id) => [id, majuscule(texte(`obs_${id}`))])], pro.observer, (observer) => changer({ observer: observer || undefined })),
    h('p', { class: 'note' }, `Un seul comportement, ${JOURS_OBSERVES} jours, puis la famille arrête. Noter longtemps fatigue.`),
  ];
}

function motsAMontrer(pro, changer) {
  const choisis = pro.mots || [];
  const box = h('div', { class: 'esp-cases esp-mots', role: 'group', 'aria-label': 'Mots à montrer en parlant' }, h('p', { class: 'note' }, 'Chargement des mots…'));
  chargerMotsConnus().then((connus) => {
    const resultats = h('div', { class: 'row wrap esp-mots-resultats' });
    const chercher = h('input', { type: 'search', autocomplete: 'off', spellcheck: 'false', placeholder: 'Chercher un mot…', 'aria-label': 'Chercher un mot de Kalimati' });
    const bouton = (id, oui) => h('button', {
      type: 'button', class: 'esp-case', 'data-mot': id, 'aria-pressed': String(oui), disabled: !oui && choisis.length >= MAX_MOTS,
      onclick: () => changer({ mots: oui ? choisis.filter((un) => un !== id) : [...choisis, id] }),
    }, nomDuMot(connus, id) || id);
    const montrer = () => {
      const demande = plat(chercher.value);
      const ids = demande
        ? [...connus].filter(([id, mot]) => /^c-/.test(id) && (plat(mot.fr).includes(demande) || plat(mot.dr).includes(demande) || String(mot.ar || '').includes(chercher.value.trim()))).sort((a, b) => a[1].fr.length - b[1].fr.length).slice(0, 12).map(([id]) => id)
        : MOTS_UTILES.filter((id) => connus.has(id));
      const reste = ids.filter((id) => !choisis.includes(id));
      resultats.replaceChildren(...(reste.length ? reste.map((id) => bouton(id, false)) : [h('p', { class: 'note' }, 'Aucun mot trouvé.')]));
    };
    chercher.oninput = montrer;
    montrer();
    box.replaceChildren(
      h('p', { class: 'esp-cases-titre' }, `Mots à montrer en parlant (${choisis.length} sur ${MAX_MOTS})`),
      choisis.length ? h('div', { class: 'row wrap esp-mots-choisis' }, choisis.map((id) => bouton(id, true))) : null,
      chercher, resultats);
  }).catch((error) => {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, `plan_mots_failed:${error?.name || 'error'}`, { module: 'cabinet-plan-ajout.js', sev: 'warn' });
    box.replaceChildren(h('p', { class: 'note' }, 'La liste des mots n’a pas pu s’ouvrir. Rouvrez le dossier.'));
  });
  return box;
}

function ajoutOrtho(pro, changer) {
  const son = pro.son || null;
  const changerSon = (morceau) => changer({ son: { son: SONS[0], place: 'debut', fois: 3, min: 5, ...son, ...morceau } });
  return [
    h('h4', {}, '🗣️ Exercice à la maison'),
    motsAMontrer(pro, changer),
    liste('Son à travailler', [['', 'Aucun'], ...SONS.map((un) => [un, un])], son?.son, (un) => (un ? changerSon({ son: un }) : changer({ son: undefined }))),
    son ? h('div', { class: 'esp-choix-grille' },
      liste('Place du son', PLACES_SON.map((id) => [id, majuscule(texte(`place_${id}`))]), son.place, (place) => changerSon({ place })),
      liste('Fois par semaine', FOIS.map((n) => [n, String(n)]), son.fois, (fois) => changerSon({ fois: Number(fois) })),
      liste('Minutes', MINUTES.map((n) => [n, String(n)]), son.min, (min) => changerSon({ min: Number(min) }))) : null,
    h('p', { class: 'note' }, 'Trois petites séances par semaine aident plus qu’une longue.'),
  ];
}

// `pro` : les choix de ce professionnel. `changer(morceau)` : le panneau garde le nouveau choix et se redessine.
export function ajoutDuPlan({ role, pro = {}, changer }) {
  return h('div', { class: 'esp-ajout', 'data-role': role },
    ...(role === 'psy' ? ajoutPsy(pro, changer) : ajoutOrtho(pro, changer)),
    choixRevoir(pro, changer));
}
