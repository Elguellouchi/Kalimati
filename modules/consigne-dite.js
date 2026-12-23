// consigne-dite.js — 11.07 (réponses 2, 3 et 5) : la consigne d'un jeu est écrite, dite toute seule, et redite par le bouton 🔊.
// Règles :
//   1) dite dès l'ouverture, puis seulement quand elle change : jamais répétée à chaque image ;
//   2) elle attend son tour (file-voix.js), la fin de la pause de l'adulte, et ne part plus si l'enfant a quitté l'écran ;
//   3) en darija, elle se dit toute seule seulement avec un son enregistré. Sans son, elle reste écrite, et le jour où le son
//      arrive elle parle sans autre changement.
// Dépendances : util.js, speech.js, section-i18n.js, texte-dit.js, temps-pause.js.
// API exportée : avecSon, consigneDuJeu, SANS_VOIX_VOULU.
// État partagé : aucun (chaque jeu ouvert garde sa dernière consigne).
// Journal erreurs : aucun.
// Tests : tools/test-reponses-j.mjs.
import { h, btn } from './util.js';
import { speak, aSaVoix, loadDefaultVoices } from '../speech.js';
import { getActiveLang } from './section-i18n.js';
import { noteDe } from './texte-dit.js';
import { minuteurJeu } from './temps-pause.js';

// Jeux où seul l'adulte agit ou note : ils n'ont pas de voix, et c'est voulu (réponse 2 d'Aziz, 23/12/2026).
// X.4 en fait partie : l'adulte y note ce qu'il a vu aux toilettes ; seule une petite musique suit sa note.
export const SANS_VOIX_VOULU = ['A.4', 'G.1', 'G.4', 'M.4', 'P.1', 'P.2', 'P.3', 'X.1', 'X.4', 'Z.1', 'Z.2'];

const AVANT_MS = 300; // le temps que l'écran s'affiche, comme les autres jeux

// Vrai si la vraie voix peut dire ce texte. Darija en lettres latines : le son est celui du même texte en lettres arabes.
const enregistre = (texte) => aSaVoix(noteDe(texte)?.jumeau || texte);

// Plusieurs façons d'écrire la même consigne : en darija, la première qui a son enregistrement. Dans les autres langues, la première.
export const avecSon = (...textes) => textes.filter(Boolean).find(enregistre) || textes[0];

// Une fois par jeu ouvert. Rend ecrire(texte, { ligne, debut }) → la ligne de la consigne, avec son bouton 🔊.
//   ligne : la ligne déjà posée dans l'écran, à remplir de nouveau ;
//   debut : darija, morceau de la consigne déjà enregistré, dit tant que la consigne entière n'a pas son son ;
//   muet() vrai : l'adulte a coupé le son de ce jeu, la consigne ne part pas toute seule.
export function consigneDuJeu({ muet = () => false } = {}) {
  let derniere = null;
  return (texte, { ligne = h('p', { class: 'ask' }), debut = '' } = {}) => {
    const vraieVoix = () => [texte, debut].find((x) => x && enregistre(x));
    ligne.replaceChildren(texte, btn('🔊', () => speak(vraieVoix() || texte), 'ghost tiny'));
    if (texte === derniere) return ligne;
    derniere = texte;
    minuteurJeu(async () => {
      if (getActiveLang() === 'dr') await loadDefaultVoices(); // sans la liste des sons, on ne sait pas encore ce qui est enregistré
      if (!ligne.isConnected || derniere !== texte || muet()) return;
      const dit = vraieVoix();
      if (dit) speak(dit);
    }, AVANT_MS);
    return ligne;
  };
}
