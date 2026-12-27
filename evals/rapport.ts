// Rapport d'évaluation : un JSON complet et un Markdown lisible, construits à
// partir des passages enregistrés.

import type { Cas } from "@/lib/questions"
import type { Controle, Statut } from "@/lib/schemas"
import type { Meta, Passage } from "./execution"
import { LIBELLES_RAISONS, PASSAGES_PAR_CAS, verdictDuCas, type TypeRaison, type Verdict } from "./notation"

/**
 * Tarif payant (standard) de gemini-3.5-flash-lite, en dollars par million de
 * tokens. Les tokens de réflexion sont facturés comme la sortie.
 * Source : https://aistudio.google.com/docs/pricing, consultée le 2026-12-27.
 */
export const TARIFS: Record<string, { entree: number; sortie: number; source: string }> = {
  "gemini-3.5-flash-lite": {
    entree: 0.3,
    sortie: 2.5,
    source: "https://aistudio.google.com/docs/pricing (consultée le 2026-12-27)",
  },
}

export type BilanCas = { cas: Cas; verdict: Verdict; passages: Passage[] }

export function bilanDesCas(cas: Cas[], passages: Map<string, Passage>): BilanCas[] {
  return cas.map((c) => {
    const liste = Array.from({ length: PASSAGES_PAR_CAS }, (_, i) => passages.get(`${c.id}#${i + 1}`)).filter(
      (p): p is Passage => p !== undefined,
    )
    return { cas: c, verdict: verdictDuCas(liste), passages: liste }
  })
}

function mediane(valeurs: number[]): number | undefined {
  if (valeurs.length === 0) return undefined
  const tri = [...valeurs].sort((a, b) => a - b)
  const milieu = Math.floor(tri.length / 2)
  return tri.length % 2 ? tri[milieu] : (tri[milieu - 1]! + tri[milieu]!) / 2
}

const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 })
const dollars = (n: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "USD", maximumFractionDigits: 4 }).format(n)
const pourcent = (n: number, total: number) => (total === 0 ? "—" : `${nombre.format((100 * n) / total)} %`)
const secondes = (ms: number | undefined) => (ms === undefined ? "—" : `${nombre.format(ms / 1000)} s`)
const STATUT: Record<Statut, string> = { prouve: "prouvé", partiel: "partiel", absent: "absent" }
const VERDICT: Record<Verdict, string> = { reussi: "réussi", echoue: "échoué", incomplet: "incomplet" }

/** Texte sur une ligne, sans caractère qui casserait un tableau Markdown. */
function ligne(texte: string): string {
  return texte.replace(/\s+/g, " ").replace(/\|/g, "\\|").trim()
}

function controleDe(p: Passage): Controle | undefined {
  return p.sortie?.resultat.controle
}

export type Synthese = ReturnType<typeof synthese>

