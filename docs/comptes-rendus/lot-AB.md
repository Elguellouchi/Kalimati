# Lot AB — Kalimati prête pour l'App Store et Google Play (v10.96)

Branche : `lot-ab-conformite-stores`, partie de `lot-aa-manques-guides` (Lot AA, 10.95, pas encore dans `essai`).
Fait directement par Claude, à la demande d'Aziz (« Fais les corrections par opus directement », 20 déc. 2026).
Base : l'analyse `ANALYSE_STORES_KALIMATI.md` (scanners mjmirza/app-store-compliance et furkancingoz/app-store-review-skill).

## Ce qui change pour la famille

- **Dans le navigateur (site, app.kalimati.ma) : rien ne change**, sauf un lien « Politique de confidentialité » dans le menu adulte, section « Aide et confidentialité ».
- **Dans l'application des stores (iPhone, iPad, Android) :**
  - Tout reste sur le téléphone. Le Mode équipe, la synchronisation et l'Espace Pro Cloud restent sur la version web. Une phrase le dit, en français, en arabe et en darija (lettres arabes et latines).
  - Le compteur anonyme d'installations ne part pas : le store compte déjà.
  - Une vibration très légère quand l'enfant touche une carte. Rien si « mouvement réduit » est choisi.
  - Barre d'état et écran de lancement natifs, couleur Kalimati.
- **Pour Apple :** fichier de confidentialité (aucun suivi, aucune donnée collectée), déclaration de chiffrement, architecture moderne (arm64), numéro de build 1096.

## Exigences faites

- L AB-01 : textes de l'appli des stores en 4 écritures, sans mot médical ni promesse « bientôt » (`modules/store-app.js`).
- L AB-02 : Mode équipe impossible dans l'appli des stores (`network-policy.js`), interrupteurs figés dans 3 écrans (Réseau, Socle clinique, tableau parent).
- L AB-03 : compteur d'installations coupé dans l'appli des stores (`install-count.js`, carte Réseau).
- L AB-04 : Espace Pro Cloud remplacé par une note dans l'appli des stores ; le cabinet local marche comme avant.
- L AB-05 : lien vers https://www.kalimati.ma/confidentialite dans le menu adulte (s'ouvre seulement sur toucher).
- L AB-06 : retour haptique léger au toucher d'une carte (plugin Haptics), coupé en mouvement réduit.
- L AB-07 : `PrivacyInfo.xcprivacy` (ajouté au projet Xcode), `ITSAppUsesNonExemptEncryption = false`, `arm64` au lieu de `armv7`.
- L AB-08 : plugins Capacitor gratuits (MIT) `@capacitor/status-bar` 9.0.2, `@capacitor/splash-screen` 9.0.2, `@capacitor/haptics` 9.0.0, synchronisés pour iOS et Android.
- L AB-09 : version 10.96 partout (web, Android 1096, iOS 10.96 build 1096), `store-app.js` précaché, test `tools/test-lot-ab.mjs` branché.
- Fiches stores mises à jour : `docs/stores/fiches-stores.md` (questionnaires : « aucune donnée collectée »).

## Exigences non faites et pourquoi

- **Page de confidentialité sur kalimati.ma** : elle n'existe pas encore (page introuvable le 20 déc.). Elle se publie sur le dépôt du site, avec le « Publie » d'Aziz. Brouillon : `docs/stores/confidentialite.md`.
- **Lien « Supprimer mon compte »** : inutile, l'appli des stores n'a plus de compte.
- **Essai sur un vrai téléphone** : pas possible ici. La construction Android et iOS tourne sur GitHub (`mobile.yml`).

## Tests lancés et résultat

`npm test` (tous les tests sans navigateur, dont `tools/test-lot-ab.mjs`) : réussi, code de sortie 0.
20 dernières lignes de `test.log` :

```
✅ L AB-03 — aucun compteur dans l’appli des stores, la carte Réseau le dit
✅ L AB-04 — Espace Pro Cloud : note dans l’appli des stores, cabinet local inchangé
✅ L AB-05 — lien « Politique de confidentialité » dans le menu adulte, ouvert seulement sur toucher
✅ L AB-06 — retour au toucher léger dans l’appli, coupé en mouvement réduit, rien dans le navigateur
✅ L AB-07 — iOS : confidentialité Apple (aucun suivi, aucune donnée), chiffrement déclaré, arm64, build 1096
✅ L AB-08 — barre d’état, écran de lancement et retour haptique branchés sur iOS et Android
✅ L AB-09 — version 10.96 alignée (web, Android, iOS), store-app.js précaché, test branché
✅ Lot AB : appli des stores conforme (confidentialité, chiffrement, Mode équipe fermé, briques natives), navigateur inchangé.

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

Scanners de conformité relancés après les corrections :
- mjmirza/app-store-compliance : avant 1 critique et 8 élevés, après 1 critique et 2 élevés. Le « critique » restant (suppression de compte) vient du code d'inscription de la version web : dans l'appli des stores, cet écran n'est plus montré. Les 2 « élevés » (stockage local) sont des faux positifs pour une appli sans serveur.
- furkancingoz/app-store-review-skill : 0 bloquant, 0 alerte, 4 vérifications à faire à la main (iPad, build signé, captures « iPhone Duo » et SDK iOS 27 à partir d'avril 2027).

Les tests dans un vrai navigateur (Playwright) tournent sur GitHub après l'envoi.

## Vérifié sur quels appareils

Aucun appareil réel. Tests dans Node 22, synchronisation Capacitor avec Node 24.

## Questions pour Aziz

1. **Chiffrement** : Kalimati n'utilise que le chiffrement du téléphone et du navigateur. J'ai mis « non » à la question Apple sur le chiffrement spécial. C'est ta déclaration : confirmes-tu ?
2. **Textes arabes et darija** : à faire relire par un locuteur natif.
3. **Page de confidentialité** : on la publie sur kalimati.ma (dépôt du site) ?
