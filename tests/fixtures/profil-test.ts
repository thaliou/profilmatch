import { analyserProfil } from "@/lib/profil"

/** Profil fictif couvrant chaque type d'élément utile aux règles de vérification. */
export const profilTest = analyserProfil({
  version: 1,
  elements: [
    {
      id: "profil:presentation",
      type: "presentation",
      titre: "Candidate Exemple",
      url: "https://exemple.test/#accueil",
      donnees: { presentation: "Je travaille sur les données et le cloud." },
    },
    {
      id: "profil:langues",
      type: "langues",
      titre: "Langues",
      url: "https://exemple.test/#langues",
      donnees: { langues: ["français", "anglais"] },
    },
    {
      id: "profil:recherche",
      type: "recherche",
      titre: "Stage recherché",
      url: "https://exemple.test/#recherche",
      donnees: { duree: "4 mois", debut: "septembre" },
    },
    {
      id: "profil:contact",
      type: "contact",
      titre: "Contact",
      url: "https://exemple.test/#contact",
      donnees: { email: "candidate.exemple@ecole.edu.sn" },
    },
    {
      id: "competences:donnees",
      type: "competences",
      titre: "Compétences données",
      url: "https://exemple.test/#competences",
      donnees: {
        competences: ["Python", "SQL", "R"],
        // Format publié par le portfolio : libellé exact → ids qui le prouvent ([] : sans preuve).
        preuves: { Python: ["projet:meteo"], SQL: ["exp:laboratoire"], R: [] },
      },
    },
    {
      id: "projet:meteo",
      type: "projet",
      titre: "Prévision météo",
      url: "https://exemple.test/#meteo",
      donnees: { technologies: ["Python", "Docker"] },
    },
    {
      id: "exp:laboratoire",
      type: "experience",
      titre: "Stage au laboratoire",
      url: "https://exemple.test/#laboratoire",
      donnees: { technologies: ["SQL"] },
    },
  ],
})
