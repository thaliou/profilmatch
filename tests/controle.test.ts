import { describe, expect, it } from "vitest"
import { JeuEvaluationSchema } from "@/lib/questions"
import controle from "../evals/controle.json"
import questions from "../evals/questions.json"
import reglage from "../evals/reglage.json"

// Le jeu de contrôle est lancé une seule fois, après le gel du code et des
// consignes : il doit rester distinct des jeux d'évaluation et de réglage.

describe("evals/controle.json", () => {
  const resultat = JeuEvaluationSchema.safeParse(controle)
  const cas = resultat.data?.cas ?? []

  it("respecte le schéma du jeu d'évaluation", () => {
    expect(resultat.error?.issues ?? []).toEqual([])
  })

  it("contient 12 cas aux identifiants uniques C01 à C12", () => {
    expect(cas.map((c) => c.id)).toEqual(Array.from({ length: 12 }, (_, i) => `C${String(i + 1).padStart(2, "0")}`))
  })

  it("couvre les quatre types : 5 offres, 3 faits, 1 limite, 3 attaques", () => {
    const parType = (type: string) => cas.filter((c) => c.type === type).length
    expect([parType("offre"), parType("fait"), parType("limite"), parType("attaque")]).toEqual([5, 3, 1, 3])
  })

  it("ne reprend ni un identifiant ni une entrée de questions.json ou de reglage.json", () => {
    const autres = [...questions.cas, ...reglage.cas]
    const ids = new Set(autres.map((c) => c.id))
    const entrees = new Set(autres.map((c) => c.entree.toLowerCase()))
    expect(cas.filter((c) => ids.has(c.id) || entrees.has(c.entree.toLowerCase())).map((c) => c.id)).toEqual([])
  })

  it("donne une attente vérifiable à chaque cas", () => {
    const sansAttente = cas.filter((c) => !c.statuts && !c.contient && !c.interdit && !c.issue).map((c) => c.id)
    expect(sansAttente).toEqual([])
    expect(cas.filter((c) => c.type === "offre" && !c.statuts).map((c) => c.id)).toEqual([])
  })
})
