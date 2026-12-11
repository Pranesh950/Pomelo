import { neon } from '@neondatabase/serverless'

type Row = Record<string, any>

export type Sql = ((strings: TemplateStringsArray, ...values: any[]) => Promise<Row[]>) & {
  query: (text: string, params?: any[]) => Promise<Row[]>
}

const globalForDb = globalThis as unknown as {
  pixelDeptSql?: Sql
  pixelDeptSchema?: Promise<void>
}

const SCHEMA_STATEMENTS = [
  `create table if not exists users (
    id uuid primary key default gen_random_uuid(),
    email text not null,
    password_hash text not null,
    company text not null default 'Your Company',
    created_at timestamptz not null default now()
  )`,
  `create unique index if not exists users_email_unique on users (lower(email))`,
  `create table if not exists sessions (
    token text primary key,
    user_id uuid not null references users(id) on delete cascade,
    expires_at timestamptz not null,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists agents (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    role text not null,
    name text not null,
    approved boolean not null default false,
    paused boolean not null default false,
    hired_at timestamptz not null default now(),
    unique (user_id, role)
  )`,
  `alter table agents add column if not exists approved boolean not null default false`,
  `alter table agents add column if not exists paused boolean not null default false`,
  `alter table agents add column if not exists sprite integer`,
  `create table if not exists conversations (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    agent_id uuid not null references agents(id) on delete cascade,
    title text not null default 'New chat',
    nanobot_chat_id text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
  `alter table conversations add column if not exists nanobot_chat_id text`,
  `create index if not exists conversations_agent_idx on conversations (agent_id, updated_at desc)`,
  `create table if not exists office_profiles (
    user_id uuid primary key references users(id) on delete cascade,
    website text not null default '',
    sells text not null default '',
    audience text not null default '',
    pain text not null default '',
    stage text not null default '',
    goal text not null default '',
    channels text not null default '',
    budget text not null default '',
    traction text not null default '',
    voice text not null default '',
    competitors text not null default '',
    complete boolean not null default false,
    updated_at timestamptz not null default now()
  )`,
  `alter table office_profiles add column if not exists complete boolean not null default false`,
  `create table if not exists office_settings (
    user_id uuid primary key references users(id) on delete cascade,
    decor text not null default '[]',
    updated_at timestamptz not null default now()
  )`,
  `create table if not exists messages (
    id bigserial primary key,
    agent_id uuid not null references agents(id) on delete cascade,
    author text not null check (author in ('agent', 'you')),
    body text not null,
    created_at timestamptz not null default now()
  )`,
  `create index if not exists messages_agent_idx on messages (agent_id, id)`,
  `alter table messages add column if not exists conversation_id uuid references conversations(id) on delete cascade`,
  `create index if not exists messages_conversation_idx on messages (conversation_id, id)`,
  `insert into conversations (user_id, agent_id, title, created_at, updated_at)
   select a.user_id, a.id, 'Earlier chat', coalesce(min(m.created_at), now()), coalesce(max(m.created_at), now())
   from agents a
   left join messages m on m.agent_id = a.id and m.conversation_id is null
   where not exists (select 1 from conversations c where c.agent_id = a.id)
   group by a.user_id, a.id`,
  `update messages m set conversation_id = c.id
   from conversations c
   where c.agent_id = m.agent_id and m.conversation_id is null`,
  `create table if not exists channels (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    provider text not null,
    account text not null,
    created_at timestamptz not null default now(),
    unique (user_id, provider)
  )`,
  `create table if not exists media (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    name text not null,
    mime text not null,
    size integer not null,
    seconds numeric,
    width integer,
    height integer,
    complete boolean not null default false,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists media_chunks (
    media_id uuid not null references media(id) on delete cascade,
    idx integer not null,
    data text not null,
    primary key (media_id, idx)
  )`,
  `create table if not exists network_waitlist (
    id uuid primary key default gen_random_uuid(),
    email text not null,
    created_at timestamptz not null default now()
  )`,
  `create unique index if not exists network_waitlist_email_unique on network_waitlist (lower(email))`,
  `create table if not exists documents (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    agent_id uuid references agents(id) on delete set null,
    title text not null,
    kind text not null,
    body text not null,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists jobs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    title text not null,
    instruction text not null,
    role text not null,
    cadence text not null default 'daily',
    minute integer not null default 0,
    hour integer not null default 9,
    days integer[],
    timezone text not null default 'UTC',
    status text not null default 'active',
    next_run_at timestamptz not null,
    last_run_at timestamptz,
    created_at timestamptz not null default now()
  )`,
  `create index if not exists jobs_due_idx on jobs (status, next_run_at)`,
  `create index if not exists jobs_user_idx on jobs (user_id, created_at desc)`,
  `create table if not exists job_runs (
    id uuid primary key default gen_random_uuid(),
    job_id uuid not null references jobs(id) on delete cascade,
    started_at timestamptz not null default now(),
    ended_at timestamptz,
    status text not null default 'running',
    output text,
    error text,
    planned_at timestamptz,
    late boolean not null default false
  )`,
  `alter table job_runs add column if not exists planned_at timestamptz`,
  `alter table job_runs add column if not exists late boolean not null default false`,
  `create index if not exists job_runs_job_idx on job_runs (job_id, started_at desc)`,
  `create table if not exists drafts (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    job_id uuid references jobs(id) on delete set null,
    role text not null default '',
    title text not null,
    body text not null,
    channel text not null default 'other',
    status text not null default 'draft',
    planned_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    approved_at timestamptz,
    publish_status text not null default 'not_queued',
    publish_error text,
    published_at timestamptz,
    sent_copy text,
    destination text,
    publish_attempts integer not null default 0,
    next_attempt_at timestamptz,
    brand_name text,
    brand_snapshot text,
    brand_id uuid
  )`,
  `alter table drafts add column if not exists publish_status text not null default 'not_queued'`,
  `alter table drafts add column if not exists publish_error text`,
  `alter table drafts add column if not exists published_at timestamptz`,
  `alter table drafts add column if not exists sent_copy text`,
  `alter table drafts add column if not exists destination text`,
  `alter table drafts add column if not exists publish_attempts integer not null default 0`,
  `alter table drafts add column if not exists next_attempt_at timestamptz`,
  `alter table drafts add column if not exists brand_name text`,
  `alter table drafts add column if not exists brand_snapshot text`,
  `create table if not exists brand_profiles (
    user_id uuid primary key references users(id) on delete cascade,
    name text not null default '',
    "does" text not null default '',
    audience text not null default '',
    voice text not null default '',
    offer text not null default '',
    proof text not null default '',
    banned text not null default '',
    sample text not null default '',
    channel_notes text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
  `alter table brand_profiles add column if not exists channel_notes text not null default ''`,

  // More than one brand per owner. The brief lives on the brand row.
  `create table if not exists brands (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    name text not null default '',
    "does" text not null default '',
    audience text not null default '',
    voice text not null default '',
    offer text not null default '',
    proof text not null default '',
    banned text not null default '',
    sample text not null default '',
    channel_notes text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    archived_at timestamptz
  )`,
  `create index if not exists brands_user_idx on brands (user_id, created_at)`,
  `alter table users add column if not exists current_brand_id uuid`,
  `alter table jobs add column if not exists brand_id uuid references brands(id) on delete set null`,
  `alter table drafts add column if not exists brand_id uuid references brands(id) on delete set null`,

  // This table is made before anything alters it. A statement that names a
  // table which does not exist fails, and that one failure stops the whole
  // schema run, so a later create would leave the office with no database.
  `create table if not exists brand_profile_versions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    snapshot jsonb not null,
    saved_at timestamptz not null default now()
  )`,
  `create index if not exists brand_versions_user_idx on brand_profile_versions (user_id, saved_at desc)`,
  `alter table brand_profile_versions add column if not exists brand_id uuid references brands(id) on delete set null`,

  // The old single profile becomes the owner's first brand, once.
  `insert into brands (user_id, name, "does", audience, voice, offer, proof, banned, sample, channel_notes, created_at, updated_at)
   select p.user_id,
          coalesce(nullif(trim(p.name), ''), 'My brand'),
          p."does", p.audience, p.voice, p.offer, p.proof, p.banned, p.sample, p.channel_notes,
          p.created_at, p.updated_at
   from brand_profiles p
   where not exists (select 1 from brands b where b.user_id = p.user_id)`,
  `update brand_profile_versions v set brand_id = b.id
   from brands b
   where v.brand_id is null and b.user_id = v.user_id
     and b.id = (select b2.id from brands b2 where b2.user_id = v.user_id order by b2.created_at asc limit 1)`,
  `update jobs set brand_id = (select b.id from brands b where b.user_id = jobs.user_id order by b.created_at asc limit 1)
   where brand_id is null`,
  `update drafts set brand_id = (select b.id from brands b where b.user_id = drafts.user_id order by b.created_at asc limit 1)
   where brand_id is null`,
  `update users set current_brand_id = (select b.id from brands b where b.user_id = users.id order by b.created_at asc limit 1)
   where current_brand_id is null`,
  `create index if not exists drafts_publish_idx on drafts (publish_status, next_attempt_at)`,
  `create index if not exists drafts_user_idx on drafts (user_id, created_at desc)`,
  `create index if not exists drafts_job_idx on drafts (job_id)`,
  `alter table job_runs add column if not exists draft_id uuid references drafts(id) on delete set null`,
]

export function db(): Sql {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  if (!globalForDb.pixelDeptSql) {
    globalForDb.pixelDeptSql = neon(url) as unknown as Sql
  }
  return globalForDb.pixelDeptSql
}

export function hasDb(): boolean {
  return Boolean(process.env.DATABASE_URL)
}

/* ---------------------------- failure report ---------------------------- */

/**
 * What a failed connection may say out loud: the error name, its code, the
 * database host, and a scrubbed message. Never the URL, the user or a password.
 */
export type DbFailure = {
  name: string
  code: string
  host: string
  message: string
}

const SECRET_KEY = /^(DATABASE_URL|DATABASE_URL_UNPOOLED|POSTGRES_[A-Z_]+|PG[A-Z]+|NEON_[A-Z_]+|CRON_SECRET)$/

/** Env values that must not appear in a report. Host keys are left out: the host is shown. */
function secretValues(): string[] {
  const out: string[] = []
  for (const key of Object.keys(process.env)) {
    if (!SECRET_KEY.test(key) || /HOST/.test(key)) continue
    const value = process.env[key]
    if (value && value.length >= 4) out.push(value)
  }
  // Longest first: the whole URL goes before one of its parts.
  return out.sort((a, b) => b.length - a.length)
}

/** The database host on its own: no URL, no user, no password. */
export function dbHost(): string {
  const named = process.env.POSTGRES_HOST || process.env.PGHOST || ''
  if (named) return named
  const url = process.env.DATABASE_URL
  if (!url) return ''
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

/** Remove every value and pattern that could carry a credential. */
export function scrubDbText(text: string): string {
  let out = text
  for (const value of secretValues()) out = out.split(value).join('…')
  return out
    .replace(/postgres(ql)?:\/\/[^\s"'`]+/gi, 'postgresql://…')
    .replace(/\b(password|passwd|pwd)=[^\s&"'`]+/gi, '$1=…')
    .replace(/\b(user|username)=[^\s&"'`]+/gi, '$1=…')
    .replace(/[A-Za-z0-9._-]{40,}/g, '…')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
}

/** The code the driver or Postgres gave, the network cause, or the word quota. */
function errorCode(error: unknown): string {
  const seen = new Set<string>()
  let cursor: unknown = error
  for (let depth = 0; cursor && typeof cursor === 'object' && depth < 4; depth += 1) {
    const code = (cursor as { code?: unknown }).code
    if (typeof code === 'string' && code.trim()) seen.add(code.trim())
    cursor = (cursor as { cause?: unknown }).cause
  }
  if (seen.size) return [...seen].join('/')
  const message = error instanceof Error ? error.message : String(error ?? '')
  if (/quota|limit (reached|exceeded)|data transfer|storage limit|usage limit/i.test(message)) return 'quota'
  return 'none'
}

export function dbFailure(error: unknown): DbFailure {
  const name =
    error instanceof Error && error.name
      ? scrubDbText(error.name)
      : error && typeof error === 'object' && typeof (error as { name?: unknown }).name === 'string'
        ? scrubDbText(String((error as { name?: unknown }).name))
        : 'unknown'
  const raw = error instanceof Error ? error.message : String(error ?? 'unknown error')
  return {
    name,
    code: scrubDbText(errorCode(error)),
    host: dbHost(),
    message: scrubDbText(raw) || 'no message',
  }
}

/** One line for a log or a JSON body. */
export function dbFailureText(failure: DbFailure): string {
  return `name=${failure.name} code=${failure.code} host=${failure.host || 'unknown'} message=${failure.message}`
}

export function ensureSchema(): Promise<void> {
  const cached = globalForDb.pixelDeptSchema
  if (cached) return cached

  const run = (async () => {
    const sql = db()
    for (const statement of SCHEMA_STATEMENTS) {
      await sql.query(statement)
    }
  })().catch((error) => {
    globalForDb.pixelDeptSchema = undefined
    throw error
  })

  globalForDb.pixelDeptSchema = run
  return run
}
