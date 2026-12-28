import "server-only"
import { z } from "zod"
import { comparerOffre, controlerEntree, EntreeError, repondreQuestion } from "./assistant"
import { choisirModele, ModeleError, type Fournisseur, type Usage } from "./modele"
import { fournisseurDemo, NOM_DEMO } from "./modele/demo"
import { chargerProfil, ProfilError, type Profil } from "./profil"
import {
  choisirStockage,
  clesDuJour,
  DUREE_COMPTEURS_S,
  limitesConfigurees,
  StockageIndisponible,
  type Limites,
  type StockageLimites,
} from "./protections/limites"
import {
  adresseVisiteur,
  estJson,
  identifiantVisiteur,
  lireCorpsLimite,
  origineAutorisee,
  secretDeHachage,
} from "./protections/requete"
import { coutEstime, journalParDefaut, type EvenementSuivi, type Journal } from "./suivi"

// Routes POST /api/offre et POST /api/question (docs/CONCEPTION.md, sections 5
// et 7). Ordre des contrôles : provenance, type, taille, JSON, texte ; puis
// réservation atomique du compteur ; puis seulement, appel du modèle. Ni le texte
// reçu ni l'adresse IP ne sont journalisés.

export type Tache = "offre" | "question"

export const URL_PORTFOLIO = "https://aliou-thiam.info"

const CORPS = {
  offre: z.strictObject({ offre: z.string() }),
  question: z.strictObject({ question: z.string() }),
}

/** Protections de la demande : stockage des compteurs, limites, secret de hachage. */
export type Protections = {
  /** undefined : aucun stockage utilisable, la demande est refusée. */
  stockage: StockageLimites | undefined
  limites: Limites
  /** undefined sur Vercel sans secret configuré : la demande est refusée. */
  secret: string | undefined
  /** Sur Vercel : l'adresse IP est lue dans un en-tête fixé par Vercel. */
  surVercel: boolean
}

export type Dependances = {
  profil: () => Promise<Profil>
  fournisseur: (profil: Profil) => Fournisseur
  protections: (fournisseur: Fournisseur) => Protections
  journal?: Journal
  maintenant?: () => Date
}

/** MODELE=demo : faux modèle, réponses fictives. Sinon, le fournisseur configuré. */
export function modeDemonstration(env: Record<string, string | undefined> = process.env): boolean {
  return env.MODELE?.trim() === "demo"
}

/**
 * Protections tirées de l'environnement. Avec une vraie IA sur Vercel, un
 * stockage partagé (Upstash) et un secret sont obligatoires : sans eux, aucune
 * demande n'est envoyée au modèle.
 */
export function protectionsDepuisEnv(fournisseur: Fournisseur, env: Record<string, string | undefined> = process.env): Protections {
  const surVercel = env.VERCEL === "1"
  const vraieIA = fournisseur.nom !== NOM_DEMO
  const exigeant = surVercel && vraieIA
  return {
    stockage: choisirStockage(env, { memoireInterdite: exigeant }),
    limites: limitesConfigurees(env),
    secret: secretDeHachage(env) ?? (exigeant ? undefined : "secret-local"),
    surVercel,
  }
}

const dependancesParDefaut: Dependances = {
  profil: () => chargerProfil(),
  fournisseur: (profil) => (modeDemonstration() ? fournisseurDemo(profil) : choisirModele()),
  protections: (fournisseur) => protectionsDepuisEnv(fournisseur),
}

type Corps = { erreur: string; lien?: string } | { resultat: unknown; demonstration: boolean }

function reponse(status: number, corps: Corps): Response {
  return Response.json(corps, { status, headers: { "Cache-Control": "no-store" } })
}

/** Erreur prévue : message pour le visiteur, code pour le suivi. */
class Refus extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly messageVisiteur: string,
    readonly lien?: string,
  ) {
    super(code)
  }
}

const INDISPONIBLE = "Le service est momentanément indisponible. Réessayez plus tard."

