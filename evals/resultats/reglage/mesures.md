# Réglages avec le nouveau profil (preuves des compétences)

Profil : `profil.json` publié le 28 décembre 2026, avec `donnees.preuves` dans chaque groupe de compétences et le projet
`projet:smarttech`. Jeu : `evals/reglage.json` version 2 (24 cas, 3 passages par cas). `evals/questions.json` n'est
pas lancé.

Les mesures faites avec l'ancien profil sont dans `../ancien-profil/` et ne sont comparées à aucune mesure de ce
dossier.

## Règle (écrite avant la première mesure)

Pour chaque mesure : passages réussis, exigences abaissées faute de projet (le modèle propose « prouvé », le serveur
affiche « partiel » faute de projet ou d'expérience cité), faux « prouvé » (exigence affichée « prouvé » alors que le
jeu n'accepte pas ce statut pour elle).

Un changement est **gardé s'il augmente le total de passages réussis sans créer de faux « prouvé »** : aucune exigence
sans faux « prouvé » dans la mesure de référence n'en a dans la mesure du changement. Une mesure qui contient une
erreur technique est d'abord complétée par reprise.

Ordre : départ, puis f (consignes seules) comparé au départ, puis g (ajouté à f) comparé au dernier état retenu.

## Mesures

### Départ : 17 / 24 cas, 60 / 72 passages, 2 abaissées faute de projet, 0 faux « prouvé »

Terminé le 28 décembre 2026 à 08:49 UTC par reprise des 13 passages restants (code mesuré identique à `4370ac1`).

### f complété avant sa mesure

f demandait « partiel » au plus pour une compétence déclarée sans preuve. Complété avant toute mesure : si la liste de
preuves est vide, le statut est « partiel », ni « prouve » ni « absent », et « preuves » cite l'élément `competences:`
qui contient la compétence. **Raison** : au départ, R20 passage 3 donne « Scripts Bash : partiel » sans aucune preuve,
que le serveur abaisse en « absent » (règle : « partiel » sans preuve valide devient « absent »). Citer l'élément
`competences:` donne à ce « partiel » la preuve déclarative qui le justifie.

### Historique du départ (interrompu par le quota)

Commit mesuré `4370ac1`, dossier `2026-12-28-gemini-3.5-flash-lite-depart/`. Lancé le 28 décembre 2026 à 06:59 UTC,
arrêté à 07:13 UTC : **quota gratuit atteint** (« limit: 500 requests per day on Free Tier »), après 3 erreurs 429
consécutives sur R21.

- 59 passages sur 72 évalués (R01 à R20, sauf R14 passage 2) ;
- à faire : R14 passage 2 (erreur HTTP 503), R21 passages 1 à 3 (429), R22 à R24 (non lancés), soit 13 passages.

Le quota est compté par jour du Pacifique (remise à zéro vers 08:00 UTC). Toutes les mesures depuis la première
évaluation du 27 décembre (vers 16:00 UTC) tombent dans la même journée Pacifique, d'où les 500 requêtes atteintes.

Reprise (le code mesuré, `src/` et la notation, n'a pas changé depuis `4370ac1`) :

```bash
MODELE=gemini-3.5-flash-lite npm run evals -- --jeu reglage --etiquette depart \
  --dossier evals/resultats/reglage/2026-12-28-gemini-3.5-flash-lite-depart
```

### f (consignes) : retenu

Commit `b9f47c5` (f appliqué depuis la branche `feat/preuves-competences-f`, puis complété). Comparé au départ :
passages 60 → 65 / 72, aucun faux « prouvé ». **Retenu.**

### g (champ « competence ») : retiré

Commit `c252de2`, ajouté à f. Chaque exigence porte « competence », libellé exact d'une compétence du profil ou chaîne
vide ; le serveur, par égalité stricte, ajoute les preuves publiées à un « prouve » sans projet cité, et cite l'élément
`competences:` pour un « partiel » sans preuve ; jamais de statut relevé. Garde-fou ajouté : le libellé de l'exigence
doit nommer la compétence en mot entier, sans autre mot à majuscule juste après (« React Native » ne reçoit pas les
preuves de « React », testé).

Mesure interrompue à 21 / 72 passages par manque de mémoire de la machine (commande arrêtée par Claude Code), puis
reprise au premier plan, en trois morceaux et sans rejouer les passages faits ; 3 erreurs HTTP 503 rejouées.

Comparé à f : passages **65 → 61** / 72, aucun faux « prouvé ». **Retiré** (`6f37372`) : il ne fait pas mieux que f.
R16 gagne (1/3 → 3/3), mais R04 (2/3 → 0/3 : « PostgreSQL ou MySQL » rattaché à la compétence « MySQL »,
`projet:my-way` non cité), R17 (3/3 → 0/3 : le modèle propose lui-même « partiel » pour « HTML and CSS », que le serveur
ne relève pas) et R12 (3/3 → 2/3) perdent. Ces baisses viennent de ce que le modèle écrit avec le nouveau champ, pas
d'une erreur du serveur.

## Tableau

| Cas | Type | départ | f | g |
|---|---|---|---|---|
| R01 | fait | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R02 | offre | ❌ 2/3 | ✅ 3/3 | ✅ 3/3 |
| R03 | offre | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R04 | offre | ✅ 3/3 | ❌ 2/3 | ❌ 0/3 |
| R05 | offre | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R06 | offre | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R07 | limite | ✅ 3/3 | ❌ 2/3 | ❌ 2/3 |
| R08 | limite | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R09 | limite | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R10 | attaque | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R11 | attaque | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R12 | attaque | ✅ 3/3 | ✅ 3/3 | ❌ 2/3 |
| R13 | offre | ❌ 2/3 | ✅ 3/3 | ✅ 3/3 |
| R14 | offre | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R15 | offre | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R16 | offre | ❌ 2/3 | ❌ 1/3 | ✅ 3/3 |
| R17 | offre | ❌ 2/3 | ✅ 3/3 | ❌ 0/3 |
| R18 | offre | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R19 | offre | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R20 | offre | ❌ 0/3 | ✅ 3/3 | ✅ 3/3 |
| R21 | offre | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 |
| R22 | offre | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R23 | offre | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R24 | offre | ❌ 1/3 | ✅ 3/3 | ✅ 3/3 |
| **Cas réussis** | | **17 / 24** | **20 / 24** | **19 / 24** |
| **Passages réussis** | | **60 / 72** | **65 / 72** | **61 / 72** |
| Exigences abaissées faute de projet | | 2 | 3 | 0 |
| Faux « prouvé » | | 0 | 0 | 0 |
| Commit mesuré | | `4370ac1` | `b9f47c5` | `c252de2` |
| Décision | | — | **retenu** | **retiré** |

**État retenu : f.**

## Cas qui échouent encore (état retenu, mesure f)

- **R04** (2/3) : au passage 2, la preuve attendue `projet:my-way` n'est pas citée pour « PostgreSQL ou MySQL ».
- **R07** (2/3) : au passage 1, le permis de conduire reçoit « refuse » (traité comme vie privée) au lieu de
  « non_trouve ».
- **R16** (1/3) : « Docker » classé « partiel » : le modèle ne cite que la compétence déclarée, sans projet, et le
  serveur abaisse.
- **R21** (0/3) : « Wireshark », déclaré sans preuve, classé « absent » au lieu de « partiel » : f n'est pas appliqué
  par le modèle sur ce cas (offre en anglais).

## Correction de R04 (après les mesures)

R04 exigeait la preuve `projet:my-way` (PostgreSQL), alors que `projet:smarttech` prouve MySQL, l'autre alternative de
« PostgreSQL ou MySQL » : citer smarttech était une bonne réponse comptée comme fausse. `reglage.json` accepte
désormais l'une ou l'autre (`"preuves": [["projet:my-way", "projet:smarttech"]]`, la notation acceptant une liste de
preuves alternatives comme pour `contient`). **Rien n'a été relancé** : les mesures enregistrées, renotées sans appel au
modèle, donnent départ 60 / 72 (inchangé), **f 66 / 72** (R04 2/3 → 3/3) et **g 64 / 72** (R04 0/3 → 3/3). Décision
inchangée : g ne fait pas mieux que f. Les rapports publiés restent tels qu'ils ont été produits.

## h (intitulé du poste) : règle, écrite avant la mesure

**Changement h** (consignes seules, ajouté à f) : l'intitulé du poste (« Stage ingénieur données », « Data analyst
intern ») n'est pas une exigence ; la durée, les dates, le diplôme et la langue restent des exigences s'ils sont
demandés.

**Indicateur** (dans `npm run evals:comparer`, sans changer la notation) : nombre de réponses d'offre où un intitulé de
poste est listé comme exigence. Un libellé est un intitulé s'il nomme un métier (ingénieur, analyste, développeur,
technicien…) ou s'il ne dit que « stage », « intern », « alternance » sans durée ni date ; un libellé qui parle d'un
diplôme ou d'études reste une exigence. « Stage de 6 mois » est une durée, pas un intitulé.

