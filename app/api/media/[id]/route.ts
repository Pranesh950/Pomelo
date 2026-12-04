import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/auth'
import { db, ensureSchema, hasDb } from '@/lib/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status })

type Params = { params: Promise<{ id: string }> }

/** Append one base64 chunk; the last chunk closes the clip. */
export async function PUT(request: Request, { params }: Params) {
  if (!hasDb()) return bad('The studio database is not configured yet.', 503)
  await ensureSchema()

  const me = await currentUser()
  if (!me) return bad('Your session expired. Log in again.', 401)

  const { id } = await params
  if (!UUID_RE.test(id)) return bad('That clip is not in the studio.', 404)

  let payload: Record<string, unknown>
  try {
    payload = (await request.json()) as Record<string, unknown>
  } catch {
    return bad('That chunk was malformed.')
  }

  const index = Number(payload.index)
  const data = String(payload.data ?? '')
  if (!Number.isInteger(index) || index < 0) return bad('That chunk has no position.')
  if (!data || data.length > 4_000_000) return bad('That chunk is too large.')
  if (!/^[A-Za-z0-9+/=]+$/.test(data)) return bad('That chunk was not base64.')

  const sql = db()
  const owned = await sql`select id from media where id = ${id} and user_id = ${me.id} limit 1`
  if (!owned.length) return bad('That clip is not in the studio.', 404)

  await sql`
    insert into media_chunks (media_id, idx, data)
    values (${id}, ${index}, ${data})
    on conflict (media_id, idx) do nothing
  `

  if (payload.last) {
    await sql`update media set complete = true where id = ${id} and user_id = ${me.id}`
  }

  return NextResponse.json({ ok: true })
}

/** Serve the clip back, with byte ranges so the player can seek. */
export async function GET(request: Request, { params }: Params) {
  if (!hasDb()) return bad('The studio database is not configured yet.', 503)
  await ensureSchema()

  const me = await currentUser()
  if (!me) return bad('Your session expired. Log in again.', 401)

  const { id } = await params
  if (!UUID_RE.test(id)) return bad('That clip is not in the studio.', 404)

  const sql = db()
  const rows = await sql`
    select name, mime, complete from media where id = ${id} and user_id = ${me.id} limit 1
  `
  const clip = rows[0]
  if (!clip || !clip.complete) return bad('That clip has not finished uploading.', 404)

  const chunks = await sql`
    select data from media_chunks where media_id = ${id} order by idx asc
  `
  const buffer = Buffer.from(chunks.map((row) => String(row.data)).join(''), 'base64')
  const size = buffer.length
  const range = request.headers.get('range')

  const headers = new Headers({
    'Content-Type': String(clip.mime),
    'Cache-Control': 'private, max-age=3600',
    'Accept-Ranges': 'bytes',
    'Content-Disposition': `inline; filename="${String(clip.name).replace(/["\\]/g, '')}"`,
  })

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range)
    if (!match) return new NextResponse(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
    const start = match[1] ? parseInt(match[1], 10) : 0
    const end = match[2] ? Math.min(parseInt(match[2], 10), size - 1) : size - 1
    if (start >= size || start > end) {
      return new NextResponse(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
    }
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`)
    headers.set('Content-Length', String(end - start + 1))
    return new NextResponse(new Uint8Array(buffer.subarray(start, end + 1)), { status: 206, headers })
  }

  headers.set('Content-Length', String(size))
  return new NextResponse(new Uint8Array(buffer), { status: 200, headers })
}

export async function DELETE(_request: Request, { params }: Params) {
  if (!hasDb()) return bad('The studio database is not configured yet.', 503)
  await ensureSchema()

  const me = await currentUser()
  if (!me) return bad('Your session expired. Log in again.', 401)

  const { id } = await params
  if (!UUID_RE.test(id)) return bad('That clip is not in the studio.', 404)

  const sql = db()
  await sql`delete from media where id = ${id} and user_id = ${me.id}`
  return NextResponse.json({ ok: true })
}
