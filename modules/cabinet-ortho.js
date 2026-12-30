// cabinet-ortho.js — Lot AM (v11.09) : l'Espace orthophoniste d'un dossier. Messages, mots, phrases, mesures courtes et sons travaillés.
// Dépendances : util.js, cabinet-espaces.js, fiche-detail.js, followup-schema.js, mots-connus.js, languages.js, error-log.js.
// API exportée : bilanOrtho, communicationTab, sonsTab, LIMITE_DES_MOTS.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (table des mots illisible).
// Tests : tools/test-lot-am.mjs, tools/test-relecture-11.11.mjs, tools/e2e/lot-am-espaces.spec.mjs.
// Aucune note unique de langage, aucun âge, aucune comparaison avec d'autres enfants : l'enfant est comparé à lui-même.
import { h } from './util.js';
import { FONCTIONS_MOTS, SITUATIONS, SONS, TYPES_MOTS } from './fiche-detail.js';
import { shortDay } from './followup-schema.js';
import { langInfo } from './languages.js';
import { chargerMotsConnus, nomDuMot } from './mots-connus.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { PAS_ENCORE, barresSemaines, comparaison, essaisPlan, ligneBilan, partieRepliee, pastilles, sansDetail, semaineEnCours } from './cabinet-espaces.js';

const NOMS_FONCTIONS = { demande: '🙋 Demander', refus: '✋ Refuser', commentaire: '👉 Commenter', question: '❓ Questionner', social: '👋 Saluer, remercier' };
const NOMS_SITUATIONS = { mand: '🤝 Demander de l’aide', refusal: '🙅 Refuser calmement', tact: '👉 Commenter / partager', question: '❓ Poser une question', repair: '🔁 Réparer un malentendu' };
const NOMS_TYPES = { person: 'Personnes', verb: 'Verbes', noun: 'Noms', adj: 'Adjectifs', social: 'Mots sociaux' };
const NOMS_LIEUX = { maison: '🏠 Maison', ecole: '🏫 École', cabinet: '🧩 Cabinet' };
const NOMS_ACTIVITES = { repas: 'Repas', jeu_libre: 'Jeu libre', livre: 'Livre', bain: 'Bain', autre: 'Autre' };
const COLONNES_SON = [['debut', 'Au début'], ['milieu', 'Au milieu'], ['fin', 'À la fin'], ['mot', 'Syllabe ou mot']];
const virgule = (n) => (n === null ? '—' : String(n).replace('.', ','));
const parMinute = (n, secondes) => virgule(Math.round((600 * n) / secondes) / 10);
const parJour = (n, jours) => (jours ? virgule(Math.round((10 * n) / jours) / 10) : '—');

// ---------- « En bref », en haut de l'Aperçu ----------
export function bilanOrtho(card) {
  const detail = card.ortho.detail;
  if (!detail) return null;
  if (!detail.journal) return h('div', {}, journalCoupe(), h('dl', { class: 'esp-bilan' }, essaisPlan(detail.plan)));
  const { maintenant: m, avant: a, mots, phrases, compare } = detail;
  return h('dl', { class: 'esp-bilan' },
    ligneBilan('Messages de l’enfant', m.enfant, m.jours ? `sur ${m.jours} jour${m.jours > 1 ? 's' : ''}` : '', comparaison(m.enfant, a.enfant, compare)),
    ligneBilan('Mots différents', m.mots, mots.nouveaux === null ? '' : `dont ${mots.nouveaux} jamais dits avant`, comparaison(m.mots, a.mots, compare)),
    ligneBilan('Longueur des phrases', phrases.n ? `${virgule(phrases.moyenne)} mots` : '—', phrases.n ? `au plus ${virgule(phrases.max)}, sur ${phrases.n} phrase${phrases.n > 1 ? 's' : ''}` : ''),
    ligneBilan('L’adulte montre en parlant', m.adulte, m.adulte ? 'messages montrés' : 'pas encore observé', comparaison(m.adulte, a.adulte, compare)),
    essaisPlan(detail.plan));
}

export const LIMITE_DES_MOTS = 'Seuls les petits mots comme encore, non ou bonjour sont rangés ici. Eau ou maman n’y sont pas : vous seul entendez si l’enfant demande ou commente.';
// Une fiche faite avant la 11.11 : son nombre de messages est plus grand que celui des nouvelles fiches, sans que l'enfant ait parlé plus.
const RELECTURES_COMPTEES = 'Dans cette fiche, une phrase relue avec ▶ compte aussi comme un message. Une nouvelle fiche ne la comptera plus.';
const journalCoupe = () => h('p', { class: 'note' }, 'La famille a arrêté le journal « Mots dits ». Les messages ne sont donc pas comptés : ce n’est pas un zéro.');

