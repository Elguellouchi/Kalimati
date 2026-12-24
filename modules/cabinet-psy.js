// cabinet-psy.js — Lot AM (v11.08) : l'Espace Psy d'un dossier. Ce que la famille a noté sur les comportements, et la lecture du psychologue.
// Dépendances : util.js, cabinet-espaces.js, fiche-detail.js, followup-schema.js, ex-abc.js (mots du journal), error-log.js.
// API exportée : bilanPsy, comportementsTab.
// État partagé : aucun. La lecture du psychologue est rangée dans le dossier (record.pro.lectures), sur cet appareil seulement.
// Journal erreurs : LOG_TYPES.JS_RUNTIME, sans code de dossier.
// Tests : tools/test-lot-am.mjs, tools/e2e/lot-am-espaces.spec.mjs.
// L'application compte ; elle ne dit jamais pourquoi un comportement arrive. Cette lecture appartient au psychologue.
import { h, dayKey } from './util.js';
import { SETTING_EVENTS, ANTECEDENTS, BEHAVIORS, CONSEQUENCES, REPLACEMENTS, FUNCTIONS_SEAT } from './ex-abc.js';
import { MOMENTS, LIEUX } from './fiche-detail.js';
import { shortDay } from './followup-schema.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { barresSemaines, choixGarde, comparaison, essaisPlan, ligneBilan, partieRepliee, pastilles, sansDetail, semaineEnCours } from './cabinet-espaces.js';

const nomDe = (liste, id) => liste.find((item) => item.id === id)?.label || id;
const lignesDe = (liste, comptes, max = 6) => Object.entries(comptes).sort((a, b) => b[1] - a[1]).slice(0, max).map(([id, n]) => [nomDe(liste, id), n]);
const NOMS_MOMENTS = { morning: 'Matin', noon: 'Midi', afternoon: 'Après-midi', evening: 'Soir et nuit' };
const NOMS_FORCE = ['Légère', 'Moyenne', 'Forte', 'Danger']; // les quatre forces du journal ABC
const NOMS_LIEUX = { home: '🏠 Maison', school: '🏫 École', clinic: '🧩 Cabinet' };
const pluriel = (n, un, des) => `${n} ${n > 1 ? des : un}`;

export function duree(secondes) {
  if (secondes === null) return '—';
  const minutes = Math.floor(secondes / 60);
  const reste = Math.round(secondes % 60);
  if (!minutes) return `${reste} sec`;
  return reste ? `${minutes} min ${reste} sec` : `${minutes} min`;
}

// ---------- « En bref », en haut de l'Aperçu ----------
export function bilanPsy(card) {
  const detail = card.abc.detail;
  if (!detail) return null;
  const { maintenant: m, avant: a } = detail;
  return h('dl', { class: 'esp-bilan' },
    ligneBilan('Moments détaillés dans le journal ABC', m.n, m.n ? `sur ${pluriel(m.jours, 'jour', 'jours')}` : '', comparaison(m.n, a.n)),
    ligneBilan('Message utilisé à la place', m.n ? `${m.remplace} fois sur ${m.n}` : '—', '', a.n ? `Les 28 jours d’avant : ${a.remplace} fois sur ${a.n}` : ''),
    ligneBilan('Moments difficiles notés au carnet', m.carnet, '', comparaison(m.carnet, a.carnet)),
    ligneBilan('Nuits difficiles notées', m.nuits, '', comparaison(m.nuits, a.nuits)),
    essaisPlan(detail.plan));
}

// ---------- La lecture du psychologue, choisie par lui ----------
const SURETE = [['', 'Pas encore dit'], ['a_verifier', 'À vérifier'], ['probable', 'Probable'], ['sure', 'Sûre']];
const MOYENS = [['', 'Pas encore choisi'], ['famille', 'Échange avec la famille'], ['observation', 'Observation directe'], ['questionnaire', 'Questionnaire'], ['seance', 'Essai pendant la séance']];
const SANTE = [['', 'Pas encore vue'], ['rien', 'Vue, rien trouvé'], ['medecin', 'À voir avec le médecin']];

function maLecture(record, id, garderPro) {
  const etat = h('p', { class: 'note', role: 'status' });
  const lecture = () => record().pro?.lectures?.[id] || {};
  if (lecture().day) etat.textContent = `Gardé le ${shortDay(lecture().day)} sur cet appareil.`;
  const garder = (champ) => async (valeur) => {
    try {
      await garderPro((pro) => ({ ...pro, lectures: { ...pro.lectures, [id]: { ...pro.lectures?.[id], [champ]: valeur, day: dayKey() } } }));
      etat.textContent = `Gardé le ${shortDay(dayKey())} sur cet appareil.`;
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `lecture_psy_failed:${error?.name || 'error'}`, { module: 'cabinet-psy.js', sev: 'error' });
      etat.textContent = '⚠️ Le choix n’a pas été gardé. Réessayez.';
    }
  };
  const fonctions = [['', 'Pas encore claire'], ...FUNCTIONS_SEAT.map((fn) => [fn.id, fn.label]), ['plusieurs', 'Plusieurs à la fois']];
  return h('div', { class: 'esp-lecture', role: 'group', 'aria-label': 'Ma lecture' },
    h('h4', {}, '✍️ Ma lecture'),
    h('div', { class: 'esp-choix-grille' },
      choixGarde('Il sert surtout à', fonctions, lecture().fonction, garder('fonction')),
      choixGarde('Cette lecture est', SURETE, lecture().surete, garder('surete')),
      choixGarde('D’après', MOYENS, lecture().moyen, garder('moyen')),
      choixGarde('Une cause de santé', SANTE, lecture().sante, garder('sante'))),
    etat);
}

