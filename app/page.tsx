import { LienPortfolio } from "@/components/LienPortfolio"

export default function Accueil() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 px-4 py-12 sm:px-6">
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">ProfilMatch</h1>
      <p className="text-lg leading-relaxed text-slate-700">
        Un assistant IA qui compare le profil d&apos;Aliou THIAM à votre offre, exigence par exigence, avec un lien vers
        chaque preuve.
      </p>
      <p className="w-fit rounded-md border border-amber-300 bg-amber-50 px-3 py-1 font-medium text-amber-900">
        En construction
      </p>
      <div>
        <LienPortfolio />
      </div>
    </main>
  )
}
