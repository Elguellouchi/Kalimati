# Lot AC — Kalimati prête à partir vers TestFlight et l'App Store (v10.97)

Branche : `lot-ac-apple`, partie de `essai` (405c84d, Lot AB, 10.96).
Fait directement par Claude, à la demande d'Aziz (« assure toi de tout verrouiller pour que ça passe crème côté Apple », 20 déc. 2026).

## Ce qui change pour la famille

- **Dans le navigateur (site, app.kalimati.ma) : rien ne change.**
- **Dans l'application des stores :**
  - L'assistant de bienvenue ne parle plus de « Bêta » ni de code d'invitation.
  - La boîte « Réglages parent » de l'écran Progrès garde seulement la sauvegarde chiffrée. Le sous-lien d'équipe (WhatsApp) et le formulaire « retour Bêta » restent sur la version web.
  - Raison : Apple refuse les applis qui se présentent comme une bêta (règle 2.2), et le Mode équipe est déjà fermé dans l'appli des stores (Lot AB).
- **Pour Apple :** version 10.97, build 1097 (Android 1097).

## Exigences faites

- L AC-01 : boîte « Réglages parent » de l'appli des stores sans lien d'équipe ni « Bêta » (`modules/admin-files.js`).
- L AC-02 : assistant de bienvenue sans « Bêta » ni code d'invitation dans l'appli des stores.
- L AC-03 : envoi à TestFlight par une machine Apple de GitHub (`.github/workflows/ios-testflight.yml`, `mobile/fastlane`). Signature automatique d'Xcode avec la clé App Store Connect d'Aziz. Aucune soumission à l'examen. Étapes d'Aziz : `docs/stores/testflight.md`.
- L AC-04 : captures pour la fiche, depuis la vraie app (`tools/store-shots`, `.github/workflows/captures-stores.yml`) : iPhone 6,9 pouces 1290 × 2796 et iPad 13 pouces 2064 × 2752, FR et AR, 5 écrans, rangées dans la branche `captures-stores`.
- L AC-05 : fiche App Store FR et AR, catégorie, âge, confidentialité, notes pour le testeur Apple (`docs/stores/app-store-fiche.md`).
- L AC-06 : version 10.97 partout, test `tools/test-lot-ac.mjs` branché.

## Exigences non faites et pourquoi

- **Clé App Store Connect et secrets GitHub** : ils sont à Aziz. Il les crée et les colle lui-même.
- **Remplir App Store Connect** (textes, captures, questionnaires) : attend le oui d'Aziz sur les textes et les captures.
- **Textes encore en français quand l'app est en arabe** (exemples : « Dire la phrase », « Effacer », « Réglages parent », onglets de Progrès, « Cette semaine ») : à traduire dans un lot à part, avec relecture par un locuteur natif.
- **Essai sur un vrai iPhone ou iPad** : pas possible ici. TestFlight servira à ça.

## Tests lancés et résultat

Voir la fin de ce fichier (sortie de `npm test`).

## Vérifié sur quels appareils

Aucun appareil réel. Tests dans Node 24. Captures dans WebKit (moteur de Safari) sur GitHub, tailles iPhone 6,9 pouces et iPad 13 pouces.

## Questions pour Aziz

1. **Textes et captures de la fiche** : est-ce que je les mets dans App Store Connect ?
2. **Adresse de contact** pour la page confidentialité et la fiche : laquelle ?
3. **iPad** : je conseille de le garder (beaucoup d'enfants utilisent une tablette).

```
✅ L AB-09 — version 10.97 alignée (web, Android, iOS), store-app.js précaché, test branché
✅ Lot AB : appli des stores conforme (confidentialité, chiffrement, Mode équipe fermé, briques natives), navigateur inchangé.
✅ L AC-01 — appli des stores : sauvegarde chiffrée seulement, sans lien d’équipe ni retour « Bêta »
✅ L AC-02 — assistant de bienvenue sans « Bêta » ni code d’invitation dans l’appli des stores
✅ L AC-03 — TestFlight : machine Apple, 3 secrets d’Aziz, tests avant construction, aucune soumission
✅ L AC-04 — captures iPhone 6,9 pouces et iPad 13 pouces, FR et AR, 5 écrans, branche captures-stores
✅ L AC-05 — fiche App Store : nom, sous-titre, mots-clés dans les limites, aucun mot médical, notes pour Apple
✅ L AC-06 — version 10.97 alignée (web, Android 1097, iOS 10.97 build 1097), test branché, compte rendu

1016 couleurs hexadécimales analysées dans 238 fichiers.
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
