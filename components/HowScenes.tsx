import type { ReactNode } from 'react'

/**
 * Three 320×96 pixel scenes for section 01: a brief drops on the board,
 * a creator claims it, and the finished ad crosses the channels.
 * The finished frame is the base state, so reduced motion still shows the point.
 */

const INK = '#4d3a54'
const PAPER = '#fff9f1'
const CREAM = '#fdf3e8'
const LINE = '#ecd6e0'
const PINK = '#f9b9c8'
const ROSE = '#d57f97'
const MINT = '#a7e3c9'
const BUTTER = '#ffe4a8'
const BUTTER_D = '#d9b06a'
const SKY = '#a9d6f5'
const LAV = '#cbb6ef'
const PEACH = '#ffc7a8'

const Scene = ({ children, id }: { children: ReactNode; id: string }) => (
  <svg
    className={`how-scene how-scene--${id}`}
    viewBox="0 0 320 96"
    shapeRendering="crispEdges"
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
)

export function BriefScene() {
  return (
    <Scene id="brief">
      <rect x="44" y="6" width="232" height="84" fill={INK} />
      <rect x="48" y="10" width="224" height="76" fill={PAPER} />
      <rect x="48" y="10" width="224" height="6" fill={LINE} />
      <rect x="156" y="2" width="8" height="10" fill={ROSE} />

      <g className="hs-brief">
        <rect x="88" y="22" width="144" height="52" fill={INK} />
        <rect x="90" y="24" width="140" height="48" fill={CREAM} />
        <rect x="90" y="24" width="140" height="6" fill={PINK} />
        <rect x="100" y="36" width="86" height="4" fill={INK} opacity=".55" />
        <rect x="100" y="45" width="112" height="3" fill={INK} opacity=".3" />
        <rect x="100" y="52" width="94" height="3" fill={INK} opacity=".3" />
        <rect x="100" y="59" width="62" height="3" fill={INK} opacity=".25" />
        <rect x="196" y="34" width="24" height="10" fill={ROSE} />
      </g>

      <g className="hs-budget">
        <rect x="196" y="62" width="48" height="22" fill={BUTTER_D} />
        <rect x="198" y="64" width="44" height="18" fill={BUTTER} />
        <rect x="203" y="68" width="4" height="4" fill={INK} />
        <rect x="211" y="69" width="24" height="3" fill={INK} opacity=".55" />
        <rect x="211" y="75" width="16" height="3" fill={INK} opacity=".3" />
      </g>
    </Scene>
  )
}

export function ClaimScene() {
  return (
    <Scene id="claim">
      {[PINK, MINT, BUTTER].map((fill, i) => (
        <g key={fill} className={`hs-card hs-card--${i + 1}`}>
          <rect x={24 + i * 98} y="30" width="76" height="50" fill={INK} />
          <rect x={26 + i * 98} y="32" width="72" height="46" fill={PAPER} />
          <rect x={26 + i * 98} y="32" width="72" height="7" fill={fill} />
          <rect x={34 + i * 98} y="45" width="12" height="12" fill={PEACH} />
          <rect x={34 + i * 98} y="45" width="12" height="4" fill={INK} />
          <rect x={50 + i * 98} y="47" width="38" height="3" fill={INK} opacity=".5" />
          <rect x={50 + i * 98} y="53" width="28" height="3" fill={INK} opacity=".3" />
          <rect x={34 + i * 98} y="64" width="54" height="3" fill={INK} opacity=".25" />
        </g>
      ))}

      <g className="hs-pick">
        <rect x="118" y="26" width="84" height="58" fill="none" stroke={INK} strokeWidth="2" />
      </g>

      <g className="hs-hand">
        <rect x="156" y="14" width="8" height="20" fill={PEACH} />
        <rect x="152" y="10" width="16" height="8" fill={PEACH} />
        <rect x="152" y="10" width="4" height="4" fill={INK} />
        <rect x="158" y="10" width="4" height="4" fill={INK} />
      </g>

      <g className="hs-take">
        <rect x="132" y="34" width="56" height="24" fill={INK} />
        <rect x="134" y="36" width="52" height="20" fill={CREAM} />
        <rect x="134" y="36" width="52" height="4" fill={ROSE} />
        <rect x="140" y="44" width="30" height="3" fill={INK} opacity=".5" />
        <rect x="140" y="50" width="20" height="3" fill={INK} opacity=".3" />
      </g>
    </Scene>
  )
}

export function ChannelScene() {
  return (
    <Scene id="channel">
      {[PINK, MINT, BUTTER, SKY, LAV].map((fill, i) => (
        <g key={fill}>
          <rect x={16 + i * 60} y="56" width="48" height="26" fill={INK} />
          <rect x={18 + i * 60} y="58" width="44" height="22" fill={fill} />
          <rect x={24 + i * 60} y="66" width="24" height="3" fill={INK} opacity=".45" />
          <rect x={24 + i * 60} y="72" width="16" height="3" fill={INK} opacity=".3" />
        </g>
      ))}

      <rect x="16" y="40" width="288" height="2" fill={LINE} />

      <g className="hs-ad">
        <rect x="16" y="12" width="58" height="32" fill={INK} />
        <rect x="18" y="14" width="54" height="28" fill={CREAM} />
        <rect x="22" y="18" width="16" height="20" fill={ROSE} />
        <rect x="42" y="19" width="26" height="3" fill={INK} opacity=".55" />
        <rect x="42" y="25" width="20" height="3" fill={INK} opacity=".3" />
        <rect x="42" y="31" width="14" height="3" fill={INK} opacity=".25" />
      </g>
    </Scene>
  )
}
