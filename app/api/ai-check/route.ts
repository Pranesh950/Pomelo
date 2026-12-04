import { NextResponse } from 'next/server'
import { aiProbe, aiSdkProbe } from '@/lib/ai'
import { currentUser } from '@/lib/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** A real request to the provider, with the answer reported back. */
export async function GET() {
  const me = await currentUser()
  if (!me) {
    return NextResponse.json({ ok: false, error: 'Your session expired. Log in again.' }, { status: 401 })
  }

  const check = await aiProbe()
  const sdk = await aiSdkProbe()
  return NextResponse.json(
    { ok: true, check, sdk },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
