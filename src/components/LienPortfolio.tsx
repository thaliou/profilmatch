import { ExternalLink } from "lucide-react"

const URL_PORTFOLIO = "https://aliou-thiam.info"

export function LienPortfolio() {
  return (
    <a href={URL_PORTFOLIO} className="btn btn-outline btn-accent">
      Voir le portfolio d&apos;Aliou THIAM
      <ExternalLink className="h-4 w-4" aria-hidden="true" />
    </a>
  )
}
