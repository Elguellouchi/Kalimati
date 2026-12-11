# Lot I — correction (v10.81)

Travail fait dans le worktree `lot-design-I`, à partir de `origin/essai` (`5b64d5b`, v10.80). Rien n'a été poussé.

## Ce qui change pour la famille

- L'écran Parler de l'adulte a maintenant une loupe, les familles « Verbes / Noms / Lieux » avec leur vrai nombre, une coche sur les mots relus et une ligne d'état (relus, masqués, sans voix).
- Sur un iPhone 390 × 844, la phrase en cours s'affiche en grand dans un cadre « TA PHRASE », avec trois mots réels ; une phrase de huit mots reste sur une ligne qui glisse, et sur un écran plus court le cadre s'efface au profit de la grille.
- Les suggestions complètent toujours la rangée : trois mots sûrs déjà présents sur le téléphone, jamais une seule pastille.
- Le message « image absente » ne fait plus sauter l'écran à chaque touche : il ne défile qu'à sa première apparition.
- L'atelier « Attendre son tour » tient dans un écran en trois étapes, bouton compris.
- Le menu de tri du cabinet ne dépasse plus le bord droit du téléphone.
- L'os du verrou parent parle la langue de l'interface : « Mode adulte / Restez appuyé 3 secondes » est traduit dans les 11 langues de l'interface. Les quatre langues amazighes attendent un relecteur natif, comme les autres menus du lot J.
- Le squelette du tableau de bord a été photographié pour la première fois (titre, 2 × 2 cases, fiche blanche, deux barres, note). Aucun code n'a été changé pour cela : la capture ralentit seulement les transactions IndexedDB.
- Les états vides et d'erreur douce restent réels : aucune carte inventée, aucune fausse donnée, aucun rouge.

## Mise à jour sur essai

`origin/essai` contenait déjà le lot I, le lot J, le lot K et le lot K ter. Chaque écart a d'abord été vérifié sur ce commit ; ce qui était déjà réglé est noté « déjà fait » dans le tableau. Les corrections ajoutées ici sont locales (commit `Lot I (correction) — … (v10.81)`), pas encore poussées.

## Tableau image par image

Captures : `pilotage/captures-lot-I-corr/<ID>-apres.png` (WebKit, iPhone 13, 390 × 844, thème Doux, français, sauf X09 arabe et X10 contraste). Les maquettes ne dessinent pas la barre de phrase ni la pastille « Sauvegarde » ; les captures les montrent car elles font partie de la coquille réelle.

