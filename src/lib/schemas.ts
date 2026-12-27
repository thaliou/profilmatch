import { z } from "zod"

// Structures que le modèle doit renvoyer (sortie structurée), puis structures
// vérifiées par le serveur (voir docs/CONCEPTION.md, section 3).

export const STATUTS = ["prouve", "partiel", "absent"] as const
export type Statut = (typeof STATUTS)[number]

export const ISSUES = ["repondu", "non_trouve", "refuse"] as const
export type Issue = (typeof ISSUES)[number]

export const MAX_EXIGENCES = 15

const PreuvesSchema = z.array(z.string()).describe("Identifiants d'éléments du profil, recopiés exactement.")

export const ComparaisonSchema = z.strictObject({
  exigences: z
    .array(
      z.strictObject({
        exigence: z.string().min(1).describe("Exigence de l'offre, libellé court."),
        statut: z.enum(STATUTS),
        preuves: PreuvesSchema,
        explication: z.string().describe("Une ou deux phrases fondées sur les éléments cités."),
      }),
    )
    .max(MAX_EXIGENCES),
})

export const ReponseSchema = z.strictObject({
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
}

export type ExigenceVerifiee = {
  exigence: string
  statut: Statut
  /** Statut proposé par le modèle, avant vérification. */
  statutPropose: Statut
  preuves: Lien[]
  explication: string
  /** Raisons des corrections, en français. */
  corrections: string[]
}

export type ComparaisonVerifiee = { exigences: ExigenceVerifiee[]; controle: Controle }

export type ReponseVerifiee = {
  reponse: string
  issue: Issue
  preuves: Lien[]
  corrections: string[]
  controle: Controle
}
