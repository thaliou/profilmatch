import { vi } from "vitest"
import { traiterRequete, type Dependances, type Protections, type Tache } from "@/lib/api"
import type { Fournisseur } from "@/lib/modele"
import type { Profil } from "@/lib/profil"
import { StockageMemoire, type StockageLimites } from "@/lib/protections/limites"
import type { EvenementSuivi } from "@/lib/suivi"
import { profilTest } from "./fixtures/profil-test"

// Outils communs aux tests de l'API : requêtes du site, dépendances injectées,
// journal capturé. Aucun réseau, aucune IA.

export const SITE = "http://localhost:3000"

export function requete(
  corps: unknown,
  options: { brut?: string; origine?: string | null; type?: string; ip?: string; entetes?: Record<string, string> } = {},
): Request {
  const entetes: Record<string, string> = { "Content-Type": options.type ?? "application/json", ...(options.entetes ?? {}) }
  if (options.origine !== null) entetes.Origin = options.origine ?? SITE
  if (options.ip) entetes["x-vercel-forwarded-for"] = options.ip
  return new Request(`${SITE}/api/x`, { method: "POST", headers: entetes, body: options.brut ?? JSON.stringify(corps) })
}

export type Environnement = {
  journal: EvenementSuivi[]
  deps: Dependances
  stockage: StockageLimites | undefined
}

export function environnement(
  fournisseur: Fournisseur,
  options: { protections?: Partial<Protections>; profil?: () => Promise<Profil>; maintenant?: () => Date } = {},
): Environnement {
  const journal: EvenementSuivi[] = []
  const protections: Protections = {
    stockage: new StockageMemoire(),
    limites: { visiteur: 10, total: 200 },
    secret: "secret-de-test",
    surVercel: false,
    ...options.protections,
  }
  return {
    journal,
    stockage: protections.stockage,
    deps: {
      profil: options.profil ?? (async () => profilTest),
      fournisseur: () => fournisseur,
      protections: () => protections,
      journal: (e) => journal.push(e),
      maintenant: options.maintenant,
    },
  }
}

export async function appeler(tache: Tache, req: Request, env: Environnement) {
  const r = await traiterRequete(tache, req, env.deps)
  return { status: r.status, corps: (await r.json()) as Record<string, unknown>, entetes: r.headers }
}

/** Capture tout ce qui est écrit sur la console pendant le test. */
export function capturerConsole(): string[] {
  const lignes: string[] = []
  for (const niveau of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, niveau).mockImplementation((...args: unknown[]) => {
      lignes.push(args.map(String).join(" "))
    })
  }
  return lignes
}
