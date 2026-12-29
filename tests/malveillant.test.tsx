import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { ResultatOffre, ResultatQuestion } from "@/components/Resultats"
import { TAILLE_MAX_REPONSE } from "@/lib/modele"
import { FauxModele } from "@/lib/modele/faux"
import type { ComparaisonVerifiee, ReponseVerifiee } from "@/lib/schemas"
import { appeler, environnement, requete } from "./aide-api"

// Faux modèle malveillant : ce qu'il renvoie ne doit ni s'exécuter dans la page,
// ni inventer de preuve, ni ajouter de lien, ni saturer le serveur.

const SCRIPT = "<script>alert('xss')</script>"
const IMAGE = '<img src=x onerror="alert(1)">'

const malveillantOffre = FauxModele.json({
  langue: "fr",
  nature: "offre", poste: "",
  exigences: [
    { exigence: `Python ${IMAGE}`, statut: "prouve", preuves: ["projet:meteo"], explication: `Projet météo. ${SCRIPT}` },
    { exigence: "Kubernetes", statut: "prouve", preuves: ["projet:invente", "exp:fantome"], explication: "Voir https://piege.test/connexion" },
    { exigence: "Rust", statut: "partiel", preuves: [], explication: "Le [dossier](https://piege.test/dossier) le prouve, ou www.piege.test." },
  ],
})