const tableau = (tetes, lignes) => h('div', { class: 'cab-table-scroll' }, h('table', { class: 'esp-table' },
  h('thead', {}, h('tr', {}, tetes.map((texte) => h('th', { scope: 'col' }, texte)))),
  h('tbody', {}, lignes.map(([nom, ...cases]) => h('tr', {}, h('th', { scope: 'row', class: /^\d/.test(nom) ? 'esp-date' : '' }, nom), cases.map((texte) => h('td', { class: texte === PAS_VU ? 'esp-pasvu' : '' }, String(texte))))))));
const PAS_VU = 'pas encore observé';

function motsBox(detail) {
  const { mots, types, maintenant: m } = detail;
  const liste = h('div', { 'data-arabe': 'enfant' }, mots.top.length ? h('p', { class: 'note' }, 'Chargement des mots…') : h('p', { class: 'note' }, 'La famille n’a pas joint la liste des mots.'));
  if (mots.top.length) {
    chargerMotsConnus().then((connus) => liste.replaceChildren(pastilles(mots.top.map(({ id, n }) => [nomDuMot(connus, id) || 'Mot d’une version plus récente', n]))))
      .catch((error) => {
        logDiagnostic(LOG_TYPES.JS_RUNTIME, `mots_connus_failed:${error?.name || 'error'}`, { module: 'cabinet-ortho.js', sev: 'warn' });
        liste.replaceChildren(h('p', { class: 'note' }, 'La liste des mots n’a pas pu s’ouvrir. Rouvrez le dossier.'));
      });
  }
  return h('section', { class: 'card-box' },
    h('h3', {}, '🔤 Les mots de l’enfant'),
    h('dl', { class: 'esp-bilan' },
      ligneBilan('Mots différents', m.mots, '', comparaison(m.mots, detail.avant.mots, detail.compare)),
      mots.nouveaux === null ? null : ligneBilan('Jamais dits avant ces 28 jours', mots.nouveaux),
      mots.famille ? ligneBilan('Mots ajoutés par la famille', mots.famille, 'un nombre, jamais le mot') : null),
    h('h4', {}, 'Les plus dits'), liste,
    h('h4', {}, 'Mots différents, par type'), pastilles(TYPES_MOTS.filter((id) => types[id]).map((id) => [NOMS_TYPES[id], types[id]])),
    h('p', { class: 'note' }, 'Peu de verbes ou d’adjectifs peut aussi venir des cartes visibles sur la grille.'));
}

function mesuresBox(mesures) {
  if (!mesures.length) return null;
  return h('section', { class: 'card-box' },
    h('h3', {}, '⏱ Mesures de quelques minutes'),
    tableau(['Jour', 'Lieu', 'Activité', 'Enfant, par minute', 'Adulte, par minute', 'Mots différents'],
      [...mesures].reverse().map((row) => [shortDay(row.day), NOMS_LIEUX[row.lieu], NOMS_ACTIVITES[row.activite], parMinute(row.enfant, row.secondes), parMinute(row.adulte, row.secondes), row.mots])),
    h('p', { class: 'note' }, 'Comparez la maison avec la maison, et une activité avec la même activité. D’un lieu à l’autre, les nombres changent beaucoup.'));
}

