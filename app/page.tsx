import { FlaskConical } from "lucide-react"
import { Assistant } from "@/components/Assistant"
import { LienPortfolio } from "@/components/LienPortfolio"
import { modeDemonstration } from "@/lib/api"

// Lu à chaque requête : le bandeau de démonstration suit la configuration du
// serveur, pas celle du moment du build.
export const dynamic = "force-dynamic"

export default function Accueil() {
  const demonstration = modeDemonstration()
  return (
    <>
      {demonstration && (
        <p role="note" className="bg-warning px-4 py-2 text-center font-semibold text-warning-content">
          <FlaskConical className="mr-2 inline h-5 w-5 align-text-bottom" aria-hidden="true" />
          Démonstration : réponses fictives
          <span className="font-normal"> (aucune IA n&apos;est appelée)</span>
        </p>
      )}
      <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <header>
          <h1 className="text-4xl font-bold sm:text-5xl">
            Profil<span className="text-accent">Match</span>
          </h1>
          <p className="mt-4 text-lg leading-relaxed">
            Collez une offre de stage : ProfilMatch la compare au profil d&apos;Aliou THIAM, exigence par exigence, avec un
            lien vers chaque preuve. Vous pouvez aussi poser une question sur son parcours.
          </p>
        </header>
        <div className="mt-8">
          <Assistant />
        </div>
      </main>
      <footer className="mx-auto w-full max-w-3xl px-4 pb-10 sm:px-6">
        <LienPortfolio />
      </footer>
    </>
  )
}
