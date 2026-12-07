# Lot design H — contraste du ✕ et intensités ABC sans rouge

Branche : `lot-design-H` (part de `lot-design-G`, commit `7705841`)
Version : `v10.78`
Date : 07/12/2026

## Ce qui change pour la famille

- En thème Doux, le bouton ✕ de la bande de phrase et les autres boutons de bande (sauf « play ») ont maintenant un texte sombre explicite. Il reste lisible quand le téléphone est réglé en mode sombre, alors qu'avant le ✕ devenait un prune clair sur fond crème.
- L'échelle d'intensité des ABC ne contient plus de rouge-orangé : le niveau 3 « Élevé » passe à un brun #8F5A1B. Chaque niveau garde son chiffre et son mot : 1 Léger, 2 Modéré, 3 Élevé, 4 Danger.
- Le fichier `modules/ex-abc.js` n'est plus une exception dans l'audit « zéro rouge » : il est contrôlé comme le reste de l'application, et l'audit reste à 0.

## Exigences faites

- **C3 (bloquant) — contraste du ✕ en thème Doux sombre** : fait.
  - Cause : en schéma sombre du téléphone, la variable `--danger` (qui vaut `--plum`) devient `#C79BC4`, tandis que la surface Doux reste crème. Le ✕ tombait à 2,22 de contraste.
  - Correctif dans `style.css` : `#btn-clear` et `.strip-btn:not(.play)` reçoivent `color: var(--text)` dans le thème Doux, après la règle existante du ✕. Le texte reste `#2F2A25` sur `#FAF8F3`, soit environ 13:1, en clair comme en sombre.
  - Aucun test e2e n'a été modifié.
- **C2 — échelle d'intensité ABC** : fait.
  - `INTENSITIES` : 1 `#8BC34A` (vert), 2 `#FFB300` (ambre), 3 `#8F5A1B`, 4 `#6F4F6E`.
  - Les quatre entrées gardent leur chiffre dans le libellé (« 1 · Léger », etc.) et leur mot.
  - `modules/ex-abc.js` retiré de la liste `CONTENT_FILES` de `tools/audit-zero-red.mjs`.
  - Audit après correction : `988 couleurs hexadécimales analysées`, `Rouges non autorisés : 0`, sans exception pour ex-abc.
- **Version v10.78** : faite dans les neuf fichiers habituels (`modules/version.js`, `sw.js`, `index.html`, `package.json`, `package-lock.json`, `tools/test-version.mjs`, `tools/test-cache-scope.mjs`, `tools/e2e/support.mjs`, `tools/e2e/trial-isolation.spec.mjs`). Les trois tests design qui citent la version en dur (`test-design-e/f/g.mjs`) sont alignés sur 10.78, comme le veut la règle du dépôt.
- **Nouveau contrôle** : `tools/test-design-h.mjs`, branché dans `npm test`, vérifie la couleur de texte des boutons non « play », les quatre intensités, l'absence d'ex-abc dans les exceptions et la version 10.78.

## Exigences non faites et pourquoi

- Aucune exigence du lot H n'est laissée de côté.
- Le test `utterance-log.spec.mjs` a échoué une fois pendant la première suite complète (54 entrées attendues, 53 reçues), puis est passé seul et lors de la seconde suite complète. Il s'agit d'un test de frappe rapide chronométré, sans lien avec le CSS ou les ABC ; il n'a pas été modifié ni affaibli. Voir « Questions pour Aziz ».

## Tests lancés et résultat

Commande : `npm test > test.log 2>&1`

```
✅ Lot design G : typographie par rôle, RTL arabe, chiffres alignés et thème contraste vérifiés.
✅ Lot design H : contraste de la bande Doux, intensités ABC sans rouge et version 10.78 vérifiés.

988 couleurs hexadécimales analysées dans 171 fichiers.
Rouges non autorisés : 0
```

Code de sortie : `0`.

Suite Playwright COMPLÈTE, `--trace off`, port 4173 fermé avant :

Première exécution :

```
1 failed
  [iphone-13-webkit] › tools/e2e/utterance-log.spec.mjs:268:1 › 50 touches acceptées, rejet rapide et frontière de phrase
24 skipped
282 passed (25.9m)
```

Relance ciblée `npx playwright test --trace off --last-failed` :

```
1 passed (17.3s)
```

Seconde exécution complète, après fermeture du port :

```
24 skipped
283 passed (25.6m)
```

Les deux tests signalés dans la revue passent sur les trois profils :

```
ok 16  [iphone-13-webkit] › accessibility-autism.spec.mjs:450 › TAcc-16 — le thème Doux garde un contraste lisible et aucun rouge, clair et sombre
ok 72  [iphone-13-webkit] › theme-doux.spec.mjs:668 › Lot 9 — les six espaces respectent contraste AA…
ok 117 [pixel-5-chromium] › accessibility-autism.spec.mjs:450 › TAcc-16…
ok 173 [pixel-5-chromium] › theme-doux.spec.mjs:668 › Lot 9…
ok 219 [chromium-sans-caches] › accessibility-autism.spec.mjs:450 › TAcc-16…
ok 277 [chromium-sans-caches] › theme-doux.spec.mjs:668 › Lot 9…
```

Le test TAcc-07 (8 px) et tous les autres tests e2e restent inchangés.

## Vérifié sur quels appareils

- Simulation Playwright iPhone 13 / WebKit.
- Simulation Playwright Pixel 5 / Chromium.
- Simulation Playwright Chromium sans Cache API.
- Aucun téléphone physique n'a été utilisé.

## Questions pour Aziz

1. **Ambre du niveau 2** : `#FFB300` convient-il comme « ambre clair », ou préférez-vous un ambre plus doux, par exemple `#E0A526` ? Le niveau 3 est déjà passé au brun `#8F5A1B`.
2. **Test de frappe rapide** : `utterance-log.spec.mjs` a perdu une entrée sur 54 une seule fois, puis est resté vert. Voulez-vous qu'on ajoute une marge de tolérance dans le test (sans le supprimer), ou qu'on le laisse tel quel et qu'on surveille ?
3. **Contraste du ✕** : le texte du ✕ est maintenant le même que celui des autres boutons de bande. Souhaitez-vous garder un signe visuel discret (bordure ou fond) pour le distinguer du bouton « undo », ou le texte seul suffit ?
