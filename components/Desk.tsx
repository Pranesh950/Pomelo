type Rect = [number, number, number, number, string]

/** A soft pixel box: knocked corners and a coloured outline one pixel out. */
function box(x: number, y: number, w: number, h: number, fill: string, outline: string, knock = 2): Rect[] {
  return [
    [x + knock, y - 1, w - knock * 2, h + 2, outline],
    [x - 1, y + knock, w + 2, h - knock * 2, outline],
    [x + knock, y, w - knock * 2, h, fill],
    [x, y + knock, w, h - knock * 2, fill],
  ]
}

const COZY = {
  oakTop: '#f7dfbe',
  oak: '#eecfaa',
  oakFront: '#dcab7f',
  oakEdge: '#a2714f',
  cream: '#f8ecda',
  oat: '#f1e2cd',
  keycap: '#ddc5a9',
  cocoa: '#8a5f45',
  screen: '#c7d2e7',
  screenEdge: '#9fabc7',
  screenMint: '#a9c9a4',
  screenPink: '#f6b3c0',
  screenButter: '#ffdca0',
  screenLav: '#c9b6e0',
  mug: '#f9c3cd',
  mugEdge: '#cf8497',
  cushion: '#bdd0e2',
  cushionEdge: '#8fa3c0',
  blanket: '#ffc7a8',
  pot: '#e8a48a',
  potEdge: '#b87a5f',
  leaf: '#a9c9a4',
  leafLight: '#cbe0c4',
  steve: '#fff8ec',
}

const MUTED = {
  oakTop: '#f4e8da',
  oak: '#ebddce',
  oakFront: '#ded0c2',
  oakEdge: '#ab9a8c',
  cream: '#f6eee6',
  oat: '#efe6dc',
  keycap: '#ded3c7',
  cocoa: '#8f8075',
  screen: '#e4dee7',
  screenEdge: '#c2bac6',
  screenMint: '#cfe0cc',
  screenPink: '#e8d4d9',
  screenButter: '#efe2cd',
  screenLav: '#dad2e5',
  mug: '#eddcde',
  mugEdge: '#c3afb3',
  cushion: '#dfe2e7',
  cushionEdge: '#bcbfc6',
  blanket: '#efe0d6',
  pot: '#e6d2c8',
  potEdge: '#bfa79b',
  leaf: '#cddccb',
  leafLight: '#e0e9de',
  steve: '#f8f4ee',
}

