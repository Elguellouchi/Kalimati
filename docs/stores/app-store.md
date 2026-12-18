# Brouillon — fiche App Store (Lot Y)

Statut : brouillon. Rien n'est envoyé. Textes arabes à faire relire par un locuteur natif.
Les réponses aux questionnaires sont des propositions : c'est Aziz qui les déclare dans App Store Connect.
Règle : aucun mot « soigne », « diagnostic », « thérapie », « validé médicalement » (règle Apple 1.4.1).

## 1. Fiche du store

| Champ | Limite | Français | Arabe |
|---|---|---|---|
| Nom | 30 | Kalimati – parler en images | كاليماتي – التواصل بالصور |
| Sous-titre | 30 | Images qui parlent, en darija | صور ناطقة بالدارجة |
| Mots-clés | 100 | CAA,communication,autisme,non verbal,pictogramme,darija,arabe,orthophonie,école | تواصل,توحد,صور,دارجة,عربية,نطق,مدرسة |
| Texte promotionnel | 170 | Un démarrage pour chaque profil : parent, orthophoniste, pédopsy, école. Tout reste sur l'appareil. | بداية لكل ملف: الوالدان، تقويم النطق، الطبيب النفسي، المدرسة. كل شيء يبقى على الجهاز. |

Description : la même que la description longue de `docs/stores/google-play.md` (FR et AR).

Nouveautés de la version 10.91 : mêmes notes que pour Google Play.

## 2. Informations générales
- Identifiant du paquet : `ma.kalimati.app`
- Catégorie principale : Éducation. Secondaire conseillée : aucune (éviter « Médecine »).
- Prix : gratuit. Aucun achat intégré.
- Appareils : iPhone et iPad.
- URL d'assistance : https://www.kalimati.ma (page d'aide à prévoir).
- URL de confidentialité : page à publier sur kalimati.ma (brouillon : `docs/stores/confidentialite.md`).

## 3. Âge (questionnaire Apple) — propositions
- Toutes les rubriques (violence, horreur, langage, alcool, jeux d'argent, contenu sexuel…) : **aucune**.
- Accès illimité au web : **non** (les images en ligne passent par la recherche intégrée, à la demande de l'adulte).
- Résultat attendu : **4+**.
- Catégorie « Enfants » : **non** conseillé (elle impose une barrière parentale sur chaque lien et des règles strictes). Kalimati reste utilisable avec les enfants, sous le cadenas adulte. À trancher par Aziz.

## 4. Confidentialité de l'app (« étiquettes ») — propositions
- Suivi publicitaire (tracking) : **non**.
- Données collectées par le développeur :
  - Usage normal : **aucune** (les données traitées sur l'appareil ne comptent pas).
  - Espace Pro (facultatif) : « Coordonnées — adresse e-mail » et « Identifiants — identifiant utilisateur », liées à l'identité, pour « Fonctionnalité de l'app ». Pas de publicité, pas d'analyse.
- Mode équipe : chiffré de bout en bout. À confirmer avec Aziz.

## 5. Notes pour les vérificateurs Apple (anglais, à coller tel quel)

Kalimati is a free AAC (picture communication) app for non-verbal children, in French, Moroccan Arabic (Darija) and Arabic.
It works fully offline and needs no account. All child data stays on the device.
How to test: on first launch, tap "Commencer maintenant" (parent setup) or one of the three professional buttons below it.
Adult areas are behind a lock: press and hold the lock icon (top right) for 3 seconds.
The optional "Espace Pro" for clinicians allows sign-in only; accounts are created on the web.
The app does not provide medical advice or diagnosis.

## 6. Conformité à l'export (chiffrement)
- L'appli utilise le chiffrement standard du système (AES via le navigateur intégré).
- Apple pose la question à chaque envoi. C'est une déclaration d'Aziz.

## 7. Étapes propres à Apple
- Compte Apple Developer Program : 99 USD par an, au nom d'Aziz.
- Validation à deux facteurs sur l'identifiant Apple.
- Un premier envoi passe par TestFlight, puis la revue Apple.
