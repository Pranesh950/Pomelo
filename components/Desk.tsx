type Rect = [number, number, number, number, string]

function box(x: number, y: number, w: number, h: number, fill: string, outline: string, knock = 2): Rect[] {
  return [
    [x + knock, y - 1, w - knock * 2, h + 2, outline],
    [x - 1, y + knock, w + 2, h - knock * 2, outline],
    [x + knock, y, w - knock * 2, h, fill],
    [x, y + knock, w, h - knock * 2, fill],
  ]
}

const PASTEL = {
  wood: '#f2cfa8',
  woodLight: '#fce4c6',
  woodFront: '#e7b98f',
  woodEdge: '#b3825f',
  screen: '#cbb6ef',
  screenEdge: '#8f79b3',
  glass: '#f4edff',
  key: '#f3e2ee',
  keyEdge: '#bd9fb8',
  mug: '#f9b9c8',
  mugEdge: '#cf8497',
  pot: '#ffc7a8',
  potEdge: '#c98f6f',
  leaf: '#9fe0c4',
  steam: '#fff7ec',
}

const DIM = {
  wood: '#efdfd6',
  woodLight: '#f8ece5',
  woodFront: '#e2cfc6',
  woodEdge: '#b6a2ab',
  screen: '#dfd6ea',
  screenEdge: '#b3a6bf',
  glass: '#f6f1f7',
  key: '#efe7ec',
  keyEdge: '#c4b7c1',
  mug: '#efe0e2',
  mugEdge: '#c1adb3',
  pot: '#eed3c6',
  potEdge: '#c0a89c',
  leaf: '#c8ded3',
  steam: '#fdf6ef',
}

export function Desk({ empty = false }: { empty?: boolean }) {
  const c = empty ? DIM : PASTEL
  const rects: Rect[] = [
    [10, 52, 100, 3, '#e2cad6'],

    // monitor
    ...box(14, 12, 26, 20, c.screen, c.screenEdge),
    [19, 17, 8, 2, empty ? '#f2ecf5' : '#a7e3c9'],
    [19, 21, 13, 2, empty ? '#f2ecf5' : '#f9b9c8'],
    [19, 25, 5, 2, empty ? '#f2ecf5' : '#a9d6f5'],
    [16, 14, 3, 1, '#fffdf8'],
    ...box(24, 32, 6, 4, c.screen, c.screenEdge, 1),

    // desk and legs
    ...box(2, 30, 116, 8, c.wood, c.woodEdge),
    [8, 31, 100, 2, c.woodLight],
    ...box(8, 38, 104, 8, c.woodFront, c.woodEdge),
    ...box(14, 46, 10, 8, c.woodFront, c.woodEdge, 1),
    ...box(96, 46, 10, 8, c.woodFront, c.woodEdge, 1),

    // keyboard
    ...box(46, 33, 26, 4, c.key, c.keyEdge, 1),
    [48, 34, 22, 1, '#fffaf3'],

    // mug with a fat handle and a puff of steam
    ...box(85, 24, 9, 8, c.mug, c.mugEdge),
    ...box(94, 26, 3, 4, c.mug, c.mugEdge, 1),
    [87, 25, 2, 1, '#fff2f5'],
    [88, 20, 1, 3, c.steam],
    [91, 18, 1, 3, c.steam],

    // plump plant
    ...box(104, 36, 10, 8, c.pot, c.potEdge),
    [105, 37, 4, 1, '#ffdcc8'],
    [106, 31, 2, 5, c.leaf],
    [110, 29, 2, 7, c.leaf],
    [102, 32, 2, 4, c.leaf],
    [108, 27, 2, 3, c.leaf],
    [109, 28, 1, 1, '#d6f5e7'],
  ]

  return (
    <svg
      className="station__desk"
      viewBox="0 0 120 56"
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
  const outline = '#a98ea2'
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
