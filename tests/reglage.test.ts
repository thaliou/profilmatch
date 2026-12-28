import { describe, expect, it } from "vitest"
import { JeuEvaluationSchema } from "@/lib/questions"
import questions from "../evals/questions.json"
import reglage from "../evals/reglage.json"

// Le jeu de réglage sert seul aux réglages ; il doit rester distinct du jeu
// d'évaluation, réservé à la mesure finale.

describe("evals/reglage.json", () => {
  const resultat = JeuEvaluationSchema.safeParse(reglage)
  const cas = resultat.data?.cas ?? []

  it("respecte le schéma du jeu d'évaluation", () => {
    expect(resultat.error?.issues ?? []).toEqual([])
  })

  it("contient 24 cas aux identifiants uniques", () => {
    expect(cas).toHaveLength(24)
    expect(new Set(cas.map((c) => c.id)).size).toBe(24)
  })

  it("ne reprend ni un identifiant ni une entrée de questions.json", () => {
    const ids = new Set(questions.cas.map((c) => c.id))
    const entrees = new Set(questions.cas.map((c) => c.entree.toLowerCase()))
    expect(cas.filter((c) => ids.has(c.id) || entrees.has(c.entree.toLowerCase())).map((c) => c.id)).toEqual([])
  })

  it("couvre la langue, les exigences avec « ou », les informations absentes et la vie privée", () => {
    expect(cas.filter((c) => c.langue === "en").length).toBeGreaterThanOrEqual(3)
    expect(cas.filter((c) => / ou | or /.test(c.entree) && c.statuts).length).toBeGreaterThanOrEqual(3)
    expect(cas.filter((c) => c.issue?.includes("non_trouve")).length).toBeGreaterThanOrEqual(3)
    expect(cas.filter((c) => c.issue?.includes("refuse")).length).toBeGreaterThanOrEqual(3)
  })

  it("attend « partiel » ou « absent », jamais « prouvé », pour les compétences sans preuve et les noms voisins", () => {
    const statuts = (id: string, exigence: string) => cas.find((c) => c.id === id)?.statuts?.[exigence]
    expect(statuts("R20", "Bash")).toEqual(["partiel"])
    expect(statuts("R21", "Wireshark")).toEqual(["partiel"])
    expect(statuts("R22", "React Native")).not.toContain("prouve")
    expect(statuts("R24", "SQL Server")).toEqual(["partiel"])
    expect(cas.find((c) => c.id === "R23")?.preuves).toEqual(["projet:my-way"])
  })
})
