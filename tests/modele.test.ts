import { afterEach, describe, expect, it, vi } from "vitest"
import { z } from "zod"
import { choisirModele, DELAI_MAX_MS, genererJson, ModeleError, schemaJson } from "@/lib/modele"
import { FauxModele } from "@/lib/modele/faux"
import { FournisseurGemini } from "@/lib/modele/gemini"

const Schema = z.strictObject({ valeur: z.number() })
const demande = { consignes: "Consignes.", entree: "Entrée.", schema: Schema }

afterEach(() => {
  vi.useRealTimers()
})

describe("genererJson", () => {
  it("renvoie le JSON validé, l'usage, la durée et le modèle", async () => {
    const faux = FauxModele.json({ valeur: 42 }, { usage: { entree: 10, sortie: 5, reflexion: 1 } })
    const resultat = await genererJson(faux, demande)
    expect(resultat.donnees).toEqual({ valeur: 42 })
    expect(resultat.usage).toEqual({ entree: 10, sortie: 5, reflexion: 1 })
    expect(resultat.modele).toBe("faux-modele")
    expect(resultat.dureeMs).toBeGreaterThanOrEqual(0)
  })

  it("transmet les consignes, l'entrée et le schéma JSON au fournisseur", async () => {
    const faux = FauxModele.json({ valeur: 1 })
    await genererJson(faux, demande)
    const recue = faux.demandes[0]!
    expect(recue.consignes).toBe("Consignes.")
    expect(recue.entree).toBe("Entrée.")
    expect(recue.schema).toEqual(schemaJson(Schema))
    expect(recue.schema).not.toHaveProperty("$schema")
  })

  it("rejette une réponse qui n'est pas du JSON", async () => {
    const promesse = genererJson(new FauxModele("Voici le résultat : {valeur: 42"), demande)
    await expect(promesse).rejects.toMatchObject({ name: "ModeleError", code: "reponse_invalide" })
    await expect(promesse).rejects.toThrow(/n'est pas un JSON valide/)
  })

  it("rejette un JSON qui ne respecte pas le schéma", async () => {
    const promesse = genererJson(FauxModele.json({ valeur: "42", ajout: true }), demande)
    await expect(promesse).rejects.toMatchObject({ code: "reponse_invalide" })
    await expect(promesse).rejects.toThrow(/ne respecte pas le schéma/)
  })

  it("abandonne après 30 s par défaut", async () => {
    vi.useFakeTimers()
    const faux = FauxModele.json({ valeur: 1 }, { delaiMs: DELAI_MAX_MS + 5_000 })
    const promesse = genererJson(faux, demande)
    const attente = expect(promesse).rejects.toMatchObject({ code: "delai" })
    await vi.advanceTimersByTimeAsync(DELAI_MAX_MS)
    await attente
    await expect(promesse).rejects.toThrow("Le modèle n'a pas répondu en 30 s.")
  })

  it("annule le signal transmis au fournisseur quand le délai est dépassé", async () => {
    const faux = FauxModele.json({ valeur: 1 }, { delaiMs: 200 })
    await expect(genererJson(faux, demande, { delaiMs: 20 })).rejects.toMatchObject({ code: "delai" })
    expect(faux.demandes[0]!.signal.aborted).toBe(true)
  })

  it("répond si le modèle tient dans le délai", async () => {
    const faux = FauxModele.json({ valeur: 1 }, { delaiMs: 10 })
    await expect(genererJson(faux, demande, { delaiMs: 500 })).resolves.toMatchObject({ donnees: { valeur: 1 } })
  })

  it("propage l'erreur du fournisseur", async () => {
    const faux = new FauxModele(new ModeleError("http", "Gemini a répondu HTTP 400", 400))
    await expect(genererJson(faux, demande)).rejects.toMatchObject({ code: "http", status: 400 })
  })
})

describe("choisirModele", () => {
  it("exige la variable MODELE", () => {
    expect(() => choisirModele({})).toThrow(/MODELE n'est pas définie/)
  })

  it("choisit Gemini pour un identifiant gemini-…", () => {
    const fournisseur = choisirModele({ MODELE: "gemini-3.5-flash-lite", GEMINI_API_KEY: "cle-test" })
    expect(fournisseur).toBeInstanceOf(FournisseurGemini)
    expect(fournisseur.nom).toBe("gemini-3.5-flash-lite")
  })

  it("exige la clé de Gemini, sans l'afficher", () => {
    expect(() => choisirModele({ MODELE: "gemini-3.5-flash-lite" })).toThrow(/GEMINI_API_KEY n'est pas définie/)
  })

  it("refuse un modèle inconnu, y compris le faux modèle", () => {
    expect(() => choisirModele({ MODELE: "faux-modele" })).toThrow(/MODELE inconnu/)
  })
})
