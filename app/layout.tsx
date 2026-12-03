import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Pixel Dept. — a marketing department of AI agents',
  description:
    'A pixel-art office staffed by AI marketing agents. Start with a CMO, hire specialists as the work grows, and connect the channels they work from.',
}

export const viewport: Viewport = {
  themeColor: '#0c0d16',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
