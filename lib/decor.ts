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
    blurb: 'A sofa, a low table and a plant along the left wall.',
    pieces: [
      { type: 'SOFA_FRONT', col: 1, row: 2 },
      { type: 'COFFEE_TABLE', col: 1, row: 3 },
      { type: 'PLANT', col: 1, row: 6 },
      { type: 'CUSHIONED_BENCH', col: 2, row: 5 },
    ],
  },
  {
    id: 'garden',
    name: 'Plant wall',
    blurb: 'Big leaves by the door.',
    pieces: [
      { type: 'LARGE_PLANT', col: 1, row: 10 },
      { type: 'POT', col: 2, row: 9 },
      { type: 'CACTUS', col: 3, row: 12 },
    ],
  },
  {
    id: 'library',
    name: 'Reading shelves',
    blurb: 'Two bookcases and a cactus along the right wall.',
    pieces: [
      { type: 'DOUBLE_BOOKSHELF', col: 24, row: 2 },
      { type: 'BOOKSHELF', col: 24, row: 4 },
      { type: 'CACTUS', col: 24, row: 6 },
    ],
  },
  {
    id: 'cafe',
    name: 'Coffee table',
    blurb: 'A small table and chair in the back right corner.',
    pieces: [
      { type: 'SMALL_TABLE_FRONT', col: 23, row: 10 },
      { type: 'WOODEN_CHAIR_FRONT', col: 22, row: 11 },
      { type: 'COFFEE', col: 25, row: 11 },
      { type: 'CACTUS', col: 25, row: 12 },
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
