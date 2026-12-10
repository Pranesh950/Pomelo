'use client'

import type { ReactNode } from 'react'

/**
 * One 320×96 pixel scene per agent. Each scene is a different shape:
 * a board, a week grid, a search list, a bid gauge, a mail window, a feed,
 * a palette, a chart board, a timeline, two drafts. The finished frame is the
 * base state, so reduced motion still shows the point of the work.
 */

const INK = '#4d3a54'
const SOFT = '#6d5776'
const MUTED = '#917d99'
const PAPER = '#fff9f1'
const CREAM = '#fdf3e8'
const LINE = '#ecd6e0'
const PINK = '#f9b9c8'
const ROSE = '#d57f97'
const MINT = '#a7e3c9'
const MINT_D = '#63b795'
const BUTTER = '#ffe4a8'
const BUTTER_D = '#d9b06a'
const SKY = '#a9d6f5'
const LAV = '#cbb6ef'
const PEACH = '#ffc7a8'

const Scene = ({ children, id }: { children: ReactNode; id: string }) => (
  <svg
    className={`desk-scene desk-scene--${id}`}
    viewBox="0 0 320 96"
    shapeRendering="crispEdges"
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
)

export function DeskScene({ id }: { id: string }) {
  switch (id) {
    case 'cmo':
      return (
        <Scene id={id}>
          <rect x="12" y="10" width="172" height="78" fill={INK} />
          <rect x="16" y="14" width="164" height="70" fill={PAPER} />
          <rect x="16" y="14" width="164" height="6" fill={LINE} />
          <rect x="26" y="56" width="44" height="20" fill={PINK} />
          <rect x="30" y="60" width="30" height="3" fill={INK} opacity=".4" />
          <rect x="34" y="66" width="18" height="3" fill={INK} opacity=".25" />
          <rect x="80" y="56" width="44" height="20" fill={MINT} />
          <rect x="84" y="60" width="30" height="3" fill={INK} opacity=".4" />
          <rect x="88" y="66" width="18" height="3" fill={INK} opacity=".25" />
          <rect x="134" y="56" width="36" height="20" fill={LAV} />
          <rect x="138" y="60" width="24" height="3" fill={INK} opacity=".4" />
          <g className="sc-cmo-plan">
            <rect x="26" y="28" width="144" height="20" fill={BUTTER} />
            <rect x="32" y="33" width="86" height="4" fill={INK} opacity=".55" />
            <rect x="32" y="41" width="52" height="3" fill={INK} opacity=".3" />
            <rect x="150" y="32" width="14" height="12" fill={ROSE} />
          </g>
          <g className="sc-cmo-nod">
            <rect x="208" y="20" width="18" height="8" fill={INK} />
            <rect x="210" y="28" width="14" height="12" fill={PEACH} />
            <rect x="212" y="32" width="2" height="2" fill={INK} />
            <rect x="220" y="32" width="2" height="2" fill={INK} />
            <rect x="206" y="40" width="22" height="26" fill={ROSE} />
            <rect x="204" y="44" width="4" height="16" fill={PEACH} />
            <rect x="226" y="44" width="4" height="16" fill={PEACH} />
            <rect x="208" y="66" width="7" height="14" fill={INK} />
            <rect x="219" y="66" width="7" height="14" fill={INK} />
          </g>
          <rect x="12" y="88" width="290" height="2" fill={LINE} />
        </Scene>
      )

    case 'content':
      return (
        <Scene id={id}>
          <rect x="14" y="14" width="292" height="68" fill={INK} />
          <rect x="18" y="18" width="284" height="60" fill={PAPER} />
          <rect x="18" y="18" width="52" height="8" fill={ROSE} />
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <rect key={i} x={20 + i * 40} y="34" width="36" height="40" fill="#f7e9dd" />
          ))}
          <g className="sc-content-card sc-content-card--1">
            <rect x="24" y="40" width="28" height="14" fill={PINK} />
            <rect x="28" y="44" width="18" height="2" fill={INK} opacity=".4" />
            <rect x="28" y="48" width="12" height="2" fill={INK} opacity=".25" />
          </g>
          <g className="sc-content-card sc-content-card--2">
            <rect x="104" y="40" width="28" height="14" fill={MINT} />
            <rect x="108" y="44" width="18" height="2" fill={INK} opacity=".4" />
            <rect x="108" y="48" width="12" height="2" fill={INK} opacity=".25" />
          </g>
          <g className="sc-content-card sc-content-card--3">
            <rect x="184" y="40" width="28" height="14" fill={BUTTER} />
            <rect x="188" y="44" width="18" height="2" fill={INK} opacity=".4" />
            <rect x="188" y="48" width="12" height="2" fill={INK} opacity=".25" />
          </g>
        </Scene>
      )

    case 'seo':
      return (
        <Scene id={id}>
          <rect x="14" y="10" width="292" height="80" fill={INK} />
          <rect x="18" y="14" width="284" height="72" fill={PAPER} />
          <rect x="18" y="14" width="284" height="8" fill={LINE} />
          <rect x="26" y="30" width="196" height="16" fill={CREAM} />
          <rect x="30" y="35" width="98" height="4" fill={MUTED} />
          <rect className="sc-seo-caret" x="134" y="33" width="2" height="10" fill={ROSE} />
          <rect x="198" y="33" width="8" height="8" fill="none" stroke={INK} strokeWidth="2" />
          <rect x="206" y="41" width="4" height="3" fill={INK} />
          <g className="sc-seo-row sc-seo-row--1">
            <rect x="26" y="52" width="4" height="8" fill={MINT_D} />
            <rect x="34" y="52" width="150" height="8" fill={MINT} />
            <rect x="40" y="55" width="70" height="2" fill={INK} opacity=".4" />
          </g>
          <g className="sc-seo-row sc-seo-row--2">
            <rect x="26" y="64" width="4" height="8" fill={LINE} />
            <rect x="34" y="64" width="120" height="8" fill={CREAM} />
            <rect x="40" y="67" width="56" height="2" fill={INK} opacity=".25" />
          </g>
          <g className="sc-seo-row sc-seo-row--3">
            <rect x="26" y="76" width="4" height="8" fill={LINE} />
            <rect x="34" y="76" width="140" height="8" fill={CREAM} />
            <rect x="40" y="79" width="64" height="2" fill={INK} opacity=".25" />
          </g>
        </Scene>
      )

    case 'paid':
      return (
        <Scene id={id}>
          <rect x="26" y="22" width="26" height="64" fill={INK} />
          <rect x="30" y="26" width="18" height="56" fill={CREAM} />
          <g className="sc-paid-fill">
            <rect x="33" y="32" width="12" height="46" fill={ROSE} />
          </g>
          <rect x="16" y="30" width="6" height="2" fill={ROSE} />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <rect key={i} x={58 + i * 10} y="30" width="6" height="2" fill={ROSE} />
          ))}
          <g className="sc-paid-bar sc-paid-bar--1">
            <rect x="196" y="54" width="18" height="28" fill={PINK} />
          </g>
          <g className="sc-paid-bar sc-paid-bar--2">
            <rect x="224" y="44" width="18" height="38" fill={MINT} />
          </g>
          <g className="sc-paid-bar sc-paid-bar--3">
            <rect x="252" y="34" width="18" height="48" fill={BUTTER} />
          </g>
          <rect x="190" y="82" width="88" height="3" fill={INK} />
          <rect className="sc-paid-dot" x="256" y="24" width="6" height="6" fill={ROSE} />
        </Scene>
      )

    case 'email':
      return (
        <Scene id={id}>
          <rect x="14" y="18" width="140" height="62" fill={INK} />
          <rect x="18" y="22" width="132" height="54" fill={PAPER} />
          <rect x="18" y="22" width="132" height="8" fill={LINE} />
          <rect x="24" y="36" width="98" height="3" fill={INK} opacity=".4" />
          <rect x="24" y="44" width="80" height="3" fill={INK} opacity=".25" />
          <rect x="24" y="52" width="62" height="3" fill={INK} opacity=".25" />
          <rect x="98" y="60" width="44" height="12" fill={ROSE} />
          <rect x="106" y="64" width="28" height="4" fill={PAPER} />
          <g className="sc-mail-env">
            <rect x="184" y="30" width="34" height="22" fill={BUTTER} />
            <rect x="184" y="30" width="34" height="2" fill={BUTTER_D} />
            <rect x="184" y="30" width="2" height="22" fill={BUTTER_D} />
            <rect x="216" y="30" width="2" height="22" fill={BUTTER_D} />
            <rect x="184" y="50" width="34" height="2" fill={BUTTER_D} />
            <rect x="186" y="32" width="10" height="2" fill={INK} opacity=".3" />
            <rect x="196" y="34" width="10" height="2" fill={INK} opacity=".3" />
            <rect x="206" y="32" width="10" height="2" fill={INK} opacity=".3" />
          </g>
          <g className="sc-mail-ring">
            <rect className="sc-mail-seg sc-mail-seg--1" x="258" y="34" width="36" height="4" fill={ROSE} />
            <rect className="sc-mail-seg sc-mail-seg--2" x="290" y="38" width="4" height="28" fill={ROSE} />
            <rect className="sc-mail-seg sc-mail-seg--3" x="258" y="66" width="36" height="4" fill={ROSE} />
            <rect className="sc-mail-seg sc-mail-seg--4" x="258" y="38" width="4" height="28" fill={ROSE} />
          </g>
        </Scene>
      )

    case 'social':
      return (
        <Scene id={id}>
          <rect x="14" y="10" width="196" height="80" fill={INK} />
          <rect x="18" y="14" width="188" height="72" fill={PAPER} />
          <rect x="18" y="14" width="188" height="8" fill={LINE} />
          <g className="sc-social-post">
            <rect x="26" y="28" width="172" height="26" fill={PINK} />
            <rect x="32" y="32" width="10" height="10" fill={INK} />
            <rect x="46" y="33" width="88" height="3" fill={INK} opacity=".55" />
            <rect x="46" y="40" width="118" height="3" fill={INK} opacity=".3" />
            <rect x="32" y="47" width="156" height="3" fill={INK} opacity=".18" />
          </g>
          <g className="sc-social-b1">
            <rect x="38" y="62" width="86" height="14" fill={MINT} />
            <rect x="44" y="67" width="50" height="3" fill={INK} opacity=".4" />
          </g>
          <g className="sc-social-b2">
            <rect x="58" y="79" width="66" height="10" fill={BUTTER} />
          </g>
          <rect x="222" y="20" width="2" height="60" fill={LINE} opacity=".6" />
        </Scene>
      )

    case 'brand':
      return (
        <Scene id={id}>
          <g className="sc-brand-type">
            <rect x="24" y="26" width="110" height="7" fill={INK} />
            <rect x="24" y="37" width="72" height="4" fill={MUTED} />
            <rect x="24" y="45" width="52" height="4" fill={MUTED} opacity=".6" />
          </g>
          <g className="sc-brand-mark">
            <rect className="sc-brand-block sc-brand-block--1" x="188" y="22" width="16" height="16" fill={ROSE} />
            <rect className="sc-brand-block sc-brand-block--2" x="208" y="22" width="16" height="16" fill={INK} />
            <rect className="sc-brand-block sc-brand-block--3" x="188" y="42" width="16" height="16" fill={INK} />
            <rect className="sc-brand-block sc-brand-block--4" x="208" y="42" width="16" height="16" fill={ROSE} />
          </g>
          <g className="sc-brand-chips">
            {[PINK, BUTTER, MINT, SKY, LAV].map((fill, i) => (
              <rect
                key={fill}
                className={`sc-brand-chip sc-brand-chip--${i + 1}`}
                x={24 + i * 30}
                y="64"
                width="22"
                height="22"
                fill={fill}
              />
            ))}
          </g>
        </Scene>
      )

    case 'analytics':
      return (
        <Scene id={id}>
          <rect x="14" y="8" width="292" height="82" fill={INK} />
          <rect x="18" y="12" width="284" height="74" fill={PAPER} />
          <g className="sc-an-bars">
            <rect className="sc-an-bar" x="34" y="52" width="18" height="28" fill={PINK} />
            <rect className="sc-an-bar" x="58" y="40" width="18" height="40" fill={MINT} />
            <rect className="sc-an-bar" x="82" y="58" width="18" height="22" fill={SKY} />
            <rect className="sc-an-bar" x="106" y="30" width="18" height="50" fill={BUTTER} />
          </g>
          <rect x="28" y="82" width="102" height="2" fill={INK} />
          <g className="sc-an-line">
            <rect x="150" y="66" width="20" height="4" fill={ROSE} />
            <rect x="166" y="60" width="20" height="4" fill={ROSE} />
            <rect x="182" y="54" width="20" height="4" fill={ROSE} />
            <rect x="198" y="48" width="20" height="4" fill={ROSE} />
            <rect x="214" y="42" width="20" height="4" fill={ROSE} />
            <rect x="230" y="36" width="20" height="4" fill={ROSE} />
            <rect x="246" y="30" width="20" height="4" fill={ROSE} />
            <rect x="262" y="24" width="24" height="4" fill={ROSE} />
          </g>
          <g className="sc-an-circle">
            <rect x="102" y="24" width="26" height="3" fill={ROSE} />
            <rect x="102" y="51" width="26" height="3" fill={ROSE} />
            <rect x="102" y="27" width="3" height="24" fill={ROSE} />
            <rect x="125" y="27" width="3" height="24" fill={ROSE} />
          </g>
        </Scene>
      )

    case 'video':
      return (
        <Scene id={id}>
          <rect x="14" y="8" width="132" height="62" fill={INK} />
          <rect x="18" y="12" width="124" height="54" fill={SKY} />
          <rect x="18" y="44" width="124" height="22" fill={MINT} />
          <g className="sc-vid-a">
            <rect x="30" y="22" width="10" height="10" fill={BUTTER} />
            <rect x="94" y="34" width="8" height="10" fill={INK} opacity=".3" />
          </g>
          <g className="sc-vid-b">
            <rect x="108" y="20" width="10" height="10" fill={BUTTER} />
            <rect x="70" y="30" width="8" height="14" fill={INK} opacity=".35" />
          </g>
          <rect x="14" y="76" width="292" height="14" fill={INK} />
          <rect x="18" y="80" width="284" height="6" fill={LINE} />
          <rect x="18" y="80" width="74" height="6" fill={PINK} />
          <rect x="96" y="80" width="54" height="6" fill={MINT} />
          <rect x="154" y="80" width="36" height="6" fill={BUTTER} />
          <g className="sc-vid-split">
            <rect x="200" y="80" width="56" height="6" fill={BUTTER} />
          </g>
          <g className="sc-vid-head">
            <rect x="194" y="72" width="3" height="22" fill={ROSE} />
          </g>
        </Scene>
      )

    case 'copy':
      return (
        <Scene id={id}>
          <rect x="14" y="12" width="140" height="72" fill={PAPER} />
          <rect x="166" y="12" width="140" height="72" fill={PAPER} />
          <rect x="14" y="12" width="140" height="72" fill="none" stroke={LINE} strokeWidth="2" />
          <rect x="166" y="12" width="140" height="72" fill="none" stroke={LINE} strokeWidth="2" />
          <g className="sc-copy-a">
            <rect className="sc-copy-line sc-copy-line--1" x="26" y="28" width="100" height="6" fill={INK} />
            <rect className="sc-copy-line sc-copy-line--2" x="26" y="40" width="84" height="4" fill={MUTED} />
            <rect className="sc-copy-line sc-copy-line--3" x="26" y="50" width="64" height="4" fill={MUTED} />
          </g>
          <g className="sc-copy-tick">
            <rect x="118" y="22" width="4" height="4" fill={MINT_D} />
            <rect x="122" y="26" width="4" height="4" fill={MINT_D} />
            <rect x="126" y="18" width="4" height="4" fill={MINT_D} />
            <rect x="130" y="14" width="4" height="4" fill={MINT_D} />
          </g>
          <g className="sc-copy-b" opacity=".4">
            <rect x="178" y="28" width="100" height="6" fill={INK} />
            <rect x="178" y="40" width="84" height="4" fill={MUTED} />
            <rect x="178" y="50" width="64" height="4" fill={MUTED} />
          </g>
        </Scene>
      )

    default:
      return (
        <Scene id={id}>
          <rect x="14" y="14" width="292" height="68" fill={LINE} />
        </Scene>
      )
  }
}
