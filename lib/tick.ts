import { aiDocument, aiEnabled, describe as describeAiError } from './ai'
import { db, dbFailure, dbFailureText, ensureSchema, hasDb } from './db'
import { brandPrompt } from './brand'
import { brandStore } from './brand-store'
import { channelFromText, createDraftFromRun } from './drafts'
import { draftStore } from './drafts-store'
import { publishNow } from './publish/store'
import { cadenceWords, runDueJobs, type JobRecord } from './jobs'
import { jobStore } from './jobs-store'
import { profileFromRow, profileLines } from './profile'
import { ROLE_MAP } from './roles'

/**
 * The scheduler tick, in one place so both callers share it:
 * - `app/api/cron/tick/route.ts`, called by Vercel, GitHub Actions or a curl.
 * - `tickOnUse()`, fired after an owner opens the office or the chat.
 */

export const MAX_JOBS_PER_TICK = 5
const RUN_BUDGET_MS = 90_000
const ON_USE_INTERVAL_MS = 60_000

export type TickReport = {
  ok: boolean
  at: string
  due: number
  ran: number
  failed: number
  skipped: number
  late: number
  /** Drafts sent by the publish queue during this tick. */
  sent: number
  /** Drafts that used their last attempt and are now failed. */
  sendFailed: number
  /** Drafts that failed but will be tried again. */
  retrying: number
  ms: number
  error?: string
  /** The underlying database error, scrubbed, when the schema check failed. */
  dbError?: string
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

/**
 * Find due jobs, run them, then send the queued drafts. A click passes
 * `publishOnly` so it sends the queue without starting job runs.
 */
export async function tickNow(options: { limit?: number; publishOnly?: boolean } = {}): Promise<TickReport> {
  const at = new Date()
  const started = Date.now()
  const empty = {
    ok: false,
    at: at.toISOString(),
    due: 0,
    ran: 0,
    failed: 0,
    skipped: 0,
    late: 0,
    sent: 0,
    sendFailed: 0,
    retrying: 0,
    ms: 0,
  }

  if (!hasDb()) return { ...empty, error: 'DATABASE_URL is not set.' }
  try {
    await ensureSchema()
  } catch (error) {
    // The wrapped message hides the cause, so the cause goes to the log and to
    // the 503 body behind CRON_SECRET. No URL, user or password, ever.
    const detail = dbFailureText(dbFailure(error))
    console.error(`tick: the database schema check failed: ${detail}`)
    return { ...empty, error: 'The database is not reachable.', dbError: detail }
  }

  const sql = db()
  const deadline = Date.now() + RUN_BUDGET_MS

  const result = options.publishOnly
    ? { due: 0, ran: 0, failed: 0, skipped: 0, late: 0 }
    : await runDueJobs({
    store: jobStore(sql),
    now: at,
    limit: options.limit ?? MAX_JOBS_PER_TICK,
    run: async (job, context) => {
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
      // The run writes for its own job's brand, never the brand on screen.
      const brand = job.brandId ? await brandStore(sql).get(job.userId, job.brandId) : null

      let doc: { title: string; body: string } | null = null
      try {
        doc = await aiDocument({
          person: { id: String(desk.id), role: String(desk.role), name: String(desk.name) },
          company,
          prompt: [
            jobPrompt(job),
            file.length ? `Company file:\n${file.map((line) => `- ${line}`).join('\n')}` : '',
            brandPrompt(brand, channelFromText(`${job.title} ${job.instruction}`)),
          ]
            .filter(Boolean)
            .join('\n\n'),
          fallbackTitle: job.title,
          brand,
        })
      } catch (error) {
        throw new Error(describeAiError(error))
      }
      if (!doc) throw new Error('The model did not answer. The draft was not written.')

      const output = `# ${doc.title}\n\n${doc.body}`
      // The draft is the product of this run: text the owner can read, edit and
      // approve. Nothing is sent. A failure here fails the run, so no run is
      // left without its draft.
      const draft = await createDraftFromRun(draftStore(sql), {
        userId: job.userId,
        job: {
          id: job.id,
          brandId: job.brandId,
          role: job.role,
          title: job.title,
          instruction: job.instruction,
        },
        output,
        plannedAt: context.plannedAt,
        brand,
      })

      return { output, draftId: draft.id }
    },
  })

  // Queued drafts go out here, after the jobs. A cron tick and a Publish click
  // share this path, and the claim inside makes a double send impossible.
  let sent = 0
  let sendFailed = 0
  let retrying = 0
  try {
    const published = await publishNow(sql, { limit: 3 })
    sent = published.sent
    sendFailed = published.failed
    retrying = published.retried
  } catch (error) {
    console.error('publish failed:', error instanceof Error ? error.message : 'unknown error')
  }

  return { ok: true, at: at.toISOString(), ...result, sent, sendFailed, retrying, ms: Date.now() - started }
}

/* ------------------------- a tick on page load ------------------------- */

let lastOnUseTick = 0
let onUseRunning = false

/**
 * Runs a tick after the owner opens the office or the chat. At most once every
 * 60 seconds per process, and never more than one at a time. The caller uses
 * `after()`, so the page is not held up.
 */
export async function tickOnUse(): Promise<void> {
  const now = Date.now()
  if (onUseRunning || now - lastOnUseTick < ON_USE_INTERVAL_MS) return
  if (!hasDb()) return
  lastOnUseTick = now
  onUseRunning = true
  try {
    const report = await tickNow()
    if (report.ran || report.failed || report.sent) {
      console.log(
        `tick on use: due ${report.due}, ran ${report.ran}, failed ${report.failed}, late ${report.late}, sent ${report.sent}`,
      )
    }
  } catch (error) {
    console.error('tick on use failed:', error instanceof Error ? error.message : 'unknown error')
  } finally {
    onUseRunning = false
  }
}
