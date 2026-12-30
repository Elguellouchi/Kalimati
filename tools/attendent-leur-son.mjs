// attendent-leur-son.mjs — 11.07 : mots relus par Aziz (23/12/2026) dont le son d'Achird n'est pas encore livré. Vide depuis le 18e passage (30/12/2026, « triangle »). Liste fermée, pour les contrôles seulement.
// Une seule liste pour tous les contrôles : quand un son arrive dans voix/index.json, sa ligne doit partir d'ici (les contrôles le demandent).
// Tant qu'il reste une ligne, cette version ne doit pas être publiée : la voix du téléphone dirait ces mots à la place d'Achird.
// Utilisé par : test-lot-ad, test-lot-ak, test-lot-al-donnees, test-reponses-w.
export const ATTENDENT_LEUR_SON = {
};
export const TEXTES_ATTENDUS = [...new Set(Object.values(ATTENDENT_LEUR_SON))];
