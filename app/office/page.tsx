import Link from 'next/link'
import { redirect } from 'next/navigation'
import { currentUser } from '@/lib/auth'
import { db, hasDb } from '@/lib/db'
import type { OfficeData } from '@/lib/types'
import { Office } from './Office'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Your office — Polema' }

function SetupNeeded() {
  return (
    <div className="auth">
      <div className="auth__card panel">
        <p className="eyebrow">One thing missing</p>
        <h1>The office has no database</h1>
        <p className="muted">
          Accounts and agents live in Postgres. Add a <code>DATABASE_URL</code> to this project (Vercel →
          Storage → Neon) and the office builds its own tables on the first visit.
        </p>
        <Link className="btn btn--full" href="/">
          Back to the site
        </Link>
      </div>
    </div>
  )
}

export default async function OfficePage() {
  if (!hasDb()) return <SetupNeeded />

  const me = await currentUser()
  if (!me) redirect('/login')

  const sql = db()

  const agentRows = await sql`
    select id, role, name, approved, paused, sprite from agents
    where user_id = ${me.id}
    order by hired_at asc
  `

  const messageRows = await sql`
    select * from (
      select m.id, m.agent_id, m.author, m.body
      from messages m
      join agents a on a.id = m.agent_id
      where a.user_id = ${me.id}
      order by m.id desc
      limit 400
    ) recent
    order by id asc
  `

  const channelRows = await sql`
    select provider, account from channels
    where user_id = ${me.id}
    order by created_at asc
  `

  const documentRows = await sql`
    select id, agent_id, title, kind, body, created_at from documents
    where user_id = ${me.id}
    order by created_at desc
    limit 60
  `

  const settingsRows = await sql`
    select decor from office_settings where user_id = ${me.id} limit 1
  `
  let decor: string[] = []
  try {
    const parsed = JSON.parse(String(settingsRows[0]?.decor ?? '[]')) as unknown
    if (Array.isArray(parsed)) decor = parsed.filter((item): item is string => typeof item === 'string')
  } catch {
    decor = []
  }

  const data: OfficeData = {
    me: { email: me.email, company: me.company },
    agents: agentRows.map((row) => ({
      id: String(row.id),
      role: String(row.role),
      name: String(row.name),
      approved: Boolean(row.approved),
      paused: Boolean(row.paused),
      sprite: row.sprite === null || row.sprite === undefined ? null : Number(row.sprite),
    })),
    messages: messageRows.map((row) => ({
      id: String(row.id),
      agentId: String(row.agent_id),
      author: row.author === 'you' ? 'you' : 'agent',
      body: String(row.body),
    })),
    channels: channelRows.map((row) => ({
      provider: String(row.provider),
      account: String(row.account),
    })),
    documents: documentRows.map((row) => ({
      id: String(row.id),
      agentId: row.agent_id ? String(row.agent_id) : null,
      title: String(row.title),
      kind: String(row.kind),
      body: String(row.body),
      createdAt: new Date(String(row.created_at)).toISOString(),
    })),
    decor,
  }

  return <Office data={data} />
}
