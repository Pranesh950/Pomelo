export function RoomWall() {
  const windows = [20, 112, 204]

  return (
    <svg viewBox="0 0 300 62" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="0" y="0" width="300" height="62" fill="#1a1d3a" />
      <rect x="0" y="6" width="300" height="2" fill="#2b3058" opacity="0.8" />
      <rect x="0" y="56" width="300" height="6" fill="#12142a" />

      {windows.map((x, index) => (
        <g key={x}>
          <rect x={x} y="10" width="76" height="38" fill="#101322" />
          <rect x={x + 3} y="13" width="70" height="32" fill="#16213f" />
          <rect x={x + 3} y="13" width="70" height="2" fill="#1f355f" />
          <rect x={x + 3} y="43" width="70" height="2" fill="#0d1428" />
          <rect x={x + 35} y="13" width="2" height="32" fill="#101322" />
          <rect x={x + 3} y="29" width="70" height="2" fill="#101322" />
          {[6, 15, 22, 29, 44, 51, 58, 65].map((offset, i) => (
            <rect
              key={`${x}-${offset}`}
              x={x + offset}
              y={17 + ((i * 7) % 18)}
              width="2"
              height="2"
              fill="#d9e6ff"
              opacity={0.75}
            />
          ))}
          {index === 1 && (
            <>
              <rect x={x + 52} y="19" width="10" height="8" fill="#ffe9a8" />
              <rect x={x + 54} y="17" width="6" height="2" fill="#ffe9a8" />
              <rect x={x + 56} y="21" width="2" height="2" fill="#d8c47a" />
            </>
          )}
          <rect x={x - 4} y="48" width="84" height="4" fill="#2a2f56" />
          <rect x={x - 4} y="48" width="84" height="2" fill="#3b4372" />
        </g>
      ))}

      <g>
        <rect x="99" y="24" width="14" height="14" fill="#0e1020" />
        <rect x="100" y="25" width="12" height="12" fill="#f3e9d8" />
        <rect x="105" y="27" width="2" height="5" fill="#232042" />
        <rect x="106" y="31" width="4" height="2" fill="#232042" />
        <rect x="100" y="25" width="12" height="1" fill="#ffcb4f" opacity="0.8" />
      </g>

      <g>
        <rect x="188" y="20" width="14" height="18" fill="#0e1020" />
        <rect x="189" y="21" width="12" height="16" fill="#1d2144" />
        <rect x="190" y="29" width="2" height="6" fill="#6cb6ff" />
        <rect x="193" y="26" width="2" height="9" fill="#57e0a8" />
        <rect x="196" y="31" width="2" height="4" fill="#ffcb4f" />
      </g>
    </svg>
  )
}
