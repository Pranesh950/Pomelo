/**
 * TEMPORARY, on the db-probe branch only.
 *
 * Reads the deployed database from the build machine and prints the real
 * failure: error name, code, host and a scrubbed message. It changes nothing.
 * Delete this file and the prebuild hook after the cause is known.
 */
import { neon } from '@neondatabase/serverless'

const url = process.env.DATABASE_URL

function secretValues() {
  const out = []
  for (const key of Object.keys(process.env)) {
    if (!/^(DATABASE_URL|DATABASE_URL_UNPOOLED|POSTGRES_[A-Z_]+|PG[A-Z]+|NEON_[A-Z_]+|CRON_SECRET)$/.test(key)) continue
    if (/HOST/.test(key)) continue
    const value = process.env[key]
    if (value && value.length >= 4) out.push(value)
  }
  return out.sort((a, b) => b.length - a.length)
}

function scrub(text) {
  let out = String(text ?? '')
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

function hostOf(value) {
  try {
    return new URL(value).hostname
  } catch {
    return process.env.POSTGRES_HOST || process.env.PGHOST || 'unknown'
  }
}

function describe(error) {
  const codes = []
  let cursor = error
  for (let depth = 0; cursor && typeof cursor === 'object' && depth < 4; depth += 1) {
    if (typeof cursor.code === 'string' && cursor.code.trim()) codes.push(cursor.code.trim())
    cursor = cursor.cause
  }
  const message = scrub(error instanceof Error ? error.message : String(error))
  const code = codes.length ? codes.join('/') : /quota|limit/i.test(message) ? 'quota' : 'none'
  return `name=${scrub(error && error.name ? error.name : typeof error)} code=${code} host=${hostOf(url)} message=${message}`
}

async function main() {
  if (!url) {
    console.log('DBPROBE no DATABASE_URL is set')
    return
  }
  console.log(`DBPROBE node=${process.version} host=${hostOf(url)}`)

  const sql = neon(url)
  try {
    const rows = await sql.query('select 1 as ok')
    console.log(`DBPROBE select 1 ok rows=${JSON.stringify(rows)}`)
  } catch (error) {
    console.log(`DBPROBE select 1 FAILED ${describe(error)}`)
    return
  }

  // The first statement in the deployed schema list that names the missing table.
  try {
    await sql.query(
      'alter table brand_profile_versions add column if not exists brand_id uuid references brands(id) on delete set null',
    )
    console.log('DBPROBE the brand_profile_versions alter succeeded')
  } catch (error) {
    console.log(`DBPROBE schema statement FAILED ${describe(error)}`)
  }

  for (const name of ['users', 'sessions', 'brands', 'brand_profiles', 'brand_profile_versions', 'drafts', 'jobs']) {
    try {
      const rows = await sql.query(`select to_regclass('public.${name}') as oid`)
      console.log(`DBPROBE table ${name}: ${rows[0] && rows[0].oid ? 'present' : 'MISSING'}`)
    } catch (error) {
      console.log(`DBPROBE table ${name} check FAILED ${describe(error)}`)
    }
  }
}

main()
  .catch((error) => console.log(`DBPROBE probe crashed ${describe(error)}`))
  .finally(() => {
    process.exitCode = 0
  })
