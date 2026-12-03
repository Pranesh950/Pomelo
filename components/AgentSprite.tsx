import { ROLE_MAP } from '@/lib/roles'

type Rect = [number, number, number, number, string]

function shade(hex: string, amount: number): string {
  const value = hex.replace('#', '')
  const num = parseInt(value.length === 3 ? value.split('').map((c) => c + c).join('') : value, 16)
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amount))
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount))
  const b = Math.min(255, Math.max(0, (num & 255) + amount))
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`
}

/** A soft pixel box: knocked corners and a coloured outline one pixel out. */
function box(x: number, y: number, w: number, h: number, fill: string, outline: string, knock = 1): Rect[] {
  return [
    [x + knock, y - 1, w - knock * 2, h + 2, outline],
    [x - 1, y + knock, w + 2, h - knock * 2, outline],
    [x + knock, y, w - knock * 2, h, fill],
    [x, y + knock, w, h - knock * 2, fill],
  ]
}

const SKINS = ['#ffdcc0', '#f7c8a6', '#eab392', '#dba184', '#c9906f']
const HAIRS = ['#7a5a66', '#95604f', '#6b5580', '#8a6a4a', '#5d4b6e']

function pick<T>(list: T[], seed: string): T {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 100000
  }
  return list[hash % list.length]
}

type Accessory = (colour: string) => Rect[]

const ACCESSORIES: Record<string, Accessory> = {
  cmo: (c) => [
    [5, 0, 6, 1, '#ffdf8f'],
    [5, 1, 1, 1, '#ffdf8f'],
    [10, 1, 1, 1, '#ffdf8f'],
    [7, 12, 2, 3, '#ffdf8f'],
  ],
  content: (c) => [
    [14, 10, 1, 4, '#ffe4a8'],
    [14, 14, 1, 1, '#7a5a66'],
    [1, 12, 2, 2, '#fff7ec'],
  ],
  seo: (c) => [
    [12, 8, 2, 2, c],
    [13, 10, 1, 2, c],
    [12, 8, 1, 1, '#fff7ec'],
  ],
  paid: (c) => [
    [2, 4, 1, 2, c],
    [13, 4, 1, 2, c],
    [4, 2, 8, 1, c],
  ],
  email: (c) => [
    [1, 12, 3, 2, '#fff7ec'],
    [1, 12, 3, 1, c],
  ],
  social: (c) => [
    [14, 12, 1, 3, c],
    [10, 0, 4, 2, '#fff7ec'],
    [11, 1, 2, 1, c],
  ],
  brand: (c) => [
    [3, 2, 7, 2, c],
    [1, 13, 3, 2, '#fff7ec'],
    [2, 14, 1, 1, c],
  ],
  analytics: (c) => [
    [9, 0, 5, 3, '#fff7ec'],
    [10, 1, 1, 1, c],
    [12, 1, 1, 2, c],
  ],
  copy: (c) => [
    [1, 11, 1, 4, c],
    [10, 0, 4, 2, '#fff7ec'],
  ],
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
  const jacket = role?.color ?? '#cbb6ef'
  const skin = pick(SKINS, name || roleSlug)
  const hair = pick(HAIRS, `${name}-hair`)

  const ink = '#4b3a52'
  const skinEdge = shade(skin, -55)
  const hairEdge = shade(hair, -38)
  const jacketEdge = shade(jacket, -60)
  const pants = '#6d5b83'
  const shoe = '#8d6a72'
  const shoeEdge = '#5e4450'

  const rects: Rect[] = [
    // hair, then the face on top of it, so the bob has soft bangs
    ...box(2, 2, 12, 4, hair, hairEdge),
    ...box(4, 5, 8, 6, skin, skinEdge),
    // shine, cheeks and a tiny smile
    [4, 3, 2, 1, shade(hair, 34)],
    [6, 8, 1, 2, ink],
    [9, 8, 1, 2, ink],
    [5, 10, 1, 1, '#f59db3'],
    [10, 10, 1, 1, '#f59db3'],
    [7, 10, 2, 1, shade(skin, -40)],
    // arms, body and collar
    ...box(1, 12, 2, 3, jacket, jacketEdge),
    ...box(13, 12, 2, 3, jacket, jacketEdge),
    ...box(3, 11, 10, 4, jacket, jacketEdge),
    [6, 11, 4, 1, '#fff7ec'],
    [4, 13, 8, 1, shade(jacket, -18)],
    // stubby legs and rounded shoes
    [5, 15, 2, 2, pants],
    [9, 15, 2, 2, pants],
    [4, 16, 3, 2, shoe],
    [9, 16, 3, 2, shoe],
    [4, 17, 3, 1, shoeEdge],
    [9, 17, 3, 1, shoeEdge],
  ]

  rects.push(...(ACCESSORIES[roleSlug] ?? (() => []))(jacket))

  return (
    <svg
      width={16 * size}
      height={18 * size}
      viewBox="0 0 16 18"
      shapeRendering="crispEdges"
      aria-hidden="true"
      style={dim ? { opacity: 0.65 } : undefined}
    >
      {rects.map(([x, y, w, h, fill], index) => (
        <rect key={`${x}-${y}-${index}`} x={x} y={y} width={w} height={h} fill={fill} />
      ))}
    </svg>
  )
}
