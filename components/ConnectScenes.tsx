import type { ReactNode } from 'react'

/**
 * Two 320×96 pixel scenes for section 04. Bounty runs one brief to one paid
 * post. Sponsor fills four calendar slots and turns the loop arrow.
 * The finished frame is the base state, so reduced motion still shows the point.
 */

const INK = '#4d3a54'
const PAPER = '#fff9f1'
const CREAM = '#fdf3e8'
const LINE = '#ecd6e0'
const PINK = '#f9b9c8'
const ROSE = '#d57f97'
const MINT = '#a7e3c9'
const MINT_D = '#63b795'
const BUTTER = '#ffe4a8'
const BUTTER_D = '#d9b06a'
const LAV = '#cbb6ef'
const PEACH = '#ffc7a8'

const Scene = ({ children, id }: { children: ReactNode; id: string }) => (
  <svg
    className={`connect-scene connect-scene--${id}`}
    viewBox="0 0 320 96"
    shapeRendering="crispEdges"
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
)

export function BountyScene() {
  return (
    <Scene id="bounty">
      <g className="cs-brief">
        <rect x="8" y="28" width="64" height="48" fill={INK} />
        <rect x="10" y="30" width="60" height="44" fill={CREAM} />
        <rect x="10" y="30" width="60" height="6" fill={PINK} />
        <rect x="16" y="42" width="40" height="3" fill={INK} opacity=".55" />
        <rect x="16" y="48" width="48" height="3" fill={INK} opacity=".3" />
        <rect x="16" y="54" width="32" height="3" fill={INK} opacity=".3" />
        <rect x="54" y="60" width="26" height="14" fill={BUTTER_D} />
        <rect x="56" y="62" width="22" height="10" fill={BUTTER} />
        <rect x="59" y="65" width="3" height="3" fill={INK} />
        <rect x="65" y="66" width="10" height="2" fill={INK} opacity=".5" />
      </g>

      {[PINK, MINT, LAV].map((fill, i) => (
        <g key={fill} className={`cs-creator cs-creator--${i + 1}`}>
          <rect x={88 + i * 60} y="28" width="52" height="48" fill={INK} />
          <rect x={90 + i * 60} y="30" width="48" height="44" fill={PAPER} />
          <rect x={90 + i * 60} y="30" width="48" height="6" fill={fill} />
          <rect x={96 + i * 60} y="42" width="10" height="10" fill={PEACH} />
          <rect x={96 + i * 60} y="42" width="10" height="3" fill={INK} />
          <rect x={110 + i * 60} y="44" width="22" height="3" fill={INK} opacity=".5" />
          <rect x={110 + i * 60} y="50" width="16" height="3" fill={INK} opacity=".3" />
          <rect x={96 + i * 60} y="60" width="36" height="3" fill={INK} opacity=".25" />
        </g>
      ))}

      <g className="cs-pick">
        <rect x="146" y="24" width="60" height="56" fill="none" stroke={INK} strokeWidth="2" />
      </g>

      <g className="cs-fee">
        <rect x="154" y="8" width="44" height="20" fill={BUTTER_D} />
        <rect x="156" y="10" width="40" height="16" fill={BUTTER} />
        <rect x="160" y="13" width="4" height="4" fill={INK} />
        <rect x="168" y="14" width="22" height="3" fill={INK} opacity=".55" />
        <rect x="168" y="20" width="14" height="3" fill={INK} opacity=".3" />
      </g>

      <g className="cs-post">
        <rect x="264" y="8" width="48" height="34" fill={INK} />
        <rect x="266" y="10" width="44" height="30" fill={CREAM} />
        <rect x="270" y="14" width="16" height="18" fill={ROSE} />
        <rect x="290" y="15" width="16" height="3" fill={INK} opacity=".55" />
        <rect x="290" y="21" width="12" height="3" fill={INK} opacity=".3" />
        <rect x="270" y="35" width="36" height="2" fill={INK} opacity=".25" />
      </g>

      <g className="cs-tick">
        <rect x="276" y="62" width="4" height="4" fill={MINT_D} />
        <rect x="280" y="66" width="4" height="4" fill={MINT_D} />
        <rect x="284" y="62" width="4" height="4" fill={MINT_D} />
        <rect x="288" y="58" width="4" height="4" fill={MINT_D} />
        <rect x="292" y="54" width="4" height="4" fill={MINT_D} />
      </g>
    </Scene>
  )
}

export function SponsorScene() {
  return (
    <Scene id="sponsor">
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x={12 + i * 66} y="32" width="58" height="44" fill={INK} />
          <rect x={14 + i * 66} y="34" width="54" height="40" fill={PAPER} />
          <rect x={14 + i * 66} y="34" width="54" height="7" fill={LINE} />
          <rect x={20 + i * 66} y="47" width="18" height="3" fill={INK} opacity=".4" />
          <rect x={20 + i * 66} y="54" width="28" height="3" fill={INK} opacity=".25" />
          <rect x={20 + i * 66} y="61" width="22" height="3" fill={INK} opacity=".25" />
        </g>
      ))}

      {[0, 1, 2, 3].map((i) => (
        <g key={i} className={`cs-tag cs-tag--${i + 1}`}>
          <rect x={20 + i * 66} y="44" width="42" height="18" fill={BUTTER_D} />
          <rect x={22 + i * 66} y="46" width="38" height="14" fill={BUTTER} />
          <rect x={26 + i * 66} y="49" width="6" height="6" fill={INK} />
          <rect x={35 + i * 66} y="50" width="18" height="3" fill={INK} opacity=".55" />
          <rect x={35 + i * 66} y="56" width="12" height="2" fill={INK} opacity=".3" />
        </g>
      ))}

      <g className="cs-loop">
        <rect x="286" y="38" width="18" height="4" fill={INK} />
        <rect x="300" y="38" width="4" height="22" fill={INK} />
        <rect x="286" y="56" width="18" height="4" fill={INK} />
        <rect x="286" y="42" width="4" height="14" fill={INK} />
        <polygon points="282,42 290,42 286,34" fill={INK} />
      </g>
    </Scene>
  )
}
