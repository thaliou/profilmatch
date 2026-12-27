// npm run evals:comparer -- <dossier de référence> <dossier candidat> [autres…]
// Sans appel au modèle : affiche le tableau des mesures, et pour chaque mesure
// après la première, s'il faut garder le changement (améliore sans dégrader)
// par rapport à la mesure de référence (la première).

import { readFile } from "node:fs/promises"
import path from "node:path"
import { JeuEvaluationSchema } from "@/lib/questions"
import { decider, mesure, tableauMesures, type Mesure } from "./comparaison"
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
  const [reference, ...candidates] = mesures
  for (const candidate of candidates) {
    const d = decider(reference!, candidate)
    if (d.incomplets.length) {
      console.log(`\n${candidate.nom} par rapport à ${reference!.nom} : DÉCISION IMPOSSIBLE, erreurs techniques à rejouer (${d.incomplets.join(", ")})`)
      continue
    }
    const verdict = d.aRejouer.length
      ? `À REJOUER avant décision (perte de 2 passages ou plus : ${d.aRejouer.join(", ")})`
      : d.garder
        ? "GARDER"
        : "NE PAS GARDER"
    console.log(`\n${candidate.nom} par rapport à ${reference!.nom} : ${verdict}`)
    console.log(`  passages réussis en hausse : ${d.ameliore ? "oui" : "non"}${d.ameliorations.length ? ` (${d.ameliorations.join(", ")})` : ""}`)
    console.log(`  baisses : ${d.baisses.length ? d.baisses.join(", ") : "aucune"}`)
  }
}

main().catch((erreur: unknown) => {
  console.error(`Erreur : ${erreur instanceof Error ? erreur.message : String(erreur)}`)
  process.exitCode = 1
})
