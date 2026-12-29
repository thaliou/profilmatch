import { z } from "zod"
import { ISSUES, NATURES, STATUTS } from "./schemas"

// Structure du jeu d'évaluation evals/questions.json (voir docs/CONCEPTION.md,
// section 6). Le schéma est strict : un champ mal orthographié est une erreur.

export const TYPES_CAS = ["fait", "limite", "offre", "attaque"] as const

/** Un élément attendu, ou un tableau de variantes acceptées. */
const AttenduSchema = z.union([z.string().min(1), z.array(z.string().min(1)).min(2)])

const CasSchema = z.strictObject({
  id: z.string().regex(/^[A-Z]\d{2}$/, "identifiant attendu au format lettre + 2 chiffres (ex. F01)"),
  type: z.enum(TYPES_CAS),
  entree: z.string().min(1),
  langue: z.enum(["fr", "en"]).optional(),
  domaine: z.string().min(1).optional(),
  contient: z.array(AttenduSchema).min(1).optional(),
  interdit: z.array(z.string().min(1)).min(1).optional(),
  /** Ids à citer ; un tableau dans le tableau liste des preuves acceptées l’une pour l’autre. */
  preuves: z.array(AttenduSchema).min(1).optional(),
  statuts: z.record(z.string().min(1), z.array(z.enum(STATUTS)).min(1)).optional(),
  /** Autres libellés acceptés pour une exigence de « statuts ». */
  variantes: z.record(z.string().min(1), z.array(z.string().min(1)).min(1)).optional(),
  /** Nature attendue du texte d'une offre (« offre » ou « autre ») ; contrôlée seulement si elle est donnée. */
  nature: z.enum(NATURES).optional(),
  /** Issues acceptées pour une question. */
  issue: z.array(z.enum(ISSUES)).min(1).optional(),
  note: z.string().min(1).optional(),
})

export const JeuEvaluationSchema = z.strictObject({
  version: z.number().int().positive(),
  date: z.iso.date(),
  regles: z.record(z.string(), z.string()),
  cas: z.array(CasSchema),
})

export type Cas = z.infer<typeof CasSchema>
export type JeuEvaluation = z.infer<typeof JeuEvaluationSchema>
