// npm run evals
// Mesure la version actuelle sur evals/questions.json : 3 passages par cas,
// rapport dans evals/resultats/AAAA-MM-JJ-<modèle>/.
//
// Options :
//   --jeu reglage     mesurer evals/reglage.json (réglages) ; exige --etiquette
//                     et un dépôt sans modification non commitée
//   --etiquette nom   nom de la mesure (« base », « a-langue »…)
//   --cas F01,O02     quelques cas seulement (dossier « …-partiel », non versionné)
//   --intervalle ms   attente entre deux appels (13 000 par défaut, quota gratuit)
//   --dossier chemin  reprendre une évaluation commencée un autre jour
//
// Relancer la même commande reprend là où l'évaluation s'est arrêtée.

import { execFileSync } from "node:child_process"
import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { choisirModele, ModeleError } from "@/lib/modele"
import { chargerProfil, ProfilError } from "@/lib/profil"
import { JeuEvaluationSchema } from "@/lib/questions"
import { calculerEmpreintes, executerEvaluation, lirePassages, preparerDossier } from "./execution"
import { bilanDesCas, rapportJson, rapportMarkdown } from "./rapport"

const INTERVALLE_DEFAUT_MS = 13_000
const JEUX = { questions: "./questions.json", reglage: "./reglage.json" } as const

/** Commit mesuré ; « +modifié » si des fichiers suivis ont changé depuis. */
function commitCourant(): string {
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim()
  const modifie = git("status", "--porcelain", "--untracked-files=no") !== ""
  return git("rev-parse", "--short", "HEAD") + (modifie ? "+modifié" : "")
}

async function main() {
  const { values } = parseArgs({
    options: {
      cas: { type: "string" },
      intervalle: { type: "string" },
      dossier: { type: "string" },
      jeu: { type: "string", default: "questions" },
      etiquette: { type: "string" },
    },
  })
  const intervalleMs = values.intervalle === undefined ? INTERVALLE_DEFAUT_MS : Number(values.intervalle)
  if (!Number.isFinite(intervalleMs) || intervalleMs < 0) throw new Error("--intervalle attend un nombre de millisecondes.")
  if (!(values.jeu in JEUX)) throw new Error(`--jeu attend : ${Object.keys(JEUX).join(" ou ")}`)
  const nomJeu = values.jeu as keyof typeof JEUX
  const etiquette = values.etiquette?.trim()
  if (etiquette !== undefined && !/^[a-z0-9-]+$/.test(etiquette)) throw new Error("--etiquette : minuscules, chiffres et tirets.")
  const code = commitCourant()
  if (nomJeu === "reglage") {
    if (!etiquette) throw new Error("--jeu reglage exige --etiquette (ex. base, a-langue).")
    if (code.endsWith("+modifié")) throw new Error("Commitez d'abord : chaque mesure de réglage doit correspondre à un commit.")
  }

  const questionsBrut = await readFile(new URL(JEUX[nomJeu], import.meta.url), "utf8")
  const jeu = JeuEvaluationSchema.parse(JSON.parse(questionsBrut))
  const demandes = values.cas?.split(",").map((id) => id.trim()).filter(Boolean)
  const inconnus = demandes?.filter((id) => !jeu.cas.some((c) => c.id === id)) ?? []
  if (inconnus.length) throw new Error(`Cas inconnu(s) : ${inconnus.join(", ")}`)
  const cas = demandes ? jeu.cas.filter((c) => demandes.includes(c.id)) : jeu.cas
  const partiel = demandes !== undefined

  const fournisseur = choisirModele()
  const profil = await chargerProfil()
  const empreintes = calculerEmpreintes(fournisseur.nom, profil, questionsBrut, code)

  const debut = new Date().toISOString()
  const sousDossier = nomJeu === "reglage" ? "reglage/" : ""
  const nomDossier = [debut.slice(0, 10), fournisseur.nom, etiquette, partiel ? "partiel" : undefined].filter(Boolean).join("-")
  const dossier = values.dossier ?? fileURLToPath(new URL(`./resultats/${sousDossier}${nomDossier}`, import.meta.url))
  const meta = await preparerDossier(dossier, {
    debut,
    empreintes,
    cas: cas.map((c) => c.id),
    partiel,
    jeu: nomJeu,
    ...(etiquette ? { etiquette } : {}),
  })

  const deja = await lirePassages(dossier)
  console.log(`Évaluation : jeu ${nomJeu}, ${cas.length} cas, ${fournisseur.nom}, commit ${code}, intervalle ${intervalleMs / 1000} s`)
  console.log(`Dossier : ${path.relative(process.cwd(), dossier)}${deja.size ? ` (reprise : ${deja.size} passage(s) déjà enregistré(s))` : ""}`)

  const bilan = await executerEvaluation({
    fournisseur,
    profil,
    dossier,
    cas,
    intervalleMs,
    journal: (message) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${message}`),
  })

  const fin = new Date().toISOString()
  const bilans = bilanDesCas(cas, await lirePassages(dossier))
  await writeFile(path.join(dossier, "resultats.json"), JSON.stringify(rapportJson(bilans, meta, fin), null, 2) + "\n")
  await writeFile(path.join(dossier, "rapport.md"), rapportMarkdown(bilans, meta, fin) + "\n")

  const reussis = bilans.filter((b) => b.verdict === "reussi").length
  const incomplets = bilans.filter((b) => b.verdict === "incomplet").length
  console.log(`\n${bilan.lances} appel(s), ${bilan.sautes} passage(s) repris.`)
  console.log(`Score : ${reussis} / ${bilans.length} cas réussis${incomplets ? `, ${incomplets} incomplet(s)` : ""}.`)
  console.log(`Rapport : ${path.relative(process.cwd(), path.join(dossier, "rapport.md"))}`)
  if (bilan.arrete) {
    console.log("Évaluation interrompue : relancer la même commande pour reprendre.")
    process.exitCode = 3
  }
}

main().catch((erreur: unknown) => {
  if (erreur instanceof ModeleError) console.error(`Erreur du modèle (${erreur.code}) : ${erreur.message}`)
  else if (erreur instanceof ProfilError) console.error(`Erreur : ${erreur.message}`)
  else if (erreur instanceof Error) console.error(`Erreur : ${erreur.message}`)
  else console.error("Erreur inattendue.")
  process.exitCode = 1
})
