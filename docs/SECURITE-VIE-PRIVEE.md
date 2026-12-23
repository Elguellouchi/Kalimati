# Kalimati — sécurité et vie privée

Ce document décrit ce que l'application fait vraiment avec les données de la famille.
Il ne remplace aucun avis officiel : il explique simplement où vont les informations.

## Par défaut, tout reste dans le téléphone

- Les cartes, les photos, les voix enregistrées, les essais, les journaux et les séances de mesure
  sont gardés dans la base locale du téléphone (IndexedDB). Aucun serveur ne les reçoit tant qu'un
  adulte n'a pas activé une fonction réseau décrite plus bas.
- Sur iPhone, toutes ces données (photos et voix comprises) suivent la sauvegarde du téléphone, iCloud ou
  ordinateur, si la famille l'a allumée : un nouvel iPhone les retrouve. Kalimati n'envoie rien lui-même.
  Sur Android, l'application des stores est exclue de la sauvegarde Google. (Réponse 72 d'Aziz, 23 déc. 2026.)
- L'application démarre en « Mode Socle Clinique » : une seule requête part, le compteur anonyme
  d'installations décrit plus bas ; elle ne contient rien sur la famille. Le « Mode équipe »
  (Progrès → Réseau) autorise ensuite certaines fonctions, une par une.
- Les photos et les voix ne partent jamais pendant le toucher d'une carte ni pendant l'impression.
  Les feuilles à imprimer sont fabriquées dans le téléphone, à partir des images déjà présentes.
- Le mode « séances de mesure » compte seulement des messages et des durées. Il reste local.
  Il ne part ni dans la sauvegarde, ni dans la synchronisation, ni dans le cloud.

## Ce qui peut sortir, seulement si un adulte l'active

Sauf l'exception signalée ci-dessus, chaque ligne est une fonction précise, jamais automatique. Sans le « Mode équipe », aucune de ces fonctions ne part.
Le tableau dit aussi comment l'arrêter. Un surnom de dossier de l'Espace Pro ne figure dans aucune
ligne : il reste toujours dans le téléphone.

Exception : le compteur d'installations part par défaut ; un adulte peut l'arrêter.

| Fonction | Ce qui part | Où | Chiffré ou non | Comment l'arrêter |
|---|---|---|---|---|
| Compteur d'installations (anonyme, actif par défaut) | Un « +1 », une seule fois par appareil, et un second une seule fois si l'appli est ouverte depuis l'écran d'accueil. Il contient seulement : le jour, le type d'appareil (iPhone, Android, ordinateur) et l'adresse utilisée (app.kalimati.ma ou l'ancienne adresse). Aucun identifiant d'appareil, aucun prénom, aucune photo, aucune voix, aucune donnée sur l'enfant. Le serveur garde un total par jour, pas une ligne par téléphone, et pas l'adresse IP | Supabase, projet public de Kalimati, table de totaux | Connexion https ; le « +1 » n'est pas chiffré car il ne dit rien de la famille | Progrès → Réseau → décocher « Compter cette installation » |
| Synchronisation entre adultes (Mode équipe) | Cartes (mots et réglages), essais, journaux de suivi, bilans, carnet du jour et ses notes, histoires, routines, objectifs et profil local s'il est renseigné ; photos et voix seulement si le parent coche « inclure exceptionnellement » (elles restent alors 7 jours dans le paquet, pour que chaque téléphone les reçoive) | Supabase, projet public de Kalimati | Oui : paquet chiffré AES-256-GCM avec la clé familiale avant l'envoi | Progrès → Réseau → désactiver le « Mode équipe », ou ne pas toucher « Synchroniser » ; supprimer le paquet du serveur depuis le même écran |
| Étude clinique (consentement séparé) | Identifiant tiré au hasard, tranche d'âge, scores ATEC (total et 4 parties) avec la date des bilans, longueur des phrases (LME/MLU), nombre d'essais, taux d'autonomie, nombre de moments difficiles notés (ABC) et nombre de jours d'utilisation. Jamais de nom, photo, voix ni phrase | Supabase, table de l'étude | Non : données pseudonymisées, sans nom | Retirer le consentement dans l'écran de synchro ; le « Mode équipe » doit aussi être actif pour que l'envoi ait lieu |
| Espace Pro (thérapeute connecté) | Code KALI-XXXX du dossier, scores des fiches de suivi, email et numéro professionnel du praticien, jetons de connexion | Supabase, tables de l'Espace Pro | Non : fiches pseudonymisées en clair côté serveur | Se déconnecter de l'Espace Pro, archiver ou révoquer un dossier ; désactiver le « Mode équipe » coupe tout |
| Images ARASAAC et Wikipédia | Le mot affiché ou cherché, pour retrouver une image ; l'image revient dans le téléphone | api.arasaac.org, static.arasaac.org, Wikipédia / Wikimedia | Non : le mot voyage en clair | Éteindre la recherche d'images en ligne, ou désactiver le « Mode équipe » ; les images déjà gardées restent utilisables hors ligne |
| Packs thématiques | Les mots des cartes du pack, pour télécharger leurs pictogrammes ARASAAC | api.arasaac.org et static.arasaac.org | Non : les mots voyagent en clair | Ne pas installer de pack ; désactiver le « Mode équipe » ; un pack déjà installé reste dans le téléphone |
| Reconnaissance de la voix par Google | La voix de l'enfant, le temps d'être comprise en texte | Serveurs de Google, via le navigateur Chrome | Non : le son est analysé par Google | Laisser l'interrupteur « Autoriser la reconnaissance par Google » éteint (par défaut), ou désactiver le « Mode équipe » |

## Aucun prénom d'enfant dans les fichiers du projet

- Le code, les tests et les documents du dépôt ne contiennent aucun prénom réel, aucune photo
  et aucune phrase d'enfant.
- Les écrans réservés aux adultes n'affichent jamais de prénom sur un document destiné au partage :
  les pieds de page d'impression écrivent seulement « Kalimati », la catégorie et la date.
- Dans l'Espace Pro, le surnom tapé par le soignant (« Surnom (reste dans ce téléphone) ») est
  enregistré seulement dans la fiche locale du téléphone. Le serveur ne reçoit que le code
  KALI-XXXX et les scores.

## Hors ligne

- L'application fonctionne sans internet grâce au cache du téléphone.
- Les erreurs attrapées sont notées dans un journal local, sans prénom, sans voix et sans photo.
- Sans synthèse vocale ou sans cache du navigateur (certains iPhone), l'application reste utilisable.

## Sauvegarde

- La sauvegarde est un fichier que le parent choisit de créer. Par défaut, elle ne contient pas
  les photos ni les voix.
- Le parent peut décider d'inclure les photos et les voix, ou de chiffrer le fichier par un mot de passe.
- Le journal des mots n'est inclus que si le parent le coche. Les séances de mesure n'y entrent jamais.
