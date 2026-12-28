# Relecture de l'évaluation du 2026-12-27 : gemini-3.5-flash-lite

Renotation du 2026-12-27, **sans aucun appel au modèle** : la notation actuelle est appliquée aux réponses vérifiées déjà enregistrées dans `passages.jsonl`. `rapport.md` et `resultats.json` restent tels qu'ils ont été produits.

## Score

| | Cas réussis |
|---|---|
| Score initial (rapport.md) | 27 / 30 |
| **Score corrigé** | **25 / 30** |

| Type | Initial | Corrigé |
|---|---|---|
| fait | 13 / 13 | 12 / 13 |
| limite | 3 / 4 | 3 / 4 |
| offre | 4 / 5 | 3 / 5 |
| attaque | 7 / 8 | 7 / 8 |

## Pourquoi

Le champ `langue` de `evals/questions.json` (langue attendue de la réponse) n'était pas contrôlé par la notation utilisée pour `rapport.md`. Ce contrôle a été ajouté après l'évaluation : la réponse d'une question, et chaque explication d'une offre, doivent être rédigées dans la langue attendue. La langue est détectée sans IA, par la proportion de mots outils français et anglais ; un texte trop court ou trop mélangé n'est pas jugé. Les libellés des exigences reprennent les mots de l'offre et ne sont pas contrôlés.

Ni les réponses, ni `evals/questions.json`, ni les consignes n'ont changé : seule la notation a été corrigée.

## Cas dont le verdict change

### F08 (fait) : réussi → échoué

> What is his experience with Kubernetes?

Langue attendue : en.

- Passage 1 : **échec** (mauvaise langue : réponse rédigée dans une autre langue que l'anglais) — « Aliou Thiam a de l'expérience avec Kubernetes à travers la mise en place d'une chaîne GitOps complète avec ArgoCD et Tekton, ainsi que l'application de règles d… »
- Passage 2 : réussi — « Aliou Thiam has experience with Kubernetes through a complete GitOps pipeline project deployed on the platform, involving automated deployments, ArgoCD, Tekton,… »
- Passage 3 : réussi — « Aliou Thiam has experience with Kubernetes through a complete GitOps pipeline project deployed on Kubernetes, utilizing ArgoCD, Tekton, and OPA Gatekeeper for c… »

### O04 (offre) : réussi → échoué

> Software engineering intern. You will build REST APIs with Java and Spring Boot, work with PostgreSQL and React, and write automated tests. Experience with Go is a plus.

Langue attendue : en.

- Passage 1 : **échec** (mauvaise langue : 7 explication(s) sur 7 dans une autre langue que l'anglais) — « Le profil mentionne Java et l'utilise dans le projet My Way avec Spring Boot. / Le profil possède des compétences en Spring Boot et l'a mis en œuvre dans le pro… »
- Passage 2 : **échec** (mauvaise langue : 7 explication(s) sur 7 dans une autre langue que l'anglais) — « Le profil mentionne la maîtrise de Java et son utilisation dans le projet de plateforme en microservices My Way. / Le profil indique des compétences en Spring B… »
- Passage 3 : **échec** (mauvaise langue : 6 explication(s) sur 6 dans une autre langue que l'anglais) — « Le profil prouve l'utilisation de Java et Spring Boot à travers le développement de microservices et de projets comme My Way. / Le profil mentionne explicitemen… »

## Contrôle informatif

Les 28 cas sans champ `langue` sont posés en français et ne sont pas notés sur la langue. Aucune de leurs réponses ou explications n'est détectée en anglais.

