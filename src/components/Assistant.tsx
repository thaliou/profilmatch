"use client"

import { Loader2, RotateCcw, Send } from "lucide-react"
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react"
import { compteur } from "@/lib/affichage"
import { LIMITES } from "@/lib/limites"
import type { ComparaisonVerifiee, ReponseVerifiee } from "@/lib/schemas"
import { ResultatOffre, ResultatQuestion } from "./Resultats"

type Onglet = "offre" | "question"

// Exemples inventés pour la démonstration ; ils ne viennent pas des jeux
// d'évaluation.
const OFFRE_EXEMPLE = `Stage ingénieur données (6 mois)

Au sein de l'équipe plateforme, vous construirez des traitements de données à grande échelle.
- Python et Apache Spark / PySpark
- Stockage et calcul sur AWS (EMR, S3, IAM, EC2)
- Conteneurisation avec Docker
- La connaissance de Kafka est un plus.`

const QUESTIONS_EXEMPLE = [
  "Quels projets a-t-il menés en cybersécurité ?",
  "Quelles technologies utilise-t-il pour le développement web ?",
  "A-t-il déjà déployé des applications avec Docker ?",
]

const MENTION = {
  offre:
    "Assistant IA, il peut se tromper : vérifiez les preuves. Votre offre est envoyée à un fournisseur d'IA et n'est pas conservée par ce site. N'y mettez pas d'information confidentielle.",
  question:
    "Assistant IA, il peut se tromper : vérifiez les preuves. Votre question est envoyée à un fournisseur d'IA et n'est pas conservée par ce site. N'y mettez pas d'information confidentielle.",
}

type Etat<R> =
  | { phase: "inactif" }
  | { phase: "envoi" }
  | { phase: "resultat"; resultat: R }
  | { phase: "erreur"; message: string; lien?: string }

