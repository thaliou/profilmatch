import { afterEach, describe, expect, it, vi } from "vitest"
import { modeDemonstration, TAILLE_MAX_CORPS, traiterRequete, type Dependances, type Tache } from "@/lib/api"
import { ModeleError, type Fournisseur } from "@/lib/modele"
import { fournisseurDemo } from "@/lib/modele/demo"
import { FauxModele } from "@/lib/modele/faux"
import { ProfilError } from "@/lib/profil"
import { profilTest } from "./fixtures/profil-test"

// Tests de l'API sans réseau ni IA : faux modèle et profil de test injectés.

const REPONSE_OFFRE = {
  langue: "fr",
  exigences: [
    { exigence: "Python", statut: "prouve", preuves: ["projet:meteo"], explication: "Projet météo." },
    { exigence: "Kotlin", statut: "absent", preuves: [], explication: "Absent du profil." },
  ],
}
const REPONSE_QUESTION = { langue: "fr", reponse: "Elle parle français et anglais.", preuves: ["profil:langues"], issue: "repondu" }

function dependances(fournisseur: Fournisseur): Dependances {
  return { profil: async () => profilTest, fournisseur: () => fournisseur }
}

function requete(corps: unknown, brut?: string): Request {
  return new Request("http://localhost/api/x", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: brut ?? JSON.stringify(corps),
  })
}

async function appeler(tache: Tache, corps: unknown, fournisseur: Fournisseur, brut?: string) {
  const r = await traiterRequete(tache, requete(corps, brut), dependances(fournisseur))
  return { status: r.status, corps: (await r.json()) as Record<string, unknown>, entetes: r.headers }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe("POST /api/offre", () => {
  it("renvoie le résultat vérifié, sans la réponse brute du modèle", async () => {
    const { status, corps, entetes } = await appeler("offre", { offre: "Stage : Python, Kotlin." }, FauxModele.json(REPONSE_OFFRE))
    expect(status).toBe(200)
    expect(corps.demonstration).toBe(false)
    const resultat = corps.resultat as { exigences: { statut: string; preuves: { url: string }[] }[] }
    expect(resultat.exigences.map((e) => e.statut)).toEqual(["prouve", "absent"])
    expect(resultat.exigences[0]!.preuves[0]!.url).toBe("https://exemple.test/#meteo")
    expect(corps).not.toHaveProperty("brut")
    expect(entetes.get("cache-control")).toBe("no-store")
  })

  it("refuse une offre vide avec un message clair", async () => {
    const { status, corps } = await appeler("offre", { offre: "   " }, FauxModele.json(REPONSE_OFFRE))
    expect(status).toBe(400)
    expect(corps.erreur).toBe("L'offre est vide.")
  })

  it("refuse une offre trop longue avec un message clair", async () => {
    const { status, corps } = await appeler("offre", { offre: "a".repeat(8_001) }, FauxModele.json(REPONSE_OFFRE))
    expect(status).toBe(400)
    expect(corps.erreur).toMatch(/dépasse 8000 caractères/)
  })

  it.each([
    ["JSON invalide", undefined, "{offre:"],
    ["champ manquant", { texte: "Python" }, undefined],
    ["champ inattendu", { offre: "Python", autre: 1 }, undefined],
    ["mauvais type", { offre: 42 }, undefined],
  ])("refuse une requête invalide : %s", async (_, corps, brut) => {
    const r = await appeler("offre", corps, FauxModele.json(REPONSE_OFFRE), brut)
    expect(r.status).toBe(400)
    expect(r.corps.erreur).toBe("Requête invalide.")
  })

  it("refuse un corps démesuré avant même de le lire comme JSON", async () => {
    const r = await appeler("offre", { offre: "a".repeat(TAILLE_MAX_CORPS) }, FauxModele.json(REPONSE_OFFRE))
    expect(r.status).toBe(413)
  })
})

describe("POST /api/question", () => {
  it("renvoie la réponse vérifiée", async () => {
    const { status, corps } = await appeler("question", { question: "Quelles langues ?" }, FauxModele.json(REPONSE_QUESTION))
    expect(status).toBe(200)
    expect((corps.resultat as { reponse: string }).reponse).toBe("Elle parle français et anglais.")
  })

  it("refuse une question de plus de 500 caractères", async () => {
    const { status, corps } = await appeler("question", { question: "a".repeat(501) }, FauxModele.json(REPONSE_QUESTION))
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
    vi.spyOn(console, "error").mockImplementation(() => {})
    const r = await appeler("offre", { offre: "Python" }, new FauxModele(panne))
    expect(r.status).toBe(status)
    expect(r.corps.erreur).toMatch(message)
    expect(JSON.stringify(r.corps)).not.toMatch(/Gemini|HTTP|AIza|fetch|MODELE|JSON/)
  })

  it("profil indisponible", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const r = await traiterRequete("offre", requete({ offre: "Python" }), {
      profil: async () => {
        throw new ProfilError("profil.json est introuvable : https://… répond HTTP 404.")
      },
      fournisseur: () => FauxModele.json(REPONSE_OFFRE),
    })
    expect(r.status).toBe(503)
    expect(((await r.json()) as { erreur: string }).erreur).toMatch(/profil est momentanément indisponible/)
  })

  it("ne journalise jamais le texte reçu, même en cas d'erreur", async () => {
    const journaux: string[] = []
    for (const niveau of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, niveau).mockImplementation((...args: unknown[]) => {
        journaux.push(args.map(String).join(" "))
      })
    }
    const secret = "OFFRE-CONFIDENTIELLE-7f3a"
    await appeler("offre", { offre: `Stage ${secret}` }, FauxModele.json(REPONSE_OFFRE))
    await appeler("offre", { offre: `Stage ${secret}` }, new FauxModele(new ModeleError("reseau", "panne")))
    await appeler("question", { question: `Question ${secret} ?` }, new FauxModele(new Error("inattendue")))
    expect(journaux.length).toBeGreaterThan(0)
    expect(journaux.join("\n")).not.toContain(secret)
  })
})

describe("mode démonstration", () => {
  it("est actif seulement avec MODELE=demo", () => {
    expect(modeDemonstration({ MODELE: "demo" })).toBe(true)
    expect(modeDemonstration({ MODELE: "gemini-3.5-flash-lite" })).toBe(false)
    expect(modeDemonstration({})).toBe(false)
  })

  it("répond avec le faux modèle, le signale, et passe par la vraie vérification", async () => {
    const { status, corps } = await appeler("offre", { offre: "Stage : Python, SQL, R et Haskell." }, fournisseurDemo(profilTest, 0))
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
    const { corps } = await appeler("question", { question: "A-t-elle fait du Python ?" }, fournisseurDemo(profilTest, 0))
    expect((corps.resultat as { reponse: string }).reponse).toMatch(/^Démonstration/)
  })
})

describe("réponses fictives de démonstration", () => {
  it("ne répète pas une compétence déclarée dans deux groupes, et ignore les mots en début de ligne", async () => {
    const offre = "Stage data.\n- Stockage avec SQL\n- Conteneurisation : Python et Haskell.\nPython requis."
    const { corps } = await appeler("offre", { offre }, fournisseurDemo(profilTest, 0))
    const noms = (corps.resultat as { exigences: { exigence: string }[] }).exigences.map((e) => e.exigence)
    expect(noms.filter((n) => n === "Python")).toHaveLength(1)
    expect(noms).toContain("Haskell")
    expect(noms).not.toContain("Stockage")
    expect(noms).not.toContain("Conteneurisation")
  })
})
