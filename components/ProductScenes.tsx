import type { ReactNode } from 'react'

/**
 * Two 320×96 pixel scenes for the hero split: the agents make a post, and the
 * agents join a business to a creator. The finished frame is the base state,
 * so reduced motion shows the point.
 */

const INK = '#111111'
const NAVY = '#0b1e3a'
const PAPER = '#fff9f1'
const LINE = '#e5d9cc'
const PINK = '#f9b9c8'
const ROSE = '#d57f97'
const MINT = '#a7e3c9'
const BUTTER = '#ffe4a8'
const PEACH = '#ffc7a8'
const WOOD = '#f2cfa8'

const Scene = ({ children, id }: { children: ReactNode; id: string }) => (
  <svg
    className={`product-scene product-scene--${id}`}
    viewBox="0 0 320 96"
    shapeRendering="crispEdges"
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
)

/** Three agents at their desks hand a finished post card to the right. */
export function TeamScene() {
  const shirts = [NAVY, ROSE, MINT]

  return (
    <Scene id="team">
      <rect x="0" y="86" width="320" height="2" fill={LINE} />

      {[10, 62, 114].map((x, index) => (
        <g className={`ps-agent ps-agent--${index + 1}`} key={x}>
          <rect x={x + 6} y="38" width="16" height="14" fill={PEACH} />
          <rect x={x + 9} y="43" width="2" height="2" fill={INK} />
          <rect x={x + 17} y="43" width="2" height="2" fill={INK} />
          <rect x={x + 12} y="47" width="4" height="2" fill={INK} opacity=".3" />
          <rect x={x + 4} y="54" width="20" height="14" fill={shirts[index]} />
          <rect x={x} y="68" width="36" height="8" fill={INK} />
          <rect x={x + 2} y="70" width="32" height="4" fill={WOOD} />
          <rect x={x} y="76" width="4" height="10" fill={INK} />
          <rect x={x + 32} y="76" width="4" height="10" fill={INK} />
        </g>
      ))}

      <rect x="154" y="49" width="26" height="2" fill={INK} opacity=".45" />
      <rect x="176" y="45" width="6" height="10" fill={INK} opacity=".45" />

      <rect x="186" y="20" width="112" height="66" fill={INK} />
      <rect x="188" y="22" width="108" height="62" fill={PAPER} />
      <rect x="188" y="22" width="108" height="7" fill={PINK} />

      <g className="ps-post">
        <rect x="196" y="36" width="92" height="42" fill={INK} />
        <rect x="198" y="38" width="88" height="38" fill={PAPER} />
        <rect x="198" y="38" width="88" height="5" fill={ROSE} />
        <rect x="204" y="48" width="20" height="20" fill={PEACH} />
        <rect x="204" y="48" width="20" height="5" fill={INK} opacity=".3" />
        <rect x="230" y="50" width="48" height="3" fill={INK} opacity=".55" />
        <rect x="230" y="57" width="36" height="3" fill={INK} opacity=".3" />
        <rect x="230" y="64" width="26" height="3" fill={INK} opacity=".3" />
      </g>
    </Scene>
  )
}

/** A business card and a creator card, joined by a line that carries ads. */
export function NetworkScene() {
  return (
    <Scene id="network">
      <rect x="0" y="86" width="320" height="2" fill={LINE} />

      <rect x="10" y="24" width="96" height="58" fill={INK} />
      <rect x="12" y="26" width="92" height="54" fill={PAPER} />
      <rect x="12" y="26" width="92" height="7" fill={NAVY} />
      <rect x="20" y="40" width="20" height="20" fill={NAVY} opacity=".18" />
      <rect x="46" y="42" width="44" height="3" fill={INK} opacity=".55" />
      <rect x="46" y="50" width="32" height="3" fill={INK} opacity=".3" />
      <rect x="20" y="66" width="66" height="3" fill={INK} opacity=".22" />

      <rect x="214" y="24" width="96" height="58" fill={INK} />
      <rect x="216" y="26" width="92" height="54" fill={PAPER} />
      <rect x="216" y="26" width="92" height="7" fill={PINK} />
      <rect x="224" y="40" width="20" height="20" fill={PEACH} />
      <rect x="224" y="40" width="20" height="5" fill={INK} opacity=".25" />
      <rect x="250" y="42" width="44" height="3" fill={INK} opacity=".55" />
      <rect x="250" y="50" width="32" height="3" fill={INK} opacity=".3" />
      <rect x="224" y="66" width="66" height="3" fill={INK} opacity=".22" />

      <rect x="114" y="52" width="86" height="2" fill={NAVY} />
      <rect x="196" y="48" width="6" height="10" fill={NAVY} />
      <rect x="120" y="57" width="4" height="4" fill={NAVY} opacity=".35" />
      <rect x="154" y="57" width="4" height="4" fill={NAVY} opacity=".35" />
      <rect x="186" y="57" width="4" height="4" fill={NAVY} opacity=".35" />

      {[BUTTER, MINT, PINK].map((fill, index) => (
        <g className={`ps-ad ps-ad--${index + 1}`} key={fill}>
          <rect x={124 + index * 26} y="38" width="22" height="18" fill={INK} />
          <rect x={125 + index * 26} y="39" width="20" height="16" fill={fill} />
          <rect x={128 + index * 26} y="42" width="7" height="9" fill={INK} opacity=".45" />
          <rect x={137 + index * 26} y="43" width="6" height="2" fill={INK} opacity=".35" />
          <rect x={137 + index * 26} y="47" width="4" height="2" fill={INK} opacity=".25" />
        </g>
      ))}
    </Scene>
  )
}
