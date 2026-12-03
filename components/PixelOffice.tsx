'use client'

import { useEffect, useRef } from 'react'
import { decorPieces } from '@/lib/decor'

/**
 * The office floor is drawn with the Pixel Agents art pack (MIT, pixel-agents-hq/pixel-agents):
 * a 21x13 tilemap, auto-tiled walls, furniture from their manifests, and characters made from
 * their wardrobe sheets. Polema's marketing agents sit at the nine desks.
 */

export const OFFICE_W = 25 * 16
export const OFFICE_H = 14 * 16

/** Labels sit just above each character's head, in percent of the room. */
export const SPOTS = [
  { key: 'cmo', left: 18, top: 34.821 },
  { key: 'bench-0', left: 38, top: 34.821 },
  { key: 'bench-1', left: 58, top: 34.821 },
  { key: 'bench-2', left: 78, top: 34.821 },
  { key: 'bench-3', left: 18, top: 63.393 },
  { key: 'bench-4', left: 34, top: 63.393 },
  { key: 'bench-5', left: 50, top: 63.393 },
  { key: 'bench-6', left: 66, top: 63.393 },
  { key: 'bench-7', left: 82, top: 63.393 },
]

const BASE = '/pixel-agents'
const TILE = 16
const FRAME_W = 16
const FRAME_H = 32
const CHAR_COUNT = 9
const SITTING_OFFSET = 6
const IDLE_FRAME = 7
const TYPE_FRAMES = [3, 4]
const TILE_VOID = 255
const TILE_WALL = 0

type Color = { h: number; s: number; b: number; c: number }
type CatalogEntry = {
  src: string
  width: number
  height: number
  footprintW: number
  footprintH: number
  category: string
  isDesk: boolean
  orientation?: string
  backgroundTiles: number
  canPlaceOnSurfaces: boolean
  canPlaceOnWalls: boolean
  mirrored?: boolean
}
type Layout = {
  cols: number
  rows: number
  tiles: number[]
  tileColors: Array<Color | null>
  furniture: Array<{ uid: string; type: string; col: number; row: number }>
}
type Placed = {
  img: HTMLImageElement
  x: number
  y: number
  z: number
  mirrored: boolean
  category: string
  isDesk: boolean
  footprintW: number
  footprintH: number
}
type Scene = {
  layout: Layout
  floors: Map<string, HTMLCanvasElement>
  walls: Map<string, HTMLCanvasElement>
  furniture: Placed[]
  seats: Array<{ col: number; row: number }>
  characters: HTMLImageElement[]
  catalog: Record<string, CatalogEntry>
  images: Map<string, HTMLImageElement>
}

type AgentLike = { paused?: boolean; approved?: boolean; sprite?: number | null }

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`pixel office: could not load ${src}`))
    image.src = src
  })
}

function canvasOf(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(image, 0, 0)
  return canvas
}

function hueToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const hp = h / 60
  const x = c * (1 - Math.abs((hp % 2) - 1))
  let r = 0
  let g = 0
  let b = 0
  if (hp < 1) [r, g, b] = [c, x, 0]
  else if (hp < 2) [r, g, b] = [x, c, 0]
  else if (hp < 3) [r, g, b] = [0, c, x]
  else if (hp < 4) [r, g, b] = [0, x, c]
  else if (hp < 5) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const m = l - c / 2
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]
}

/** Pixel Agents' Photoshop-style colorize: gray art becomes a fixed hue/saturation. */
function colorize(image: HTMLImageElement, color: Color): HTMLCanvasElement {
  const canvas = canvasOf(image)
  const ctx = canvas.getContext('2d')!
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const data = frame.data
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue
    let lightness = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255
    if (color.c !== 0) lightness = 0.5 + (lightness - 0.5) * ((100 + color.c) / 100)
    if (color.b !== 0) lightness += color.b / 200
    lightness = Math.max(0, Math.min(1, lightness))
    const [r, g, b] = hueToRgb(color.h, color.s / 100, lightness)
    data[i] = r
    data[i + 1] = g
    data[i + 2] = b
  }
  ctx.putImageData(frame, 0, 0)
  return canvas
}

function colorKey(color: Color | null): string {
  if (!color) return 'none'
  return `${color.h}:${color.s}:${color.b}:${color.c}`
}

async function fetchJson<T>(src: string): Promise<T> {
  const response = await fetch(src)
  if (!response.ok) throw new Error(`pixel office: could not load ${src}`)
  return (await response.json()) as T
}

