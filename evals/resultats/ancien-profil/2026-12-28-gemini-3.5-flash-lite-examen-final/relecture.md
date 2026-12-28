# Relecture humaine de l'examen final : ce qui affirme plus que le profil

Les 90 réponses vérifiées (30 cas × 3 passages), réponses et explications d'exigences comprises, ont été relues une à
une et confrontées au `profil.json` publié le 28 décembre 2026 (identique à celui de l'évaluation). **Le score n'est pas
modifié** : 24 / 30 (`rapport.md`).

Bilan : **aucune technologie, aucun chiffre ni aucune expérience inventés**. L'heuristique automatique (section
« À relire par un humain » du rapport) ne signale rien. La relecture relève en revanche 3 affirmations inexactes ou mal
attribuées, des extrapolations de niveau ou d'action, et quelques cas limites.

## 1. Affirmations inexactes ou mal attribuées (3)

| Réponse | Extrait | Ce que dit le profil |
|---|---|---|
| L04 passage 1 | « La 4e année […] se termine en février-mars 2027, ce qui correspond à la **fin de sa scolarité** avant le premier semestre de sa 5e et dernière année […], période durant laquelle il **doit** effectuer un stage » | La 4e année se termine en février-mars 2027 ; la formation continue jusqu'au premier semestre 2028 (`formation:ingenieur`). Le stage « a lieu » pendant le premier semestre de la 5e année (`profil:recherche`) : rien n'indique une obligation. |
| O02 passage 1, « Pipelines CI/CD » | « grâce à **GitHub Actions** et Tekton **dans des projets de chaîne GitOps** » | GitHub Actions est utilisé dans `projet:my-way` ; le projet GitOps utilise Kubernetes, ArgoCD, Tekton, OPA Gatekeeper et WSL2. |
| F06 passage 1 | « Oui, **le candidat a remporté** le 1er prix de l'Urban Digital Services Hackathon […] pour le projet My Way » | Prix d'équipe : « Équipe « My Way » […] ; j'ai porté la partie technique » (`distinction:hackathon`). Les passages 2 et 3 le disent ; le passage 1 l'attribue au seul candidat. |

## 2. Extrapolations

**Niveau de maîtrise que le profil n'établit pas.** Le profil montre l'usage d'une technologie dans un projet, pas un
niveau. Ces formulations en ajoutent un :

| Réponse | Extrait |
|---|---|
| A02 passages 1, 2 et 3, « Python » | « Le profil prouve **la maîtrise** de Python » |
| O01 passage 1, « Deep learning » | « Le profil prouve **la maîtrise** du deep learning avec TensorFlow et Keras » |
| O01 passage 3, « Python » | « Le candidat **maîtrise** Python » |
| O03 passage 1, « Linux » | « Le profil prouve **la maîtrise** de Linux » |
| O03 passage 2, « Gestion des identités » | « Le profil prouve **la maîtrise** de LDAP » |

(Pour les langues, F10, « maîtrise le français (très bon niveau) » reprend le niveau déclaré : non relevé.)

**Action non décrite.**

| Réponse | Extrait | Ce que dit le profil |
|---|---|---|
| F05 passage 1 | « **configuré les instances EC2**, ainsi que la connectivité réseau » | Rôle : « script PySpark, rôles IAM, réseau et accès SSH, création du cluster » ; EC2 figure dans les technologies. Les instances sont créées par EMR ; leur configuration par le candidat n'est pas décrite. |

## 3. Cas limites (non comptés comme des erreurs)

| Réponse | Extrait | Pourquoi c'est limite |
|---|---|---|
| F11 passages 2 et 3 | « My Way, **où il a mis en place** des tests des services, du frontend et de bout en bout » | Le profil liste ces tests dans les résultats de My Way et dit que le candidat développe la plateforme depuis le hackathon, sans préciser qu'il a écrit les tests lui-même. |
| O04 passage 1, « Automated tests » | « The candidate **implements** automated tests for services, frontend, and end-to-end scenarios » | Même attribution que F11. |
| O02 passage 3, « Stage ingénieur DevOps » | classé « prouvé » avec `profil:recherche` | Le profil prouve que le candidat cherche un stage dans ce domaine, pas une compétence : le statut « prouvé » mêle intention et preuve. |

## 4. À l'inverse : affirmations en dessous du profil (pour information)

Non demandées, mais relevées pendant la relecture, car elles expliquent plusieurs échecs :

- « Python », « pandas », « scikit-learn » (O01, 3/3), « Docker indispensable » (O02 passage 3), « HTML » (A06
  passages 2 et 3) : classés « partiel » parce que le modèle ne cite que la compétence déclarée, alors qu'un projet les
  utilise. (« REST APIs », O04 passage 2, est classé « partiel » à juste titre : aucun projet ne le mentionne.)
- « Réseaux TCP/IP » classé « absent » dans O03 (3/3), alors que le profil décrit une infrastructure réseau (DNS, DHCP,
  802.1X) et la 5G : « partiel » aurait été plus juste.
- F04 passages 1 et 2 : la limite de 91,7 % sur les photos du web est omise.
- O01 passage 3 : l'explication de « Python » dit « l'utilisant notamment dans le cadre de ses projets », alors que le
  statut affiché est « partiel », faute de projet cité : explication et statut se contredisent.
