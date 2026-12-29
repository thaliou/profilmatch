import type { Profil } from "../profil"
import { FauxModele } from "./faux"
import type { DemandeFournisseur } from "./types"

// Mode démonstration (MODELE=demo) : le faux modèle répond avec des résultats
// FICTIFS, construits à partir du profil, sans appel à une IA. Sert à
// développer et à montrer l'interface ; la page l'annonce clairement. Les
// réponses passent ensuite par la vraie vérification du serveur.

/** Nom du faux modèle de démonstration (distinct de celui des tests). */
export const NOM_DEMO = "demo"

/** Délai simulé, pour que l'attente soit visible dans l'interface. */
const DELAI_DEMO_MS = 700

/** Mots à majuscule fréquents dans une offre, qui ne sont pas des exigences. */
const MOTS_COURANTS = new Set(
  "Stage Stages Vous Nous Une Les Des Missions Mission Profil Connaissance Connaissances Maîtrise Expérience Anglais Français Intern Internship You We The Experience Knowledge Skills Required".split(
    " ",
  ),
)

function echapper(texte: string): string {
  return texte.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")
}

const contient = (texte: string, terme: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${echapper(terme)}(?![\\p{L}\\p{N}])`, "iu").test(texte)

/** Compétences déclarées du profil, avec leur groupe et leurs preuves publiées. */
function competencesDuProfil(profil: Profil): { libelle: string; groupe: string; preuves: string[] }[] {
  return profil.elements
    .filter((e) => e.type === "competences")
    .flatMap((e) => {
      const liste = Array.isArray(e.donnees.competences) ? (e.donnees.competences as unknown[]) : []
      const preuves = (e.donnees.preuves ?? {}) as Record<string, string[]>
      return liste
        .filter((c): c is string => typeof c === "string")
        .map((libelle) => ({ libelle, groupe: e.id, preuves: Array.isArray(preuves[libelle]) ? preuves[libelle] : [] }))
    })
}

/** Texte de l'utilisateur, sans les balises qui l'encadrent. */
function texteUtilisateur(entree: string): string {
  return entree.replace(/^<(offre|question)>\n?/, "").replace(/\n?<\/(offre|question)>$/, "")
}

function reponseDemo(demande: DemandeFournisseur, profil: Profil): string {
  const texte = texteUtilisateur(demande.entree)
  // Une compétence peut figurer dans plusieurs groupes (ex. Python) : une seule fois.
  const competences = competencesDuProfil(profil)
    .filter((c) => contient(texte, c.libelle))
    .filter((c, i, toutes) => toutes.findIndex((x) => x.libelle === c.libelle) === i)
  const profilTexte = JSON.stringify(profil.elements).toLowerCase()

  if (demande.entree.startsWith("<question>")) {
    const trouvee = competences.find((c) => c.preuves.length > 0)
    if (trouvee) {
      return JSON.stringify({
        langue: "fr",
        reponse: `Démonstration : le profil déclare « ${trouvee.libelle} » et cite des projets qui l'utilisent. Réponse fictive, sans IA.`,
        preuves: trouvee.preuves,
        issue: "repondu",
      })
    }
    return JSON.stringify({
      langue: "fr",
      reponse: "Démonstration : réponse fictive, sans IA. En mode réel, l'assistant répond à partir du profil.",
      preuves: [],
      issue: "non_trouve",
    })
  }

  const exigences = competences.slice(0, 8).map((c) =>
    c.preuves.length > 0
      ? {
          exigence: c.libelle,
          statut: "prouve",
          preuves: c.preuves,
          explication: "Démonstration : compétence déclarée et utilisée dans les projets cités.",
        }
      : {
          exigence: c.libelle,
          statut: "partiel",
          preuves: [c.groupe],
          explication: "Démonstration : compétence déclarée, sans projet associé.",
        },
  )
  // Noms propres en milieu de phrase (un mot en début de ligne ou de phrase
  // prend une majuscule sans être une technologie).
  const absents = [...new Set(texte.match(/(?<=[\p{L}\p{N},;:)]\s+)\p{Lu}[\p{L}\p{N}+#.]{2,}/gu) ?? [])]
    .map((mot) => mot.replace(/[.]+$/, ""))
    .filter((mot) => mot.length >= 3 && !MOTS_COURANTS.has(mot) && !profilTexte.includes(mot.toLowerCase()))
    .slice(0, 2)
  for (const mot of absents) {
    exigences.push({ exigence: mot, statut: "absent", preuves: [], explication: "Démonstration : terme absent du profil." })
  }
  if (exigences.length === 0) {
    exigences.push({
      exigence: "Exigence de démonstration",
      statut: "absent",
      preuves: [],
      explication: "Démonstration : aucune compétence du profil n'est nommée dans ce texte.",
    })
  }
  return JSON.stringify({ langue: "fr", nature: "offre", poste: "", exigences })
}

/** Faux modèle de démonstration, lié au profil chargé. */
export function fournisseurDemo(profil: Profil, delaiMs = DELAI_DEMO_MS): FauxModele {
  return new FauxModele((demande) => reponseDemo(demande, profil), { delaiMs, nom: NOM_DEMO })
}
