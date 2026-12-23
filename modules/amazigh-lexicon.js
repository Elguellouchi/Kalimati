// amazigh-lexicon.js — retrouve le mot amazigh d'une carte française dans les 4 variétés.
// v10.62 : données pures déplacées dans amazigh-lexicon-data.js (Lot 17, LCode-03).
// Dépendances : amazigh-lexicon-data.js.
// API exportée : amazighEntry(frText, code), hasAmazighWord(frText, code).
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-amazigh-qa.mjs, tools/test-lot2-langues.mjs.
// v10.7 : lexique amazigh (dossier Drive « kalimati-amazigh-final », relu et corrigé par Claude).
// 90 mots des cartes de départ + 20 mots du pack « Vie au village », pour 4 variétés marocaines séparées :
// - shi : Tachelhit (Souss & Anti-Atlas)
// - tzm : Tamazight du Maroc central (Moyen & Haut Atlas)
// - rif : Tarifit (Rif & Oriental)
// - zgh : Tamazight standard marocain (IRCAM)
// Chaque mot : { lat: lettres latines, tif: tifinagh }. Le tifinagh suit le latin (convention IRCAM, le « e » muet ne s'écrit pas).
// À FAIRE RELIRE PAR DES LOCUTEURS NATIFS avant de présenter ces mots comme justes (grille de relecture dans le Drive).
// Le mot est retrouvé par le texte français de la carte : un mot renommé par le parent reste en français.
// Aucune donnée d'enfant. Zéro mélange avec le kabyle (kab).

import { AMAZIGH_ENTRIES as ENTRIES } from './amazigh-lexicon-data.js';

function norm(text) {
  return String(text || '').replace(/[’]/g, "'").trim().toLowerCase();
}

const LEXICON = new Map(
  ENTRIES.map(([fr, shi, tzm, rif, zgh]) => [norm(fr), { shi, tzm, rif, zgh }]),
);

// 11.07 (réponse 10) : la carte « Donner » s'appelle « Donne-moi ». Le mot amazigh relu reste le même (« Fk », « Wš », « Uš » : « donne »).
// « Donne-moi » en amazigh attend un locuteur natif : rien n'est inventé.
const RENOMMES = { 'donne-moi': 'donner' };

export function amazighEntry(frText, code) {
  if (!['shi', 'tzm', 'rif', 'zgh'].includes(code)) return null;
  const mot = norm(frText);
  const hit = LEXICON.get(RENOMMES[mot] || mot);
  if (hit && hit[code]) return hit[code];
  const self = /^(.*)\(Moi\)\s*$/i.exec(String(frText || ''));
  if (self) {
    const me = LEXICON.get('moi')?.[code];
    if (me) {
      const prefix = self[1].trim();
      return {
        lat: prefix ? `${prefix} (${me.lat})` : me.lat,
        tif: prefix ? `${prefix} (${me.tif})` : me.tif,
      };
    }
  }
  return null;
}

export function hasAmazighWord(frText, code) {
  return Boolean(amazighEntry(frText, code));
}
