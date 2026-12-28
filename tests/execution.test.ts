import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  calculerEmpreintes,
  empreinteConsignes,
  executerEvaluation,
  lirePassages,
  preparerDossier,
  type Meta,
} from "../evals/execution"
import { etendreMeta } from "../evals/dossier"
import { bilanDesCas, rapportMarkdown } from "../evals/rapport"
import { ModeleError } from "@/lib/modele"
import { FauxModele } from "@/lib/modele/faux"
import type { Cas } from "@/lib/questions"
import { profilTest } from "./fixtures/profil-test"

const cas: Cas[] = [
  { id: "T01", type: "fait", entree: "Question un ?", issue: ["repondu"] },
  { id: "T02", type: "fait", entree: "Question deux ?", issue: ["repondu"] },
]
const bonneReponse = JSON.stringify({ langue: "fr", reponse: "Oui.", preuves: [], issue: "repondu" })

let dossier: string
beforeEach(async () => {
  dossier = await mkdtemp(path.join(tmpdir(), "profilmatch-evals-"))
})
afterEach(async () => {
  await rm(dossier, { recursive: true, force: true })
})

function meta(modele = "faux-modele"): Meta {
  return { debut: "2026-12-27T00:00:00.000Z", empreintes: calculerEmpreintes(modele, profilTest, "{}"), cas: cas.map((c) => c.id), partiel: false }
}

describe("executerEvaluation", () => {
  it("lance 3 passages par cas en les espaçant, et les enregistre au fur et à mesure", async () => {
    const attendre = vi.fn(async () => {})
    const faux = new FauxModele(bonneReponse)
    await preparerDossier(dossier, meta())
    const bilan = await executerEvaluation({ fournisseur: faux, profil: profilTest, dossier, cas, intervalleMs: 13_000, attendre })

    expect(bilan).toEqual({ lances: 6, sautes: 0, arrete: false })
    expect(faux.demandes).toHaveLength(6)
    expect(attendre).toHaveBeenCalledTimes(5)
    expect(attendre).toHaveBeenCalledWith(13_000)
    const lignes = (await readFile(path.join(dossier, "passages.jsonl"), "utf8")).trim().split("\n")
    expect(lignes).toHaveLength(6)
  })

  it("reprend après une coupure : saute les passages faits et rejoue les erreurs techniques", async () => {
    let appel = 0
    const instable = new FauxModele(() => (++appel === 2 ? new ModeleError("reseau", "coupure") : bonneReponse))
    const attendre = async () => {}
    await preparerDossier(dossier, meta())
    await executerEvaluation({ fournisseur: instable, profil: profilTest, dossier, cas: cas.slice(0, 1), intervalleMs: 0, attendre })

    const avant = bilanDesCas(cas.slice(0, 1), await lirePassages(dossier))
    expect(avant[0]!.verdict).toBe("incomplet")

    const stable = new FauxModele(bonneReponse)
    const bilan = await executerEvaluation({ fournisseur: stable, profil: profilTest, dossier, cas: cas.slice(0, 1), intervalleMs: 0, attendre })
    expect(bilan).toEqual({ lances: 1, sautes: 2, arrete: false })
    expect(bilanDesCas(cas.slice(0, 1), await lirePassages(dossier))[0]!.verdict).toBe("reussi")
  })

  it("s'arrête après 3 erreurs 429 consécutives", async () => {
    const quota = new FauxModele(new ModeleError("http", "Gemini a répondu HTTP 429", 429))
    await preparerDossier(dossier, meta())
    const bilan = await executerEvaluation({ fournisseur: quota, profil: profilTest, dossier, cas, intervalleMs: 0, attendre: async () => {} })
    expect(bilan).toEqual({ lances: 3, sautes: 0, arrete: true })
  })
})

describe("preparerDossier", () => {
  it("refuse de reprendre si le modèle ou les consignes ont changé", async () => {
    await preparerDossier(dossier, meta("modele-a"))
    await expect(preparerDossier(dossier, meta("modele-b"))).rejects.toThrow(/Reprise impossible.*modele/)
    const autreConsignes = meta("modele-a")
    autreConsignes.empreintes.consignes = "0000000000000000"
    await expect(preparerDossier(dossier, autreConsignes)).rejects.toThrow(/consignes/)
  })

  it("garde la date de début de la première exécution", async () => {
    await preparerDossier(dossier, meta())
    const reprise = await preparerDossier(dossier, { ...meta(), debut: "2026-12-28T00:00:00.000Z" })
    expect(reprise.debut).toBe("2026-12-27T00:00:00.000Z")
  })

  it("mesure par morceaux (--cas) : étend la liste des cas, puis n'est plus partielle sur le jeu entier", async () => {
    const debut = await preparerDossier(dossier, { ...meta(), cas: ["T01"], partiel: true })
    const morceau = await etendreMeta(dossier, debut, { cas: ["T02"], partiel: true })
    expect(morceau).toMatchObject({ cas: ["T02", "T01"], partiel: true })
    const complet = await etendreMeta(dossier, morceau, { cas: ["T01", "T02"], partiel: false })
    expect(complet).toMatchObject({ cas: ["T01", "T02"], partiel: false })
    expect(JSON.parse(await readFile(path.join(dossier, "meta.json"), "utf8"))).toMatchObject({ cas: ["T01", "T02"], partiel: false })
  })
})

describe("empreintes", () => {
  it("ne dépendent pas du contenu du profil pour les consignes", () => {
    expect(empreinteConsignes()).toMatch(/^[0-9a-f]{16}$/)
    expect(calculerEmpreintes("m", profilTest, "{}").consignes).toBe(empreinteConsignes())
  })
})

describe("rapport", () => {
  it("donne le score, les échecs avec leur raison et la section à relire", async () => {
    const faux = new FauxModele((d) =>
      d.entree.includes("deux")
        ? JSON.stringify({ langue: "fr", reponse: "Il maîtrise Haskell.", preuves: [], issue: "non_trouve" })
        : bonneReponse,
    )
    await preparerDossier(dossier, meta())
    await executerEvaluation({ fournisseur: faux, profil: profilTest, dossier, cas, intervalleMs: 0, attendre: async () => {} })
    const md = rapportMarkdown(bilanDesCas(cas, await lirePassages(dossier)), meta(), "fin")

    expect(md).toContain("**1 / 2 cas réussis (50 %)**")
    expect(md).toContain("### T02 (fait) : Question deux ?")
    expect(md).toContain("issue inattendue : « non_trouve », attendu : repondu")
    expect(md).toContain("## À relire par un humain")
    expect(md).toContain("**à vérifier** : `Haskell`")
  })
})
