// voix-famille-fenetre.js — 11.19 : la petite fenêtre « Votre voix et vos mots », ouverte par le 🎙️ d'un jeu. Pour l'adulte seulement.
// Rôle : écouter une phrase du jeu, l'enregistrer avec sa voix, écrire ses mots, revenir à Kalimati. Puis choisir une autre phrase du même jeu.
// Règles :
//   - la voix de Kalimati se tait et le temps du jeu s'arrête tant que la fenêtre est ouverte ;
//   - un son vide ne remplace jamais une bonne voix ; le micro refusé ou occupé est expliqué, et les mots se changent quand même ;
//   - « Terminé » pendant l'enregistrement garde le son. Le cadenas refermé, ou le jeu quitté, coupe le micro sans rien garder ;
//   - revenir à Kalimati demande deux touchers quand une voix serait perdue.
// Dépendances : util.js, ../speech.js, ../media.js, capteurs.js, voix-famille.js, temps-pause.js, cadenas-referme.js, deux-touchers.js,
//   enregistrer.js, ecran-arabe.js, section-i18n.js, messages-adultes.js, error-log.js.
// API exportée : ouvrirFenetre, fermerFenetre.
// État partagé : la fenêtre ouverte (une seule). Journal erreurs : LOG_TYPES.JS_RUNTIME (family_voice_mic_failed), jamais le texte.
// Tests : tools/test-voix-famille.mjs, tools/e2e/voix-dans-les-jeux.spec.mjs.
import { h, btn } from './util.js';
import { speak, stopSpeaking, playBlob, aVoixKalimati } from '../speech.js';
import { canRecord } from '../media.js';
import { creerMicro, sonGarde } from './capteurs.js';
import { garderPhrase, oublierPhrase, phraseGardee, sonDesMots, voixDe, phrasesDites, motDuJeu, motsCites, cleDe } from './voix-famille.js';
import { enPause, poserPause } from './temps-pause.js';
import { fermerAvecLeCadenas } from './cadenas-referme.js';
import { deuxTouchers, sansDoubleToucher } from './deux-touchers.js';
import { enregistrer } from './enregistrer.js';
import { getActiveLang } from './section-i18n.js';
import { texteEcran } from './ecran-arabe.js';
import { msg } from './messages-adultes.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const SON_MAX_MS = 30000; // un micro oublié s'arrête tout seul, et garde ce qui a été dit
const FRAPPE_MS = 800;
let ouverte = null;
export const fermerFenetre = () => ouverte?.quitter();

