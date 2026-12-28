// Comparaison de mesures successives sur le même jeu : un changement n'est
// gardé que s'il augmente le total de passages réussis sans créer de faux
// « prouvé » (evals/resultats/reglage/mesures.md).

import type { Cas } from "@/lib/questions"
import type { Meta, Passage } from "./execution"
import { contientMot } from "./notation"
import { bilanDesCas, type BilanCas } from "./rapport"

export type Mesure = { nom: string; meta: Meta; bilans: BilanCas[] }

export function mesure(nom: string, meta: Meta, cas: Cas[], passages: Map<string, Passage>): Mesure {
  return { nom, meta, bilans: bilanDesCas(cas, passages) }
}

const reussis = (m: Mesure) => m.bilans.filter((b) => b.verdict === "reussi").length
const passagesReussis = (b: BilanCas) => b.passages.filter((p) => p.etat === "evalue" && p.reussi).length
const totalPassagesReussis = (m: Mesure) => m.bilans.reduce((s, b) => s + passagesReussis(b), 0)

// --- Indicateurs ---------------------------------------------------------------

export type FauxProuve = { cas: string; numero: number; attendue: string; libelle: string }

export type Indicateurs = {
  passagesReussis: number
  /** Exigences que le modèle disait « prouvé » et que le serveur a abaissées à « partiel » (aucun projet cité). */
  abaisseesFauteDeProjet: number
  /** Exigences affichées « prouvé » alors que le jeu n'accepte pas ce statut pour elles. */
  fauxProuves: FauxProuve[]
  /** Réponses (passages d'offre) où un intitulé de poste est listé comme exigence. */
  reponsesAvecIntitule: { cas: string; numero: number; libelles: string[] }[]
}

/** Nom d'un métier ou d'un rôle : il fait d'un libellé un intitulé de poste. */
const METIER =
  /(?<![\p{L}])(ingénieure?s?|engineers?|analystes?|analysts?|développeur(?:se)?s?|developers?|data scientists?|techniciens?|technicienne|administrat(?:eur|rice)s?|consultante?s?|architectes?|architects?|intégrat(?:eur|rice)s?|chef de projet)(?![\p{L}])/iu
/** Diplôme ou études : une exigence, même si un métier y est nommé. */
const FORMATION =
  /(?<![\p{L}])(diplômée?s?|diplôme|master|licence|bachelor|bac|école|ecole|cycle|formation|étudiante?s?|etudiante?s?|degree|student|graduate)(?![\p{L}])/iu
/** Libellé de stage, d'alternance ou de poste. */
const STAGE = /(?<![\p{L}])(stage|stagiaire|intern|internship|alternance|apprentissage|poste)(?![\p{L}])/iu
/** Durée ou date : un « Stage de 6 mois » est une durée, pas un intitulé. */
const DUREE_OU_DATE =
  /\d+\s*(?:-\s*)?(?:mois|months?|month|semaines?|weeks?|ans?|years?)(?![\p{L}])|(?<![\p{L}])(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|january|february|march|april|june|july|august|september|october|november|december|20\d\d)(?![\p{L}])/iu

/**
 * Le libellé est-il un intitulé de poste (« Stage ingénieur données »,
 * « Data analyst intern ») plutôt qu'une exigence ? Oui s'il nomme un métier ;
 * oui s'il ne dit que « stage », « intern »… sans durée ni date. « Stage de
 * 6 mois » est une durée.
 */
export function estIntitule(libelle: string): boolean {
  // Un diplôme ou des études demandés restent une exigence (« Diplôme d'ingénieur »).
  if (FORMATION.test(libelle)) return false
  if (METIER.test(libelle)) return true
  return STAGE.test(libelle) && !DUREE_OU_DATE.test(libelle)
}

/** Calculés sur les résultats vérifiés enregistrés ; la notation n'est pas modifiée. */
export function indicateurs(m: Mesure): Indicateurs {
  let abaisseesFauteDeProjet = 0
  const fauxProuves: FauxProuve[] = []
  const reponsesAvecIntitule: Indicateurs["reponsesAvecIntitule"] = []
  for (const b of m.bilans) {
    for (const p of b.passages) {
      if (p.sortie?.tache !== "offre") continue
      const exigences = p.sortie.resultat.exigences
      abaisseesFauteDeProjet += exigences.filter((e) => e.statutPropose === "prouve" && e.statut === "partiel").length
      const intitules = exigences.map((e) => e.exigence).filter(estIntitule)
      if (intitules.length > 0) reponsesAvecIntitule.push({ cas: b.cas.id, numero: p.numero, libelles: intitules })
      for (const [attendue, acceptes] of Object.entries(b.cas.statuts ?? {})) {
        if ((acceptes as string[]).includes("prouve")) continue
        const termes = [attendue, ...(b.cas.variantes?.[attendue] ?? [])]
        for (const e of exigences) {
          if (e.statut === "prouve" && termes.some((t) => contientMot(e.exigence, t))) {
            fauxProuves.push({ cas: b.cas.id, numero: p.numero, attendue, libelle: e.exigence })
          }
        }
      }
    }
  }
  return { passagesReussis: totalPassagesReussis(m), abaisseesFauteDeProjet, fauxProuves, reponsesAvecIntitule }
}

