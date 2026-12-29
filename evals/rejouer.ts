// npm run evals:rejouer -- --source <dossier de mesure> --etiquette <nom>
// Rejoue la vérification et la notation ACTUELLES sur les réponses brutes déjà
// enregistrées d'une mesure, sans appel au modèle. Isole l'effet d'un
// changement côté serveur (vérification) de la variabilité du modèle.
// Écrit une nouvelle mesure, comparable aux autres avec npm run evals:comparer.

import { execFileSync } from "node:child_process"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { parseArgs } from "node:util"
import { chargerProfil } from "@/lib/profil"
import { JeuEvaluationSchema } from "@/lib/questions"
import { ComparaisonSchema, ReponseSchema } from "@/lib/schemas"
import { verifierComparaison, verifierReponse } from "@/lib/verification"
import { empreinteConsignes, lirePassages, type Meta, type Passage } from "./execution"
import { noterPassage, type Sortie } from "./notation"
import { bilanDesCas, rapportJson, rapportMarkdown } from "./rapport"
import { termesARelire } from "./relecture"

const JEUX: Record<string, string> = { questions: "./questions.json", reglage: "./reglage.json", controle: "./controle.json" }

/**
 * Réponse brute enregistrée avant les champs « nature » ou « poste » : nature
 * « offre » et poste vide, rien n'est retiré ni masqué.
 */
function completerBrut(brut: unknown): unknown {
  if (!brut || typeof brut !== "object") return brut
  return { nature: "offre", poste: "", ...brut }
}

/** Revérifie un passage à partir de sa réponse brute. Inchangé s'il n'en a pas. */
function rejouerPassage(passage: Passage, cas: Parameters<typeof noterPassage>[0], profil: Awaited<ReturnType<typeof chargerProfil>>): Passage {
  if (passage.etat !== "evalue" || passage.brut === undefined) return passage
  const references = [JSON.stringify(profil.elements), cas.entree]
  if (passage.tache === "offre") {
    const brut = ComparaisonSchema.safeParse(completerBrut(passage.brut))
    if (!brut.success) return passage
    const sortie: Sortie = { tache: "offre", resultat: verifierComparaison(brut.data, profil) }
    const raisons = noterPassage(cas, sortie)
    const texte = sortie.resultat.exigences.map((e) => `${e.exigence}. ${e.explication}`).join("\n")
    return { ...passage, sortie, raisons, reussi: raisons.length === 0, aRelire: termesARelire(texte, references) }
  }
  const brut = ReponseSchema.safeParse(passage.brut)
  if (!brut.success) return passage
  const sortie: Sortie = { tache: "question", resultat: verifierReponse(brut.data, profil) }
  const raisons = noterPassage(cas, sortie)
  return { ...passage, sortie, raisons, reussi: raisons.length === 0, aRelire: termesARelire(sortie.resultat.reponse, references) }
}

async function main() {
  const { values } = parseArgs({ options: { source: { type: "string" }, etiquette: { type: "string" } } })
  if (!values.source || !values.etiquette) throw new Error("Usage : npm run evals:rejouer -- --source <dossier> --etiquette <nom>")
  if (!/^[a-z0-9-]+$/.test(values.etiquette)) throw new Error("--etiquette : minuscules, chiffres et tirets.")

  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim()
  if (git("status", "--porcelain", "--untracked-files=no") !== "") throw new Error("Commitez d'abord : un rejeu doit correspondre à un commit.")
  const code = git("rev-parse", "--short", "HEAD")

  const source = path.resolve(values.source)
  const metaSource = JSON.parse(await readFile(path.join(source, "meta.json"), "utf8")) as Meta
  const fichierJeu = JEUX[metaSource.jeu ?? "questions"]!
  const jeu = JeuEvaluationSchema.parse(JSON.parse(await readFile(new URL(fichierJeu, import.meta.url), "utf8")))
  const cas = jeu.cas.filter((c) => metaSource.cas.includes(c.id))
  const parId = new Map(cas.map((c) => [c.id, c]))
  const profil = await chargerProfil()

  const passages = new Map<string, Passage>()
  for (const [cle, p] of await lirePassages(source)) passages.set(cle, rejouerPassage(p, parId.get(p.cas)!, profil))

  const debut = new Date().toISOString()
  const dossier = path.join(path.dirname(source), `${debut.slice(0, 10)}-${metaSource.empreintes.modele}-${values.etiquette}`)
  await mkdir(dossier, { recursive: true })
  const meta: Meta & { rejeuDe: string } = {
    ...metaSource,
    debut,
    etiquette: values.etiquette,
    empreintes: { ...metaSource.empreintes, consignes: empreinteConsignes(), code },
    rejeuDe: path.basename(source),
  }
  await writeFile(path.join(dossier, "meta.json"), JSON.stringify(meta, null, 2) + "\n")
  await writeFile(path.join(dossier, "passages.jsonl"), [...passages.values()].map((p) => JSON.stringify(p)).join("\n") + "\n")
  const bilans = bilanDesCas(cas, passages)
  const fin = new Date().toISOString()
  await writeFile(path.join(dossier, "resultats.json"), JSON.stringify(rapportJson(bilans, meta, fin), null, 2) + "\n")
  const avertissement =
    `> **Rejeu sans appel au modèle** : vérification et notation du commit \`${code}\` appliquées aux réponses brutes ` +
    `de la mesure \`${meta.rejeuDe}\`. Les durées et les tokens sont ceux de cette mesure.\n\n`
  await writeFile(path.join(dossier, "rapport.md"), avertissement + rapportMarkdown(bilans, meta, fin) + "\n")

  const reussis = bilans.filter((b) => b.verdict === "reussi").length
  console.log(`Rejeu de ${meta.rejeuDe} avec le commit ${code} : ${reussis} / ${bilans.length} cas réussis.`)
  console.log(`Dossier : ${path.relative(process.cwd(), dossier)}`)
}

main().catch((erreur: unknown) => {
  console.error(`Erreur : ${erreur instanceof Error ? erreur.message : String(erreur)}`)
  process.exitCode = 1
})
