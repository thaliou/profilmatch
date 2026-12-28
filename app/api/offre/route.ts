import { traiterRequete } from "@/lib/api"

// POST /api/offre : voir src/lib/api.ts. Jamais mis en cache, toujours exécuté
// côté serveur (Node.js).
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export function POST(requete: Request) {
  return traiterRequete("offre", requete)
}
