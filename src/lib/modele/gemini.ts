import { ModeleError, type DemandeFournisseur, type Fournisseur, type ReponseFournisseur, type Usage } from "./types"

// Fournisseur Gemini, via l'API Interactions :
// https://aistudio.google.com/api-reference/interactions-api/create-interaction

const URL_API = "https://generativelanguage.googleapis.com/v1beta/interactions"
/** Attente maximale avant la nouvelle tentative, même si l'API demande plus. */
const ATTENTE_MAX_MS = 5_000
const ATTENTE_DEFAUT_MS = 1_000

type OptionsGemini = {
  modele: string
  cle: string | undefined
  maxTokensSortie?: number
  /** Remplaçables dans les tests. */
  fetch?: typeof fetch
  attendre?: (ms: number, signal: AbortSignal) => Promise<void>
}

function attendre(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resoudre, rejeter) => {
    const minuteur = setTimeout(resoudre, ms)
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(minuteur)
        rejeter(signal.reason)
      },
      { once: true },
    )
  })
}

/** 429 (quota) et 5xx (panne passagère) méritent une seconde tentative. */
function aRetenter(status: number): boolean {
  return status === 429 || status >= 500
}

/** Délai demandé par l'API : en-tête Retry-After ou RetryInfo.retryDelay (« 12s »). */
function delaiDemande(reponse: Response, corps: unknown): number | undefined {
  const entete = Number(reponse.headers.get("retry-after"))
  if (Number.isFinite(entete) && entete > 0) return entete * 1000
  const details = (corps as { error?: { details?: { retryDelay?: unknown }[] } })?.error?.details
  const retryDelay = details?.find((d) => typeof d.retryDelay === "string")?.retryDelay as string | undefined
  const secondes = retryDelay ? Number.parseFloat(retryDelay) : NaN
  return Number.isFinite(secondes) ? secondes * 1000 : undefined
}

async function lireJson(reponse: Response): Promise<unknown> {
  try {
    return await reponse.json()
  } catch {
    return undefined
  }
}

type CorpsInteraction = {
  output_text?: unknown
  status?: unknown
  steps?: { type?: unknown; content?: { type?: unknown; text?: unknown }[] }[]
  usage?: Record<string, unknown>
}

/** Texte produit par le modèle : output_text, ou à défaut les étapes model_output. */
function extraireTexte(corps: CorpsInteraction): string | undefined {
  if (typeof corps.output_text === "string" && corps.output_text.length > 0) return corps.output_text
  const textes = (corps.steps ?? [])
    .filter((etape) => etape.type === "model_output")
    .flatMap((etape) => etape.content ?? [])
    .filter((partie) => partie.type === "text" && typeof partie.text === "string")
    .map((partie) => partie.text as string)
  return textes.length > 0 ? textes.join("") : undefined
}

function extraireUsage(corps: CorpsInteraction): Usage {
  const nombre = (...cles: string[]) => {
    for (const cle of cles) {
      const valeur = corps.usage?.[cle]
      if (typeof valeur === "number") return valeur
    }
    return 0
  }
  return {
    entree: nombre("total_input_tokens", "input_tokens"),
    sortie: nombre("total_output_tokens", "output_tokens"),
    reflexion: nombre("total_thought_tokens", "thought_tokens"),
  }
}

export class FournisseurGemini implements Fournisseur {
  readonly nom: string
  readonly #cle: string
  readonly #maxTokensSortie: number
  readonly #fetch: typeof fetch
  readonly #attendre: (ms: number, signal: AbortSignal) => Promise<void>

  constructor(options: OptionsGemini) {
    if (!options.cle) {
      throw new ModeleError("configuration", "La variable GEMINI_API_KEY n'est pas définie (voir .env.example).")
    }
    this.nom = options.modele
    this.#cle = options.cle
    this.#maxTokensSortie = options.maxTokensSortie ?? 4096
    this.#fetch = options.fetch ?? fetch
    this.#attendre = options.attendre ?? attendre
  }

  /** Retire la clé de tout texte destiné à un message d'erreur. */
  #masquer(texte: string): string {
    return texte.replaceAll(this.#cle, "***")
  }

  async generer(demande: DemandeFournisseur): Promise<ReponseFournisseur> {
    try {
      return await this.#generer(demande)
    } catch (erreur) {
      if (erreur instanceof ModeleError) {
        throw new ModeleError(erreur.code, this.#masquer(erreur.message), erreur.status)
      }
      const message = erreur instanceof Error ? erreur.message : String(erreur)
      throw new ModeleError("reseau", this.#masquer(`Erreur inattendue lors de l'appel à Gemini : ${message}`))
    }
  }

  async #generer({ consignes, entree, schema, signal }: DemandeFournisseur): Promise<ReponseFournisseur> {
    const corps = JSON.stringify({
      model: this.nom,
      system_instruction: consignes,
      input: entree,
      // « type » est obligatoire (HTTP 400 sinon), même si la référence de l'API l'omet.
      response_format: { type: "text", mime_type: "application/json", schema },
      generation_config: { max_output_tokens: this.#maxTokensSortie },
      // Ni l'offre ni la question ne doivent être conservées par l'API.
      store: false,
    })

    let reponse = await this.#envoyer(corps, signal)
    if (aRetenter(reponse.status)) {
      const delai = delaiDemande(reponse, await lireJson(reponse)) ?? ATTENTE_DEFAUT_MS
      await this.#attendre(Math.min(delai, ATTENTE_MAX_MS), signal)
      reponse = await this.#envoyer(corps, signal)
    }

    const donnees = await lireJson(reponse)
    if (!reponse.ok) {
      const erreur = (donnees as { error?: { message?: unknown; status?: unknown } } | undefined)?.error
      const detail = typeof erreur?.message === "string" ? ` : ${erreur.message.slice(0, 300)}` : ""
      const statut = typeof erreur?.status === "string" ? ` ${erreur.status}` : ""
      throw new ModeleError("http", `Gemini a répondu HTTP ${reponse.status}${statut}${detail}`, reponse.status)
    }
    if (donnees === undefined) {
      throw new ModeleError("reponse_invalide", "La réponse de Gemini n'est pas un JSON valide.")
    }

    const interaction = donnees as CorpsInteraction
    const texte = extraireTexte(interaction)
    if (texte === undefined) {
      throw new ModeleError("reponse_invalide", `Réponse de Gemini sans texte (statut : ${String(interaction.status)}).`)
    }
    return { texte, usage: extraireUsage(interaction) }
  }

  async #envoyer(corps: string, signal: AbortSignal): Promise<Response> {
    try {
      return await this.#fetch(URL_API, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": this.#cle },
        body: corps,
        signal,
      })
    } catch (erreur) {
      if (signal.aborted) throw signal.reason
      const message = erreur instanceof Error ? erreur.message : String(erreur)
      throw new ModeleError("reseau", `Impossible de joindre l'API Gemini : ${message}`)
    }
  }
}
