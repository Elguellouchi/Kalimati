# Brouillon — fiche Google Play « Kalimati Autisme » (25 déc. 2026)

Statut : brouillon. Rien n'est envoyé à Google. Rien n'est créé dans la Play Console.
Version à envoyer : pas choisie (11.10 ou la version avec les 11 corrections). Code vérifié : 3990b7b (11.10).
Textes repris des phrases acceptées par Aziz pour Apple le 24 déc. (FICHE_APP_STORE_11.07.md §0).
Arabe : à faire relire par un locuteur natif. Les questionnaires sont des propositions : Aziz les remplit et les envoie.
Règle : aucun mot « soigne », « diagnostic », « thérapie », « validé médicalement », « guéri ».

## 1. Fiche du store

| Champ | Limite Google | Proposition |
|---|---|---|
| Nom de l'appli | 30 | **Kalimati Autisme** (16) — même nom qu'Apple et que le compte. Choix final à Aziz. |
| Description courte | 80 | Images qui parlent, en français, darija et arabe. Sans compte, sans publicité. (78) — sans « Gratuit » : l'aide Google (page « Add preview assets », 9866151) demande d'éviter le prix dans la description courte. |
| Catégorie | — | Éducation |
| E-mail | — | contact@kalimati.ma |
| Site | — | https://www.kalimati.ma |
| Confidentialité | — | https://www.kalimati.ma/confidentialite |

### Description longue (français, 4 000 max)

Kalimati aide un enfant qui ne parle pas encore à se faire comprendre avec des images qui parlent.
Il touche une image : l'application dit le mot, en français, en darija ou en arabe.

POUR LES PARENTS
• Une grille prête en trois minutes, sans compte.
• Vos photos et votre voix sur les cartes.
• La journée en images, les émotions, un coin calme.
• Des jeux guidés qui suivent le rythme de l'enfant.

POUR LES ORTHOPHONISTES
• Ateliers guidés : souffle, syllabes, miroir.
• Plusieurs enfants suivis sur le même appareil, avec des fiches sans prénom ni photo.

POUR LES PÉDOPSYCHIATRES ET PSYCHOLOGUES
• Fiches de suivi remplies par les familles.
• Graphiques simples de l'usage au fil des semaines.

POUR L'ÉCOLE
• La grille de l'enfant en classe et la journée en images.

VIE PRIVÉE
• Rien n'est envoyé à Kalimati. Vos données restent sur l'appareil. Elles ne partent pas dans la sauvegarde Google.
• Pas de compte, pas de publicité, aucun suivi.
• Marche sans internet.
• Les espaces adultes sont protégés par un cadenas.

