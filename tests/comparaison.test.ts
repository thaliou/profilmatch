import { describe, expect, it } from "vitest"
import { decider, tableauMesures, type Mesure } from "../evals/comparaison"
import type { Meta, Passage } from "../evals/execution"
import { bilanDesCas } from "../evals/rapport"
import type { Cas } from "@/lib/questions"

const cas: Cas[] = [
  { id: "T01", type: "fait", entree: "Un ?", issue: ["repondu"] },
  { id: "T02", type: "fait", entree: "Deux ?", issue: ["repondu"] },
]

const meta: Meta = {
  debut: "2026-12-27T00:00:00.000Z",
  empreintes: { modele: "faux", consignes: "c", profil: "p", questions: "q", code: "abc1234" },
  cas: ["T01", "T02"],
  partiel: false,
}

/** Mesure fictive : nombre de passages réussis par cas, sur 3. */
function mesureFictive(nom: string, reussites: Record<string, number>): Mesure {
  const passages = new Map<string, Passage>()
  for (const c of cas) {
    for (let numero = 1; numero <= 3; numero++) {
      const reussi = numero <= (reussites[c.id] ?? 0)
      passages.set(`${c.id}#${numero}`, {
        cas: c.id,
        numero,
        date: "",
        tache: "question",
        etat: "evalue",
        reussi,
        raisons: reussi ? [] : [{ type: "issue", detail: "x" }],
      })
    }
  }
  return { nom, meta, bilans: bilanDesCas(cas, passages) }
}

describe("decider", () => {
  it("garde un changement qui améliore sans rien dégrader", () => {
    const d = decider(mesureFictive("base", { T01: 3, T02: 1 }), mesureFictive("a", { T01: 3, T02: 3 }))
    expect(d).toMatchObject({ ameliore: true, degrade: false, garder: true })
    expect(d.ameliorations).toEqual(["T02 : 1/3 → 3/3"])
  })

  it("compte comme amélioration un gain de passages, même sans cas réussi de plus", () => {
    expect(decider(mesureFictive("base", { T01: 3, T02: 0 }), mesureFictive("a", { T01: 3, T02: 2 })).garder).toBe(true)
  })

  it("ne garde pas un changement qui dégrade un cas, même si le score monte", () => {
    const d = decider(mesureFictive("base", { T01: 3, T02: 0 }), mesureFictive("a", { T01: 2, T02: 3 }))
    expect(d).toMatchObject({ ameliore: true, degrade: true, garder: false })
    expect(d.regressions).toEqual(["T01 : 3/3 → 2/3"])
  })

  it("ne tranche pas tant qu'une mesure contient une erreur technique", () => {
    const candidate = mesureFictive("a", { T01: 3, T02: 3 })
    const passage = candidate.bilans[0]!.passages[1]!
    candidate.bilans[0]!.passages[1] = { ...passage, etat: "technique", reussi: false, raisons: [] }
    const d = decider(mesureFictive("base", { T01: 3, T02: 1 }), candidate)
    expect(d.garder).toBe(false)
    expect(d.incomplets).toEqual(["a T01"])
  })

  it("ne garde pas un changement sans effet", () => {
    expect(decider(mesureFictive("base", { T01: 3, T02: 1 }), mesureFictive("a", { T01: 3, T02: 1 })).garder).toBe(false)
  })
})

describe("tableauMesures", () => {
  it("affiche une colonne par mesure et les totaux", () => {
    const md = tableauMesures([mesureFictive("base", { T01: 3, T02: 1 }), mesureFictive("a", { T01: 3, T02: 3 })])
    expect(md).toContain("| Cas | Type | base | a |")
    expect(md).toContain("| T02 | fait | ❌ 1/3 | ✅ 3/3 |")
    expect(md).toContain("| **Cas réussis** | | **1 / 2** | **2 / 2** |")
  })
})
