# Feuille de route — profils et applications iOS / Android

Date : 17 décembre 2026 · Branche : `lot-u-parcours-profils` (partie de `essai` v10.89) · Version : 10.91

## 1. Le but

- Chaque profil a son propre démarrage et son propre usage : parent, orthophoniste, pédopsychiatre ou psychologue, AVS / enseignant / éducateur.
- Kalimati devient une vraie application sur l'App Store (iPhone, iPad) et sur Google Play (Android).
- Les règles ne changent pas : tout reste sur l'appareil, aucun compte imposé, aucun mot médical interdit.

## 2. Ce qui existait déjà (lu dans le code)

| Profil | Déjà dans l'application |
|---|---|
| Parent | Démarrage en 3 étapes (langue, 1 à 3 mots, grille prête), mode adulte (cadenas 3 s), sauvegarde, routines, émotions |
| Orthophoniste | Ateliers cliniques (souffle, syllabes, miroir), parcours orthophonique, cabinet multi-patients local, Espace Pro (en ligne, sur demande) |
| Pédopsychiatre / psy | Cabinet, fiches de suivi pseudonymisées (code KALI-XXXX), questionnaire trimestriel, Espace Pro avec rôle « pédopsychiatre » |
| AVS / école | Séances de mesure avec lieu « école », intervenants dans la fiche de suivi, mode étude (jeux cachés) |

Il manquait : un démarrage pour les professionnels, et un accueil qui change selon le profil.

## 3. Ce qui est fait sur la branche

### Lot U — démarrage et accueil par profil (v10.91)
- L'encart de première ouverture garde le bouton du parent. Dessous : « Vous êtes professionnel ? » avec trois boutons.
- Démarrage pro en 3 étapes : langue (français, darija, arabe), par où commencer, espace prêt.
  - Orthophoniste : cabinet, ateliers guidés, ou grille de l'enfant.
  - Pédopsychiatre / psy : cabinet, suivi et bilans, ou grille de l'enfant.
  - AVS / école : grille, journée en images, ou séance à l'école. Case « cacher les jeux pendant la classe » cochée par défaut.
- Accueil : un pro voit d'abord ses portes (cabinet, ateliers, séance…). Les portes adultes restent derrière le cadenas.
- Mode adulte : ligne « Profil de cet appareil · Changer ». Changer de profil n'efface rien.
- Séance de mesure : le lieu habituel est déjà choisi (école ou cabinet). Rien ne change pour le parent.
- Tests : `tools/test-lot-u.mjs` (9 contrôles) et `tools/e2e/lot-u-profils.spec.mjs` (4 parcours dans un vrai navigateur).

### Lot V — coque iOS et Android (v10.91)
- Dossier `mobile/` : projets Android et iOS faits avec Capacitor 9 (licence MIT).
- L'application web reste sans dépendance. Seul `mobile/` en a (règle AGENTS.md).
- L'appli embarque tous ses fichiers : elle marche sans internet dès l'installation.
- Voix : la WebView Android n'a pas de synthèse vocale. L'appli passe alors par le plugin TextToSpeech (MIT).
- Sauvegarde et exports CSV : les téléchargements ne marchent pas dans une appli. Le fichier part par la feuille de partage du téléphone (plugins Filesystem et Share, MIT).
- Pas de cache hors ligne dans l'appli : les mises à jour arrivent par le store.
- Vie privée : pas de sauvegarde Google des données de l'enfant (Android). Micro, caméra et photos expliqués en français (iOS). Aucune permission de localisation, contacts ou publicité.
- Icônes et écran de lancement refaits depuis l'icône Kalimati.
- Construction automatique sur GitHub (`.github/workflows/mobile.yml`) : APK Android de test et appli iOS pour simulateur, sans signature. Le dépôt est public : ces minutes GitHub sont gratuites.
- Espace Pro : l'appli des stores permet la connexion, pas l'inscription (règle de suppression de compte des stores).
- Brouillons pour les stores : `docs/stores/` (page de confidentialité, textes des fiches, réponses aux questionnaires).
- Tests : `tools/test-lot-v.mjs` (9 contrôles).

