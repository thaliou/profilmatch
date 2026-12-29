import type { ExigenceVerifiee, Lien, Statut } from "./schemas"

// Mise en forme du résultat pour l'interface : fonctions pures, sans dépendance
// serveur, utilisables par les composants du navigateur.

export const ORDRE_STATUTS: Statut[] = ["prouve", "partiel", "absent"]

const NOMS: Record<Statut, { un: string; plusieurs: string; titre: string }> = {
  prouve: { un: "prouvée", plusieurs: "prouvées", titre: "Prouvé" },
  partiel: { un: "partielle", plusieurs: "partielles", titre: "Partiel" },
  absent: { un: "absente", plusieurs: "absentes", titre: "Absent" },
}

export function titreStatut(statut: Statut): string {
  return NOMS[statut].titre
}

/** « 5 prouvées, 1 partielle, 2 absentes » : sans note ni pourcentage. */
export function resumeStatuts(exigences: Pick<ExigenceVerifiee, "statut">[]): string {
  if (exigences.length === 0) return "Aucune exigence identifiée dans ce texte."
  return ORDRE_STATUTS.map((statut) => [statut, exigences.filter((e) => e.statut === statut).length] as const)
    .filter(([, n]) => n > 0)
    .map(([statut, n]) => `${n} ${n === 1 ? NOMS[statut].un : NOMS[statut].plusieurs}`)
    .join(", ")
}

/** Affiché quand le modèle juge que le texte n'est pas une offre (nature « autre »). */
export const MESSAGE_PAS_UNE_OFFRE =
  "Ce texte ne ressemble pas à une offre. Collez une annonce de stage ou d'emploi, ou une liste de compétences recherchées."

/**
 * Message quand aucune exigence ne reste : l'offre ne donnait que l'intitulé
 * du poste (exigences retirées par le serveur), ou aucune exigence du tout.
 */
export function messageSansExigence(intitulesRetires: number): string {
  return intitulesRetires > 0
    ? "Aucune exigence à comparer : le texte ne donne que l'intitulé du poste. Collez l'offre complète, avec les compétences demandées."
    : "Aucune exigence identifiée dans ce texte. Collez une offre qui décrit les compétences demandées."
}

/** Exigences groupées par statut, dans l'ordre prouvé, partiel, absent ; groupes vides omis. */
export function grouperParStatut<T extends Pick<ExigenceVerifiee, "statut">>(exigences: T[]): { statut: Statut; exigences: T[] }[] {
  return ORDRE_STATUTS.map((statut) => ({ statut, exigences: exigences.filter((e) => e.statut === statut) })).filter(
    (g) => g.exigences.length > 0,
  )
}

/** Liens sûrs : construits par le serveur à partir du profil ; on n'affiche que du https. */
export function liensAffichables(liens: Lien[]): Lien[] {
  return liens.filter((l) => {
    try {
      return new URL(l.url).protocol === "https:"
    } catch {
      return false
    }
  })
}

/** Compteur de caractères, ex. « 1 234 / 8 000 caractères ». */
export function compteur(longueur: number, maximum: number): string {
  const nombre = new Intl.NumberFormat("fr-FR")
  return `${nombre.format(longueur)} / ${nombre.format(maximum)} caractères`
}
