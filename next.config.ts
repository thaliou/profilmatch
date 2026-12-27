import type { NextConfig } from "next"

// En-têtes de sécurité envoyés avec chaque réponse. La politique CSP complète
// viendra à l'étape 6 (voir docs/CONCEPTION.md, section 5).
const enTetesSecurite = [
  // Le navigateur ne devine pas le type d'un fichier : il suit Content-Type.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Interdit d'afficher le site dans une iframe (protection contre le clickjacking).
  { key: "X-Frame-Options", value: "DENY" },
  // N'envoie que l'origine (pas l'adresse complète) aux autres sites.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Désactive les fonctions du navigateur dont le site n'a pas besoin.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  // Isole la fenêtre des pages ouvertes depuis un autre site.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Impose HTTPS pendant 2 ans, sous-domaines compris.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
]

const nextConfig: NextConfig = {
  // Pas d'export statique : le projet aura des routes API côté serveur.
  // N'annonce pas « X-Powered-By: Next.js ».
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: enTetesSecurite }]
  },
}

export default nextConfig
