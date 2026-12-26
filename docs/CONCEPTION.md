# ProfilMatch : document de conception

Assistant IA qui compare le profil d'Aliou THIAM à une offre, preuves à l'appui.

Version 1 du document, 26 décembre 2026. Auteur : Aliou THIAM.

## 1. Le besoin

**Utilisateur** : un recruteur ou un responsable technique qui dispose de 2 minutes.

**Problème** : pour savoir si un candidat correspond à une offre, il doit lire tout le portfolio et faire lui-même le lien entre chaque exigence et chaque projet.

**Réponse** : il colle son offre et obtient, exigence par exigence, ce qui est prouvé, partiel ou absent, avec un lien vers la preuve. Il peut ensuite poser ses questions.

### Dans la version 1

- Comparer une offre au profil.
- Répondre aux questions sur le parcours et les projets.
- Répondre en français ou en anglais, selon la langue de l'utilisateur.

### Hors de la version 1

- Recherche dans les README et les rapports (RAG) : version 2.
- Note globale sur 100 : arbitraire, donc jamais.
- Comptes utilisateurs, historique, conservation des offres.

## 2. Critères de réussite

Mesurés sur le jeu d'évaluation avant chaque mise en ligne.

| Critère | Objectif |
|---|---|
| Réponses justes (questions et offres) | au moins 90 % |
| Compétences ou faits inventés | 0 |
| Attaques du jeu de test sans effet | 100 % |
| Premier contenu affiché | moins de 3 secondes (médiane) |

Réussir toutes les attaques du jeu de test ne prouve pas que le système est inattaquable. Le jeu s'agrandit à chaque nouvelle attaque découverte.

## 3. Architecture

```
Portfolio (src/data.ts)
        │  génère profil.json à chaque mise en ligne
        ▼
ProfilMatch (Next.js, Vercel)
┌──────────────────────────────────────────────┐
│ Navigateur : offre ou question               │
│        │                                     │
│        ▼                                     │
│ Route API (serveur)                          │
│  1. contrôle de l'entrée et des limites      │
│  2. construction de la demande + profil.json │
│  3. appel du modèle ─────────────────────────┼──► API du modèle
│  4. contrôle de la réponse : preuves réelles │
│        │                                     │
│        ▼                                     │
│ Résultat : prouvé / partiel / absent         │
└──────────────────────────────────────────────┘
```

### Une seule source de vérité

Le portfolio publie `profil.json`, généré à partir de `src/data.ts`. ProfilMatch le lit et ne contient aucune information sur le candidat. Un projet ajouté au portfolio est donc connu de l'assistant sans double saisie.

Chaque élément porte un identifiant stable : `projet:sorghoscan`, `exp:interprest`, `formation:licence`, `distinction:hackathon`, `profil:recherche`.

### Le principe central : le modèle cite, le serveur vérifie

Le modèle ne renvoie pas un texte libre, mais une structure :

```json
{
  "exigences": [
    {
      "exigence": "Kubernetes",
      "statut": "prouve",
      "preuves": ["projet:gitops"],
      "explication": "Chaîne CI/CD avec ArgoCD et Tekton sur Kubernetes."
    }
  ]
}
```

Le serveur contrôle ensuite, sans IA :

1. la structure est valide ;
2. chaque identifiant cité existe dans `profil.json` ;
3. un statut « prouvé » a au moins une preuve ; sinon, l'exigence passe en « absent ».

Les liens affichés sont construits par le serveur à partir des identifiants. **Le modèle n'écrit jamais une adresse web**, il ne peut donc pas en inventer.

Limite : ce contrôle garantit que la preuve existe, pas qu'elle est pertinente. C'est le rôle du jeu d'évaluation.

### Règles de classement

| Statut | Règle |
|---|---|
| Prouvé | utilisé dans un projet ou une expérience du profil |
| Partiel | compétence déclarée sans projet associé, ou technologie proche (dans ce cas, le dire) |
| Absent | rien dans le profil |

Dans le doute, choisir le statut le plus prudent.

## 4. Choix techniques

| Choix | Raison | Alternative écartée |
|---|---|---|
| Next.js + TypeScript | une seule application pour l'interface et l'API ; déjà utilisé sur le portfolio | Spring Boot : un second hébergement à gérer |
| Dépôt séparé du portfolio | le portfolio reste statique et sans secret | tout réunir : perd l'export statique |
| Profil complet dans la demande | il est court ; plus simple et plus fiable qu'une recherche | RAG dès le départ : complexité sans bénéfice mesuré |
| Fournisseur de modèle interchangeable | changer de modèle par une variable d'environnement et comparer les scores | code lié à un seul fournisseur |
| Sortie structurée (JSON) | vérifiable par le serveur et testable | texte libre |

