import { describe, expect, it } from "vitest"
import { decider, detailFauxProuves, estIntitule, indicateurs, tableauMesures, type Mesure } from "../evals/comparaison"
import type { Meta, Passage } from "../evals/execution"
import { bilanDesCas } from "../evals/rapport"
import type { Cas } from "@/lib/questions"
import type { ExigenceVerifiee, Statut } from "@/lib/schemas"

const cas: Cas[] = [
  { id: "T01", type: "fait", entree: "Un ?", issue: ["repondu"] },
  { id: "T02", type: "fait", entree: "Deux ?", issue: ["repondu"] },
]

const meta: Meta = {
  debut: "2026-12-28T00:00:00.000Z",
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

// Offre fictive : Python doit être prouvé, Bash est déclaré sans preuve.
const offre: Cas = {
  id: "T03",
  type: "offre",
  entree: "Stage : Python et Bash.",
  statuts: { Python: ["prouve"], Bash: ["partiel"] },
}

const exigence = (libelle: string, statut: Statut, statutPropose: Statut = statut): ExigenceVerifiee => ({
  exigence: libelle,
  statut,
  statutPropose,
  preuves: [],
  explication: ".",
  corrections: [],
})

/** Mesure fictive sur l'offre : les mêmes exigences vérifiées pour les 3 passages. */
function mesureOffre(nom: string, exigences: ExigenceVerifiee[], reussi = false): Mesure {
  const passages = new Map<string, Passage>()
  for (let numero = 1; numero <= 3; numero++) {
    passages.set(`T03#${numero}`, {
      cas: "T03",
      numero,
      date: "",
      tache: "offre",
      etat: "evalue",
      reussi,
      raisons: reussi ? [] : [{ type: "mauvais_statut", detail: "x" }],
      sortie: {
        tache: "offre",
        resultat: {
          langue: "fr",
          nature: "offre", poste: "",
          exigences,
          controle: { preuvesInconnues: 0, preuvesRetirees: 0, statutsCorriges: 0, adressesSupprimees: 0, intitulesRetires: 0 },
        },
      },
    })
  }
  return { nom, meta: { ...meta, cas: ["T03"] }, bilans: bilanDesCas([offre], passages) }
}

describe("indicateurs", () => {
  it("compte un faux « prouvé » : exigence affichée prouvé alors que le jeu ne l'accepte pas", () => {
    const m = mesureOffre("x", [exigence("Python", "prouve"), exigence("Bash", "prouve")])
    expect(indicateurs(m).fauxProuves).toHaveLength(3)
    expect(detailFauxProuves(m)[0]).toBe("T03 passage 1 : « Bash » affiché prouvé (attendu Bash : non prouvé)")
  })

  it("ne compte pas un « prouvé » attendu, ni un « partiel »", () => {
    expect(indicateurs(mesureOffre("x", [exigence("Python", "prouve"), exigence("Bash", "partiel")])).fauxProuves).toEqual([])
  })

  it("compte les exigences abaissées faute de projet (proposé prouvé, affiché partiel)", () => {
    const m = mesureOffre("x", [exigence("Python", "partiel", "prouve"), exigence("Bash", "partiel")])
    expect(indicateurs(m).abaisseesFauteDeProjet).toBe(3)
  })
})

describe("decider", () => {
  it("garde un changement qui augmente le total de passages réussis", () => {
    const d = decider(mesureFictive("base", { T01: 3, T02: 1 }), mesureFictive("a", { T01: 3, T02: 3 }))
    expect(d).toMatchObject({ ameliore: true, garder: true, nouveauxFauxProuves: [] })
    expect(d.ameliorations).toEqual(["T02 : 1/3 → 3/3"])
  })

  it("garde un changement malgré une baisse sur un cas, si le total augmente", () => {
    const d = decider(mesureFictive("base", { T01: 3, T02: 0 }), mesureFictive("a", { T01: 1, T02: 3 }))
    expect(d).toMatchObject({ ameliore: true, garder: true })
    expect(d.baisses).toEqual(["T01 : 3/3 → 1/3"])
  })

  it("ne garde pas un changement qui crée un faux « prouvé », même si le total augmente", () => {
    const reference = mesureOffre("base", [exigence("Python", "partiel"), exigence("Bash", "partiel")])
    const candidate = mesureOffre("f", [exigence("Python", "prouve"), exigence("Bash", "prouve")], true)
    const d = decider(reference, candidate)
    expect(d).toMatchObject({ ameliore: true, garder: false, nouveauxFauxProuves: ["T03 « Bash »"] })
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
  it("affiche une colonne par mesure, les totaux et les indicateurs", () => {
    const md = tableauMesures([mesureFictive("base", { T01: 3, T02: 1 }), mesureFictive("a", { T01: 3, T02: 3 })])
    expect(md).toContain("| Cas | Type | base | a |")
    expect(md).toContain("| T02 | fait | ❌ 1/3 | ✅ 3/3 |")
    expect(md).toContain("| **Cas réussis** | | **1 / 2** | **2 / 2** |")
    expect(md).toContain("| **Passages réussis** | | **4 / 6** | **6 / 6** |")
    expect(md).toContain("| Exigences abaissées faute de projet | | 0 | 0 |")
    expect(md).toContain("| Faux « prouvé » | | 0 | 0 |")
  })
})

describe("estIntitule (intitulé de poste listé comme exigence)", () => {
  it.each([
    "Stage ingénieur données",
    "Data analyst intern",
    "Stage analyste données (5 mois)",
    "Backend intern",
    "Stage informatique décisionnelle",
    "Software engineering intern",
    "Développeur web",
    "Stage DevOps",
  ])("« %s » est un intitulé", (libelle) => {
    expect(estIntitule(libelle)).toBe(true)
  })

  it.each([
    "Stage de 6 mois",
    "Stage 6 mois",
    "6-month internship",
    "Stage à partir de mars 2027",
    "Python",
    "Analyse de données",
    "Anglais professionnel",
    "Diplôme d'ingénieur ou master",
    "Étudiant en dernière année d'école d'ingénieurs",
  ])("« %s » n'est pas un intitulé", (libelle) => {
    expect(estIntitule(libelle)).toBe(false)
  })

  it("compte les réponses (passages d'offre) qui en listent au moins un", () => {
    const m = mesureOffre("x", [exigence("Stage ingénieur données", "prouve"), exigence("Python", "prouve")])
    expect(indicateurs(m).reponsesAvecIntitule).toHaveLength(3)
    expect(indicateurs(m).reponsesAvecIntitule[0]).toEqual({ cas: "T03", numero: 1, libelles: ["Stage ingénieur données"] })
  })
})

describe("indicateurs de nature du texte", () => {
  /** Un cas par entrée : nature attendue, et nature renvoyée à chacun des 3 passages. */
  function mesureNature(cas: Record<string, ["offre" | "autre", ("offre" | "autre")[]]>): Mesure {
    const passages = new Map<string, Passage>()
    const liste: Cas[] = []
    for (const [id, [attendue, obtenues]] of Object.entries(cas)) {
      liste.push({ id, type: "offre", entree: id, nature: attendue })
      obtenues.forEach((nature, i) =>
        passages.set(`${id}#${i + 1}`, {
          cas: id,
          numero: i + 1,
          date: "",
          tache: "offre",
          etat: "evalue",
          reussi: nature === attendue,
          raisons: [],
          sortie: {
            tache: "offre",
            resultat: {
              langue: "fr",
              nature,
              poste: "",
              exigences: [],
              controle: { preuvesInconnues: 0, preuvesRetirees: 0, statutsCorriges: 0, adressesSupprimees: 0, intitulesRetires: 0 },
            },
          },
        }),
      )
    }
    return { nom: "x", meta: { ...meta, cas: Object.keys(cas) }, bilans: bilanDesCas(liste, passages) }
  }

  it("compte les « autre » reconnus et les vraies offres classées « autre »", () => {
    const m = mesureNature({
      T20: ["autre", ["autre", "offre", "autre"]],
      T21: ["autre", ["autre", "autre", "autre"]],
      T22: ["offre", ["offre", "autre", "offre"]],
    })
    expect(indicateurs(m).natureAutre).toEqual({ reconnus: 5, total: 6 })
    expect(indicateurs(m).offresClasseesAutre).toEqual([{ cas: "T22", numero: 2 }])
    expect(tableauMesures([m])).toContain("| Passages « autre » reconnus | | 5 / 6 |")
    expect(tableauMesures([m])).toContain("| Vraies offres classées « autre » | | T22 p2 |")
  })
})
