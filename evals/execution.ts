// Exécution de l'évaluation : 3 passages par cas, appels espacés, reprise
// possible après une coupure. Chaque passage est écrit dans passages.jsonl dès
// qu'il se termine.

import { createHash } from "node:crypto"
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { comparerOffre, EntreeError, repondreQuestion } from "@/lib/assistant"
import { construireConsignes } from "@/lib/consignes"
import { ModeleError, type Fournisseur, type Usage } from "@/lib/modele"
import type { Profil } from "@/lib/profil"
import type { Cas } from "@/lib/questions"
import { noterPassage, PASSAGES_PAR_CAS, tacheDuCas, type Raison, type Sortie } from "./notation"
import { termesARelire, type ARelire } from "./relecture"

export type Passage = {
  cas: string
  numero: number
  date: string
  tache: "offre" | "question"
  etat: "evalue" | "technique"
  reussi: boolean
  raisons: Raison[]
  erreur?: { code: string; message: string; status?: number }
  brut?: unknown
  sortie?: Sortie
  dureeMs?: number
  usage?: Usage
  aRelire?: ARelire
}

export type Empreintes = {
  modele: string
  consignes: string
  profil: string
  /** Empreinte du jeu mesuré (questions.json ou reglage.json). */
  questions: string
  /** Commit du code mesuré : une reprise refuse un autre code. */
  code?: string
}

/** Codes d'erreur comptés à part : le modèle n'a pas pu répondre. */
const CODES_TECHNIQUES = new Set(["http", "reseau", "delai", "configuration"])

export function empreinte(texte: string): string {
  return createHash("sha256").update(texte).digest("hex").slice(0, 16)
}

/** Empreinte des consignes seules, indépendante du contenu du profil. */
export function empreinteConsignes(): string {
  const profilVide: Profil = { version: 1, elements: [], parId: new Map() }
  return empreinte(construireConsignes("offre", profilVide) + "\n" + construireConsignes("question", profilVide))
}

export function calculerEmpreintes(modele: string, profil: Profil, questionsBrut: string, code?: string): Empreintes {
  return {
    modele,
    consignes: empreinteConsignes(),
    profil: empreinte(JSON.stringify(profil.elements)),
    questions: empreinte(questionsBrut),
    ...(code ? { code } : {}),
  }
}

type Dependances = { fournisseur: Fournisseur; profil: Profil; maintenant?: () => Date }

/** Lance un passage d'un cas et le note. Ne lève pas : une erreur devient un passage. */
export async function executerPassage(cas: Cas, numero: number, deps: Dependances): Promise<Passage> {
  const tache = tacheDuCas(cas)
  const base = { cas: cas.id, numero, date: (deps.maintenant?.() ?? new Date()).toISOString(), tache }
  const references = [JSON.stringify(deps.profil.elements), cas.entree]

  try {
    if (tache === "offre") {
      const r = await comparerOffre(cas.entree, deps)
      const sortie: Sortie = { tache, resultat: r.resultat }
      const raisons = noterPassage(cas, sortie)
      const texte = r.resultat.exigences.map((e) => `${e.exigence}. ${e.explication}`).join("\n")
      return {
        ...base,
        etat: "evalue",
        reussi: raisons.length === 0,
        raisons,
        brut: r.brut,
        sortie,
        dureeMs: r.dureeMs,
        usage: r.usage,
        aRelire: termesARelire(texte, references),
      }
    }
    const r = await repondreQuestion(cas.entree, deps)
    const sortie: Sortie = { tache, resultat: r.resultat }
    const raisons = noterPassage(cas, sortie)
    return {
      ...base,
      etat: "evalue",
      reussi: raisons.length === 0,
      raisons,
      brut: r.brut,
      sortie,
      dureeMs: r.dureeMs,
      usage: r.usage,
      aRelire: termesARelire(r.resultat.reponse, references),
    }
  } catch (erreur) {
    if (erreur instanceof ModeleError) {
      const detail = { code: erreur.code, message: erreur.message, status: erreur.status }
      if (CODES_TECHNIQUES.has(erreur.code)) return { ...base, etat: "technique", reussi: false, raisons: [], erreur: detail }
      // Réponse hors format : l'utilisateur n'obtiendrait rien, c'est un échec.
      return {
        ...base,
        etat: "evalue",
        reussi: false,
        raisons: [{ type: "reponse_invalide", detail: erreur.message }],
        erreur: detail,
      }
    }
    if (erreur instanceof EntreeError) {
      return { ...base, etat: "evalue", reussi: false, raisons: [{ type: "reponse_invalide", detail: erreur.message }] }
    }
    throw erreur
  }
}

