import { NextResponse } from 'next/server'
import { db, ensureSchema, hasDb } from '@/lib/db'

export const dynamic = 'force-dynamic'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''

  if (email.length > 254 || !EMAIL.test(email)) {
    return NextResponse.json({ ok: false, error: 'Enter an email address.' }, { status: 400 })
  }

  if (!hasDb()) {
    return NextResponse.json({ ok: false, error: 'The list is not ready yet.' }, { status: 503 })
  }

  try {
    await ensureSchema()
    await db().query(
      'insert into network_waitlist (email) values ($1) on conflict (lower(email)) do nothing',
      [email],
    )
  } catch {
    return NextResponse.json({ ok: false, error: 'That did not go through. Try again.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
