const WALL = '#F1F5F9'
const TRIM = '#E2E8F0'
const FLOOR = '#FDFBF7'
const PLANK = '#EDE8DF'
const DESK = '#FFFFFF'
const OUTLINE = '#CBD5E1'
const GLASS = '#E0F2FE'
const INDIGO = '#6366F1'
const GREEN = '#10B981'
const MINT = '#4ADE80'
const MINT_DEEP = '#22C55E'
const POT = '#F4F4F5'

/** Desk anchor points as a percentage of the room art, for the agent chips. */
export const SPOTS = [
  { key: 'cmo', left: 18.75, top: 60 },
  ...[64, 88, 112, 136].flatMap((x, index) => [
    { key: `bench-${index}`, left: ((x + 11) / 160) * 100, top: (68 / 120) * 100 },
    { key: `bench-${index + 4}`, left: ((x + 11) / 160) * 100, top: (98 / 120) * 100 },
  ]),
]

const BENCHES = [64, 88, 112, 136]

export function OfficeRoom({ muted = false }: { muted?: boolean }) {
  const wall = muted ? '#F8FAFC' : WALL
  const floor = muted ? '#FFFFFF' : FLOOR

  return (
    <svg
      className="office-room"
      viewBox="0 0 160 120"
      role="img"
      aria-label="A sunlit studio: a CMO corner desk with dual monitors and an espresso machine, a row of white benches, a window and a dashboard on the wall."
      shapeRendering="crispEdges"
    >
      <rect x="0" y="0" width="160" height="120" rx="4" fill="#FFFFFF" />

      {/* wall and floor */}
      <rect x="0" y="0" width="160" height="60" fill={wall} />
      <rect x="0" y="0" width="160" height="1" fill="#FFFFFF" />
      <rect x="86" y="1" width="1" height="59" fill="#E8EEF4" />
      <rect x="0" y="60" width="160" height="2" fill={TRIM} />
      <rect x="0" y="62" width="160" height="58" fill={floor} />
      <path
        d="M80 62 L0 120 M80 62 L26 120 M80 62 L52 120 M80 62 L78 120 M80 62 L104 120 M80 62 L130 120 M80 62 L160 114"
        stroke={PLANK}
        strokeWidth="0.8"
      />

      {/* the window, its shine and the sunbeam on the floor */}
      <rect x="10" y="10" width="38" height="40" rx="2" fill={TRIM} />
      <rect x="13" y="13" width="32" height="34" fill={GLASS} />
      <rect x="13" y="34" width="32" height="5" fill="#BAE6FD" />
      <polygon points="17,13 21,13 13,47 9,47" fill="rgba(255, 255, 255, 0.7)" />
      <polygon points="26,13 28,13 20,47 18,47" fill="rgba(255, 255, 255, 0.5)" />
      <polygon className="studio__beam" points="13,62 44,62 78,120 30,120" fill="rgba(224, 242, 254, 0.5)" />

      {/* live wall: a dashboard with a green sparkline, next to the clock */}
      <rect x="104" y="12" width="46" height="34" rx="3" fill="#FFFFFF" stroke={TRIM} strokeWidth="0.8" />
      <rect x="105" y="13" width="44" height="6" rx="2" fill="#F8FAFC" />
      <rect x="108" y="15" width="10" height="2" fill={TRIM} />
      <polyline
        points="109,38 116,34 122,36 129,29 136,31 144,22"
        fill="none"
        stroke={GREEN}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <rect x="108" y="40" width="38" height="1" fill={TRIM} />
      <rect x="110" y="35" width="3" height="5" fill="#DBEAFE" />
      <rect x="115" y="33" width="3" height="7" fill="#E0E7FF" />
      <circle cx="144" cy="22" r="1.6" fill={GREEN} />
      <circle cx="76" cy="26" r="9" fill="#FFFFFF" stroke={TRIM} strokeWidth="0.8" />
      <line x1="76" y1="26" x2="76" y2="20" stroke="#94A3B8" strokeWidth="1" />
      <line x1="76" y1="26" x2="81" y2="26" stroke="#94A3B8" strokeWidth="1" />
      <circle cx="76" cy="26" r="0.9" fill={INDIGO} />

      {/* plant by the wall, leaves swaying */}
      <rect x="62" y="50" width="6" height="4" fill="#E4E4E7" />
      <rect x="61" y="54" width="8" height="8" fill={POT} />
      <rect x="61" y="54" width="8" height="1" fill="#FFFFFF" />
      <g className="studio__leaf">
        <rect x="56" y="44" width="3" height="10" rx="1.5" fill={MINT} />
        <rect x="60" y="40" width="3" height="14" rx="1.5" fill={MINT_DEEP} />
        <rect x="65" y="42" width="3" height="12" rx="1.5" fill={MINT} />
        <rect x="69" y="46" width="3" height="8" rx="1.5" fill={MINT_DEEP} />
      </g>

      {/* the CMO corner: dual monitors, espresso machine, a plant */}
      <rect x="12" y="52" width="22" height="18" rx="2" fill={DESK} stroke={OUTLINE} strokeWidth="0.8" />
      <rect x="14" y="54" width="18" height="12" fill="#E0E7FF" />
      <rect x="16" y="57" width="9" height="1.5" fill={INDIGO} />
      <rect x="16" y="60" width="6" height="1" fill="#A5B4FC" />
      <rect x="16" y="62.5" width="11" height="1" fill="#C7D2FE" />
      <rect x="20" y="70" width="6" height="3" fill={TRIM} />
      <rect x="38" y="52" width="22" height="18" rx="2" fill={DESK} stroke={OUTLINE} strokeWidth="0.8" />
      <rect x="40" y="54" width="18" height="12" fill="#DBEAFE" />
      <rect x="42" y="57" width="10" height="1.5" fill="#3B82F6" />
      <rect x="42" y="60" width="7" height="1" fill="#93C5FD" />
      <rect x="46" y="70" width="6" height="3" fill={TRIM} />

      <rect x="4" y="72" width="56" height="9" rx="2" fill={DESK} stroke={OUTLINE} strokeWidth="0.8" />
      <rect x="4" y="72" width="56" height="1" fill="#FFFFFF" />
      <rect x="6" y="81" width="52" height="11" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="0.8" />
      <rect x="9" y="92" width="4" height="9" fill={TRIM} />
      <rect x="51" y="92" width="4" height="9" fill={TRIM} />
      <rect x="28" y="78" width="10" height="2" rx="0.6" fill="#E2E8F0" />
      <rect x="44" y="64" width="11" height="8" rx="2" fill={DESK} stroke={OUTLINE} strokeWidth="0.8" />
      <rect x="49" y="66" width="2" height="2" fill={INDIGO} />
      <rect x="47" y="70" width="4" height="1" fill={OUTLINE} />
      <rect x="48" y="72" width="3" height="2" fill="#E2E8F0" />
      <rect x="7" y="65" width="5" height="7" fill={POT} />
      <rect x="7" y="61" width="2" height="4" rx="1" fill={MINT} />
      <rect x="9" y="59" width="2" height="6" rx="1" fill={MINT_DEEP} />
      <rect x="11" y="62" width="2" height="3" rx="1" fill={MINT} />

      {/* the pod: eight white benches in two rows */}
      {BENCHES.map((x, index) => (
        <g key={x}>
          <rect x={x + 5} y="56" width="10" height="12" rx="1.5" fill={DESK} stroke={OUTLINE} strokeWidth="0.8" />
          <rect x={x + 6.5} y="57.5" width="7" height="9" fill="#E0E7FF" />
          <rect x={x + 8} y="59" width="4" height="1" fill={INDIGO} />
          <rect x={x + 8} y="61" width="3" height="1" fill="#A5B4FC" />
          <rect x={x + 9} y="66" width="2" height="2" fill={TRIM} />
          <rect x={x} y="68" width="22" height="7" rx="2" fill={DESK} stroke={OUTLINE} strokeWidth="0.8" />
          <rect x={x} y="68" width="22" height="1" fill="#FFFFFF" />
          <rect x={x + 1} y="75" width="20" height="7" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="0.8" />
          <rect x={x + 3} y="82" width="3" height="6" fill={TRIM} />
          <rect x={x + 16} y="82" width="3" height="6" fill={TRIM} />
          <rect x={x + 5} y="72" width="8" height="2" rx="0.6" fill="#E2E8F0" />
          <rect x={x + 16} y="70" width="2" height="3" fill={GLASS} />
          <rect x={x + 19} y={index % 2 === 0 ? 72 : 70} width="3" height="3" rx="0.5" fill={index % 2 === 0 ? '#FEF3C7' : '#DCFCE7'} />

          <rect x={x + 5} y="86" width="10" height="12" rx="1.5" fill={DESK} stroke={OUTLINE} strokeWidth="0.8" />
          <rect x={x + 6.5} y="87.5" width="7" height="9" fill="#DBEAFE" />
          <rect x={x + 8} y="89" width="4" height="1" fill="#3B82F6" />
          <rect x={x + 8} y="91" width="3" height="1" fill="#93C5FD" />
          <rect x={x + 9} y="96" width="2" height="2" fill={TRIM} />
          <rect x={x} y="98" width="22" height="7" rx="2" fill={DESK} stroke={OUTLINE} strokeWidth="0.8" />
          <rect x={x} y="98" width="22" height="1" fill="#FFFFFF" />
          <rect x={x + 1} y="105" width="20" height="7" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="0.8" />
          <rect x={x + 3} y="112" width="3" height="8" fill={TRIM} />
          <rect x={x + 16} y="112" width="3" height="8" fill={TRIM} />
          <rect x={x + 5} y="102" width="8" height="2" rx="0.6" fill="#E2E8F0" />
          <rect x={x + 16} y="100" width="2" height="3" fill={GLASS} />
        </g>
      ))}
    </svg>
  )
}
