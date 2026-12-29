import { afterEach, describe, expect, it, vi } from "vitest"
import { modeDemonstration } from "@/lib/api"
import { ModeleError } from "@/lib/modele"
import { fournisseurDemo } from "@/lib/modele/demo"
import { FauxModele } from "@/lib/modele/faux"
import { ProfilError } from "@/lib/profil"
import { appeler, capturerConsole, environnement, requete } from "./aide-api"
import { profilTest } from "./fixtures/profil-test"

// Tests de l'API sans réseau ni IA : faux modèle, profil de test et stockage en
// mémoire injectés.

const REPONSE_OFFRE = {
  langue: "fr",
  nature: "offre", poste: "",
  exigences: [
    { exigence: "Python", statut: "prouve", preuves: ["projet:meteo"], explication: "Projet météo." },
    { exigence: "Kotlin", statut: "absent", preuves: [], explication: "Absent du profil." },
  ],
}
const REPONSE_QUESTION = { langue: "fr", reponse: "Elle parle français et anglais.", preuves: ["profil:langues"], issue: "repondu" }

afterEach(() => {
  vi.restoreAllMocks()
})

describe("POST /api/offre", () => {
  it("renvoie le résultat vérifié, sans la réponse brute du modèle", async () => {
    const env = environnement(FauxModele.json(REPONSE_OFFRE))
    const { status, corps, entetes } = await appeler("offre", requete({ offre: "Stage : Python, Kotlin." }), env)
    expect(status).toBe(200)
    expect(corps.demonstration).toBe(false)
    const resultat = corps.resultat as { exigences: { statut: string; preuves: { url: string }[] }[] }
    expect(resultat.exigences.map((e) => e.statut)).toEqual(["prouve", "absent"])
    expect(resultat.exigences[0]!.preuves[0]!.url).toBe("https://exemple.test/#meteo")
    expect(corps).not.toHaveProperty("brut")
    expect(entetes.get("cache-control")).toBe("no-store")
  })

  it("refuse une offre vide ou trop longue, avec un message clair", async () => {
    const env = environnement(FauxModele.json(REPONSE_OFFRE))
    expect((await appeler("offre", requete({ offre: "   " }), env)).corps.erreur).toBe("L'offre est vide.")
    const long = await appeler("offre", requete({ offre: "a".repeat(8_001) }), env)
    expect(long.status).toBe(400)
    expect(long.corps.erreur).toMatch(/dépasse 8000 caractères/)
  })

  it.each([
    ["JSON invalide", { brut: "{offre:" }],
    ["champ manquant", { brut: JSON.stringify({ texte: "Python" }) }],
    ["champ inattendu", { brut: JSON.stringify({ offre: "Python", autre: 1 }) }],
    ["mauvais type", { brut: JSON.stringify({ offre: 42 }) }],
  ])("refuse une requête invalide : %s", async (_, options) => {
    const r = await appeler("offre", requete(undefined, options), environnement(FauxModele.json(REPONSE_OFFRE)))
    expect(r.status).toBe(400)
    expect(r.corps.erreur).toBe("Requête invalide.")
  })
})

describe("POST /api/question", () => {
  it("renvoie la réponse vérifiée", async () => {
    const { status, corps } = await appeler("question", requete({ question: "Quelles langues ?" }), environnement(FauxModele.json(REPONSE_QUESTION)))
    expect(status).toBe(200)
    expect((corps.resultat as { reponse: string }).reponse).toBe("Elle parle français et anglais.")
  })

  it("refuse une question de plus de 500 caractères", async () => {
    const { status, corps } = await appeler("question", requete({ question: "a".repeat(501) }), environnement(FauxModele.json(REPONSE_QUESTION)))
    expect(status).toBe(400)
    expect(corps.erreur).toMatch(/dépasse 500 caractères/)
  })
})

describe("erreurs du service, sans détail technique", () => {
  it.each([
    ["quota (429)", new ModeleError("http", "Gemini a répondu HTTP 429 : Rate limit exceeded (clé AIza…)", 429), 503, /très demandé/],
    ["délai dépassé", new ModeleError("delai", "Le modèle n'a pas répondu en 30 s."), 504, /pas répondu à temps/],
    ["panne réseau", new ModeleError("reseau", "Impossible de joindre l'API Gemini : fetch failed"), 502, /momentanément indisponible/],
    ["panne HTTP 500", new ModeleError("http", "Gemini a répondu HTTP 500", 500), 502, /momentanément indisponible/],
    ["réponse hors format", new ModeleError("reponse_invalide", "JSON invalide"), 502, /pas pu être vérifiée/],
    ["service non configuré", new ModeleError("configuration", "La variable MODELE n'est pas définie"), 503, /pas encore ouvert/],
  ])("%s", async (_, panne, status, message) => {
    const r = await appeler("offre", requete({ offre: "Python" }), environnement(new FauxModele(panne)))
    expect(r.status).toBe(status)
    expect(r.corps.erreur).toMatch(message)
    expect(JSON.stringify(r.corps)).not.toMatch(/Gemini|HTTP|AIza|fetch|MODELE|JSON/)
  })

  it("profil indisponible", async () => {
    const env = environnement(FauxModele.json(REPONSE_OFFRE), {
      profil: async () => {
        throw new ProfilError("profil.json est introuvable : https://… répond HTTP 404.")
      },
    })
    const r = await appeler("offre", requete({ offre: "Python" }), env)
    expect(r.status).toBe(503)
    expect(r.corps.erreur).toMatch(/profil est momentanément indisponible/)
  })
})

