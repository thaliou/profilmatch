// npm run evals
// Mesure la version actuelle sur evals/questions.json : 3 passages par cas,
// rapport dans evals/resultats/AAAA-MM-JJ-<modèle>/.
//
// Options :
//   --jeu reglage     mesurer evals/reglage.json (réglages) ; exige --etiquette
//                     et un dépôt sans modification non commitée
//   --jeu controle    mesurer evals/controle.json (contrôle final sur des cas
//                     inédits, lancé une seule fois) ; exige un dépôt commité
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
import { calculerEmpreintes, executerEvaluation, lirePassages, preparerDossier, type Meta } from "./execution"
import { etendreMeta } from "./dossier"
import { bilanDesCas, rapportJson, rapportMarkdown } from "./rapport"

const INTERVALLE_DEFAUT_MS = 13_000
const JEUX = { questions: "./questions.json", reglage: "./reglage.json", controle: "./controle.json" } as const

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim()

/** Commit mesuré ; « +modifié » si des fichiers suivis ont changé depuis. */
function commitCourant(): string {
  const modifie = git("status", "--porcelain", "--untracked-files=no") !== ""
  return git("rev-parse", "--short", "HEAD") + (modifie ? "+modifié" : "")
}

/**
 * Fichiers qui déterminent les résultats d'une mesure : code du serveur,
 * exécution, notation, relecture et dépendances. Ni les résultats publiés, ni
 * les outils de comparaison et de rapport.
 */
const CODE_MESURE = ["src", "evals/execution.ts", "evals/notation.ts", "evals/relecture.ts", "package-lock.json"]

/** Le code qui détermine les résultats est-il identique entre ces deux commits ? */
function memeCodeMesure(commitA: string, commitB: string): boolean {
  try {
    return git("rev-parse", commitA) === git("rev-parse", commitB) || git("diff", "--name-only", commitA, commitB, "--", ...CODE_MESURE) === ""
  } catch {
    return false
  }
}

/**
 * Reprise après un commit qui ne touche pas au code mesuré (par exemple les
 * résultats partiels commités) : on garde le commit d'origine de la mesure.
 */
async function codeDeReprise(dossier: string, code: string): Promise<string> {
  let origine: string | undefined
  try {
    origine = (JSON.parse(await readFile(path.join(dossier, "meta.json"), "utf8")) as Meta).empreintes.code
  } catch {
    return code
  }
  if (!origine || origine === code || origine.endsWith("+modifié") || code.endsWith("+modifié")) return code
  if (!memeCodeMesure(origine, "HEAD")) return code
  console.log(`Reprise : commit ${code}, code mesuré identique au commit d'origine ${origine}.`)
  return origine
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
  if (nomJeu === "controle" && code.endsWith("+modifié")) {
    throw new Error("Commitez d'abord : le contrôle final doit correspondre à un commit.")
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

  const debut = new Date().toISOString()
  const sousDossier = nomJeu === "questions" ? "" : `${nomJeu}/`
  const nomDossier = [debut.slice(0, 10), fournisseur.nom, etiquette, partiel ? "partiel" : undefined].filter(Boolean).join("-")
  const dossier = values.dossier ?? fileURLToPath(new URL(`./resultats/${sousDossier}${nomDossier}`, import.meta.url))
  const empreintes = calculerEmpreintes(fournisseur.nom, profil, questionsBrut, await codeDeReprise(dossier, code))
  const demandee = { cas: cas.map((c) => c.id), partiel }
  const existante = await preparerDossier(dossier, {
    debut,
    empreintes,
    ...demandee,
    jeu: nomJeu,
    ...(etiquette ? { etiquette } : {}),
  })
  const meta = await etendreMeta(dossier, existante, demandee)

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
