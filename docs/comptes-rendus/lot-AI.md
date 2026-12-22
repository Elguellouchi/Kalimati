# Lot AI — En darija, la phrase darija passe avant l'arabe classique (v11.04)

Défaut signalé par Aziz le 22/12/2026, avec une capture : langue « darija », mais les 8 étapes des dents en arabe classique.

## Cause
- Les phrases darija existaient (`DARIJA`, dans `texte-arabe.js`), avec leur son.
- `arabe-repli.js` (étapes des routines, consignes des jeux) rendait l'arabe classique sans les chercher.

## Correction
- `modules/phrases-darija.js` : une seule liste, une seule règle. `arabe-repli.js`, `ex-i18n.js` et `texte-arabe.js` la demandent d'abord.
- 43 phrases sur 90 sortent maintenant en darija. La langue « arabe » ne change pas.

## Contrôles
- `tools/test-lot-ai.mjs` : échoue si une phrase sort en classique alors que sa darija existe, ou si un code lit les tables classiques sans passer par la règle.
- `tools/e2e/lot-ai-routines-darija.spec.mjs` : joue les 60 étapes des routines, compare le texte affiché et le son.

## Reste
- 47 phrases du repli n'ont pas de darija. Propositions à relire par Aziz, pas dans l'application.
- 253 textes d'autres tables ont une darija ignorée par le filet de l'écran. À traiter à part.
- 2 étapes gardent la voix du téléphone : « دير الصابون », « ناخد المشطة والباندات ».
