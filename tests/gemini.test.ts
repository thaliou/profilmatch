import { describe, expect, it, vi } from "vitest"
import { ModeleError } from "@/lib/modele"
import { FournisseurGemini } from "@/lib/modele/gemini"

// Le fournisseur Gemini est testé avec un faux fetch : aucun appel réseau.

const CLE = "AIza-cle-secrete-de-test-1234567890"

const reponseOk = {
  id: "interaction-1",
  status: "completed",
  steps: [
    { type: "user_input", content: [{ type: "text", text: "<question>…</question>" }] },
    { type: "model_output", content: [{ type: "text", text: '{"valeur":' }, { type: "text", text: "1}" }] },
  ],
  usage: { total_input_tokens: 1200, total_output_tokens: 30, total_thought_tokens: 12 },
}

function json(corps: unknown, status = 200, entetes: Record<string, string> = {}) {
  return new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json", ...entetes } })
}

function erreurApi(status: number, message: string) {
  return json({ error: { code: status, message, status: "ERREUR_TEST" } }, status)
}

/** Faux fetch qui renvoie les réponses dans l'ordre. */
function fetchSequence(...reponses: (Response | Error)[]) {
  const file = [...reponses]
  return vi.fn<typeof fetch>(async () => {
    const suivante = file.shift()
    if (!suivante) throw new Error("appel inattendu")
    if (suivante instanceof Error) throw suivante
    return suivante
  })
}

function fournisseur(fetch: typeof globalThis.fetch) {
  const attendre = vi.fn(async () => {})
  return {
    gemini: new FournisseurGemini({ modele: "gemini-3.5-flash-lite", cle: CLE, fetch, attendre }),
    attendre,
  }
}

const demande = () => ({
  consignes: "Consignes.",
  entree: "<question>\nQuestion ?\n</question>",
  schema: { type: "object" },
  signal: new AbortController().signal,
})

describe("FournisseurGemini", () => {
  it("envoie une demande Interactions sans conservation, la clé dans l'en-tête", async () => {
    const fetch = fetchSequence(json(reponseOk))
    await fournisseur(fetch).gemini.generer(demande())

    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions")
    expect(String(url)).not.toContain(CLE)
    expect(new Headers(init?.headers).get("x-goog-api-key")).toBe(CLE)
    expect(JSON.parse(String(init?.body))).toEqual({
      model: "gemini-3.5-flash-lite",
      system_instruction: "Consignes.",
      input: "<question>\nQuestion ?\n</question>",
      response_format: { type: "text", mime_type: "application/json", schema: { type: "object" } },
      generation_config: { max_output_tokens: 4096 },
      store: false,
    })
  })

  it("lit le texte des étapes model_output et les tokens", async () => {
    const resultat = await fournisseur(fetchSequence(json(reponseOk))).gemini.generer(demande())
    expect(resultat).toEqual({ texte: '{"valeur":1}', usage: { entree: 1200, sortie: 30, reflexion: 12 } })
  })

  it("lit output_text s'il est présent", async () => {
    const corps = { output_text: '{"valeur":2}', usage: { input_tokens: 5, output_tokens: 3 } }
    const resultat = await fournisseur(fetchSequence(json(corps))).gemini.generer(demande())
    expect(resultat).toEqual({ texte: '{"valeur":2}', usage: { entree: 5, sortie: 3, reflexion: 0 } })
  })

  it.each([429, 500, 503])("refait une seule tentative après une erreur %i", async (status) => {
    const fetch = fetchSequence(erreurApi(status, "occupé"), json(reponseOk))
    const { gemini, attendre } = fournisseur(fetch)
    await expect(gemini.generer(demande())).resolves.toMatchObject({ texte: '{"valeur":1}' })
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(attendre).toHaveBeenCalledTimes(1)
  })

  it("abandonne si la seconde tentative échoue aussi", async () => {
    const fetch = fetchSequence(erreurApi(503, "occupé"), erreurApi(503, "toujours occupé"))
    const promesse = fournisseur(fetch).gemini.generer(demande())
    await expect(promesse).rejects.toMatchObject({ code: "http", status: 503 })
    await expect(promesse).rejects.toThrow(/HTTP 503.*toujours occupé/)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it("ne refait pas de tentative après une erreur 400", async () => {
    const fetch = fetchSequence(erreurApi(400, "requête invalide"))
    await expect(fournisseur(fetch).gemini.generer(demande())).rejects.toMatchObject({ code: "http", status: 400 })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("respecte le délai demandé par Retry-After, dans la limite de 5 s", async () => {
    const court = fournisseur(fetchSequence(json({}, 429, { "Retry-After": "2" }), json(reponseOk)))
    await court.gemini.generer(demande())
    expect(court.attendre).toHaveBeenCalledWith(2_000, expect.anything())

    const long = fournisseur(fetchSequence(json({}, 429, { "Retry-After": "60" }), json(reponseOk)))
    await long.gemini.generer(demande())
    expect(long.attendre).toHaveBeenCalledWith(5_000, expect.anything())
  })

  it("n'écrit jamais la clé dans un message d'erreur", async () => {
    const echo = erreurApi(400, `API key not valid: ${CLE}`)
    const erreurHttp = await fournisseur(fetchSequence(echo))
      .gemini.generer(demande())
      .catch((e: unknown) => e)
    expect(erreurHttp).toBeInstanceOf(ModeleError)
    expect((erreurHttp as Error).message).not.toContain(CLE)
    expect((erreurHttp as Error).message).toContain("***")

    const erreurReseau = await fournisseur(fetchSequence(new TypeError(`connexion refusée (${CLE})`)))
      .gemini.generer(demande())
      .catch((e: unknown) => e)
    expect((erreurReseau as ModeleError).code).toBe("reseau")
    expect((erreurReseau as Error).message).not.toContain(CLE)
  })

  it("signale une réponse sans texte", async () => {
    const vide = json({ status: "incomplete", steps: [] })
    await expect(fournisseur(fetchSequence(vide)).gemini.generer(demande())).rejects.toMatchObject({
      code: "reponse_invalide",
    })
  })

  it("refuse d'être créé sans clé", () => {
    expect(() => new FournisseurGemini({ modele: "gemini-3.5-flash-lite", cle: undefined })).toThrow(
      /GEMINI_API_KEY n'est pas définie/,
    )
  })
})