function unComportement(row, record, garderPro, ouvert) {
  const force = row.force.map((n, i) => [NOMS_FORCE[i], n]).filter(([, n]) => n);
  const famille = lignesDe(FUNCTIONS_SEAT, row.famille);
  return h('details', { class: 'card-box esp-comportement', 'data-comportement': row.id, open: ouvert },
    h('summary', { class: 'esp-tete' }, h('h3', {}, nomDe(BEHAVIORS, row.id)), h('strong', { class: 'esp-nombre' }, `${row.n} fois`)),
    h('p', { class: 'note' }, `${row.avantN} fois les 28 jours d’avant : ${comparaison(row.n, row.avantN)}.`),
    row.n ? h('div', { class: 'esp-trois' },
      h('div', {}, h('h4', {}, 'Juste avant'), pastilles(lignesDe(ANTECEDENTS, row.juste))),
      h('div', {}, h('h4', {}, 'Juste après'), pastilles(lignesDe(CONSEQUENCES, row.apres))),
      h('div', {}, h('h4', {}, 'Ce jour-là'), pastilles(lignesDe(SETTING_EVENTS, row.contexte)))) : null,
    row.n ? h('dl', { class: 'esp-bilan' },
      ligneBilan('Durée moyenne', duree(row.duree), row.durees ? `sur ${pluriel(row.durees, 'moment chronométré', 'moments chronométrés')}` : ''),
      ligneBilan('Force', force.length ? force.map(([nom, n]) => `${nom} : ${n}`).join(' · ') : '—'),
      ligneBilan('Message utilisé à la place', lignesDe(REPLACEMENTS, row.remplace).map(([nom, n]) => `${nom} : ${n}`).join(' · ') || 'pas encore observé'),
      famille.length ? ligneBilan('Impression de la famille', famille.map(([nom, n]) => `${nom} : ${n}`).join(' · '), '', 'C’est une impression, pas une conclusion.') : null) : null,
    maLecture(record, row.id, garderPro));
}

export function comportementsTab({ record, card, garderPro }) {
  const detail = card.abc.detail;
  if (!detail) return [sansDetail('psy')];
  const { semaines, comportements, moments, lieux, maintenant: m, avant: a } = detail;
  return [
    h('p', { class: 'note esp-regle' }, 'Ces nombres viennent des notes de la famille, sur 28 jours. Ils décrivent. Ils ne prouvent pas une cause.'),
    semaines.length ? h('section', { class: 'card-box' }, barresSemaines({
      titre: 'Moments difficiles par semaine',
      semaines: semaines.map((row) => row.week),
      series: [{ nom: 'Moments notés', classe: 'b', valeurs: semaines.map((row) => row.n) }, { nom: 'Message utilisé à la place', classe: 'a', valeurs: semaines.map((row) => row.remplace) }],
      reperes: card.brief?.marks || [], enCours: semaineEnCours(card),
    })) : null,
    ...(comportements.length ? comportements.map((row, i) => unComportement(row, record, garderPro, i === 0))
      : [h('section', { class: 'card-box' }, h('p', {}, 'Aucun moment difficile n’a été détaillé par la famille sur 56 jours.'), h('p', { class: 'note' }, 'Cela ne veut pas dire qu’il n’y en a pas eu.'))]),
    partieRepliee('🌙 Sommeil et santé, à côté',
      h('dl', { class: 'esp-bilan' },
        ligneBilan('Nuits difficiles notées', m.nuits, '', `Les 28 jours d’avant : ${a.nuits}`),
        ligneBilan('Notes de santé', m.sante, '', `Les 28 jours d’avant : ${a.sante}`)),
      h('p', { class: 'note' }, 'Une nuit difficile ne dit pas à elle seule comment sera le lendemain.')),
    partieRepliee('🕐 Quand et où',
      h('div', { class: 'esp-trois' },
        h('div', {}, h('h4', {}, 'Moment de la journée'), pastilles(MOMENTS.filter((id) => moments[id]).map((id) => [NOMS_MOMENTS[id], moments[id]]))),
        h('div', {}, h('h4', {}, 'Lieu'), pastilles(LIEUX.filter((id) => lieux[id]).map((id) => [NOMS_LIEUX[id], lieux[id]])))),
      h('p', { class: 'note' }, 'Avec peu de notes, une heure ou un lieu qui revient peut être un hasard.')),
  ];
}
