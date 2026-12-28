import "server-only"
import type { Usage } from "./modele"

// Suivi en production (docs/CONCEPTION.md, section 7) : une ligne JSON par
// demande, lue dans les journaux de Vercel. Mesuré : durée, jetons, coût estimé,
// code d'erreur, preuves refusées. Jamais : le texte reçu, l'adresse IP.

/** Tarif payant, en dollars par million de jetons (réflexion facturée comme la sortie). */
const TARIFS: Record<string, { entree: number; sortie: number }> = {
  // https://aistudio.google.com/docs/pricing, consulté le 27 décembre 2026.
  "gemini-3.5-flash-lite": { entree: 0.3, sortie: 2.5 },
}

export function coutEstime(modele: string, usage: Usage): number | undefined {
  const tarif = TARIFS[modele]
  if (!tarif) return undefined
  return (usage.entree * tarif.entree + (usage.sortie + usage.reflexion) * tarif.sortie) / 1e6
}

export type EvenementSuivi = {
  evenement: "demande"
  tache: "offre" | "question"
  /** « ok » ou un code d'erreur (jamais un message ni le texte reçu). */
  code: string
  statut: number
  duree_ms: number
  modele?: string
  duree_modele_ms?: number
  jetons_entree?: number
  jetons_sortie?: number
  jetons_reflexion?: number
  cout_estime_usd?: number
  preuves_refusees?: number
}

export type Journal = (evenement: EvenementSuivi) => void

/** Écrit l'événement sur une ligne, en JSON. */
export const journalParDefaut: Journal = (evenement) => {
  console.info(JSON.stringify(evenement))
}
