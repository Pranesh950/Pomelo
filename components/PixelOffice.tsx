'use client'

import { useEffect, useRef } from 'react'
import { decorPieces } from '@/lib/decor'
import { ROLES } from '@/lib/roles'

/**
 * The office floor is drawn with the Pixel Agents art pack (MIT, pixel-agents-hq/pixel-agents):
 * a 21x13 tilemap, auto-tiled walls, furniture from their manifests, and characters made from
 * their wardrobe sheets. Polema's marketing agents sit at the desks.
 */

export const OFFICE_W = 27 * 16
export const OFFICE_H = 15 * 16

/** Labels sit just above each character's head, in percent of the room. */
export const SPOTS = [
  { key: 'cmo', left: 50, top: 65.833 },
  { key: 'bench-0', left: 16.667, top: 39.167 },
  { key: 'bench-1', left: 38.889, top: 39.167 },
  { key: 'bench-2', left: 61.111, top: 39.167 },
  { key: 'bench-3', left: 83.333, top: 39.167 },
  { key: 'bench-4', left: 16.667, top: 12.5 },
  { key: 'bench-5', left: 38.889, top: 12.5 },
  { key: 'bench-6', left: 61.111, top: 12.5 },
  { key: 'bench-7', left: 83.333, top: 12.5 },
]

const BASE = '/pixel-agents'
const TILE = 16
const FRAME_W = 16
const FRAME_H = 32
const CHAR_COUNT = 9
const SITTING_OFFSET = 6
const IDLE_FRAME = 7
const TYPE_FRAMES = [3, 4]
const PHONE_FRAMES = [5, 6]
const WALK_ROW_SIDE = 64
const WALK_ROW_BACK = 32
const WALK_FRAMES = [0, 1, 2, 3]
const TILE_VOID = 255
const TILE_WALL = 0

/** The door the CMO calls people in through, on the front wall. */
const DOOR_X = 6 * TILE
const DOOR_W = 28
const WALK_START = { x: DOOR_X + DOOR_W / 2, y: 206 }
export const CALL_MS = 1400
export const WALK_MS = 2400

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
  type: string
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

type AgentLike = {
  id?: string
  role?: string
  paused?: boolean
  approved?: boolean
  sprite?: number | null
}

type Anim = {
  phase: 'call' | 'walk'
  callerIndex: number
  walkerIndex: number
  t: number
} | null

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
        type: item.type,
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

function walkPoint(
  seat: { col: number; row: number },
  t: number,
): { x: number; y: number; facing: 'up' | 'left' | 'right' } {
  const seatX = Math.round((seat.col + 0.5) * TILE)
  const seatY = Math.round((seat.row + 0.5) * TILE + SITTING_OFFSET)
  const corridorY = Math.min(WALK_START.y, (seat.row + 1) * TILE + 14)

  const up = Math.abs(WALK_START.y - corridorY)
  const across = Math.abs(seatX - WALK_START.x)
  const down = Math.abs(corridorY - seatY)
  const total = up + across + down || 1
  let distance = t * total

  if (distance < up) {
    return { x: WALK_START.x, y: WALK_START.y - distance, facing: 'up' }
  }
  distance -= up

  if (distance < across) {
    const dir = seatX >= WALK_START.x ? 1 : -1
    return {
      x: WALK_START.x + dir * distance,
      y: corridorY,
      facing: dir > 0 ? 'right' : 'left',
    }
  }
  distance -= across

  return { x: seatX, y: corridorY - distance, facing: 'up' }
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  agents: AgentLike[],
  typingFrame: number,
  decor: string[],
  anim: Anim,
  lean = -1,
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

  // A door on the front wall, set into the skirting.
  ctx.fillStyle = '#4e3323'
  ctx.fillRect(DOOR_X - 2, 205, DOOR_W + 4, 35)
  ctx.fillStyle = '#b6865d'
  ctx.fillRect(DOOR_X - 2, 205, DOOR_W + 4, 3)
  ctx.fillStyle = '#8a5f3f'
  ctx.fillRect(DOOR_X, 208, DOOR_W, 32)
  ctx.fillStyle = '#734d33'
  ctx.fillRect(DOOR_X + 3, 212, DOOR_W - 6, 10)
  ctx.fillRect(DOOR_X + 3, 226, DOOR_W - 6, 11)
  ctx.fillStyle = '#ffd98a'
  ctx.fillRect(DOOR_X + DOOR_W - 8, 226, 3, 3)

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
      // A small lit pixel on each monitor, so the screens blink while people type.
      if (piece.type.startsWith('PC')) {
        ctx.fillStyle = typingFrame === 0 ? '#f2f7e9' : '#dfe9d2'
        ctx.fillRect(piece.x + 6, piece.y + 6, 2, 2)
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
    if (anim?.phase === 'walk' && anim.walkerIndex === index) return

    const sheet = scene.characters[(agent.sprite ?? index) % scene.characters.length]
    const resting = agent.paused || agent.approved || lean === index
    const onPhone = anim?.phase === 'call' && anim.callerIndex === index
    const frame = onPhone ? PHONE_FRAMES[typingFrame] : resting ? IDLE_FRAME : TYPE_FRAMES[typingFrame]
    const x = Math.round((seat.col + 0.5) * TILE - FRAME_W / 2)
    const y = Math.round((seat.row + 0.5) * TILE + SITTING_OFFSET - FRAME_H)
    const z = (seat.row + 1) * TILE + 0.5
    drawables.push({
      z,
      draw: () => ctx.drawImage(sheet, frame * FRAME_W, 0, FRAME_W, FRAME_H, x, y, FRAME_W, FRAME_H),
    })
  })

  if (anim?.phase === 'walk') {
    const seat = scene.seats[anim.walkerIndex]
    const agent = agents[anim.walkerIndex]
    if (seat && agent) {
      const sheet = scene.characters[(agent.sprite ?? anim.walkerIndex) % scene.characters.length]
      const point = walkPoint(seat, anim.t)
      const frame = WALK_FRAMES[Math.floor(anim.t * 14) % WALK_FRAMES.length]
      const row = point.facing === 'up' ? WALK_ROW_BACK : WALK_ROW_SIDE
      const left = Math.round(point.x - FRAME_W / 2)
      const top = Math.round(point.y - FRAME_H)
      drawables.push({
        z: point.y + 0.5,
        draw: () => {
          if (point.facing === 'left') {
            ctx.save()
            ctx.translate(left + FRAME_W, top)
            ctx.scale(-1, 1)
            ctx.drawImage(sheet, frame * FRAME_W, row, FRAME_W, FRAME_H, 0, 0, FRAME_W, FRAME_H)
            ctx.restore()
          } else {
            ctx.drawImage(sheet, frame * FRAME_W, row, FRAME_W, FRAME_H, left, top, FRAME_W, FRAME_H)
          }
        },
      })
    }
  }

  drawables.sort((a, b) => a.z - b.z)
  for (const drawable of drawables) drawable.draw()
}