Kalimati est gratuit, sans achat intégré. (Description longue : la règle Google sur les métadonnées, page 9898842, interdit le prix dans le titre, l'icône et le nom du développeur, pas dans la description.)
Kalimati est un outil de communication. Il ne remplace pas l'avis d'un professionnel.

Différence avec Apple : « et dans sa sauvegarde iCloud si elle est allumée » devient « Elles ne partent pas dans la sauvegarde Google »,
car Android coupe la sauvegarde (mobile/android/app/src/main/AndroidManifest.xml : allowBackup="false", fullBackupContent="false", dataExtractionRules).
Les 3 lignes proposées le 24 déc. pour les deux espaces pro (sans réponse d'Aziz) ne sont pas ajoutées ici.

### Description longue (arabe, à relire)
Reprendre la description arabe de FICHE_APP_STORE_11.07.md, en remplaçant la ligne de la vie privée par une phrase sur la sauvegarde Google (à faire écrire et relire par un locuteur natif).

## 2. Questionnaires Google — propositions, avec la preuve dans le code

1. Accès à l'appli : « Toutes les fonctions sont disponibles sans accès spécial », avec une note :
   « Les espaces adultes s'ouvrent en gardant le doigt 3 secondes sur le cadenas, en haut. »
   - Preuve : modules/parent-lock.js (appui long de 3 secondes) ; Espace Pro fermé dans l'application des stores : modules/pro-cabinet.js:125 et :331 (isStoreApp).
2. Annonces : **Non**.
   - Preuve : mobile/package.json ne contient que Capacitor (core, android, ios, filesystem, haptics, share, splash-screen, status-bar, text-to-speech). Aucun SDK de publicité.
3. Classification du contenu (IARC) : catégorie « Référence, actualités ou éducation ». Violence, peur, sexualité, langage grossier, drogues, jeux d'argent : **non**.
   - Échanges entre utilisateurs : **non** (aucune messagerie ; les fichiers passent par la feuille de partage du téléphone, sur un geste de l'adulte : @capacitor/share).
   - Partage de la position : **non** (aucune permission de position dans AndroidManifest.xml).
   - Achats numériques : **non**.
   - Point d'attention : les noms « Mcdo » et « Coca-cola » sont écrits sur deux cartes (dessins neutres, sans logo). Pas d'effet sur l'IARC, à savoir pour la règle des marques.
4. Public cible : l'enfant utilise l'appli → tranches d'âge à choisir par Aziz (moins de 13 ans compris).
   Conséquence : règles « Familles » de Google. Ce qui les respecte déjà : aucune publicité, aucun SDK tiers, aucune donnée collectée, aucune position.
5. Sécurité des données : **« Aucune donnée collectée ni partagée »**.
   - Preuves : mode équipe toujours faux dans l'application installée : modules/network-policy.js:42 (isTeamMode … && !isNativeApp()) et :46 ;
     compteur coupé : modules/install-count.js:284 ; Espace Pro coupé : modules/pro-cabinet.js ; ARASAAC et images en ligne dépendent du mode équipe : modules/arasaac.js (requireTeamMode), modules/online-bank.js:96.
   - Essai automatique : tools/e2e/lot-am-espaces.spec.mjs, essai f (application simulée, aucune requête hors de l'appareil).
   - Suppression de compte : aucun compte dans l'appli.
6. Déclaration « applis de santé » : obligatoire. Kalimati est un outil de communication et d'éducation, sans fonction médicale. La case à cocher reste le choix d'Aziz.
7. Application gouvernementale, fonctions financières, actualités : **non**.

## 3. Fichiers préparés (dossier google-play/)
- icone-512-google.png : 512 × 512, PNG avec transparence (RVBA), 17 Ko. Google : « PNG 32 bits (avec canal alpha) », 1 024 Ko au plus.
- presentation-A.png et presentation-B.png : 1024 × 500, sans transparence (deux propositions).
- Captures téléphone : captures-google/android-phone/fr et /ar, 1030 × 1830 (rapport 1,78 ; Google accepte jusqu'à 2,3 selon la page anglaise, « le double » selon l'ancienne page française). L'image 01 ne montre pas le numéro de version à cette taille (vérifié en français et en arabe le 25 décembre). L'image 02 sera à refaire quand le mot coupé « jouer au trampol.. » sera corrigé dans l'application.

## 4. Clé d'envoi — proposition (aide Google, réponse 9842756)
- Deux clés : la clé de signature de l'appli est gardée par Google (« Signature d'application Play », recommandée, créée par Google au premier envoi) ;
  la clé d'envoi est gardée par le développeur et sert à signer chaque paquet envoyé.
- Qui la crée : Aziz (ou moi sur son oui), une seule fois, avec keytool.
- Où la garder : deux copies chez Aziz (coffre de mots de passe + clé USB), et dans les secrets GitHub du projet (comme la clé Apple) pour que la machine GitHub signe le paquet. Le mot de passe ne s'écrit jamais dans le code ni dans le chat.
- Si elle est perdue ou volée : l'appli n'est pas perdue. Aziz crée une nouvelle clé, puis dans la Play Console : « Gérer la signature d'application Play » → « Demander la réinitialisation de la clé d'importation », avec le certificat PEM.

## Images de présentation (mise à jour 25 décembre, 11 h)

- presentation-A.png et presentation-B.png : sans « Gratuit » (mot cité par Google parmi ceux à éviter : « Free »). B dit « Sans compte · sans publicité ».
- A : quatre cartes entières, alignées en 2 × 2 (Trampoline, Ballon, Musique, Balançoire), prises dans la capture 11.10.
- Les deux : nom, phrase et cartes à au moins 112 px des bords gauche et droit, et 57 px du haut et du bas. Google ne donne pas ses zones coupées en chiffres (seulement un dessin) : marge choisie large par prudence.
- Versions arabes : presentation-A-AR-a-faire-relire.png (« كلماتي » / « صور تتكلّم ») et presentation-B-AR-a-faire-relire.png (« يلمس صورة، فينطق التطبيق الكلمة. » / « بدون حساب · بدون إعلانات »). Arabe classique, à faire relire par un natif.

## Choix d'Aziz (25 décembre, 10 h 58)

- Bannière retenue : **B**, sa réponse « Bannière B ».
  - Français : presentation-B.png.
  - Arabe : presentation-B-AR-a-faire-relire.png, à faire relire par un natif avant tout envoi.
- La bannière A reste dans le dossier, mais elle n'est pas utilisée.
- Rien n'est envoyé à Google. La suite attend la version avec les corrections.