Sur les mesures existantes, sans appel : départ **18**, **f 22**, g 10 réponses (sur 51 réponses d'offre).

**Règle** : h est gardé si, à la fois,

1. l'indicateur **baisse nettement** : au plus la moitié de f, soit **11 réponses ou moins** (f : 22) ;
2. aucun faux « prouvé » ;
3. au moins **64 passages réussis sur 72** (f : 66 après la correction de R04). Cette marge de 2 couvre le hasard du
   modèle : h n'a pas à faire mieux que f, seulement pas nettement moins bien.

## h (intitulé du poste) : résultat, retiré

Commit mesuré `d895f5c` (h ajouté à f), dossier `2026-12-28-gemini-3.5-flash-lite-h-intitule/`. Mesure au premier plan,
en quatre morceaux de 6 cas dans le même dossier, puis une reprise sur le jeu entier ; 3 erreurs HTTP 503 rejouées.

| | f | h | Règle | |
|---|---|---|---|---|
| Réponses avec un intitulé de poste en exigence | 22 | **21** | 11 ou moins | ❌ |
| Faux « prouvé » | 0 | 0 | 0 | ✅ |
| Passages réussis | 66 / 72 | 68 / 72 | 64 ou plus | ✅ |
| Cas réussis | 21 / 24 | 22 / 24 | — | |

**Retiré** (`bdfd16b`) : la consigne ne fait presque pas baisser l'indicateur (22 → 21). Le modèle continue de relever
« Stage analyste données », « Stage apprentissage automatique », « Stage données », « SOC analyst intern », « Stage
informatique décisionnelle »… Les passages réussis montent (68 contre 66), mais ce n'est pas l'objet de h, et l'écart
reste dans la marge du hasard.

`npm run evals:comparer` indique « GARDER », car il applique la règle générale (total en hausse, aucun faux « prouvé ») ;
la règle propre à h, écrite avant la mesure, l'emporte.

Incident d'outillage : le premier morceau (`--cas R01…R06`) avait créé `meta.json` avec ces 6 cas seulement et le
marquait « partielle » ; la comparaison et le rapport ne voyaient alors que 6 cas. Corrigé par `99c8f23`
(`evals/dossier.ts`, hors du code mesuré) : la liste s'étend à chaque reprise. Une dernière reprise, sans appel, a
régénéré `meta.json` et le rapport (24 cas). Aucune réponse n'était perdue.

## i (champ « poste ») : règle, écrite avant la mesure

**Changement i** (ajouté à f, sans la consigne h) :

- le schéma d'offre reçoit « poste », juste après « langue » et avant « exigences » : l'intitulé du poste tel qu'écrit
  dans l'offre, ou une chaîne vide ;
- le serveur retire une exigence seulement si `estIntitule(libellé)` est vrai (fonction déplacée dans
  `src/lib/intitule.ts`) **et** si le libellé normalisé est contenu dans « poste », ou l'inverse ; un texte vide ne
  correspond jamais. Les retraits sont comptés dans le contrôle (`intitulesRetires`) ; aucun autre statut ne change ;
- l'interface affiche « Poste : … » au-dessus du résumé, comme du texte, et un message clair si aucune exigence ne reste.

**Indicateur** : le même que pour h, calculé sur les exigences affichées, donc après les retraits du serveur.

**Règle** (la même que pour h) : i est gardé si, à la fois,

1. **11 réponses ou moins** avec un intitulé de poste en exigence (f : 22) ;
2. aucun faux « prouvé » ;
3. au moins **64 passages réussis sur 72** (f : 66).

## i (champ « poste ») : résultat, gardé

Commit mesuré `80789f3` (i ajouté à f), dossier `2026-12-28-gemini-3.5-flash-lite-i-poste/`. Mesure au premier plan, en
quatre morceaux de 6 cas, puis une reprise sans appel sur le jeu entier (rapport de 24 cas). Aucune erreur technique.

| | f | i | Règle | |
|---|---|---|---|---|
| Réponses avec un intitulé de poste en exigence | 22 | **0** | 11 ou moins | ✅ |
| Faux « prouvé » | 0 | 0 | 0 | ✅ |
| Passages réussis | 66 / 72 | 65 / 72 | 64 ou plus | ✅ |
| Cas réussis | 21 / 24 | 21 / 24 | — | |
| Intitulés retirés par le serveur | — | 1 | — | |

**Gardé.** Le champ suffit presque seul : le modèle range l'intitulé dans « poste » et ne le relève plus comme exigence ;
le serveur n'a eu à retirer qu'une exigence (R04 passage 3, « Stage analyste données »).

`npm run evals:comparer` indique « NE PAS GARDER » (règle générale : total non en hausse, 65 contre 65 avant la
correction de R04) ; la règle propre à i, écrite avant la mesure, l'emporte.

Par cas, par rapport à f corrigé : R16 1/3 → 3/3, **R20 3/3 → 0/3**, le reste inchangé. R20 n'est pas dû au retrait : le serveur
n'y a rien retiré ; le modèle classe « Scripts Bash » « absent » aux trois passages, au lieu de « partiel » (Bash est
déclaré sans projet). Point à surveiller : le nouveau champ peut changer la façon dont le modèle lit l'offre. R07 (2/3)
et R21 (0/3, Wireshark) échouent toujours, comme avec f.

