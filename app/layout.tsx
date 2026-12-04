import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Polema — your marketing department',
  description:
    'A pixel-art office staffed by marketing specialists. Start with a CMO, hire the desks you need, brief them from one thread, and cut your first clip in the studio.',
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
