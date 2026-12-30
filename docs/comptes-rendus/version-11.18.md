# Version 11.18 — Lot 1 : réparer ce qui trompe

**Préparée seulement, sur la branche `lot-1-reparations`.** Rien n'est en ligne. Une mise en ligne demande un nouveau oui écrit d'Aziz.

Partie de la 11.15 (`site-cloudflare`, c0d46db). Les numéros 11.16 et 11.17 restent réservés au secours.

Les demandes d'Aziz, le 30 décembre 2026 : « Lance lot 1 », points 1.a à 1.g du projet d'amélioration. Puis « Oui, ajoute-la », pour le point 1.h.

## Ce qui change pour la famille
- **1.a** L'assistant ne demande plus de « code Bêta ». Le bouton « Inviter l'AVS / l'Orthophoniste » est parti. Un ancien lien s'ouvre toujours : il dit qu'il ne contient pas de progrès, et montre le bon chemin.
- **1.b** Un mauvais fichier est expliqué : ce qui a été reçu, puis quoi faire. Le mot « JSON » a disparu des écrans de la famille et du cabinet.
- **1.c** « Fiche de réglage » s'appelle « Imprimer mes réglages ». Le bouton est dans « Grille et cartes », loin du partage. La feuille dit qu'elle ne contient pas de progrès.
- **1.d** « Nos vraies photos » referme les réglages : la page se voit. « Plan appliqué » vient sous les yeux.
- **1.e** Cadenas refermé, l'enfant revoit toujours son accueil. Les fenêtres d'adulte se ferment aussi, avec ce qui était écrit gardé.
- **1.f** La sauvegarde donne le nom du fichier et où le chercher. Elle dit si les photos et les voix sont dedans. Elle est datée seulement quand l'adulte touche « Je l'ai trouvé ». Au retour, Kalimati demande « fille ou garçon ».
- **1.g** Neuf petits défauts sont corrigés (liste plus bas).
- **1.h** Une sauvegarde sans les photos ni les voix le dit partout, même le lendemain : « Sauvegardé, sans les photos ni les voix ». Le rappel les ajoute en un geste. « Plus tard » laisse sept jours. Une famille sans photo ni voix à elle ne voit aucune alerte.

Côté enfant, rien d'autre que 1.e ne change. Aucun rouge, aucun mot médical, aucune nouvelle voix, aucune nouvelle demande à internet.

## Les causes, et les cas pareils trouvés
| Point | Cause | Aussi corrigé, car même cause |
|---|---|---|
| 1.a | L'assistant acceptait n'importe quel code, puis Progrès disait « Activé ✅ ». Le lien `?team=` réglait seulement un nom. | Un code de thérapeute déjà écrit là est proposé dans « Partage avec le thérapeute ». La clé de secours ne parle plus de code Bêta. L'alerte sur « le code d'invitation » ne sort plus chez une famille qui n'en a pas. |
| 1.b | Chaque écran lisait le fichier, et montrait l'erreur de la machine. | Six endroits : cabinet (fichier et texte collé), plan, restauration, grille, texte reçu par QR, voix du Douar. Le téléphone grisait aussi certains bons fichiers. |
| 1.c | Trois choses s'appelaient « fiche ». Celle-ci était dans « Partage », et son résumé citait l'orthophoniste. | Les résumés « JSON ou chiffré » et « Lien, QR, fiche pour l'orthophoniste » ; le nom du fichier PDF. |
| 1.d | Les réglages restent ouverts par-dessus la page. L'aperçu du plan se referme, et la page remonte. | « Non merci », les erreurs du plan, et les messages d'un import au cabinet. |
| 1.e | Progrès et le cabinet se redessinaient sur place, avec une phrase pour adulte. | Sept fenêtres d'adulte : « Sur moi » (côté adulte), carnet du jour, « ＋ Noter », résumé, objectifs de la période, fiches conseils, une fiche conseil. Et une fenêtre encore en train d'arriver quand le cadenas se ferme. |
| 1.h | La date de sauvegarde était écrite seule. Six endroits la lisaient, chacun avec sa phrase. | La case « Inclure exceptionnellement… » décourageait : elle dit « Ajouter aussi les photos et les voix », toujours vide au départ. L'accueil et Progrès, déjà ouverts, ne changeaient pas après une sauvegarde. |
| 1.f | Le navigateur ne dit jamais où le fichier est rangé. L'écran l'affirmait, et datait la sauvegarde. La restauration marquait l'accueil guidé comme fait, seul endroit qui posait la question. | Huit phrases du même genre : fiche, plan, grille, voix, clé de secours, sauvegarde chiffrée, réglages. |

## Le point 1.h en détail
- **Une seule règle** (`modules/backup-reminder.js`), quatre réponses : jamais, complète, sans, inconnue. Une seule lecture et une seule écriture (`modules/etat-sauvegarde.js`). Les six endroits et les deux façons de sauvegarder passent par là. Aucun septième endroit ne lit la date.
- **La date et le contenu s'écrivent ensemble.** L'un sans l'autre ne compte pas : Kalimati donne la date, et n'affirme rien sur les photos. Pareil pour une date d'avant la 11.18, et pour des photos illisibles.
- **L'ordre des sauvegardes.** Une sauvegarde sans photos n'efface pas la date de la dernière avec photos. Réglages parent donne alors les deux dates. Après 14 jours, les photos sont à refaire.
- **« À elle »** : photo, vidéo ou voix de carte, image remplacée, photo d'une histoire ou de la journée, scène. Si seule la fiche « Sur moi » manque, la phrase la nomme. Les images de Kalimati et d'ARASAAC ne comptent pas. La lecture s'arrête à la première trouvée. Si elle échoue, Kalimati ne rassure pas.
- **« Plus tard »** cache le rappel des photos sept jours. Il ne cache jamais le rappel des 14 jours, qui passe devant.
- **Le fichier avec photos sort du téléphone** : le panneau demande de le garder en lieu sûr, et de l'envoyer seulement à une personne de confiance.

