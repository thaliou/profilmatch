import { CheckCircle2, CircleDashed, ExternalLink, XCircle } from "lucide-react"
import { forwardRef } from "react"
import { grouperParStatut, liensAffichables, messageSansExigence, resumeStatuts, titreStatut } from "@/lib/affichage"
import type { ComparaisonVerifiee, Lien, ReponseVerifiee, Statut } from "@/lib/schemas"

// Le texte écrit par le modèle est toujours rendu comme du texte (nœuds React),
// jamais comme du HTML.

const STYLE_STATUT: Record<Statut, { icone: typeof CheckCircle2; classe: string }> = {
  prouve: { icone: CheckCircle2, classe: "text-success" },
  partiel: { icone: CircleDashed, classe: "text-warning" },
  absent: { icone: XCircle, classe: "text-error" },
}

/** Statut lisible par le texte et l'icône, pas seulement par la couleur. */
function Statut({ statut, nombre }: { statut: Statut; nombre: number }) {
  const { icone: Icone, classe } = STYLE_STATUT[statut]
  return (
    <span className="inline-flex items-center gap-2">
      <Icone className={`h-5 w-5 shrink-0 ${classe}`} aria-hidden="true" />
      <span>
        {titreStatut(statut)} <span className="font-normal text-base-content/80">({nombre})</span>
      </span>
    </span>
  )
}

function Preuves({ liens }: { liens: Lien[] }) {
  const affichables = liensAffichables(liens)
  if (affichables.length === 0) return null
  return (
    <div className="mt-2 text-sm">
      <p className="text-base-content/80" lang="fr">
        Preuves :
      </p>
      <ul className="mt-1 space-y-1">
        {affichables.map((lien) => (
          <li key={lien.id}>
            <a href={lien.url} target="_blank" rel="noopener noreferrer" className="link link-secondary underline-offset-2">
              {lien.titre}
              <ExternalLink className="ml-1 inline h-3.5 w-3.5 align-baseline" aria-hidden="true" />
              <span className="sr-only"> (nouvel onglet)</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

export const ResultatOffre = forwardRef<HTMLHeadingElement, { resultat: ComparaisonVerifiee }>(function ResultatOffre(
  { resultat },
  titreRef,
) {
  return (
    <div lang={resultat.langue}>
      <h2 ref={titreRef} tabIndex={-1} className="text-xl font-bold outline-none">
        Résultat
      </h2>
      {resultat.poste && (
        <p className="mt-1 text-base-content/90">
          <span lang="fr">Poste : </span>
          {resultat.poste}
        </p>
      )}
      {resultat.exigences.length === 0 ? (
        <p className="mt-1 text-lg" lang="fr" role="status">
          {messageSansExigence(resultat.controle.intitulesRetires)}
        </p>
      ) : (
        <p className="mt-1 text-lg" lang="fr">
          {resumeStatuts(resultat.exigences)}
        </p>
      )}
      {resultat.exigences.length > 0 && <p className="mt-2 text-sm text-base-content/80" lang="fr">
        <strong>Prouvé</strong> : montré par un projet, une expérience ou un diplôme. <strong>Partiel</strong> : déclaré sans
        projet, ou technologie proche. <strong>Absent</strong> : rien dans le profil.
      </p>}
      {grouperParStatut(resultat.exigences).map((groupe) => (
        <section key={groupe.statut} aria-labelledby={`statut-${groupe.statut}`} className="mt-6">
          <h3 id={`statut-${groupe.statut}`} className="text-lg font-semibold" lang="fr">
            <Statut statut={groupe.statut} nombre={groupe.exigences.length} />
          </h3>
          <ul className="mt-3 space-y-3">
            {groupe.exigences.map((e, i) => (
              <li key={`${e.exigence}-${i}`} className="rounded-lg bg-base-200 p-4">
                <p className="font-semibold">{e.exigence}</p>
                {e.explication && <p className="mt-1 text-base-content/90">{e.explication}</p>}
                <Preuves liens={e.preuves} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
})

export const ResultatQuestion = forwardRef<HTMLHeadingElement, { resultat: ReponseVerifiee }>(function ResultatQuestion(
  { resultat },
  titreRef,
) {
  return (
    <div lang={resultat.langue}>
      <h2 ref={titreRef} tabIndex={-1} className="text-xl font-bold outline-none" lang="fr">
        Réponse
      </h2>
      <div className="mt-3 rounded-lg bg-base-200 p-4">
        <p className="whitespace-pre-line">{resultat.reponse}</p>
        <Preuves liens={resultat.preuves} />
      </div>
    </div>
  )
})