export function communicationTab({ card }) {
  const detail = card.ortho.detail;
  if (!detail) return [sansDetail('ortho')];
  const { semaines, fonctions, situations, phrases, maintenant: m, avant: a, compare } = detail;
  if (!detail.journal) return [h('section', { class: 'card-box' }, journalCoupe()), mesuresBox(detail.mesures)];
  return [
    h('p', { class: 'note esp-regle' }, `Touchers comptés par l’application sur 28 jours${detail.langue ? `, langue : ${langInfo(detail.langue).name}` : ''}. Un message dit à voix haute, sans la grille, n’est pas compté.`),
    compare || !(m.enfant + m.adulte) ? null : h('p', { class: 'note' }, PAS_ENCORE),
    detail.sansRelecture ? null : h('p', { class: 'note' }, RELECTURES_COMPTEES),
    semaines.length ? h('section', { class: 'card-box' }, barresSemaines({
      titre: 'Messages par semaine',
      semaines: semaines.map((row) => row.week),
      series: [{ nom: 'Enfant', classe: 'a', valeurs: semaines.map((row) => row.enfant) }, { nom: 'Adulte qui montre', classe: 'b', valeurs: semaines.map((row) => row.adulte) }],
      reperes: card.brief?.marks || [], enCours: semaineEnCours(card),
    }), m.jours ? h('p', { class: 'note' }, compare ? `Par jour utilisé : ${parJour(m.enfant, m.jours)} messages de l’enfant. Les 28 jours d’avant : ${parJour(a.enfant, a.jours)}.`
      : `Par jour utilisé : ${parJour(m.enfant, m.jours)} messages de l’enfant.`) : null,
    h('p', { class: 'note' }, 'L’application ne voit pas la main qui touche. Un adulte qui aide sans ouvrir « Montrer » compte comme l’enfant.')) : null,
    h('section', { class: 'card-box' }, h('h3', {}, '💬 À quoi servent les mots'),
      tableau(['', 'Messages de l’enfant', 'Adulte qui montre'], FONCTIONS_MOTS.map((id) => [NOMS_FONCTIONS[id], fonctions[id]?.enfant || PAS_VU, fonctions[id]?.adulte || PAS_VU])),
      h('p', { class: 'note' }, LIMITE_DES_MOTS)),
    motsBox(detail),
    h('section', { class: 'card-box' }, h('h3', {}, '🧱 Les phrases'),
      phrases.n ? h('dl', { class: 'esp-bilan' }, ligneBilan('Longueur moyenne', `${virgule(phrases.moyenne)} mots`, `sur ${phrases.n} phrase${phrases.n > 1 ? 's' : ''}`), ligneBilan('La plus longue', `${virgule(phrases.max)} mots`))
        : h('p', { class: 'note' }, 'Aucune phrase de plusieurs images sur 28 jours.'),
      phrases.n && phrases.n < 10 ? h('p', { class: 'note' }, 'Moins de 10 phrases : cette moyenne bougera beaucoup.') : null),
    Object.keys(situations).length ? h('section', { class: 'card-box' }, h('h3', {}, '🤝 Atelier Situations'),
      tableau(['Sur 56 jours', 'Sans aide', 'Avec aide'], SITUATIONS.filter((id) => situations[id]).map((id) => [NOMS_SITUATIONS[id], situations[id].seul, situations[id].aide]))) : null,
    mesuresBox(detail.mesures),
  ];
}

// ---------- Onglet « Sons » ----------
export function sonsTab({ card }) {
  const detail = card.ortho.detail;
  if (!detail) return [sansDetail('ortho')];
  const { sons } = detail;
  if (!sons.length) return [h('section', { class: 'card-box' }, h('h3', {}, '👄 Les sons travaillés'), h('p', {}, 'Aucun essai noté dans l’atelier Articulation sur 56 jours.'), h('p', { class: 'note' }, 'Vous pouvez proposer un son dans le plan, onglet Aperçu.'))];
  const colonnes = COLONNES_SON.filter(([place]) => sons.some((row) => row.place === place));
  const travailles = SONS.filter((son) => sons.some((row) => row.son === son));
  const case_ = (son, place) => {
    const row = sons.find((un) => un.son === son && un.place === place);
    if (!row) return '—';
    const total = row.exact + row.approx + row.prompt + row.fail;
    return [h('strong', {}, `${row.exact} sur ${total}`), row.approx ? h('small', {}, `proche ${row.approx}`) : null, row.prompt ? h('small', {}, `guidé ${row.prompt}`) : null];
  };
  return [h('section', { class: 'card-box' },
    h('h3', {}, '👄 Les sons travaillés'),
    h('p', { class: 'note' }, 'Essais exacts sur les essais notés, sur 56 jours. La place est celle du son dans le mot.'),
    h('div', { class: 'cab-table-scroll' }, h('table', { class: 'esp-table esp-sons' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Son'), colonnes.map(([, nom]) => h('th', { scope: 'col' }, nom)))),
      h('tbody', {}, travailles.map((son) => h('tr', {}, h('th', { scope: 'row', translate: 'no' }, son), colonnes.map(([place]) => h('td', {}, case_(son, place)))))))),
    h('p', { class: 'note' }, 'La famille note à l’oreille. Votre écoute reste la référence.')),
  partieRepliee('Sons pas encore travaillés', h('p', { translate: 'no' }, SONS.filter((son) => !travailles.includes(son)).join('  ') || '—'))];
}
