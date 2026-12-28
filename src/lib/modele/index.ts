import "server-only"
import { z } from "zod"
import { FournisseurGemini } from "./gemini"
import { ModeleError, type Fournisseur, type Usage } from "./types"

export { ModeleError, type Fournisseur, type Usage } from "./types"

/** Délai maximum d'un appel, nouvelle tentative comprise. */
export const DELAI_MAX_MS = 30_000

/** Taille maximale d'une réponse du modèle, en caractères : au-delà, elle est rejetée sans être lue. */
export const TAILLE_MAX_REPONSE = 100_000

export type ResultatModele<T> = {
  donnees: T
  usage: Usage
  dureeMs: number
  modele: string
}

/** Rejette dès que le signal est annulé, même si le fournisseur l'ignore. */
function rejeterSurAnnulation(signal: AbortSignal): Promise<never> {
  return new Promise((_, rejeter) => {
    signal.addEventListener("abort", () => rejeter(signal.reason), { once: true })
  })
}

/** Convertit un schéma zod en schéma JSON pour la sortie structurée. */
export function schemaJson(schema: z.ZodType): Record<string, unknown> {
  const json: Record<string, unknown> = { ...z.toJSONSchema(schema, { target: "draft-2020-12" }) }
  delete json.$schema
  return json
}

/**
 * Appelle le modèle et renvoie un JSON validé par le schéma. Lève une
 * ModeleError si le délai est dépassé, si la réponse n'est pas du JSON ou si
 * elle ne respecte pas le schéma.
 */
export async function genererJson<T>(
  fournisseur: Fournisseur,
  demande: { consignes: string; entree: string; schema: z.ZodType<T> },
  options: { delaiMs?: number } = {},
): Promise<ResultatModele<T>> {
  const delaiMs = options.delaiMs ?? DELAI_MAX_MS
  const controleur = new AbortController()
  const minuteur = setTimeout(
    () => controleur.abort(new ModeleError("delai", `Le modèle n'a pas répondu en ${delaiMs / 1000} s.`)),
    delaiMs,
  )
  const debut = performance.now()

  let texte: string
  let usage: Usage
  try {
    ;({ texte, usage } = await Promise.race([
      fournisseur.generer({
        consignes: demande.consignes,
        entree: demande.entree,
        schema: schemaJson(demande.schema),
        signal: controleur.signal,
      }),
      rejeterSurAnnulation(controleur.signal),
    ]))
  } finally {
    clearTimeout(minuteur)
  }
  const dureeMs = Math.round(performance.now() - debut)

  if (texte.length > TAILLE_MAX_REPONSE) {
    throw new ModeleError("reponse_invalide", "La réponse du modèle est démesurée.")
  }
  let brut: unknown
  try {
    brut = JSON.parse(texte)
  } catch {
    throw new ModeleError("reponse_invalide", "La réponse du modèle n'est pas un JSON valide.")
  }
  const resultat = demande.schema.safeParse(brut)
  if (!resultat.success) {
    const details = resultat.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join(".") || "(racine)"} : ${issue.message}`)
      .join(" ; ")
    throw new ModeleError("reponse_invalide", `La réponse du modèle ne respecte pas le schéma. ${details}`)
  }
  return { donnees: resultat.data, usage, dureeMs, modele: fournisseur.nom }
}

/** Choisit le fournisseur d'après la variable MODELE. */
export function choisirModele(env: Record<string, string | undefined> = process.env): Fournisseur {
  const modele = env.MODELE?.trim()
  if (!modele) {
    throw new ModeleError("configuration", "La variable MODELE n'est pas définie (voir .env.example).")
  }
  if (modele.startsWith("gemini-")) {
    return new FournisseurGemini({ modele, cle: env.GEMINI_API_KEY })
  }
  throw new ModeleError("configuration", `MODELE inconnu : ${modele}. Valeur attendue : un identifiant gemini-…`)
}
