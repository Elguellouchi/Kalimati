# Kalimati — sécurité et vie privée

Ce document décrit ce que l'application fait vraiment avec les données de la famille.
Il ne remplace aucun avis officiel : il explique simplement où vont les informations.

## Tout reste dans le téléphone

- Les cartes, les photos, les voix enregistrées, les essais, les journaux et les séances de mesure
  sont gardés dans la base locale du téléphone (IndexedDB). Aucun serveur ne les reçoit.
- Les photos et les voix ne partent jamais pendant le toucher d'une carte ni pendant l'impression.
  Les feuilles à imprimer sont fabriquées dans le téléphone, à partir des images déjà présentes.
- Le mode « séances de mesure » compte seulement des messages et des durées. Il reste local.
  Il ne part ni dans la sauvegarde, ni dans la synchronisation, ni dans le cloud.

## Aucun prénom d'enfant dans les fichiers du projet

- Le code, les tests et les documents du dépôt ne contiennent aucun prénom réel, aucune photo
  et aucune phrase d'enfant.
- Les écrans réservés aux adultes n'affichent jamais de prénom sur un document destiné au partage :
  les pieds de page d'impression écrivent seulement « Kalimati », la catégorie et la date.

## Hors ligne

- L'application fonctionne sans internet grâce au cache du téléphone.
- Les erreurs attrapées sont notées dans un journal local, sans prénom, sans voix et sans photo.
- Sans synthèse vocale ou sans cache du navigateur (certains iPhone), l'application reste utilisable.

## Sauvegarde

- La sauvegarde est un fichier que le parent choisit de créer. Par défaut, elle ne contient pas
  les photos ni les voix.
- Le parent peut décider d'inclure les photos et les voix, ou de chiffrer le fichier par un mot de passe.
- Le journal des mots n'est inclus que si le parent le coche. Les séances de mesure n'y entrent jamais.
