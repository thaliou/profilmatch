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

export type Decision = {
  ameliore: boolean
  degrade: boolean
  garder: boolean
  ameliorations: string[]
  regressions: string[]
  /** Cas avec erreur technique : la décision attend une reprise de la mesure. */
  incomplets: string[]
}

const incompletsDe = (m: Mesure) =>
  m.bilans.filter((b) => b.verdict === "incomplet" || b.passages.some((p) => p.etat === "technique")).map((b) => `${m.nom} ${b.cas.id}`)

/**
 * Améliore : plus de cas réussis, ou plus de passages réussis. Dégrade : un
 * cas réussi qui ne l'est plus, ou un cas qui perd des passages réussis.
 * Gardé seulement s'il améliore sans rien dégrader.
 */
export function decider(reference: Mesure, candidate: Mesure): Decision {
  const ameliorations: string[] = []
  const regressions: string[] = []
  for (const b of candidate.bilans) {
    const r = reference.bilans.find((x) => x.cas.id === b.cas.id)
    if (!r) continue
    const avant = passagesReussis(r)
    const apres = passagesReussis(b)
    if (apres > avant) ameliorations.push(`${b.cas.id} : ${avant}/3 → ${apres}/3`)
    if (apres < avant) regressions.push(`${b.cas.id} : ${avant}/3 → ${apres}/3`)
  }
  const ameliore = reussis(candidate) > reussis(reference) || totalPassagesReussis(candidate) > totalPassagesReussis(reference)
  const degrade = regressions.length > 0
  const incomplets = [...incompletsDe(reference), ...incompletsDe(candidate)]
  return { ameliore, degrade, garder: incomplets.length === 0 && ameliore && !degrade, ameliorations, regressions, incomplets }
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
