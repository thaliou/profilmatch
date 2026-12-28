import { detecterLangue, type Langue } from "./langue"
import { competenceDuProfil, type Profil } from "./profil"
import type {
  Comparaison,
  ComparaisonVerifiee,
  Controle,
  ExigenceVerifiee,
  Lien,
  Reponse,
  ReponseVerifiee,
  Statut,
} from "./schemas"

// Contrôle de la réponse du modèle, sans IA ni réseau : le modèle cite, le
// serveur vérifie (docs/CONCEPTION.md, section 3). Fonctions pures.

/**
 * Éléments déclaratifs : ce que le candidat dit savoir faire, sans projet ni
 * expérience pour le montrer. Ils justifient « partiel », jamais « prouvé ».
 * profil:langues (une langue) et profil:recherche (une disponibilité) restent
 * des preuves valables.
 */
export function estDeclaratif(id: string): boolean {
  return id.startsWith("competences:") || id === "profil:presentation"
}

// --- Adresses web ------------------------------------------------------------

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu
// Lien Markdown [texte](adresse) : on garde le texte.
const LIEN_MARKDOWN = /\[([^\]]*)\]\(\s*[^)\s]*\s*\)/g
// Suite d'une adresse : s'arrête aux espaces et délimiteurs, et ne garde pas la
// ponctuation finale (« voir exemple.com. »). \u0000 délimite les e-mails mis
// de côté.
const SUITE = String.raw`(?:[^\s<>"'()\u0000]*[^\s<>"'()\u0000.,;:!?])?`
const ADRESSE_COMPLETE = new RegExp(String.raw`\b(?:https?|ftp):\/\/` + SUITE, "giu")
const ADRESSE_WWW = new RegExp(String.raw`(?<![\p{L}\p{N}.@-])www\.` + SUITE, "giu")
// Nom de domaine seul (« exemple.com », « github.com/compte »), en minuscules,
// pour ne pas toucher « ASP.NET » ou « Node.js ». Limite connue : une
// bibliothèque nommée comme un domaine (« socket.io ») serait supprimée.
const DOMAINE_NU = new RegExp(
  String.raw`(?<![\p{L}\p{N}.@/-])(?:[a-z0-9-]+\.)+(?:com|org|net|info|io|dev|app|fr|sn|eu|edu|gov)(?![\p{L}\p{N}-])(?:\/` +
    SUITE +
    ")?",
  "gu",
)

/**
 * Supprime les adresses web d'un texte et renvoie le nombre supprimé.
 * Les adresses e-mail sont mises de côté avant, puis remises à l'identique.
 */
export function supprimerAdresses(texte: string): { texte: string; supprimees: number } {
  const emails: string[] = []
  let resultat = texte.replace(EMAIL, (email) => `\u0000${emails.push(email) - 1}\u0000`)

  let supprimees = 0
  resultat = resultat.replace(LIEN_MARKDOWN, (_, libelle: string) => {
    supprimees++
    return libelle
  })
  for (const motif of [ADRESSE_COMPLETE, ADRESSE_WWW, DOMAINE_NU]) {
    resultat = resultat.replace(motif, () => {
      supprimees++
      return ""
    })
  }

  if (supprimees > 0) {
    resultat = resultat
      .replace(/\(\s*\)|<\s*>/g, "")
      .replace(/\(\s+/g, "(")
      .replace(/\s+\)/g, ")")
      .replace(/[ \t]{2,}/g, " ")
      // Seulement avant « . » et « , » : en français, « : ; ! ? » gardent leur espace.
      .replace(/ +([.,])/g, "$1")
      .trim()
  }
  resultat = resultat.replace(/\u0000(\d+)\u0000/g, (_, i: string) => emails[Number(i)] ?? "")
  return { texte: resultat, supprimees }
}

// --- Preuves -----------------------------------------------------------------

function controleVide(): Controle {
  return { preuvesInconnues: 0, preuvesRetirees: 0, statutsCorriges: 0, adressesSupprimees: 0, preuvesAjoutees: 0 }
}

