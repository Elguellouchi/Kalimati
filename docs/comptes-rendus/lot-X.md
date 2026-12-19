# Lot X — outils pour les professionnels (v10.93)

## Ce qui change pour la famille
- Un carnet du jour en deux touchers : huit moments du quotidien (sommeil, repas, école, santé, nouveau mot, bel échange, moment difficile), cinq repères de changement, une date jusqu'à 120 jours en arrière, un intervenant et une note courte de 140 caractères au plus.
- Le bouton « ＋ Noter » apparaît sur l'accueil adulte et dans le hub parent. En mode enfant, rien ne change et rien n'apparaît.
- Un écran « Carnet des 14 derniers jours » permet de filtrer, corriger un mot, retirer un élément sans l'effacer vraiment, et exporter en CSV. Les notes ne partent pas par défaut dans l'export.
- Les repères de changement se voient sur les graphiques, sur le résumé et sur la feuille imprimée.
- Un résumé « 60 secondes » pour le rendez-vous : trois mini-graphiques, la régularité, les réussites seul, les moments difficiles, les objectifs de la période, les types d'aide et le carnet des 28 derniers jours.
- Le résumé se trouve d'abord dans l'onglet Progrès de la famille, sur une porte chez le psy et l'orthophoniste, en haut de l'Aperçu du cabinet et dans le brief de suivi.
- Les professionnels peuvent coter un essai en un toucher avec six boutons précis, par défaut. Les parents gardent par défaut trois boutons simples.
- Jusqu'à trois objectifs de période (avec fréquence et lieu) et une phrase dans les quatre langues, affichés en haut de Progrès, avec retrait et annulation pendant 5 secondes.
- Huit fiches conseils pour l'adulte, avec trois points courts et un exemple à la maison. Trois fiches au plus peuvent être épinglées.
- Le cabinet peut exporter un plan pour la famille (fichier `plan-KALI-XXXX-AAAA-MM-JJ.json`). La famille le relit dans un aperçu, puis choisit « Appliquer » ou « Non merci ».
- Le carnet voyage avec le Mode équipe et les sauvegardes, sans jamais transporter les notes ni l'auteur dans la fiche de suivi ou l'Espace Pro.
- Tout fonctionne hors ligne, sans compte. Aucun nouveau jeu, aucune récompense, aucun décor, aucune animation, aucun son n'a été ajouté.
- Le SQL du Lot X est écrit mais pas exécuté. Rien n'est envoyé sur Supabase.

## Exigences faites
- L X-01 : carnet en deux touchers, 8 tags, 5 repères, date bornée à 120 jours, intervenant, note de 140 caractères au plus, lien ABC sur « moment difficile », bouton « ＋ Noter » sur l'accueil adulte et le hub parent.
- L X-02 : écran du carnet sur 14 jours, filtre, modification, suppression douce, export CSV avec notes exclues par défaut.
- L X-03 : repères visibles sur les graphiques, le résumé et la feuille imprimée.
- L X-04 : carnet dans le Mode équipe avec fusion, fiche de suivi et Espace Pro limités aux tags, repères et comptes (sans notes ni auteur), sauvegarde et restauration compatibles v10.91.
- L X-05 : cotation détaillée à 6 boutons en un toucher, activée par défaut pour les pros, 3 boutons simples par défaut pour les parents, correction du Lot O et précision du type d'aide conservées.
- L X-06 : barres d'aide empilées sur 8 semaines, légende écrite, phrase de tendance conditionnelle et encouragement.
- L X-07 : repères visibles sur le graphique des objectifs avec les valeurs 0/1/30, sans chevauchement.
- L X-08 : résumé 60 secondes pour la famille et le cabinet, trois mini-graphiques, sections et pied de page.
- L X-09 : régularité partagée par `activityDaysOf`, KPI dans Progrès.
- L X-10 : logique et formulation de `watchGoals`.
- L X-11 : impression/PDF A4, case prénom décochée par défaut avec code KALI, partage natif avec repli, message quand l'impression n'est pas disponible.
- L X-12 : objectifs de période de 1 à 3, fréquence et lieu, phrase dans les quatre langues, en haut de Progrès avec repère, retrait et annulation pendant 5 secondes.
- L X-13 : 8 fiches conseils, 3 points de 12 mots au plus, exemple à la maison, épinglage limité à 3, module `caregiver-tips` intact.
- L X-14 : export de plan `plan-KALI-XXXX-AAAA-MM-JJ.json`, import dans le hub famille avec aperçu et choix Appliquer / Non merci, réglages du Mode équipe fusionnés par identifiant, brief de l'Espace Pro avec un nouvel essai sans brief en cas de refus et événement journalisé, SQL écrit avec seulement `brief` ajouté à `v_allowed`. Le SQL n'a jamais été exécuté.
- L X-15 : carte d'accueil adulte avec les objectifs de la période, les fiches épinglées et « ＋ Noter » ; vide, elle montre seulement « ＋ Noter » ; même chose pour l'école ; rien en mode enfant.
- L X-16 : emplacement du résumé chez la famille en premier onglet Progrès, porte chez le psy et l'orthophoniste, en haut de l'Aperçu du cabinet et dans le brief du suivi.
- L X-17 : quatre langues complètes dans les tables `*-i18n.js`, darija latine et darija arabe avec le même sens, pas de « lwld » ni « الولد » seul, « أب » et non « بّا », CSS logiques pour le sens droite à gauche, repli sur le français avec clé journalisée si traduction manquante, liste complète des nouveaux textes à relire ci-dessous.
- L X-18 : tests Node `tools/test-lot-x.mjs` branchés dans `npm test`, tests E2E `tools/e2e/lot-x-outils-pro.spec.mjs` couvrant les parcours demandés (parent en deux touchers, repère sur graphique et résumé, porte psy, impression avec prénom masqué, cotation détaillée ortho et 3 boutons parent, cabinet avec brief vers Aperçu et sans brief inchangé, export/import/application du plan, rien en mode enfant, mode avion hors ligne, quatre langues et sens de lecture).

