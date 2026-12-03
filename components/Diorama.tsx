const CARAMEL = '#B5895A'
const FLOOR = '#E6C79C'
const WALL = '#F7E7CE'
const WALL_SHADE = '#F1DFC3'
const CREAM = '#FDF8F2'

/** An isometric box: a top diamond over two lit side faces. */
function IsoBox({
  cx,
  cy,
  hw,
  hd,
  h,
  top,
  left,
  right,
  edge = CARAMEL,
}: {
  cx: number
  cy: number
  hw: number
  hd: number
  h: number
  top: string
  left: string
  right: string
  edge?: string
}) {
  return (
    <g>
      <polygon
        points={`${cx},${cy - h + hd} ${cx - hw},${cy - h} ${cx - hw},${cy} ${cx},${cy + hd}`}
        fill={left}
      />
      <polygon
        points={`${cx},${cy - h + hd} ${cx + hw},${cy - h} ${cx + hw},${cy} ${cx},${cy + hd}`}
        fill={right}
      />
      <polygon
        points={`${cx},${cy - h - hd} ${cx + hw},${cy - h} ${cx},${cy - h + hd} ${cx - hw},${cy - h}`}
        fill={top}
      />
      <polygon
        points={`${cx},${cy - h - hd} ${cx + hw},${cy - h} ${cx + hw},${cy} ${cx},${cy + hd} ${cx - hw},${cy} ${cx - hw},${cy - h}`}
        fill="none"
        stroke={edge}
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
    </g>
  )
}