| Image | Capture | État avant | État après | Écart restant |
|---|---|---|---|---|
| E01 | E01-apres.png | Accueil enfant conforme | Recapturé, identique | Aucun |
| E02 | E02-apres.png | Grille CAA ; une seule suggestion | Jeu de mots réels du téléphone ; trois suggestions complétées sous la grille | Avec 15 mots, la rangée de suggestions passe sous la ligne de flottaison ; elle se lit en défilant |
| E03 | E03-apres.png | Pas de cadre « TA PHRASE » sur iPhone | Cadre visible avec 3 mots, trois suggestions complétées, « Options adultes » | Les suggestions restent sous la grille (choix E02 et test reel), pas entre la phrase et la grille ; la capture remonte la zone pour montrer les deux |
| E04 | E04-apres.png | Pas de loupe, familles en texte | Loupe, Verbes 17 / Noms 24 / Lieux 5, coche « relu » et ligne d'état codées | Données de capture sans mot relu : 0 coche et ligne d'état sous la grille entière, donc hors écran |
| E05 | E05-apres.png | Jeux conforme | Recapturé | Aucun |
| E06 | E06-apres.png | Mon parcours conforme | Recapturé | Aucun |
| E07 | E07-apres.png | Exercice de matching | Matching réel, images et choix | La maquette dessine un choix réceptif, autre jeu (création de jeu interdite) |
| E08 | E08-apres.png | Exercice de matching | Matching réel | La maquette dessine la fin de niveau après 5 réussites ; non atteinte dans la capture |
| E09 | E09-apres.png | Ma journée conforme | Recapturé | Aucun |
| E10 | E10-apres.png | Émotions conforme | Recapturé | Aucun |
| E11 | E11-apres.png | Studio des visages conforme | Recapturé | Aucun |
| E12 | E12-apres.png | Coin calme conforme | Recapturé | Aucun |
| E13 | E13-apres.png | Pause adulte conforme | Recapturé | Aucun |
| E14 | E14-apres.png | Verrou en français seulement | Traduit en 11 langues ; feuille Doux sans rouge | 4 langues amazighes en attente d'un relecteur natif |
| E15 | E15-apres.png | Mot de la semaine conforme | Recapturé | Aucun |
| E16 | E16-apres.png | Mode étude conforme | Recapturé | Aucun |
| E17 | E17-apres.png | Voix amazighes conforme | Recapturé | Aucun |
| P01 | P01-apres.png | Accueil parent conforme | Recapturé avec les quatre tuiles et « Réglages et suivi » | Aucun |
| P02 | P02-apres.png | Hub réglages conforme | Recapturé | Aucun |
| P03 | P03-apres.png | Éditeur conforme | Recapturé | Aucun |
| P04 | P04-apres.png | Assistant profil conforme | Recapturé | Aucun |
| P05 | P05-apres.png | Enfants du téléphone conforme | Recapturé | Aucun |
| P06 | P06-apres.png | Sauvegarder conforme | Recapturé | Aucun |
| P07 | P07-apres.png | Options de restauration | Restauration réelle et explicite | Le rapport de fusion de la maquette n'apparaît qu'après une vraie restauration, pas sur une capture statique |
| P08 | P08-apres.png | Progrès vue d'ensemble | Quatre indicateurs réels, courbe étiquetée | Aucun |
| P09 | P09-apres.png | Objectifs PEI | Objectifs réels, états sans rouge | Aucun |
| P10 | P10-apres.png | Mots dits | Journal réel, filtres 7 / 30 / tout | Aucun |
| P11 | P11-apres.png | Lexique relu | 1 029 brouillons, 0 relu (état réel) | La maquette montre des compteurs non nuls |
| P12 | P12-apres.png | Capture montrait Progrès par erreur | Écran « Vos questions » réel : quatre réponses sourcées | Pas le carnet de questions personnelles de la maquette ; il faudrait une nouvelle table IndexedDB |
| P13 | P13-apres.png | Voix amazighes réglage | Tachelhit prêt 107/107, autres à installer | Aucun |
| P14 | P14-apres.png | Hub parent | Bouton réel de fiche de réglage | Le bouton fabrique un PDF A4 et le livre ; aucun aperçu à l'écran comme la maquette |
| P15 | P15-apres.png | Partager la grille | Lien réel, mots et taille seulement | Aucun |
| P16 | P16-apres.png | Envoyer un QR | QR réel, texte de secours | Aucun |
| P17 | P17-apres.png | Recevoir un QR | Saisie et import réels | Aucun |
| P18 | P18-apres.png | Apparence et à propos | Trois thèmes, mouvement réduit, sources | Aucun |
| P19 | P19-apres.png | Choix de la langue | 15 langues listées, noms natifs | Aucun |
| P20-1 | P20-1-apres.png | Premier lancement, accueil | Bienvenue, aperçu de grille, trois portes | Aucun |
| P20-2 | P20-2-apres.png | Premier lancement, langue | Français / darija / amazigh | Aucun |
| P20-3 | P20-3-apres.png | Premier lancement, premiers mots | Choix de mots réels | Aucun |
| P20-4 | P20-4-apres.png | Premier lancement, grille prête | Grille prête, trois cartes | Aucun |
| T01 | T01-apres.png | Espace clinique vide | État vide réel, deux portes, note locale | Aucun |
| T02 | T02-apres.png | Tri pouvait dépasser l'écran | Tri contenu ; dossiers pseudonymisés réels | Pas d'âge ni d'objectifs dans les données de capture |
| T03 | T03-apres.png | Fiche vide | Fiche réelle en attente de la première fiche | La maquette montre une fiche de démonstration remplie |
| T04 | T04-apres.png | Ateliers cliniques | Six ateliers réels, repère local | Aucun |
| T05 | T05-apres.png | Atelier long, bouton sous l'écran | Trois étapes et bouton visibles | Scénario réel « coffre » au lieu de « sablier » de la maquette |
| T06 | T06-apres.png | Parcours orthophonique | Cinq étapes réelles, 0 terminée | Aucun |
| T07 | T07-apres.png | Capture tombait sur Progrès | Écran Réseau réel : Socle clinique actif, mode équipe | Aucun |
| T08 | T08-apres.png | Synchronisation | Aucun envoi réel, file vide expliquée | La maquette montre une file en attente |
| T09 | T09-apres.png | Super-admin | Console verrouillée, phrase de passe | Aucun |
| T10 | T10-apres.png | Tableau de bord admin | Invitations 0, compteurs réels, export CSV | Aucun |
| X01 | X01-apres.png | Hors ligne | Bandeau ambre, tout fonctionne | Aucun |
| X02 | X02-apres.png | Squelette jamais capturé | Squelette réel capturé (transaction ralentie) | Aucun |
| X03 | X03-apres.png | Base endormie | Cartes de secours, bandeau ambre, titre enfant | Aucun |
| X04 | X04-apres.png | État vide perdu au rechargement | Vide stable après rechargement, deux portes | Aucun |
| X05 | X05-apres.png | Panneau image absente | Panneau ambre, carte gardée, bouton Réessayer | « Choisir une image » est réservé à l'adulte ; la capture est en mode enfant |
| X06 | X06-apres.png | Stockage presque plein | Jauge 52 %, actions réelles | Aucun |
| X07 | X07-apres.png | Mise à jour prête | Bandeau réel, Plus tard / Redémarrer | Aucun |
| X08 | X08-apres.png | Socle clinique | Diagnostic réseau réel, cache et version | Aucun |
| X09 | X09-apres.png | Textes français restants | Tout en arabe, sens droite à gauche | Aucun |
| X10 | X10-apres.png | Contraste réel | Contraste conservé, mise en page alignée | Exemple d'alerte différent de la maquette |
| X11 | X11-apres.png | Impression A4 | Deux pages réelles, cartes et pied de page | Aucun |

