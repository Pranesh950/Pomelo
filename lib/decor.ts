export type DecorPiece = { type: string; col: number; row: number }

export type DecorSet = {
  id: string
  name: string
  blurb: string
  pieces: DecorPiece[]
}

/**
 * Furniture sets people can add to the fixed floor plan. Nothing here moves a desk:
 * each set lives in its own corner of the room, so any combination can be on at once.
 */
export const DECOR_SETS: DecorSet[] = [
  {
    id: 'lounge',
    name: 'Lounge corner',
    blurb: 'A sofa, a low table and a plant for the west wall.',
    pieces: [
      { type: 'SOFA_FRONT', col: 1, row: 1 },
      { type: 'COFFEE_TABLE', col: 1, row: 2 },
      { type: 'PLANT', col: 3, row: 1 },
      { type: 'CUSHIONED_BENCH', col: 3, row: 3 },
    ],
  },
  {
    id: 'garden',
    name: 'Plant wall',
    blurb: 'Big leaves in the south-west corner.',
    pieces: [
      { type: 'LARGE_PLANT', col: 1, row: 10 },
      { type: 'PLANT_2', col: 1, row: 8 },
      { type: 'POT', col: 2, row: 9 },
    ],
  },
  {
    id: 'library',
    name: 'Reading shelves',
    blurb: 'Two bookcases and a cactus for the south-east corner.',
    pieces: [
      { type: 'DOUBLE_BOOKSHELF', col: 22, row: 9 },
      { type: 'BOOKSHELF', col: 22, row: 11 },
      { type: 'CACTUS', col: 21, row: 10 },
    ],
  },
  {
    id: 'cafe',
    name: 'Coffee table',
    blurb: 'A small table and chair on the east side.',
    pieces: [
      { type: 'SMALL_TABLE_FRONT', col: 22, row: 6 },
      { type: 'WOODEN_CHAIR_FRONT', col: 21, row: 6 },
      { type: 'COFFEE', col: 23, row: 8 },
      { type: 'CACTUS', col: 23, row: 9 },
    ],
  },
]

export const DECOR_MAP: Record<string, DecorSet> = Object.fromEntries(
  DECOR_SETS.map((set) => [set.id, set]),
)

export const DECOR_IDS = DECOR_SETS.map((set) => set.id)

export function decorPieces(ids: string[]): DecorPiece[] {
  const seen = new Set<string>()
  const pieces: DecorPiece[] = []
  for (const id of ids) {
    const set = DECOR_MAP[id]
    if (!set) continue
    for (const piece of set.pieces) {
      const key = `${piece.type}:${piece.col}:${piece.row}`
      if (seen.has(key)) continue
      seen.add(key)
      pieces.push(piece)
    }
  }
  return pieces
}