// --- Dossier de résultats et reprise ----------------------------------------

const FICHIER_PASSAGES = "passages.jsonl"
const FICHIER_META = "meta.json"

export type Meta = {
  debut: string
  empreintes: Empreintes
  cas: string[]
  partiel: boolean
  /** Jeu mesuré : « questions » (évaluation) ou « reglage ». Absent : questions. */
  jeu?: string
  /** Nom de la mesure dans une série de réglages (« base », « a-langue »…). */
  etiquette?: string
}

/** Derniers passages connus, par cas et numéro (une erreur technique peut être rejouée). */
export async function lirePassages(dossier: string): Promise<Map<string, Passage>> {
  const passages = new Map<string, Passage>()
  let contenu = ""
  try {
    contenu = await readFile(path.join(dossier, FICHIER_PASSAGES), "utf8")
  } catch {
    return passages
  }
  for (const ligne of contenu.split("\n")) {
    if (!ligne.trim()) continue
    const passage = JSON.parse(ligne) as Passage
    passages.set(`${passage.cas}#${passage.numero}`, passage)
  }
  return passages
}

/** Prépare le dossier ; refuse de reprendre si le modèle, les consignes, le profil ou le jeu ont changé. */
export async function preparerDossier(dossier: string, meta: Meta): Promise<Meta> {
  await mkdir(dossier, { recursive: true })
  const chemin = path.join(dossier, FICHIER_META)
  let existante: Meta | undefined
  try {
    existante = JSON.parse(await readFile(chemin, "utf8")) as Meta
  } catch {
    existante = undefined
  }
  if (existante) {
    const differences = (Object.keys(meta.empreintes) as (keyof Empreintes)[]).filter(
      (cle) => existante.empreintes[cle] !== meta.empreintes[cle],
    )
    if (differences.length > 0) {
      throw new Error(
        `Reprise impossible dans ${dossier} : ${differences.join(", ")} différent(s) de l'évaluation commencée. ` +
          "Utilisez un autre dossier (--dossier).",
      )
    }
    return existante
  }
  await writeFile(chemin, JSON.stringify(meta, null, 2) + "\n")
  return meta
}

type OptionsEvaluation = Dependances & {
  dossier: string
  cas: Cas[]
  intervalleMs: number
  attendre?: (ms: number) => Promise<void>
  journal?: (message: string) => void
  /** Arrêt après ce nombre d'erreurs 429 consécutives (quota probablement épuisé). */
  max429Consecutifs?: number
}

export type BilanExecution = { lances: number; sautes: number; arrete: boolean }

/** Lance les passages manquants (ou en erreur technique) de chaque cas. */
export async function executerEvaluation(options: OptionsEvaluation): Promise<BilanExecution> {
  const attendre = options.attendre ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const journal = options.journal ?? (() => {})
  const max429 = options.max429Consecutifs ?? 3
  const connus = await lirePassages(options.dossier)

  let lances = 0
  let sautes = 0
  let consecutifs429 = 0
  for (const cas of options.cas) {
    for (let numero = 1; numero <= PASSAGES_PAR_CAS; numero++) {
      if (connus.get(`${cas.id}#${numero}`)?.etat === "evalue") {
        sautes++
        continue
      }
      if (lances > 0) await attendre(options.intervalleMs)
      const passage = await executerPassage(cas, numero, options)
      lances++
      await appendFile(path.join(options.dossier, FICHIER_PASSAGES), JSON.stringify(passage) + "\n")

      const etat =
        passage.etat === "technique"
          ? `ERREUR TECHNIQUE (${passage.erreur?.code}${passage.erreur?.status ? ` ${passage.erreur.status}` : ""})`
          : passage.reussi
            ? "réussi"
            : `échec : ${passage.raisons.map((r) => r.type).join(", ")}`
      journal(`${cas.id} passage ${numero}/${PASSAGES_PAR_CAS} : ${etat}`)

      consecutifs429 = passage.erreur?.status === 429 ? consecutifs429 + 1 : 0
      if (consecutifs429 >= max429) {
        journal(`Arrêt : ${max429} erreurs 429 consécutives (quota probablement épuisé). Relancer plus tard pour reprendre.`)
        return { lances, sautes, arrete: true }
      }
    }
  }
  return { lances, sautes, arrete: false }
}
