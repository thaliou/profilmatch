// Intitulé du poste : le modèle le renvoie dans « poste » ; une exigence qui ne
// fait que le recopier est retirée par le serveur (verification.ts).

/** Nom d'un métier ou d'un rôle : il fait d'un libellé un intitulé de poste. */
const METIER =
  /(?<![\p{L}])(ingénieure?s?|engineers?|analystes?|analysts?|développeur(?:se)?s?|developers?|data scientists?|techniciens?|technicienne|administrat(?:eur|rice)s?|consultante?s?|architectes?|architects?|intégrat(?:eur|rice)s?|chef de projet)(?![\p{L}])/iu
/** Diplôme ou études : une exigence, même si un métier y est nommé. */
const FORMATION =
  /(?<![\p{L}])(diplômée?s?|diplôme|master|licence|bachelor|bac|école|ecole|cycle|formation|étudiante?s?|etudiante?s?|degree|student|graduate)(?![\p{L}])/iu
/** Libellé de stage, d'alternance ou de poste. */
const STAGE = /(?<![\p{L}])(stage|stagiaire|intern|internship|alternance|apprentissage|poste)(?![\p{L}])/iu
/** Durée ou date : un « Stage de 6 mois » est une durée, pas un intitulé. */
const DUREE_OU_DATE =
  /\d+\s*(?:-\s*)?(?:mois|months?|month|semaines?|weeks?|ans?|years?)(?![\p{L}])|(?<![\p{L}])(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|january|february|march|april|june|july|august|september|october|november|december|20\d\d)(?![\p{L}])/iu

/**
 * Le libellé est-il un intitulé de poste (« Stage ingénieur données »,
 * « Data analyst intern ») plutôt qu'une exigence ? Oui s'il nomme un métier ;
 * oui s'il ne dit que « stage », « intern »… sans durée ni date. « Stage de
 * 6 mois » est une durée.
 */
export function estIntitule(libelle: string): boolean {
  // Un diplôme ou des études demandés restent une exigence (« Diplôme d'ingénieur »).
  if (FORMATION.test(libelle)) return false
  if (METIER.test(libelle)) return true
  return STAGE.test(libelle) && !DUREE_OU_DATE.test(libelle)
}

/** Minuscules, sans accents ; tout ce qui n'est ni lettre ni chiffre devient une espace. */
export function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
}

/**
 * Le libellé est-il contenu dans le poste, ou l'inverse (mots entiers, après
 * normalisation) ? Un texte vide ne correspond jamais.
 */
export function correspondAuPoste(libelle: string, poste: string): boolean {
  const a = normaliser(libelle)
  const b = normaliser(poste)
  if (!a || !b) return false
  return ` ${b} `.includes(` ${a} `) || ` ${a} `.includes(` ${b} `)
}

/** Exigence à retirer : un intitulé de poste qui recopie le champ « poste ». */
export function recopieLePoste(libelle: string, poste: string): boolean {
  return estIntitule(libelle) && correspondAuPoste(libelle, poste)
}
