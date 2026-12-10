const INK = '#4d3a54'
const PAPER = '#fff9f1'
const MUTED = '#917d99'
const PINK = '#f9b9c8'
const MINT = '#a7e3c9'
const MINT_D = '#63b795'
const BUTTER = '#ffe4a8'
const BUTTER_D = '#d9b06a'
const PEACH = '#ffc7a8'

/** Find: a creator card slides in and the match is checked. */
export function FindScene() {
  return (
    <svg viewBox="0 0 120 80" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <rect x="6" y="10" width="66" height="60" fill={INK} />
      <rect x="10" y="14" width="58" height="52" fill={PAPER} />
      <g className="cf-find-card">
        <rect x="16" y="20" width="16" height="16" fill={PEACH} />
        <rect x="16" y="20" width="16" height="6" fill={INK} />
        <rect x="36" y="22" width="24" height="3" fill={INK} opacity=".5" />
        <rect x="36" y="29" width="18" height="3" fill={INK} opacity=".3" />
        <rect x="16" y="42" width="44" height="3" fill={INK} opacity=".2" />
        <rect x="16" y="49" width="36" height="3" fill={INK} opacity=".2" />
        <rect x="16" y="56" width="28" height="3" fill={INK} opacity=".2" />
      </g>
      <rect x="78" y="22" width="22" height="22" fill="none" stroke={INK} strokeWidth="4" />
      <rect x="98" y="42" width="6" height="14" fill={INK} />
      <g className="cf-find-check">
        <rect x="84" y="30" width="4" height="4" fill={MINT_D} />
        <rect x="88" y="34" width="4" height="4" fill={MINT_D} />
        <rect x="92" y="26" width="4" height="4" fill={MINT_D} />
        <rect x="96" y="22" width="4" height="4" fill={MINT_D} />
      </g>
    </svg>
  )
}

/** Agree: the fee tag settles and the deal is checked. */
export function AgreeScene() {
  return (
    <svg viewBox="0 0 120 80" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <g className="cf-agree-tag">
        <rect x="10" y="22" width="62" height="36" fill={BUTTER} />
        <rect x="10" y="22" width="8" height="8" fill={PAPER} />
        <rect x="28" y="32" width="34" height="4" fill={INK} opacity=".55" />
        <rect x="28" y="41" width="22" height="3" fill={INK} opacity=".35" />
        <rect x="28" y="48" width="16" height="3" fill={INK} opacity=".25" />
      </g>
      <rect x="82" y="46" width="22" height="6" fill={BUTTER_D} />
      <rect x="82" y="40" width="22" height="6" fill={BUTTER} />
      <rect x="82" y="34" width="22" height="6" fill={BUTTER_D} />
      <g className="cf-agree-check">
        <rect x="60" y="24" width="4" height="4" fill={MINT_D} />
        <rect x="64" y="28" width="4" height="4" fill={MINT_D} />
        <rect x="68" y="20" width="4" height="4" fill={MINT_D} />
        <rect x="72" y="16" width="4" height="4" fill={MINT_D} />
      </g>
    </svg>
  )
}

/** Run: the post goes out and the results climb. */
export function RunScene() {
  return (
    <svg viewBox="0 0 120 80" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <g className="cf-run-post">
        <rect x="8" y="10" width="46" height="60" fill={INK} />
        <rect x="12" y="14" width="38" height="52" fill={PAPER} />
        <rect x="16" y="18" width="30" height="18" fill={PINK} />
        <rect x="16" y="42" width="26" height="3" fill={INK} opacity=".4" />
        <rect x="16" y="49" width="20" height="3" fill={INK} opacity=".3" />
        <rect x="16" y="56" width="14" height="3" fill={INK} opacity=".2" />
      </g>
      <g className="cf-run-bars">
        <rect className="cf-run-bar cf-run-bar--1" x="66" y="48" width="12" height="20" fill={PINK} />
        <rect className="cf-run-bar cf-run-bar--2" x="82" y="38" width="12" height="30" fill={MINT} />
        <rect className="cf-run-bar cf-run-bar--3" x="98" y="28" width="12" height="40" fill={BUTTER} />
      </g>
      <rect x="62" y="70" width="52" height="2" fill={INK} />
      <rect x="62" y="74" width="52" height="2" fill={MUTED} opacity=".3" />
    </svg>
  )
}
