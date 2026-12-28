import "server-only"

// Limites de demandes (docs/CONCEPTION.md, section 5) : par visiteur et par jour,
// et au total par jour. Le compteur est réservé de façon atomique : les deux
// limites sont vérifiées, puis les deux compteurs incrémentés, en une seule
// opération. Une demande refusée ne consomme rien.

export const LIMITE_VISITEUR_DEFAUT = 10
export const LIMITE_TOTALE_DEFAUT = 200
/** Durée de vie des compteurs (et donc de l'identifiant haché du visiteur). */
export const DUREE_COMPTEURS_S = 24 * 60 * 60

export type Motif = "visiteur" | "total"
export type Reservation = { autorise: true } | { autorise: false; motif: Motif }

export type Cles = { visiteur: string; total: string }
export type Limites = { visiteur: number; total: number }

/** Stockage des compteurs : en mémoire (développement, tests) ou Upstash Redis (production). */
export interface StockageLimites {
  readonly nom: string
  /** Vérifie les deux limites et, si elles le permettent, incrémente les deux compteurs, atomiquement. */
  reserver(cles: Cles, limites: Limites, dureeS: number): Promise<Reservation>
}

export class StockageIndisponible extends Error {
  constructor(message: string) {
    super(message)
    this.name = "StockageIndisponible"
  }
}

/** Clés du jour (UTC). L'identifiant du visiteur est déjà haché. */
export function clesDuJour(visiteur: string, maintenant: Date): Cles {
  const jour = maintenant.toISOString().slice(0, 10)
  return { visiteur: `profilmatch:${jour}:visiteur:${visiteur}`, total: `profilmatch:${jour}:total` }
}

/** Limites lues dans l'environnement, avec les valeurs de la conception par défaut. */
export function limitesConfigurees(env: Record<string, string | undefined> = process.env): Limites {
  const lire = (valeur: string | undefined, defaut: number) => {
    const n = Number(valeur)
    return valeur !== undefined && valeur.trim() !== "" && Number.isInteger(n) && n >= 0 ? n : defaut
  }
  return {
    visiteur: lire(env.LIMITE_PAR_VISITEUR, LIMITE_VISITEUR_DEFAUT),
    total: lire(env.LIMITE_TOTALE, LIMITE_TOTALE_DEFAUT),
  }
}

// --- En mémoire ---------------------------------------------------------------

/**
 * Compteurs en mémoire du processus. La réservation ne contient aucune attente
 * entre la lecture et l'écriture : elle est atomique dans Node.js. Ne convient
 * qu'à un seul processus (développement, tests).
 */
export class StockageMemoire implements StockageLimites {
  readonly nom = "memoire"
  readonly #compteurs = new Map<string, { valeur: number; expire: number }>()
  readonly #maintenant: () => number

  constructor(maintenant: () => number = Date.now) {
    this.#maintenant = maintenant
  }

  async reserver(cles: Cles, limites: Limites, dureeS: number): Promise<Reservation> {
    const t = this.#maintenant()
    for (const [cle, c] of this.#compteurs) if (c.expire <= t) this.#compteurs.delete(cle)
    const valeur = (cle: string) => this.#compteurs.get(cle)?.valeur ?? 0
    if (valeur(cles.visiteur) >= limites.visiteur) return { autorise: false, motif: "visiteur" }
    if (valeur(cles.total) >= limites.total) return { autorise: false, motif: "total" }
    for (const cle of [cles.visiteur, cles.total]) {
      const c = this.#compteurs.get(cle)
      if (c) c.valeur++
      else this.#compteurs.set(cle, { valeur: 1, expire: t + dureeS * 1000 })
    }
    return { autorise: true }
  }

  /** Nombre de clés en mémoire (tests). */
  get taille(): number {
    return this.#compteurs.size
  }

  /** Clés en mémoire (tests). */
  cles(): string[] {
    return [...this.#compteurs.keys()]
  }
}

// --- Upstash Redis (API REST) ------------------------------------------------

/**
 * Script Lua exécuté par Redis en une seule opération atomique : refuse si une
 * limite est atteinte, sinon incrémente les deux compteurs et fixe leur durée
 * de vie à leur création. Renvoie 0 (autorisé), 1 (visiteur) ou 2 (total).
 */
export const SCRIPT_RESERVATION = `
local v = tonumber(redis.call('GET', KEYS[1]) or '0')
if v >= tonumber(ARGV[1]) then return 1 end
local t = tonumber(redis.call('GET', KEYS[2]) or '0')
if t >= tonumber(ARGV[2]) then return 2 end
if redis.call('INCR', KEYS[1]) == 1 then redis.call('EXPIRE', KEYS[1], ARGV[3]) end
if redis.call('INCR', KEYS[2]) == 1 then redis.call('EXPIRE', KEYS[2], ARGV[3]) end
return 0
`.trim()

const DELAI_STOCKAGE_MS = 3_000

export class StockageUpstash implements StockageLimites {
  readonly nom = "upstash"
  readonly #url: string
  readonly #jeton: string
  readonly #fetch: typeof fetch

  constructor(options: { url: string; jeton: string; fetch?: typeof fetch }) {
    this.#url = options.url.replace(/\/+$/, "")
    this.#jeton = options.jeton
    this.#fetch = options.fetch ?? fetch
  }

  async reserver(cles: Cles, limites: Limites, dureeS: number): Promise<Reservation> {
    const commande = ["EVAL", SCRIPT_RESERVATION, "2", cles.visiteur, cles.total, String(limites.visiteur), String(limites.total), String(dureeS)]
    let reponse: Response
    try {
      reponse = await this.#fetch(this.#url, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.#jeton}`, "Content-Type": "application/json" },
        body: JSON.stringify(commande),
        signal: AbortSignal.timeout(DELAI_STOCKAGE_MS),
        cache: "no-store",
      })
    } catch {
      throw new StockageIndisponible("Upstash injoignable")
    }
    const corps = (await reponse.json().catch(() => undefined)) as { result?: unknown; error?: unknown } | undefined
    if (!reponse.ok || corps === undefined || corps.error !== undefined) {
      throw new StockageIndisponible(`Upstash a répondu HTTP ${reponse.status}`)
    }
    if (corps.result === 0) return { autorise: true }
    if (corps.result === 1) return { autorise: false, motif: "visiteur" }
    if (corps.result === 2) return { autorise: false, motif: "total" }
    throw new StockageIndisponible("réponse Upstash inattendue")
  }
}

// --- Choix du stockage ---------------------------------------------------------

/** Un seul stockage en mémoire par processus, pour que les compteurs persistent entre les demandes. */
let memoire: StockageMemoire | undefined

/**
 * Upstash si configuré ; sinon, en mémoire, sauf si `memoireInterdite` (vraie IA
 * sur Vercel) : alors aucun stockage, et l'API refuse la demande.
 */
export function choisirStockage(
  env: Record<string, string | undefined>,
  options: { memoireInterdite: boolean },
): StockageLimites | undefined {
  const url = env.UPSTASH_REDIS_REST_URL?.trim()
  const jeton = env.UPSTASH_REDIS_REST_TOKEN?.trim()
  if (url && jeton) return new StockageUpstash({ url, jeton })
  if (options.memoireInterdite) return undefined
  memoire ??= new StockageMemoire()
  return memoire
}