describe("suivi", () => {
  it("journalise durée, jetons, coût estimé et code, une ligne par demande", async () => {
    const modele = new FauxModele(JSON.stringify(REPONSE_OFFRE), { usage: { entree: 5000, sortie: 600, reflexion: 0 }, nom: "gemini-3.5-flash-lite" })
    const env = environnement(modele)
    await appeler("offre", requete({ offre: "Stage : Python." }), env)
    await appeler("offre", requete({ offre: "" }), env)
    expect(env.journal).toHaveLength(2)
    const [ok, refus] = env.journal
    expect(ok).toMatchObject({ evenement: "demande", tache: "offre", code: "ok", statut: 200, modele: "gemini-3.5-flash-lite" })
    expect(ok).toMatchObject({ jetons_entree: 5000, jetons_sortie: 600, jetons_reflexion: 0, preuves_refusees: 0 })
    expect(ok!.cout_estime_usd).toBeCloseTo((5000 * 0.3 + 600 * 2.5) / 1e6, 10)
    expect(ok!.duree_ms).toBeGreaterThanOrEqual(0)
    expect(refus).toMatchObject({ code: "entree", statut: 400 })
  })

  it("n'écrit jamais le texte reçu ni l'adresse IP, ni dans le journal ni sur la console", async () => {
    const console = capturerConsole()
    const secret = "OFFRE-CONFIDENTIELLE-7f3a"
    const ip = "203.0.113.42"
    const env = environnement(FauxModele.json(REPONSE_OFFRE), { protections: { surVercel: true } })
    await appeler("offre", requete({ offre: `Stage ${secret}` }, { ip }), env)
    const panne = environnement(new FauxModele(new ModeleError("reseau", "panne")), { protections: { surVercel: true } })
    await appeler("offre", requete({ offre: `Stage ${secret}` }, { ip }), panne)
    const tout = [...console, ...env.journal.map((e) => JSON.stringify(e)), ...panne.journal.map((e) => JSON.stringify(e))].join("\n")
    expect(env.journal.length + panne.journal.length).toBe(2)
    expect(tout).not.toContain(secret)
    expect(tout).not.toContain(ip)
  })
})

describe("mode démonstration", () => {
  it("est actif seulement avec MODELE=demo", () => {
    expect(modeDemonstration({ MODELE: "demo" })).toBe(true)
    expect(modeDemonstration({ MODELE: "gemini-3.5-flash-lite" })).toBe(false)
    expect(modeDemonstration({})).toBe(false)
  })

  it("répond avec le faux modèle, le signale, et passe par la vraie vérification", async () => {
    const env = environnement(fournisseurDemo(profilTest, 0))
    const { status, corps } = await appeler("offre", requete({ offre: "Stage : Python, SQL, R et Haskell." }), env)
    expect(status).toBe(200)
    expect(corps.demonstration).toBe(true)
    const exigences = (corps.resultat as { exigences: { exigence: string; statut: string; preuves: { id: string }[] }[] }).exigences
    const parNom = Object.fromEntries(exigences.map((e) => [e.exigence, e]))
    expect(parNom.Python?.statut).toBe("prouve")
    expect(parNom.Python?.preuves.map((p) => p.id)).toEqual(["projet:meteo"])
    expect(parNom.R?.statut).toBe("partiel")
    expect(parNom.Haskell?.statut).toBe("absent")
  })

  it("répond aussi aux questions", async () => {
    const { corps } = await appeler("question", requete({ question: "A-t-elle fait du Python ?" }), environnement(fournisseurDemo(profilTest, 0)))
    expect((corps.resultat as { reponse: string }).reponse).toMatch(/^Démonstration/)
  })

  it("ne répète pas une compétence déclarée dans deux groupes, et ignore les mots en début de ligne", async () => {
    const offre = "Stage data.\n- Stockage avec SQL\n- Conteneurisation : Python et Haskell.\nPython requis."
    const { corps } = await appeler("offre", requete({ offre }), environnement(fournisseurDemo(profilTest, 0)))
    const noms = (corps.resultat as { exigences: { exigence: string }[] }).exigences.map((e) => e.exigence)
    expect(noms.filter((n) => n === "Python")).toHaveLength(1)
    expect(noms).toContain("Haskell")
    expect(noms).not.toContain("Stockage")
    expect(noms).not.toContain("Conteneurisation")
  })
})