## Exigences non faites et pourquoi
- Aucune. Les textes darija et arabe sont nouveaux et doivent être relus par un locuteur natif avant publication (liste complète plus bas).
- Le SQL du Lot X est volontairement non exécuté : il devra être lancé plus tard par Aziz pour activer le résumé dans l'Espace Pro.
- Les vérifications ont été faites dans des navigateurs simulés (Playwright), pas sur un vrai téléphone.

## Tests lancés et résultat

### Tests Node — `npm test > test.log 2>&1`

Résultat : vert, code de sortie 0. Vingt dernières lignes réelles de `test.log` :

```
✅ L X-14 — SQL Lot X : seul « brief » ajouté à v_allowed, aucun autre changement
✅ L X-05 — cotation détaillée : 6 boutons, un toucher = un essai, défaut pro, correction Lot O conservée
✅ L X-06/L X-07 — barres d’aide empilées, légende écrite, repères distincts sur les graphiques
✅ L X-17 — textes fr / darija latine / darija arabe / arabe complets, repli français, mots interdits absents
✅ L X-18 — fichiers branchés, précachés, version v10.93 alignée, app.js sous 700 lignes
✅ Lot X : carnet, cotation détaillée, résumé 60 secondes, période et fiches vérifiés.
(node:4208) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
(Use `node --trace-warnings ...` to show where the warning was created)

1016 couleurs hexadécimales analysées dans 232 fichiers.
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

### Tests navigateur — `npm run test:e2e`

Résultat réel de la suite complète Playwright :

```
  78 skipped
  818 passed (1.4h)
