import { afterEach, describe, expect, it, vi } from "vitest"
import { protectionsDepuisEnv, URL_PORTFOLIO } from "@/lib/api"
import { fournisseurDemo } from "@/lib/modele/demo"
import { FauxModele } from "@/lib/modele/faux"
import {
  clesDuJour,
  DUREE_COMPTEURS_S,
  limitesConfigurees,
  SCRIPT_RESERVATION,
  StockageIndisponible,
  StockageMemoire,
  StockageUpstash,
  type StockageLimites,
} from "@/lib/protections/limites"
import { adresseVisiteur, identifiantVisiteur, lireCorpsLimite, TAILLE_MAX_OCTETS } from "@/lib/protections/requete"
import { politiqueCsp } from "../proxy"
import { appeler, environnement, requete, SITE } from "./aide-api"
import { profilTest } from "./fixtures/profil-test"

const REPONSE = { langue: "fr", reponse: "Oui.", preuves: [], issue: "repondu" }
const question = (ip?: string) => requete({ question: "Quelles langues ?" }, { ip })

afterEach(() => {
  vi.restoreAllMocks()
})

describe("limites de demandes", () => {
  it("refuse la 11e demande d'un visiteur (429), avec un lien vers le portfolio, sans appeler le modèle", async () => {
    const modele = FauxModele.json(REPONSE)
    const env = environnement(modele)
    for (let i = 1; i <= 10; i++) expect((await appeler("question", question(), env)).status).toBe(200)
    const onzieme = await appeler("question", question(), env)
    expect(onzieme.status).toBe(429)
    expect(onzieme.corps.erreur).toMatch(/limite de 10 demandes par jour/)
    expect(onzieme.corps.lien).toBe(URL_PORTFOLIO)
    expect(modele.demandes).toHaveLength(10)
    expect(env.journal.at(-1)).toMatchObject({ code: "limite_visiteur", statut: 429 })
  })

  it("refuse la 201e demande du jour, tous visiteurs confondus", async () => {
    const modele = FauxModele.json(REPONSE)
    const env = environnement(modele, { protections: { surVercel: true } })
    for (let v = 0; v < 20; v++) {
      for (let i = 0; i < 10; i++) expect((await appeler("question", question(`198.51.100.${v}`), env)).status).toBe(200)
    }
    const r = await appeler("question", question("198.51.100.250"), env)
    expect(r.status).toBe(429)
    expect(r.corps.erreur).toMatch(/limite de demandes pour aujourd'hui/)
    expect(r.corps.lien).toBe(URL_PORTFOLIO)
    expect(modele.demandes).toHaveLength(200)
  })

  it("compte juste sous des demandes simultanées : 10 acceptées sur 25", async () => {
    const modele = new FauxModele(JSON.stringify(REPONSE), { delaiMs: 20 })
    const env = environnement(modele)
    const statuts = await Promise.all(Array.from({ length: 25 }, () => appeler("question", question(), env).then((r) => r.status)))
    expect(statuts.filter((s) => s === 200)).toHaveLength(10)
    expect(statuts.filter((s) => s === 429)).toHaveLength(15)
    expect(modele.demandes).toHaveLength(10)
  })

  it("ne compte pas une demande invalide (texte vide, trop long, JSON faux)", async () => {
    const env = environnement(FauxModele.json(REPONSE))
    for (let i = 0; i < 12; i++) await appeler("question", requete({ question: "" }), env)
    for (let i = 0; i < 12; i++) await appeler("question", requete(undefined, { brut: "{" }), env)
    expect((await appeler("question", question(), env)).status).toBe(200)
  })

  it("repart à zéro le lendemain (clés du jour, en UTC)", async () => {
    let jour = new Date("2026-12-29T23:59:00Z")
    const env = environnement(FauxModele.json(REPONSE), { protections: { limites: { visiteur: 1, total: 200 } }, maintenant: () => jour })
    expect((await appeler("question", question(), env)).status).toBe(200)
    expect((await appeler("question", question(), env)).status).toBe(429)
    jour = new Date("2026-12-30T00:01:00Z")
    expect((await appeler("question", question(), env)).status).toBe(200)
  })

  it("lit les limites dans l'environnement, avec 10 et 200 par défaut", () => {
    expect(limitesConfigurees({})).toEqual({ visiteur: 10, total: 200 })
    expect(limitesConfigurees({ LIMITE_PAR_VISITEUR: "3", LIMITE_TOTALE: "50" })).toEqual({ visiteur: 3, total: 50 })
    expect(limitesConfigurees({ LIMITE_PAR_VISITEUR: "beaucoup", LIMITE_TOTALE: "-1" })).toEqual({ visiteur: 10, total: 200 })
  })
})

describe("panne ou absence du stockage : jamais d'appel sans limite", () => {
  const enPanne: StockageLimites = {
    nom: "en-panne",
    reserver: async () => {
      throw new StockageIndisponible("injoignable")
    },
  }

  it("refuse la demande (503) si le stockage tombe en panne, sans appeler le modèle", async () => {
    const modele = FauxModele.json(REPONSE)
    const env = environnement(modele, { protections: { stockage: enPanne } })
    const r = await appeler("question", question(), env)
    expect(r.status).toBe(503)
    expect(r.corps.erreur).toMatch(/momentanément indisponible/)
    expect(modele.demandes).toHaveLength(0)
    expect(env.journal.at(-1)).toMatchObject({ code: "stockage_indisponible" })
  })

  it("refuse la demande (503) si aucun stockage n'est configuré", async () => {
    const modele = FauxModele.json(REPONSE)
    const r = await appeler("question", question(), environnement(modele, { protections: { stockage: undefined } }))
    expect(r.status).toBe(503)
    expect(modele.demandes).toHaveLength(0)
  })

  it("avec une vraie IA sur Vercel : ni stockage en mémoire, ni secret de repli", () => {
    const vraie = new FauxModele("{}", { nom: "gemini-3.5-flash-lite" })
    const p = protectionsDepuisEnv(vraie, { VERCEL: "1" })
    expect(p.stockage).toBeUndefined()
    expect(p.secret).toBeUndefined()
    const complet = protectionsDepuisEnv(vraie, {
      VERCEL: "1",
      UPSTASH_REDIS_REST_URL: "https://exemple.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "jeton",
      SECRET_HACHAGE_VISITEURS: "secret",
    })
    expect(complet.stockage?.nom).toBe("upstash")
    expect(complet.secret).toBe("secret")
  })

  it("hors de Vercel, ou en démonstration, le stockage en mémoire suffit", () => {
    expect(protectionsDepuisEnv(new FauxModele("{}", { nom: "gemini-3.5-flash-lite" }), {}).stockage?.nom).toBe("memoire")
    expect(protectionsDepuisEnv(fournisseurDemo(profilTest, 0), { VERCEL: "1" }).stockage?.nom).toBe("memoire")
  })
})

describe("provenance, type et taille de la requête", () => {
  it.each([
    ["sans en-tête Origin", null],
    ["depuis un autre site", "https://pirate.test"],
    ["Origin invalide", "pas une adresse"],
  ])("refuse une requête %s (403)", async (_, origine) => {
    const modele = FauxModele.json(REPONSE)
    const r = await appeler("question", requete({ question: "Langues ?" }, { origine }), environnement(modele))
    expect(r.status).toBe(403)
    expect(modele.demandes).toHaveLength(0)
  })

  it("accepte une requête du site lui-même", async () => {
    expect((await appeler("question", requete({ question: "Langues ?" }, { origine: SITE }), environnement(FauxModele.json(REPONSE)))).status).toBe(200)
  })

  it("refuse un corps qui n'est pas du JSON (415)", async () => {
    const r = await appeler("question", requete(undefined, { brut: "question=Langues", type: "application/x-www-form-urlencoded" }), environnement(FauxModele.json(REPONSE)))
    expect(r.status).toBe(415)
  })

  it("refuse un corps annoncé trop gros sans le lire (413)", async () => {
    const r = await appeler("question", requete({ question: "x" }, { entetes: { "Content-Length": String(TAILLE_MAX_OCTETS + 1) } }), environnement(FauxModele.json(REPONSE)))
    expect(r.status).toBe(413)
  })

  it("arrête la lecture d'un corps trop gros dès que la limite est dépassée", async () => {
    let morceauxLus = 0
    const flux = new ReadableStream<Uint8Array>({
      pull(controleur) {
        morceauxLus++
        controleur.enqueue(new Uint8Array(10_000).fill(97))
        if (morceauxLus > 1_000) controleur.close()
      },
    })
    const req = new Request(`${SITE}/api/x`, { method: "POST", body: flux, duplex: "half" } as RequestInit)
    expect(await lireCorpsLimite(req)).toBeUndefined()
    expect(morceauxLus).toBeLessThan(10)
  })
})

describe("identité du visiteur", () => {
  it("sur Vercel, lit x-vercel-forwarded-for et ignore un x-forwarded-for envoyé par le client", () => {
    const req = new Request(`${SITE}/`, { headers: { "x-vercel-forwarded-for": "203.0.113.7", "x-forwarded-for": "1.2.3.4" } })
    expect(adresseVisiteur(req, true)).toBe("203.0.113.7")
  })

  it("hors de Vercel, ne fait confiance à aucun en-tête", () => {
    const req = new Request(`${SITE}/`, { headers: { "x-vercel-forwarded-for": "203.0.113.7" } })
    expect(adresseVisiteur(req, false)).toBe("hors-vercel")
  })

  it("hache l'IP en HMAC avec le secret : l'IP n'apparaît dans aucune clé stockée", async () => {
    const id = identifiantVisiteur("203.0.113.7", "secret-a")
    expect(id).not.toContain("203")
    expect(identifiantVisiteur("203.0.113.7", "secret-b")).not.toBe(id)
    const stockage = new StockageMemoire()
    const env = environnement(FauxModele.json(REPONSE), { protections: { stockage, surVercel: true } })
    await appeler("question", question("203.0.113.7"), env)
    expect(stockage.cles().join(" ")).not.toContain("203.0.113.7")
  })

  it("supprime les compteurs, et donc l'identifiant, après 24 h", async () => {
    let t = 0
    const stockage = new StockageMemoire(() => t)
    const cles = clesDuJour("visiteur", new Date("2026-12-29T10:00:00Z"))
    await stockage.reserver(cles, { visiteur: 10, total: 200 }, DUREE_COMPTEURS_S)
    expect(stockage.taille).toBe(2)
    t = DUREE_COMPTEURS_S * 1000
    await stockage.reserver(clesDuJour("autre", new Date("2026-12-30T10:00:00Z")), { visiteur: 10, total: 200 }, DUREE_COMPTEURS_S)
    expect(stockage.cles().some((c) => c.includes(":visiteur:visiteur"))).toBe(false)
  })
})

describe("StockageUpstash (API REST, faux fetch)", () => {
  const cles = { visiteur: "profilmatch:2026-12-29:visiteur:abc", total: "profilmatch:2026-12-29:total" }

  function upstash(...reponses: (Response | Error)[]) {
    const file = [...reponses]
    const fetch = vi.fn<typeof globalThis.fetch>(async () => {
      const r = file.shift()!
      if (r instanceof Error) throw r
      return r
    })
    return { stockage: new StockageUpstash({ url: "https://exemple.upstash.io/", jeton: "jeton-secret", fetch }), fetch }
  }

  it("envoie une seule commande EVAL : vérification et incrémentation atomiques", async () => {
    const { stockage, fetch } = upstash(Response.json({ result: 0 }))
    expect(await stockage.reserver(cles, { visiteur: 10, total: 200 }, 86400)).toEqual({ autorise: true })
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe("https://exemple.upstash.io")
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer jeton-secret")
    expect(JSON.parse(String(init?.body))).toEqual(["EVAL", SCRIPT_RESERVATION, "2", cles.visiteur, cles.total, "10", "200", "86400"])
  })

  it.each([
    [1, { autorise: false, motif: "visiteur" }],
    [2, { autorise: false, motif: "total" }],
  ])("traduit le résultat %i", async (resultat, attendu) => {
    const { stockage } = upstash(Response.json({ result: resultat }))
    expect(await stockage.reserver(cles, { visiteur: 10, total: 200 }, 86400)).toEqual(attendu)
  })

  it.each([
    ["erreur réseau", new TypeError("fetch failed")],
    ["HTTP 401", Response.json({ error: "WRONGPASS" }, { status: 401 })],
    ["erreur Redis", Response.json({ error: "ERR script" }, { status: 400 })],
    ["réponse inattendue", Response.json({ result: "?" })],
  ])("lève StockageIndisponible : %s", async (_, panne) => {
    const { stockage } = upstash(panne)
    await expect(stockage.reserver(cles, { visiteur: 10, total: 200 }, 86400)).rejects.toBeInstanceOf(StockageIndisponible)
  })

  it("le script refuse avant d'incrémenter, et fixe la durée de vie à la création", () => {
    expect(SCRIPT_RESERVATION.indexOf("return 1")).toBeLessThan(SCRIPT_RESERVATION.indexOf("INCR"))
    expect(SCRIPT_RESERVATION.indexOf("return 2")).toBeLessThan(SCRIPT_RESERVATION.indexOf("INCR"))
    expect(SCRIPT_RESERVATION).toMatch(/EXPIRE', KEYS\[1\]/)
    expect(SCRIPT_RESERVATION).toMatch(/EXPIRE', KEYS\[2\]/)
  })
})

describe("politique CSP", () => {
  it("en production : nonce et strict-dynamic, sans unsafe-inline ni unsafe-eval pour les scripts", () => {
    const csp = politiqueCsp("abc123", { developpement: false, https: true })
    const scripts = csp.split("; ").find((d) => d.startsWith("script-src"))!
    expect(scripts).toBe("script-src 'self' 'nonce-abc123' 'strict-dynamic'")
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval/)
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("upgrade-insecure-requests")
  })

  it("en développement seulement : unsafe-eval (exigé par React)", () => {
    expect(politiqueCsp("n", { developpement: true, https: false })).toContain("'unsafe-eval'")
  })
})
