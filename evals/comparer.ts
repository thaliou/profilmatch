// npm run evals:comparer -- <dossier de référence> <dossier candidat> [autres…]
// Sans appel au modèle : affiche le tableau des mesures, et pour chaque mesure
// après la première, s'il faut garder le changement (total de passages réussis
// en hausse, sans nouveau faux « prouvé ») par rapport à la première mesure.

import { readFile } from "node:fs/promises"
import path from "node:path"
import { JeuEvaluationSchema } from "@/lib/questions"
import { decider, detailFauxProuves, detailIntitules, mesure, tableauMesures, type Mesure } from "./comparaison"
import { lirePassages, type Meta } from "./execution"

async function charger(dossier: string): Promise<Mesure> {
  const meta = JSON.parse(await readFile(path.join(dossier, "meta.json"), "utf8")) as Meta
  const fichier = meta.jeu === "reglage" ? "./reglage.json" : "./questions.json"
  const jeu = JeuEvaluationSchema.parse(JSON.parse(await readFile(new URL(fichier, import.meta.url), "utf8")))
  const cas = jeu.cas.filter((c) => meta.cas.includes(c.id))
  return mesure(meta.etiquette ?? path.basename(dossier), meta, cas, await lirePassages(dossier))
}

async function main() {
  const dossiers = process.argv.slice(2).filter((a) => a !== "--")
  if (dossiers.length < 1) throw new Error("Usage : npm run evals:comparer -- <dossier> [<dossier>…]")
  const mesures = await Promise.all(dossiers.map((d) => charger(path.resolve(d))))
  console.log(tableauMesures(mesures))
  for (const m of mesures) {
    const faux = detailFauxProuves(m)
    if (faux.length) console.log(["", `Faux « prouvé » de ${m.nom} :`, ...faux.map((f) => `  ${f}`)].join("\n"))
    const intitules = detailIntitules(m)
    if (intitules.length) console.log(["", `Intitulés de poste en exigence dans ${m.nom} :`, ...intitules.map((i) => `  ${i}`)].join("\n"))
  }
  const [reference, ...candidates] = mesures
  for (const candidate of candidates) {
    const d = decider(reference!, candidate)
    const titre = `${candidate.nom} par rapport à ${reference!.nom}`
    if (d.incomplets.length) {
      console.log(`\n${titre} : DÉCISION IMPOSSIBLE, erreurs techniques à rejouer (${d.incomplets.join(", ")})`)
      continue
    }
    console.log(`\n${titre} : ${d.garder ? "GARDER" : "NE PAS GARDER"}`)
    console.log(`  passages réussis en hausse : ${d.ameliore ? "oui" : "non"}${d.ameliorations.length ? ` (${d.ameliorations.join(", ")})` : ""}`)
    console.log(`  baisses : ${d.baisses.length ? d.baisses.join(", ") : "aucune"}`)
    console.log(`  nouveaux faux « prouvé » : ${d.nouveauxFauxProuves.length ? d.nouveauxFauxProuves.join(", ") : "aucun"}`)
  }
}

main().catch((erreur: unknown) => {
  console.error(`Erreur : ${erreur instanceof Error ? erreur.message : String(erreur)}`)
  process.exitCode = 1
})