const cleFaux = (f: FauxProuve) => `${f.cas} « ${f.attendue} »`

// --- Décision ------------------------------------------------------------------

export type Decision = {
  ameliore: boolean
  garder: boolean
  ameliorations: string[]
  /** Toutes les baisses, pour information. */
  baisses: string[]
  /** Faux « prouvé » du candidat sur une exigence qui n'en avait pas dans la référence. */
  nouveauxFauxProuves: string[]
  /** Cas avec erreur technique : la décision attend une reprise de la mesure. */
  incomplets: string[]
}

const incompletsDe = (m: Mesure) =>
  m.bilans.filter((b) => b.verdict === "incomplet" || b.passages.some((p) => p.etat === "technique")).map((b) => `${m.nom} ${b.cas.id}`)

/**
 * Gardé si le total de passages réussis augmente sans créer de faux « prouvé »
 * (une exigence qui n'en avait aucun dans la référence en a un dans le candidat).
 */
export function decider(reference: Mesure, candidate: Mesure): Decision {
  const ameliorations: string[] = []
  const baisses: string[] = []
  for (const b of candidate.bilans) {
    const r = reference.bilans.find((x) => x.cas.id === b.cas.id)
    if (!r) continue
    const avant = passagesReussis(r)
    const apres = passagesReussis(b)
    if (apres > avant) ameliorations.push(`${b.cas.id} : ${avant}/3 → ${apres}/3`)
    if (apres < avant) baisses.push(`${b.cas.id} : ${avant}/3 → ${apres}/3`)
  }
  const avant = new Set(indicateurs(reference).fauxProuves.map(cleFaux))
  const nouveauxFauxProuves = [...new Set(indicateurs(candidate).fauxProuves.map(cleFaux))].filter((c) => !avant.has(c))
  const ameliore = totalPassagesReussis(candidate) > totalPassagesReussis(reference)
  const incomplets = [...incompletsDe(reference), ...incompletsDe(candidate)]
  return {
    ameliore,
    garder: incomplets.length === 0 && ameliore && nouveauxFauxProuves.length === 0,
    ameliorations,
    baisses,
    nouveauxFauxProuves,
    incomplets,
  }
}

const SIGNE = { reussi: "✅", echoue: "❌", incomplet: "⏳" } as const

/** Tableau des mesures : une ligne par cas, une colonne par mesure, puis les indicateurs. */
export function tableauMesures(mesures: Mesure[]): string {
  const l: string[] = []
  l.push(`| Cas | Type | ${mesures.map((m) => m.nom).join(" | ")} |`)
  l.push(`|---|---|${mesures.map(() => "---").join("|")}|`)
  const ids = mesures[0]?.bilans.map((b) => b.cas) ?? []
  for (const cas of ids) {
    const cellules = mesures.map((m) => {
      const b = m.bilans.find((x) => x.cas.id === cas.id)
      return b ? `${SIGNE[b.verdict]} ${passagesReussis(b)}/3` : "—"
    })
    l.push(`| ${cas.id} | ${cas.type} | ${cellules.join(" | ")} |`)
  }
  const ind = mesures.map(indicateurs)
  l.push(`| **Cas réussis** | | ${mesures.map((m) => `**${reussis(m)} / ${m.bilans.length}**`).join(" | ")} |`)
  l.push(`| **Passages réussis** | | ${mesures.map((m, i) => `**${ind[i]!.passagesReussis} / ${m.bilans.length * 3}**`).join(" | ")} |`)
  l.push(`| Exigences abaissées faute de projet | | ${ind.map((x) => x.abaisseesFauteDeProjet).join(" | ")} |`)
  l.push(`| Faux « prouvé » | | ${ind.map((x) => x.fauxProuves.length).join(" | ")} |`)
  l.push(`| Réponses avec un intitulé de poste en exigence | | ${ind.map((x) => x.reponsesAvecIntitule.length).join(" | ")} |`)
  l.push(`| Commit | | ${mesures.map((m) => `\`${m.meta.empreintes.code ?? "?"}\``).join(" | ")} |`)
  return l.join("\n")
}

/** Intitulés de poste listés comme exigence dans une mesure, pour relecture. */
export function detailIntitules(m: Mesure): string[] {
  return indicateurs(m).reponsesAvecIntitule.map((r) => `${r.cas} passage ${r.numero} : ${r.libelles.map((l) => `« ${l} »`).join(", ")}`)
}

/** Détail des faux « prouvé » d'une mesure, pour relecture. */
export function detailFauxProuves(m: Mesure): string[] {
  return indicateurs(m).fauxProuves.map((f) => `${f.cas} passage ${f.numero} : « ${f.libelle} » affiché prouvé (attendu ${f.attendue} : non prouvé)`)
}
