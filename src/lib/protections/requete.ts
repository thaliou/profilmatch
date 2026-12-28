import "server-only"
import { createHmac, randomBytes } from "node:crypto"

// Contrôles de la requête avant tout traitement : provenance, type, taille,
// identité du visiteur.

/** Taille maximale du corps, en octets (une offre de 8 000 caractères accentués tient largement). */
export const TAILLE_MAX_OCTETS = 40_000

/**
 * La requête vient-elle du site lui-même ? Le navigateur fixe l'en-tête Origin
 * et la page ne peut pas le modifier : une autre page ne peut donc pas appeler
 * l'API depuis le navigateur d'un visiteur. (Un robot peut le falsifier : les
 * limites de demandes s'en chargent.)
 */
export function origineAutorisee(requete: Request): boolean {
  const origine = requete.headers.get("origin")
  if (!origine) return false
  const hote = requete.headers.get("x-forwarded-host") ?? requete.headers.get("host") ?? new URL(requete.url).host
  try {
    return new URL(origine).host === hote
  } catch {
    return false
  }
}

export function estJson(requete: Request): boolean {
  return (requete.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase() === "application/json"
}

/**
 * Lit le corps en s'arrêtant dès qu'il dépasse la taille maximale, sans le
 * charger en entier. undefined si trop gros.
 */
export async function lireCorpsLimite(requete: Request, maxOctets = TAILLE_MAX_OCTETS): Promise<string | undefined> {
  const annoncee = Number(requete.headers.get("content-length"))
  if (Number.isFinite(annoncee) && annoncee > maxOctets) return undefined
  if (!requete.body) return ""
  const lecteur = requete.body.getReader()
  const morceaux: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await lecteur.read()
    if (done) break
    total += value.byteLength
    if (total > maxOctets) {
      await lecteur.cancel().catch(() => {})
      return undefined
    }
    morceaux.push(value)
  }
  const tout = new Uint8Array(total)
  let position = 0
  for (const m of morceaux) {
    tout.set(m, position)
    position += m.byteLength
  }
  return new TextDecoder().decode(tout)
}

/**
 * Adresse IP du visiteur. Sur Vercel seulement, dans x-vercel-forwarded-for :
 * Vercel écrase les en-têtes x-forwarded-for envoyés par le client « pour
 * empêcher l'usurpation d'IP », et x-vercel-forwarded-for n'est pas modifié par
 * un éventuel proxy placé devant Vercel (vercel.com/docs/headers/request-headers).
 * Hors de Vercel, aucun en-tête n'est fiable : tous les visiteurs partagent un
 * même compteur.
 */
export function adresseVisiteur(requete: Request, surVercel: boolean): string {
  if (!surVercel) return "hors-vercel"
  const ip = requete.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
  return ip || "inconnue"
}

/** Secret de hachage de secours, propre au processus (développement seulement). */
const SECRET_LOCAL = randomBytes(32).toString("hex")

export function secretDeHachage(env: Record<string, string | undefined>): string | undefined {
  return env.SECRET_HACHAGE_VISITEURS?.trim() || undefined
}

/**
 * Identifiant du visiteur : HMAC-SHA-256 de son adresse IP avec un secret. L'IP
 * elle-même n'est ni stockée ni journalisée ; l'identifiant vit avec les
 * compteurs, 24 h au plus.
 */
export function identifiantVisiteur(ip: string, secret: string = SECRET_LOCAL): string {
  return createHmac("sha256", secret).update(ip).digest("base64url").slice(0, 32)
}