## Les neuf défauts du point 1.g
1. **N° 10** Préparer un plan : l'objectif en train d'être choisi et la recherche d'un mot s'effaçaient à chaque toucher.
2. **N° 11** Chercher un mot en arabe ne trouvait pas le mot montré à l'écran. Même cause dans la recherche du cabinet.
3. **N° 15** « Retirer ce plan » laissait les objectifs donnés par ce plan, sans le dire. Ils sont nommés, et l'adulte choisit.
4. **N° 16** Un plan reçu dans la journée prenait la réponse donnée le matin à l'ancien plan.
5. **N° 18** Cabinet : le surnom et le code tapés s'effaçaient en changeant d'espace. Même cause : renommer un dossier, et le formulaire du compte.
6. **N° 19** « Plan préparé » restait affiché pour l'autre professionnel.
7. **N° 20** Une marche touchée par erreur ne pouvait plus être enlevée.
8. **N° 21** Un code avec I, O, 0 ou 1 était dit « pas complet ».
9. **N° 22** La ligne d'un enfant, au cabinet, gardait du français en arabe et en darija.

## Exigences faites
- Les huit points, avec pour chacun un essai qui échoue sur la 11.15 et passe sur la 11.18.
- Une famille qui a déjà un code ou un ancien lien ne perd rien, et ne reste pas bloquée.
- Une sauvegarde de 2025, inventée, se restaure toujours.
- Chaque phrase nouvelle existe en français, darija (deux écritures) et arabe.
- Aucune carte déplacée, aucune donnée du téléphone effacée, aucune nouvelle table.

## Exigences non faites et pourquoi
- **Défaut n° 12** : il attend le choix C4 d'Aziz.
- **« Envoyer mon retour Bêta »** et les deux phrases du premier démarrage : prévus au lot 5.
- **« Options adultes » dans Parler** : prévu au lot 2.

## Défauts qui restent, vus pendant ce lot (4)
1. Le défaut n° 12, ci-dessus.
2. Après un partage réussi depuis un iPhone, le cabinet dit encore « Plan préparé. Partagez-le avec la famille ».
3. L'adresse de l'administrateur (`?admin=1`), cadenas fermé, montre encore une phrase pour adulte. Aucun bouton n'y mène.
4. « Importer une grille » montre deux fois la même petite image devant son nom. Déjà ainsi en 11.15.

## Tests lancés et résultat
- `npm test` : 160 contrôles, tous bons (157 avant ce lot, plus trois nouveaux).
- `tools/test-lot-1-reparations.mjs` : 17 parties, 2 309 vérifications. Sur la 11.15, les 17 échouent.
- `tools/test-lot-1-cadenas.mjs` : 54 vérifications. Sur la 11.15, 23 échouent.
- `tools/test-lot-1-sauvegarde.mjs` (1.h) : 11 parties, 338 vérifications. Sur la 11.15, les 11 échouent.
- `tools/e2e/lot-1-reparations.spec.mjs` : 8 essais dans de vrais navigateurs, sur les machines de GitHub. Sur la 11.15, les 8 échouent.
- Premier passage complet des navigateurs : 1 173 essais bons, 31 rouges. Aucun n'était un défaut de Kalimati : 5 anciens essais attendaient les phrases d'avant, 3 essais neufs allaient trop vite. Ils sont mis à jour, sans être affaiblis.
- Passage complet avec les points 1.a à 1.g (ecd2319) : 1 204 essais bons, aucun rouge, six machines.
- Premier passage avec le point 1.h (19f0333) : l'essai du point 1.h rouge sur chaque appareil. Il montrait un vrai défaut sur un téléphone de 320 points, corrigé.
- Dans ce passage, un essai ancien a aussi été rouge une fois : la famille installée depuis Vercel. L'ancienne 11.12, servie sans réseau, n'a pas affiché son accueil en 60 secondes. Il était vert avant, et vert au passage suivant. C'est un essai fragile, pas une preuve de défaut. À surveiller.
- Constructions iPhone et Android : bonnes. Rien n'est envoyé aux magasins.

## Images avant et après
- 48 vues, avant et après, sur un petit (360 × 640) et un grand téléphone (402 × 874). Branche `images-lot-1`, faite par la branche de contrôle `controle-images-lot-1`, jamais fusionnée.
- Les images et les petits écrans ont montré onze détails, corrigés : noms des onglets en darija, guillemets coupés en bout de ligne, « Une fille » entourée comme déjà choisie, nom du fichier à chercher, nom de fichier à l'envers en arabe, conseils oubliés dans « Retirer ce plan », mot trop long dans la pastille du haut, gestes du rappel qui ne ressemblaient pas à des boutons, haut du message « Sauvegarde prête » caché à 320 points, « j » français dans Progrès en darija et en arabe, message trop long de la sauvegarde chiffrée, qui poussait « Je l'ai trouvé » sous l'écran.

## Vérifié sur quels appareils
- Aucun navigateur n'a tourné sur la machine de travail. Les essais de navigateur tournent sur GitHub.
- Aucun vrai téléphone. Aucun parent, aucun professionnel n'a essayé.

## Questions pour Aziz
- Les phrases en darija et en arabe sont à relire par lui, dans un tableau à part.