async function envoyer<R>(tache: Onglet, texte: string): Promise<{ resultat: R } | { erreur: string; lien?: string }> {
  try {
    const reponse = await fetch(`/api/${tache}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [tache]: texte }),
    })
    const corps = (await reponse.json().catch(() => ({}))) as { resultat?: R; erreur?: string; lien?: string }
    if (!reponse.ok || !corps.resultat) {
      // Lien proposé par le serveur (limite atteinte) : affiché seulement s’il est en https.
      const lien = corps.lien && corps.lien.startsWith("https://") ? corps.lien : undefined
      return { erreur: corps.erreur ?? "Le service ne répond pas. Réessayez.", lien }
    }
    return { resultat: corps.resultat }
  } catch {
    return { erreur: "Impossible de joindre le service. Vérifiez votre connexion, puis réessayez." }
  }
}

/** Formulaire d'une tâche : champ, compteur, mention, envoi, attente, erreur, résultat. */
function Formulaire<R extends ComparaisonVerifiee | ReponseVerifiee>({
  tache,
  offreExemple,
  questionsExemple = [],
}: {
  tache: Onglet
  /** Bouton qui remplit le champ avec cette offre. */
  offreExemple?: string
  /** Boutons qui remplissent le champ avec la question, puis l'envoient. */
  questionsExemple?: string[]
}) {
  const id = useId()
  const [texte, setTexte] = useState("")
  const [etat, setEtat] = useState<Etat<R>>({ phase: "inactif" })
  const dernierEnvoi = useRef("")
  const champ = useRef<HTMLTextAreaElement>(null)
  const titreResultat = useRef<HTMLHeadingElement>(null)
  const maximum = LIMITES[tache]
  const longueur = texte.trim().length
  const tropLong = texte.length > maximum
  const enCours = etat.phase === "envoi"

  useEffect(() => {
    if (etat.phase === "resultat") titreResultat.current?.focus()
  }, [etat])

  async function soumettre(valeur: string) {
    if (enCours || valeur.trim().length === 0 || valeur.length > maximum) return
    dernierEnvoi.current = valeur
    setEtat({ phase: "envoi" })
    const r = await envoyer<R>(tache, valeur)
    setEtat("resultat" in r ? { phase: "resultat", resultat: r.resultat } : { phase: "erreur", message: r.erreur, lien: r.lien })
  }

  function remplir(valeur: string, envoyerAussi = false) {
    setTexte(valeur)
    champ.current?.focus()
    if (envoyerAussi) void soumettre(valeur)
  }

  const libelle = tache === "offre" ? "Texte de l'offre" : "Votre question"
  const action = tache === "offre" ? "Comparer au profil" : "Poser la question"
  const attente = tache === "offre" ? "Analyse de l'offre en cours…" : "Recherche de la réponse…"

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void soumettre(texte)
        }}
        aria-busy={enCours}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={`${id}-champ`} className="font-semibold">
            {libelle}
          </label>
          {offreExemple && (
            <button type="button" className="btn btn-outline btn-secondary btn-sm" onClick={() => remplir(offreExemple)}>
              Essayer avec une offre d&apos;exemple
            </button>
          )}
        </div>
        <textarea
          id={`${id}-champ`}
          ref={champ}
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
          rows={tache === "offre" ? 10 : 3}
          required
          aria-describedby={`${id}-compteur ${id}-mention`}
          aria-invalid={tropLong}
          className="textarea textarea-bordered mt-2 w-full text-base leading-relaxed"
          placeholder={tache === "offre" ? "Collez ici le texte de l'offre de stage…" : "Par exemple : quels projets a-t-il menés en data ?"}
        />
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p id={`${id}-compteur`} className={tropLong ? "font-semibold text-error" : "text-base-content/80"}>
            {compteur(texte.length, maximum)}
            {tropLong && " : texte trop long"}
          </p>
          <button
            type="submit"
            // Désactivé, le bouton reste lisible : fond neutre et texte contrasté (et non le gris très pâle par défaut).
            className="btn btn-primary disabled:border-base-content/30 disabled:bg-base-300 disabled:text-base-content/80"
            disabled={enCours || longueur === 0 || tropLong}
          >
            {enCours ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Send className="h-5 w-5" aria-hidden="true" />}
            {enCours ? "Envoi en cours…" : action}
          </button>
        </div>
        <p id={`${id}-mention`} className="mt-3 text-sm text-base-content/80">
          {MENTION[tache]}
        </p>
      </form>

      <div className="mt-4">
        {questionsExemple.length > 0 && (
          <div>
            <p className="text-sm font-semibold">Exemples de questions</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {questionsExemple.map((q) => (
                <li key={q}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm h-auto py-2 text-left normal-case leading-snug"
                    onClick={() => remplir(q, true)}
                  >
                    {q}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div aria-live="polite" className="mt-8">
        {etat.phase === "envoi" && (
          <p role="status" className="flex items-center gap-2 text-lg">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            {attente}
          </p>
        )}
        {etat.phase === "erreur" && (
          <div role="alert" className="rounded-lg border border-error/60 bg-base-200 p-4">
            <p>{etat.message}</p>
            {etat.lien && (
              <p className="mt-2">
                <a href={etat.lien} className="link link-secondary">
                  Voir le portfolio d&apos;Aliou THIAM
                </a>
              </p>
            )}
            <button type="button" className="btn btn-outline btn-sm mt-3" onClick={() => void soumettre(dernierEnvoi.current)}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Réessayer
            </button>
          </div>
        )}
        {etat.phase === "resultat" &&
          (tache === "offre" ? (
            <ResultatOffre ref={titreResultat} resultat={etat.resultat as ComparaisonVerifiee} />
          ) : (
            <ResultatQuestion ref={titreResultat} resultat={etat.resultat as ReponseVerifiee} />
          ))}
      </div>
    </div>
  )
}

const ONGLETS: { id: Onglet; titre: string }[] = [
  { id: "offre", titre: "Comparer une offre" },
  { id: "question", titre: "Poser une question" },
]

export function Assistant() {
  const [onglet, setOnglet] = useState<Onglet>("offre")
  const boutons = useRef<Record<Onglet, HTMLButtonElement | null>>({ offre: null, question: null })

  // Navigation au clavier entre les onglets (motif WAI-ARIA « Tabs »).
  function surTouche(e: KeyboardEvent<HTMLDivElement>) {
    const i = ONGLETS.findIndex((o) => o.id === onglet)
    const cible =
      e.key === "ArrowRight" ? (i + 1) % ONGLETS.length
      : e.key === "ArrowLeft" ? (i - 1 + ONGLETS.length) % ONGLETS.length
      : e.key === "Home" ? 0
      : e.key === "End" ? ONGLETS.length - 1
      : -1
    if (cible < 0) return
    e.preventDefault()
    const suivant = ONGLETS[cible]!.id
    setOnglet(suivant)
    boutons.current[suivant]?.focus()
  }

  return (
    <div>
      <div role="tablist" aria-label="Que voulez-vous faire ?" className="tabs tabs-boxed w-full sm:w-fit" onKeyDown={surTouche}>
        {ONGLETS.map((o) => (
          <button
            key={o.id}
            ref={(b) => {
              boutons.current[o.id] = b
            }}
            id={`onglet-${o.id}`}
            type="button"
            role="tab"
            aria-selected={onglet === o.id}
            aria-controls={`panneau-${o.id}`}
            tabIndex={onglet === o.id ? 0 : -1}
            onClick={() => setOnglet(o.id)}
            className={`tab h-auto flex-1 py-2 text-base sm:flex-none ${onglet === o.id ? "tab-active" : ""}`}
          >
            {o.titre}
          </button>
        ))}
      </div>

      {/* Les deux panneaux restent montés : changer d'onglet ne perd ni le texte ni le résultat. */}
      <div id="panneau-offre" role="tabpanel" aria-labelledby="onglet-offre" hidden={onglet !== "offre"} className="mt-6">
        <Formulaire<ComparaisonVerifiee> tache="offre" offreExemple={OFFRE_EXEMPLE} />
      </div>
      <div id="panneau-question" role="tabpanel" aria-labelledby="onglet-question" hidden={onglet !== "question"} className="mt-6">
        <Formulaire<ReponseVerifiee> tache="question" questionsExemple={QUESTIONS_EXEMPLE} />
      </div>
    </div>
  )
}