Bilan : 50 images « fait », 9 « partiel », 2 « pas fait » (P12 et P14, tous deux expliqués).

## Suivi des langues

- Deux clés ajoutées : `adultMode` et `holdAdult3s`.
- Traduites et régénérées par `node tools/build-locales.mjs` dans les 11 langues de l'interface : fr, dr, ar, en, es, de, it, pt, nl, tr, zh.
- Les quatre langues amazighes (shi, tzm, rif, zgh) n'ont pas de traduction inventée : les deux clés sont inscrites dans la liste documentée `AMAZIGH_TO_REVIEW` de `tools/test-lot4-qualite.mjs`, comme les six menus du lot J. Elles en sortiront après relecture par un natif.
- Aucun seuil de test baissé. La seule modification d'un test est cette liste d'attente documentée, avec sa date et son motif en commentaire.

## Tests lancés et résultat

`npm test` sur l'arbre final : exit 0, 49 scripts. Dernières lignes réelles :

```
✅ Lot design F : écran fatal dans la coque, voile de thème borné, grille vide expliquée et mode secours vérifiés.
✅ Lot design G : typographie par rôle, RTL arabe, chiffres alignés et thème contraste vérifiés.
✅ Lot design H : contraste de la bande Doux, intensités ABC sans rouge et version 10.81 vérifiés.

986 couleurs hexadécimales analysées dans 190 fichiers.
Couleurs de contenu autorisées (objets, couleurs nommées, teints) :
  modules/clinique.js : 1 — nuancier des couleurs à nommer
  modules/ex-autonomy.js : 1 — nuancier des couleurs à nommer
  modules/ex-next.js : 2 — nuancier des couleurs à nommer
  modules/ex-online.js : 1 — nuancier des couleurs à nommer
  modules/ex-visual.js : 1 — nuancier des couleurs à nommer
  modules/friends.js : 24 — teints et vêtements des personnages
  modules/nour.js : 1 — joues du personnage Nour
  modules/visuals.js : 16 — pictogrammes (pomme, ballon, chaussure) et teints du visage
Rouges non autorisés : 0
```

Suite Playwright complète, un profil à la fois, port 4173 libre avant chaque lancement :

| Profil | Résultat | Durée |
|---|---|---|
| `iphone-13-webkit` (arbre final) | 90 réussis, 26 ignorés, 0 échec | 12,2 min |
| `pixel-5-chromium` | 105 réussis, 12 ignorés, 0 échec | 8,2 min |
| `chromium-sans-caches` | 99 réussis, 20 ignorés, 0 échec | 7,4 min |
| `iphone-13-safari-reel` | 102 réussis, 14 ignorés, 0 échec | 14,0 min |

`tools/e2e/theme-doux.spec.mjs` lancé seul sur les quatre profils : 19 réussis sur chacun (1,9 / 1,2 / 1,2 / 1,9 min), 0 échec.

Captures finales : `KALIMATI_CAPTURE_LABEL=apres node tools/capture-lot-i.mjs`, sortie « fin : 61/61 captures », exit 0. Les 61 fichiers sont dans `pilotage/captures-lot-I-corr/`.

## Vérifié sur quels appareils

- Playwright `iphone-13-webkit` (390 × 844) : captures et suite complète.
- Playwright `pixel-5-chromium`.
- Playwright `chromium-sans-caches` (sans Cache API).
- Playwright `iphone-13-safari-reel` (390 × 664, barres Safari visibles).
- Thème Doux sur les quatre profils.
- Aucun téléphone physique n'a été utilisé.

## Questions pour Aziz

1. **Doublon de version v10.81** : la branche locale `lot-design-L` (lot L, non poussée) utilise aussi v10.81. Laquelle garde ce numéro ? La branche L n'a pas été touchée ni fusionnée.
2. **E03** : garder les suggestions sous la grille (comme E02 et le test iPhone court) ou les remonter entre la phrase et la grille (comme la maquette) ?
3. **E04** : la coche et la ligne d'état dépendent du vrai statut de relecture du lexique. Sur un téléphone sans mot relu, elles affichent 0. Acceptez-vous cet état réel, ou faut-il un autre repère ?
4. **P12** : « Vos questions » est aujourd'hui quatre réponses sourcées. La maquette dessine un carnet de questions personnelles ; cela demande une nouvelle table IndexedDB et une montée de version. On le fait dans un lot séparé ?
5. **P14** : la fiche de réglage A4 est fabriquée en PDF et livrée, sans aperçu à l'écran. Faut-il ajouter un aperçu imprimable ?
6. **E07 / E08** : les maquettes montrent un choix réceptif et un écran de fin de niveau. L'application propose le matching actuel et ne crée pas de nouveau jeu (règle du projet). On garde ?
7. **Amazigh** : confirmez-vous l'attente d'un relecteur natif pour « Mode adulte / Restez appuyé 3 secondes » avant traduction ?
