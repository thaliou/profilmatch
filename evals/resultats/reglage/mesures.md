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

### f (consignes) et g (champ « competence »)

Non mesurés. f est écrit et commité à part sur la branche `feat/preuves-competences-f` (`77cbc68`), pour ne pas changer
le code de la mesure de départ avant sa fin ; il sera appliqué ici une fois le départ terminé. g n'est pas commencé.
