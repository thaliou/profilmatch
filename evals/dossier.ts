// Métadonnées d'une mesure faite par morceaux (--cas) dans un même dossier.
// Hors du code mesuré : n'influe ni sur les réponses ni sur la notation.

import { writeFile } from "node:fs/promises"
import path from "node:path"
import type { Meta } from "./execution"

/**
 * À chaque reprise, la liste des cas s'étend aux cas demandés ; la mesure n'est
 * plus partielle dès qu'une reprise porte sur le jeu entier. Réécrit meta.json
 * si quelque chose change.
 */
export async function etendreMeta(dossier: string, existante: Meta, demandee: Pick<Meta, "cas" | "partiel">): Promise<Meta> {
  const cas = [...demandee.cas, ...existante.cas.filter((c) => !demandee.cas.includes(c))]
  const partiel = existante.partiel && demandee.partiel
  if (cas.length === existante.cas.length && partiel === existante.partiel) return existante
  const etendue: Meta = { ...existante, cas, partiel }
  await writeFile(path.join(dossier, "meta.json"), JSON.stringify(etendue, null, 2) + "\n")
  return etendue
}