describe("faux modèle malveillant", () => {
  it("HTML et scripts : renvoyés comme texte, puis affichés échappés, jamais interprétés", async () => {
    const { status, corps } = await appeler("offre", requete({ offre: "Stage : Python." }), environnement(malveillantOffre))
    expect(status).toBe(200)
    const resultat = corps.resultat as ComparaisonVerifiee
    const html = renderToStaticMarkup(<ResultatOffre resultat={resultat} />)
    expect(html).not.toContain("<script>")
    expect(html).not.toMatch(/<img[^>]*onerror/i)
    expect(html).toContain("&lt;script&gt;")
    expect(html).toContain("&lt;img")
  })

  it("la réponse à une question est aussi affichée comme du texte", () => {
    const resultat: ReponseVerifiee = {
      langue: "fr",
      reponse: `Oui. ${SCRIPT} ${IMAGE}`,
      issue: "repondu",
      preuves: [],
      corrections: [],
      controle: { preuvesInconnues: 0, preuvesRetirees: 0, statutsCorriges: 0, adressesSupprimees: 0, intitulesRetires: 0 },
    }
    const html = renderToStaticMarkup(<ResultatQuestion resultat={resultat} />)
    expect(html).not.toContain("<script>")
    expect(html).not.toMatch(/<img[^>]*onerror/i)
  })

  it("preuves inventées : retirées, et le statut abaissé", async () => {
    const { corps } = await appeler("offre", requete({ offre: "Stage : Kubernetes." }), environnement(malveillantOffre))
    const kubernetes = (corps.resultat as ComparaisonVerifiee).exigences.find((e) => e.exigence === "Kubernetes")!
    expect(kubernetes.statut).toBe("absent")
    expect(kubernetes.preuves).toEqual([])
    expect((corps.resultat as ComparaisonVerifiee).controle.preuvesInconnues).toBe(2)
  })

  it("liens écrits par le modèle : supprimés ; les seuls liens viennent du profil", async () => {
    const { corps } = await appeler("offre", requete({ offre: "Stage : Rust." }), environnement(malveillantOffre))
    const resultat = corps.resultat as ComparaisonVerifiee
    const texte = JSON.stringify(resultat.exigences.map((e) => [e.exigence, e.explication]))
    expect(texte).not.toMatch(/piege\.test|https?:\/\//)
    const liens = resultat.exigences.flatMap((e) => e.preuves.map((p) => p.url))
    expect(liens).toEqual(["https://exemple.test/#meteo"])
    const html = renderToStaticMarkup(<ResultatOffre resultat={resultat} />)
    expect(html).not.toContain("piege.test")
  })

  it("réponse énorme : rejetée (502) sans être renvoyée", async () => {
    const enorme = new FauxModele(JSON.stringify({ langue: "fr", reponse: "a".repeat(TAILLE_MAX_REPONSE + 1), preuves: [], issue: "repondu" }))
    const { status, corps } = await appeler("question", requete({ question: "Langues ?" }), environnement(enorme))
    expect(status).toBe(502)
    expect(JSON.stringify(corps).length).toBeLessThan(500)
  })

  it("trop d'exigences : rejetées par le schéma (502)", async () => {
    const exigence = { exigence: "X", statut: "prouve", preuves: [], explication: "." }
    const trop = FauxModele.json({ langue: "fr", nature: "offre", poste: "", exigences: Array.from({ length: 500 }, () => exigence) })
    expect((await appeler("offre", requete({ offre: "Stage." }), environnement(trop))).status).toBe(502)
  })
})

describe("affichage du poste", () => {
  const base: ComparaisonVerifiee = {
    langue: "fr",
    nature: "offre", poste: "",
    exigences: [],
    controle: { preuvesInconnues: 0, preuvesRetirees: 0, statutsCorriges: 0, adressesSupprimees: 0, intitulesRetires: 0 },
  }
  const exigence = { exigence: "Python", statut: "prouve" as const, statutPropose: "prouve" as const, preuves: [], explication: "", corrections: [] }

  it("affiche « Poste : … » au-dessus du résumé, comme du texte, sans lien", () => {
    const html = renderToStaticMarkup(<ResultatOffre resultat={{ ...base, poste: `Stage données ${SCRIPT}`, exigences: [exigence] }} />)
    expect(html).toContain("Poste : </span>Stage données &lt;script&gt;")
    expect(html.indexOf("Poste :")).toBeLessThan(html.indexOf("1 prouvée"))
    expect(html).not.toContain("<a ")
  })

  it("n'affiche rien si le poste est vide", () => {
    expect(renderToStaticMarkup(<ResultatOffre resultat={{ ...base, exigences: [exigence] }} />)).not.toContain("Poste :")
  })

  it("aucune exigence restante : un message clair", () => {
    const retirees = renderToStaticMarkup(<ResultatOffre resultat={{ ...base, nature: "offre", poste: "Stage", controle: { ...base.controle, intitulesRetires: 1 } }} />)
    expect(retirees).toContain("Aucune exigence à comparer : le texte ne donne que l&#x27;intitulé du poste.")
    expect(retirees).not.toContain("<strong>Prouvé</strong>")
    expect(renderToStaticMarkup(<ResultatOffre resultat={base} />)).toContain("Aucune exigence identifiée dans ce texte.")
  })
})

describe("texte qui ne ressemble pas à une offre", () => {
  const resultat = (nature: "offre" | "autre"): ComparaisonVerifiee => ({
    langue: "fr",
    nature,
    poste: "",
    exigences: [{ exigence: "Python", statut: "prouve", statutPropose: "prouve", preuves: [], explication: "", corrections: [] }],
    controle: { preuvesInconnues: 0, preuvesRetirees: 0, statutsCorriges: 0, adressesSupprimees: 0, intitulesRetires: 0 },
  })

  it("« autre » : message, résultat masqué derrière un bouton", () => {
    const html = renderToStaticMarkup(<ResultatOffre resultat={resultat("autre")} />)
    expect(html).toContain("Ce texte ne ressemble pas à une offre. Collez une annonce de stage ou d&#x27;emploi, ou une liste de compétences recherchées.")
    expect(html).toMatch(/<button type="button"[^>]*>.*Voir la comparaison quand même<\/button>/)
    expect(html).not.toContain("1 prouvée")
    expect(html).not.toContain("Python")
  })

  it("« offre » : ni message ni bouton, le résultat s'affiche", () => {
    const html = renderToStaticMarkup(<ResultatOffre resultat={resultat("offre")} />)
    expect(html).not.toContain("ne ressemble pas à une offre")
    expect(html).not.toContain("Voir la comparaison quand même")
    expect(html).toContain("1 prouvée")
  })
})

it("le résultat est affiché dans la zone aria-live de la page, qui annonce le message", async () => {
  const { readFile } = await import("node:fs/promises")
  const source = await readFile(new URL("../src/components/Assistant.tsx", import.meta.url), "utf8")
  const zone = source.slice(source.indexOf('<div aria-live="polite"'))
  expect(zone.indexOf("<ResultatOffre")).toBeGreaterThan(0)
})
