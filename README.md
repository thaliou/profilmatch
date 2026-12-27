# ProfilMatch

[![CI](https://github.com/thaliou/profilmatch/actions/workflows/ci.yml/badge.svg)](https://github.com/thaliou/profilmatch/actions/workflows/ci.yml)

Assistant IA qui compare le profil d'Aliou THIAM à une offre, preuves à l'appui.

## Le problème

Un recruteur ou un responsable technique a peu de temps. Pour savoir si un candidat correspond à une offre, il doit lire
tout le portfolio et faire lui-même le lien entre chaque exigence et chaque projet.

## La solution visée

Coller une offre et obtenir, exigence par exigence, ce qui est prouvé, partiel ou absent, avec un lien vers la preuve.
Le modèle cite des identifiants d'éléments du profil, et le serveur vérifie, sans IA, que chaque preuve citée existe.
Le profil vient d'une seule source : le `profil.json` publié par le [portfolio](https://aliou-thiam.info).

Tout est décrit dans le document de conception : [docs/CONCEPTION.md](docs/CONCEPTION.md).

## État d'avancement

Étape 3 sur 8 du plan de réalisation : le cœur (consignes, appel du modèle, contrôle des preuves). **Il n'y a encore
ni interface ni route API** : sans limite de requêtes, elles seraient ouvertes à tous. Le cœur s'essaie en ligne de
commande. Aucun score n'est encore mesuré : le jeu d'évaluation sera lancé à l'étape 4.

Ce qui existe aujourd'hui :

- une page d'accueil « En construction » ;
- la lecture et la validation de `profil.json`, gardé en mémoire 1 heure (`src/lib/profil.ts`) ;
- les consignes des deux tâches, comparer une offre et répondre à une question (`src/lib/consignes.ts`) ;
- l'appel du modèle avec une sortie JSON validée, un délai maximum de 30 s et une seule nouvelle tentative en cas
  d'erreur 429 ou 5xx (`src/lib/modele/`) ;
- le contrôle de la réponse, sans IA (`src/lib/verification.ts`) : preuves inconnues retirées, statuts abaissés quand
  les preuves ne suffisent pas, liens construits à partir de `profil.json`, adresses web écrites par le modèle
  supprimées ;
- le jeu d'évaluation de 30 cas (`evals/questions.json`), écrit avant le code, et un test qui vérifie sa structure ;
- une CI : lint, types, tests unitaires, build et recherche de secrets dans tout l'historique.

## Modèle

Le modèle est choisi par la variable `MODELE`. Les identifiants `gemini-…` utilisent l'API Gemini (clé dans
`GEMINI_API_KEY`). En développement : `gemini-3.5-flash-lite`, au palier gratuit, avec des offres fictives uniquement,
car ce palier réutilise les contenus envoyés. Le modèle définitif sera choisi d'après le jeu d'évaluation.

## Lancer en local

Prérequis : Node.js 22.

```bash
npm ci
cp .env.example .env   # puis renseigner PROFIL_URL, MODELE et GEMINI_API_KEY
npm run dev            # http://localhost:3000
```

Essayer le cœur (appel réel au modèle) :

```bash
npm run essai -- --offre mon-offre.txt
npm run essai -- --question "Quelle est sa formation ?"
npm run essai -- --question "…" --brut   # affiche aussi la réponse du modèle avant vérification
```

Le script affiche le résultat vérifié, la durée et les tokens utilisés. Il lit `.env` sans jamais l'afficher.

Autres commandes :

| Commande | Rôle |
|---|---|
| `npm run lint` | ESLint |
| `npm run typecheck` | vérification des types TypeScript |
| `npm test` | tests unitaires (Vitest, faux modèle, sans réseau) |
| `npm run build` | build de production |
| `npm run evals:profil` | vérifie que chaque preuve attendue par `evals/questions.json` existe dans le profil en ligne |

## Arborescence

```
app/              pages Next.js (App Router)
src/components/   composants d'interface
src/lib/          logique serveur : profil, consignes, schémas, vérification
src/lib/modele/   interface commune, fournisseur Gemini, faux modèle pour les tests
scripts/          essai en ligne de commande
evals/            jeu d'évaluation et scripts de mesure
tests/            tests unitaires
docs/             document de conception
```
