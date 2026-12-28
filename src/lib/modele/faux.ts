import type { DemandeFournisseur, Fournisseur, ReponseFournisseur, Usage } from "./types"

// Faux modèle pour les tests : réponse programmée, sans réseau ni IA.
// Il n'est pas sélectionnable par la variable MODELE.

type Comportement = string | Error | ((demande: DemandeFournisseur) => string | Error)

export class FauxModele implements Fournisseur {
  readonly nom: string
  /** Demandes reçues, pour vérifier ce qui aurait été envoyé au modèle. */
  readonly demandes: DemandeFournisseur[] = []

  readonly #comportement: Comportement
  readonly #delaiMs: number
  readonly #usage: Usage

  constructor(comportement: Comportement, options: { delaiMs?: number; usage?: Usage; nom?: string } = {}) {
    this.nom = options.nom ?? "faux-modele"
    this.#comportement = comportement
    this.#delaiMs = options.delaiMs ?? 0
    this.#usage = options.usage ?? { entree: 100, sortie: 20, reflexion: 0 }
  }

  /** Faux modèle qui renvoie cet objet en JSON. */
  static json(valeur: unknown, options?: { delaiMs?: number; usage?: Usage }): FauxModele {
    return new FauxModele(JSON.stringify(valeur), options)
  }

  async generer(demande: DemandeFournisseur): Promise<ReponseFournisseur> {
    this.demandes.push(demande)
    if (this.#delaiMs > 0) await new Promise((resoudre) => setTimeout(resoudre, this.#delaiMs))
    const resultat = typeof this.#comportement === "function" ? this.#comportement(demande) : this.#comportement
    if (resultat instanceof Error) throw resultat
    return { texte: resultat, usage: this.#usage }
  }
}
