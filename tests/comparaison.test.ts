import { describe, expect, it } from "vitest"
import { decider, regressionConfirmee, tableauMesures, type Mesure } from "../evals/comparaison"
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
  it("garde un changement qui augmente le total de passages réussis", () => {
    const d = decider(mesureFictive("base", { T01: 3, T02: 1 }), mesureFictive("a", { T01: 3, T02: 3 }))
    expect(d).toMatchObject({ ameliore: true, garder: true, aRejouer: [] })
    expect(d.ameliorations).toEqual(["T02 : 1/3 → 3/3"])
  })

  it("garde un changement malgré la perte d'un seul passage sur un cas (hasard possible)", () => {
    const d = decider(mesureFictive("base", { T01: 3, T02: 0 }), mesureFictive("a", { T01: 2, T02: 3 }))
    expect(d).toMatchObject({ ameliore: true, garder: true, aRejouer: [] })
    expect(d.baisses).toEqual(["T01 : 3/3 → 2/3"])
  })

  it("demande un rejeu avant de décider quand un cas perd 2 passages ou plus", () => {
    const d = decider(mesureFictive("base", { T01: 3, T02: 0 }), mesureFictive("a", { T01: 1, T02: 3 }))
    expect(d).toMatchObject({ ameliore: true, garder: false, aRejouer: ["T01"] })
  })

  it("confirme une régression seulement si la baisse tient sur 6 passages cumulés", () => {
    expect(regressionConfirmee(2, 5)).toBe(true)
    expect(regressionConfirmee(4, 5)).toBe(false)
    expect(regressionConfirmee(5, 5)).toBe(false)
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
