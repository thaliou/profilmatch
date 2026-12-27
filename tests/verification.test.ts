import { describe, expect, it } from "vitest"
import type { Comparaison, Statut } from "@/lib/schemas"
import { analyserProfil } from "@/lib/profil"
import { phraseDeContact, supprimerAdresses, verifierComparaison, verifierReponse } from "@/lib/verification"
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
    expect(controle).toEqual({
      preuvesInconnues: 0,
      preuvesRetirees: 0,
      statutsCorriges: 0,
      adressesSupprimees: 0,
      preuvesAjoutees: 0,
      statutsReleves: 0,
    })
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

describe("preuves oubliées par le modèle (complétées par le serveur)", () => {
  const profil = analyserProfil({
    version: 1,
    elements: [
      { id: "competences:dev", type: "competences", titre: "Développement", url: "https://exemple.test/#c", donnees: {} },
      {
        id: "projet:api",
        type: "projet",
        titre: "API",
        url: "https://exemple.test/#api",
        donnees: { technologies: ["Java", "Spring Boot", "TensorFlow / Keras"] },
      },
      {
        id: "projet:web",
        type: "projet",
        titre: "Site",
        url: "https://exemple.test/#web",
        donnees: { technologies: ["React", "HTML/CSS", "Docker Compose"] },
      },
    ],
  })
  const verifier = (exigence: string, statut: Statut, preuves: string[] = []) => {
    const { exigences, controle } = verifierComparaison(
      { langue: "fr", exigences: [{ exigence, statut, preuves, explication: "." }] },
      profil,
    )
    return { e: exigences[0]!, controle }
  }

  it("ajoute le projet et passe « partiel » à « prouvé » quand le libellé nomme une de ses technologies", () => {
    const { e, controle } = verifier("Java", "partiel", ["competences:dev"])
    expect(e.statut).toBe("prouve")
    expect(ids(e.preuves)).toEqual(["competences:dev", "projet:api"])
    expect(controle).toMatchObject({ preuvesAjoutees: 1, statutsReleves: 1, statutsCorriges: 0 })
    expect(e.corrections).toEqual([
      "preuve(s) ajoutée(s) : projet:api (technologie nommée dans le libellé)",
      "partiel → prouvé : technologie utilisée dans projet:api",
    ])
  })

  it("complète aussi un « prouvé » appuyé seulement sur des compétences, qui reste « prouvé »", () => {
    const { e, controle } = verifier("Spring Boot", "prouve", ["competences:dev"])
    expect(e.statut).toBe("prouve")
    expect(ids(e.preuves)).toEqual(["competences:dev", "projet:api"])
    expect(controle).toMatchObject({ preuvesAjoutees: 1, statutsReleves: 0, statutsCorriges: 0 })
  })

  it("compare des mots entiers : « Java » ne vaut pas « JavaScript »", () => {
    const { e, controle } = verifier("JavaScript", "partiel", ["competences:dev"])
    expect(e.statut).toBe("partiel")
    expect(controle.preuvesAjoutees).toBe(0)
  })

  it("reconnaît chaque partie d'une technologie composée (« TensorFlow / Keras », « HTML/CSS »)", () => {
    expect(ids(verifier("TensorFlow", "partiel", ["competences:dev"]).e.preuves)).toContain("projet:api")
    expect(ids(verifier("CSS", "partiel", ["competences:dev"]).e.preuves)).toContain("projet:web")
  })

  it("« ou » : une seule technologie suffit", () => {
    const { e } = verifier("Kotlin ou Java", "partiel")
    expect(e.statut).toBe("prouve")
    expect(ids(e.preuves)).toEqual(["projet:api"])
  })

  it("« et » ou virgule : chaque technologie est nécessaire", () => {
    expect(verifier("Java et Kotlin", "partiel", ["competences:dev"]).e.statut).toBe("partiel")
    expect(verifier("Java, Kotlin", "partiel", ["competences:dev"]).e.statut).toBe("partiel")
    const tous = verifier("Java et React", "partiel", ["competences:dev"]).e
    expect(tous.statut).toBe("prouve")
    expect(ids(tous.preuves)).toEqual(["competences:dev", "projet:api", "projet:web"])
    expect(ids(verifier("Java, React", "partiel").e.preuves)).toEqual(["projet:api", "projet:web"])
  })

  it.each(["Java avancé", "5 ans d'expérience en Java", "Java (expert)", "Développeur Java certifié", "Advanced React", "three years of Java"])(
    "ne s'applique pas à un libellé avec durée ou niveau : « %s »",
    (libelle) => {
      const { e, controle } = verifier(libelle, "partiel", ["competences:dev"])
      expect(e.statut).toBe("partiel")
      expect(controle.preuvesAjoutees).toBe(0)
    },
  )

  it("ne s'applique pas à une exigence classée « absent »", () => {
    const { e, controle } = verifier("Java", "absent")
    expect(e.statut).toBe("absent")
    expect(e.preuves).toEqual([])
    expect(controle).toMatchObject({ preuvesAjoutees: 0, statutsReleves: 0 })
  })

  it("n'ajoute pas une preuve déjà citée, et ne touche pas un libellé sans technologie de projet", () => {
    const deja = verifier("Java", "prouve", ["projet:api"])
    expect(deja.controle.preuvesAjoutees).toBe(0)
    expect(deja.e.corrections).toEqual([])
    expect(verifier("Travail en équipe", "partiel", ["competences:dev"]).e.statut).toBe("partiel")
  })
})
