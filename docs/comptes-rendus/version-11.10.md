# Version 11.10 — cadenas fermé, l'écran est à l'enfant

Demande d'Aziz, le 24/12 à 15:03 : « l'espace pedopsychiatre apparait sur l'ecran d'accueil même quand le cadenas est fermé ». À 15:09, sur « الأرطوفونيست » : « Oui, dans l'appli aussi ». À 15:17 : « Oui, publie la 11.10 ».

## La cause
`homeStrip()` (profile-journey.js) lisait le profil de l'appareil, jamais le cadenas, depuis le Lot U (10.91). Cadenas fermé, le bloc du professionnel restait donc sur l'accueil de l'enfant, portes grisées. Deux essais du Lot U attendaient même ce comportement : ils sont corrigés.

## Ce qui change
- **Accueil :** cadenas fermé, le bloc du professionnel (orthophoniste, Psy, école) n'est plus là : l'accueil est le même que chez un parent. Cadenas ouvert, le bloc revient avec toutes ses portes. Il part dès que le cadenas se referme, sans recharger. L'état grisé, sa phrase et ses styles sont enlevés.
- **Démarrage professionnel, dernière étape :** « Sur l'accueil, quand le cadenas est ouvert, vous trouverez : », puis comment ouvrir le cadenas. En français, darija et arabe.
- **Fenêtres d'adulte qui se chargent :** l'assistant de configuration, « Résumé pour le rendez-vous », les objectifs de la période et le journal ABC mettent un instant à se charger. Cadenas refermé pendant ce temps, ils s'ouvraient par-dessus l'écran de l'enfant. Le cadenas est relu juste avant l'ouverture.
- **Darija en lettres arabes :** « الأرطوفونيست » devient « أخصائي النطق », aux sept endroits où le mot était écrit.
- **Page A4 des deux espaces, partagée depuis l'iPhone :** la feuille ouverte seule collait les nombres aux mots (« 10sur 10 jours »). Une ligne par mesure, un nombre séparé de son texte.

## Laissé tel quel, à dire
- « l-ortofonist » (plan-pro.js) et « Ortofonist » (carnet-i18n.js), en darija écrite en lettres latines.
- « ورشة الأرطوفونيا » en arabe classique (section-i18n-ar.js). Le plan en arabe (plan-pro.js) reprend ce titre.
- En arabe classique, le profil dit « أخصائي تقويم النطق » et le reste de l'application « أخصائي النطق ».
- Dans le carnet, « Qui note ? » propose « أخصائي » (le psy) à côté de « أخصائي النطق ».

## La ronde des écrans, cadenas fermé
Une ronde ouvre chaque écran en mode adulte (profil Psy, deux touchers de profondeur), referme le cadenas et compare avec ce que l'enfant voit d'habitude. 133 écrans vus. 43 n'ont pas pu être rejoués au second toucher (filtres du suivi, cabinet) : le premier niveau de ces écrans, lui, a été vu.
- Corrigé : les quatre fenêtres ci-dessus.
- « Mon cabinet » : le cadenas fermé remplace l'écran par « réservé aux adultes ». Aucun dossier ne reste lisible.
- Résumé, carnet et fiches ouverts : la fenêtre couvre tout l'écran, cadenas compris. On la ferme d'abord.
- Pas changé, choix à faire : dans Parler, une ligne repliée « Options adultes » reste visible cadenas fermé. « Je montre » y sert pendant que l'enfant parle.
- Pas changé : certaines listes de jeux portent un nom d'objectif écrit pour l'adulte.

## Contrôles
- `tools/e2e/lot-u-profils.spec.mjs` : un essai par métier (fermé, ouvert, refermé), le démarrage, l'école sans jeux, et les fenêtres lentes. L'essai du profil Psy et celui des fenêtres échouent sur la 11.09.
- `tools/e2e/lot-am-espaces.spec.mjs` f : dans l'application iPhone simulée, la fiche, le plan et la feuille passent par le partage du téléphone, un plan reçu s'ouvre, aucune demande à internet.
- « أخصائي النطق » mesuré à 320 points de large : démarrage, profil, « لمن هاد الورقة؟ », plan reçu, carnet. Aucun texte coupé.

## Pas vérifié
- Un vrai iPhone et un vrai Android.
- Les textes arabes et darija, à relire : `TEXTES_A_RELIRE.csv`, 281 lignes.

## Deux essais qui lisaient trop tôt
Ils existaient avant la 11.10 et ne disaient rien de faux sur l'application. `tools/test-reponses-c.mjs` (réponse 51) attendait 30 ms fixes : sur une machine chargée, il échouait aussi sur la 11.09. `tools/e2e/lot-t-compteur.spec.mjs` (LT-14) lisait le nombre d'essais avant que la réponse soit rangée. Les deux attendent maintenant le bon état, avec les mêmes contrôles.