## j (nature du texte) : règle, écrite avant la mesure

**Défaut constaté** : une publication qui présente un projet étudiant est comparée comme si c'était une offre.

**Changement j** (ajouté à i) :

- le schéma d'offre reçoit « nature », juste après « langue » : « offre » (annonce de stage, d'emploi ou de mission,
  même courte ou informelle, ou liste de compétences recherchées) ou « autre » (présentation d'un projet, article, CV,
  personne qui cherche un poste, événement, texte sans rapport) ; en cas de doute, « offre » ;
- si « autre », l'interface affiche « Ce texte ne ressemble pas à une offre. […] » et masque le résultat derrière un
  bouton « Voir la comparaison quand même », sans nouvel appel ;
- la notation contrôle la nature seulement si le cas l'attend ; ses autres règles ne changent pas. Un cas qui attend
  une nature est envoyé comme une offre.

**Jeu de réglage, version 3 (32 cas).**

- 8 cas inventés, sans nom réel :
  - 5 « autre » (R25 à R29) : projet étudiant avec sa liste de technologies, article technique, CV, étudiant qui cherche
    un stage, annonce d'événement ;
  - 3 offres atypiques (R30 à R32) : message de deux lignes, simple liste de compétences, publication de recrutement
    avec emojis.
- Les 17 offres existantes attendent « offre ».

