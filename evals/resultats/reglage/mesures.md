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

À compléter au fil des mesures.
