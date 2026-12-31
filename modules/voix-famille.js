// voix-famille.js — 11.19 (retour d'une orthophoniste, 30/12/2026) : la voix et les mots de la famille dans les jeux.
// Problème : dans Parler, un adulte peut mettre sa voix et ses mots sur une carte. Dans les jeux, la phrase de Kalimati ne se changeait pas,
//   alors qu'un enfant peut connaître une autre façon de dire « شكون كيصفق؟ ».
// Règles :
//   1) une phrase est reconnue par ce que la voix dit, dans la langue ouverte. Changée une fois, elle change dans tous les jeux qui la disent ;
//   2) dans un jeu, l'ordre est : la voix de la famille, puis ses mots, puis Kalimati. Un son vide ou illisible laisse parler la suite :
//      un jeu ne devient jamais muet ;
//   3) un mot changé (le mot dit après la bonne réponse) change aussi dans les phrases qui le contiennent en entier, en français, en darija et
//      en arabe, même s'il y en a plusieurs. Le reste de la phrase garde la voix de Kalimati. Un mot collé à un autre (« بال… ») et un nom
//      français après « le » ou « la » ne sont pas touchés : la phrase serait fausse ;
//   4) les jeux où le son EST l'exercice (lettres, syllabes, mots à épeler) gardent la voix de Kalimati ;
//   5) rien ne change dans Parler ni en dehors des jeux. Chaque enfant a les siennes (une base par enfant).
// Rangement : le réglage « phrasesJeux » = { 'dr|شكون كيصفق': { lang, dit, affiche, texte, ecriture, audio, mot, at } }. Pas de nouvelle table ;
//   la voix (audio) est rangée en octets, voir donnees-famille.js. Une version d'avant ignore ce réglage et ne l'efface pas.
//   Sauvegarde : donnees-famille.js (voix seulement avec « photos et voix »).
//   Jamais dans la synchronisation, ni dans la fiche du thérapeute.
// Dépendances : ../db.js, section-i18n.js, languages.js, ecran-arabe.js, langue-dite.js, texte-dit.js, donnees-famille.js, error-log.js.
// API exportée : REGLAGE, JEUX_DU_SON, simplifier, cleDe, chargerPhrases, ouvrirJeu, fermerJeu, jeuOuvert, voixFermee, phraseGardee, sonDesMots,
//   voixDe, texteAffiche, aVersion, direFamille, noterDite, noterMot, motDuJeu, motsCites, phrasesDites, garderPhrase, oublierPhrase, surPhrases.
// État partagé : les phrases changées de l'enfant ouvert (relues à chaque jeu ouvert) et le jeu à l'écran.
// Journal erreurs : LOG_TYPES.AUDIO_SILENT (family_voice_unreadable), LOG_TYPES.JS_RUNTIME (family_phrases_read_failed). Jamais le texte.
// Tests : tools/test-voix-famille.mjs, tools/e2e/voix-dans-les-jeux.spec.mjs.
import * as db from '../db.js';
import { getActiveLang } from './section-i18n.js';
import { getDarijaScript, isExtraLang } from './languages.js';
import { arabicText, ditEnArabe } from './ecran-arabe.js';
import { arabeDuLatin, langueDite } from './langue-dite.js';
import { sansDessins } from './texte-dit.js';
import { fichierDuSon, phrasesPropres, rangerSon } from './donnees-famille.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

export const REGLAGE = 'phrasesJeux';
// La voix y montre une lettre, une syllabe ou un mot à écrire : une autre voix changerait la question.
export const JEUX_DU_SON = new Set(['E.1', 'E.3', 'E.4', 'E.6', 'Q.1', 'Q.2', 'Q.3', 'Q.4', 'Q.5', 'Q.6', 'Q.7', 'S.3', 'S.5', 'T.1', 'T.2', 'T.3', 'T.4']);
const DITES_MAX = 12;

let phrases = {};
let jeu = null; // { id, ferme, dites: Map(clé → texte), mot }
const ecouteurs = new Set();
const prevenir = () => [...ecouteurs].forEach((fn) => fn());
// fn() est appelée quand une phrase change, ou quand le jeu en dit une nouvelle. Rend une fonction qui arrête.
export function surPhrases(fn) { ecouteurs.add(fn); return () => ecouteurs.delete(fn); }

