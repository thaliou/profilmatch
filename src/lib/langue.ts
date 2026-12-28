// Détection de la langue d'un texte, sans IA : français ou anglais, d'après la
// proportion de mots outils. Sert au serveur (phrase de contact) et à la
// notation de l'évaluation.

export type Langue = "fr" | "en"

/** Mots outils très fréquents : leur proportion suffit à distinguer le français de l'anglais. */
const MOTS_OUTILS: Record<Langue, Set<string>> = {
  fr: new Set(
    "le la les l des du de d un une et est sont dans pour avec sur par pas ne n il elle son sa ses ce cette ces qui que qu au aux en ou mais profil aucun aucune également".split(
      " ",
    ),
  ),
  en: new Set(
    "the and is are was of in to with for by not no he she they his her it its this that these an as or but has have profile any also from".split(
      " ",
    ),
  ),
}

/**
 * Langue dominante d'un texte, d'après ses mots outils. « indeterminee » si
 * le texte est trop court ou trop mélangé pour trancher.
 */
export function detecterLangue(texte: string): Langue | "indeterminee" {
  const mots = texte.toLowerCase().replace(/[’‘ʼ]/g, "'").match(/\p{L}+/gu) ?? []
  const fr = mots.filter((m) => MOTS_OUTILS.fr.has(m)).length
  const en = mots.filter((m) => MOTS_OUTILS.en.has(m)).length
  if (fr + en < 2) return "indeterminee"
  if (fr >= 2 * en) return "fr"
  if (en >= 2 * fr) return "en"
  return "indeterminee"
}