let scenePromise: Promise<Scene> | null = null

async function loadScene(): Promise<Scene> {
  scenePromise ??= (async () => {
    const [layout, catalog, seats] = await Promise.all([
      fetchJson<Layout>(`${BASE}/layout.json`),
      fetchJson<Record<string, CatalogEntry>>(`${BASE}/catalog.json`),
      fetchJson<Array<{ col: number; row: number }>>(`${BASE}/seats.json`),
    ])

    const tileValues = new Set(layout.tiles.filter((tile) => tile > 0 && tile !== TILE_VOID))
    const floorImages = new Map<number, HTMLImageElement>()
    await Promise.all(
      Array.from(tileValues).map(async (tile) => {
        floorImages.set(tile, await loadImage(`${BASE}/floors/floor_${tile - 1}.png`))
      }),
    )
    const wallImage = await loadImage(`${BASE}/walls/wall_0.png`)

    const floors = new Map<string, HTMLCanvasElement>()
    for (let index = 0; index < layout.tiles.length; index += 1) {
      const tile = layout.tiles[index]
      if (tile === TILE_WALL || tile === TILE_VOID) continue
      const color = layout.tileColors[index]
      const key = `${tile}:${colorKey(color)}`
      if (!floors.has(key)) {
        floors.set(key, colorize(floorImages.get(tile)!, color ?? { h: 0, s: 0, b: 0, c: 0 }))
      }
    }

    const walls = new Map<string, HTMLCanvasElement>()
    for (let index = 0; index < layout.tiles.length; index += 1) {
      const color = layout.tileColors[index]
      const key = colorKey(color)
      if (!walls.has(key)) walls.set(key, colorize(wallImage, color ?? { h: 0, s: 0, b: 0, c: 0 }))
    }

    const images = new Map<string, HTMLImageElement>()
    const furniture: Placed[] = []
    const deskZ = new Map<string, number>()
    const placed = layout.furniture
      .map((item) => ({ item, entry: catalog[item.type] }))
      .filter((pair): pair is { item: Layout['furniture'][number]; entry: CatalogEntry } => Boolean(pair.entry))

    for (const { item, entry } of placed) {
      if (!entry.isDesk) continue
      const bottom = item.row * TILE + entry.height
      for (let dr = 0; dr < entry.footprintH; dr += 1) {
        for (let dc = 0; dc < entry.footprintW; dc += 1) {
          const key = `${item.col + dc},${item.row + dr}`
          const previous = deskZ.get(key)
          if (previous === undefined || bottom > previous) deskZ.set(key, bottom)
        }
      }
    }

    for (const { item, entry } of placed) {
      if (!images.has(entry.src)) images.set(entry.src, await loadImage(entry.src))
      const y = item.row * TILE
      let z = y + entry.height
      if (entry.category === 'chairs') {
        z = entry.orientation === 'back' ? (item.row + entry.footprintH) * TILE + 1 : (item.row + 1) * TILE
      }
      if (entry.canPlaceOnSurfaces) {
        for (let dr = 0; dr < entry.footprintH; dr += 1) {
          for (let dc = 0; dc < entry.footprintW; dc += 1) {
            const surface = deskZ.get(`${item.col + dc},${item.row + dr}`)
            if (surface !== undefined && surface + 0.5 > z) z = surface + 0.5
          }
        }
      }
      furniture.push({
        img: images.get(entry.src)!,
        x: item.col * TILE,
        y,
        z,
        mirrored: Boolean(entry.mirrored),
        category: entry.category,
        isDesk: entry.isDesk,
        footprintW: entry.footprintW,
        footprintH: entry.footprintH,
      })
    }
    furniture.sort((a, b) => a.z - b.z)

    await Promise.all(
      Object.values(catalog).map(async (entry) => {
        if (images.has(entry.src)) return
        images.set(entry.src, await loadImage(entry.src))
      }),
    )

    const characters = await Promise.all(
      Array.from({ length: CHAR_COUNT }, (_, i) => loadImage(`${BASE}/characters/char-${i}.png`)),
    )

    return {
      layout,
      floors,
      walls,
      furniture,
      seats: seats.slice(0, CHAR_COUNT),
      characters,
      catalog,
      images,
    }
  })()
  return scenePromise
}

