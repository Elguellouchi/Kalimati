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

## Défauts connus
- Bouton « phrase » de Parler : 105 formes de verbes et 27 mots accordés ou avec article n'ont pas d'enregistrement. La voix du téléphone les dit.
- 20 cartes des packs à ajouter n'ont pas d'enregistrement : la voix du téléphone les dit.

## Reste (attend le septième passage de voix)
- Pingouin : بطريق. Caissier : كيسيي (écriture à valider par Aziz). Gants : ليڭات, avec un vrai « g ».
- Jeu des couleurs D.2 : neuf phrases sans son.
