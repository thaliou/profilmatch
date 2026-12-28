import type { Metadata, Viewport } from "next"
import "./globals.css"

export const metadata: Metadata = {
  title: "ProfilMatch – comparer une offre au profil d'Aliou THIAM",
  description:
    "Assistant IA qui compare le profil d'Aliou THIAM à une offre de stage, exigence par exigence, avec un lien vers chaque preuve.",
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#282a36",
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" data-theme="dracula">
      <body className="min-h-screen bg-base-100 text-base-content antialiased">{children}</body>
    </html>
  )
}
