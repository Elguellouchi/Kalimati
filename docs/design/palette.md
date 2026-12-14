# Palette du lot L — « clair et calme »

Chaque couleur utilisée dans les nouveaux fichiers CSS du lot L est listée ici avec son rôle.
Règle : aucun rouge (teinte ≤ 18° ou ≥ 340° avec saturation et clarté visibles), aucune couleur
qui ne soit pas expliquée dans ce fichier. Les valeurs viennent des variables du thème quand c'est
possible ; les couleurs fixes servent seulement aux pages autonomes (Découvrir) et aux ronds
d'émotion, pour rester lisibles quel que soit le thème.

## Pages autonomes — `decouvrir/decouvrir.css`

| Couleur | Nom | Rôle |
|---|---|---|
| `#FAF7EF` | fond crème | fond général de la page, proche du papier du thème Doux |
| `#FFFFFF` | papier | cartes et blocs sur le fond crème |
| `#23231F` | encre | texte principal, contraste ≥ 4,5:1 sur le crème et le papier |
| `#55554C` | encre douce | texte secondaire, descriptions |
| `#1F6F5C` | vert Kalimati | accent, contour de focus |
| `#174F42` | vert profond | titres et liens, contraste renforcé |
| `#E4DFD2` | ligne sable | bordures discrètes |
| `#EAF2EE` | vert très pâle | fond du bloc d'accueil (hero) |
| `#F4EAD3` | sable doux | fond du bloc de promesse finale |

### Mode sombre (préférence du téléphone)

| Couleur | Nom | Rôle |
|---|---|---|
| `#171A18` | nuit | fond général |
| `#202421` | nuit papier | cartes |
| `#F1EFE8` | encre claire | texte principal |
| `#B9B8AF` | encre douce claire | texte secondaire |
| `#7FC8B3` | vert clair | accent lisible sur fond sombre |
| `#A8DCCB` | vert très clair | titres et liens |
| `#333834` | ligne nuit | bordures |
| `#24312B` | vert nuit | fond du bloc d'accueil |
| `#332E22` | sable nuit | fond du bloc de promesse |

## Côté parent — `css/lot-l-parent.css`

| Couleur | Nom | Rôle |
|---|---|---|
| `#FFFFFF` | blanc | texte des pastilles actives sur le vert `--brand` (contraste ≥ 4,5:1) |
| `#10201A` | encre sur pastille | texte de la pastille active en mode sombre, sur le vert clair (contraste ≥ 4,5:1) |

Toutes les autres couleurs de `css/lot-l-parent.css` viennent des variables du thème
(`--surface`, `--text`, `--muted`, `--brand`, `--brand-dark`, `--line`), donc elles suivent
automatiquement les thèmes Doux, Scolaire, Simple et Contraste, en clair comme en sombre.

## Journée — `css/lot-l-journee.css`

Le ciel du moment est un aplat, jamais un dégradé : la charte Doux interdit les dégradés CSS.
Les teintes restent sous 45 % de saturation et le texte garde un contraste ≥ 4,5:1.

| Couleur | Nom | Rôle |
|---|---|---|
| `#EEF4F8` | ciel du matin | bandeau du matin |
| `#ECF2F7` | ciel de l'après-midi | bandeau de l'après-midi |
| `#F2E9E3` | ciel du soir | bandeau du soir |
| `#2E2A3A` | encre du soir | texte sur le ciel du soir |
| `#E0E5F1` | ciel de la nuit | bandeau de la nuit |
| `#232A3E` | encre de la nuit | texte sur le ciel de la nuit |
| `#223036` | ciel sombre | bandeau en mode sombre |
| `#2B2A3C` | ciel du soir sombre | bandeau du soir en mode sombre |
| `#1E2533` | ciel de nuit sombre | bandeau de la nuit en mode sombre |

## Émotions — `css/lot-l-emotions.css`

Pastels volontairement peu saturés (≤ 45 % HSL). Le mot écrit sur chaque pastille garde un
contraste ≥ 4,5:1, en clair comme en sombre.

| Couleur | Nom | Rôle |
|---|---|---|
| `#E9E3D2` | calme | pastille « calme » |
| `#DCE7F1` | tristesse | pastille « triste » |
| `#EADACB` | colère douce | pastille « en colère » |
| `#DED7EE` | peur | pastille « peur » |
| `#D5E2D0` | fatigue | pastille « fatigué » |

## Thème « Sapin & Miel » (lot M) — `css/lot-m-site.css`

Repris du site public de Kalimati : fond crème, encre vert sapin, un seul accent miel.
Il remplace seulement les couleurs du thème Doux (le thème par défaut). Aucun rouge :
le miel (teinte ≈ 41°) et le sapin (teinte ≈ 166°) sont loin des teintes rouges.

### En clair

| Couleur | Nom | Rôle |
|---|---|---|
| `#F7F8F2` | crème du site | fond général, barre d'état du téléphone |
| `#FCFCF7` | papier | cartes, bande de phrase, barre du bas |
| `#183E35` | vert sapin | texte principal, pastille de l'onglet choisi, tuile Parler |
| `#0F2E27` | sapin profond | variante foncée de la marque |
| `#4F5E57` | encre douce | texte secondaire (≥ 4,5:1 sur le crème) |
| `#D6DDD3` | trait sauge | bordures |
| `#E3ECE4` | sauge pâle | fond doux de la marque, tuile Parler |
| `#E9EEE4` | scène sauge | surfaces moyennes, tuile des ateliers |
| `#E7B954` | miel | la grande action : « Dire la phrase », « Commencer », barre de progression, carte touchée |
| `#9B700D` | miel foncé | contour de focus (clavier, contacteur) |
| `#F5E9C8` | miel pâle | tuile Jeux, onglet adulte choisi |
| `#5C4613` | encre miel | texte sur le miel pâle |
| `#E1EAEA` | brume | tuile Ma journée |
| `#1E3D44` | encre brume | texte de la tuile Ma journée |
| `#EFE8DA` | sable | tuile Émotions |
| `#5A4626` | encre sable | texte de la tuile Émotions |

### En sombre (préférence du téléphone)

| Couleur | Nom | Rôle |
|---|---|---|
| `#14211D` | nuit sapin | fond général |
| `#1C2B26` | carte nuit | cartes et barres |
| `#24352F` | sauge nuit | surfaces moyennes, tuile Parler |
| `#34463F` | trait nuit | bordures |
| `#F1F2EA` | encre claire | texte principal |
| `#B8C2BA` | encre douce claire | texte secondaire |
| `#A8DCCB` | sapin clair | pastille de l'onglet choisi |
| `#C4E8DB` | sapin très clair | variante claire de la marque |
| `#10201A` | encre sur pastille | texte sur le sapin clair |
| `#D4EBE1` | encre sauge claire | texte de la tuile Parler |
| `#3A3325` | miel nuit | tuile Jeux, onglet adulte choisi |
| `#F1DCA6` | encre miel claire | texte sur le miel nuit |
| `#22303A` | brume nuit | tuile Ma journée |
| `#D3E2EA` | encre brume claire | texte de la tuile Ma journée |
| `#33291F` | sable nuit | tuile Émotions |
| `#EBDCC6` | encre sable claire | texte de la tuile Émotions |

## Règle de vérification

`tools/audit-zero-red.mjs`, `tools/test-design-l.mjs` et `tools/test-design-m.mjs` vérifient ces fichiers : zéro rouge,
et chaque code hexadécimal présent doit apparaître dans ce document.
