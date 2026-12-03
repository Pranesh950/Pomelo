type Rect = [number, number, number, number, string]

function box(x: number, y: number, w: number, h: number, fill: string, outline: string, knock = 2): Rect[] {
  return [
    [x + knock, y - 1, w - knock * 2, h + 2, outline],
    [x - 1, y + knock, w + 2, h - knock * 2, outline],
    [x + knock, y, w - knock * 2, h, fill],
    [x, y + knock, w, h - knock * 2, fill],
  ]
}

const BULBS = ['#fff3d0', '#ffc7a8']

export function RoomWall() {
  const rects: Rect[] = [
    // warm cream wall with an oat stripe and a soft caramel baseboard
    [0, 0, 300, 64, '#f9ecdf'],
    [0, 0, 300, 1, '#fdf5ec'],
    [0, 57, 300, 7, '#edd8c4'],
    [0, 57, 300, 2, '#f7e6d3'],
  ]

  // fairy lights: a sagging string of warm white and peach bulbs
  const bulbs = 28
  for (let i = 0; i <= bulbs; i += 1) {
    const x = 2 + i * (296 / bulbs)
    const sag = Math.round(Math.sin((i / bulbs) * Math.PI) * 4)
    const y = 3 + sag
    rects.push([Math.round(x), y, 2, 1, '#c9a382'])
  }
  for (let i = 1; i < bulbs; i += 2) {
    const x = 2 + i * (296 / bulbs)
    const sag = Math.round(Math.sin((i / bulbs) * Math.PI) * 4)
    rects.push([Math.round(x) - 1, 3 + sag + 1, 4, 4, BULBS[(i >> 1) % BULBS.length]])
    rects.push([Math.round(x) - 1, 3 + sag + 1, 2, 1, 'rgba(255, 255, 255, 0.5)'])
  }

  const windows = [16, 108, 200]
  windows.forEach((x, index) => {
    rects.push(...box(x, 12, 76, 40, '#eecfaa', '#a2714f'))
    // dusk sky: lavender up top, peach near the horizon
    rects.push([x + 5, 16, 66, 13, '#c9b6e0'])
    rects.push([x + 5, 29, 66, 8, '#f3c3ae'])
    rects.push([x + 5, 37, 66, 9, '#ffd0a8'])
    rects.push([x + 5, 16, 66, 2, '#d9cbe9'])
    rects.push([x + 37, 16, 2, 30, '#a2714f'])
    rects.push([x + 5, 30, 66, 2, '#a8846a'])
    rects.push([x + 5, 44, 66, 2, '#a8846a'])

    // a low butter sun and two little stars
    rects.push([x + 46, 34, 10, 8, '#ffdca0'])
    rects.push([x + 48, 32, 6, 2, '#ffdca0'])
    rects.push([x + 12, 20, 2, 2, '#fff3d0'])
    rects.push([x + 62, 24, 2, 2, '#fff3d0'])

    // a couple of cream clouds low in the window
    rects.push([x + 12, 39, 16, 4, '#fdeee2'])
    rects.push([x + 16, 37, 8, 2, '#fdeee2'])
    rects.push([x + 50, 40, 14, 3, '#fdeee2'])

    rects.push([x - 5, 50, 86, 5, '#f2ddc8'])
    rects.push([x - 5, 50, 86, 2, '#fcecda'])
    if (index === 1) rects.push([x + 8, 19, 1, 4, '#fff8ec'])
  })

  // cream clock between the first two windows
  rects.push(...box(94, 20, 16, 16, '#fff8ec', '#b49a8a', 2))
  rects.push([102, 23, 2, 6, '#8a6a68'])
  rects.push([103, 28, 5, 2, '#8a6a68'])
  rects.push([96, 21, 3, 1, '#ffffff'])

  // tiny framed sprout between the last two windows
  rects.push(...box(186, 18, 16, 20, '#fdf6ec', '#b49a8a', 2))
  rects.push([193, 26, 2, 8, '#a9c9a4'])
  rects.push([190, 29, 3, 3, '#a9c9a4'])
  rects.push([195, 28, 3, 3, '#cbe0c4'])
  rects.push([190, 34, 8, 3, '#e8a48a'])

  return (
    <svg viewBox="0 0 300 64" shapeRendering="crispEdges" aria-hidden="true">
      {rects.map(([x, y, w, h, fill], index) => (
        <rect key={`${x}-${y}-${index}`} x={x} y={y} width={w} height={h} fill={fill} />
      ))}
    </svg>
  )
}
