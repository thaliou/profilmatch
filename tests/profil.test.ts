import { afterEach, describe, expect, it, vi } from "vitest"
import { analyserProfil, chargerProfil, getElement, ProfilError, trouverElement } from "@/lib/profil"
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
})

describe("chargerProfil", () => {
  it("charge un profil valide et donne accès aux éléments par identifiant", async () => {
    const fetch = fauxFetch(JSON.stringify(exemple))
    const profil = await chargerProfil({ url: URL_TEST, fetch })

    expect(fetch).toHaveBeenCalledWith(URL_TEST, expect.anything())
    expect(profil.version).toBe(1)
    expect(profil.elements).toHaveLength(3)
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