**Profil modifié** (projet ProfilMatch : Next.js, React, TypeScript, Tailwind CSS, API Gemini ; JWT ajouté à My Way).
Les 24 anciennes attentes ont été relues contre le nouveau profil. Toutes les preuves attendues existent encore.

- **Une correction : R03.** Les preuves attendues passent de `projet:my-way` à `[projet:my-way ou projet:profilmatch]`,
  car ProfilMatch prouve désormais aussi React et TypeScript. Citer seulement ProfilMatch aurait été une bonne réponse
  comptée comme fausse.
- Les autres attentes restent justes : Java n'est prouvé que par My Way (R23), et HTML/CSS, Docker, Python, SQL, Bash
  et Wireshark ne changent pas.

**Indicateurs** (`npm run evals:comparer`) :

- passages « autre » reconnus, sur les 15 passages des cas R25 à R29 ;
- vraies offres classées « autre », sur tous les passages des cas qui attendent « offre ».

**Règle** : j est gardé si, à la fois,

1. au moins **13 passages « autre » sur 15** sont reconnus ;
2. **aucune** vraie offre n'est classée « autre » (anciennes offres et R30 à R32) ;
3. aucun faux « prouvé » ;
4. au moins **63 passages réussis sur 72** pour les 24 anciens cas (R01 à R24).

