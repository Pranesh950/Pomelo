import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { aiDocument, aiEnabled, describe as describeAiError } from '@/lib/ai'
import { db, ensureSchema, hasDb } from '@/lib/db'
import { jobStore } from '@/lib/jobs-store'
import { cadenceWords, runDueJobs, type JobRecord } from '@/lib/jobs'
import { profileFromRow, profileLines } from '@/lib/profile'
import { ROLE_MAP } from '@/lib/roles'

/**
 * One tick of the scheduler. Finds due jobs, claims each one, runs it through
 * the same agent path a chat turn uses, writes a job_runs row and sets the next
 * run. Safe to call every minute: a job is claimed with one UPDATE, so two
 * overlapping ticks cannot run it twice.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

/** A slow model must not hold the tick past its deadline for the next job. */
const MAX_JOBS_PER_TICK = 5
const RUN_BUDGET_MS = 90_000

function authorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret) return false
  const header = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  const given = header || (request.headers.get('x-cron-secret') ?? '').trim()
  if (!given || given.length !== secret.length) return false
  return timingSafeEqual(Buffer.from(given), Buffer.from(secret))
}

function jobPrompt(job: JobRecord): string {
  return [
    `You are ${ROLE_MAP[job.role]?.title ?? 'a marketing specialist'} on a scheduled job in Polema.`,
    `Job: ${job.title}`,
    `Runs: ${cadenceWords(job)} (${job.timezone}).`,
    '',
    'The owner wrote this instruction:',
    job.instruction,
    '',
    'Write one complete draft for the owner to review. Start with one markdown H1 title, then the draft itself.',
    'You cannot publish, post, send or schedule anything. This is a draft only. Never write that it went out.',
    'If a fact is missing, write "Open question:" and name what you need. Do not invent numbers.',
  ].join('\n')
}

async function tick(request: Request): Promise<Response> {
  if (!process.env.CRON_SECRET?.trim()) {
    return NextResponse.json({ ok: false, error: 'Cron is off. Set CRON_SECRET on this project.' }, { status: 503 })
  }
  if (!authorised(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }
  if (!hasDb()) {
    return NextResponse.json({ ok: false, error: 'DATABASE_URL is not set.' }, { status: 503 })
  }

  try {
    await ensureSchema()
  } catch {
    return NextResponse.json({ ok: false, error: 'The database is not reachable.' }, { status: 503 })
  }

  const sql = db()
  const now = new Date()
  const deadline = Date.now() + RUN_BUDGET_MS

  const result = await runDueJobs({
    store: jobStore(sql),
    now,
    limit: MAX_JOBS_PER_TICK,
    run: async (job) => {
      if (Date.now() > deadline) throw new Error('The tick ran out of time before this job started.')
      if (!aiEnabled()) throw new Error('No model key is set, so no draft could be written.')

      const users = await sql`select company from users where id = ${job.userId} limit 1`
      const company = users[0] ? String(users[0].company) : ''
      const deskRows = await sql`
        select id, role, name from agents
        where user_id = ${job.userId} and role = ${job.role}
        limit 1
      `
      const desk = deskRows[0]
      if (!desk) throw new Error('No agent sits at that desk.')

      const profileRows = await sql`
        select website, sells, audience, pain, stage, goal, channels, budget, traction, voice, competitors, complete, updated_at
        from office_profiles where user_id = ${job.userId} limit 1
      `
      const profile = profileFromRow(profileRows[0])
      const file = profileLines(profile)

      let doc: { title: string; body: string } | null = null
      try {
        doc = await aiDocument({
          person: { id: String(desk.id), role: String(desk.role), name: String(desk.name) },
          company,
          prompt: [jobPrompt(job), file.length ? `Company file:\n${file.map((line) => `- ${line}`).join('\n')}` : ''].filter(Boolean).join('\n\n'),
          fallbackTitle: job.title,
        })
      } catch (error) {
        throw new Error(describeAiError(error))
      }
      if (!doc) throw new Error('The model did not answer. The draft was not written.')

      return { output: `# ${doc.title}\n\n${doc.body}` }
    },
  })

  return NextResponse.json(
    { ok: true, at: now.toISOString(), ...result },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function GET(request: Request) {
  return tick(request)
}

export async function POST(request: Request) {
  return tick(request)
}