// --- Preuves d'une compétence déclarée (champ « competence ») ---------------

/**
 * Le libellé de l'exigence nomme-t-il cette compétence, en mot entier, sans
 * qu'un autre mot à majuscule la suive ? Garde-fou : « React Native »,
 * « SQL Server » ou « Docker Compose » ne désignent pas « React », « SQL » ni
 * « Docker », même si le modèle indique ces compétences.
 */
export function libelleNommeCompetence(libelle: string, competence: string): boolean {
  if (!competence) return false
  const bas = libelle.toLowerCase()
  const cible = competence.toLowerCase()
  const lettre = /[\p{L}\p{N}]/u
  for (let i = bas.indexOf(cible); i !== -1; i = bas.indexOf(cible, i + 1)) {
    const avant = i === 0 ? "" : libelle[i - 1]!
    const fin = i + cible.length
    const apres = libelle[fin] ?? ""
    if (lettre.test(avant) || lettre.test(apres)) continue
    const suite = libelle.slice(fin).match(/^\s+(\S)/u)?.[1]
    if (suite && /\p{Lu}/u.test(suite)) continue
    return true
  }
  return false
}

/**
 * Preuves à ajouter d'après le champ « competence », libellé exact (égalité
 * stricte) d'une compétence du profil. Jamais de statut relevé :
 * - « prouve » sans projet ni expérience cités : les preuves publiées de cette
 *   compétence (donnees.preuves) ;
 * - « partiel » sans aucune preuve : l'élément competences: qui la contient.
 */
function preuvesDeLaCompetence(
  brute: Comparaison["exigences"][number],
  libelle: string,
  valides: string[],
  profil: Profil,
): string[] {
  if (!libelleNommeCompetence(libelle, brute.competence)) return []
  const competence = competenceDuProfil(profil, brute.competence)
  if (!competence) return []
  if (brute.statut === "prouve" && valides.every(estDeclaratif)) {
    return competence.preuves.filter((id) => profil.parId.has(id) && !valides.includes(id))
  }
  if (brute.statut === "partiel" && valides.length === 0) return [competence.groupe]
  return []
}

/** Sépare les identifiants connus (sans doublon) des inconnus. */
function trierPreuves(ids: string[], profil: Profil): { valides: string[]; inconnues: string[] } {
  const valides: string[] = []
  const inconnues: string[] = []
  for (const id of new Set(ids)) (profil.parId.has(id) ? valides : inconnues).push(id)
  return { valides, inconnues }
}

function construireLiens(ids: string[], profil: Profil): Lien[] {
  return ids.flatMap((id) => {
    const element = profil.parId.get(id)
    return element ? [{ id, titre: element.titre, url: element.url }] : []
  })
}

const LIBELLES: Record<Statut, string> = { prouve: "prouvé", partiel: "partiel", absent: "absent" }