/** Traduit une erreur en refus clair, sans détail technique. */
function versRefus(e: unknown): Refus {
  if (e instanceof Refus) return e
  if (e instanceof EntreeError) return new Refus(400, "entree", e.message)
  if (e instanceof ModeleError) {
    if (e.code === "configuration") return new Refus(503, "modele_configuration", "Le service n'est pas encore ouvert. Réessayez plus tard.")
    if (e.status === 429) return new Refus(503, "modele_quota", "Le service est très demandé en ce moment. Réessayez dans quelques minutes.")
    if (e.code === "delai") return new Refus(504, "modele_delai", "L'assistant n'a pas répondu à temps. Réessayez.")
    if (e.code === "reponse_invalide") return new Refus(502, "modele_reponse_invalide", "La réponse de l'assistant n'a pas pu être vérifiée. Réessayez.")
    return new Refus(502, `modele_${e.code}`, "Le service d'IA est momentanément indisponible. Réessayez plus tard.")
  }
  if (e instanceof ProfilError) return new Refus(503, "profil_indisponible", "Le profil est momentanément indisponible. Réessayez plus tard.")
  if (e instanceof StockageIndisponible) return new Refus(503, "stockage_indisponible", INDISPONIBLE)
  return new Refus(500, "inattendue", "Une erreur inattendue est survenue. Réessayez.")
}

/** Réserve une demande pour ce visiteur, ou lève un Refus (limite, protections absentes). */
async function reserver(requete: Request, protections: Protections, maintenant: Date): Promise<void> {
  if (!protections.stockage || !protections.secret) {
    throw new Refus(503, "protections_absentes", "Le service n'est pas encore ouvert. Réessayez plus tard.")
  }
  const visiteur = identifiantVisiteur(adresseVisiteur(requete, protections.surVercel), protections.secret)
  const reservation = await protections.stockage.reserver(clesDuJour(visiteur, maintenant), protections.limites, DUREE_COMPTEURS_S)
  if (reservation.autorise) return
  if (reservation.motif === "visiteur") {
    throw new Refus(
      429,
      "limite_visiteur",
      `Vous avez atteint la limite de ${protections.limites.visiteur} demandes par jour. Revenez demain, ou consultez directement le portfolio d'Aliou THIAM.`,
      URL_PORTFOLIO,
    )
  }
  throw new Refus(
    429,
    "limite_totale",
    "Le service a atteint sa limite de demandes pour aujourd'hui. Revenez demain, ou consultez directement le portfolio d'Aliou THIAM.",
    URL_PORTFOLIO,
  )
}

/** Traite une requête : contrôles, réservation, appel du cœur, réponse vérifiée. */
export async function traiterRequete(tache: Tache, requete: Request, deps: Dependances = dependancesParDefaut): Promise<Response> {
  const debut = performance.now()
  const journal = deps.journal ?? journalParDefaut
  const suivi: Partial<EvenementSuivi> = {}

  const terminer = (status: number, code: string, corps: Corps) => {
    journal({ evenement: "demande", tache, code, statut: status, duree_ms: Math.round(performance.now() - debut), ...suivi })
    return reponse(status, corps)
  }

  try {
    if (!origineAutorisee(requete)) throw new Refus(403, "origine", "Cette adresse n'accepte que les demandes venant du site ProfilMatch.")
    if (!estJson(requete)) throw new Refus(415, "type", "Requête invalide : JSON attendu.")
    const brut = await lireCorpsLimite(requete)
    if (brut === undefined) throw new Refus(413, "trop_gros", "Le texte envoyé est trop long.")

    let json: unknown
    try {
      json = JSON.parse(brut)
    } catch {
      throw new Refus(400, "json", "Requête invalide.")
    }
    const corps = CORPS[tache].safeParse(json)
    if (!corps.success) throw new Refus(400, "schema", "Requête invalide.")
    const texte = tache === "offre" ? (corps.data as { offre: string }).offre : (corps.data as { question: string }).question
    controlerEntree(tache, texte)

    const profil = await deps.profil()
    const fournisseur = deps.fournisseur(profil)
    suivi.modele = fournisseur.nom
    await reserver(requete, deps.protections(fournisseur), deps.maintenant?.() ?? new Date())

    const r =
      tache === "offre"
        ? await comparerOffre(texte, { fournisseur, profil })
        : await repondreQuestion(texte, { fournisseur, profil })
    const usage: Usage = r.usage
    Object.assign(suivi, {
      duree_modele_ms: r.dureeMs,
      jetons_entree: usage.entree,
      jetons_sortie: usage.sortie,
      jetons_reflexion: usage.reflexion,
      cout_estime_usd: coutEstime(r.modele, usage),
      preuves_refusees: r.resultat.controle.preuvesInconnues,
    })
    return terminer(200, "ok", { resultat: r.resultat, demonstration: fournisseur.nom === NOM_DEMO })
  } catch (e) {
    const refus = versRefus(e)
    return terminer(refus.status, refus.code, { erreur: refus.messageVisiteur, ...(refus.lien ? { lien: refus.lien } : {}) })
  }
}
