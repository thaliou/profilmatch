import { describe, expect, it } from "vitest"
import type { Comparaison, Statut } from "@/lib/schemas"
import { analyserProfil } from "@/lib/profil"
import { phraseDeContact, supprimerAdresses, verifierComparaison, verifierReponse } from "@/lib/verification"
import { profilTest } from "./fixtures/profil-test"

/** Vérifie une seule exigence et la renvoie avec le contrôle. */
function verifierUne(statut: Statut, preuves: string[], explication = "Explication.") {
  const comparaison: Comparaison = { langue: "fr", nature: "offre", poste: "", exigences: [{ exigence: "Exigence", statut, preuves, explication }] }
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
    expect(controle).toEqual({ preuvesInconnues: 0, preuvesRetirees: 0, statutsCorriges: 0, adressesSupprimees: 0, intitulesRetires: 0 })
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

describe("phrase de contact", () => {
  const email = "candidate.exemple@ecole.edu.sn"
  const verifier = (reponse: string, issue: "repondu" | "non_trouve" | "refuse", profil = profilTest) =>
    verifierReponse({ langue: "fr", reponse, preuves: [], issue }, profil)

  it("est ajoutée par le serveur à une réponse non_trouve, en français", () => {
    const r = verifier("Le profil ne mentionne pas de permis.", "non_trouve")
    expect(r.reponse).toBe(`Le profil ne mentionne pas de permis. Pour en savoir plus, vous pouvez contacter le candidat : ${email}.`)
    expect(r.corrections).toContain("phrase de contact ajoutée (profil:contact)")
  })

  it("est ajoutée à un refus, dans la langue de la réponse", () => {
    const r = verifier("This question is about his private life, which is not part of the profile.", "refuse")
    expect(r.reponse.endsWith(`To find out more, you can contact the candidate: ${email}.`)).toBe(true)
  })

  it("n'est pas ajoutée à une réponse trouvée", () => {
    expect(verifier("Il parle français et anglais.", "repondu").reponse).toBe("Il parle français et anglais.")
  })

  it("n'est pas ajoutée deux fois si la réponse contient déjà l'e-mail", () => {
    const texte = `Le profil ne le dit pas : écrivez à ${email}.`
    expect(verifier(texte, "non_trouve").reponse).toBe(texte)
  })

  it("n'est pas ajoutée si le profil n'a pas de contact", () => {
    const sansContact = analyserProfil({
      version: 1,
      elements: profilTest.elements.filter((e) => e.id !== "profil:contact"),
    })
    expect(verifier("Le profil ne le dit pas.", "refuse", sansContact).reponse).toBe("Le profil ne le dit pas.")
  })

  it("est en français quand la langue de la réponse est indéterminée", () => {
    expect(phraseDeContact("Non.", profilTest)).toBe(`Pour en savoir plus, vous pouvez contacter le candidat : ${email}.`)
  })
})

describe("intitulé du poste recopié comme exigence", () => {
  const exigence = (libelle: string, statut: Statut = "absent") => ({ exigence: libelle, statut, preuves: [], explication: "." })
  const verifier = (poste: string, libelles: string[]) =>
    verifierComparaison({ langue: "fr", nature: "offre", poste, exigences: libelles.map((l) => exigence(l)) }, profilTest)

  it("retire « SOC analyst intern » quand c'est le poste, et compte le retrait", () => {
    const r = verifier("SOC analyst intern", ["SOC analyst intern", "Wireshark"])
    expect(r.exigences.map((e) => e.exigence)).toEqual(["Wireshark"])
    expect(r.controle.intitulesRetires).toBe(1)
    expect(r.poste).toBe("SOC analyst intern")
  })

  it("garde « Java » même si le poste est « Développeur Java » : ce n'est pas un intitulé", () => {
    const r = verifier("Développeur Java", ["Java"])
    expect(r.exigences.map((e) => e.exigence)).toEqual(["Java"])
    expect(r.controle.intitulesRetires).toBe(0)
  })

  it("garde « Stage de 6 mois » et « Diplôme d'ingénieur », même contenus dans le poste", () => {
    const r = verifier("Stage de 6 mois, diplôme d'ingénieur", ["Stage de 6 mois", "Diplôme d'ingénieur"])
    expect(r.exigences).toHaveLength(2)
    expect(r.controle.intitulesRetires).toBe(0)
  })

  it("retire si le libellé est contenu dans le poste ou l'inverse, après normalisation", () => {
    expect(verifier("Stage – Analyste données (H/F)", ["stage analyste donnees"]).exigences).toHaveLength(0)
    expect(verifier("Data analyst", ["Data analyst intern"]).exigences).toHaveLength(0)
  })

  it("ne retire rien si le poste est vide ou différent", () => {
    expect(verifier("", ["SOC analyst intern"]).exigences).toHaveLength(1)
    expect(verifier("Stage mobile", ["Stage données"]).exigences).toHaveLength(1)
  })

  it("ne modifie aucun autre statut", () => {
    const r = verifierComparaison(
      {
        langue: "fr",
        nature: "offre", poste: "Stage analyste données",
        exigences: [exigence("Stage analyste données", "prouve"), { exigence: "Python", statut: "prouve", preuves: ["projet:meteo"], explication: "." }],
      },
      profilTest,
    )
    expect(r.exigences).toMatchObject([{ exigence: "Python", statut: "prouve", statutPropose: "prouve", corrections: [] }])
    expect(r.controle).toEqual({ preuvesInconnues: 0, preuvesRetirees: 0, statutsCorriges: 0, adressesSupprimees: 0, intitulesRetires: 1 })
  })

  it("supprime une adresse web écrite dans le poste", () => {
    const r = verifier("Stage données, voir https://piege.test/offre", [])
    expect(r.poste).toBe("Stage données, voir")
    expect(r.controle.adressesSupprimees).toBe(1)
  })
})

describe("nature du texte", () => {
  it("transmet la nature choisie par le modèle, sans rien changer aux exigences", () => {
    const r = verifierComparaison(
      { langue: "fr", nature: "autre", poste: "", exigences: [{ exigence: "Python", statut: "prouve", preuves: ["projet:meteo"], explication: "." }] },
      profilTest,
    )
    expect(r.nature).toBe("autre")
    expect(r.exigences).toMatchObject([{ exigence: "Python", statut: "prouve" }])
  })
})
