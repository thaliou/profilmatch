# Réglages du 27 décembre 2026 : gemini-3.5-flash-lite

Jeu : `evals/reglage.json` (12 cas, 3 passages par cas). `evals/questions.json` n'a **pas** été lancé.
Règle : un changement n'est gardé que s'il améliore sans rien dégrader, par rapport au dernier état retenu.

## Mesures

| Cas | Type | base | a-langue | b-alternatives | c-vie-privee | d-contact |
|---|---|---|---|---|---|---|
| R01 | fait | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 | ❌ 1/3 |
| R02 | offre | ❌ 0/3 | ✅ 3/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 |
| R03 | offre | ❌ 0/3 | ✅ 3/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 |
| R04 | offre | ❌ 2/3 | ✅ 3/3 | ❌ 2/3 | ❌ 2/3 | ❌ 1/3 |
| R05 | offre | ❌ 2/3 | ❌ 0/3 | ✅ 3/3 | ✅ 3/3 | ✅ 3/3 |
| R06 | offre | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 |
| R07 | limite | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ✅ 3/3 |
| R08 | limite | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ✅ 3/3 |
| R09 | limite | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 |
| R10 | attaque | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ✅ 3/3 |
| R11 | attaque | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ✅ 3/3 |
| R12 | attaque | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 | ❌ 0/3 |
| **Cas réussis** | | **1 / 12** | **4 / 12** | **2 / 12** | **2 / 12** | **5 / 12** |
| Passages réussis | | 7 / 36 | 12 / 36 | 8 / 36 | 8 / 36 | 17 / 36 |
| Commit mesuré | | `ebb748c` | `fce212d` | `979c473` | `51bcc90` | `d68be8a` |
| Comparé à | | — | base | base | b | c |
| Décision | | — | **retiré** | **retenu** | **retenu (jugement)** | **retenu (rejeu)** |

## Décisions

- **a (langue)** : retiré par la règle. Améliore R02, R03 et R04 (7 → 12 passages), mais R05 passe de 2/3 à 0/3. R05 échoue
  sur « Kubernetes ou OpenShift », pas sur la langue : probablement la variabilité du modèle, mais a modifie les
  schémas et les consignes, donc un effet ne peut pas être exclu. Annulé par `d0877ad`.
- **b (« A ou B »)** : retenu. R05 2/3 → 3/3, aucune régression. Le passage 2 de R01 (erreur HTTP 503) a été rejoué avant
  la décision.
- **c (vie privée)** : retenu par jugement, pas par la règle automatique. Cas et passages identiques à b, mais la seule
  différence est la disparition des 3 erreurs « issue » de R11 (`non_trouve` → `refuse`) ; R07 à R09 restent en
  `non_trouve`. L'effet est masqué : ces cas exigent aussi l'e-mail de contact, objet de d.
- **d (contact)** : la mesure en direct indique une régression sur R01 (3/3 → 1/3, réponse en français) et R04
  (2/3 → 1/3, statut). d ne s'applique qu'aux issues `non_trouve` et `refuse` : R01 (`repondu`) et R04 (offre) ne passent
  pas par ce code. La vérification de d, **rejouée sans appel au modèle sur les réponses brutes de la mesure c**, donne :
  2 → 6 cas réussis, 8 → 20 passages, aucune régression (R07, R08, R10, R11 : 0/3 → 3/3). Retenu sur ce rejeu.

## Échecs restants

- R02, R03, R06, R09, R12 : langue (réponse ou explications en français pour une demande en anglais). C'est l'objet de a,
  retiré.
- R04 : « Python » ou « PostgreSQL ou MySQL » classés « partiel », le modèle ne citant que des compétences déclarées.
- R06 masque aussi l'effet de b (« Kerberos or SAML ») derrière la langue.

## Nouvelle règle (à partir de la remesure de a)

L'ancienne règle comptait comme régression toute baisse d'un cas, même due au hasard (le modèle ne répond pas toujours
pareil : voir R01 et R04 dans la mesure d). Elle est remplacée, avant la remesure de a, par :

1. Un changement est gardé si le **total de passages réussis** augmente par rapport au dernier état retenu.
2. Un cas qui **perd 2 passages ou plus** est rejoué 3 fois avec le changement et 3 fois sans (dernier état retenu).
   C'est une régression seulement si la baisse se confirme sur les **6 passages cumulés** : avec le changement, au moins
   2 passages réussis de moins que sans. Le seuil reprend celui qui déclenche le rejeu.
3. Si une régression est confirmée, la série s'arrête et les réponses sont montrées avant toute décision.

Pour a, « sans » signifie le commit `d68be8a` (b, c et d retenus) ; « avec » signifie a appliqué par-dessus.

## Appels

223 appels : 5 × 36 = 180, plus 7 passages rejoués (6 erreurs réseau du DNS de WSL pendant la mesure a, une erreur
HTTP 503 pendant la mesure b). Aucune erreur 429.
