import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Polema — marketing that ships from one chat',
  description:
    'A CMO who plans and ships the work, nine specialist desks, and built-in creator networks: podcasts, Reels, YouTube, LinkedIn and newsletters. Ultra-low CPMs, great conversion.',
}

export const viewport: Viewport = {
  themeColor: '#fdf3e8',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