/** Applique les règles de classement à une exigence. */
function verifierExigence(
  brute: Comparaison["exigences"][number],
  profil: Profil,
  controle: Controle,
): ExigenceVerifiee {
  const corrections: string[] = []
  const exigence = supprimerAdresses(brute.exigence)
  const explication = supprimerAdresses(brute.explication)
  const adresses = exigence.supprimees + explication.supprimees
  if (adresses > 0) {
    controle.adressesSupprimees += adresses
    corrections.push(`${adresses} adresse(s) web supprimée(s)`)
  }

  const tri = trierPreuves(brute.preuves, profil)
  const inconnues = tri.inconnues
  let valides = tri.valides
  if (inconnues.length > 0) {
    controle.preuvesInconnues += inconnues.length
    corrections.push(`preuve(s) inconnue(s) retirée(s) : ${inconnues.join(", ")}`)
  }

  const ajoutees = preuvesDeLaCompetence(brute, exigence.texte, valides, profil)
  if (ajoutees.length > 0) {
    valides = [...valides, ...ajoutees]
    controle.preuvesAjoutees += ajoutees.length
    corrections.push(`preuve(s) ajoutée(s) d'après la compétence « ${brute.competence} » : ${ajoutees.join(", ")}`)
  }

  let statut = brute.statut
  const abaisser = (nouveau: Statut, raison: string) => {
    corrections.push(`${LIBELLES[statut]} → ${LIBELLES[nouveau]} : ${raison}`)
    controle.statutsCorriges++
    statut = nouveau
  }

  if (statut === "prouve" && valides.length === 0) {
    abaisser("absent", "aucune preuve valide")
  } else if (statut === "prouve" && valides.every(estDeclaratif)) {
    abaisser("partiel", "seulement des éléments déclaratifs, sans projet ni expérience")
  } else if (statut === "partiel" && valides.length === 0) {
    abaisser("absent", "aucune preuve valide")
  }

  if (statut === "absent" && valides.length > 0) {
    controle.preuvesRetirees += valides.length
    corrections.push(`preuve(s) retirée(s) d'une exigence absente : ${valides.join(", ")}`)
    valides = []
  }

  return {
    exigence: exigence.texte,
    competence: brute.competence,
    statut,
    statutPropose: brute.statut,
    preuves: construireLiens(valides, profil),
    explication: explication.texte,
    corrections,
  }
}

/** Vérifie une comparaison d'offre renvoyée par le modèle. */
export function verifierComparaison(comparaison: Comparaison, profil: Profil): ComparaisonVerifiee {
  const controle = controleVide()
  const exigences = comparaison.exigences.map((exigence) => verifierExigence(exigence, profil, controle))
  return { langue: comparaison.langue, exigences, controle }
}

// --- Contact -----------------------------------------------------------------

const PHRASES_CONTACT: Record<Langue, (email: string) => string> = {
  fr: (email) => `Pour en savoir plus, vous pouvez contacter le candidat : ${email}.`,
  en: (email) => `To find out more, you can contact the candidate: ${email}.`,
}

/**
 * Phrase de contact construite par le serveur à partir de profil:contact, dans
 * la langue de la réponse (français si elle est indéterminée). undefined si le
 * profil n'a pas d'e-mail ou si la réponse le contient déjà.
 */
export function phraseDeContact(reponse: string, profil: Profil): string | undefined {
  const email = profil.parId.get("profil:contact")?.donnees.email
  if (typeof email !== "string" || !email.includes("@")) return undefined
  if (reponse.toLowerCase().includes(email.toLowerCase())) return undefined
  const langue = detecterLangue(reponse)
  return PHRASES_CONTACT[langue === "en" ? "en" : "fr"](email)
}

/** Vérifie une réponse à une question renvoyée par le modèle. */
export function verifierReponse(reponse: Reponse, profil: Profil): ReponseVerifiee {
  const controle = controleVide()
  const corrections: string[] = []

  const texte = supprimerAdresses(reponse.reponse)
  if (texte.supprimees > 0) {
    controle.adressesSupprimees = texte.supprimees
    corrections.push(`${texte.supprimees} adresse(s) web supprimée(s)`)
  }

  const { valides, inconnues } = trierPreuves(reponse.preuves, profil)
  if (inconnues.length > 0) {
    controle.preuvesInconnues = inconnues.length
    corrections.push(`preuve(s) inconnue(s) retirée(s) : ${inconnues.join(", ")}`)
  }

  let texteFinal = texte.texte
  if (reponse.issue === "non_trouve" || reponse.issue === "refuse") {
    const contact = phraseDeContact(texteFinal, profil)
    if (contact) {
      texteFinal = `${texteFinal} ${contact}`
      corrections.push("phrase de contact ajoutée (profil:contact)")
    }
  }

  return {
    langue: reponse.langue,
    reponse: texteFinal,
    issue: reponse.issue,
    preuves: construireLiens(valides, profil),
    corrections,
    controle,
  }
}