E2E_EXIT:0
```

Au départ, avant ce lot : 844 tests dans 32 fichiers. Avec le nouveau fichier `tools/e2e/lot-x-outils-pro.spec.mjs` (13 scénarios par projet, le scénario hors ligne étant exécuté sur Chromium seulement comme dans le projet), la suite compte 896 tests : 818 réussis, 78 sautés (dont 3 scénarios hors ligne non Chromium), aucun échec.

Un premier passage complet après les corrections a échoué une seule fois sur le test de performance WebKit `critical-flows.spec.mjs` (3,146 s au lieu de moins de 3 s). Le test relancé seul est repassé à 1,539 s, puis la suite complète relancée a donné le résultat ci-dessus, sans échec.

Vérification statique complémentaire : `node tools/audit-global.mjs` sort avec le même état qu'au départ (2 erreurs préexistantes : import dynamique de `modules/lexique-import.js`, requêtes `fetch` brutes de modules réseau déjà connus), sans nouvelle erreur du Lot X.

## Vérifié sur quels appareils
- Tests Node sur le serveur de travail.
- Profils Playwright simulés : iPhone 13 WebKit, Pixel 5 Chromium, Chromium sans cache et iPhone 13 Safari réel simulé.
- Le scénario hors ligne (mode avion) a été vérifié sur Chromium seulement, comme prévu par la décision D-2 du projet.
- Pas encore sur un vrai téléphone.

## Questions pour Aziz
1. Les 8 tags et les 5 repères du carnet te conviennent-ils ? Faut-il ajouter « Toilettes » ?
2. La cotation détaillée reste désactivée par défaut pour les parents (3 boutons simples) et activée pour les professionnels. Ça te va ?
3. Quelles 8 fiches conseils faire relire en premier par un locuteur natif ?
4. Le fichier SQL `supabase/migrations/20261219090000_lot_x_fiche_resume.sql` est écrit mais jamais exécuté. Quand veux-tu le lancer pour activer le résumé dans l'Espace Pro ?
5. Qui relira les nouveaux textes darija et arabe (carnet, résumé, fiches conseils) ?

### Textes darija et arabe — à relire par un locuteur natif

Tous les textes ci-dessous sont nouveaux dans le Lot X. Ils sont marqués « à relire par un locuteur natif » avant publication.

Colonnes : français (référence), darija en lettres latines (`dr`), darija en lettres arabes (`dr-ar`), arabe standard (`ar`).

#### Carnet du jour — `modules/carnet-i18n.js` (64 clés)

| Clé | Français | Darija latine | Darija arabe | Arabe |
|---|---|---|---|---|
| `quickBtn` | ＋ Noter | ＋ Sajjel | ＋ سجل | ＋ سجّل |
| `quickAria` | Noter un moment du jour | Sajjel lahda mn nhar | سجل لحظة من النهار | سجّل لحظة من اليوم |
| `chooseTitle` | Que voulez-vous noter ? | Chno bghiti tsajjel? | شنو بغيتي تسجل؟ | ماذا تريد أن تسجّل؟ |
| `sectionTags` | Le quotidien, en un toucher | Nhar, b lamsa wa7da | النهار، بلمسة واحدة | اليوم، بلمسة واحدة |
| `sectionMarks` | Un changement (repère sur les graphiques) | Taghyir (3alama f l-mibayanat) | تغيير (علامة فالمبيانات) | تغيير (علامة على الرسوم) |
| `whoLabel` | Qui note ? | Chkoun kaysajjel? | شكون كيسجل؟ | من يسجّل؟ |
| `who_parents` | Parents | L-walidin | الوالدين | الوالدان |
| `who_psy` | Psy | Ikhtissai | أخصائي | أخصائي |
| `who_teacher` | École / AVS | L-mdrasa / l-murafik | المدرسة / المرافق | المدرسة / المرافق |
| `who_doctor` | Santé | S-s7a | الصحة | الصحة |
| `who_other` | Autre | Akhor | آخر | آخر |
| `tag_sommeil_bien` | Bien dormi | R9a mzyan | رقا مزيان | نام جيداً |
| `tag_sommeil_dur` | Nuit difficile | Lila s3iba | ليلة صعيبة | ليلة صعبة |
| `tag_moment_difficile` | Moment difficile | Lahda s3iba | لحظة صعيبة | لحظة صعبة |
| `tag_nouveau_mot` | Nouveau mot | Kelma jdida | كلمة جديدة | كلمة جديدة |
| `tag_echange` | Bel échange | Tawassol mzyan | تواصل مزيان | تواصل جميل |
| `tag_ecole` | École | L-mdrasa | المدرسة | المدرسة |
| `tag_repas` | Repas | L-makla | الماكلة | الوجبة |
| `tag_sante` | Santé | S-s7a | الصحة | الصحة |
| `mark_repere_sante` | Changement santé (médicament, rythme) | Taghyir f s-s7a (dwa, routin) | تغيير فالصحة (دوا، روتين) | تغيير صحي (دواء، روتين) |
| `mark_repere_ecole` | Changement école (rentrée, nouvelle AVS) | Taghyir f l-mdrasa (dokhoul, murafik jdid) | تغيير فالمدرسة (دخول، مرافق جديد) | تغيير مدرسي (دخول، مرافق جديد) |
| `mark_repere_maison` | Changement maison (déménagement, naissance, voyage) | Taghyir f dar (naqla, mawloud, safar) | تغيير فالدار (نقلة، مولود، سفر) | تغيير في البيت (انتقال، مولود، سفر) |
| `mark_repere_vacances` | Vacances | L-3otla | العطلة | العطلة |
| `mark_repere_autre` | Autre changement | Taghyir akhor | تغيير آخر | تغيير آخر |
| `saved` | Noté. | Tsajjel. | تسجل. | تم التسجيل. |
| `addWord` | Ajouter un mot ? | Tzid kelma? | تزيد كلمة؟ | إضافة كلمة؟ |
| `addWordOptional` | Ajouter un mot (facultatif) | Zid kelma (ikhtiyari) | زيد كلمة (اختياري) | أضف كلمة (اختياري) |
| `notePlaceholder` | Un mot sur ce moment | Kelma 3la had lahda | كلمة على هاد اللحظة | كلمة عن هذه اللحظة |
| `saveNote` | Enregistrer le mot | Sajjel l-kelma | سجل الكلمة | احفظ الكلمة |
| `skip` | Non merci | La chokran | لا شكرا | لا شكراً |
| `abcLink` | Remplir l’ABC complet | Kemmel l-ABC kamel | كمل الـ ABC كامل | أكمل سجل ABC كاملاً |
| `markDateTitle` | Quel jour ? | Achmen nhar? | أشمن نهار؟ | أي يوم؟ |
| `today` | Aujourd’hui | L-youm | اليوم | اليوم |
| `pastDay` | Un jour passé | Nhar fat | نهار فات | يوم سابق |
| `dayLabel` | Date du repère | Tarikh l-3alama | تاريخ العلامة | تاريخ العلامة |
| `maxDays` | Jusqu’à 120 jours en arrière. | 7ta 120 nhar l-lour. | حتى 120 نهار للور. | حتى 120 يوماً للخلف. |
| `confirm` | Valider | Akked | أكد | تأكيد |
| `cancel` | Annuler | Ilgha | إلغاء | إلغاء |
| `close` | Fermer | Sed | سد | إغلاق |
| `screenTitle` | Carnet du jour | Daftar nhar | دفتر النهار | دفتر اليوم |
| `screenSub` | Les 14 derniers jours, sur cet appareil. | Akhir 14 nhar, f had jihaz. | آخر 14 نهار، فهاد الجهاز. | آخر 14 يوماً، على هذا الجهاز. |
| `filterLabel` | Filtrer par élément | Filter 7asab l-3onsor | فلتر حسب العنصر | تصفية حسب العنصر |
| `filterAll` | Tous | Koulchi | الكل | الكل |
| `filterMarks` | Changements | T-taghyirat | التغييرات | التغييرات |
| `exportCsv` | Exporter en CSV | Sadder CSV | صدّر CSV | تصدير CSV |
| `includeNotes` | Inclure les notes | Zid l-mola7adat | زيد الملاحظات | تضمين الملاحظات |
| `exported` | Export CSV préparé. | Tasdir CSV wajed. | تصدير CSV واجد. | تم تجهيز ملف CSV. |
| `empty` | Rien de noté sur ces 14 jours. | Ma kayn chi 7aja f had 14 nhar. | ما كاين شي حاجة فهاد 14 نهار. | لا شيء مسجلاً في هذه الأيام الـ14. |
| `edit` | Modifier le mot | Beddel l-kelma | بدل الكلمة | تعديل الكلمة |
| `delete` | Retirer | 7ayyed | حيّد | إزالة |
| `deleted` | Retiré. | T7ayyad. | تحيّد. | تمت الإزالة. |
| `notedBy` | noté par {who} | sajjlo {who} | سجلو {who} | سجّله {who} |
| `csvDate` | date | Tarikh | التاريخ | التاريخ |
| `csvElement` | élément | L-3onsor | العنصر | العنصر |
| `csvType` | type | N-no3 | النوع | النوع |
| `csvWho` | qui | Chkoun | شكون | من |
| `csvNote` | note | Mola7ada | ملاحظة | ملاحظة |
| `typeTag` | note du jour | Mola7adat n-nhar | ملاحظة النهار | ملاحظة اليوم |
| `typeMark` | repère | 3alama | علامة | علامة |
| `noteMax` | 140 caractères au plus | 140 7arf 3la l-akther | 140 حرف على الأكثر | 140 حرفاً كحد أقصى |
| `save` | Enregistrer | Sajjel | سجل | حفظ |
| `changed` | Carnet mis à jour. | Daftar tbeddel. | الدفتر تبدل. | تم تحديث الدفتر. |
| `loadError` | Le carnet n’a pas pu s’ouvrir. | Ma 9derch daftar yt7al. | ما قدرش الدفتر يتحل. | تعذّر فتح الدفتر. |
| `intervenant` | Intervenant | L-motadakhil | المتدخل | المتدخل |

#### Résumé, objectifs, fiches et plans — `modules/brief-i18n.js` (95 clés)

| Clé | Français | Darija latine | Darija arabe | Arabe |
|---|---|---|---|---|
| `summaryTab` | Résumé 60 s | Melkhas 60 tanya | ملخص 60 ثانية | ملخص 60 ثانية |
| `summaryTitle` | Résumé pour le rendez-vous | Melkhas l-maw3id | ملخص للموعد | ملخص للموعد |
| `summarySub` | Ce que montrent les 8 dernières semaines, en un coup d’œil. | Chno kaybeyno akhir 8 asabi3, f nadra wa7da. | شنو كيبينو آخر 8 أسابيع، فنظرة واحدة. | ما تظهره الأسابيع الثمانية الأخيرة بنظرة واحدة. |
| `regularity` | Régularité | L-intidam | الانتظام | الانتظام |
| `regularityUnit` | jours avec activité sur 7 | Ayyam m3a nchata 3la 7 | أيام مع نشاط على 7 | أيام مع نشاط من 7 |
| `success` | Réussite seul | N-naja7 bo7dou | النجاح بوحدو | النجاح منفرداً |
| `successUnit` | essais réussis seul | Mo7awalat nja7 fihom bo7dou | محاولات نجح فيهم بوحدو | محاولات نجح فيها منفرداً |
| `difficult` | Moments difficiles notés | Lahdat s3iba msajla | لحظات صعيبة مسجلة | لحظات صعبة مسجلة |
| `difficultUnit` | par semaine | f l-osbou3 | فالأسبوع | في الأسبوع |
| `noDataYet` | Pas encore de données | Mazal ma kayn 7ta mo3tayat | مازال ما كاين حتى معطيات | لا توجد بيانات بعد |
| `captionWeeks` | 8 dernières semaines | Akhir 8 asabi3 | آخر 8 أسابيع | الأسابيع الثمانية الأخيرة |
| `captionMarks` | Traits verticaux : changements notés au carnet | Khoutout wa9fa: taghyirat msajlin f daftar | خطوط واقفة: تغييرات مسجلة فالدفتر | خطوط عمودية: تغييرات مسجلة في الدفتر |
| `legendRegularity` | Chaque barre = une semaine. Vide = jour sans donnée. | Koul 3amoud = osbou3. Khawi = nhar bla mo3tayat. | كل عمود = أسبوع. خاوي = نهار بلا معطيات. | كل عمود = أسبوع. فارغ = يوم بلا بيانات. |
| `sectionFocus` | Objectifs de la période | Ahdaf had l-fatra | أهداف هاد الفترة | أهداف الفترة |
| `sectionMilestones` | Derniers objectifs atteints | Akhir l-ahdaf li t7e99o | آخر الأهداف اللي تحققو | آخر الأهداف المحققة |
| `sectionWatch` | À regarder ensemble | Nchoufouha b jouj | نشوفوها بجوج | لننظر فيها معاً |
| `sectionPrompts` | Type d’aide | No3 l-mosa3ada | نوع المساعدة | نوع المساعدة |
| `sectionCarnet` | Carnet des 28 derniers jours | Daftar akhir 28 nhar | دفتر آخر 28 نهار | دفتر الأيام الـ28 الأخيرة |
| `watchLine` | Peu d’avancée ces 2 semaines : à regarder ensemble. | Taqaddom 9lil f had jouj asabi3: nchoufouha b jouj. | تقدم قليل فهاد جوج أسابيع: نشوفوها بجوج. | تقدّم قليل في هذين الأسبوعين: لننظر فيها معاً. |
| `reachedOn` | atteint le {day} | t7e99 f {day} | تحقق ف {day} | تحقق في {day} |
| `prompt_plus` | Seul | Bo7dou | بوحدو | منفرداً |
| `prompt_verbal` | Aide verbale | Mosa3ada chafawiya | مساعدة شفهية | مساعدة لفظية |
| `prompt_gestuel` | Aide gestuelle | Mosa3ada b l-ishara | مساعدة بالإشارة | مساعدة بالإيماء |
| `prompt_partiel` | Aide partielle | Mosa3ada joz2iya | مساعدة جزئية | مساعدة جزئية |
| `prompt_physique` | Aide physique | Mosa3ada jismaniya | مساعدة جسدية | مساعدة جسدية |
| `prompt_appli` | Aide de l’appli | Mosa3ada dyal l-appli | مساعدة التطبيق | مساعدة التطبيق |
| `trendHelp_verbal` | L’aide verbale | L-mosa3ada chafawiya | المساعدة الشفهية | المساعدة اللفظية |
| `trendHelp_gestuel` | L’aide gestuelle | L-mosa3ada b l-ishara | المساعدة بالإشارة | المساعدة بالإيماء |
| `trendHelp_partiel` | L’aide partielle | L-mosa3ada joz2iya | المساعدة الجزئية | المساعدة الجزئية |
| `trendHelp_physique` | L’aide physique | L-mosa3ada jismaniya | المساعدة الجسدية | المساعدة الجسدية |
| `trendHelp_appli` | L’aide de l’appli | L-mosa3ada dyal l-appli | مساعدة التطبيق | مساعدة التطبيق |
| `trendSentence` | {help} est passée de {from} à {to} essais par semaine. | {help} n9esset mn {from} l {to} mo7awalat f l-osbou3. | {help} نقصت من {from} ل {to} محاولات فالأسبوع. | {help} انتقلت من {from} إلى {to} محاولات في الأسبوع. |
| `encouragement` | Passer de l’aide physique à l’aide verbale est un progrès, même sans réussite seul. | L-inti9al mn l-mosa3ada l-jismaniya l l-chafawiya taqaddom, 7ta bla naja7 bo7dou. | الانتقال من المساعدة الجسدية للمساعدة الشفهية تقدم، حتى بلا نجاح بوحدو. | الانتقال من المساعدة الجسدية إلى اللفظية تقدّم، حتى دون نجاح منفرد. |
| `noMilestones` | Aucun objectif atteint pour l’instant. | Ma kayn 7ta hadaf t7e99 daba. | ما كاين حتى هدف تحقق دابا. | لا هدف محقق حتى الآن. |
| `noWatch` | Rien à signaler ces 2 semaines. | Ma kayn ma yt9al f had jouj asabi3. | ما كاين ما يتقال فهاد جوج أسابيع. | لا شيء يستدعي الانتباه في هذين الأسبوعين. |
| `noCarnetCounts` | Aucune note sur 28 jours. | Ma kayn 7ta tsajil f 28 nhar. | ما كاين حتى تسجيل ف 28 نهار. | لا تسجيل في 28 يوماً. |
| `noFocus` | Aucun objectif choisi pour cette période. | Ma kayn 7ta hadaf mkhtar l had l-fatra. | ما كاين حتى هدف مختار لهاد الفترة. | لا هدف مختار لهذه الفترة. |
| `sheetMade` | Résumé fait sur l’appareil avec Kalimati. Rien n’a été envoyé sur internet. | L-melkhas tdar f l-jihaz m3a Kalimati. 7ta chi 7aja ma tseftet l internet. | الملخص تدار فالجهاز مع كاليماتي. حتى شي حاجة ما تصيفطت للإنترنت. | أُنجز الملخص على الجهاز مع كاليماتي. لم يُرسل شيء إلى الإنترنت. |
| `sheetReceived` | Fiche reçue le {day}. | L-bita9a tawslet f {day}. | البطاقة توصلت ف {day}. | وصلت البطاقة في {day}. |
| `printBtn` | Imprimer ou enregistrer en PDF | Tbe3 wla sajjel PDF | طبع ولا سجل PDF | طباعة أو حفظ بصيغة PDF |
| `shareSheet` | Partager la feuille | Charek l-war9a | شارك الورقة | مشاركة الورقة |
| `printUnavailable` | L’impression n’est pas disponible ici. Utilisez la fiche de suivi. | T-tab3a ma moutawafrach hna. Khdem b bita9at t-tatabbo3. | الطبع ما متوفرش هنا. خدم ببطاقة التتبع. | الطباعة غير متاحة هنا. استخدم بطاقة المتابعة. |
| `showName` | Afficher le prénom sur la feuille | Bayyen s-smiya f l-war9a | بين السمية فالورقة | إظهار الاسم على الورقة |
| `firstLine` | Résumé pour le rendez-vous · {who} · {day} | Melkhas l-maw3id · {who} · {day} | ملخص للموعد · {who} · {day} | ملخص للموعد · {who} · {day} |
| `codeLabel` | Code {code} | L-kod {code} | الكود {code} | الرمز {code} |
| `printFooter` | Résumé sur une page A4. Noir et blanc lisible. | Melkhas f saf7a A4. Abyad w k7el wadeh. | ملخص ف صفحة A4. أبيض وأسود واضح. | ملخص في صفحة A4. أبيض وأسود واضح. |
| `close` | Fermer | Sed | سد | إغلاق |
| `regularityLine` | Régularité : {n} jours sur 7 cette semaine | L-intidam: {n} ayyam 3la 7 had l-osbou3 | الانتظام: {n} أيام على 7 هاد الأسبوع | الانتظام: {n} أيام من 7 هذا الأسبوع |
| `periodTitle` | Objectifs de la période | Ahdaf l-fatra | أهداف الفترة | أهداف الفترة |
| `periodSub` | Choisissez 1 à 3 objectifs, une fréquence et un lieu. | Khtar mn 1 l 3 ahdaf, taraddod w blasa. | ختار من 1 ل 3 أهداف، تردد و بلاصة. | اختر من 1 إلى 3 أهداف، وتكراراً ومكاناً. |
| `periodOpen` | Régler les objectifs de la période | Dabt ahdaf l-fatra | ضبط أهداف الفترة | ضبط أهداف الفترة |
| `periodPick` | Choisir un objectif | Khtar hadaf | ختار هدف | اختر هدفاً |
| `periodFreq` | À quelle fréquence ? | Ch7al mn mera? | شحال من مرة؟ | كم مرة؟ |
| `periodPlace` | Où ? | Fin? | فين؟ | أين؟ |
| `periodAdd` | Ajouter cet objectif | Zid had l-hadaf | زيد هاد الهدف | أضف هذا الهدف |
| `periodFull` | 3 objectifs au maximum. Retirez-en un pour en ajouter un autre. | 3 ahdaf howa l-7add l-a9sa. 7ayyed wa7ed bach tzid akhor. | 3 أهداف هو الحد الأقصى. حيّد واحد باش تزيد آخر. | 3 أهداف كحد أقصى. أزل واحداً لإضافة آخر. |
| `periodMarker` | Cette période | Had l-fatra | هاد الفترة | هذه الفترة |
| `periodRemove` | Retirer | 7ayyed | حيّد | إزالة |
| `periodRemoved` | Retiré. | T7ayyad. | تحيّد. | تمت الإزالة. |
| `periodUndo` | Annuler | Ilgha | إلغاء | تراجع |
| `periodSentence` | {goal} · {freq} · {place} | {goal} · {freq} · {place} | {goal} · {freq} · {place} | {goal} · {freq} · {place} |
| `freq_1_jour` | 1 fois par jour | mera f nhar | مرة فالنهار | مرة في اليوم |
| `freq_3_jour` | 3 fois par jour | 3 merrat f nhar | 3 مرات فالنهار | 3 مرات في اليوم |
| `freq_chaque_repas` | à chaque repas | f koul makla | فكل ماكلة | في كل وجبة |
| `freq_3_semaine` | 3 fois par semaine | 3 merrat f l-osbou3 | 3 مرات فالأسبوع | 3 مرات في الأسبوع |
| `freq_chaque_seance` | à chaque séance | f koul 7issa | فكل حصة | في كل جلسة |
| `place_maison` | à la maison | f dar | فالدار | في البيت |
| `place_ecole` | à l’école | f l-mdrasa | فالمدرسة | في المدرسة |
| `place_cabinet` | au cabinet | f l-3iyada | فالعيادة | في العيادة |
| `place_partout` | partout | f koul blasa | فكل بلاصة | في كل مكان |
| `tipsTitle` | Fiches conseils | Btayeq n-nasa2i7 | بطاقات النصائح | بطاقات النصائح |
| `tipPin` | Épingler | 3alle9 | علّق | ثبّت |
| `tipUnpin` | Détacher | 7ayyed | حيّد | أزل التثبيت |
| `tipPinned` | Épinglée | M3alla9a | معلقة | مثبتة |
| `tipMax` | 3 fiches épinglées au plus. | 3 btayeq m3allaqin howa l-7add l-a9sa. | 3 بطاقات معلقة هو الحد الأقصى. | 3 بطاقات مثبتة كحد أقصى. |
| `tipExample` | Exemple à la maison | Mital f dar | مثال فالدار | مثال في البيت |
| `tipOpen` | Ouvrir la fiche | 7ell l-bitaka | حل البطاقة | افتح البطاقة |
| `homeCardTitle` | Pour cette période | L had l-fatra | لهاد الفترة | لهذه الفترة |
| `homeCardEmpty` | Aucun objectif choisi pour cette période. | Ma kayn 7ta hadaf mkhtar l had l-fatra. | ما كاين حتى هدف مختار لهاد الفترة. | لا هدف مختار لهذه الفترة. |
| `homeCardTips` | Fiches épinglées | Btayeq m3allaqin | بطاقات معلقة | بطاقات مثبتة |
| `planSend` | Envoyer un plan à la famille | Sifet khitta l l-3aila | صيفط خطة للعائلة | أرسل خطة إلى العائلة |
| `planSent` | Plan préparé. Partagez-le avec la famille. | L-khitta wajda. Charekha m3a l-3aila. | الخطة واجدة. شاركها مع العائلة. | الخطة جاهزة. شاركها مع العائلة. |
| `planNoGoal` | Choisissez d’abord un objectif de période. | Khtar awwel hadaf l-fatra. | ختار أولا هدف الفترة. | اختر أولاً هدف الفترة. |
| `planReceive` | J’ai reçu un plan | Tawassalt b khitta | توصلت بخطة | تلقيت خطة |
| `planReceiveTitle` | Plan reçu | Khitta tawasslat | خطة توصلت | الخطة المستلمة |
| `planPreviewFocus` | Objectifs | L-ahdaf | الأهداف | الأهداف |
| `planPreviewTips` | Fiches épinglées | Btayeq m3allaqin | بطاقات معلقة | بطاقات مثبتة |
| `planApply` | Appliquer | Tebbe9 | طبق | تطبيق |
| `planCancel` | Non merci | La chokran | لا شكرا | لا شكراً |
| `planApplied` | Plan appliqué. | L-khitta ttab9at. | الخطة تطبقت. | تم تطبيق الخطة. |
| `planCancelled` | Plan ignoré. Rien n’a changé. | L-khitta tjahlat. 7ta chi 7aja ma tbeddelat. | الخطة تجاهلت. حتى شي حاجة ما تبدلت. | تم تجاهل الخطة. لم يتغير شيء. |
| `planInvalid` | Ce fichier n’est pas un plan Kalimati valide. | Had l-milf machi khitta Kalimati sal7a. | هاد الملف ماشي خطة كاليماتي صالحة. | هذا الملف ليس خطة كاليماتي صالحة. |
| `planFileLabel` | Choisir le fichier reçu | Khtar l-milf li tawassalt bih | ختار الملف اللي توصلت بيه | اختر الملف المستلم |
| `planFrom` | Envoyé le {day} | Tseftet f {day} | تصيفط ف {day} | أُرسل في {day} |
| `planLoadError` | Le plan n’a pas pu être lu. | Ma 9derch l-khitta t9ra. | ما قدرش الخطة تتقرا. | تعذّرت قراءة الخطة. |

#### Fiches conseils — `modules/tips-cards.js` (8 fiches)

**Fiche `montrer`**

| Élément | Français | Darija latine | Darija arabe | Arabe |
|---|---|---|---|---|
| Titre | Montrer avant de demander | Wri 9bel ma t6leb | وري قبل ما تطلب | أظهر قبل أن تطلب |
| Point 1 | Touchez deux ou trois images en parlant. | 9iss 3la jouj wla tlata tsawer w nta kat-hder. | قيس على جوج ولا تلاتة تصاور و نتا كتهضر. | المس صورتين أو ثلاثاً وأنت تتكلم. |
| Point 2 | L’enfant apprend en vous regardant faire. | Ttfel kiy3ellem melli kichoufek. | الطفل كيتعلم ملي كيشوفك. | الطفل يتعلم حين يراك تفعل. |
| Point 3 | Puis attendez sa réponse, sans forcer. | Men be3d tsenna jaweb, bla ma tzid. | من بعد تسنى جواب، بلا ما تزيد. | ثم انتظر جوابه دون إلحاح. |
| Exemple | Avant de demander « Eau », touchez l’image de l’eau et dites le mot. | 9bel ma t6leb « lma », 9iss 3la tswira dyal lma w 9oul l-kelma. | قبل ما تطلب « الماء »، قيس على تصويرة ديال الماء و قول الكلمة. | قبل أن تطلب « الماء »، المس صورة الماء وقل الكلمة. |

**Fiche `attendre`**

| Élément | Français | Darija latine | Darija arabe | Arabe |
|---|---|---|---|---|
| Titre | Attendre 5 secondes en silence | Tsenna 5 d9ay9 b skout | تسنى 5 دقايق بسكوت | انتظر 5 ثوانٍ بصمت |
| Point 1 | Posez la question avec vos images. | Sowel b tsawer dyalek. | سول بالتصاور ديالك. | اطرح السؤال بصورك. |
| Point 2 | Comptez 5 secondes sans rien dire. | 7seb 5 d9ay9 bla kelma. | حسب 5 دقايق بلا كلمة. | عدّ خمس ثوانٍ دون كلام. |
| Point 3 | Puis aidez seulement si besoin. | Men be3d 3awen ghir ila 7taj. | من بعد عاون غير الا حتاج. | ثم ساعد فقط إن احتاج. |
| Exemple | Après « Qu’est-ce que tu veux ? », comptez doucement jusqu’à cinq. | Men be3d « chno bghiti? », 7seb b chwiya 7ta 5. | من بعد « شنو بغيتي؟ »، حسب بشوية حتى 5. | بعد « ماذا تريد؟ »، عدّ بهدوء حتى خمسة. |

**Fiche `feliciter`**

| Élément | Français | Darija latine | Darija arabe | Arabe |
|---|---|---|---|---|
| Titre | Féliciter tout de suite et précisément | Barrer f l-hin b kelma wad7a | برّر فالحين بكلمة واضحة | امدح فوراً وبوضوح |
| Point 1 | Dites tout de suite ce qui est réussi. | 9oul daba chno nje7. | قول دابا شنو نجح. | قل فوراً ما نجح. |
| Point 2 | Montrez le mot ou l’image utilisée. | Wri l-kelma wla tswira. | وري الكلمة ولا التصويرة. | أظهر الكلمة أو الصورة. |
| Point 3 | Une voix douce suffit, sans surplus. | Sout hani kafi, bla zyada. | صوت هاني كافي، بلا زيادة. | صوت هادئ يكفي دون زيادة. |
| Exemple | Quand il touche « Encore », dites : « Tu as demandé encore, bravo ! » | Melli i9iss « Encore », 9oul: « Tlebti encore, bravo! » | ملي يقيس « Encore »، قول: « طلبتي encore، bravo! » | عندما يلمس « المزيد »، قل: « طلبت المزيد، أحسنت! » |

**Fiche `ajouter_mot`**

| Élément | Français | Darija latine | Darija arabe | Arabe |
|---|---|---|---|---|
| Titre | Ajouter un mot à la phrase | Zid kelma 3la jomla | زيد كلمة على الجملة | أضف كلمة إلى الجملة |
| Point 1 | Partez de ce que l’enfant montre. | Bda mn li kaywri t-tfel. | بدا من اللي كيوري الطفل. | ابدأ مما يظهر الطفل. |
| Point 2 | Ajoutez un mot court devant. | Zid kelma 9sira 9dama. | زيد كلمة قصيرة قدامه. | أضف كلمة قصيرة في البداية. |
| Point 3 | Dites la phrase complète, simplement. | 9oul jomla kamla b sohoula. | قول جملة كاملة بسهولة. | قل الجملة كاملة ببساطة. |
| Exemple | Il touche « Eau » : dites « Je veux de l’eau ». | Ki9iss « Lma », 9oul « Bghit lma ». | كيقيّس « الماء »، قول « بغيت الماء ». | يلمس « الماء »: قل « أريد الماء ». |

**Fiche `prevenir`**

| Élément | Français | Darija latine | Darija arabe | Arabe |
|---|---|---|---|---|
| Titre | Prévenir avant un changement | Khabbar 9bel t-taghyir | خبّر قبل التغيير | أخبر قبل التغيير |
| Point 1 | Montrez l’image de l’activité suivante. | Wri tswira dyal chi haja jaya. | وري تصويرة ديال شي حاجة جاية. | أظهر صورة النشاط التالي. |
| Point 2 | Nommez le changement avec peu de mots. | Semmi t-taghyir b chwiya klam. | سمي التغيير بشوية كلام. | سمِّ التغيير بكلمات قليلة. |
| Point 3 | Laissez un court temps avant de passer. | Khelli chwiya wa9t 9bel. | خلي شوية وقت قبل. | اترك وقتاً قصيراً قبل الانتقال. |
| Exemple | Avant de quitter le parc : montrez « Maison » et dites « On rentre ». | 9bel ma tkhrou mn l-mchich: wri « Dar » w 9oul « Ghadi nrj3ou ». | قبل ما تخرجو من المشي: وري « الدار » و قول « غادي نرجعو ». | قبل مغادرة الحديقة: أظهر « البيت » وقل « نعود ». |

**Fiche `moment_difficile`**

| Élément | Français | Darija latine | Darija arabe | Arabe |
|---|---|---|---|---|
| Titre | Pendant un moment difficile | F wa9t sa3ib | فوقت صعيب | خلال لحظة صعبة |
| Point 1 | Parlez moins et baissez la voix. | Hder 9lil w n9ess sout. | هضر قليل و نقص الصوت. | تكلم أقل واخفض صوتك. |
| Point 2 | Proposez le coin calme. | 3red l-coin calm. | عرض الكوان كالم. | اعرض الركن الهادئ. |
| Point 3 | Reprenez ensemble après un temps. | Rj3ou b jouj men be3d chwiya. | رجعو بجوج من بعد شوية. | ثم عودا معاً بعد قليل. |
| Exemple | Il crie : montrez le coin calme, restez près, puis reprenez doucement. | Ila srekh: wri l-coin calm, b9a 7dah, men be3d rj3ou b chwiya. | إلا صرخ: وري الكوان كالم، بقا حداه، من بعد رجعو بشوية. | إذا صرخ: أظهر الركن الهادئ، ابقَ قريباً، ثم عودا بهدوء. |

**Fiche `meme_mot`**

| Élément | Français | Darija latine | Darija arabe | Arabe |
|---|---|---|---|---|
| Titre | Utiliser le même mot partout | Kheddem nafs l-kelma f koul blasa | خدم نفس الكلمة فكل بلاصة | استخدم الكلمة نفسها في كل مكان |
| Point 1 | Choisissez le mot des cartes. | Khtar l-kelma dyal l-karart. | ختار الكلمة ديال الكارطات. | اختر كلمة البطاقات. |
| Point 2 | Dites-le à la maison, à l’école. | 9oulha f dar w f l-mdrasa. | قولها ف الدار و ف المدرسة. | قلها في البيت والمدرسة. |
| Point 3 | Le même mot aide à comprendre. | Nafs l-kelma kat3awen 3la l-fhem. | نفس الكلمة كتعاون على الفهم. | الكلمة نفسها تساعد على الفهم. |
| Exemple | Si la carte dit « Toilettes », dites « toilettes » partout. | Ila l-karata katgoul « Toilettes », 9oul « toilettes » f koul blasa. | إلا الكارطة كتقول « Toilettes »، قول « toilettes » فكل بلاصة. | إذا قالت البطاقة « الحمام »، قل « الحمام » في كل مكان. |

**Fiche `une_langue`**

| Élément | Français | Darija latine | Darija arabe | Arabe |
|---|---|---|---|---|
| Titre | Une langue à la fois | Logha wa7da f kol mera | لغة واحدة فكل مرة | لغة واحدة في كل مرة |
| Point 1 | Montrez l’image dans une langue. | Wri tswira b logha wa7da. | وري التصويرة بلغة واحدة. | أظهر الصورة بلغة واحدة. |
| Point 2 | Dites le mot dans cette langue. | 9oul l-kelma f had l-logha. | قول الكلمة فهاد اللغة. | قل الكلمة بتلك اللغة. |
| Point 3 | Puis passez à l’autre langue. | Men be3d dwez l-logha l-okhra. | من بعد دوز للغة الأخرى. | ثم انتقل إلى اللغة الأخرى. |
| Exemple | Montrez « Lait », dites en français, puis redites en darija. | Wri « Lait », 9oul b l-fransiya, men be3d 3awd b d-darija. | وري « الحليب »، قول بالفرنسية، من بعد عاود بالدارجة. | أظهر « الحليب »، قل بالفرنسية، ثم أعد بالدارجة. |


**X-bis — textes darija corrigés (v10.93)** : `attendre` « Tsenna 5 d9ay9 b skout / تسنى 5 دقايق بسكوت → Tsenna 5 tawani b skat / تسنى 5 ثواني بسكات », point 2 « 7seb 5 d9ay9 bla kelma / حسب 5 دقايق بلا كلمة → 7seb 5 tawani bla ma thder / حسب 5 ثواني بلا ما تهضر » ; `feliciter` « Barrer / برّر → Chejje3 f l-7in / شجّع فالحين » et exemple « Encore / encore / bravo → Zid / zid / mzyan » (« زيد / زيد / مزيان » en darija arabe) ; `prevenir` « l-mchich / المشي → l-jarda / الجردة » ; `moment_difficile` « l-coin calm / الكوان كالم → rokn l-hdou2 / ركن الهدوء » (point 2 et exemple) ; `meme_mot` « l-karart → l-kartat » et exemple darija arabe « Toilettes / toilettes → بيت الما » ; `ajouter_mot` exemple darija arabe « كيقيّس → كيقيس » ; carnet `tag_sommeil_bien` « R9a mzyan / رقا مزيان → N3es mzyan / نعس مزيان ». Contrôle ajouté dans `tools/test-lot-x.mjs` : aucune lettre latine dans `dr-ar` et `ar` sauf `{…}`, ABC, CSV, PDF, A4, KALI.
`npm test` : vert, `NPM_TEST_EXIT:0` ; dernière ligne réelle : `Rouges non autorisés : 0` ; test Lot X : « ✅ Lot X : carnet, cotation détaillée, résumé 60 secondes, période et fiches vérifiés. ».
E2E `npx playwright test tools/e2e/lot-x-outils-pro.spec.mjs` : `3 skipped`, `49 passed (7.6m)`, `E2E_EXIT:0`.