export function ouvrirFenetre({ dit, retour = null }) {
  fermerFenetre();
  const dialog = sansDoubleToucher(h('dialog', { id: 'voix-picker', 'aria-labelledby': 'voix-titre' }));
  document.body.append(dialog);
  const micro = creerMicro();
  const etaitEnPause = enPause();
  let fermee = false;
  let enregistre = false; // le micro garde la voix
  let attend = false; // le téléphone demande l'accès au micro
  let minuteur = 0;
  let frappe = 0;
  let sale = false; // des mots tapés, pas encore gardés
  let phrase = decrire(dit);
  const alerte = h('p', { class: 'hint', role: 'alert' });
  const gardee = h('p', { class: 'hint-muted voix-gardee', role: 'status' });

  // La phrase, et ce qu'elle est : la question, le mot dit après la bonne réponse, ou un mot montré entre guillemets dans la question.
  function decrire(texte) {
    const cle = cleDe(texte);
    const mot = [motDuJeu(), ...motsCites(dit)].find((x) => x && cleDe(x.dit) === cle);
    return mot ? { dit: mot.dit, affiche: mot.affiche, mot: true, voixDeCarte: mot.voixDeCarte || null } : { dit: String(texte || ''), affiche: '', mot: false, voixDeCarte: null };
  }
  const deKalimati = (p) => texteEcran(p.affiche || p.dit);
  const nom = () => msg(!phrase.mot ? 'voix_phrase' : cleDe(phrase.dit) === cleDe(motDuJeu()?.dit) ? 'voix_mot' : 'voix_mot_cite');
  const ecrits = (p) => phraseGardee(p.dit)?.texte || deKalimati(p);
  const garder = async (change, ok) => {
    alerte.textContent = '';
    const fait = await enregistrer(() => garderPhrase(phrase, change), { note: alerte, code: 'family_phrase', module: 'modules/voix-famille-fenetre.js' });
    if (fait && ok) gardee.textContent = ok;
    return fait;
  };

  // ---------- Les boutons : posés une seule fois. Les redessiner pendant un toucher le faisait perdre, et le clavier perdait sa place ----------
  const champ = h('textarea', { rows: '2', maxlength: '200', dir: 'auto', translate: 'no' });
  const titreChamp = h('span', { class: 'voix-nom' });
  const etat = h('p', { class: 'voix-etat', role: 'status' });
  const rec = btn('', () => { void basculer(); }, 'primary');
  const entendre = btn(`▶ ${msg('voix_ecouter')}`, async () => { await garderMots(); if (!fermee) ecouter(); }, 'ghost');
  const deux = deuxTouchers();
  const versKalimati = `↩︎ ${msg('voix_kalimati')}`;
  const revenir = btn(versKalimati, () => { void rendre(); }, 'ghost');
  const avant = h('p', { class: 'hint-muted voix-avant' });
  const conseil = h('p', { class: 'hint-muted' });
  const autres = h('div', { class: 'voix-autres' });
  rec.disabled = !canRecord();
  // Les mots se gardent un instant après la dernière lettre : la ligne « L'enfant entend… » dit vrai pendant que l'adulte écrit.
  champ.oninput = () => { sale = true; clearTimeout(frappe); frappe = setTimeout(() => { void garderMots(); }, FRAPPE_MS); };
  champ.onchange = () => { void garderMots().then((garde) => { if (garde) remplir(); }); };
  rec.setAttribute('autofocus', ''); // à l'ouverture, pas la case des mots : le clavier du téléphone cacherait la fenêtre
  const zone = h('div', { class: 'stack voix-zone' }, h('label', { class: 'voix-champ' }, titreChamp, champ), etat, h('div', { class: 'row voix-gestes' }, rec, entendre, revenir),
    canRecord() ? null : h('p', { class: 'hint-muted' }, msg('voix_sans_micro')), avant, conseil);

  const ecrire = (el, texte) => { if (el.textContent !== texte) el.textContent = texte; }; // un message déjà lu n'est pas relu
  function motEtat(p) {
    if (enregistre) return 'voix_etat_micro';
    if (p?.audio) return 'voix_etat_voix';
    if (p?.texte) return aVoixKalimati(sonDesMots(p)) ? 'voix_etat_mots_kalimati' : 'voix_etat_mots_tel';
    return phrase.voixDeCarte ? 'voix_etat_carte' : 'voix_etat_kalimati';
  }
  // Les mots de la phrase dans la case : seulement quand l'adulte n'est pas en train d'écrire. Une case vidée pour recommencer reste vide.
  const remplir = () => { if (!sale && !fermee && champ.value !== ecrits(phrase)) champ.value = ecrits(phrase); };
  function montrer() {
    if (fermee) return;
    const p = phraseGardee(phrase.dit);
    ecrire(titreChamp, nom());
    champ.setAttribute('aria-label', nom());
    champ.disabled = enregistre;
    ecrire(etat, msg(motEtat(p)));
    ecrire(rec, enregistre ? `⏹ ${msg('voix_arreter')}` : `🎙️ ${msg(p?.audio ? 'voix_refaire' : 'voix_enregistrer')}`);
    rec.classList.toggle('recording', enregistre);
    rec.classList.toggle('primary', !enregistre);
    entendre.disabled = enregistre;
    revenir.hidden = !p || enregistre;
    avant.hidden = !p?.texte || deKalimati(phrase) === p.texte;
    avant.replaceChildren(`${msg('voix_avant')} `, h('span', { translate: 'no', dir: 'auto' }, deKalimati(phrase)));
    const aide = phrase.mot ? 'voix_mot_partout' : motsCites(phrase.dit).length ? 'voix_mots_changent' : '';
    conseil.hidden = !aide;
    ecrire(conseil, aide ? msg(aide) : '');
    listerAutres();
  }
  // Les autres phrases de ce jeu : celle du bouton, les mots, puis ce qui a été dit depuis l'ouverture.
  let listee = '';
  function listerAutres() {
    const liste = [dit, motDuJeu()?.dit, ...motsCites(dit).map((x) => x.dit), ...phrasesDites().map((x) => x.dit)].filter(Boolean).filter((x, i, tous) => cleDe(x) !== cleDe(phrase.dit) && tous.findIndex((y) => cleDe(y) === cleDe(x)) === i);
    autres.hidden = !liste.length || enregistre;
    const signes = JSON.stringify(liste.map((x) => [cleDe(x), marque(x), ecrits(decrire(x))]));
    if (listee === signes) return; // rien de nouveau : les boutons sous le doigt restent les mêmes
    listee = signes;
    autres.replaceChildren(h('p', { class: 'voix-nom' }, msg('voix_autres')), h('div', { class: 'voix-liste' }, liste.map((x) => h('button', { type: 'button', class: 'btn ghost voix-choix', translate: 'no', dir: 'auto', onclick: () => { void choisir(x); } }, `${marque(x)}${ecrits(decrire(x))}`))));
  }
  const marque = (x) => { const g = phraseGardee(x); return g?.audio ? '🎙️ ' : g ? '✏️ ' : ''; };
  async function choisir(texte) {
    if (!await garderMots() || fermee) return; // la mémoire a refusé : les mots tapés restent sous les yeux, avec le message
    stopSpeaking();
    gardee.textContent = '';
    alerte.textContent = '';
    deux.annuler();
    phrase = decrire(texte);
    remplir();
    montrer();
    reprendre(); // le bouton touché n'existe plus
  }

  const reprendre = () => (rec.disabled ? entendre : rec).focus?.(); // pas la case des mots : le clavier du téléphone cacherait la moitié de la fenêtre

  // ---------- Garder, écouter, revenir ----------
  async function garderMots() {
    clearTimeout(frappe);
    if (!sale || fermee) return true;
    const mots = champ.value;
    if (!await garder({ texte: mots }, msg('voix_garde'))) return false; // les mots tapés restent dans la case
    if (champ.value === mots) sale = false;
    montrer();
    return true;
  }
  function ecouter() {
    stopSpeaking();
    const p = phraseGardee(phrase.dit);
    if (p?.audio) void playBlob(voixDe(p));
    else if (!p && phrase.voixDeCarte) void playBlob(phrase.voixDeCarte);
    else void speak(phrase.dit);
  }
  async function rendre() {
    const montrerQuestion = () => { revenir.textContent = msg('voix_confirmer'); };
    if (phraseGardee(phrase.dit)?.audio && !deux.confirme({ montrer: montrerQuestion, cacher: () => { revenir.textContent = versKalimati; } })) return;
    stopSpeaking();
    alerte.textContent = '';
    if (!await enregistrer(() => oublierPhrase(phrase), { note: alerte, code: 'family_phrase', module: 'modules/voix-famille-fenetre.js' })) return;
    sale = false;
    gardee.textContent = msg('voix_revenue');
    remplir();
    montrer();
    reprendre(); // le bouton « revenir » vient de disparaître
  }

  // ---------- Le micro ----------
  // Rend true si la voix est gardée. Fenêtre fermée entre-temps par le cadenas ou la sortie du jeu : rien n'est gardé.
  async function finirSon() {
    clearTimeout(minuteur);
    enregistre = false;
    const son = sonGarde(await micro.fermer());
    if (fermee) return false;
    if (son) return garder({ audio: son }, msg('voix_garde'));
    alerte.textContent = msg('voix_vide');
    return false;
  }
  async function basculer() {
    if (attend) return;
    alerte.textContent = '';
    if (enregistre) { await finirSon(); montrer(); return; }
    attend = true;
    stopSpeaking();
    try {
      await garderMots();
      if (fermee) return; // fermée pendant l'écriture des mots : le micro ne s'ouvre pas
      if (await micro.enregistrer() && !fermee) {
        enregistre = true;
        minuteur = setTimeout(() => { if (enregistre) void basculer(); }, SON_MAX_MS);
      }
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `family_voice_mic_failed:${error?.name || 'error'}`, { module: 'modules/voix-famille-fenetre.js', sev: 'warn' });
      alerte.textContent = msg(error?.name === 'NotAllowedError' ? 'voix_refuse' : 'voix_occupe');
    } finally {
      attend = false;
      montrer();
    }
  }

  // Toute fermeture passe ici, même celle que le téléphone décide seul : le micro est toujours coupé.
  const nettoyer = () => {
    if (fermee) return;
    fermee = true;
    enregistre = false;
    ouverte = null;
    clearTimeout(minuteur);
    clearTimeout(frappe);
    deux.annuler();
    void micro.fermer();
    arreterCadenas();
    stopSpeaking();
    if (!etaitEnPause) poserPause(false);
    dialog.remove();
    if (retour?.isConnected) retour.focus?.();
  };
  // Fermée par l'adulte : tout est gardé. Fermée par le cadenas ou la sortie du jeu : le micro se coupe et rien de plus n'est écrit.
  const terminer = async () => {
    const [voix, mots] = [!enregistre || await finirSon(), await garderMots()];
    if (voix && mots) nettoyer(); else montrer(); // le message et les mots tapés restent sous les yeux de l’adulte
  };
  const arreterCadenas = fermerAvecLeCadenas(nettoyer);
  ouverte = { quitter: nettoyer };

  const lang = getActiveLang();
  dialog.append(h('div', { class: 'editor' },
    h('h2', { id: 'voix-titre' }, `🎙️ ${msg('voix_titre')}`),
    zone, alerte, gardee, autres,
    h('p', { class: 'hint-muted' }, msg('voix_ou', { langue: msg(`voix_en_${['fr', 'dr', 'ar'].includes(lang) ? lang : 'autre'}`) })),
    h('div', { class: 'voix-fin' }, btn(msg('voix_termine'), () => { void terminer(); }, 'primary'))));
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); void terminer(); });
  dialog.addEventListener('close', nettoyer);
  stopSpeaking();
  poserPause(true);
  remplir();
  montrer();
  if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
}
