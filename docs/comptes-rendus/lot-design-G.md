# Lot design G — finitions typographiques, RTL et thème sombre

Branche : `lot-design-G` (part de `lot-design-F`, commit `7dd2331`)
Version : `v10.77`
Date : 07/12/2026

## Ce qui change pour la famille

- L'écriture est plus régulière : une seule police pour les cartes et les grands titres de l'enfant, une seule police pour les textes d'adulte. Aucune police n'est téléchargée.
- En arabe et en darija en lettres arabes, les mots ne sont plus espacés lettre par lettre : la liaison de l'écriture arabe reste naturelle. Les six espaces du bas gardent toujours le même ordre, même quand la langue change.
- Les petits compteurs (nombre de cartes, essais, objectifs) utilisent des chiffres de même largeur : les colonnes ne sautent plus. En arabe, les chiffres restent isolés du sens de lecture, donc lisibles.
- Les textes d'aide des écrans adulte (Progrès, cabinet, hub) passent à 15 px avec un interligne plus confortable.
- En thème « contraste », les nouveaux écrans d'erreur et l'état vide de la grille restent lisibles sur fond noir, avec un ambre doux pour le bandeau de secours. Toujours aucun rouge.

## Exigences faites

- **G-01 — Typographie unique par rôle** : fait.
  - Deux jetons ajoutés dans `style.css` : `--font-child` (Nunito Sans d'abord) et `--font-adult` (Atkinson Hyperlegible Next d'abord).
  - `body` utilise `--font-adult` ; les libellés de cartes, le titre du tableau, les tuiles et le message d'accueil utilisent `--font-child`.
  - Aucune police distante, aucun script externe, CSP inchangée.
- **G-02 — Vocabulaire Jeux / Ateliers / Progrès** : vérifié, déjà en place. `locales/fr.json` garde `session: "Jeux"` et `progress: "Progrès"` ; les ateliers cliniques restent `Ateliers`. Aucun changement de texte nécessaire.
- **G-03 — Icônes de statut** : déjà en place depuis le Lot E (icône + mot dans la légende du tableau de bord, ✅ Atteint, etc.). Aucune icône inventée, aucun emoji décoratif ajouté.
- **G-04 — Micro-interactions** : conservées telles quelles. Les transitions existantes restent soumises à `prefers-reduced-motion` et au réglage « mouvement réduit ». Aucune animation nouvelle n'a été ajoutée cette nuit pour ne pas créer de mouvement chez l'enfant.
- **G-05 — RTL fin** :
  - L'interlettrage latin est annulé sur les libellés arabes, y compris `.card .label`, les boutons, les onglets et les titres.
  - `#spaces` garde un ordre physique stable (`direction: ltr` sur le conteneur, `rtl` sur chaque espace) : les six espaces ne se déplacent plus d'une langue à l'autre.
  - Le compteur du tableau passe par `formatNumber(..., state.lang)` : même système de chiffres que le reste de l'application.
  - Chiffres alignés en colonnes (`tabular-nums`) et isolés du sens de lecture (`unicode-bidi: isolate`) dans les compteurs.
- **G-06 — Thème sombre** : le thème `contraste` était déjà sombre (fond noir, texte blanc, focus jaune). Les nouveaux états du Lot F sont maintenant prévus explicitement : écran fatal et grille vide en noir et blanc, bandeau de secours en ambre sur fond noir. Aucun rouge.
- **Tests** : nouveau `tools/test-design-g.mjs`, branché dans `package.json`, qui contrôle la typographie, le RTL, les chiffres, le vocabulaire, le thème contraste et la version 10.77. Le test TAcc-07 (8 px) reste inchangé et vert.

## Exigences non faites et pourquoi

- **Variante arabizi de X09** : non faite. La maquette X09 vit dans `design/gallery-data-etats.js`, qui est en lecture seule pour cette nuit ; l'implémenter aurait aussi demandé de toucher à `modules/languages.js` et à l'affichage arabizi, hors du périmètre sûr sans validation. Noté comme écart.
- **Libellés de la bande de phrase traduits** : non faits. Les étiquettes accessibles de la bande restent en français ; les traduire demande une passe i18n et des fichiers `locales/*.json`, ce qui dépasse une finition visuelle. Noté comme écart.
- **Audit typographique écran par écran** : partiel. Les rôles principaux (enfant / adulte) sont posés, mais toutes les tailles de tous les écrans n'ont pas été reprises une par une. Aucune régression connue, les tests existants restent verts.
- **Refonte complète du thème sombre** : non faite. Le thème `contraste` existait déjà et reste le thème sombre officiel ; aucun nouveau thème n'a été créé.
- **Fichiers de maquette** : `design/design-system.css`, `design/gallery-data-etats.js` et `design/gallery.html` n'ont pas été modifiés (lecture seule). Les écarts sont écrits ici.
- **Micro-interactions nouvelles** : non ajoutées volontairement, voir G-04.

## Tests lancés et résultat

Commande : `npm test > test.log 2>&1`

```
✅ Lot design E : dénominateurs, période, graphique étiqueté, squelette et cabinet pseudonymisé vérifiés.
✅ Lot design F : écran fatal dans la coque, voile de thème borné, grille vide expliquée et mode secours vérifiés.
✅ Lot design G : typographie par rôle, RTL arabe, chiffres alignés et thème contraste vérifiés.

988 couleurs hexadécimales analysées dans 171 fichiers.
Rouges non autorisés : 0
```

Code de sortie : `0` (aucun échec).

E2E iPhone 13 WebKit (port 4173 fermé avant) :

```
npx playwright test --project=iphone-13-webkit tools/e2e/critical-flows.spec.mjs tools/e2e/lot1.spec.mjs tools/e2e/obf.spec.mjs tools/e2e/theme-doux.spec.mjs tools/e2e/accessibility-autism.spec.mjs

  1 skipped
  45 passed (5.2m)
```

E2E Pixel 5 Chromium (port 4173 fermé avant) :

```
npx playwright test --project=pixel-5-chromium tools/e2e/offline.spec.mjs tools/e2e/lot3-lexique.spec.mjs

  1 skipped
  11 passed (1.3m)
```

## Vérifié sur quels appareils

- Simulation Playwright iPhone 13 / WebKit : ouverture, accueil, cartes, sauvegarde `.obf`, thème doux, accessibilité autisme.
- Simulation Playwright Pixel 5 / Chromium : mode hors ligne, lexique.
- Aucun téléphone physique n'a été utilisé cette nuit.

## Questions pour Aziz

1. **Arabizi (X09)** : voulez-vous que l'arabizi apparaisse comme une variante d'affichage en plus des lettres arabes, ou reste-t-il seulement dans la maquette ? Si oui, faut-il le proposer pour la darija seule ou aussi pour l'arabe ?
2. **Libellés de la bande de phrase** : faut-il les traduire dans les 15 langues, ou les garder en français comme aujourd'hui ? Les traduire demande une passe i18n complète.
3. **Typographie** : acceptez-vous deux familles (Nunito Sans pour l'enfant, Atkinson pour l'adulte), ou préférez-vous une seule famille partout ?
4. **Micro-interactions** : souhaitez-vous un retour visuel plus marqué au toucher des cartes (léger enfoncement), ou garder l'immobilité actuelle pour éviter toute distraction ?
5. **Thème sombre** : le thème « contraste » suffit-il comme thème sombre, ou faut-il un thème sombre séparé, plus doux, pour le soir ?
