const URL_PORTFOLIO = "https://aliou-thiam.info"

export function LienPortfolio() {
  return (
    <a
      href={URL_PORTFOLIO}
      className="inline-block rounded-md bg-blue-700 px-5 py-3 font-medium text-white underline-offset-4 hover:bg-blue-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
    >
      Voir le portfolio d&apos;Aliou THIAM
    </a>
  )
}
