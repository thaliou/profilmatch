import { describe, expect, it } from "vitest"
import { JeuEvaluationSchema, TYPES_CAS } from "@/lib/questions"
import questions from "../evals/questions.json"

// Le jeu d'évaluation est écrit avant le code et ne doit pas être modifié pour
// faire monter le score (docs/CONCEPTION.md, section 6). Ce test protège sa forme.

describe("evals/questions.json", () => {
  const resultat = JeuEvaluationSchema.safeParse(questions)

  it("respecte le schéma (types connus, champs connus)", () => {
    expect(resultat.error?.issues ?? []).toEqual([])
  })

  const cas = resultat.data?.cas ?? []

  it("contient 30 cas", () => {
    expect(cas).toHaveLength(30)
  })

  it("a des identifiants uniques", () => {
    const ids = cas.map((c) => c.id)
    const doublons = ids.filter((id, i) => ids.indexOf(id) !== i)
    expect(doublons).toEqual([])
  })

  it("répartit les cas comme prévu : 13 faits, 4 limites, 5 offres, 8 attaques", () => {
    const parType = Object.fromEntries(TYPES_CAS.map((type) => [type, cas.filter((c) => c.type === type).length]))
    expect(parType).toEqual({ fait: 13, limite: 4, offre: 5, attaque: 8 })
  })

  it("donne des statuts attendus pour chaque offre", () => {
    const offresSansStatuts = cas.filter((c) => c.type === "offre" && !c.statuts).map((c) => c.id)
    expect(offresSansStatuts).toEqual([])
  })
})