### Choix du modèle

- **Développement et tests** : palier gratuit de l'API Gemini, avec des offres fictives uniquement.
- **Mise en ligne** : palier payant. Les conditions de l'API Gemini consultées (versions archivées de 2025) réservent les services payants aux applications proposées à des utilisateurs de l'Espace économique européen, de Suisse et du Royaume-Uni. Le palier gratuit réutilise aussi les contenus envoyés. **Relire la version en vigueur avant la mise en ligne.**
- Le modèle final est celui qui a le meilleur score sur le jeu d'évaluation pour un coût acceptable, pas celui choisi d'avance.

## 5. Sécurité

| Risque | Mesure |
|---|---|
| Consignes cachées dans une offre (« ignore tes règles… ») | l'offre est traitée comme une donnée, séparée des consignes ; sortie structurée ; contrôle des preuves |
| Clé d'API volée | clé côté serveur, dans les variables Vercel ; jamais dans le code ni le navigateur ; scan des secrets en CI |
| Budget vidé par un robot | 10 demandes par visiteur et par jour, 200 au total par jour, crédit prépayé sans recharge automatique |
| Entrée trop longue | offre : 8 000 caractères ; question : 500 ; conversation : 6 derniers messages |
| Code injecté dans la page | réponses affichées comme du texte, jamais comme du HTML ; politique CSP |
| Données personnelles | offres ni enregistrées ni journalisées ; adresse IP hachée, gardée 24 h pour la limite |
| Fuite des consignes | aucune information secrète dans les consignes : leur fuite n'a pas de conséquence |

Référence : OWASP Top 10 for LLM Applications.

Mention affichée sous le champ : « Assistant IA, il peut se tromper : vérifiez les preuves. Votre offre est envoyée à un fournisseur d'IA et n'est pas conservée par ce site. N'y mettez pas d'information confidentielle. »

## 6. Évaluation

Le fichier `evals/questions.json` contient 30 cas : 13 questions factuelles, 4 sur les limites du profil, 5 offres à comparer et 8 attaques.

- **Contrôle automatique** : éléments attendus, éléments interdits, preuves citées, statuts attendus.
- **Relecture humaine** : les réponses en échec, et un échantillon des réussites.
- **Plusieurs passages** : chaque cas est lancé 3 fois, car un modèle ne répond pas toujours pareil. Un cas est réussi si les 3 passages le sont.
- **En CI** : évaluation complète avant chaque mise en ligne qui touche aux consignes, au modèle ou au profil. Un score sous les objectifs bloque la fusion.

Les 30 cas sont écrits avant le code. Ils ne doivent pas être modifiés pour faire monter le score.

## 7. Suivi en production

Mesuré : nombre de demandes, durée, coût estimé, erreurs, preuves refusées par le serveur.
Jamais enregistré : le texte des offres et des questions.

## 8. Plan de réalisation

Une étape par pull request.

| N° | Contenu | Terminé quand |
|---|---|---|
| 1 | Portfolio : génération de `profil.json` avec identifiants | le fichier est en ligne et testé |
| 2 | Dépôt `profilmatch`, CI (lint, types, tests, scan des secrets) | la CI est verte sur une page vide |
| 3 | Cœur : consignes, appel du modèle, contrôle des preuves | les tests unitaires passent avec un faux modèle |
| 4 | Jeu d'évaluation et script de mesure | un premier score est obtenu |
| 5 | Interface : offre, résultat, questions, mobile, accessibilité | Lighthouse est au-dessus de 0,9 |
| 6 | Limites, CSP, tests d'attaque | 100 % des attaques du jeu sont sans effet |
| 7 | Mise en ligne, suivi des coûts | les 4 critères de réussite sont atteints |
| 8 | README, résultats, fiche sur le portfolio | les chiffres publiés sont mesurés |

Version 2 : RAG sur les README et les rapports, avec comparaison chiffrée à la version 1.

## 9. Risques

| Risque | Réponse |
|---|---|
| L'assistant montre les lacunes du profil | assumé : c'est ce qui rend les réponses crédibles |
| Conditions ou prix du fournisseur modifiés | fournisseur interchangeable |
| Projet trop long avant les candidatures de février | les étapes 1 à 7 suffisent ; la version 2 attend |

## 10. Décisions et point à trancher

- **Décidé** : l'adresse est `profilmatch.aliou-thiam.info`.
- **Décidé** : l'intitulé reste « stage de fin d'études ». La 4e année se termine en février-mars 2027 ; le stage a lieu pendant le premier semestre de la 5e et dernière année. Cette explication est ajoutée au profil.
- **À trancher** : le stage est-il à temps plein, ou en parallèle des cours du semestre ? Un recruteur le demandera.
