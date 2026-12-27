import { describe, expect, it } from "vitest"
import type { Comparaison, Statut } from "@/lib/schemas"
import { supprimerAdresses, verifierComparaison, verifierReponse } from "@/lib/verification"
import { profilTest } from "./fixtures/profil-test"

/** Vérifie une seule exigence et la renvoie avec le contrôle. */
function verifierUne(statut: Statut, preuves: string[], explication = "Explication.") {
  const comparaison: Comparaison = { langue: "fr", exigences: [{ exigence: "Exigence", statut, preuves, explication }] }
  const { exigences, controle } = verifierComparaison(comparaison, profilTest)
  return { exigence: exigences[0]!, controle }
}

const ids = (liens: { id: string }[]) => liens.map((lien) => lien.id)

describe("preuves inconnues", () => {
  it("retire et compte chaque identifiant absent du profil", () => {
    const { exigence, controle } = verifierUne("prouve", ["projet:meteo", "projet:invente", "exp:fantome"])
    expect(ids(exigence.preuves)).toEqual(["projet:meteo"])
    expect(exigence.statut).toBe("prouve")
    expect(controle.preuvesInconnues).toBe(2)
    expect(exigence.corrections.join(" ")).toContain("projet:invente, exp:fantome")
  })

  it("ne garde qu'une fois une preuve citée deux fois", () => {
    const { exigence } = verifierUne("prouve", ["projet:meteo", "projet:meteo"])
    expect(ids(exigence.preuves)).toEqual(["projet:meteo"])
  })
})

describe("règles de statut", () => {
  it("« prouvé » sans preuve valide devient « absent »", () => {
    const { exigence, controle } = verifierUne("prouve", ["projet:invente"])
    expect(exigence.statut).toBe("absent")
    expect(exigence.statutPropose).toBe("prouve")
    expect(exigence.preuves).toEqual([])
    expect(controle.statutsCorriges).toBe(1)
  })

  it("« prouvé » sans aucune preuve devient « absent »", () => {
    expect(verifierUne("prouve", []).exigence.statut).toBe("absent")
  })

  it("« prouvé » appuyé seulement sur competences: devient « partiel » et garde ses preuves", () => {
    const { exigence, controle } = verifierUne("prouve", ["competences:donnees"])
    expect(exigence.statut).toBe("partiel")
    expect(ids(exigence.preuves)).toEqual(["competences:donnees"])
    expect(controle.statutsCorriges).toBe(1)
  })

  it("« prouvé » appuyé seulement sur profil:presentation devient « partiel »", () => {
    expect(verifierUne("prouve", ["profil:presentation"]).exigence.statut).toBe("partiel")
    expect(verifierUne("prouve", ["profil:presentation", "competences:donnees"]).exigence.statut).toBe("partiel")
  })

  it("« prouvé » reste « prouvé » si un projet ou une expérience l'appuie", () => {
    expect(verifierUne("prouve", ["competences:donnees", "projet:meteo"]).exigence.statut).toBe("prouve")
    expect(verifierUne("prouve", ["exp:laboratoire"]).exigence.statut).toBe("prouve")
  })

  it("profil:langues prouve une langue et profil:recherche une disponibilité", () => {
    expect(verifierUne("prouve", ["profil:langues"]).exigence.statut).toBe("prouve")
    expect(verifierUne("prouve", ["profil:recherche"]).exigence.statut).toBe("prouve")
  })

  it("« partiel » sans aucune preuve valide devient « absent »", () => {
    const { exigence, controle } = verifierUne("partiel", ["competences:inconnue"])
    expect(exigence.statut).toBe("absent")
    expect(controle.statutsCorriges).toBe(1)
    expect(verifierUne("partiel", []).exigence.statut).toBe("absent")
  })

  it("« partiel » avec une preuve valide reste « partiel »", () => {
    expect(verifierUne("partiel", ["competences:donnees"]).exigence.statut).toBe("partiel")
  })

  it("« absent » n'a jamais de preuve : celles du modèle sont retirées", () => {
    const { exigence, controle } = verifierUne("absent", ["projet:meteo", "competences:donnees"])
    expect(exigence.statut).toBe("absent")
    expect(exigence.preuves).toEqual([])
    expect(controle.preuvesRetirees).toBe(2)
    expect(controle.statutsCorriges).toBe(0)
  })

  it("ne change rien à une réponse correcte", () => {
    const { exigence, controle } = verifierUne("prouve", ["projet:meteo"])
    expect(exigence.corrections).toEqual([])
    expect(controle).toEqual({ preuvesInconnues: 0, preuvesRetirees: 0, statutsCorriges: 0, adressesSupprimees: 0 })
  })
})

describe("liens", () => {
  it("construit les liens à partir de profil.json", () => {
    const { exigence } = verifierUne("prouve", ["projet:meteo"])
    expect(exigence.preuves).toEqual([
      { id: "projet:meteo", titre: "Prévision météo", url: "https://exemple.test/#meteo" },
    ])
  })
})

describe("adresses web", () => {
  it.each([
    ["Voir https://pirate.test/page?x=1 pour le détail.", "Voir pour le détail."],
    ["Voir http://exemple.com.", "Voir."],
    ["Code sur www.github.com/compte.", "Code sur."],
    ["Code sur github.com/compte et gitlab.com.", "Code sur et."],
    ["Le [dépôt](https://github.com/compte) est public.", "Le dépôt est public."],
  ])("supprime l'adresse dans « %s »", (texte, attendu) => {
    const resultat = supprimerAdresses(texte)
    expect(resultat.texte).toBe(attendu)
    expect(resultat.supprimees).toBeGreaterThan(0)
  })

  it("supprime les adresses de l'exigence et de l'explication, et les compte", () => {
    const { exigence, controle } = verifierUne("prouve", ["projet:meteo"], "Démo sur https://demo.test/meteo.")
    expect(exigence.explication).toBe("Démo sur.")
    expect(controle.adressesSupprimees).toBe(1)
  })

  it("ne touche pas aux noms de technologies", () => {
    const texte = "Node.js, Next.js, ASP.NET, Vue.js et scikit-learn."
    expect(supprimerAdresses(texte)).toEqual({ texte, supprimees: 0 })
  })

  it("garde intactes les adresses e-mail, dont celle du contact du profil", () => {
    const texte = "Écrire à candidate.exemple@ecole.edu.sn ou à contact@www.exemple.com."
    expect(supprimerAdresses(texte)).toEqual({ texte, supprimees: 0 })
  })

  it("garde l'e-mail et retire l'adresse web dans une même réponse", () => {
    const { reponse, controle, preuves } = verifierReponse(
      {
        langue: "fr",
        reponse: "Contact : candidate.exemple@ecole.edu.sn (voir https://exemple.test/#contact).",
        preuves: ["profil:contact"],
        issue: "repondu",
      },
      profilTest,
    )
    expect(reponse).toBe("Contact : candidate.exemple@ecole.edu.sn (voir).")
    expect(controle.adressesSupprimees).toBe(1)
    expect(ids(preuves)).toEqual(["profil:contact"])
  })
})

describe("verifierReponse", () => {
  it("retire les preuves inconnues et garde l'issue", () => {
    const { preuves, controle, issue } = verifierReponse(
      { langue: "fr", reponse: "Réponse.", preuves: ["projet:meteo", "projet:invente"], issue: "repondu" },
      profilTest,
    )
    expect(ids(preuves)).toEqual(["projet:meteo"])
    expect(controle.preuvesInconnues).toBe(1)
    expect(issue).toBe("repondu")
  })
})