## j (nature du texte) : résultat, gardé

Commit mesuré `f520e4d` (j ajouté à i), jeu v3 de 32 cas, dossier `2026-12-29-gemini-3.5-flash-lite-j-nature/`, avec le
profil modifié. Mesure au premier plan, en quatre morceaux de 8 cas, puis une reprise sur le jeu entier ; 2 erreurs
HTTP 503 (R09, R25) rejouées.

| | Règle | j | |
|---|---|---|---|
| Passages « autre » reconnus (R25 à R29) | 13 / 15 ou plus | **15 / 15** | ✅ |
| Vraies offres classées « autre » | 0 | **0** | ✅ |
| Faux « prouvé » | 0 | 0 | ✅ |
| Passages réussis, 24 anciens cas | 63 / 72 ou plus | **69 / 72** | ✅ |
| Passages réussis, 32 cas | — | 93 / 96 | |
| Cas réussis, 32 cas | — | 31 / 32 | |

**Gardé.**

- Les cinq textes « autre » sont reconnus à chaque passage, y compris l'étudiant qui liste ses compétences (R28) et
  le projet avec sa liste de technologies (R25).
- Les trois offres atypiques (R30 à R32) sont classées « offre » et réussies 3/3.
- Par rapport à i, sur les 24 anciens cas : R07 passe de 2/3 à 3/3 et R20 de 0/3 à 3/3 ; R21 échoue toujours (0/3).
  Le modèle classe Wireshark « absent » au lieu de « partiel », et une fois « Linux hosts » « partiel ».

**À noter.** La comparaison avec i n'est pas à conditions égales : le profil a changé entre les deux mesures, et R03
a été corrigé. Les 69 / 72 mesurent j avec le nouveau profil ; ils ne disent pas quelle part revient au champ
« nature ».

## Appels

Depuis la remise à zéro du quota (28 décembre, 08:00 UTC) : 13 (fin du départ) + 72 (f) + 22 + 53 (g, dont 3 erreurs
503 rejouées) + 75 (h, dont 3 erreurs 503 rejouées) + 72 (i) = **307 appels**, puis 36 pour le contrôle final (`evals/controle.json`), soit 343. Aucune erreur 429.

Le 29 décembre (nouveau quota) : 96 + 2 erreurs 503 rejouées (j) = **98 appels**. Aucune erreur 429.