export function Desk({ empty = false }: { empty?: boolean }) {
  const c = empty ? MUTED : COZY
  const rects: Rect[] = [
    [6, 80, 128, 4, '#e2cdd7'],

    // the chair behind the desk: plush cushion and a folded blanket
    ...box(104, 24, 30, 26, c.oakFront, c.oakEdge, 3),
    ...box(108, 28, 22, 15, c.cushion, c.cushionEdge, 2),
    [108, 28, 22, 5, c.blanket],
    [108, 33, 22, 2, '#ffd9c2'],

    // desk surface, front panel and stubby legs
    ...box(2, 50, 136, 10, c.oakTop, c.oakEdge, 2),
    [10, 51, 120, 2, '#fdf0dc'],
    ...box(10, 60, 120, 10, c.oak, c.oakEdge, 2),
    ...box(16, 70, 10, 10, c.oakFront, c.oakEdge, 1),
    ...box(114, 70, 10, 10, c.oakFront, c.oakEdge, 1),

    // desk lamp with a butter shade and a warm pool of light
    [4, 27, 16, 3, 'rgba(255, 214, 140, 0.55)'],
    [8, 30, 8, 2, 'rgba(255, 214, 140, 0.4)'],
    [10, 28, 3, 20, c.oakEdge],
    ...box(3, 48, 18, 6, c.oakFront, c.oakEdge, 2),
    ...box(0, 14, 24, 14, '#ffe4a8', '#d9b06a', 3),
    [4, 17, 5, 2, '#fff3d0'],

    // chunky monitor: thick rounded bezel, soft screen, stubby base
    [49, 46, 12, 4, c.oakFront],
    ...box(42, 48, 26, 5, c.oakFront, c.oakEdge, 2),
    ...box(32, 12, 46, 34, c.cream, c.oakEdge, 3),
    ...box(37, 17, 36, 24, c.screen, c.screenEdge, 2),
    [41, 27, 4, 8, c.screenMint],
    [46, 24, 4, 11, c.screenPink],
    [51, 30, 4, 5, c.screenButter],
    [56, 26, 4, 9, c.screenLav],
    [39, 19, 7, 2, 'rgba(255, 255, 255, 0.5)'],
    [38, 17, 3, 24, 'rgba(255, 214, 140, 0.3)'],

    // puffy keyboard with one-pixel keycaps
    ...box(38, 52, 36, 10, c.oat, '#c4a78d', 2),
    [42, 55, 3, 2, c.keycap],
    [46, 55, 3, 2, c.keycap],
    [50, 55, 3, 2, c.keycap],
    [54, 55, 3, 2, c.keycap],
    [58, 55, 3, 2, c.keycap],
    [62, 55, 3, 2, c.keycap],
    [44, 58, 3, 2, c.keycap],
    [48, 58, 3, 2, c.keycap],
    [52, 58, 3, 2, c.keycap],
    [56, 58, 3, 2, c.keycap],
    [50, 61, 14, 2, c.keycap],

    // pastel mug with a handle and a two-pixel curl of steam
    [15, 37, 2, 2, c.steve],
    [17, 34, 2, 2, c.steve],
    [15, 31, 2, 2, c.steve],
    ...box(22, 44, 12, 11, c.mug, c.mugEdge, 2),
    ...box(33, 46, 5, 6, c.mug, c.mugEdge, 1),
    [24, 45, 3, 2, '#ffe6ec'],

    // sticky notes tucked onto the monitor's edge
    [72, 20, 9, 9, c.screenPink],
    [73, 21, 5, 2, '#ffdbe4'],
    [72, 31, 9, 8, c.screenButter],
    [73, 32, 5, 2, '#fff0cf'],
    [72, 41, 9, 7, c.screenMint],

    // crooked stack of books
    ...box(80, 42, 24, 5, c.screenLav, '#b5a4cf', 1),
    ...box(82, 47, 21, 5, c.screenPink, '#d59aab', 1),
    ...box(79, 52, 23, 5, c.screenMint, '#8fb08c', 1),
    [84, 43, 6, 1, '#ece3f8'],
    [86, 48, 5, 1, '#ffdbe4'],

    // tiny round succulent in a terracotta pot
    [112, 42, 4, 6, c.leaf],
    [108, 45, 3, 4, c.leaf],
    [117, 45, 3, 4, c.leaf],
    [111, 40, 2, 3, c.leafLight],
    [115, 43, 2, 2, c.leafLight],
    ...box(108, 48, 16, 12, c.pot, c.potEdge, 2),
    [110, 48, 12, 2, '#f7bfa8'],

    // a sparkle of dust in the lamp light
    [29, 9, 1, 3, '#fff8ec'],
    [28, 10, 3, 1, '#fff8ec'],
  ]

  return (
    <svg
      className="station__desk"
      viewBox="0 0 140 84"
      shapeRendering="crispEdges"
      aria-hidden="true"
      preserveAspectRatio="xMidYMax meet"
    >
      {rects.map(([x, y, w, h, fill], index) => (
        <rect key={`${x}-${y}-${index}`} x={x} y={y} width={w} height={h} fill={fill} />
      ))}
    </svg>
  )
}

export function LockBadge() {
  const outline = '#b49a8a'
  const body = '#ffe4a8'
  const edge = '#d4ac68'

  return (
    <svg width="24" height="28" viewBox="0 0 12 14" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="4" y="1" width="4" height="1" fill={outline} />
      <rect x="3" y="2" width="1" height="4" fill={outline} />
      <rect x="8" y="2" width="1" height="4" fill={outline} />
      <rect x="4" y="2" width="4" height="1" fill={outline} />
      <rect x="2" y="6" width="8" height="1" fill={outline} />
      <rect x="2" y="12" width="8" height="1" fill={outline} />
      <rect x="1" y="7" width="1" height="5" fill={outline} />
      <rect x="10" y="7" width="1" height="5" fill={outline} />
      <rect x="2" y="7" width="8" height="5" fill={body} />
      <rect x="3" y="7" width="6" height="1" fill="#fff3d0" />
      <rect x="5" y="9" width="2" height="2" fill={edge} />
    </svg>
  )
}
