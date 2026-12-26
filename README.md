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

Étape 2 sur 8 du plan de réalisation : socle et intégration continue. **L'assistant n'existe pas encore** ; aucun
modèle d'IA n'est appelé.

Ce qui existe aujourd'hui :

- une page d'accueil « En construction » ;
- la lecture et la validation de `profil.json` (`src/lib/profil.ts`) ;
- le jeu d'évaluation de 30 cas (`evals/questions.json`), écrit avant le code, et un test qui vérifie sa structure ;
- un script qui vérifie que les preuves attendues par ce jeu existent dans le vrai `profil.json` ;
- une CI : lint, types, tests unitaires, build et recherche de secrets dans tout l'historique.

## Lancer en local

Prérequis : Node.js 22.

```bash
npm ci
cp .env.example .env   # puis renseigner PROFIL_URL (adresse de profil.json)
npm run dev            # http://localhost:3000
```

Autres commandes :

| Commande | Rôle |
|---|---|
| `npm run lint` | ESLint |
| `npm run typecheck` | vérification des types TypeScript |
| `npm test` | tests unitaires (Vitest, sans réseau) |
| `npm run build` | build de production |
| `npm run evals:profil` | vérifie que chaque preuve attendue par `evals/questions.json` existe dans le profil en ligne |

## Arborescence

```
app/              pages Next.js (App Router)
src/components/   composants d'interface
src/lib/          logique serveur (lecture du profil, schémas)
evals/            jeu d'évaluation et scripts de mesure
tests/            tests unitaires
docs/             document de conception
```
