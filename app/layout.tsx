import type { Metadata, Viewport } from 'next'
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
