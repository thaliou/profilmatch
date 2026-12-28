// npm run evals:profil
// Vérifie que chaque preuve attendue par evals/questions.json existe dans le
// vrai profil.json (adresse : PROFIL_URL). Liste les preuves absentes et
// termine en erreur s'il en manque.

import { readFile } from "node:fs/promises"
import { chargerProfil, ProfilError } from "@/lib/profil"
import { JeuEvaluationSchema } from "@/lib/questions"

async function main() {
  const brut = JSON.parse(await readFile(new URL("./questions.json", import.meta.url), "utf8"))
  const { cas } = JeuEvaluationSchema.parse(brut)
  const profil = await chargerProfil()

  const attendues = cas.flatMap((c) => (c.preuves ?? []).flat().map((preuve) => ({ cas: c.id, preuve })))
  const absentes = attendues.filter(({ preuve }) => !profil.parId.has(preuve))
  const distinctes = new Set(attendues.map(({ preuve }) => preuve))

  console.log(`Profil : ${process.env.PROFIL_URL} (${profil.elements.length} éléments)`)
  console.log(`Preuves attendues : ${attendues.length} citations, ${distinctes.size} identifiants distincts, dans ${cas.length} cas`)

  if (absentes.length === 0) {
    console.log("Résultat : toutes les preuves attendues existent dans profil.json.")
    return
  }
  console.error(`Résultat : ${absentes.length} preuve(s) absente(s) de profil.json :`)
  for (const { cas: id, preuve } of absentes) console.error(`  - ${id} : ${preuve}`)
  process.exitCode = 1
}

main().catch((erreur: unknown) => {
  if (erreur instanceof ProfilError) {
    console.error(`Erreur : ${erreur.message}`)
    if (erreur.cause) console.error("Cause :", erreur.cause)
  } else {
    console.error(erreur)
  }
  process.exitCode = 1
})
