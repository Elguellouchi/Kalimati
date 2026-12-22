# Lot AK — Sons choisis par Aziz, robinet fermé partout (v11.06)

## Sons
- Choisis à l'écoute par Aziz (22/12/2026) : lâcher, sauter, c'est fini, écureuil, glissant.
- « رررر » : le nouveau son, écouté par Aziz, remplace l'ancien.

## Images
- Le robinet fermé remplace l'eau qui coule : douche et visage, dans les routines, les suites d'étapes et l'hygiène (4 endroits de plus). Les mains l'avaient déjà.

## Mots : une carte et un jeu disent le même mot
- Les mots choisis par Aziz le 21/12 (`lexique/darija-jeux-corrections.csv`) n'arrivaient que dans les jeux. Ils sont maintenant sur les cartes : lexique, cartes de départ et packs.
- Une carte déjà rangée sur un téléphone prend le nouveau mot à l'ouverture (`modules/mots-corriges.js`). Une carte changée par la famille n'est jamais touchée.
- Gardés différents exprès : gâteau, eau, poussin, moto, rond, cuisinier (choix d'Aziz attendu) ; récréation, poisson, piscine, miel, mouton, vache (packs, jamais choisis).
- Les 24 cartes d'urgence de l'espace clinique prennent aussi ces mots en darija.
- `tools/test-lot-ak.mjs` échoue si une carte et un jeu donnent deux mots, ou si une nouvelle carte arrive sans son.

## Septième passage de voix (22/12, 285 sons)
- Premiers choix, contrôlés par mesure (durée, fin, silence au milieu). Pas encore écoutés par Aziz : ceux qu'il refuse seront remplacés.
- Textes activés avec leurs sons (`activer7.py`) : 40 mots, طواليط à la place de بيت الما, بطريق, كيسيي, 64 consignes de jeux, 6 phrases avec les mots d'Aziz (مضلّ، ملايا، نونوس، مناديل), « je dors » كننعس.
- Un même mot rangé sous deux noms (carte et jeu) prend le même son : 14 mots.

## Défauts connus
- Sans enregistrement : حزينة et لدار (aucun essai reçu), فدان (mot à valider par Aziz). La voix du téléphone les dit.
- 8 formulations de consignes et de bravos n'ont pas d'enregistrement : en darija, l'application en dit une autre à leur place (`SANS_SON` dans ex-i18n.js).