export function PixelOffice({
  agents = [],
  animate = true,
  decor = [],
  delegate = null,
}: {
  agents?: AgentLike[]
  animate?: boolean
  decor?: string[]
  delegate?: { agentId: string; nonce: number } | null
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const animRef = useRef<Anim>(null)
  const sceneRef = useRef<Scene | null>(null)
  const paintRef = useRef<() => void>(() => {})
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
    let observer: IntersectionObserver | undefined
    let typingFrame = 0
    let ticks = 0
    let lean = -1

    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

    loadScene()
      .then((scene) => {
        if (cancelled) return
        sceneRef.current = scene
        const paint = () => {
          if (animRef.current) return
          ctx.imageSmoothingEnabled = false
          drawScene(ctx, scene, agents, still ? 0 : typingFrame, decor, null, still ? -1 : lean)
        }
        paintRef.current = paint
        paint()
        if (still || !animate) return

        const advance = () => {
          typingFrame = typingFrame === 0 ? 1 : 0
          ticks += 1
          // One person sits back for a moment, every ten seconds or so.
          lean = ticks % 32 < 4 ? 1 + (Math.floor(ticks / 32) % 4) : -1
          paint()
        }
        const start = () => {
          if (timer !== undefined) return
          timer = window.setInterval(advance, 320)
        }
        const stop = () => {
          if (timer !== undefined) window.clearInterval(timer)
          timer = undefined
        }

        // The room does no work while it is off screen.
        observer = new IntersectionObserver(
          ([entry]) => {
            if (entry.isIntersecting) start()
            else stop()
          },
          { threshold: 0 },
        )
        observer.observe(canvas)
      })
      .catch(() => {
        // A missing asset pack leaves the room empty rather than breaking the office.
      })

    return () => {
      cancelled = true
      animRef.current = null
      observer?.disconnect()
      if (timer !== undefined) window.clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentsKey, decorKey, animate])

  // A CMO call: the phone for a moment, then the specialist walks in from the door.
  useEffect(() => {
    if (!delegate) return
    const walkerIndex = agents.findIndex((agent) => agent.id === delegate.agentId)
    if (walkerIndex < 0) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      paintRef.current()
      return
    }
    const callerIndex = agents.findIndex((agent) => agent.role === 'cmo')
    const started = performance.now()
    let cancelled = false
    let raf = 0

    const run = () => {
      if (cancelled) return
      const scene = sceneRef.current
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')

      if (!scene || !ctx) {
        raf = requestAnimationFrame(run)
        return
      }

      const elapsed = performance.now() - started
      if (elapsed < CALL_MS + WALK_MS) {
        const anim: Anim =
          elapsed < CALL_MS
            ? {
                phase: 'call',
                callerIndex: callerIndex < 0 ? walkerIndex : callerIndex,
                walkerIndex,
                t: 0,
              }
            : { phase: 'walk', callerIndex, walkerIndex, t: (elapsed - CALL_MS) / WALK_MS }
        animRef.current = anim
        ctx.imageSmoothingEnabled = false
        drawScene(ctx, scene, agents, Math.floor(elapsed / 200) % 2, decor, anim)
        raf = requestAnimationFrame(run)
        return
      }

      animRef.current = null
      paintRef.current()
    }

    raf = requestAnimationFrame(run)

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      animRef.current = null
      paintRef.current()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [delegate?.nonce])

  return (
    <canvas
      ref={canvasRef}
      className="pixel-office"
      width={OFFICE_W}
      height={OFFICE_H}
      role="img"
      aria-label={`A pixel-art marketing studio: ${ROLES.length} desks with monitors, plants, wall art and a clock.`}
    />
  )
}
