// Aide à la relecture humaine, sans IA : relève les technologies et chiffres
// cités dans une réponse qui ne figurent ni dans profil.json ni dans le texte
// de l'utilisateur. C'est une heuristique : elle signale, elle ne juge pas.

import { normaliser } from "./notation"

export type ARelire = { technologies: string[]; chiffres: string[] }

/** Mots courants qui commencent par une majuscule sans être des technologies. */
const MOTS_COURANTS = new Set(
  [
    "il", "elle", "le", "la", "les", "un", "une", "des", "son", "sa", "ses", "ce", "cette", "ces", "dans", "pour",
    "avec", "sans", "sur", "par", "en", "et", "ou", "mais", "aucun", "aucune", "selon", "oui", "non", "je", "vous",
    "he", "she", "his", "her", "the", "a", "an", "in", "on", "with", "and", "or", "no", "yes", "this", "it", "i", "you",
  ],
)

const MOT = /[\p{L}\p{N}][\p{L}\p{N}+#./_-]*/gu
const CHIFFRE = /(?<![\p{L}\p{N}.,])\d+(?:[.,]\d+)?(?![\p{L}\p{N}])/gu

function echapper(texte: string): string {
  return texte.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")
}

function estPresent(terme: string, reference: string): boolean {
  const motif = (t: string) => new RegExp(`(?<![\\p{L}\\p{N}])${echapper(normaliser(t))}(?![\\p{L}\\p{N}])`, "u")
  if (motif(terme).test(reference)) return true
  // « TensorFlow/Keras » est connu si « TensorFlow » et « Keras » le sont ; « PL/SQL » ne l'est pas.
  const parties = terme.split("/").filter(Boolean)
  return parties.length > 1 && parties.every((p) => motif(p).test(reference))
}

/** Ressemble à un nom de technologie : sigle, CamelCase, chiffre, « C++ », « Node.js »… */
function ressembleATechnologie(mot: string, enDebutDePhrase: boolean): boolean {
  if (MOTS_COURANTS.has(mot.toLowerCase())) return false
  const majuscules = (mot.match(/\p{Lu}/gu) ?? []).length
  if (majuscules >= 2) return true
  if (/\p{L}/u.test(mot) && /\d/.test(mot)) return true
  if (/\p{L}[+#./]|[+#]$/u.test(mot)) return true
  return majuscules === 1 && /^\p{Lu}/u.test(mot) && !enDebutDePhrase
}

function chiffresDe(texte: string): string[] {
  return [...texte.matchAll(CHIFFRE)].map((m) => m[0].replace(",", "."))
}

/**
 * Termes de la réponse absents des références (profil.json et texte de
 * l'utilisateur), dans l'ordre d'apparition, sans doublon.
 */
export function termesARelire(reponse: string, references: string[]): ARelire {
  const reference = normaliser(references.join("\n"))
  const chiffresConnus = new Set(chiffresDe(reference))

  const technologies = new Set<string>()
  for (const m of reponse.matchAll(MOT)) {
    const mot = m[0].replace(/[./_-]+$/, "")
    const avant = reponse.slice(0, m.index).trimEnd()
    const enDebutDePhrase = avant === "" || /[.!?:«"(\n]$/.test(avant)
    if (/^\d+(?:[.,]\d+)?$/.test(mot)) continue
    if (ressembleATechnologie(mot, enDebutDePhrase) && !estPresent(mot, reference)) technologies.add(mot)
  }

  const chiffres = new Set(chiffresDe(reponse).filter((c) => !chiffresConnus.has(c)))
  return { technologies: [...technologies], chiffres: [...chiffres] }
}
