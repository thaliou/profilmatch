import { NextResponse, type NextRequest } from "next/server"

// Politique de sécurité du contenu (CSP) des pages, avec un nonce neuf à chaque
// requête : seuls les scripts du site, portant ce nonce, s'exécutent. Pas de
// 'unsafe-inline' pour les scripts ; 'unsafe-eval' seulement en développement,
// où React en a besoin (docs Next.js : guides/content-security-policy).

export function politiqueCsp(nonce: string, options: { developpement: boolean; https: boolean }): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${options.developpement ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(options.https ? ["upgrade-insecure-requests"] : []),
  ].join("; ")
}

export function proxy(requete: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64")
  const csp = politiqueCsp(nonce, {
    developpement: process.env.NODE_ENV === "development",
    https: requete.headers.get("x-forwarded-proto") === "https",
  })
  // Next.js lit la CSP de la requête et appose le nonce à ses propres scripts.
  const entetes = new Headers(requete.headers)
  entetes.set("x-nonce", nonce)
  entetes.set("Content-Security-Policy", csp)
  const reponse = NextResponse.next({ request: { headers: entetes } })
  reponse.headers.set("Content-Security-Policy", csp)
  return reponse
}

export const config = {
  matcher: [
    {
      // Pages seulement : ni l'API (JSON), ni les fichiers statiques.
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
}
