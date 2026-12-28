import "server-only"
import { z } from "zod"

// Lecture de profil.json, publié par le portfolio : la seule source
// d'information sur le candidat (voir docs/CONCEPTION.md, section 3).

/** Identifiant stable d'un élément : « type:nom », par exemple « projet:sorghoscan ». */
const IdentifiantSchema = z
  .string()
  .regex(/^[a-z]+:[a-z0-9]+(?:-[a-z0-9]+)*$/, "identifiant attendu au format « type:nom » (ex. projet:sorghoscan)")

const ElementSchema = z.object({
  id: IdentifiantSchema,
  type: z.string().min(1),
  titre: z.string().min(1),
  url: z.url({ protocol: /^https$/, error: "adresse https attendue" }),
  donnees: z.record(z.string(), z.unknown()),
})

/**
 * Preuves d'un groupe de compétences (champ facultatif donnees.preuves) :
 * libellé exact de la compétence → ids des éléments qui la prouvent ([] : sans
 * preuve).
 */
const PreuvesSchema = z.record(z.string().min(1), z.array(IdentifiantSchema))

const ProfilSchema = z
  .object({
    version: z.literal(1, { error: "seule la version 1 du format est prise en charge" }),
    elements: z.array(ElementSchema).min(1, "le profil ne contient aucun élément"),
  })
  .superRefine((profil, ctx) => {
    const vus = new Set<string>()
    profil.elements.forEach((element, i) => {
      if (vus.has(element.id)) {
        ctx.addIssue({ code: "custom", path: ["elements", i, "id"], message: `identifiant en double : ${element.id}` })
      }
      vus.add(element.id)
    })

    profil.elements.forEach((element, i) => {
      if (element.type !== "competences" || element.donnees.preuves === undefined) return
      const chemin = ["elements", i, "donnees", "preuves"]
      const preuves = PreuvesSchema.safeParse(element.donnees.preuves)
      if (!preuves.success) {
        for (const issue of preuves.error.issues) {
          ctx.addIssue({ code: "custom", path: [...chemin, ...issue.path], message: `preuves invalides : ${issue.message}` })
        }
        return
      }
      for (const [competence, ids] of Object.entries(preuves.data)) {
        for (const id of ids) {
          if (!vus.has(id)) {
            ctx.addIssue({
              code: "custom",
              path: [...chemin, competence],
              message: `preuve inconnue pour « ${competence} » : ${id}`,
            })
          }
        }
      }
    })
  })

export type ElementProfil = z.infer<typeof ElementSchema>

export type Profil = {
  version: number
  elements: readonly ElementProfil[]
  /** Éléments indexés par identifiant. */
  parId: ReadonlyMap<string, ElementProfil>
}

export class ProfilError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = "ProfilError"
  }
}

/** Valide des données déjà décodées et construit l'index par identifiant. */
export function analyserProfil(donnees: unknown): Profil {
  const resultat = ProfilSchema.safeParse(donnees)
  if (!resultat.success) {
    const details = resultat.error.issues
      .map((issue) => `${issue.path.join(".") || "(racine)"} : ${issue.message}`)
      .join(" ; ")
    throw new ProfilError(`profil.json a une structure invalide. ${details}`)
  }
  const { version, elements } = resultat.data
  return { version, elements, parId: new Map(elements.map((element) => [element.id, element])) }
}

type OptionsChargement = {
  /** Adresse du profil ; par défaut, la variable d'environnement PROFIL_URL. */
  url?: string
  /** Remplaçables dans les tests, pour ne pas dépendre du réseau ni de l'heure. */
  fetch?: typeof fetch
  maintenant?: () => number
}

/** Durée pendant laquelle le profil téléchargé est gardé en mémoire. */
export const DUREE_CACHE_MS = 60 * 60 * 1000

// Cache par adresse. On garde la promesse : des demandes simultanées partagent
// le même téléchargement. Un échec n'est pas gardé.
const cache = new Map<string, { expire: number; profil: Promise<Profil> }>()

/** Vide le cache du profil (tests). */
export function viderCacheProfil(): void {
  cache.clear()
}

/**
 * Renvoie profil.json validé, gardé en mémoire 1 heure. Lève une ProfilError
 * au message explicite en cas de problème.
 */
export function chargerProfil(options: OptionsChargement = {}): Promise<Profil> {
  const url = options.url ?? process.env.PROFIL_URL
  if (!url) {
    return Promise.reject(
      new ProfilError("La variable PROFIL_URL n'est pas définie : indiquez l'adresse de profil.json (voir .env.example)."),
    )
  }
  const maintenant = (options.maintenant ?? Date.now)()
  const enCache = cache.get(url)
  if (enCache && enCache.expire > maintenant) return enCache.profil

  const profil = telechargerProfil(url, options.fetch ?? fetch)
  cache.set(url, { expire: maintenant + DUREE_CACHE_MS, profil })
  profil.catch(() => {
    if (cache.get(url)?.profil === profil) cache.delete(url)
  })
  return profil
}

async function telechargerProfil(url: string, telecharger: typeof fetch): Promise<Profil> {
  let reponse: Response
  try {
    reponse = await telecharger(url, { signal: AbortSignal.timeout(10_000) })
  } catch (cause) {
    throw new ProfilError(`Impossible de télécharger profil.json depuis ${url}.`, { cause })
  }
  if (!reponse.ok) {
    throw new ProfilError(`profil.json est introuvable : ${url} répond HTTP ${reponse.status}.`)
  }

  let donnees: unknown
  try {
    donnees = JSON.parse(await reponse.text())
  } catch (cause) {
    throw new ProfilError(`profil.json n'est pas un JSON valide (${url}).`, { cause })
  }
  return analyserProfil(donnees)
}

/**
 * Compétence déclarée dont le libellé est exactement celui-ci (égalité stricte) :
 * l'élément competences: qui la contient, et ses preuves ([] : sans preuve).
 */
export function competenceDuProfil(profil: Profil, libelle: string): { groupe: string; preuves: string[] } | undefined {
  for (const element of profil.elements) {
    if (element.type !== "competences") continue
    const liste = element.donnees.competences
    const preuves = PreuvesSchema.safeParse(element.donnees.preuves ?? {})
    const declaree = (Array.isArray(liste) && liste.includes(libelle)) || (preuves.success && libelle in preuves.data)
    if (declaree) return { groupe: element.id, preuves: preuves.success ? (preuves.data[libelle] ?? []) : [] }
  }
  return undefined
}

/** Renvoie l'élément portant cet identifiant, ou undefined s'il n'existe pas. */
export function trouverElement(profil: Profil, id: string): ElementProfil | undefined {
  return profil.parId.get(id)
}

/** Renvoie l'élément portant cet identifiant ; lève une ProfilError s'il n'existe pas. */
export function getElement(profil: Profil, id: string): ElementProfil {
  const element = profil.parId.get(id)
  if (!element) {
    throw new ProfilError(`Identifiant inconnu dans profil.json : ${id}`)
  }
  return element
}