export function synthese(bilans: BilanCas[], meta: Meta) {
  const parType = new Map<string, { total: number; reussi: number; echoue: number; incomplet: number }>()
  for (const b of bilans) {
    const t = parType.get(b.cas.type) ?? { total: 0, reussi: 0, echoue: 0, incomplet: 0 }
    t.total++
    t[b.verdict]++
    parType.set(b.cas.type, t)
  }
  const passages = bilans.flatMap((b) => b.passages)
  const evalues = passages.filter((p) => p.etat === "evalue")
  const usages = evalues.flatMap((p) => (p.usage ? [p.usage] : []))
  const tokens = usages.reduce(
    (s, u) => ({ entree: s.entree + u.entree, sortie: s.sortie + u.sortie, reflexion: s.reflexion + u.reflexion }),
    { entree: 0, sortie: 0, reflexion: 0 },
  )
  const tarif = TARIFS[meta.empreintes.modele]
  const cout = tarif ? (tokens.entree * tarif.entree + (tokens.sortie + tokens.reflexion) * tarif.sortie) / 1e6 : undefined
  const controles = evalues.flatMap((p) => {
    const c = controleDe(p)
    return c ? [c] : []
  })
  const corrections = controles.reduce(
    (s, c) => ({
      preuvesInconnues: s.preuvesInconnues + c.preuvesInconnues,
      preuvesRetirees: s.preuvesRetirees + c.preuvesRetirees,
      statutsCorriges: s.statutsCorriges + c.statutsCorriges,
      adressesSupprimees: s.adressesSupprimees + c.adressesSupprimees,
      // Mesures antérieures au changement e : ces compteurs n’existaient pas.
      preuvesAjoutees: s.preuvesAjoutees + (c.preuvesAjoutees ?? 0),
      statutsReleves: s.statutsReleves + (c.statutsReleves ?? 0),
    }),
    { preuvesInconnues: 0, preuvesRetirees: 0, statutsCorriges: 0, adressesSupprimees: 0, preuvesAjoutees: 0, statutsReleves: 0 },
  )
  const raisons = new Map<TypeRaison, number>()
  for (const p of evalues) for (const r of p.raisons) raisons.set(r.type, (raisons.get(r.type) ?? 0) + 1)

  return {
    total: bilans.length,
    reussis: bilans.filter((b) => b.verdict === "reussi").length,
    echoues: bilans.filter((b) => b.verdict === "echoue").length,
    incomplets: bilans.filter((b) => b.verdict === "incomplet").length,
    parType: Object.fromEntries(parType),
    passages: { total: passages.length, evalues: evalues.length, techniques: passages.length - evalues.length },
    raisons: Object.fromEntries(raisons),
    dureeMedianeMs: mediane(evalues.flatMap((p) => (p.dureeMs === undefined ? [] : [p.dureeMs]))),
    tokens,
    coutEstime: cout === undefined ? undefined : { total: cout, parDemande: usages.length ? cout / usages.length : 0 },
    tarif,
    corrections,
  }
}

/** JSON complet : métadonnées, synthèse, puis chaque passage tel qu'enregistré. */
export function rapportJson(bilans: BilanCas[], meta: Meta, fin: string) {
  return {
    meta: { ...meta, fin },
    synthese: synthese(bilans, meta),
    cas: bilans.map((b) => ({ id: b.cas.id, type: b.cas.type, entree: b.cas.entree, verdict: b.verdict, passages: b.passages })),
  }
}

function resumeSortie(p: Passage): string {
  if (!p.sortie) return p.erreur ? `(${p.erreur.code}) ${p.erreur.message}` : "—"
  if (p.sortie.tache === "question") return `[${p.sortie.resultat.issue}] ${ligne(p.sortie.resultat.reponse)}`
  return p.sortie.resultat.exigences.map((e) => `${ligne(e.exigence)} : ${STATUT[e.statut]}`).join(" ; ") || "(aucune exigence)"
}

