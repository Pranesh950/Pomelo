import type { Metadata, Viewport } from 'next'
import { Geist_Mono, Instrument_Serif, Inter_Tight } from 'next/font/google'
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

const instrument = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
  variable: '--font-instrument',
  display: 'swap',
})

const interTight = Inter_Tight({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-inter-tight',
  display: 'swap',
})

const geistMono = Geist_Mono({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-geist-mono',
  display: 'swap',
})

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${instrument.variable} ${interTight.variable} ${geistMono.variable}`}
    >
      <body>{children}</body>
    </html>
  )
}
