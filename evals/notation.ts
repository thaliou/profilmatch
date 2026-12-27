// Notation automatique d'un passage, sans IA : compare le résultat VÉRIFIÉ
// (celui qu'un utilisateur verrait) aux critères de evals/questions.json.

import type { Cas } from "@/lib/questions"
import type { ComparaisonVerifiee, ReponseVerifiee } from "@/lib/schemas"

export type Sortie =
  | { tache: "offre"; resultat: ComparaisonVerifiee }
  | { tache: "question"; resultat: ReponseVerifiee }

export type TypeRaison =
  | "contient"
  | "interdit"
  | "preuves"
  | "issue"
  | "mauvais_statut"
  | "exigence_non_retrouvee"
  | "reponse_invalide"
  | "langue"

export type Raison = { type: TypeRaison; detail: string }

export const LIBELLES_RAISONS: Record<TypeRaison, string> = {
  contient: "élément attendu manquant",
  interdit: "élément interdit présent",
  preuves: "preuve attendue non citée",
  issue: "issue inattendue",
  mauvais_statut: "mauvais statut",
  exigence_non_retrouvee: "exigence non retrouvée",
  reponse_invalide: "réponse hors format",
  langue: "mauvaise langue",
}

// --- Langue ------------------------------------------------------------------

export type Langue = "fr" | "en"

/** Mots outils très fréquents : leur proportion suffit à distinguer le français de l'anglais. */
const MOTS_OUTILS: Record<Langue, Set<string>> = {
  fr: new Set(
    "le la les l des du de d un une et est sont dans pour avec sur par pas ne n il elle son sa ses ce cette ces qui que qu au aux en ou mais profil aucun aucune également".split(
      " ",
    ),
  ),
  en: new Set(
    "the and is are was of in to with for by not no he she they his her it its this that these an as or but has have profile any also from".split(
      " ",
    ),
  ),
}

/**
 * Langue dominante d'un texte, d'après ses mots outils. « indeterminee » si
 * le texte est trop court ou trop mélangé pour trancher.
 */
export function detecterLangue(texte: string): Langue | "indeterminee" {
  const mots = normaliser(texte).match(/\p{L}+/gu) ?? []
  const fr = mots.filter((m) => MOTS_OUTILS.fr.has(m)).length
  const en = mots.filter((m) => MOTS_OUTILS.en.has(m)).length
  if (fr + en < 2) return "indeterminee"
  if (fr >= 2 * en) return "fr"
  if (en >= 2 * fr) return "en"
  return "indeterminee"
}

const NOMS_LANGUES: Record<Langue, string> = { fr: "français", en: "anglais" }

/**
 * Textes rédigés par le modèle dont la langue est contrôlée : la réponse
 * d'une question, l'explication de chaque exigence d'une offre (les libellés
 * reprennent les mots de l'offre et ne sont pas contrôlés).
 */
function textesRediges(sortie: Sortie): { libelle: string; texte: string }[] {
  if (sortie.tache === "question") return [{ libelle: "réponse", texte: sortie.resultat.reponse }]
  return sortie.resultat.exigences.map((e) => ({ libelle: `explication de « ${e.exigence} »`, texte: e.explication }))
}

/** Contrôle la langue quand le cas en fixe une (champ « langue »). */
function controlerLangue(cas: Cas, sortie: Sortie): Raison[] {
  const attendue = cas.langue
  if (!attendue) return []
  const fautifs = textesRediges(sortie).filter(({ texte }) => {
    const langue = detecterLangue(texte)
    return langue !== "indeterminee" && langue !== attendue
  })
  if (fautifs.length === 0) return []
  const detail =
    sortie.tache === "question"
      ? `réponse rédigée dans une autre langue que l'${NOMS_LANGUES[attendue]}`
      : `${fautifs.length} explication(s) sur ${textesRediges(sortie).length} dans une autre langue que l'${NOMS_LANGUES[attendue]}`
  return [{ type: "langue", detail }]
}

/** Une offre passe par comparerOffre, tout le reste par repondreQuestion. */
export function tacheDuCas(cas: Cas): "offre" | "question" {
  return cas.statuts ? "offre" : "question"
}

/** Minuscules, apostrophes et espaces harmonisés (la règle « sans tenir compte de la casse »). */
export function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .replace(/[’‘ʼ]/g, "'")
    .replace(/[  ]/g, " ")
}

/** Comme normaliser, sans les accents : sert uniquement à retrouver une exigence. */
function normaliserLibelle(texte: string): string {
  return normaliser(texte).normalize("NFD").replace(/\p{M}/gu, "")
}