## 4. Briques réutilisées, et celles écartées

| Brique | Licence | Choix |
|---|---|---|
| Capacitor 9 (core, cli, android, ios) | MIT | Retenue : appli embarquée, hors ligne, iOS et Android |
| @capacitor-community/text-to-speech 9.0.0 | MIT | Retenue : voix sur Android |
| @capacitor/filesystem 9.0.0, @capacitor/share 9.0.2 | MIT | Retenues : sauvegarde et exports |
| PWABuilder / Bubblewrap (TWA) | MIT | Écartée : Android seulement, demande le site en ligne au premier lancement |
| Cboard, AsTeRICS Grid | GPL / AGPL | Interdites par AGENTS.md |
| Bibliothèques d'accueil guidé (Shepherd, Intro.js…) | AGPL ou dépendance | Écartées : l'accueil existant suffit |

## 5. Les lots suivants

1. **Lot W — essais sur vrais téléphones.** APK Android installé à la main, iPhone par TestFlight. Parcours automatiques avec Maestro. Vérifier voix, micro, photos, sauvegarde, darija en arabe. Corriger ce qui bloque.
2. **Lot X — usage plus profond par profil.** Pédopsy : bilan trimestriel en un toucher depuis l'accueil. Ortho : plan de séance. École : modèle de journée de classe. Relecture des textes darija et arabe par un locuteur natif.
3. **Lot Y — fiches des stores.** Textes notés avec aso-skills, captures avec GlotShot. Page « Confidentialité » publiée sur kalimati.ma (obligatoire pour les deux stores). Textes FR et AR, captures d'écran, réponses « confidentialité » (Apple) et « sécurité des données » (Google).
4. **Lot Z — signature et envoi.** Avec fastlane : clés de signature gardées dans les secrets GitHub (collées par Aziz), envoi automatique vers TestFlight et vers les tests fermés de Google Play. Aziz seul touche « Envoyer pour examen ».
5. **Après le lancement.** Suivi des classements et des mots-clés avec AsoBeast et aso-keyword-toolkit.

## 5 bis. Outils pour les stores (choisis par Aziz le 19 décembre 2026)

