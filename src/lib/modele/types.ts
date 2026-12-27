// Interface commune à tous les fournisseurs de modèle : changer de fournisseur
// ne touche ni aux consignes ni à la vérification (docs/CONCEPTION.md, section 4).

/** Tokens consommés par un appel. */
export type Usage = { entree: number; sortie: number; reflexion: number }

export type DemandeFournisseur = {
  /** Consignes système (règles et profil). */
  consignes: string
  /** Texte de l'utilisateur, déjà encadré comme une donnée. */
  entree: string
  /** Schéma JSON que la réponse doit respecter. */
  schema: Record<string, unknown>
  /** Annulé quand le délai maximum est atteint. */
  signal: AbortSignal
}

export type ReponseFournisseur = { texte: string; usage: Usage }

export interface Fournisseur {
  /** Identifiant du modèle, par exemple « gemini-3.5-flash-lite ». */
  readonly nom: string
  generer(demande: DemandeFournisseur): Promise<ReponseFournisseur>
}

export type CodeErreurModele = "configuration" | "delai" | "reseau" | "http" | "reponse_invalide"

export class ModeleError extends Error {
  readonly code: CodeErreurModele
  readonly status?: number

  constructor(code: CodeErreurModele, message: string, status?: number) {
    super(message)
    this.name = "ModeleError"
    this.code = code
    this.status = status
  }
}