// ---------- Reconnaître une phrase ----------
const VOYELLES = /[\u064B-\u0652\u0670]/g;
const SIGNES = /[\u0640.,!?:;…«»"“”()،؛؟\u2013\u2014]/g;
export const simplifier = (texte) => sansDessins(String(texte ?? '')).replace(VOYELLES, '').replace(SIGNES, ' ').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
// Ce que la voix dirait : la phrase française d'un jeu ouvert en darija, son texte en lettres latines et son texte en lettres arabes ont la même clé.
const enDit = (texte) => arabicText(langueDite(String(texte ?? ''), undefined, getActiveLang()).words, getActiveLang());
export function cleDe(texte) {
  const mots = simplifier(enDit(texte));
  return /[\p{L}\p{N}]/u.test(mots) ? `${getActiveLang()}|${mots}` : '';
}

// 11.21 : en 11.19, en darija écrite en lettres latines, une phrase pas encore traduite était rangée sous son texte français (« dr|pomme »). La voix
// dit maintenant « تفاح » : la même phrase est retrouvée sous son nouveau nom, avec la voix et les mots de la famille.
const remettreCles = (toutes) => {
  if (getActiveLang() !== 'dr') return toutes;
  const out = {};
  for (const [cle, p] of Object.entries(toutes)) {
    const ancienne = p.lang === 'dr' && !/[\u0600-\u06FF]/.test(cle);
    const neuve = ancienne ? cleDe(p.dit) : cle;
    if (!ancienne || !/[\u0600-\u06FF]/.test(neuve)) out[cle] = p;
    else if (!toutes[neuve] && !(out[neuve]?.at > p.at)) out[neuve] = { ...p, dit: enDit(p.dit) }; // deux anciens noms : le plus récent
  }
  return out;
};

// ---------- Le jeu à l'écran ----------
export async function chargerPhrases() {
  try { phrases = remettreCles(phrasesPropres(await db.getSetting(REGLAGE))); } catch {
    phrases = {}; // la mémoire ne répond pas : la voix de Kalimati reste
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'family_phrases_read_failed', { module: 'modules/voix-famille.js', sev: 'warn' });
  }
  prevenir();
}
// Le jeu s'affiche : les phrases ont été lues juste avant (chargerPhrases).
export function ouvrirJeu(id) { jeu = { id, ferme: JEUX_DU_SON.has(id), dites: new Map(), mot: null }; }
export function fermerJeu() { jeu = null; }
export const jeuOuvert = () => (jeu ? jeu.id : null);
export const voixFermee = () => Boolean(jeu?.ferme);
const actif = () => Boolean(jeu && !jeu.ferme);

