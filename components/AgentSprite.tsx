import { ROLE_MAP } from '@/lib/roles'

const BODY = [
  '................',
  '.....hhhhhh.....',
  '....hhhhhhhh....',
  '....hssssssh....',
  '....hsesesh.....',
  '.....sssss......',
  '......sss.......',
  '....jjwjjwjj....',
  '...sjjjjjjjjs...',
  '...sjjJjjJjjs...',
  '...sjjjjjjjjs...',
  '....jjjjjjjj....',
  '.....pppppp.....',
  '.....pp..pp.....',
  '.....pp..pp.....',
  '.....pp..pp.....',
  '.....bb..bb.....',
  '................',
]

type Rgba = [number, number, number, number, string]

type Accessory = { x: number; y: number; w: number; h: number; c: 'accent' | 'light' | 'ink' | 'white' | 'gold' }[]

const ACCESSORIES: Record<string, Accessory> = {
  cmo: [
    { x: 5, y: 0, w: 6, h: 1, c: 'gold' },
    { x: 5, y: 1, w: 1, h: 1, c: 'gold' },
    { x: 10, y: 1, w: 1, h: 1, c: 'gold' },
    { x: 7, y: 7, w: 2, h: 1, c: 'gold' },
    { x: 7, y: 8, w: 2, h: 2, c: 'gold' },
  ],
  content: [
    { x: 13, y: 6, w: 1, h: 5, c: 'accent' },
    { x: 13, y: 11, w: 1, h: 1, c: 'ink' },
    { x: 2, y: 9, w: 2, h: 3, c: 'white' },
  ],
  seo: [
    { x: 12, y: 6, w: 2, h: 2, c: 'accent' },
    { x: 13, y: 8, w: 1, h: 2, c: 'accent' },
    { x: 12, y: 6, w: 1, h: 1, c: 'light' },
  ],
  paid: [
    { x: 4, y: 3, w: 1, h: 3, c: 'accent' },
    { x: 11, y: 3, w: 1, h: 3, c: 'accent' },
    { x: 5, y: 2, w: 6, h: 1, c: 'accent' },
  ],
  email: [
    { x: 2, y: 9, w: 3, h: 2, c: 'white' },
    { x: 2, y: 9, w: 3, h: 1, c: 'accent' },
  ],
  social: [
    { x: 13, y: 7, w: 1, h: 4, c: 'accent' },
    { x: 11, y: 0, w: 4, h: 2, c: 'white' },
    { x: 12, y: 2, w: 2, h: 1, c: 'white' },
  ],
  brand: [
    { x: 4, y: 1, w: 6, h: 1, c: 'accent' },
    { x: 2, y: 10, w: 3, h: 2, c: 'white' },
    { x: 3, y: 11, w: 1, h: 1, c: 'accent' },
  ],
  analytics: [
    { x: 10, y: 0, w: 4, h: 3, c: 'white' },
    { x: 11, y: 1, w: 1, h: 1, c: 'accent' },
    { x: 13, y: 1, w: 1, h: 2, c: 'accent' },
  ],
  copy: [
    { x: 2, y: 8, w: 1, h: 4, c: 'accent' },
    { x: 10, y: 0, w: 4, h: 2, c: 'white' },
  ],
}

const SKINS = ['#f2c9a0', '#e2ad82', '#c98a5c', '#a9714a', '#8d5b3a', '#f7dcc0']
const HAIRS = ['#2a2135', '#4a2f1f', '#6b4226', '#20263c', '#3b2a48', '#141621']

function pick<T>(list: T[], seed: string): T {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 100000
  }
  return list[hash % list.length]
}

function shade(hex: string, amount: number): string {
  const value = hex.replace('#', '')
  const num = parseInt(value.length === 3 ? value.split('').map((c) => c + c).join('') : value, 16)
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amount))
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount))
  const b = Math.min(255, Math.max(0, (num & 255) + amount))
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`
}

export function AgentSprite({
  roleSlug,
  name,
  size = 3,
  dim = false,
}: {
  roleSlug: string
  name: string
  size?: number
  dim?: boolean
}) {
  const role = ROLE_MAP[roleSlug]
  const jacket = role?.color ?? '#9aa0c0'
  const skin = pick(SKINS, name || roleSlug)
  const hair = pick(HAIRS, `${name}-hair`)

  const palette: Record<string, string> = {
    h: hair,
    s: skin,
    e: '#242034',
    j: jacket,
    J: shade(jacket, -38),
    w: '#f6f1e6',
    p: '#2c3050',
    b: '#1b1d2e',
  }

  const cells: Rgba[] = []
  BODY.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const char = row[x]
      if (char === '.') continue
      const color = palette[char]
      if (!color) continue
      cells.push([x, y, 1, 1, color])
    }
  })

  const extras = ACCESSORIES[roleSlug] ?? []
  const accentMap: Record<string, string> = {
    accent: jacket,
    light: shade(jacket, 55),
    ink: '#1b1d2e',
    white: '#f6f1e6',
    gold: '#ffcb4f',
  }
  for (const item of extras) {
    cells.push([item.x, item.y, item.w, item.h, accentMap[item.c] ?? jacket])
  }

  return (
    <svg
      width={16 * size}
      height={18 * size}
      viewBox="0 0 16 18"
      shapeRendering="crispEdges"
      aria-hidden="true"
      style={dim ? { opacity: 0.6 } : undefined}
    >
      {cells.map(([x, y, w, h, color], index) => (
        <rect key={`${x}-${y}-${index}`} x={x} y={y} width={w} height={h} fill={color} />
      ))}
    </svg>
  )
}
