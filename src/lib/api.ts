import "server-only"
import { z } from "zod"
import { comparerOffre, EntreeError, repondreQuestion } from "./assistant"
import { choisirModele, ModeleError, type Fournisseur } from "./modele"
import { fournisseurDemo, NOM_DEMO } from "./modele/demo"
import { chargerProfil, ProfilError, type Profil } from "./profil"

// Routes POST /api/offre et POST /api/question. Le texte reçu n'est jamais
// journalisé (docs/CONCEPTION.md, section 5) : seuls des codes d'erreur le sont.

export type Tache = "offre" | "question"

/** Taille maximale du corps de la requête, avant même de lire le JSON. */
export const TAILLE_MAX_CORPS = 20_000

const CORPS = {
  offre: z.strictObject({ offre: z.string() }),
  question: z.strictObject({ question: z.string() }),
}

export type Dependances = {
  profil: () => Promise<Profil>
  fournisseur: (profil: Profil) => Fournisseur
}

/** MODELE=demo : faux modèle, réponses fictives. Sinon, le fournisseur configuré. */
export function modeDemonstration(env: Record<string, string | undefined> = process.env): boolean {
  return env.MODELE?.trim() === "demo"
}

const dependancesParDefaut: Dependances = {
  profil: () => chargerProfil(),
  fournisseur: (profil) => (modeDemonstration() ? fournisseurDemo(profil) : choisirModele()),
}

function reponse(status: number, corps: unknown): Response {
  return Response.json(corps, { status, headers: { "Cache-Control": "no-store" } })
}

const erreur = (status: number, message: string) => reponse(status, { erreur: message })

/** Traduit une erreur en message clair, sans détail technique. */
function messageErreur(tache: Tache, e: unknown): Response {
  if (e instanceof EntreeError) return erreur(400, e.message)
  if (e instanceof ModeleError) {
    console.error(`[api/${tache}] erreur du modèle : ${e.code}${e.status ? ` ${e.status}` : ""}`)
    if (e.code === "configuration") return erreur(503, "Le service n'est pas encore ouvert. Réessayez plus tard.")
    if (e.status === 429) return erreur(503, "Le service est très demandé en ce moment. Réessayez dans quelques minutes.")
    if (e.code === "delai") return erreur(504, "L'assistant n'a pas répondu à temps. Réessayez.")
    if (e.code === "reponse_invalide") return erreur(502, "La réponse de l'assistant n'a pas pu être vérifiée. Réessayez.")
    return erreur(502, "Le service d'IA est momentanément indisponible. Réessayez plus tard.")
  }
  if (e instanceof ProfilError) {
    console.error(`[api/${tache}] profil indisponible`)
    return erreur(503, "Le profil est momentanément indisponible. Réessayez plus tard.")
  }
  console.error(`[api/${tache}] erreur inattendue`)
  return erreur(500, "Une erreur inattendue est survenue. Réessayez.")
}

/** Traite une requête : validation, appel du cœur, réponse vérifiée. */
export async function traiterRequete(tache: Tache, requete: Request, deps: Dependances = dependancesParDefaut): Promise<Response> {
  let brut: string
  try {
    brut = await requete.text()
  } catch {
    return erreur(400, "Requête invalide.")
  }
  if (brut.length > TAILLE_MAX_CORPS) return erreur(413, "Le texte envoyé est trop long.")

  let json: unknown
  try {
    json = JSON.parse(brut)
  } catch {
    return erreur(400, "Requête invalide.")
  }
  const corps = CORPS[tache].safeParse(json)
  if (!corps.success) return erreur(400, "Requête invalide.")

  try {
    const profil = await deps.profil()
    const fournisseur = deps.fournisseur(profil)
    const demonstration = fournisseur.nom === NOM_DEMO
    if (tache === "offre") {
      const { offre } = corps.data as { offre: string }
      const r = await comparerOffre(offre, { fournisseur, profil })
      return reponse(200, { resultat: r.resultat, demonstration })
    }
    const { question } = corps.data as { question: string }
    const r = await repondreQuestion(question, { fournisseur, profil })
    return reponse(200, { resultat: r.resultat, demonstration })
  } catch (e) {
    return messageErreur(tache, e)
  }
}
