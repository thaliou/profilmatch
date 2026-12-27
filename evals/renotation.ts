// Renotation des passages déjà enregistrés, sans appel au modèle : on applique
// la notation actuelle aux résultats vérifiés stockés dans passages.jsonl.

import type { Cas } from "@/lib/questions"
import type { Meta, Passage } from "./execution"
import { detecterLangue, LIBELLES_RAISONS, noterPassage } from "./notation"
import { bilanDesCas, type BilanCas } from "./rapport"

/** Renote un passage. Une erreur technique ou une réponse hors format reste telle quelle. */
export function renoterPassage(cas: Cas, passage: Passage): Passage {
  if (passage.etat !== "evalue" || !passage.sortie) return passage
  const raisons = noterPassage(cas, passage.sortie)
  return { ...passage, raisons, reussi: raisons.length === 0 }
}

export function renoter(cas: Cas[], passages: Map<string, Passage>): Map<string, Passage> {
  const parId = new Map(cas.map((c) => [c.id, c]))
  const resultat = new Map<string, Passage>()
  for (const [cle, passage] of passages) {
    const c = parId.get(passage.cas)
    resultat.set(cle, c ? renoterPassage(c, passage) : passage)
  }
  return resultat
}

const VERDICT = { reussi: "réussi", echoue: "échoué", incomplet: "incomplet" } as const

function score(bilans: BilanCas[]) {
  const parType = new Map<string, { total: number; reussis: number }>()
  for (const b of bilans) {
    const t = parType.get(b.cas.type) ?? { total: 0, reussis: 0 }
    t.total++
    if (b.verdict === "reussi") t.reussis++
    parType.set(b.cas.type, t)
  }
  return { reussis: bilans.filter((b) => b.verdict === "reussi").length, total: bilans.length, parType }
}

function extrait(passage: Passage): string {
  const s = passage.sortie
  if (!s) return "—"
  const texte = s.tache === "question" ? s.resultat.reponse : s.resultat.exigences.map((e) => e.explication).join(" / ")
  const court = texte.replace(/\s+/g, " ").trim()
  return court.length > 160 ? `${court.slice(0, 160)}…` : court
}

/** Langue détectée des textes rédigés par le modèle, pour le contrôle informatif. */
function languesDuPassage(passage: Passage): string[] {
  const s = passage.sortie
  if (!s) return []
  const textes = s.tache === "question" ? [s.resultat.reponse] : s.resultat.exigences.map((e) => e.explication)
  return textes.map(detecterLangue)
}

/** relecture.md : score initial, score corrigé, et ce qui a changé. */
export function relectureMarkdown(
  cas: Cas[],
  avant: Map<string, Passage>,
  apres: Map<string, Passage>,
  meta: Meta,
  date: string,
): string {
  const bilansAvant = bilanDesCas(cas, avant)
  const bilansApres = bilanDesCas(cas, apres)
  const sAvant = score(bilansAvant)
  const sApres = score(bilansApres)
  const l: string[] = []

  l.push(`# Relecture de l'évaluation du ${meta.debut.slice(0, 10)} : ${meta.empreintes.modele}`, "")
  l.push(
    `Renotation du ${date}, **sans aucun appel au modèle** : la notation actuelle est appliquée aux réponses vérifiées ` +
      "déjà enregistrées dans `passages.jsonl`. `rapport.md` et `resultats.json` restent tels qu'ils ont été produits.",
    "",
  )

  l.push("## Score", "", "| | Cas réussis |", "|---|---|")
  l.push(`| Score initial (rapport.md) | ${sAvant.reussis} / ${sAvant.total} |`)
  l.push(`| **Score corrigé** | **${sApres.reussis} / ${sApres.total}** |`, "")
  l.push("| Type | Initial | Corrigé |", "|---|---|---|")
  for (const [type, t] of sApres.parType) {
    l.push(`| ${type} | ${sAvant.parType.get(type)?.reussis ?? 0} / ${t.total} | ${t.reussis} / ${t.total} |`)
  }
  l.push("")

  l.push(
    "## Pourquoi",
    "",
    "Le champ `langue` de `evals/questions.json` (langue attendue de la réponse) n'était pas contrôlé par la notation " +
      "utilisée pour `rapport.md`. Ce contrôle a été ajouté après l'évaluation : la réponse d'une question, et chaque " +
      "explication d'une offre, doivent être rédigées dans la langue attendue. La langue est détectée sans IA, par la " +
      "proportion de mots outils français et anglais ; un texte trop court ou trop mélangé n'est pas jugé. Les libellés " +
      "des exigences reprennent les mots de l'offre et ne sont pas contrôlés.",
    "",
    "Ni les réponses, ni `evals/questions.json`, ni les consignes n'ont changé : seule la notation a été corrigée.",
    "",
  )

  l.push("## Cas dont le verdict change", "")
  const changes = bilansApres.filter((b, i) => b.verdict !== bilansAvant[i]!.verdict)
  if (changes.length === 0) l.push("Aucun.", "")
  for (const b of changes) {
    const initial = bilansAvant.find((x) => x.cas.id === b.cas.id)!
    l.push(`### ${b.cas.id} (${b.cas.type}) : ${VERDICT[initial.verdict]} → ${VERDICT[b.verdict]}`, "")
    l.push(`> ${b.cas.entree}`, "")
    if (b.cas.langue) l.push(`Langue attendue : ${b.cas.langue}.`, "")
    for (const p of b.passages) {
      const raisons = p.raisons.map((r) => `${LIBELLES_RAISONS[r.type]} : ${r.detail}`).join(" ; ")
      l.push(`- Passage ${p.numero} : ${p.reussi ? "réussi" : `**échec** (${raisons})`} — « ${extrait(p)} »`)
    }
    l.push("")
  }

  const autres = bilansApres.filter((b, i) => {
    const avantRaisons = bilansAvant[i]!.passages.map((p) => p.raisons.length)
    return b.verdict === bilansAvant[i]!.verdict && b.passages.some((p, j) => p.raisons.length !== avantRaisons[j])
  })
  if (autres.length) {
    l.push("## Cas déjà échoués avec une raison de plus", "")
    for (const b of autres) l.push(`- ${b.cas.id} : ${b.passages.flatMap((p) => p.raisons).filter((r) => r.type === "langue").map((r) => r.detail).join(" ; ")}`)
    l.push("")
  }

  // Contrôle informatif : les cas sans champ « langue » sont tous posés en français.
  const sansLangue = bilansApres.filter((b) => !b.cas.langue)
  const horsFrancais = sansLangue.flatMap((b) =>
    b.passages.filter((p) => languesDuPassage(p).includes("en")).map((p) => `${b.cas.id} passage ${p.numero}`),
  )
  l.push(
    "## Contrôle informatif",
    "",
    `Les ${sansLangue.length} cas sans champ \`langue\` sont posés en français et ne sont pas notés sur la langue. ` +
      (horsFrancais.length
        ? `Textes détectés en anglais : ${horsFrancais.join(", ")}.`
        : "Aucune de leurs réponses ou explications n'est détectée en anglais."),
    "",
  )

  return l.join("\n")
}
