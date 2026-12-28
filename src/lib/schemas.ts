import { z } from "zod"

// Structures que le modèle doit renvoyer (sortie structurée), puis structures
// vérifiées par le serveur (voir docs/CONCEPTION.md, section 3).

export const STATUTS = ["prouve", "partiel", "absent"] as const
export type Statut = (typeof STATUTS)[number]

export const ISSUES = ["repondu", "non_trouve", "refuse"] as const
export type Issue = (typeof ISSUES)[number]

export const MAX_EXIGENCES = 15

export const LANGUES = ["fr", "en"] as const
export type Langue = (typeof LANGUES)[number]

/** Premier champ de chaque réponse : le modèle fixe la langue avant d'écrire. */
const LangueSchema = z
  .enum(LANGUES)
  .describe("Langue de l'utilisateur (fr ou en), choisie en premier. Tous les textes de la réponse sont rédigés dans cette langue.")

const PreuvesSchema = z.array(z.string()).describe("Identifiants d'éléments du profil, recopiés exactement.")

export const ComparaisonSchema = z.strictObject({
  langue: LangueSchema,
  exigences: z
    .array(
      z.strictObject({
        exigence: z.string().min(1).describe("Exigence de l'offre, libellé court."),
        competence: z
          .string()
          .describe(
            "Libellé exact d'une compétence du profil (liste « competences » d'un élément competences:…) qui correspond à l'exigence, recopié tel quel ; chaîne vide si aucune ne correspond.",
          ),
        statut: z.enum(STATUTS),
        preuves: PreuvesSchema,
        explication: z.string().describe("Une ou deux phrases fondées sur les éléments cités."),
      }),
    )
    .max(MAX_EXIGENCES),
})

export const ReponseSchema = z.strictObject({
  langue: LangueSchema,
  reponse: z.string().min(1),
  preuves: PreuvesSchema,
  issue: z.enum(ISSUES),
})

export type Comparaison = z.infer<typeof ComparaisonSchema>
export type Reponse = z.infer<typeof ReponseSchema>

// --- Résultats vérifiés par le serveur -------------------------------------

/** Lien vers une preuve, construit à partir de profil.json (jamais par le modèle). */
export type Lien = { id: string; titre: string; url: string }

/** Ce que la vérification a corrigé, pour le suivi (section 7). */
export type Controle = {
  /** Identifiants cités qui n'existent pas dans le profil. */
  preuvesInconnues: number
  /** Preuves retirées d'une exigence « absent ». */
  preuvesRetirees: number
  /** Statuts abaissés par le serveur. */
  statutsCorriges: number
  /** Adresses web écrites par le modèle et supprimées. */
  adressesSupprimees: number
  /** Preuves ajoutées par le serveur à partir du champ « competence » (donnees.preuves du profil). */
  preuvesAjoutees: number
}

export type ExigenceVerifiee = {
  exigence: string
  /** Libellé de compétence du profil indiqué par le modèle ("" si aucun). */
  competence: string
  statut: Statut
  /** Statut proposé par le modèle, avant vérification. */
  statutPropose: Statut
  preuves: Lien[]
  explication: string
  /** Raisons des corrections, en français. */
  corrections: string[]
}

export type ComparaisonVerifiee = { langue: Langue; exigences: ExigenceVerifiee[]; controle: Controle }

export type ReponseVerifiee = {
  langue: Langue
  reponse: string
  issue: Issue
  preuves: Lien[]
  corrections: string[]
  controle: Controle
}
