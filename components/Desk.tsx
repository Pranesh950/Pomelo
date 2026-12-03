export function Desk({ empty = false }: { empty?: boolean }) {
  const wood = empty ? '#6b5541' : '#c08a54'
  const woodLight = empty ? '#7d624a' : '#d9a068'
  const woodDark = empty ? '#4c3c2e' : '#8a5a35'
  const leg = empty ? '#3d3026' : '#6d452a'
  const screen = empty ? '#1a1a28' : '#26304a'
  const screenGlow = empty ? '#22222f' : '#3c5a86'
  const kit = empty ? '#3a3444' : '#3a3a52'

  return (
    <svg
      className="station__desk"
      viewBox="0 0 120 54"
      shapeRendering="crispEdges"
      aria-hidden="true"
      preserveAspectRatio="xMidYMax meet"
    >
      <rect x="8" y="48" width="104" height="5" fill="#000" opacity="0.3" />
      <rect x="10" y="42" width="9" height="9" fill={leg} />
      <rect x="101" y="42" width="9" height="9" fill={leg} />

      <rect x="0" y="27" width="120" height="3" fill={woodLight} />
      <rect x="0" y="30" width="120" height="7" fill={wood} />
      <rect x="3" y="37" width="114" height="7" fill={woodDark} />
      <rect x="3" y="37" width="114" height="2" fill="#000" opacity="0.25" />

      <rect x="17" y="23" width="12" height="4" fill={kit} />
      <rect x="9" y="4" width="28" height="19" fill="#101322" />
      <rect x="11" y="6" width="24" height="15" fill={screen} />
      <rect x="13" y="8" width="20" height="2" fill={screenGlow} />
      <rect x="13" y="12" width="12" height="2" fill={screenGlow} opacity="0.7" />
      <rect x="13" y="16" width="16" height="2" fill={screenGlow} opacity="0.5" />

      <rect x="52" y="22" width="26" height="4" fill={kit} />
      <rect x="56" y="23" width="18" height="2" fill="#000" opacity="0.2" />

      <rect x="92" y="20" width="7" height="7" fill={empty ? '#454052' : '#ffcb4f'} />
      <rect x="92" y="20" width="7" height="2" fill="#fff" opacity="0.45" />

      <rect x="106" y="24" width="3" height="5" fill="#8a5a3a" />
      <rect x="103" y="17" width="9" height="7" fill="#b35c3a" />
      <rect x="105" y="12" width="2" height="5" fill={empty ? '#4b5a44' : '#4f8f5c'} />
      <rect x="108" y="14" width="2" height="3" fill={empty ? '#4b5a44' : '#4f8f5c'} />
      <rect x="101" y="14" width="2" height="3" fill={empty ? '#4b5a44' : '#4f8f5c'} />
    </svg>
  )
}

export function LockBadge() {
  return (
    <svg width="22" height="26" viewBox="0 0 11 13" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="3" y="1" width="5" height="1" fill="#7d7aa6" />
      <rect x="2" y="2" width="1" height="4" fill="#7d7aa6" />
      <rect x="8" y="2" width="1" height="4" fill="#7d7aa6" />
      <rect x="1" y="6" width="9" height="6" fill="#a2a0c4" />
      <rect x="1" y="6" width="9" height="1" fill="#d8d5ee" />
      <rect x="5" y="8" width="1" height="2" fill="#22233a" />
    </svg>
  )
}
