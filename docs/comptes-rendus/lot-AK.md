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

## Septième passage de voix (22/12 et 23/12)
- Aziz a écouté les 284 textes (verdict du 23/12, 00:20) : 119 premiers essais gardés, 151 autres essais choisis, 14 refusés.
- 271 sons en place, et la copie des 14 mots rangés sous deux noms (carte et jeu). Mesures : durée, fin, silence au milieu, aucun à revoir.
- Textes activés avec leurs sons (`activer7.py`) : 40 mots, طواليط à la place de بيت الما, بطريق, كيسيي, 64 consignes de jeux, 6 phrases avec les mots d'Aziz (مضلّ، ملايا، نونوس، مناديل), « je dors » كننعس.

## Les 14 sons refusés : ce qui est dit à leur place
- الضو (écrit ضو avant), فخور : le son déjà en ligne, à refaire.
- الدوا (carte Médicament, écrit دوا avant) : la voix du téléphone, comme sur le site.
- كناكل, تعطي, كيرسم, فخورة, للجردة : dans une phrase composée au présent, les cartes sont dites une par une par la vraie voix. Pareil pour حزينة et لدار.
- Un légume, ce qui sert à manger, ce qui sert à ranger, « derrière la boîte », « de couleur jaune » avec un nom : consigne en arabe classique, comme sur le site, avec la vraie voix.
- Ce qu'on trouve dans la salle de bain : « شي حاجة ديال بيت الحمام », déjà accepté.

## Défauts connus
- Voix du téléphone : الدوا (son refusé) et فدان (mot à valider par Aziz).
- 12 petits mots du passé et du futur sans enregistrement (كنت، كانت، كان، غادي، غادة، نبغي، تبغي، يبغي، نكون، تكون، يكون، بغات) : dans Parler, le bouton de la phrase au passé ou au futur est dit par le téléphone, comme sur le site. Au présent, la vraie voix.
- 8 formulations de consignes et de bravos n'ont pas d'enregistrement : en darija, l'application en dit une autre à leur place (`SANS_SON` dans ex-i18n.js).
- 6 noms de groupe sans enregistrement (boissons, insectes, dans le ciel, instruments, pour les pieds, véhicules de secours) : en darija, les jeux de tri et d'intrus prennent un autre groupe (`groupesDits`).

## Voix du téléphone trouvée aux niveaux élevés (23/12)
- Chaque jeu a été ouvert 12 fois à 9 niveaux : 7 jeux parlaient encore avec la voix du téléphone, sur le site aussi.
- Compter des objets : « شحال بالكل؟ » puis le nombre. Calculs : le jeu choisit une question enregistrée, chaque résultat en garde une au moins (`aSaVoix`). « Qui … ? » : 2 verbes sans son ne sont plus demandés.
- Fins de jeu (jeton, repas, passes, collier, tracé, échanges, compte à rebours) et changements d'activité : seulement des mots d'Aziz déjà enregistrés.
