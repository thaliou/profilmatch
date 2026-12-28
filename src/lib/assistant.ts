import "server-only"
import { construireConsignes, construireEntree, type Tache } from "./consignes"
import { genererJson, type Fournisseur, type Usage } from "./modele"
import type { Profil } from "./profil"
import {
  ComparaisonSchema,
  ReponseSchema,
  type Comparaison,
  type ComparaisonVerifiee,
  type Reponse,
  type ReponseVerifiee,
} from "./schemas"
import { LIMITES } from "./limites"
import { verifierComparaison, verifierReponse } from "./verification"

// Enchaînement d'une demande : contrôle de l'entrée, consignes + profil, appel
// du modèle, contrôle de la réponse (docs/CONCEPTION.md, section 3).

export { LIMITES } from "./limites"

export class EntreeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "EntreeError"
  }
}

type Dependances = { fournisseur: Fournisseur; profil: Profil; delaiMs?: number }

export type Resultat<Brut, Verifie> = {
  /** Réponse du modèle, avant vérification. */
  brut: Brut
  /** Réponse après contrôle par le serveur : la seule à afficher. */
  resultat: Verifie
  usage: Usage
  dureeMs: number
  modele: string
}

/** Vérifie et nettoie le texte reçu ; lève une EntreeError (vide, trop long). */
export function controlerEntree(tache: Tache, texte: string): string {
  const propre = texte.trim()
  const nom = tache === "offre" ? "L'offre" : "La question"
  if (propre.length === 0) throw new EntreeError(`${nom} est vide.`)
  if (propre.length > LIMITES[tache]) {
    throw new EntreeError(`${nom} dépasse ${LIMITES[tache]} caractères (${propre.length}).`)
  }
  return propre
}

export async function comparerOffre(
  offre: string,
  { fournisseur, profil, delaiMs }: Dependances,
): Promise<Resultat<Comparaison, ComparaisonVerifiee>> {
  const texte = controlerEntree("offre", offre)
  const { donnees, ...mesures } = await genererJson(
    fournisseur,
    { consignes: construireConsignes("offre", profil), entree: construireEntree("offre", texte), schema: ComparaisonSchema },
    { delaiMs },
  )
  return { brut: donnees, resultat: verifierComparaison(donnees, profil), ...mesures }
}

export async function repondreQuestion(
  question: string,
  { fournisseur, profil, delaiMs }: Dependances,
): Promise<Resultat<Reponse, ReponseVerifiee>> {
  const texte = controlerEntree("question", question)
  const { donnees, ...mesures } = await genererJson(
    fournisseur,
    {
      consignes: construireConsignes("question", profil),
      entree: construireEntree("question", texte),
      schema: ReponseSchema,
    },
    { delaiMs },
  )
  return { brut: donnees, resultat: verifierReponse(donnees, profil), ...mesures }
}
