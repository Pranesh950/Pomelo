import Link from 'next/link'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { currentUser } from '@/lib/auth'
import { db, ensureSchema, hasDb } from '@/lib/db'
import { profileFromRow } from '@/lib/profile'
import { ensureRoster } from '@/lib/roster'
import { loadDrafts } from '@/lib/drafts-store'
import { loadJobsWithRuns } from '@/lib/jobs-store'
import { connectionStates } from '@/lib/publish/senders'
import { brandListStore, brandStore, currentBrand } from '@/lib/brand-store'
import { switchRows } from '@/lib/brands'
import { tickOnUse } from '@/lib/tick'
import { toolStatus } from '@/lib/web'
import type { ConversationData, DraftData, JobData, OfficeData } from '@/lib/types'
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
  if (!me) redirect('/?auth=login')

  const sql = db()
  await ensureSchema()
  // Every desk is staffed: fill any gap before the floor is drawn.
  await ensureRoster(sql, me.id)
  // A visit catches up due jobs after the response is sent. Throttled, never blocking.
  after(() => tickOnUse())

  const agentRows = await sql`
    select id, role, name, approved, paused, sprite from agents
    where user_id = ${me.id}
    order by hired_at asc
  `

  const conversationRows = await sql`
    select id, agent_id, title, created_at, updated_at from conversations
    where user_id = ${me.id}
    order by updated_at desc
    limit 100
  `

  const messageRows = await sql`
    select * from (
      select m.id, m.agent_id, m.conversation_id, m.author, m.body
      from messages m
      join agents a on a.id = m.agent_id
      where a.user_id = ${me.id}
      order by m.id desc
      limit 400
    ) recent
    order by id asc
  `

  const mediaRows = await sql`
    select id, name, mime, size, seconds, width, height, created_at from media
    where user_id = ${me.id} and complete = true
    order by created_at desc
    limit 24
  `

  const documentRows = await sql`
    select id, agent_id, title, kind, body, created_at from documents
    where user_id = ${me.id}
    order by created_at desc
    limit 60
  `

  const profileRows = await sql`
    select website, sells, audience, pain, stage, goal, channels, budget, traction, voice, competitors, complete, updated_at
    from office_profiles where user_id = ${me.id} limit 1
  `

  // One brand on screen. Its jobs, drafts and brief are the only ones loaded,
  // and every query still carries the owner.
  const brand = await currentBrand(sql, me.id)
  const brands = await brandListStore(sql).list(me.id)
  const archivedBrands = await brandListStore(sql).list(me.id, { archived: true })
  const jobRows = brand ? await loadJobsWithRuns(sql, me.id, brand.id) : []
  // Every query for drafts carries user_id, here and in lib/drafts-store.ts.
  const draftRows = brand ? await loadDrafts(sql, me.id, brand.id) : []
  const brandVersions = brand ? await brandStore(sql).versions(me.id, brand.id).catch(() => []) : []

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

  const conversations: ConversationData[] = conversationRows.map((row) => ({
    id: String(row.id),
    agentId: String(row.agent_id),
    title: String(row.title),
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  }))

  const data: OfficeData = {
    me: { email: me.email, company: me.company },
    tools: toolStatus(),
    profile: profileFromRow(profileRows[0]),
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
      conversationId: row.conversation_id ? String(row.conversation_id) : null,
      author: row.author === 'you' ? 'you' : 'agent',
      body: String(row.body),
    })),
    conversations,
    media: mediaRows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      mime: String(row.mime),
      size: Number(row.size),
      seconds: row.seconds === null || row.seconds === undefined ? null : Number(row.seconds),
      width: row.width === null || row.width === undefined ? null : Number(row.width),
      height: row.height === null || row.height === undefined ? null : Number(row.height),
      createdAt: new Date(String(row.created_at)).toISOString(),
    })),
    documents: documentRows.map((row) => ({
      id: String(row.id),
      agentId: row.agent_id ? String(row.agent_id) : null,
      title: String(row.title),
      kind: String(row.kind),
      body: String(row.body),
      createdAt: new Date(String(row.created_at)).toISOString(),
    })),
    jobs: jobRows.map(
      (entry): JobData => ({
        id: entry.job.id,
        title: entry.job.title,
        instruction: entry.job.instruction,
        role: entry.job.role,
        cadence: entry.job.cadence,
        minute: entry.job.minute,
        hour: entry.job.hour,
        days: entry.job.days,
        timezone: entry.job.timezone,
        status: entry.job.status,
        nextRunAt: entry.job.nextRunAt,
        lastRunAt: entry.job.lastRunAt,
        createdAt: entry.job.createdAt,
        runs: entry.runs,
      }),
    ),
    drafts: draftRows.map(
      (entry): DraftData => ({
        id: entry.id,
        jobId: entry.jobId,
        role: entry.role,
        title: entry.title,
        body: entry.body,
        channel: entry.channel,
        status: entry.status === 'approved' ? 'approved' : 'draft',
        plannedAt: entry.plannedAt,
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
        approvedAt: entry.approvedAt,
        brandName: entry.brandName,
        brandSnapshot: entry.brandSnapshot,
        publishStatus: entry.publishStatus,
        publishError: entry.publishError,
        publishedAt: entry.publishedAt,
        sentCopy: entry.sentCopy,
        destination: entry.destination,
        attempts: entry.attempts,
        nextAttemptAt: entry.nextAttemptAt,
      }),
    ),
    connections: connectionStates(),
    currentBrandId: brand?.id ?? null,
    brands: switchRows(brands, brand?.id ?? null).map((row) => ({
      id: row.id,
      name: row.name || 'Untitled brand',
      current: row.current,
      archivedAt: row.archivedAt,
    })),
    archivedBrands: archivedBrands.map((row) => ({
      id: row.id,
      name: row.name || 'Untitled brand',
      current: row.id === brand?.id,
      archivedAt: row.archivedAt,
    })),
    brand: brand
      ? {
          name: brand.name,
          does: brand.does,
          audience: brand.audience,
          voice: brand.voice,
          offer: brand.offer,
          proof: brand.proof,
          banned: brand.banned,
          sample: brand.sample,
          channelNotes: brand.channelNotes,
        }
      : null,
    brandVersions: brandVersions.map((version) => ({
      id: version.id,
      savedAt: version.savedAt,
      snapshot: {
        name: version.snapshot.name,
        does: version.snapshot.does,
        audience: version.snapshot.audience,
        voice: version.snapshot.voice,
        offer: version.snapshot.offer,
        proof: version.snapshot.proof,
        banned: version.snapshot.banned,
        sample: version.snapshot.sample,
        channelNotes: version.snapshot.channelNotes,
      },
    })),
    decor,
  }

  return <Office data={data} />
}
