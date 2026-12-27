import { describe, expect, it } from "vitest"
import { termesARelire } from "../evals/relecture"

const profil = JSON.stringify({
  technologies: ["Python", "TensorFlow / Keras", "PySpark", "SQL Server", "Amazon S3", "Node.js", "CI/CD"],
  resultat: "95,9 % sur 97 images",
})

describe("termesARelire", () => {
  it("signale une technologie absente du profil et de la question", () => {
    const r = termesARelire("Il utilise Python, PySpark et PL/SQL.", [profil, "Quels langages ?"])
    expect(r.technologies).toEqual(["PL/SQL"])
  })

  it("ignore les technologies citées par l'utilisateur", () => {
    const r = termesARelire("Le profil ne mentionne pas Terraform.", [profil, "A-t-il utilisé Terraform ?"])
    expect(r.technologies).toEqual([])
  })

  it("reconnaît une technologie composée dont chaque partie est connue", () => {
    expect(termesARelire("Avec TensorFlow/Keras et Node.js.", [profil]).technologies).toEqual([])
  })

  it("signale les sigles, chiffres et noms avec chiffre inconnus", () => {
    const r = termesARelire("Il a déployé sur AWS Lambda et EC2 avec 12 serveurs, 95,9 % de réussite.", [profil])
    expect(r.technologies).toEqual(["AWS", "Lambda", "EC2"])
    expect(r.chiffres).toEqual(["12"])
  })

  it("ne signale pas un mot ordinaire en début de phrase", () => {
    expect(termesARelire("Oui. Pendant son projet, il a utilisé Python.", [profil]).technologies).toEqual([])
  })

  it("compare les chiffres sans tenir compte de la virgule ou du point", () => {
    expect(termesARelire("Précision de 95.9 % sur 97 images.", [profil]).chiffres).toEqual([])
  })
})