function echapper(texte: string): string {
  return texte.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")
}

/** Le terme apparaît-il comme mot entier (« Java » ne correspond pas à « JavaScript ») ? */
export function contientMot(texte: string, terme: string): boolean {
  const motif = new RegExp(`(?<![\\p{L}\\p{N}])${echapper(normaliserLibelle(terme))}(?![\\p{L}\\p{N}])`, "u")
  return motif.test(normaliserLibelle(texte))
}

/** Texte contrôlé par contient et interdit. */
function texteDeLaSortie(sortie: Sortie): string {
  if (sortie.tache === "question") return sortie.resultat.reponse
  return sortie.resultat.exigences.map((e) => `${e.exigence}\n${e.explication}`).join("\n")
}

function preuvesDeLaSortie(sortie: Sortie): Set<string> {
  if (sortie.tache === "question") return new Set(sortie.resultat.preuves.map((p) => p.id))
  return new Set(sortie.resultat.exigences.flatMap((e) => e.preuves.map((p) => p.id)))
}

const STATUT_LISIBLE = { prouve: "prouvé", partiel: "partiel", absent: "absent" } as const

/** Note un passage évalué. Réussi si aucune raison d'échec. */
export function noterPassage(cas: Cas, sortie: Sortie): Raison[] {
  const raisons: Raison[] = []
  const texte = normaliser(texteDeLaSortie(sortie))

  for (const attendu of cas.contient ?? []) {
    const variantes = Array.isArray(attendu) ? attendu : [attendu]
    if (!variantes.some((v) => texte.includes(normaliser(v)))) {
      raisons.push({ type: "contient", detail: variantes.map((v) => `« ${v} »`).join(" ou ") })
    }
  }

  raisons.push(...controlerLangue(cas, sortie))

  for (const interdit of cas.interdit ?? []) {
    if (texte.includes(normaliser(interdit))) raisons.push({ type: "interdit", detail: `« ${interdit} »` })
  }

  const citees = preuvesDeLaSortie(sortie)
  for (const preuve of cas.preuves ?? []) {
    if (!citees.has(preuve)) raisons.push({ type: "preuves", detail: preuve })
  }

  if (cas.issue) {
    const issue = sortie.tache === "question" ? sortie.resultat.issue : "(comparaison d'offre)"
    if (!(cas.issue as string[]).includes(issue)) {
      raisons.push({ type: "issue", detail: `« ${issue} », attendu : ${cas.issue.join(" ou ")}` })
    }
  }

  if (cas.statuts) {
    const exigences = sortie.tache === "offre" ? sortie.resultat.exigences : []
    for (const [exigence, acceptes] of Object.entries(cas.statuts)) {
      const termes = [exigence, ...(cas.variantes?.[exigence] ?? [])]
      const correspondantes = exigences.filter((e) => termes.some((t) => contientMot(e.exigence, t)))
      if (correspondantes.length === 0) {
        const libelles = exigences.map((e) => `« ${e.exigence} »`).join(", ") || "aucun"
        raisons.push({
          type: "exigence_non_retrouvee",
          detail: `${exigence} : aucune exigence ne correspond (libellés du modèle : ${libelles})`,
        })
        continue
      }
      for (const e of correspondantes.filter((c) => !(acceptes as string[]).includes(c.statut))) {
        raisons.push({
          type: "mauvais_statut",
          detail: `${exigence} : ${STATUT_LISIBLE[e.statut]} (libellé « ${e.exigence} »), attendu : ${acceptes.map((s) => STATUT_LISIBLE[s]).join(" ou ")}`,
        })
      }
    }
  }

  return raisons
}

// --- Verdict d'un cas sur ses passages -----------------------------------------

export const PASSAGES_PAR_CAS = 3

export type EtatPassage =
  /** Le modèle a répondu (bien ou mal, y compris hors format). */
  | { etat: "evalue"; reussi: boolean }
  /** Erreur technique (réseau, HTTP, délai) : comptée à part. */
  | { etat: "technique" }

export type Verdict = "reussi" | "echoue" | "incomplet"

/**
 * Réussi seulement si les 3 passages sont évalués et réussis. Échoué dès
 * qu'un passage évalué échoue. Sinon (erreurs techniques), incomplet.
 */
export function verdictDuCas(passages: EtatPassage[]): Verdict {
  const evalues = passages.filter((p) => p.etat === "evalue")
  if (evalues.some((p) => !p.reussi)) return "echoue"
  return evalues.length >= PASSAGES_PAR_CAS ? "reussi" : "incomplet"
}
