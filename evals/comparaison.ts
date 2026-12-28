// Comparaison de mesures successives sur le même jeu : un changement n'est
// gardé que s'il améliore sans rien dégrader.

import type { Cas } from "@/lib/questions"
import type { Meta, Passage } from "./execution"
import { bilanDesCas, type BilanCas } from "./rapport"

export type Mesure = { nom: string; meta: Meta; bilans: BilanCas[] }

export function mesure(nom: string, meta: Meta, cas: Cas[], passages: Map<string, Passage>): Mesure {
  return { nom, meta, bilans: bilanDesCas(cas, passages) }
}

const reussis = (m: Mesure) => m.bilans.filter((b) => b.verdict === "reussi").length
const passagesReussis = (b: BilanCas) => b.passages.filter((p) => p.etat === "evalue" && p.reussi).length
const totalPassagesReussis = (m: Mesure) => m.bilans.reduce((s, b) => s + passagesReussis(b), 0)

/** Perte de passages à partir de laquelle un cas est rejoué (evals/resultats/reglage/mesures.md). */
export const SEUIL_REJEU = 2

export type Decision = {
  ameliore: boolean
  garder: boolean
  ameliorations: string[]
  /** Toutes les baisses, pour information. */
  baisses: string[]
  /** Cas qui perdent SEUIL_REJEU passages ou plus : 3 passages de plus, avec et sans, avant de décider. */
  aRejouer: string[]
  /** Cas avec erreur technique : la décision attend une reprise de la mesure. */
  incomplets: string[]
}

const incompletsDe = (m: Mesure) =>
  m.bilans.filter((b) => b.verdict === "incomplet" || b.passages.some((p) => p.etat === "technique")).map((b) => `${m.nom} ${b.cas.id}`)

/**
 * Règle de evals/resultats/reglage/mesures.md : gardé si le total de passages
 * réussis augmente. Un cas qui perd SEUIL_REJEU passages ou plus doit d'abord
 * être rejoué (voir regressionConfirmee) : pas de décision avant.
 */
export function decider(reference: Mesure, candidate: Mesure): Decision {
  const ameliorations: string[] = []
  const baisses: string[] = []
  const aRejouer: string[] = []
  for (const b of candidate.bilans) {
    const r = reference.bilans.find((x) => x.cas.id === b.cas.id)
    if (!r) continue
    const avant = passagesReussis(r)
    const apres = passagesReussis(b)
    if (apres > avant) ameliorations.push(`${b.cas.id} : ${avant}/3 → ${apres}/3`)
    if (apres < avant) baisses.push(`${b.cas.id} : ${avant}/3 → ${apres}/3`)
    if (avant - apres >= SEUIL_REJEU) aRejouer.push(b.cas.id)
  }
  const ameliore = totalPassagesReussis(candidate) > totalPassagesReussis(reference)
  const incomplets = [...incompletsDe(reference), ...incompletsDe(candidate)]
  return {
    ameliore,
    garder: incomplets.length === 0 && aRejouer.length === 0 && ameliore,
    ameliorations,
    baisses,
    aRejouer,
    incomplets,
  }
}

/**
 * Après rejeu d'un cas (3 passages de plus avec et sans le changement) : la
 * baisse est confirmée si, sur les 6 passages cumulés, le changement en réussit
 * au moins SEUIL_REJEU de moins.
 */
export function regressionConfirmee(reussisAvec: number, reussisSans: number): boolean {
  return reussisSans - reussisAvec >= SEUIL_REJEU
}

const SIGNE = { reussi: "✅", echoue: "❌", incomplet: "⏳" } as const

/** Tableau des mesures : une ligne par cas, une colonne par mesure. */
export function tableauMesures(mesures: Mesure[]): string {
  const l: string[] = []
  l.push(`| Cas | Type | ${mesures.map((m) => m.nom).join(" | ")} |`)
  l.push(`|---|---|${mesures.map(() => "---").join("|")}|`)
  const ids = mesures[0]?.bilans.map((b) => b.cas) ?? []
  for (const cas of ids) {
    const cellules = mesures.map((m) => {
      const b = m.bilans.find((x) => x.cas.id === cas.id)
      return b ? `${SIGNE[b.verdict]} ${passagesReussis(b)}/3` : "—"
    })
    l.push(`| ${cas.id} | ${cas.type} | ${cellules.join(" | ")} |`)
  }
  l.push(`| **Cas réussis** | | ${mesures.map((m) => `**${reussis(m)} / ${m.bilans.length}**`).join(" | ")} |`)
  l.push(`| Passages réussis | | ${mesures.map((m) => `${totalPassagesReussis(m)} / ${m.bilans.length * 3}`).join(" | ")} |`)
  l.push(`| Commit | | ${mesures.map((m) => `\`${m.meta.empreintes.code ?? "?"}\``).join(" | ")} |`)
  return l.join("\n")
}
