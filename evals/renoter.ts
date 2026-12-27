// npm run evals:renoter -- --dossier evals/resultats/AAAA-MM-JJ-modele
// Renote une évaluation enregistrée avec la notation actuelle, sans appel au
// modèle, et écrit relecture.md à côté du rapport (rapport.md n'est pas modifié).

import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { parseArgs } from "node:util"
import { JeuEvaluationSchema } from "@/lib/questions"
import { empreinte, lirePassages, type Meta } from "./execution"
import { relectureMarkdown, renoter } from "./renotation"

async function main() {
  const { values } = parseArgs({ options: { dossier: { type: "string" } } })
  if (!values.dossier) throw new Error("Usage : npm run evals:renoter -- --dossier evals/resultats/AAAA-MM-JJ-modele")
  const dossier = path.resolve(values.dossier)

  const meta = JSON.parse(await readFile(path.join(dossier, "meta.json"), "utf8")) as Meta
  const questionsBrut = await readFile(new URL("./questions.json", import.meta.url), "utf8")
  if (empreinte(questionsBrut) !== meta.empreintes.questions) {
    throw new Error("evals/questions.json a changé depuis cette évaluation : renotation refusée.")
  }
  const jeu = JeuEvaluationSchema.parse(JSON.parse(questionsBrut))
  const cas = jeu.cas.filter((c) => meta.cas.includes(c.id))

  const avant = await lirePassages(dossier)
  const apres = renoter(cas, avant)
  const date = new Date().toISOString().slice(0, 10)
  await writeFile(path.join(dossier, "relecture.md"), relectureMarkdown(cas, avant, apres, meta, date) + "\n")
  console.log(`Écrit : ${path.relative(process.cwd(), path.join(dossier, "relecture.md"))}`)
}

main().catch((erreur: unknown) => {
  console.error(`Erreur : ${erreur instanceof Error ? erreur.message : String(erreur)}`)
  process.exitCode = 1
})
