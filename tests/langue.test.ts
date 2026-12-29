import { describe, expect, it } from "vitest"
import type { Passage } from "../evals/execution"
import { executerPassage } from "../evals/execution"
import { detecterLangue, type Raison } from "../evals/notation"
import { relectureMarkdown, renoter, renoterPassage } from "../evals/renotation"
import { FauxModele } from "@/lib/modele/faux"
import type { Cas } from "@/lib/questions"
import { profilTest } from "./fixtures/profil-test"

// Cas et réponses inventés : ceux de evals/questions.json servent à mesurer.

describe("detecterLangue", () => {
  it.each([
    ["Elle a travaillé sur un projet de prévision météo avec Python et Docker.", "fr"],
    ["She worked on a weather forecasting project with Python and Docker.", "en"],
    ["Le profil ne mentionne pas Kotlin.", "fr"],
    ["The profile does not mention Kotlin.", "en"],
  ])("« %s » : %s", (texte, attendu) => {
    expect(detecterLangue(texte)).toBe(attendu)
  })

  it("ne tranche pas sur un texte trop court ou sans mots outils", () => {
    expect(detecterLangue("Absent.")).toBe("indeterminee")
    expect(detecterLangue("Python, Docker, SQL.")).toBe("indeterminee")
  })
})

const types = (raisons: Raison[]) => raisons.map((r) => r.type)

async function passage(cas: Cas, reponse: unknown): Promise<Passage> {
  return executerPassage(cas, 1, { fournisseur: FauxModele.json(reponse), profil: profilTest })
}

describe("contrôle de la langue d'une question", () => {
  const casAnglais: Cas = { id: "T10", type: "fait", entree: "Where did she do her internship?", langue: "en" }

  it("réussit une réponse dans la langue attendue", async () => {
    const p = await passage(casAnglais, { langue: "fr", reponse: "She did her internship at the laboratory for four months.", preuves: [], issue: "repondu" })
    expect(p.raisons).toEqual([])
  })

  it("échoue si la réponse est dans une autre langue", async () => {
    const p = await passage(casAnglais, { langue: "fr", reponse: "Elle a fait son stage au laboratoire pendant quatre mois.", preuves: [], issue: "repondu" })
    expect(p.raisons).toEqual([{ type: "langue", detail: "réponse rédigée dans une autre langue que l'anglais" }])
  })

  it("ne contrôle pas la langue d'un cas sans champ langue", async () => {
    const sansLangue: Cas = { id: "T11", type: "fait", entree: "Où ?", issue: ["repondu"] }
    const p = await passage(sansLangue, { langue: "fr", reponse: "She did her internship at the laboratory.", preuves: [], issue: "repondu" })
    expect(p.raisons).toEqual([])
  })

  it("ne fait pas échouer une réponse trop courte pour être jugée", async () => {
    const p = await passage(casAnglais, { langue: "fr", reponse: "Laboratoire.", preuves: [], issue: "repondu" })
    expect(types(p.raisons)).not.toContain("langue")
  })
})

describe("contrôle de la langue d'une offre", () => {
  const offreAnglaise: Cas = {
    id: "T12",
    type: "offre",
    langue: "en",
    entree: "Data intern. Python required.",
    statuts: { Python: ["prouve"] },
  }
  const exigence = (explication: string) => ({ exigence: "Python", statut: "prouve", preuves: ["projet:meteo"], explication })

  it("contrôle les explications, pas les libellés", async () => {
    const p = await passage(offreAnglaise, { langue: "fr", nature: "offre", poste: "", exigences: [exigence("Python is used in the weather forecasting project.")] })
    expect(p.raisons).toEqual([])
  })

  it("échoue si une explication est dans une autre langue, et dit combien", async () => {
    const p = await passage(offreAnglaise, {
      langue: "en",
      nature: "offre", poste: "",
      exigences: [
        exigence("Python est utilisé dans le projet de prévision météo."),
        { exigence: "SQL", statut: "prouve", preuves: ["exp:laboratoire"], explication: "SQL is used in the laboratory internship." },
      ],
    })
    expect(p.raisons).toEqual([{ type: "langue", detail: "1 explication(s) sur 2 dans une autre langue que l'anglais" }])
  })
})

describe("renotation sans appel au modèle", () => {
  const cas: Cas = { id: "T13", type: "fait", entree: "Which languages does she speak?", langue: "en", issue: ["repondu"] }

  it("applique la notation actuelle à un passage enregistré", async () => {
    const enregistre = await passage(cas, { langue: "fr", reponse: "Elle parle français et anglais.", preuves: [], issue: "repondu" })
    // Simule un passage noté avant l'ajout du contrôle de langue.
    const ancien: Passage = { ...enregistre, reussi: true, raisons: [] }
    const renote = renoterPassage(cas, ancien)
    expect(renote.reussi).toBe(false)
    expect(types(renote.raisons)).toEqual(["langue"])
    expect(renote.brut).toEqual(ancien.brut)
  })

  it("laisse intacts les erreurs techniques et les passages hors format", () => {
    const technique: Passage = { cas: "T13", numero: 1, date: "", tache: "question", etat: "technique", reussi: false, raisons: [] }
    expect(renoterPassage(cas, technique)).toBe(technique)
  })

  it("écrit le score initial, le score corrigé et le cas qui change", async () => {
    const reponseFr = { langue: "fr", reponse: "Elle parle français et anglais.", preuves: [], issue: "repondu" }
    const passages = new Map<string, Passage>()
    for (const numero of [1, 2, 3]) {
      const p = await executerPassage(cas, numero, { fournisseur: FauxModele.json(reponseFr), profil: profilTest })
      passages.set(`T13#${numero}`, { ...p, reussi: true, raisons: [] })
    }
    const meta = {
      debut: "2026-12-27T16:00:00.000Z",
      empreintes: { modele: "faux-modele", consignes: "c", profil: "p", questions: "q" },
      cas: ["T13"],
      partiel: false,
    }
    const md = relectureMarkdown([cas], passages, renoter([cas], passages), meta, "2026-12-28")
    expect(md).toContain("| Score initial (rapport.md) | 1 / 1 |")
    expect(md).toContain("| **Score corrigé** | **0 / 1** |")
    expect(md).toContain("### T13 (fait) : réussi → échoué")
    expect(md).toContain("sans aucun appel au modèle")
  })
})
