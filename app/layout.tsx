import type { Metadata, Viewport } from 'next'
import { Archivo } from 'next/font/google'
import './globals.css'

export const metadata: Metadata = {
  title: 'Polema: a marketing team you talk to',
  description:
    'A CMO answers your messages and nine specialist desks do the work. Ads run on podcasts, Reels, YouTube, LinkedIn and newsletters.',
}

export const viewport: Viewport = {
  themeColor: '#fdf3e8',
  interactiveWidget: 'resizes-content',
}

// One family for the page. The width axis lets headings run wide and text stay normal.
const archivo = Archivo({
  subsets: ['latin'],
  weight: 'variable',
  axes: ['wdth'],
  variable: '--font-archivo',
  display: 'swap',
})

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>{children}</body>
    </html>
  )
}
