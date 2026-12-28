import { afterEach, describe, expect, it, vi } from "vitest"
import {
  analyserProfil,
  chargerProfil,
  DUREE_CACHE_MS,
  getElement,
  ProfilError,
  trouverElement,
  viderCacheProfil,
} from "@/lib/profil"
import exemple from "./fixtures/profil-exemple.json"

const URL_TEST = "https://exemple.test/profil.json"

/** Faux fetch : renvoie le texte donné, sans réseau. */
function fauxFetch(corps: string, status = 200) {
  return vi.fn<typeof fetch>(async () => new Response(corps, { status }))
}

/** Copie modifiable du profil d'exemple. */
function copieExemple() {
  return structuredClone(exemple)
}

afterEach(() => {
  vi.unstubAllEnvs()
  viderCacheProfil()
})

describe("cache du profil", () => {
  it("garde le profil en mémoire pendant 1 heure, puis le télécharge à nouveau", async () => {
    const fetch = fauxFetch(JSON.stringify(exemple))
    const debut = 1_000_000

    const premier = await chargerProfil({ url: URL_TEST, fetch, maintenant: () => debut })
    const second = await chargerProfil({ url: URL_TEST, fetch, maintenant: () => debut + DUREE_CACHE_MS - 1 })
    expect(second).toBe(premier)
    expect(fetch).toHaveBeenCalledTimes(1)

    await chargerProfil({ url: URL_TEST, fetch, maintenant: () => debut + DUREE_CACHE_MS })
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it("partage un même téléchargement entre des demandes simultanées", async () => {
    const fetch = fauxFetch(JSON.stringify(exemple))
    await Promise.all([chargerProfil({ url: URL_TEST, fetch }), chargerProfil({ url: URL_TEST, fetch })])
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("ne garde pas un échec en mémoire", async () => {
    await expect(chargerProfil({ url: URL_TEST, fetch: fauxFetch("erreur", 503) })).rejects.toThrow(/HTTP 503/)
    const profil = await chargerProfil({ url: URL_TEST, fetch: fauxFetch(JSON.stringify(exemple)) })
    expect(profil.elements).toHaveLength(4)
  })
})

describe("chargerProfil", () => {
  it("charge un profil valide et donne accès aux éléments par identifiant", async () => {
    const fetch = fauxFetch(JSON.stringify(exemple))
    const profil = await chargerProfil({ url: URL_TEST, fetch })

    expect(fetch).toHaveBeenCalledWith(URL_TEST, expect.anything())
    expect(profil.version).toBe(1)
    expect(profil.elements).toHaveLength(4)
    expect(getElement(profil, "projet:demo").titre).toBe("Projet de démonstration")
    expect(trouverElement(profil, "exp:stage-demo")?.type).toBe("experience")
  })

  it("utilise PROFIL_URL par défaut", async () => {
    vi.stubEnv("PROFIL_URL", URL_TEST)
    const fetch = fauxFetch(JSON.stringify(exemple))
    await chargerProfil({ fetch })
    expect(fetch).toHaveBeenCalledWith(URL_TEST, expect.anything())
  })

  it("refuse de démarrer sans PROFIL_URL", async () => {
    vi.stubEnv("PROFIL_URL", "")
    await expect(chargerProfil({ fetch: fauxFetch("{}") })).rejects.toThrow(/PROFIL_URL n'est pas définie/)
  })

  it("signale un fichier absent (HTTP 404)", async () => {
    await expect(chargerProfil({ url: URL_TEST, fetch: fauxFetch("introuvable", 404) })).rejects.toThrow(
      /introuvable.*HTTP 404/,
    )
  })

  it("signale une erreur réseau", async () => {
    const fetchEnPanne = vi.fn<typeof fetch>(async () => {
      throw new TypeError("fetch failed")
    })
    await expect(chargerProfil({ url: URL_TEST, fetch: fetchEnPanne })).rejects.toThrow(/Impossible de télécharger/)
  })

  it("rejette un JSON invalide", async () => {
    const promesse = chargerProfil({ url: URL_TEST, fetch: fauxFetch('{"version": 1, "elements": [') })
    await expect(promesse).rejects.toBeInstanceOf(ProfilError)
    await expect(promesse).rejects.toThrow(/n'est pas un JSON valide/)
  })
})

describe("analyserProfil", () => {
  it("rejette un identifiant en double", () => {
    const profil = copieExemple()
    profil.elements.push({ ...profil.elements[1]!, titre: "Doublon" })
    expect(() => analyserProfil(profil)).toThrow(/identifiant en double : projet:demo/)
  })

  it("rejette un élément sans titre, en indiquant où", () => {
    const profil = copieExemple()
    profil.elements[0]!.titre = ""
    expect(() => analyserProfil(profil)).toThrow(/elements\.0\.titre/)
  })

  it("rejette une adresse non https", () => {
    const profil = copieExemple()
    profil.elements[0]!.url = "http://exemple.test/"
    expect(() => analyserProfil(profil)).toThrow(/adresse https attendue/)
  })

  it("rejette un identifiant mal formé", () => {
    const profil = copieExemple()
    profil.elements[0]!.id = "Projet Démo"
    expect(() => analyserProfil(profil)).toThrow(/format « type:nom »/)
  })

  it("rejette une version de format inconnue", () => {
    expect(() => analyserProfil({ ...copieExemple(), version: 2 })).toThrow(/version 1/)
  })
})

describe("getElement", () => {
  const profil = analyserProfil(exemple)

  it("lève une erreur claire pour un identifiant inconnu", () => {
    expect(() => getElement(profil, "projet:inconnu")).toThrow(ProfilError)
    expect(() => getElement(profil, "projet:inconnu")).toThrow("Identifiant inconnu dans profil.json : projet:inconnu")
  })

  it("trouverElement renvoie undefined pour un identifiant inconnu", () => {
    expect(trouverElement(profil, "projet:inconnu")).toBeUndefined()
  })
})

describe("preuves des compétences (donnees.preuves)", () => {
  const groupe = () => copieExemple().elements.find((e) => e.id === "competences:demo")!

  it("accepte des preuves valides et les garde telles quelles", () => {
    const profil = analyserProfil(copieExemple())
    expect(getElement(profil, "competences:demo").donnees.preuves).toEqual({
      Python: ["projet:demo"],
      Docker: ["projet:demo", "exp:stage-demo"],
      Rust: [],
    })
  })

  it("accepte un groupe de compétences sans champ preuves (facultatif)", () => {
    const profil = copieExemple()
    const g = profil.elements.find((e) => e.id === "competences:demo")!
    delete (g.donnees as Record<string, unknown>).preuves
    expect(() => analyserProfil(profil)).not.toThrow()
  })

  it("rejette un id cité qui n'existe pas dans le profil", () => {
    const profil = copieExemple()
    const g = profil.elements.find((e) => e.id === "competences:demo")!
    ;(g.donnees as { preuves: Record<string, string[]> }).preuves.Python = ["projet:demo", "projet:fantome"]
    expect(() => analyserProfil(profil)).toThrow(/preuve inconnue pour « Python » : projet:fantome/)
  })

  it.each([
    ["une liste attendue", { Python: "projet:demo" }],
    ["un id mal formé", { Python: ["Projet Démo"] }],
    ["un objet attendu", ["projet:demo"]],
  ])("rejette une structure invalide : %s", (_, preuves) => {
    const profil = copieExemple()
    const g = profil.elements.find((e) => e.id === "competences:demo")!
    ;(g.donnees as Record<string, unknown>).preuves = preuves
    expect(() => analyserProfil(profil)).toThrow(/preuves invalides/)
  })

  it("ne contrôle preuves que dans les groupes de compétences", () => {
    expect(groupe().type).toBe("competences")
    const profil = copieExemple()
    ;(profil.elements[1]!.donnees as Record<string, unknown>).preuves = "texte libre d'un projet"
    expect(() => analyserProfil(profil)).not.toThrow()
  })
})
