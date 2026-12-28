import { describe, expect, it } from "vitest"
import { compteur, grouperParStatut, liensAffichables, resumeStatuts } from "@/lib/affichage"
import type { Statut } from "@/lib/schemas"

const ex = (...statuts: Statut[]) => statuts.map((statut) => ({ statut }))

describe("resumeStatuts", () => {
  it("résume sans note ni pourcentage, avec les accords", () => {
    expect(resumeStatuts(ex("prouve", "prouve", "prouve", "prouve", "prouve", "partiel", "absent", "absent"))).toBe(
      "5 prouvées, 1 partielle, 2 absentes",
    )
    expect(resumeStatuts(ex("prouve", "absent"))).toBe("1 prouvée, 1 absente")
    expect(resumeStatuts(ex("partiel", "partiel"))).toBe("2 partielles")
  })

  it("le dit quand aucune exigence n'est trouvée", () => {
    expect(resumeStatuts([])).toBe("Aucune exigence identifiée dans ce texte.")
  })

  it("n'affiche jamais de pourcentage", () => {
    expect(resumeStatuts(ex("prouve", "partiel", "absent"))).not.toMatch(/%|\/\s*\d/)
  })
})

describe("grouperParStatut", () => {
  it("groupe dans l'ordre prouvé, partiel, absent, sans groupe vide", () => {
    const groupes = grouperParStatut(ex("absent", "prouve", "absent"))
    expect(groupes.map((g) => [g.statut, g.exigences.length])).toEqual([
      ["prouve", 1],
      ["absent", 2],
    ])
  })
})

describe("liensAffichables", () => {
  it("ne garde que des adresses https", () => {
    const liens = [
      { id: "a", titre: "A", url: "https://exemple.test/a" },
      { id: "b", titre: "B", url: "javascript:alert(1)" },
      { id: "c", titre: "C", url: "http://exemple.test/c" },
      { id: "d", titre: "D", url: "pas une adresse" },
    ]
    expect(liensAffichables(liens).map((l) => l.id)).toEqual(["a"])
  })
})

describe("compteur", () => {
  it("affiche la longueur et le maximum en français", () => {
    expect(compteur(1234, 8000).replace(/\s/g, " ")).toBe("1 234 / 8 000 caractères")
  })
})
