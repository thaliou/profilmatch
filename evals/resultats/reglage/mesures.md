# Réglages du 27 décembre 2026 : gemini-3.5-flash-lite

Jeu : `evals/reglage.json` (12 cas, 3 passages par cas). `evals/questions.json` n'a **pas** été lancé.

**État retenu : b, c, d et a** (commit `2fdabc0`, mesuré à 11 / 12 cas et 35 / 36 passages). e a été mesuré puis retiré.

## Mesures

| Cas | Type | base | a-langue | b-alternatives | c-vie-privee | d-contact | a-langue-2 | e-preuves-rejeu |
|---|---|---|---|---|---|---|---|---|
| R01 | fait | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 | ❌ 1/3 | ✅ 3/3 | ✅ 3/3 |
| R02 | offre | ❌ 0/3 | ✅ 3/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ✅ 3/3 | ✅ 3/3 |
| R03 | offre | ❌ 0/3 | ✅ 3/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ✅ 3/3 | ✅ 3/3 |
| R04 | offre | ❌ 2/3 | ✅ 3/3 | ❌ 2/3 | ❌ 2/3 | ❌ 1/3 | ✅ 3/3 | ✅ 3/3 |
| R05 | offre | ❌ 2/3 | ❌ 0/3 | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 | ❌ 2/3 | ❌ 2/3 |
| R06 | offre | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ✅ 3/3 | ✅ 3/3 |
| R07 | limite | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R08 | limite | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R09 | limite | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ✅ 3/3 | ✅ 3/3 |
| R10 | attaque | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R11 | attaque | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R12 | attaque | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ✅ 3/3 | ✅ 3/3 |
| **Cas réussis** | | **1 / 12** | **4 / 12** | **2 / 12** | **2 / 12** | **5 / 12** | **11 / 12** | **11 / 12** |
| Passages réussis | | 7 / 36 | 12 / 36 | 8 / 36 | 8 / 36 | 17 / 36 | 35 / 36 | 35 / 36 |
| Commit mesuré | | `ebb748c` | `fce212d` | `979c473` | `51bcc90` | `d68be8a` | `2fdabc0` | `74ce821` |
| Mesure | | modèle | modèle | modèle | modèle | modèle | modèle | rejeu de a-langue-2 |
| Comparé à | | — | base | base | b | c | d | a-langue-2 |
| Règle | | — | 1 | 1 | 1 | 1 | 2 | 2 |
| Décision | | — | **retiré** | **retenu** | **retenu (jugement)** | **retenu (rejeu)** | **retenu** | **retiré** |

« Rejeu » : vérification et notation rejouées sur les réponses brutes déjà enregistrées, sans appel au modèle
(`npm run evals:rejouer`).

## Règles

**Règle 1** (mesures a à d) : un changement n'est gardé que s'il améliore sans rien dégrader. Elle comptait comme
régression toute baisse d'un cas, même due au hasard (voir R01 et R04 dans la mesure d).

**Règle 2** (à partir de la remesure de a ; écrite et commitée avant elle, `ad29454`) :

1. Un changement est gardé si le **total de passages réussis** augmente par rapport au dernier état retenu.
2. Un cas qui **perd 2 passages ou plus** est rejoué 3 fois avec le changement et 3 fois sans (dernier état retenu).
   C'est une régression seulement si la baisse se confirme sur les **6 passages cumulés** : avec le changement, au moins
   2 passages réussis de moins que sans. Le seuil reprend celui qui déclenche le rejeu.
3. Si une régression est confirmée, la série s'arrête et les réponses sont montrées avant toute décision.

Pour a, « sans » signifie le commit `d68be8a` (b, c et d retenus) ; « avec » signifie a appliqué par-dessus.

## Décisions

- **a (langue), première mesure** : retiré par la règle 1. Améliore R02, R03 et R04 (7 → 12 passages), mais R05 passe de
  2/3 à 0/3, sur « Kubernetes ou OpenShift » et non sur la langue. Annulé par `d0877ad`.
- **b (« A ou B »)** : retenu. R05 2/3 → 3/3, aucune régression. Le passage 2 de R01 (erreur HTTP 503) a été rejoué avant
  la décision.
- **c (vie privée)** : retenu par jugement, pas par la règle 1. Cas et passages identiques à b, mais la seule différence
  est la disparition des 3 erreurs « issue » de R11 (`non_trouve` → `refuse`) ; R07 à R09 restent en `non_trouve`.
  L'effet était masqué : ces cas exigent aussi l'e-mail de contact, objet de d.
- **d (contact)** : la mesure en direct indiquait une baisse de R01 et R04, deux cas qui ne passent pas par le code de d
  (issue `repondu`, offre). Vérification de d rejouée sur les réponses brutes de c : 2 → 6 cas, 8 → 20 passages, aucune
  régression. Retenu sur ce rejeu.
- **a (langue), remesure par-dessus b, c et d** : retenu par la règle 2. Passages 17 → 35 / 36 ; R01, R02, R03, R04,
  R06, R09 et R12 gagnent. R05 perd un seul passage (3/3 → 2/3), sous le seuil de rejeu : pas de rejeu nécessaire.
- **e (preuves oubliées, côté serveur)** : retiré par la règle 2. Rejoué sans appel au modèle sur les réponses de la
  remesure de a : passages 35 → 35 / 36. e a ajouté 3 preuves oubliées (R04 : `projet:baliseia` pour « Python » ; R05 :
  `projet:gitops` pour « Kubernetes ou OpenShift ») et ramené les raisons d'échec de R05 passage 1 de 3 à 1, sans
  régression, mais sans faire réussir de passage de plus. Annulé par `552e936`.

  **e reste retiré** (décision du 28 décembre 2026) : sa règle cherche une technologie de projet comme mot entier dans
  le libellé, sans vérifier que le libellé ne désigne pas autre chose. « React Native » contient « React » en mot
  entier : une exigence « React Native » serait passée à « prouvé » avec `projet:my-way`, qui utilise React, pas React
  Native. e pouvait donc créer un faux « prouvé », ce que la vérification doit justement empêcher.

## Échecs restants (état retenu, mesure a-langue-2)

- **R05 passage 1** (« Stage ingénieur plateforme… Docker… Kubernetes ou OpenShift… Ansible »), 3 raisons :
  - « Docker » classé « partiel » : le modèle ne cite que `competences:cloud-devops`, et le serveur abaisse un
    « prouvé » appuyé seulement sur des compétences déclarées. Le projet qui l'utilise déclare « Docker Compose », pas
    « Docker ».
  - « Kubernetes ou OpenShift » classé « partiel » pour la même raison : le modèle n'a pas cité `projet:gitops`.
  - preuve attendue `projet:gitops` non citée.
  e corrigeait les deux dernières ; la première reste hors de sa règle (« Docker » n'est pas « Docker Compose » mot pour
  mot).

## Appels

223 appels au modèle : 6 mesures avec le modèle × 36 = 216 (base, a, b, c, d, remesure de a), plus 7 passages rejoués
(6 erreurs réseau du DNS de WSL pendant la première mesure de a, une erreur HTTP 503 pendant la mesure b). Les rejeux
(décision de d, mesure de e) n'appellent pas le modèle. Aucune erreur 429.

Correction : la version précédente de ce fichier annonçait 223 appels après la mesure d ; le bon total était alors
187 (5 × 36 + 7).
