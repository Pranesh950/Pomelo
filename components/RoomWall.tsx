type Rect = [number, number, number, number, string]

function box(x: number, y: number, w: number, h: number, fill: string, outline: string, knock = 2): Rect[] {
  return [
    [x + knock, y - 1, w - knock * 2, h + 2, outline],
    [x - 1, y + knock, w + 2, h - knock * 2, outline],
    [x + knock, y, w - knock * 2, h, fill],
    [x, y + knock, w, h - knock * 2, fill],
  ]
}

const FLAGS = ['#f9b9c8', '#9fe0c4', '#ffe4a8', '#cbb6ef', '#a9d6f5']

export function RoomWall() {
  const rects: Rect[] = [
    [0, 0, 300, 64, '#f8e3d6'],
    [0, 0, 300, 1, '#fdeee3'],
    [0, 56, 300, 8, '#edcdbb'],
    [0, 56, 300, 2, '#f6dfcd'],
  ]

  // bunting across the top
  for (let i = 0; i < 25; i += 1) {
    const x = 4 + i * 12
    const colour = FLAGS[i % FLAGS.length]
    rects.push([x, 2, 8, 1, colour])
    rects.push([x + 1, 3, 6, 1, colour])
    rects.push([x + 2, 4, 4, 1, colour])
    rects.push([x + 3, 5, 2, 1, colour])
  }
  rects.push([0, 1, 300, 1, '#c9a7b6'])

  const windows = [18, 114, 210]
  windows.forEach((x, index) => {
    rects.push(...box(x, 12, 76, 38, '#cbb6ef', '#9a82bf'))
    rects.push([x + 5, 16, 66, 30, '#bfe2f6'])
    rects.push([x + 5, 16, 66, 2, '#d8effb'])
    rects.push([x + 5, 44, 66, 2, '#a7d2ec'])
    rects.push([x + 37, 16, 2, 30, '#9a82bf'])
    rects.push([x + 5, 30, 66, 2, '#9a82bf'])

    // clouds
    rects.push([x + 12, 21, 16, 4, '#fffdf8'])
    rects.push([x + 16, 19, 8, 3, '#fffdf8'])
    rects.push([x + 44, 37, 14, 4, '#fffdf8'])

    if (index === 0) {
      rects.push([x + 50, 20, 10, 8, '#ffe4a8'])
      rects.push([x + 52, 18, 6, 2, '#ffe4a8'])
    }
    if (index === 1) {
      rects.push([x + 10, 36, 2, 2, '#fff7ec'])
      rects.push([x + 54, 22, 2, 2, '#fff7ec'])
    }
    rects.push([x - 5, 48, 86, 5, '#f6dccb'])
    rects.push([x - 5, 48, 86, 2, '#fceadc'])
  })

  // clock between the windows
  rects.push(...box(99, 22, 16, 16, '#fff7ec', '#c9a7b6', 2))
  rects.push([106, 25, 2, 6, '#6b5168'])
  rects.push([107, 30, 5, 2, '#6b5168'])
  rects.push([100, 23, 3, 1, '#ffffff'])

  // a little framed chart on the wall
  rects.push(...box(196, 18, 14, 18, '#fff7ec', '#c9a7b6', 2))
  rects.push([198, 30, 2, 4, '#9fe0c4'])
  rects.push([201, 27, 2, 7, '#f9b9c8'])
  rects.push([204, 24, 2, 10, '#cbb6ef'])
  rects.push([198, 20, 10, 2, '#e6d3e0'])

  return (
    <svg viewBox="0 0 300 64" shapeRendering="crispEdges" aria-hidden="true">
      {rects.map(([x, y, w, h, fill], index) => (
        <rect key={`${x}-${y}-${index}`} x={x} y={y} width={w} height={h} fill={fill} />
      ))}
    </svg>
  )
}
