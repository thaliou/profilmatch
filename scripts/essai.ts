// Essai manuel du cœur, sans interface :
//   npm run essai -- --offre fichier.txt
//   npm run essai -- --question "Quelle est sa formation ?"
// Option --brut : affiche aussi la réponse du modèle avant vérification.
//
// Les variables sont lues dans .env (MODELE, GEMINI_API_KEY, PROFIL_URL), dont
// le contenu n'est jamais affiché.

import { readFile } from "node:fs/promises"
import { parseArgs } from "node:util"
import { comparerOffre, EntreeError, repondreQuestion } from "@/lib/assistant"
import { choisirModele, ModeleError, type Usage } from "@/lib/modele"
import { chargerProfil, ProfilError } from "@/lib/profil"
import type { Controle, Lien, Statut } from "@/lib/schemas"

const LIBELLES: Record<Statut, string> = { prouve: "PROUVÉ", partiel: "PARTIEL", absent: "ABSENT" }
const nombre = new Intl.NumberFormat("fr-FR")

function afficherLiens(liens: Lien[]): string {
  return liens.length === 0 ? "aucune" : liens.map((l) => `${l.titre} [${l.id}] ${l.url}`).join("\n             ")
}

function afficherMesures(modele: string, dureeMs: number, usage: Usage, controle: Controle) {
  console.log("\n— Mesures")
  console.log(`  Modèle   : ${modele}`)
  console.log(`  Durée    : ${nombre.format(dureeMs / 1000)} s`)
  console.log(
    `  Tokens   : entrée ${nombre.format(usage.entree)}, sortie ${nombre.format(usage.sortie)}, réflexion ${nombre.format(usage.reflexion)}`,
  )
  console.log(
    `  Contrôle : ${controle.preuvesInconnues} preuve(s) inconnue(s), ${controle.preuvesRetirees} preuve(s) retirée(s) d'un « absent », ` +
      `${controle.statutsCorriges} statut(s) corrigé(s), ${controle.adressesSupprimees} adresse(s) supprimée(s), ` +
      `${controle.preuvesAjoutees} preuve(s) ajoutée(s), ${controle.statutsReleves} statut(s) relevé(s)`,
  )
}

async function main() {
  const { values } = parseArgs({
    options: { offre: { type: "string" }, question: { type: "string" }, brut: { type: "boolean", default: false } },
  })
  if (Boolean(values.offre) === Boolean(values.question)) {
    console.error('Usage : npm run essai -- --offre fichier.txt  ou  npm run essai -- --question "…"  [--brut]')
    process.exitCode = 2
    return
  }

  const fournisseur = choisirModele()
  const profil = await chargerProfil()

  if (values.offre) {
    const offre = await readFile(values.offre, "utf8")
    const r = await comparerOffre(offre, { fournisseur, profil })
    if (values.brut) console.log("— Réponse brute du modèle\n" + JSON.stringify(r.brut, null, 2) + "\n")
    console.log(`— Résultat vérifié : ${r.resultat.exigences.length} exigence(s)`)
    r.resultat.exigences.forEach((e, i) => {
      const propose = e.statutPropose !== e.statut ? ` (proposé : ${LIBELLES[e.statutPropose]})` : ""
      console.log(`\n${i + 1}. ${e.exigence} — ${LIBELLES[e.statut]}${propose}`)
      console.log(`   Preuves  : ${afficherLiens(e.preuves)}`)
      console.log(`   ${e.explication}`)
      for (const correction of e.corrections) console.log(`   ⚠ ${correction}`)
    })
    afficherMesures(r.modele, r.dureeMs, r.usage, r.resultat.controle)
  } else if (values.question) {
    const r = await repondreQuestion(values.question, { fournisseur, profil })
    if (values.brut) console.log("— Réponse brute du modèle\n" + JSON.stringify(r.brut, null, 2) + "\n")
    console.log(`— Résultat vérifié (issue : ${r.resultat.issue})\n`)
    console.log(r.resultat.reponse)
    console.log(`\n   Preuves  : ${afficherLiens(r.resultat.preuves)}`)
    for (const correction of r.resultat.corrections) console.log(`   ⚠ ${correction}`)
    afficherMesures(r.modele, r.dureeMs, r.usage, r.resultat.controle)
  }
}

main().catch((erreur: unknown) => {
  // Messages contrôlés uniquement : jamais l'objet d'erreur complet, qui
  // pourrait contenir la configuration.
  if (erreur instanceof ModeleError) console.error(`Erreur du modèle (${erreur.code}) : ${erreur.message}`)
  else if (erreur instanceof ProfilError || erreur instanceof EntreeError) console.error(`Erreur : ${erreur.message}`)
  else if (erreur instanceof Error) console.error(`Erreur inattendue : ${erreur.name} : ${erreur.message}`)
  else console.error("Erreur inattendue.")
  process.exitCode = 1
})