Décision : on garde Capacitor (pas d'Expo). Aucun de ces outils n'entre dans l'appli : ce sont des outils de travail.
Rien n'est installé sur le PC d'Aziz sans son accord. Aucune clé de store n'est écrite dans le dépôt : elles iront dans les secrets GitHub, collées par Aziz.

### Avant le dépôt

| Outil | Licence | Ce qu'il fera pour Kalimati | Lot | Ce qu'il demande |
|---|---|---|---|---|
| fastlane (fastlane/fastlane) | MIT | Envoyer l'appli et les fiches aux deux stores depuis GitHub : `deliver` (App Store), `supply` (Google Play), `match` (certificats iOS). Les textes des fiches restent versionnés dans le dépôt. | Z | Ruby ; un Mac pour iOS (les machines Mac de GitHub suffisent) ; clé App Store Connect et compte de service Google Play d'Aziz |
| Maestro (mobile-dev-inc/Maestro) | Apache-2.0 | Tester 3 parcours clés sur un faux téléphone avant chaque envoi : démarrage parent, démarrage orthophoniste, grille qui parle. Complète les 766 tests navigateur. | W | Émulateur Android et simulateur iPhone (iPhone réel pas encore pris en charge). La partie « Maestro Cloud » est payante : on ne s'en sert pas. |
| aso-skills (appeeky/aso-skills) | MIT | Écrire et noter les textes des fiches (titre, sous-titre, mots-clés, Google Play), avec comptage exact des caractères. | Y | Utilisé sans compte Appeeky (les données en ligne demandent une clé payante). Relecture : jamais de mot médical. |
| GlotShot (hooosberg/GlotShot) | à vérifier (page GitHub non lue, limite du service de lecture) | Captures d'écran en français, arabe et darija, cadres d'appareil, icônes. Tourne sur l'ordinateur, sans envoi en ligne. | Y | Vérifier la licence et l'affichage de l'arabe de droite à gauche avant usage. Logiciel à installer : sur accord d'Aziz. |

### Après le lancement

| Outil | Licence | Ce qu'il fera pour Kalimati | Ce qu'il demande |
|---|---|---|---|
| AsoBeast (AsoBeast/asobeast) | AGPL-3.0 | Suivre chaque jour le classement de Kalimati et de ses mots-clés, sur l'App Store et Google Play, avec avis et alertes. | Un serveur à héberger (Docker, environ 2,5 Go de mémoire) ou leur service en ligne payant (10 USD par mois). Licence AGPL : outil séparé, jamais mélangé au code de l'appli. |
| aso-keyword-toolkit (ggapp1/aso-keyword-toolkit) | MIT | Chercher les mots-clés App Store dans 60 pays (Maroc, France, Belgique…). | App Store seulement (pas Google Play). Python 3.9 ou plus. Petit projet (10 étoiles) : à utiliser comme aide, pas comme référence. |

### Écartés
- asofast et Packpour : fastlane fait déjà leur travail.
- app-store-screenshots et appscreen-studio : doublons de GlotShot.
- Gingiris (playbook) : bon guide à lire, rien à installer.

## 6. Points à trancher avant les stores

- **Espace Pro dans l'appli.** Apple et Google exigent la suppression du compte dans l'appli si on peut créer un compte dans l'appli. Fait sur la branche : l'appli des stores cache l'inscription Espace Pro (connexion seulement, inscription sur le web). Réversible si Aziz préfère ajouter « Supprimer mon compte ».
- **Origines autorisées sur Supabase.** L'appli arrive depuis `capacitor://localhost` (iPhone) et `https://localhost` (Android). Il faudra les ajouter côté serveur pour l'Espace Pro et le Mode équipe. Changement serveur : à faire seulement avec le oui d'Aziz.
- **Public visé.** Apple : catégorie « Éducation », âge 4+, hors catégorie « Enfants » (sinon barrière parentale sur chaque lien). Google : l'enfant touche l'écran, donc répondre honnêtement que le public inclut des enfants ; Kalimati respecte déjà la politique Familles (pas de pub, pas d'identifiant, pas de localisation).
- **Mots médicaux.** Ni « soigne », ni « diagnostic », ni « thérapie » dans les fiches des stores (règle Apple 1.4.1 et AGENTS.md).
- **Chiffrement.** L'appli utilise le chiffrement standard du navigateur (AES). Apple pose la question à l'envoi : c'est une déclaration d'Aziz.
- **Données des familles.** L'appli des stores ne voit pas les données du site (autre « origine »). Une famille passe de l'un à l'autre par Sauvegarde puis Restaurer.

## 7. Ce qu'Aziz fera à la fin (et seulement lui)

1. Compte Apple Developer : 99 USD par an. Il faut un Mac une fois, ou un service de construction en ligne (Codemagic : 250 minutes gratuites par mois).
2. Compte Google Play : 25 USD une fois. Compte personnel : test fermé obligatoire avec au moins 12 testeurs pendant 14 jours avant la publication.
3. Accepter les conditions des deux stores, remplir les questionnaires (âge, santé, confidentialité), signer.
4. Dire « oui, envoie » : je prépare la signature automatique et l'envoi en test.

## 8. Risques connus

- Apple refuse parfois les « sites emballés » (règle 4.2). Kalimati marche sans internet, parle, enregistre et partage des fichiers : c'est un vrai outil, mais le refus reste possible au premier envoi.
- iPhone : la WebView garde les données de l'appli. Une sauvegarde régulière reste conseillée.
- Les premiers essais sur vrais téléphones peuvent montrer des écarts (son, micro, clavier arabe).
