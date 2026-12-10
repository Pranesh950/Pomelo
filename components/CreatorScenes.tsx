const CREAM = '#fdf3e8'

const line = {
  fill: 'none',
  stroke: CREAM,
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

/** Find: a creator card slides in and the match is checked. */
export function FindScene() {
  return (
    <svg viewBox="0 0 120 80" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <g className="cf-find-card">
        <rect x="14" y="12" width="46" height="56" {...line} />
        <rect x="20" y="20" width="12" height="12" {...line} />
        <path d="M20 42h32M20 49h24M20 56h18" {...line} opacity=".55" />
      </g>
      <rect x="72" y="24" width="18" height="18" {...line} strokeWidth="3" />
      <path d="M88 42l8 10" {...line} strokeWidth="3" />
      <g className="cf-find-check">
        <path d="M78 33l4 4 7-8" {...line} strokeWidth="3" />
      </g>
    </svg>
  )
}

/** Agree: the fee tag settles and the deal is checked. */
export function AgreeScene() {
  return (
    <svg viewBox="0 0 120 80" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <g className="cf-agree-tag">
        <path d="M14 24h46l8 16-8 16H14z" {...line} />
        <rect x="17" y="27" width="4" height="4" fill={CREAM} />
        <path d="M26 36h28M26 44h20" {...line} opacity=".55" />
      </g>
      <g className="cf-agree-coins">
        <rect x="80" y="46" width="24" height="6" {...line} />
        <rect x="80" y="39" width="24" height="6" {...line} />
        <rect x="80" y="32" width="24" height="6" {...line} />
      </g>
      <g className="cf-agree-check">
        <path d="M74 30l4 4 7-8" {...line} strokeWidth="3" />
      </g>
    </svg>
  )
}

/** Run: the post goes out and the results climb. */
export function RunScene() {
  return (
    <svg viewBox="0 0 120 80" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <g className="cf-run-post">
        <rect x="12" y="12" width="40" height="56" {...line} />
        <rect x="18" y="18" width="28" height="16" {...line} />
        <path d="M18 42h24M18 49h18M18 56h12" {...line} opacity=".55" />
      </g>
      <g className="cf-run-bars">
        <rect className="cf-run-bar cf-run-bar--1" x="64" y="48" width="12" height="20" {...line} />
        <rect className="cf-run-bar cf-run-bar--2" x="80" y="38" width="12" height="30" {...line} />
        <rect className="cf-run-bar cf-run-bar--3" x="96" y="28" width="12" height="40" {...line} />
      </g>
      <path d="M60 70h52" {...line} />
    </svg>
  )
}
