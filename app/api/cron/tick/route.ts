import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { tickNow } from '@/lib/tick'

/**
 * The scheduler tick over HTTP. Called by the Vercel daily cron, by the GitHub
 * Actions workflow every 5 minutes, or by hand with curl. Safe to call every
 * minute: a job is claimed with one UPDATE, so two calls cannot run it twice.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

function authorised(request: Request, secret: string): boolean {
  const header = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  const given = header || (request.headers.get('x-cron-secret') ?? '').trim()
  if (!given || given.length !== secret.length) return false
  return timingSafeEqual(Buffer.from(given), Buffer.from(secret))
}

async function tick(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret) {
    return NextResponse.json({ ok: false, error: 'Cron is off. Set CRON_SECRET on this project.' }, { status: 503 })
  }
  if (!authorised(request, secret)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }

  const report = await tickNow()
  return NextResponse.json(report, {
    status: report.ok ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  })
}

export async function GET(request: Request) {
  return tick(request)
}

export async function POST(request: Request) {
  return tick(request)
}