// Ce que le jeu vient de dire : la fenêtre propose ces phrases. Un nombre seul n'est pas une phrase.
export function noterDite(texte) {
  if (!actif() || !/\p{L}/u.test(String(texte ?? ''))) return;
  const cle = cleDe(texte);
  if (!cle) return;
  const nouvelle = !jeu.dites.has(cle);
  jeu.dites.delete(cle);
  jeu.dites.set(cle, String(texte));
  if (jeu.dites.size > DITES_MAX) jeu.dites.delete(jeu.dites.keys().next().value);
  if (nouvelle) prevenir();
}
// Le mot dit après la bonne réponse. dit : ce que la voix dira ; affiche : ce qui s'écrit sur l'image ; voixDeCarte : la voix déjà mise dans Parler.
export function noterMot(mot) {
  if (actif()) jeu.mot = mot && cleDe(mot.dit) ? mot : null;
}
export const motDuJeu = () => jeu?.mot || null;
// Les mots que la phrase montre entre guillemets (« ballon », puis « verre ») : ils changent à chaque question. Changer le mot sert donc plus
// que changer la phrase entière. En lettres latines, le mot dit est celui de la même place dans le texte en lettres arabes.
const entreGuillemets = (texte) => [...String(texte ?? '').matchAll(/[«"“]\s*([^«»"“”]+?)\s*[»"”]/g)].map((x) => x[1]);
export function motsCites(texte) {
  const [vus, dits] = [entreGuillemets(texte), entreGuillemets(enDit(texte))];
  return vus.map((affiche, i) => ({ dit: dits.length === vus.length ? dits[i] : affiche, affiche })).filter((x) => cleDe(x.dit));
}
export const phrasesDites = () => [...(jeu?.dites || [])].map(([cle, dit]) => ({ cle, dit })).reverse();

// ---------- La version de la famille ----------
// « affiche » : l'étiquette d'une image en lettres latines (« tilifoun ») n'a pas toujours la clé du mot arabe que la voix dit.
export function phraseGardee(texte) {
  const p = phrases[cleDe(texte)];
  if (p) return p;
  const [lang, mots] = [getActiveLang(), simplifier(texte)];
  return (mots && Object.values(phrases).find((x) => x.lang === lang && x.affiche && simplifier(x.affiche) === mots)) || null;
}
// Des mots écrits en lettres latines ne remplacent pas un écran en lettres arabes, et l'inverse. La voix, elle, sert dans les deux écritures.
const motsVisibles = (p) => (p?.texte && (p.lang !== 'dr' || !p.ecriture || p.ecriture === getDarijaScript()) ? p.texte : '');
// Le son des mots de la famille : « Zarafa », écrit en lettres latines, a le son de « زرافة ». Un mot que Kalimati ne connaît pas reste tel quel.
export const sonDesMots = (p) => { const mots = motsVisibles(p); return (p?.lang === 'dr' && mots && arabeDuLatin(mots)) || mots; };
export const voixDe = (p) => fichierDuSon(p?.audio);

// Un mot entier, entre deux espaces ou deux signes. Après un article ou une petite préposition, le français ne change pas.
const ARTICLE = /(?:^|[\s(«"“])(?:le|la|les|un|une|des|du|de|au|aux|à|ce|cette|mon|ma|ton|ta|son|sa)\s+$/i;
const echapper = (texte) => texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function chercherMot(texte, p) {
  for (const mot of [p.affiche, p.dit]) {
    if (!mot) continue;
    const trouve = new RegExp(`(^|[\\s«»"“(:])(${echapper(mot.trim())})(?=$|[\\s»"”)?!.,;:…؟،؛])`, 'iu').exec(texte);
    if (!trouve || (p.lang === 'fr' && ARTICLE.test(texte.slice(0, trouve.index + trouve[1].length)))) continue;
    const debut = trouve.index + trouve[1].length;
    return { avant: texte.slice(0, debut), mot: trouve[2], apres: texte.slice(debut + trouve[2].length) };
  }
  return null;
}
function couper(texte, p) {
  const ici = chercherMot(texte, p);
  return ici ? [{ texte: ici.avant }, { texte: ici.mot, p }, ...couper(ici.apres, p)] : [{ texte }];
}
// La phrase coupée autour de TOUS les mots changés : [{ texte, p? }], ou null. Les mots les plus longs d'abord (« petit chat » avant « chat »).
// Pour l'écran, seuls les mots écrits comptent. Pour la voix, un mot seulement enregistré compte aussi : l'écran garde alors le mot de Kalimati.
function avecMotsChanges(texte, pourEcran) {
  const lang = getActiveLang();
  if (!['dr', 'ar', 'fr'].includes(lang)) return null;
  const changes = Object.values(phrases).filter((p) => p.lang === lang && p.mot && (motsVisibles(p) || (!pourEcran && p.audio)));
  const morceaux = changes.sort((a, b) => b.dit.length - a.dit.length).reduce((faits, p) => faits.flatMap((m) => (m.p ? [m] : couper(m.texte, p))), [{ texte }]);
  return morceaux.length > 1 ? morceaux : null;
}
const rienDeChange = () => !actif() || !Object.keys(phrases).length;
// La phrase entière a été changée (sa voix ou ses mots).
export const aVersion = (texte) => !rienDeChange() && Boolean(phraseGardee(texte));

// Le petit dessin d'un bouton (« 👍 Oui ») reste quand ses mots changent.
const auBord = (texte, bord) => { const signes = bord.exec(texte)?.[0] || ''; return sansDessins(signes) === signes ? '' : signes; };
const avecSesDessins = (texte, mots) => (sansDessins(mots) === mots ? `${auBord(texte, /^[^\p{L}\p{N}]+/u)}${mots}${auBord(texte, /[^\p{L}\p{N}]+$/u)}` : mots);
// Les mots à écrire à la place de ce texte, ou '' : l'écran garde ceux de Kalimati. entiere : ne pas chercher un mot dans la phrase.
export function texteAffiche(texte, { entiere = false } = {}) {
  if (rienDeChange()) return '';
  const p = phraseGardee(texte);
  if (p) return motsVisibles(p) && avecSesDessins(String(texte), motsVisibles(p));
  if (entiere) return '';
  const morceaux = avecMotsChanges(String(texte ?? ''), true) || (ditEnArabe(getActiveLang()) ? avecMotsChanges(enDit(texte), true) : null);
  return morceaux ? morceaux.map((m) => (m.p ? motsVisibles(m.p) : m.texte)).join('') : '';
}

// ---------- Dire ----------
// Appelée par speak(). lire(son) rend false si le son ne part pas ; dire(mots, options) = la voix de Kalimati ; coupe() vrai : l'enfant est passé à autre chose.
export async function direFamille(mots, options, { lire, dire, coupe }) {
  if (options.enFrancais) return dire(mots, options);
  noterDite(mots);
  if (rienDeChange()) return dire(mots, options);
  // La voix coupe ce qu'elle dirait (les lettres arabes), pas ce qui est écrit : en darija en lettres latines, le reste de la phrase
  // garde ainsi la voix de Kalimati, au lieu de passer à la voix française du téléphone.
  const entiere = phraseGardee(mots);
  const morceaux = entiere ? [{ texte: mots, p: entiere }] : avecMotsChanges(enDit(mots), false);
  if (!morceaux) return dire(mots, options);
  const child = getActiveLang();
  const reste = entiere || child === 'fr' ? options : { ...options, lang: undefined };
  const leurs = { ...options, lang: isExtraLang(child) && child !== 'ar' ? child : undefined, duParent: true };
  for (const { texte, p } of morceaux) {
    const son = voixDe(p);
    if (son) {
      const parti = await lire(son);
      if (coupe()) return undefined;
      if (parti !== false) continue;
      logDiagnostic(LOG_TYPES.AUDIO_SILENT, 'family_voice_unreadable', { module: 'modules/voix-famille.js', ctx: { lang: child } });
    }
    const siens = p ? sonDesMots(p) : '';
    if (/[\p{L}\p{N}]/u.test(siens)) await dire(siens, leurs);
    else if (/[\p{L}\p{N}]/u.test(texte)) await dire(texte, reste);
    if (coupe()) return undefined;
  }
  return undefined;
}

// ---------- Garder, oublier ----------
// change : { texte } et / ou { audio }. audio null = plus de voix. Rien de changé : la phrase n'est plus gardée, Kalimati revient.
// Rend true si c'est écrit ; l'erreur du téléphone remonte (enregistrer.js la dit à l'adulte).
export async function garderPhrase({ dit, affiche = '', mot = false }, change) {
  const cle = cleDe(dit);
  if (!cle) return false;
  const lang = getActiveLang();
  const original = [simplifier(dit), simplifier(enDit(dit)), simplifier(affiche)];
  const son = 'audio' in change ? await rangerSon(change.audio) : null; // avant d'ouvrir la mémoire : elle n'attend pas
  const suivantes = await db.updateSetting(REGLAGE, (avant) => {
    const toutes = remettreCles(phrasesPropres(avant));
    const p = { ...(toutes[cle] || { lang, dit: String(dit), affiche: String(affiche || ''), texte: '', audio: null, mot: false }), at: Date.now() };
    if ('texte' in change) {
      const texte = String(change.texte || '').replace(/\s+/g, ' ').trim();
      p.texte = original.includes(simplifier(texte)) ? '' : texte;
      if (lang === 'dr') p.ecriture = getDarijaScript();
    }
    if ('audio' in change) p.audio = son;
    if (mot) p.mot = true;
    if (p.texte || p.audio) toutes[cle] = p; else delete toutes[cle];
    return toutes;
  });
  phrases = remettreCles(phrasesPropres(suivantes));
  prevenir();
  return true;
}
export const oublierPhrase = (phrase) => garderPhrase(phrase, { texte: '', audio: null });