function isWallAt(layout: Layout, col: number, row: number): boolean {
  if (row < 0 || row >= layout.rows || col < 0 || col >= layout.cols) return false
  return layout.tiles[row * layout.cols + col] === TILE_WALL
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  agents: AgentLike[],
  typingFrame: number,
  decor: string[],
): void {
  const { layout } = scene
  ctx.clearRect(0, 0, OFFICE_W, OFFICE_H)

  for (let row = 0; row < layout.rows; row += 1) {
    for (let col = 0; col < layout.cols; col += 1) {
      const index = row * layout.cols + col
      const tile = layout.tiles[index]
      if (tile === TILE_VOID) continue
      const color = layout.tileColors[index]

      if (tile === TILE_WALL) {
        const sheet = scene.walls.get(colorKey(color))
        if (!sheet) continue
        let mask = 0
        if (isWallAt(layout, col, row - 1)) mask |= 1
        if (isWallAt(layout, col + 1, row)) mask |= 2
        if (isWallAt(layout, col, row + 1)) mask |= 4
        if (isWallAt(layout, col - 1, row)) mask |= 8
        const sx = (mask % 4) * TILE
        const sy = Math.floor(mask / 4) * FRAME_H
        ctx.drawImage(sheet, sx, sy, TILE, FRAME_H, col * TILE, row * TILE - TILE, TILE, FRAME_H)
      } else {
        const floor = scene.floors.get(`${tile}:${colorKey(color)}`)
        if (floor) ctx.drawImage(floor, col * TILE, row * TILE)
      }
    }
  }

  const drawables: Array<{ z: number; draw: () => void }> = scene.furniture.map((piece) => ({
    z: piece.z,
    draw: () => {
      if (piece.mirrored) {
        ctx.save()
        ctx.translate(piece.x + piece.img.naturalWidth, piece.y)
        ctx.scale(-1, 1)
        ctx.drawImage(piece.img, 0, 0)
        ctx.restore()
      } else {
        ctx.drawImage(piece.img, piece.x, piece.y)
      }
    },
  }))

  for (const piece of decorPieces(decor)) {
    const entry = scene.catalog[piece.type]
    const image = entry ? scene.images.get(entry.src) : undefined
    if (!entry || !image) continue
    const y = piece.row * TILE
    const z = entry.category === 'chairs' ? (piece.row + 1) * TILE + 1 : y + entry.height
    drawables.push({ z, draw: () => ctx.drawImage(image, piece.col * TILE, y) })
  }

  scene.seats.forEach((seat, index) => {
    const agent = agents[index]
    if (!agent) return
    const sheet = scene.characters[(agent.sprite ?? index) % scene.characters.length]
    const resting = agent.paused || agent.approved
    const frame = resting ? IDLE_FRAME : TYPE_FRAMES[typingFrame]
    const x = Math.round((seat.col + 0.5) * TILE - FRAME_W / 2)
    const y = Math.round((seat.row + 0.5) * TILE + SITTING_OFFSET - FRAME_H)
    const z = (seat.row + 1) * TILE + 0.5
    drawables.push({
      z,
      draw: () => ctx.drawImage(sheet, frame * FRAME_W, 0, FRAME_W, FRAME_H, x, y, FRAME_W, FRAME_H),
    })
  })

  drawables.sort((a, b) => a.z - b.z)
  for (const drawable of drawables) drawable.draw()
}

export function PixelOffice({
  agents = [],
  animate = true,
  decor = [],
}: {
  agents?: AgentLike[]
  animate?: boolean
  decor?: string[]
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const agentsKey = agents
    .map((agent) => (agent.paused ? 'p' : agent.approved ? 'a' : 'w') + (agent.sprite ?? ''))
    .join('')
  const decorKey = decor.join(',')

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.imageSmoothingEnabled = false

    let cancelled = false
    let timer: number | undefined
    let typingFrame = 0

    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

    loadScene()
      .then((scene) => {
        if (cancelled) return
        const paint = () => {
          ctx.imageSmoothingEnabled = false
          drawScene(ctx, scene, agents, still ? 0 : typingFrame, decor)
        }
        paint()
        if (still || !animate) return
        timer = window.setInterval(() => {
          typingFrame = typingFrame === 0 ? 1 : 0
          paint()
        }, 320)
      })
      .catch(() => {
        // A missing asset pack leaves the room empty rather than breaking the office.
      })

    return () => {
      cancelled = true
      if (timer) window.clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentsKey, decorKey, animate])

  return (
    <canvas
      ref={canvasRef}
      className="pixel-office"
      width={OFFICE_W}
      height={OFFICE_H}
      role="img"
      aria-label="A pixel-art marketing studio: nine desks with monitors, plants, wall art and a clock."
    />
  )
}
