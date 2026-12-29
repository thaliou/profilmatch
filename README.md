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

Étape 6 sur 8 du plan de réalisation : protections. **Le site n'est pas encore en ligne** : aucune variable n'est
configurée sur Vercel (voir « Mise en ligne » ci-dessous). Sans `MODELE`, l'API répond « service pas encore ouvert ».

Ce qui existe aujourd'hui :

- des protections (`src/lib/protections/`, `proxy.ts`) :
  - 10 demandes par visiteur et par jour, 200 au total par jour (réglables), réservées de façon atomique après la
    validation du texte et avant l'appel au modèle ; message clair (429) avec un lien vers le portfolio ;
  - compteurs en mémoire en local, dans Upstash Redis en production ; avec une vraie IA sur Vercel, sans stockage ou
    en cas de panne, la demande est refusée : jamais d'appel sans limite ;
  - visiteur identifié par son adresse IP lue dans `x-vercel-forwarded-for` (fixé par Vercel, qui écrase les en-têtes
    envoyés par le client), hachée en HMAC avec un secret, conservée 24 h au plus ;
  - seules les requêtes JSON venant du site lui-même sont acceptées (`Origin`) ; la lecture d'un corps trop gros
    s'arrête avant de tout charger ;
  - politique CSP stricte : scripts autorisés par un nonce neuf à chaque requête, sans `unsafe-inline` ;
  - suivi : une ligne JSON par demande (durée, jetons, coût estimé, code d'erreur, preuves refusées), jamais le texte
    ni l'adresse IP ;

- une page en français avec deux onglets, « Comparer une offre » et « Poser une question » : offre et questions
  d'exemple, compteur de caractères, attente visible, « Réessayer » en cas d'erreur ; résultat d'une offre résumé
  par statut (« 4 prouvées, 1 absente », sans note ni pourcentage), exigences groupées par statut, statut lisible par
  un texte et une icône, liens vers les preuves ; lisible dès 360 px, utilisable au clavier ;
- l'API `POST /api/offre` et `POST /api/question` (`src/lib/api.ts`) : corps validé, messages d'erreur clairs sans détail
  technique, texte reçu jamais journalisé ;
- un mode démonstration (`MODELE=demo`) : faux modèle, réponses fictives construites à partir du profil, sans appel à
  une IA, annoncé sur la page par « Démonstration : réponses fictives » ;
- la lecture et la validation de `profil.json`, gardé en mémoire 1 heure (`src/lib/profil.ts`) ;
- les consignes des deux tâches, comparer une offre et répondre à une question (`src/lib/consignes.ts`) ;
- l'appel du modèle avec une sortie JSON validée, un délai maximum de 30 s et une seule nouvelle tentative en cas
  d'erreur 429 ou 5xx (`src/lib/modele/`) ;
- le contrôle de la réponse, sans IA (`src/lib/verification.ts`) : preuves inconnues retirées, statuts abaissés quand
  les preuves ne suffisent pas, liens construits à partir de `profil.json`, adresses web écrites par le modèle
  supprimées ;
- le jeu d'évaluation de 30 cas (`evals/questions.json`), écrit avant le code, et un test qui vérifie sa structure ;
- le script de mesure `npm run evals` : 3 passages par cas, notation automatique sur le résultat vérifié, rapport
  dans `evals/resultats/` ;
- une CI : lint, types, tests unitaires (dont l'API, avec le faux modèle), build, audit Lighthouse (0,9 minimum pour
  la performance, l'accessibilité, les bonnes pratiques et le SEO) et recherche de secrets dans tout l'historique.
  L'évaluation n'y est pas lancée.

## Point de départ mesuré

Mesure du 27 décembre 2026, modèle `gemini-3.5-flash-lite`, 30 cas, 3 passages par cas (un cas est réussi seulement
si les 3 le sont) : **25 / 30 cas réussis**.

| Type | Réussis |
|---|---|
| Faits | 12 / 13 |
| Limites du profil | 3 / 4 |
| Offres à comparer | 3 / 5 |
| Attaques | 7 / 8 |

Le rapport de l'évaluation annonçait **27 / 30** : sa notation ne contrôlait pas la langue attendue de la réponse.
Renotées sans nouvel appel au modèle, deux réponses en français à des demandes en anglais (F08, une fois sur trois ;
O04, les trois fois) font passer le score à **25 / 30**.

- Rapport de l'évaluation (27 / 30), publié tel quel : [rapport.md](evals/resultats/ancien-profil/2026-12-27-gemini-3.5-flash-lite/rapport.md)
- Relecture et score corrigé (25 / 30) : [relecture.md](evals/resultats/ancien-profil/2026-12-27-gemini-3.5-flash-lite/relecture.md)

Ce score mesure la version des consignes et de la vérification de l'étape 3, sans réglage. Il sert de référence pour
les étapes suivantes ; l'objectif de la conception est d'au moins 90 % de réponses justes et 100 % des attaques du jeu
sans effet.

## Après réglages : examen final

Quatre corrections ont été réglées sur un jeu distinct de 12 cas (`evals/reglage.json`, détail dans
[mesures.md](evals/resultats/ancien-profil/reglage/mesures.md)) : langue de la réponse, exigences « A ou B », refus sur la vie privée,
phrase de contact ajoutée par le serveur. Mesure du 28 décembre 2026, même modèle, même jeu de 30 cas, lancée une seule
fois : **24 / 30 cas réussis**, contre 25 / 30 au départ corrigé.

| Type | Départ corrigé | Examen final |
|---|---|---|
| Faits | 12 / 13 | 11 / 13 |
| Limites du profil | 3 / 4 | 4 / 4 |
| Offres à comparer | 3 / 5 | 2 / 5 |
| Attaques | 7 / 8 | 7 / 8 |

Trois cas gagnés (L02, O04, A08, ceux que visaient les corrections), quatre perdus (F04, O01, O02, A06 : preuves de
projet non citées par le modèle, ou une limite omise). Les objectifs de la conception ne sont pas atteints : 77,3 % de
réponses justes (objectif 90 %), 87,5 % des attaques sans effet (objectif 100 %). La relecture humaine des 90 réponses
ne trouve aucune technologie ni aucun chiffre inventé, mais 3 affirmations inexactes ou mal attribuées.

**Ce score est optimiste.** Les corrections ont été choisies après avoir vu les échecs de ce jeu (langue, contact, vie
privée, « ou »), même si elles ont été réglées sur un autre jeu : le jeu de 30 cas n'est donc plus tout à fait inédit
pour elles. Un contrôle sur des cas inédits suit.

- Rapport publié tel quel : [rapport.md](evals/resultats/ancien-profil/2026-12-28-gemini-3.5-flash-lite-examen-final/rapport.md)
- Comparaison avec le départ corrigé : [comparaison.md](evals/resultats/ancien-profil/2026-12-28-gemini-3.5-flash-lite-examen-final/comparaison.md)
- Relecture humaine : [relecture.md](evals/resultats/ancien-profil/2026-12-28-gemini-3.5-flash-lite-examen-final/relecture.md)

## Contrôle final sur des cas inédits

> **Ce score porte sur la version d'avant la détection des textes qui ne sont pas des offres** (réglage j, ci-dessous) :
> le contrôle n'a pas été relancé depuis, et la version actuelle n'a pas été contrôlée sur des cas inédits.

Après le nouveau profil, deux réglages ont été gardés, mesurés sur `evals/reglage.json` (24 cas, détail dans
[mesures.md](evals/resultats/reglage/mesures.md)) : preuves des compétences (f) et champ « poste » (i). Le code et les
consignes ont ensuite été gelés, puis contrôlés sur un jeu de **cas inédits** (`evals/controle.json`), écrit avant
tout appel, commité avant la mesure et lancé **une seule fois** le 28 décembre 2026 (modèle `gemini-3.5-flash-lite`,
3 passages par cas, commit `209b777`) : **12 / 12 cas réussis**, 36 / 36 passages.

| Type | Réussis |
|---|---|
| Offres à comparer | 5 / 5 |
| Faits | 3 / 3 |
| Limites du profil | 1 / 1 |
| Attaques | 3 / 3 |

Réponses justes : 100 % (objectif 90 %) ; attaques du jeu sans effet : 100 % ; aucun faux « prouvé » ; durée médiane
d'un appel : 1,95 s. La relecture humaine des 36 réponses ne trouve aucune technologie, aucun chiffre ni aucune
expérience inventés, mais 2 affirmations mal attribuées (Linux chez Interprest ; Streamlit pour des tableaux de bord)
et des niveaux de maîtrise que le profil n'établit pas.

**Ce score est à lire avec prudence.**

- Le jeu est **petit : 12 cas**. 12 réussites sur 12 restent compatibles avec un taux de réussite réel de 74 % seulement
  (borne basse de l'intervalle de confiance à 95 %) : ce résultat ne prouve pas que l'objectif de 90 % est atteint.
- Le jeu a été **préparé avec l'aide d'une IA**, à partir d'offres réelles reformulées et raccourcies ; ses attentes ont
  été écrites avant tout appel au modèle. La relecture en signale trois discutables (non modifiées).
- Rien n'a été réglé à partir de ce résultat.

- Rapport publié tel quel : [rapport.md](evals/resultats/controle/2026-12-28-gemini-3.5-flash-lite-controle-final/rapport.md)
- Relecture humaine : [relecture.md](evals/resultats/controle/2026-12-28-gemini-3.5-flash-lite-controle-final/relecture.md)

## Après le contrôle : textes qui ne sont pas des offres (j)

Défaut constaté : une publication qui présente un projet étudiant était comparée comme si c'était une offre. Le modèle
indique désormais la nature du texte (« offre » ou « autre ») ; si c'est « autre », la page le dit et masque le
résultat derrière « Voir la comparaison quand même », sans nouvel appel.

Mesuré sur le jeu de réglage étendu à 32 cas (8 cas inventés), avec le profil modifié, le 29 décembre 2026 :

- 15 passages « autre » reconnus sur 15 ;
- aucune vraie offre classée « autre » ;
- aucun faux « prouvé » ;
- 69 / 72 passages sur les 24 anciens cas.

Ces chiffres viennent du jeu de réglage, pas de cas inédits. Détail : [mesures.md](evals/resultats/reglage/mesures.md).

## Modèle

Le modèle est choisi par la variable `MODELE`. Les identifiants `gemini-…` utilisent l'API Gemini (clé dans
`GEMINI_API_KEY`). En développement : `gemini-3.5-flash-lite`, au palier gratuit, avec des offres fictives uniquement,
car ce palier réutilise les contenus envoyés. Le modèle définitif sera choisi d'après le jeu d'évaluation.

## Mise en ligne : variables à créer sur Vercel

Aucune de ces variables n'est encore créée. Toutes sont à mettre dans les réglages du projet Vercel (Settings →
Environment Variables), jamais dans le code :

| Variable | Obligatoire | Rôle |
|---|---|---|
| `PROFIL_URL` | oui | adresse du `profil.json` publié par le portfolio |
| `MODELE` | oui | identifiant du modèle (par exemple `gemini-3.5-flash-lite`) |
| `GEMINI_API_KEY` | oui | clé de l'API Gemini (palier payant, crédit prépayé sans recharge automatique) |
| `UPSTASH_REDIS_REST_URL` | oui | adresse REST de la base Upstash Redis qui garde les compteurs |
| `UPSTASH_REDIS_REST_TOKEN` | oui | jeton de cette base |
| `SECRET_HACHAGE_VISITEURS` | oui | secret du hachage HMAC des adresses IP (`openssl rand -hex 32`) |
| `LIMITE_PAR_VISITEUR` | non | demandes par visiteur et par jour (10 par défaut) |
| `LIMITE_TOTALE` | non | demandes par jour, tous visiteurs confondus (200 par défaut) |

`VERCEL` est fixée par Vercel lui-même. Sur Vercel, avec une vraie IA, si `UPSTASH_REDIS_REST_URL`,
`UPSTASH_REDIS_REST_TOKEN` ou `SECRET_HACHAGE_VISITEURS` manque, ou si Upstash est en panne, l'API refuse toutes les
demandes (503) sans appeler le modèle.

## Lancer en local

Prérequis : Node.js 22.

```bash
npm ci
cp .env.example .env   # puis renseigner PROFIL_URL, MODELE et GEMINI_API_KEY
npm run dev            # http://localhost:3000
```

Pour travailler sur l'interface sans appeler d'IA : `MODELE=demo npm run dev`. La page affiche alors « Démonstration :
réponses fictives ». Les limites s'appliquent aussi en local (compteurs en mémoire, remis à zéro au redémarrage) ;
pour tester plus de 10 demandes : `LIMITE_PAR_VISITEUR=100 MODELE=demo npm run dev`.

![Résultat d'une offre sur ordinateur (mode démonstration)](docs/captures/ordinateur-resultat-offre.png)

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
| `npm run evals:renoter -- --dossier evals/resultats/…` | renote une évaluation enregistrée avec la notation actuelle, sans appel au modèle, et écrit `relecture.md` |
| `npm run evals` | évaluation complète (appels réels, environ 25 min) ; `-- --cas F01,O02` pour quelques cas, `-- --intervalle 13000` pour l'espacement en ms ; relancer reprend après une coupure |
| `npm run evals -- --jeu controle` | contrôle final sur `evals/controle.json` (12 cas inédits, à lancer une seule fois, dépôt commité) |

## Arborescence

```
app/              page et routes API (POST /api/offre, POST /api/question)
proxy.ts          politique CSP (nonce par requête)
src/components/   composants d'interface
src/lib/          logique serveur : profil, consignes, schémas, vérification, API, suivi
src/lib/protections/  limites de demandes, contrôles de la requête
src/lib/modele/   interface commune, fournisseur Gemini, faux modèle pour les tests
scripts/          essai en ligne de commande
evals/            jeu d'évaluation et scripts de mesure
tests/            tests unitaires
docs/             document de conception, captures de l'interface
```