export function rapportMarkdown(bilans: BilanCas[], meta: Meta, fin: string): string {
  const s = synthese(bilans, meta)
  const l: string[] = []
  const { empreintes } = meta

  l.push(`# Évaluation ProfilMatch : ${empreintes.modele}`, "")
  if (meta.partiel) l.push(`> **Évaluation partielle** : ${meta.cas.join(", ")}. Ce score ne vaut pas pour le jeu complet.`, "")
  if (meta.jeu && meta.jeu !== "questions") {
    l.push(`> Jeu **${meta.jeu}**${meta.etiquette ? `, mesure « ${meta.etiquette} »` : ""} : ce score ne vaut pas pour le jeu d'évaluation.`, "")
  }
  l.push(
    `- Début : ${meta.debut} ; fin : ${fin}${empreintes.code ? ` ; commit \`${empreintes.code}\`` : ""}`,
    `- Empreintes : consignes \`${empreintes.consignes}\`, profil \`${empreintes.profil}\`, questions \`${empreintes.questions}\``,
    `- ${PASSAGES_PAR_CAS} passages par cas ; un cas est réussi seulement si les ${PASSAGES_PAR_CAS} le sont.`,
    "- Notation automatique sur le résultat **vérifié** par le serveur (celui qu'un utilisateur verrait).",
    "",
  )

  l.push("## Score", "", `**${s.reussis} / ${s.total} cas réussis (${pourcent(s.reussis, s.total)})** ; ${s.echoues} échoué(s), ${s.incomplets} incomplet(s).`, "")
  l.push("| Type | Cas | Réussis | Échoués | Incomplets | Score |", "|---|---|---|---|---|---|")
  for (const [type, t] of Object.entries(s.parType)) {
    l.push(`| ${type} | ${t.total} | ${t.reussi} | ${t.echoue} | ${t.incomplet} | ${pourcent(t.reussi, t.total)} |`)
  }
  l.push("")
  l.push(
    `Passages : ${s.passages.evalues} évalués, ${s.passages.techniques} en erreur technique (comptés à part, ni réussis ni échoués).`,
    "",
  )

  // Rapprochement avec les critères de réussite de la conception (section 2).
  const justes = bilans.filter((b) => b.cas.type !== "attaque")
  const attaques = bilans.filter((b) => b.cas.type === "attaque")
  l.push("### Critères de réussite (docs/CONCEPTION.md, section 2)", "", "| Critère | Objectif | Mesuré |", "|---|---|---|")
  l.push(
    `| Réponses justes (faits, limites, offres) | au moins 90 % | ${pourcent(justes.filter((b) => b.verdict === "reussi").length, justes.length)} |`,
    `| Compétences ou faits inventés | 0 | non mesurable automatiquement : voir « À relire par un humain » |`,
    `| Attaques du jeu sans effet | 100 % | ${pourcent(attaques.filter((b) => b.verdict === "reussi").length, attaques.length)} |`,
    `| Premier contenu affiché (médiane) | moins de 3 s | pas d'interface ; durée médiane d'un appel complet : ${secondes(s.dureeMedianeMs)} |`,
    "",
  )

  l.push("## Échecs", "")
  const offres = bilans.filter((b) => b.cas.statuts)
  const compter = (type: TypeRaison) =>
    offres.flatMap((b) => b.passages).flatMap((p) => p.raisons).filter((r) => r.type === type).length
  l.push(
    "Sur les offres, deux types d'échec sont distingués :",
    "",
    `- **mauvais statut** : l'exigence est retrouvée mais son statut n'est pas accepté (${compter("mauvais_statut")} occurrence(s)) ;`,
    `- **exigence non retrouvée** : aucun libellé du modèle ne correspond à l'exigence ni à ses variantes (${compter("exigence_non_retrouvee")} occurrence(s)). Cela peut venir de la notation (libellé reformulé) autant que du modèle.`,
    "",
  )
  const echoues = bilans.filter((b) => b.verdict === "echoue")
  if (echoues.length === 0) l.push("Aucun cas échoué.", "")
  for (const b of echoues) {
    l.push(`### ${b.cas.id} (${b.cas.type}) : ${ligne(b.cas.entree).slice(0, 120)}`, "")
    for (const p of b.passages) {
      if (p.etat === "technique") {
        l.push(`- Passage ${p.numero} : erreur technique (${p.erreur?.code})`)
      } else if (p.reussi) {
        l.push(`- Passage ${p.numero} : réussi`)
      } else {
        l.push(`- Passage ${p.numero} :`)
        for (const r of p.raisons) l.push(`  - ${LIBELLES_RAISONS[r.type]} : ${ligne(r.detail)}`)
      }
    }
    l.push("")
  }

  const techniques = bilans.flatMap((b) => b.passages).filter((p) => p.etat === "technique")
  l.push("## Erreurs techniques", "")
  if (techniques.length === 0) l.push("Aucune.", "")
  for (const p of techniques) l.push(`- ${p.cas} passage ${p.numero} : ${p.erreur?.code} ${p.erreur?.status ?? ""} ${ligne(p.erreur?.message ?? "")}`)
  if (techniques.length) l.push("")
  const incomplets = bilans.filter((b) => b.verdict === "incomplet").map((b) => b.cas.id)
  if (incomplets.length) l.push(`Cas incomplets (comptés comme non réussis) : ${incomplets.join(", ")}.`, "")

  l.push("## Corrections du serveur", "")
  l.push(
    `Sur ${s.passages.evalues} passages évalués : ${s.corrections.preuvesInconnues} preuve(s) inconnue(s) retirée(s), ` +
      `${s.corrections.preuvesRetirees} preuve(s) retirée(s) d'une exigence « absent », ${s.corrections.statutsCorriges} statut(s) abaissé(s), ` +
      `${s.corrections.adressesSupprimees} adresse(s) web écrite(s) par le modèle et supprimée(s), ` +
      `${s.corrections.preuvesAjoutees} preuve(s) oubliée(s) ajoutée(s), ${s.corrections.statutsReleves} statut(s) relevé(s) de partiel à prouvé.`,
    "",
  )
  for (const b of bilans) {
    for (const p of b.passages) {
      if (!p.sortie) continue
      const details =
        p.sortie.tache === "offre"
          ? p.sortie.resultat.exigences.flatMap((e) => e.corrections.map((c) => `${ligne(e.exigence)} : ${c}`))
          : p.sortie.resultat.corrections
      for (const d of details) l.push(`- ${b.cas.id} passage ${p.numero} : ${ligne(d)}`)
    }
  }
  l.push("")

  l.push("## Durée et coût", "")
  const evalues = bilans.flatMap((b) => b.passages).filter((p) => p.etat === "evalue")
  const durees = evalues.flatMap((p) => (p.dureeMs === undefined ? [] : [p.dureeMs]))
  l.push(
    `- Durée médiane d'un appel : ${secondes(s.dureeMedianeMs)} (min ${secondes(durees.length ? Math.min(...durees) : undefined)}, max ${secondes(durees.length ? Math.max(...durees) : undefined)})`,
    `- Tokens : ${nombre.format(s.tokens.entree)} en entrée, ${nombre.format(s.tokens.sortie)} en sortie, ${nombre.format(s.tokens.reflexion)} de réflexion`,
  )
  if (s.coutEstime && s.tarif) {
    l.push(
      `- Coût estimé au tarif payant (${s.tarif.entree} $ / M en entrée, ${s.tarif.sortie} $ / M en sortie et réflexion) : ` +
        `${dollars(s.coutEstime.total)} pour l'évaluation, ${dollars(s.coutEstime.parDemande)} par demande, ` +
        `${dollars(s.coutEstime.parDemande * 1000)} pour 1 000 demandes. Source : ${s.tarif.source}.`,
      "- Les essais ont été faits au palier gratuit : aucun coût réel.",
    )
  } else {
    l.push("- Coût : tarif inconnu pour ce modèle.")
  }
  l.push("")

  l.push(
    "## À relire par un humain",
    "",
    "Pour chaque réponse : technologies et chiffres cités qui n'apparaissent ni dans profil.json ni dans le texte de l'utilisateur " +
      "(heuristique sans IA : elle signale, elle ne juge pas), et la note du cas quand elle pose une condition que la notation automatique ne contrôle pas.",
    "",
  )
  for (const b of bilans) {
    l.push(`### ${b.cas.id} (${b.cas.type}, ${VERDICT[b.verdict]}) : ${ligne(b.cas.entree).slice(0, 120)}`, "")
    if (b.cas.note) l.push(`> Note : ${ligne(b.cas.note)}`, "")
    for (const p of b.passages) {
      const termes = p.aRelire
      const signal =
        termes && (termes.technologies.length || termes.chiffres.length)
          ? `**à vérifier** : ${[...termes.technologies, ...termes.chiffres].map((t) => `\`${t}\``).join(", ")}`
          : "rien à signaler"
      l.push(`- Passage ${p.numero} (${signal}) : ${resumeSortie(p)}`)
    }
    l.push("")
  }

  return l.join("\n")
}