export function Diorama() {
  return (
    <svg
      className="diorama__svg"
      viewBox="0 0 96 64"
      role="img"
      aria-label="An isometric pixel office: two desks with monitors and chairs, a window, a bookshelf, a coffee station and a plant."
      shapeRendering="crispEdges"
    >
      <rect x="0" y="0" width="96" height="64" rx="3" fill={CREAM} />

      {/* floor: a floating 64x32 diamond with a 2px caramel edge */}
      <polygon points="16,44 48,28 80,44 48,60" fill={FLOOR} />
      <polygon points="16,44 48,60 80,44 80,46 48,62 16,46" fill={CARAMEL} />
      <path
        d="M22 41 L46 29 M26 43 L42 35 M30 45 L38 41"
        stroke="rgba(181, 137, 90, 0.28)"
        strokeWidth="0.7"
      />

      {/* two back walls, 28px high, with a wooden trim along the top */}
      <polygon points="16,44 48,28 48,0 16,16" fill={WALL} />
      <polygon points="48,28 80,44 80,16 48,0" fill={WALL_SHADE} />
      <polygon points="16,16 48,0 48,2 16,18" fill={CARAMEL} />
      <polygon points="48,0 80,16 80,18 48,2" fill={CARAMEL} />
      <path d="M16 16 L16 44 M48 0 L48 28 M80 16 L80 44" stroke={CARAMEL} strokeWidth="1" />
      <path d="M20 18 L20 42 M52 3 L52 29" stroke="rgba(181, 137, 90, 0.18)" strokeWidth="0.6" />

      {/* window (16x14) on the back-left wall, dusk sky with one cloud */}
      <polygon points="22,33 38,25 38,11 22,19" fill={CARAMEL} />
      <polygon points="24,20 36,13 36,19 24,26" fill="#A8D8EA" />
      <polygon points="24,26 36,19 36,24 24,31" fill="#FFCAD4" />
      <polygon points="28,24 32,22 32,23 28,25" fill="#FFFFFF" />
      <polygon points="21,34 38,25 38,26 21,35" fill={CARAMEL} />

      {/* the window's soft light falling across the floor */}
      <polygon points="30,38 48,29 60,41 42,50" fill="rgba(255, 228, 170, 0.4)" />

      {/* bookshelf (14x20) near the centre corner */}
      <polygon points="50,29 64,36 64,16 50,9" fill="#C79A6B" />
      <polygon points="51,29 63,35 63,17 51,10" fill="#8F6236" />
      <path d="M50 22.5 L64 29.5 M50 16.5 L64 23.5" stroke="#E8C79E" strokeWidth="0.8" />
      <polygon points="52,26 54,27 54,31 52,30" fill="#E9A8B0" />
      <polygon points="55,27 57,28 57,32 55,31" fill="#E8C36A" />
      <polygon points="58,28 60,29 60,33 58,32" fill="#7FB3B0" />
      <polygon points="61,29 63,30 63,34 61,33" fill="#E9A8B0" />
      <polygon points="53,20 55,21 55,24 53,23" fill="#7FB3B0" />
      <polygon points="56,21 58,22 58,26 56,25" fill="#E8C36A" />
      <polygon points="59,22 61,23 61,26 59,25" fill="#E9A8B0" />
      <polygon points="63,17 64,18 64,20 63,19" fill="#7FB069" />
      <polygon points="63,20 64,21 64,23 63,22" fill="#7FB069" />
      <polygon points="62,23 63,24 63,25 62,24" fill="#9FCF88" />

      {/* coffee station (12x14) on the right side */}
      <polygon points="68,38 80,44 80,30 68,24" fill="#F3E3C8" />
      <polygon points="68,38 80,44 80,45 68,39" fill={CARAMEL} />
      <polygon points="68,38 80,44 80,30 68,24" fill="none" stroke={CARAMEL} strokeWidth="0.8" />
      <rect x="70" y="27" width="7" height="8" rx="1.5" fill="#F4A261" />
      <rect x="71" y="28" width="5" height="2" rx="0.6" fill="#FFCFA8" />
      <rect x="71" y="34" width="2" height="1" fill="#B5895A" />
      <rect x="75" y="34" width="2" height="2" rx="0.5" fill={CREAM} />
      <g className="dio-steam">
        <rect x="73" y="24" width="1" height="2" fill="#FFFFFF" />
      </g>
      <g className="dio-steam dio-steam--b">
        <rect x="75" y="25" width="1" height="1" fill="#FFFFFF" />
      </g>

      {/* plant in the far-left corner: terracotta pot with plump sage leaves */}
      <polygon points="20,33 22,31 24,33 22,35" fill="#7FB069" />
      <polygon points="22,32 24,30 26,32 24,34" fill="#9FCF88" />
      <polygon points="24,28 26,26 28,28 26,30" fill="#7FB069" />
      <IsoBox cx={24} cy={45} hw={3} hd={2} h={6} top="#E8916F" left="#D97B59" right="#C06848" />
      <rect x="22" y="43" width="4" height="2" fill="#EFB08F" />

      {/* rolling chairs, tucked behind each desk */}
      <rect x="36" y="31" width="7" height="6" rx="2" fill="#B9CADE" />
      <rect x="37" y="33" width="6" height="4" rx="1.5" fill="#D3E0EE" />
      <rect x="38" y="37" width="2" height="2" fill="#8A9AAE" />
      <rect x="56" y="35" width="7" height="6" rx="2" fill="#F2A69B" />
      <rect x="57" y="37" width="6" height="4" rx="1.5" fill="#FFC4B8" />
      <rect x="58" y="41" width="2" height="2" fill="#C97C6E" />

      {/* two desks, 20x14 each */}
      <IsoBox cx={34} cy={46} hw={9} hd={4} h={5} top="#FBEEDC" left="#EFDCC0" right="#E4CDAC" />
      <IsoBox cx={54} cy={50} hw={9} hd={4} h={5} top="#FBEEDC" left="#EFDCC0" right="#E4CDAC" />

      {/* desk 1: monitor, keyboard, mug */}
      <rect x="29" y="29" width="8" height="7" rx="1.5" fill="#F6E9D6" stroke={CARAMEL} strokeWidth="0.7" />
      <rect x="30" y="30" width="6" height="4" rx="0.8" fill="#C7D4E4" />
      <rect x="32" y="36" width="2" height="2" fill="#E3CDB0" />
      <rect x="30" y="38" width="6" height="2" rx="1" fill="#EBDCC6" />
      <rect x="30" y="40" width="6" height="3" rx="1" fill="#EBDCC6" />
      <rect x="31" y="41" width="1" height="1" fill="#C7B49A" />
      <rect x="33" y="41" width="1" height="1" fill="#C7B49A" />
      <rect x="35" y="41" width="1" height="1" fill="#C7B49A" />
      <rect x="38" y="36" width="2" height="3" rx="0.5" fill="#F3B8C2" />
      <g className="dio-steam">
        <rect x="39" y="33" width="1" height="2" fill="#FFFFFF" />
      </g>

      {/* desk 2: monitor, sticky notes, desk lamp */}
      <rect x="48" y="31" width="8" height="7" rx="1.5" fill="#F6E9D6" stroke={CARAMEL} strokeWidth="0.7" />
      <rect x="49" y="32" width="6" height="4" rx="0.8" fill="#C7D4E4" />
      <rect x="51" y="38" width="2" height="2" fill="#E3CDB0" />
      <rect x="49" y="40" width="6" height="2" rx="1" fill="#EBDCC6" />
      <rect x="57" y="36" width="3" height="3" rx="0.5" fill="#F7C6D2" />
      <rect x="58" y="38" width="3" height="3" rx="0.5" fill="#BFE3C9" />
      <ellipse cx="60.5" cy="42" rx="4" ry="2" fill="rgba(255, 230, 109, 0.3)" />
      <rect x="58" y="40" width="4" height="3" rx="0.8" fill="#FFE66D" />
      <rect x="59" y="43" width="2" height="1" fill="#D9BE4A" />

      {/* screen cursors: the only motion on the desks */}
      <rect className="dio-cursor" x="33" y="32" width="2" height="1" fill="#7C8FB0" />
      <rect className="dio-cursor" x="52" y="34" width="2" height="1" fill="#7C8FB0" />

      {/* speech bubbles: a check over desk 1, a sparkle over desk 2 */}
      <g className="dio-bubble dio-bubble--a">
        <rect x="23" y="14" width="18" height="9" rx="3" fill="#FFFDF8" stroke={CARAMEL} strokeWidth="0.9" />
        <polygon points="31,23 34,23 32,26" fill="#FFFDF8" stroke={CARAMEL} strokeWidth="0.9" strokeLinejoin="round" />
        <path d="M28 18.5 L30 20.5 L34 16" fill="none" stroke="#6A9E5F" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g className="dio-bubble dio-bubble--b">
        <rect x="49" y="11" width="18" height="9" rx="3" fill="#FFFDF8" stroke={CARAMEL} strokeWidth="0.9" />
        <polygon points="56,20 59,20 57,23" fill="#FFFDF8" stroke={CARAMEL} strokeWidth="0.9" strokeLinejoin="round" />
        <rect x="55" y="14" width="5" height="4" rx="0.6" fill="none" stroke="#D9A24A" strokeWidth="0.9" />
        <path d="M55 14.5 L57.5 16.5 L60 14.5" fill="none" stroke="#D9A24A" strokeWidth="0.9" />
      </g>
    </svg>
  )
}
